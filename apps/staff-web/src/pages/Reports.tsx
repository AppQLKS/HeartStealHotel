import { useState } from 'react';
import { api } from '../api';
type Row = {
  department: string;
  count: number;
  cleaning: number;
  revenue: number;
  responseMinutes: number | null;
  completionMinutes: number | null;
};
export default function Reports() {
  const [date, setDate] = useState(new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10));
  const [days, setDays] = useState('1'),
    [rows, setRows] = useState<Row[]>([]),
    [error, setError] = useState(false),
    [busy, setBusy] = useState(false);
  const csv = [
    'Department,Requests,Cleaning,RevenueUSD,ResponseMin,CompletionMin',
    ...rows.map((r) =>
      [r.department, r.count, r.cleaning, r.revenue, r.responseMinutes, r.completionMinutes].join(','),
    ),
  ].join('\r\n');
  return (
    <section className="panel p-6 space-y-6">
      <h1 className="text-2xl font-bold">Báo cáo dịch vụ</h1>
      <form
        className="flex gap-4 flex-wrap"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setRows([]);
          setError(false);
          try {
            setRows(await api<Row[]>('/reports/services?date=' + date + '&days=' + days));
          } catch {
            setError(true);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Từ ngày{' '}
          <input
            required
            type="date"
            disabled={busy}
            value={date}
            onChange={(e) => {
              setRows([]);
              setDate(e.target.value);
            }}
          />
        </label>
        <select
          aria-label="Kỳ báo cáo"
          disabled={busy}
          value={days}
          onChange={(e) => {
            setRows([]);
            setDays(e.target.value);
          }}
        >
          <option value="1">1 ngày</option>
          <option value="7">7 ngày</option>
        </select>
        <button className="underline" disabled={busy}>
          {busy ? 'Đang tải…' : 'Xem báo cáo'}
        </button>
      </form>
      <p>
        Theo ngày tạo yêu cầu (giờ Việt Nam). Doanh thu chỉ tính đơn hoàn tất. Thời gian trung bình tính từ khi tạo đến
        khi nhận hoặc hoàn tất, bỏ qua mốc còn thiếu.
      </p>
      {error && <p role="alert">Không tải được báo cáo. Vui lòng thử lại.</p>}
      {rows.length > 0 && (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {rows.map((r) => (
              <article key={r.department} className="rounded-xl border p-5 space-y-2">
                <h2 className="font-bold">{r.department === 'KITCHEN' ? 'Bếp' : 'Buồng phòng'}</h2>
                <p>
                  {r.department === 'KITCHEN'
                    ? r.count + ' đơn F&B'
                    : r.cleaning + ' lượt dọn / ' + r.count + ' yêu cầu'}
                </p>
                <p>Doanh thu · ${r.revenue.toFixed(2)}</p>
                <p>Phản hồi (phút) · {r.responseMinutes ?? '—'}</p>
                <p>Hoàn tất (phút) · {r.completionMinutes ?? '—'}</p>
              </article>
            ))}
          </div>
          <a
            className="underline"
            download={'services-' + date + '-' + days + 'd.csv'}
            href={'data:text/csv;charset=utf-8,' + encodeURIComponent(csv)}
          >
            Xuất CSV
          </a>
        </>
      )}
    </section>
  );
}
