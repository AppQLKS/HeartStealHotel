import { validateEnvironment } from '../src/environment.js';

describe('SCRUM-49 production configuration', () => {
  const production = {
    NODE_ENV: 'production', CORS_ORIGINS: 'https://staff.example.org',
    JWT_SECRET: 'x'.repeat(48), DATABASE_URL: 'postgresql://db.example.org/heartsteal',
  };

  it('rejects development defaults and insecure origins', () => {
    expect(validateEnvironment(production)).toEqual(production);
    for (const override of [
      { JWT_SECRET: 'change-me-to-a-long-random-string' },
      { DATABASE_URL: 'postgresql://localhost/heartsteal_test' },
      { CORS_ORIGINS: 'http://localhost:5173' },
      { CORS_ORIGINS: '*' }, { CORS_ORIGINS: '' },
    ]) expect(() => validateEnvironment({ ...production, ...override })).toThrow();
    expect(validateEnvironment({ NODE_ENV: 'development' })).toBeDefined();
  });
});
