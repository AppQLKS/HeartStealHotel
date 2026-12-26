export function validateEnvironment(env: Record<string, string | undefined>) {
  if (env.NODE_ENV !== 'production') return env;
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32 || env.JWT_SECRET.startsWith('change-me-')) {
    throw new Error('Provide a dedicated production JWT_SECRET.');
  }
  if (!env.DATABASE_URL || new URL(env.DATABASE_URL).pathname === '/heartsteal_test') {
    throw new Error('Provide a production DATABASE_URL.');
  }
  const origins = (env.CORS_ORIGINS ?? '').split(',').map(s => s.trim());
  if (origins.some(s => !s.startsWith('https://') || new URL(s).origin !== s || s.includes('*'))) {
    throw new Error('CORS_ORIGINS must contain explicit HTTPS origins.');
  }
  return env;
}
