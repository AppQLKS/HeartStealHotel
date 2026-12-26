const base = new URL(process.argv[2]);
if (base.protocol !== 'https:' || base.username || base.password) throw new Error('Expected an HTTPS origin');
const response = await fetch(new URL('/api/health', base), {
  redirect: 'error',
  signal: AbortSignal.timeout(10000),
});
if (!response.ok) throw new Error('Health probe returned HTTP ' + response.status);
const health = await response.json();
if (health.status !== 'ok' || health.database !== 'up') throw new Error('Backend or database is degraded');
console.log(base.origin, 'API OK, database up');
