import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC biên dịch TypeScript kèm decorator metadata (Nest cần để inject dependency).
// Test e2e chạy trên CSDL thật (DATABASE_URL trong .env, mặc định Postgres nhúng của `npm run db:dev`).
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    globals: true,
    include: ['test/**/*.spec.ts'],
    setupFiles: ['dotenv/config'],
    fileParallelism: false,
    isolate: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
