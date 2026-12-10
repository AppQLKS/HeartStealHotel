// PostgreSQL nhúng cho máy phát triển (không cần cài Postgres hay Docker).
// Dữ liệu nằm ở apps/backend/.pgdata (đã gitignore). Ctrl+C để dừng.
// Khi dùng Neon thì không cần script này: chỉ cần đổi DATABASE_URL trong .env.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import EmbeddedPostgres from 'embedded-postgres';

const databaseDir = fileURLToPath(new URL('../.pgdata', import.meta.url));
const port = Number(process.env.DEV_DB_PORT) || 5433;
const pg = new EmbeddedPostgres({ databaseDir, user: 'postgres', password: 'postgres', port, persistent: true });

const fresh = !existsSync(databaseDir);
if (fresh) await pg.initialise();
await pg.start();
try {
  await pg.createDatabase('heartsteal');
} catch {
  // đã có database
}
console.log(`[dev-db] PostgreSQL ready: postgresql://postgres:postgres@localhost:${port}/heartsteal`);
if (fresh) console.log('[dev-db] Lần đầu: chạy `npm run db:deploy -w apps/backend` rồi `npm run db:seed -w apps/backend`.');

const stop = async () => {
  await pg.stop();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
