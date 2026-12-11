// PostgreSQL nhúng cho máy phát triển (không cần cài Postgres hay Docker).
// Dữ liệu nằm ở apps/backend/.pgdata (đã gitignore). Ctrl+C để dừng.
// Khi dùng Neon thì không cần script này: chỉ cần đổi DATABASE_URL trong .env.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import EmbeddedPostgres from 'embedded-postgres';

const databaseDir = fileURLToPath(new URL('../.pgdata', import.meta.url));
const port = Number(process.env.DEV_DB_PORT) || 5433;
// UTF8 bắt buộc: Windows mặc định WIN1252, không lưu được tiếng Việt (tên khách, ghi chú)
const pg = new EmbeddedPostgres({
  databaseDir, user: 'postgres', password: 'postgres', port, persistent: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
});

const fresh = !existsSync(databaseDir);
if (fresh) await pg.initialise();
await pg.start();
// Tạo database UTF8 từ template0; database cũ tạo nhầm bảng mã khác (WIN1252) thì tạo lại (dữ liệu dev nạp lại bằng seed)
const admin = pg.getPgClient();
await admin.connect();
const { rows } = await admin.query("SELECT pg_encoding_to_char(encoding) AS enc FROM pg_database WHERE datname = 'heartsteal'");
if (rows[0] && rows[0].enc !== 'UTF8') {
  console.log(`[dev-db] Database heartsteal dùng bảng mã ${rows[0].enc}, tạo lại bằng UTF8. Chạy lại db:deploy và db:seed.`);
  await admin.query('DROP DATABASE heartsteal WITH (FORCE)');
}
if (!rows[0] || rows[0].enc !== 'UTF8') {
  await admin.query("CREATE DATABASE heartsteal TEMPLATE template0 ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C'");
}
await admin.end();
console.log(`[dev-db] PostgreSQL ready: postgresql://postgres:postgres@localhost:${port}/heartsteal`);
if (fresh) console.log('[dev-db] Lần đầu: chạy `npm run db:deploy -w apps/backend` rồi `npm run db:seed -w apps/backend`.');

const stop = async () => {
  await pg.stop();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
