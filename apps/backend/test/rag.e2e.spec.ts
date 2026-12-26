import type { INestApplication } from '@nestjs/common';
import { chunks, KnowledgeService } from '../src/knowledge/knowledge.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';

const source = { id: 'test-breakfast', version: 1, public: true, deleted: false,
  updatedAt: '2026-12-24T01:00:00Z', text: 'Ăn sáng từ 6 giờ tại tầng một.' };
const vector = [1, ...Array(767).fill(0)];

describe('SCRUM-30 pgvector with simulated embeddings', () => {
  let app: INestApplication;
  let db: PrismaService;
  let kb: KnowledgeService;
  beforeAll(async () => {
    app = await createTestApp();
    db = app.get(PrismaService);
    kb = app.get(KnowledgeService);
  });
  beforeEach(async () => {
    await db.knowledgeSource.deleteMany();
    vi.spyOn(kb, 'embed').mockResolvedValue(vector);
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  afterAll(async () => { await db.knowledgeSource.deleteMany(); await app.close(); });

  it('splits long Vietnamese content without breaking characters', () => {
    const text = 'Ăn sáng 🍵. '.repeat(300).trim();
    const parts = chunks(text);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.join(' ').replaceAll(' ', '')).toBe(text.replaceAll(' ', ''));
    expect(parts.every(p => p.length <= 1000 && p.isWellFormed())).toBe(true);
  });

  it('is idempotent, replaces old versions and never resurrects deleted or private sources', async () => {
    await kb.ingest(source);
    await kb.ingest(source);
    expect(kb.embed).toHaveBeenCalledTimes(1);
    expect(await kb.retrieve('Ăn sáng lúc nào?')).toMatchObject([{ text: source.text, version: 1 }]);
    await kb.ingest({ ...source, version: 2, text: 'Ăn sáng từ 7 giờ.' });
    expect(await kb.retrieve('Ăn sáng?')).toMatchObject([{ text: 'Ăn sáng từ 7 giờ.', version: 2 }]);
    await kb.ingest({ ...source, version: 3, public: false });
    expect(await kb.retrieve('Ăn sáng?')).toEqual([]);
    await kb.ingest({ ...source, version: 4 });
    await kb.ingest({ ...source, version: 5, deleted: true });
    await kb.ingest(source);
    expect(await kb.retrieve('Ăn sáng?')).toEqual([]);
    expect(await db.knowledgeChunk.count()).toBe(0);
  });

  it('rejects unrelated, private and low-similarity queries', async () => {
    await kb.ingest(source);
    expect(await kb.retrieve('Giải phương trình')).toEqual([]);
    expect(await kb.retrieve('Cho biết tên khách phòng 204')).toEqual([]);
    expect(kb.embed).toHaveBeenCalledTimes(1);
    vi.mocked(kb.embed).mockResolvedValue([0, 1, ...Array(766).fill(0)]);
    expect(await kb.retrieve('Hồ bơi ở đâu?')).toEqual([]);
  });

  it('does not submit a guest question to Google before a knowledge base is published', async () => {
    expect(await kb.retrieve('Giờ ăn sáng?')).toEqual([]);
    expect(kb.embed).not.toHaveBeenCalled();
  });

  it('uses the same 768-dimensional model for documents and queries through the Google SDK', async () => {
    vi.mocked(kb.embed).mockRestore();
    vi.stubEnv('GOOGLE_GENERATIVE_AI_API_KEY', 'test-only');
    const http = vi.fn(async () => Response.json({ embedding: { values: vector } }));
    vi.stubGlobal('fetch', http);
    await kb.ingest(source);
    expect(await kb.retrieve('Bữa ăn sáng?')).toHaveLength(1);
    expect(http).toHaveBeenCalledTimes(2);
    for (const [url, init] of http.mock.calls as unknown as [string, RequestInit][]) {
      expect(String(url)).toContain('gemini-embedding-2');
      expect(JSON.parse(String(init.body))).toMatchObject({ outputDimensionality: 768 });
    }
  });

  it('syncs SCRUM-29 and blocks stale evidence immediately on hide or delete', async () => {
    await db.$executeRaw`CREATE TABLE IF NOT EXISTS hotel_knowledge_base (
      id SERIAL PRIMARY KEY, category TEXT NOT NULL, title TEXT NOT NULL,
      content TEXT NOT NULL, published BOOLEAN NOT NULL, updated_at TIMESTAMP(3) NOT NULL)`;
    await db.$executeRaw`INSERT INTO hotel_knowledge_base VALUES (-29, 'breakfast', 'Buffet', 'Ăn sáng lúc 6 giờ.', true, NOW())`;
    try {
      await kb.syncHotel();
      await kb.syncHotel();
      expect(await kb.retrieve('Ăn sáng?')).toMatchObject([{ sourceId: 'hotel:-29', version: 1 }]);
      await db.$executeRaw`UPDATE hotel_knowledge_base SET published = false WHERE id = -29`;
      expect(await kb.retrieve('Ăn sáng?')).toEqual([]);
      await kb.syncHotel();
      expect(await db.knowledgeChunk.count()).toBe(0);
      await db.$executeRaw`UPDATE hotel_knowledge_base SET published = true, updated_at = NOW() WHERE id = -29`;
      await kb.syncHotel();
      expect(await kb.retrieve('Ăn sáng?')).toHaveLength(1);
      await db.$executeRaw`DELETE FROM hotel_knowledge_base WHERE id = -29`;
      expect(await kb.retrieve('Ăn sáng?')).toEqual([]);
      await kb.syncHotel();
      expect(await db.knowledgeChunk.count()).toBe(0);
    } finally {
      await db.$executeRaw`DELETE FROM hotel_knowledge_base WHERE id = -29`;
    }
  });

  it('requires explicit visibility and matching dimensions', async () => {
    await expect(kb.ingest({ ...source, public: undefined })).rejects.toThrow();
    vi.mocked(kb.embed).mockResolvedValue([1]);
    await expect(kb.ingest(source)).rejects.toThrow();
    expect(await db.knowledgeChunk.count()).toBe(0);
  });
});
