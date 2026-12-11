import { useEffect, useState } from 'react';
import { api } from './api';

type Health = { status: string; database: string; time: string };

/** Trang tạm của bước scaffold: kiểm tra staff web gọi được backend. Các màn hình thật thêm ở các phần sau. */
export default function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Health>('/health').then(setHealth, (e: Error) => setError(e.message));
  }, []);

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-6 p-8">
      <div>
        <p className="text-sm font-semibold uppercase tracking-widest text-brand-500">HeartStealHotel</p>
        <h1 className="mt-1 text-3xl font-bold">Staff portal</h1>
        <p className="mt-2 text-slate-600">Lễ tân · Bếp · Buồng phòng · Quản lý</p>
      </div>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold">API status</h2>
        {error && <p className="mt-2 text-red-600">Không gọi được API: {error}</p>}
        {!error && !health && <p className="mt-2 text-slate-500">Đang kiểm tra…</p>}
        {health && (
          <dl className="mt-2 grid grid-cols-2 gap-y-1 text-sm">
            <dt className="text-slate-500">API</dt>
            <dd className="font-medium">{health.status}</dd>
            <dt className="text-slate-500">Database</dt>
            <dd className="font-medium">{health.database}</dd>
          </dl>
        )}
        <a className="mt-4 inline-block text-sm font-medium text-brand-600 hover:underline" href="http://localhost:4000/api/docs">
          Swagger API docs →
        </a>
      </section>
    </main>
  );
}
