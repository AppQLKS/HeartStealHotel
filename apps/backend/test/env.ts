// Never fall back to a developer's DATABASE_URL. resetState deletes all hotel data.
const url = new URL(process.env.TEST_DATABASE_URL ?? 'file:///missing');
if (!['postgres:', 'postgresql:'].includes(url.protocol) ||
    !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
    url.pathname !== '/heartsteal_test' || url.search || url.hash) {
  throw new Error('Set TEST_DATABASE_URL to a disposable local PostgreSQL database named heartsteal_test.');
}
process.env.DATABASE_URL = url.href;
process.env.JWT_SECRET = 'isolated-vitest-secret-never-used-in-production';
process.env.DEMO_STAFF_PASSWORD = 'shift2026';
process.env.GOOGLE_GENERATIVE_AI_API_KEY = '';
process.env.FCM_ENABLED = 'false';
