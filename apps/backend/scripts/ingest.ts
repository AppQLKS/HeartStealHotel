import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { ConfigService } from '@nestjs/config';
import { KnowledgeService } from '../src/knowledge/knowledge.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const file = process.argv[2];
if (!file) throw new Error('Usage: npm run knowledge:ingest -w apps/backend -- <file.json|--hotel>');
const docs: unknown = file === '--hotel' ? [] : JSON.parse(await readFile(file, 'utf8'));
if (!Array.isArray(docs)) throw new Error('Expected a JSON array.');
const db = new PrismaService(new ConfigService());
try {
  const knowledge = new KnowledgeService(db);
  if (file === '--hotel') {
    await knowledge.syncHotel();
    console.log('Hotel knowledge synchronized.');
  } else {
    for (const doc of docs) {
      if (String(doc?.id).startsWith('hotel:')) throw new Error('Reserved source ID');
      await knowledge.ingest(doc);
    }
    console.log('Processed documents:', docs.length);
  }
} catch {
  console.error('Import stopped. Check source format, pgvector and Gemini configuration.');
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
