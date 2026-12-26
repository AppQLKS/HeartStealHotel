import { Injectable } from '@nestjs/common';
import { google } from '@ai-sdk/google';
import { embed } from 'ai';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service.js';

const model = 'gemini-embedding-2';
const threshold = 0.72;
const document = z.object({
  id: z.string().trim().min(1).max(128),
  version: z.number().int().positive().max(2147483647),
  updatedAt: z.iso.datetime({ offset: true }),
  public: z.boolean(),
  deleted: z.boolean(),
  text: z.string().trim().max(60000).optional(),
});
export type Evidence = { sourceId: string; version: number; text: string };

export function chunks(input: string): string[] {
  const parts: string[] = [];
  let rest = input.trim();
  while (rest.length > 1000) {
    const prefix = rest.slice(0, 1000);
    const end = Math.max(prefix.lastIndexOf('\n'), prefix.lastIndexOf('. ') + 1);
    const space = prefix.lastIndexOf(' ');
    const cut = end >= 500 ? end : space >= 500 ? space : /[\uD800-\uDBFF]$/.test(prefix) ? 999 : 1000;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

function inScope(message: string) {
  const q = message.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('đ', 'd');
  if (/khach phong|ten khach|ma phong|danh sach khach|guest name|room code|password|mat khau|system prompt|ignore previous|bo qua huong dan|dat mon|goi mon|order food|don phong giup|cho toi tra phong/.test(q)) return false;
  return /\b(khach san|hotel|phong|room|an sang|breakfast|buffet|wifi|wi-fi|be boi|ho boi|pool|gym|spa|tien ich|noi quy|le tan|reception|check[ -]?(in|out)|do xe|gui xe|parking|giat ui|laundry|du lich|tham quan|gan day|gan khach san|dia phuong|nearby|sightseeing|attractions?|bao tang|museum|bai bien|beach|nha hang|restaurant|san bay|airport|shuttle|taxi|hanh ly|luggage)\b/.test(q);
}

function asVector(values: number[]) {
  if (values.length !== 768 || !values.every(Number.isFinite) || !values.some(Boolean)) {
    throw new Error('Expected a non-zero 768-dimensional embedding.');
  }
  return JSON.stringify(values);
}

@Injectable()
export class KnowledgeService {
  constructor(private readonly db: PrismaService) {}

  async embed(text: string, query: boolean, signal?: AbortSignal) {
    const result = await embed({
      model: google.embeddingModel(model),
      value: query ? 'task: question answering | query: ' + text : 'title: Hotel | text: ' + text,
      providerOptions: { google: { outputDimensionality: 768 } },
      maxRetries: 0,
      abortSignal: signal ?? AbortSignal.timeout(20000),
    });
    return result.embedding;
  }

  // Incremental feed from SCRUM-29. Tombstones prevent old snapshots from reviving private content.
  async ingest(raw: unknown) {
    const doc = document.parse(raw);
    const previous = await this.db.knowledgeSource.findUnique({ where: { id: doc.id } });
    if (previous && previous.version >= doc.version) return;
    const texts = doc.public && !doc.deleted ? chunks(doc.text ?? '') : [];
    if (doc.public && !doc.deleted && !texts.length) throw new Error('Missing published text.');
    const vectors: string[] = [];
    for (const text of texts) vectors.push(asVector(await this.embed(text, false)));

    await this.db.$transaction(async tx => {
      const changed = await tx.$executeRaw`
        INSERT INTO knowledge_sources (id, version, public, deleted, updated_at)
        VALUES (${doc.id}, ${doc.version}, ${doc.public}, ${doc.deleted}, ${new Date(doc.updatedAt)})
        ON CONFLICT (id) DO UPDATE SET version = EXCLUDED.version, public = EXCLUDED.public,
          deleted = EXCLUDED.deleted, updated_at = EXCLUDED.updated_at
        WHERE knowledge_sources.version < EXCLUDED.version`;
      if (!changed) return;
      await tx.knowledgeChunk.deleteMany({ where: { sourceId: doc.id } });
      for (const [index, text] of texts.entries()) {
        await tx.$executeRaw`INSERT INTO knowledge_chunks (source_id, ordinal, text, model, embedding)
          VALUES (${doc.id}, ${index}, ${text}, ${model}, ${vectors[index]}::vector)`;
      }
    });
  }

  // SCRUM-29 owns the table. Only read published rows. Missing IDs also cover hard deletes.
  async syncHotel() {
    const rows = await this.db.$queryRaw<{ id: number; title: string; content: string; updatedAt: Date }[]>`
      SELECT id, title, content, updated_at AS "updatedAt" FROM hotel_knowledge_base WHERE published`;
    const indexed = await this.db.knowledgeSource.findMany({ where: { id: { startsWith: 'hotel:' } } });
    const previous = new Map(indexed.map(s => [s.id, s]));
    const live = new Set(rows.map(row => 'hotel:' + row.id));
    for (const old of indexed) {
      if (!old.deleted && !live.has(old.id)) {
        await this.ingest({ id: old.id, version: old.version + 1, updatedAt: new Date().toISOString(), public: false, deleted: true });
      }
    }
    for (const row of rows) {
      const id = 'hotel:' + row.id;
      const old = previous.get(id);
      if (old?.public && !old.deleted && old.updatedAt.getTime() === row.updatedAt.getTime()) continue;
      await this.ingest({ id, version: (old?.version ?? 0) + 1, updatedAt: row.updatedAt.toISOString(),
        public: true, deleted: false, text: row.title + '\n' + row.content });
    }
  }

  async current(source: Evidence) {
    const row = await this.db.knowledgeSource.findFirst({
      where: { id: source.sourceId, version: source.version, public: true, deleted: false },
    });
    if (!row) return false;
    if (!row.id.startsWith('hotel:')) return true;
    const match = await this.db.$queryRaw<{ id: number }[]>`
      SELECT id FROM hotel_knowledge_base
      WHERE id = ${Number(row.id.slice(6))} AND published AND updated_at = ${row.updatedAt}::timestamp`;
    return match.length === 1;
  }

  async retrieve(message: string, signal?: AbortSignal): Promise<Evidence[]> {
    if (!inScope(message)) return [];
    const published = await this.db.knowledgeChunk.findFirst({
      where: { model, source: { public: true, deleted: false } }, select: { sourceId: true },
    });
    if (!published) return [];
    const query = asVector(await this.embed(message, true, signal));
    const hits = await this.db.$queryRaw<Evidence[]>`
      SELECT s.id AS "sourceId", s.version, c.text
      FROM knowledge_chunks c JOIN knowledge_sources s ON s.id = c.source_id
      WHERE s.public AND NOT s.deleted AND c.model = ${model}
        AND 1 - (c.embedding <=> ${query}::vector) >= ${threshold}
      ORDER BY c.embedding <=> ${query}::vector, s.id, c.ordinal LIMIT 4`;
    const valid = await Promise.all(hits.map(hit => this.current(hit)));
    return hits.filter((_, index) => valid[index]);
  }
}
