import { useState, useEffect } from 'react';
import { api } from '../api';
const categories = { policy: 'Nội quy', breakfast: 'Bữa sáng', amenity: 'Tiện ích', nearby: 'Địa điểm lân cận' };
type Entry = { title: string; content: string; category: keyof typeof categories; published: boolean };
type Article = Entry & { id: number; updatedAt: string };
const blank: Entry = { title: '', content: '', category: 'policy', published: false };
export default function Knowledge() {
  const [rows, setRows] = useState<Article[]>([]),
    [draft, setDraft] = useState<Entry>(blank),
    [id, select] = useState<number>(),
    [status, notify] = useState(''),
    [busy, lock] = useState(true),
    [search, filter] = useState('');
  useEffect(() => {
    const ctrl = new AbortController();
    api<Article[]>('/knowledge', { signal: ctrl.signal })
      .then((items) => {
        if (!ctrl.signal.aborted) setRows(items);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) notify('Không tải được dữ liệu. Hãy tải lại trang.');
      })
      .finally(() => {
        if (!ctrl.signal.aborted) lock(false);
      });
    return () => ctrl.abort();
  }, []);
  function edit(a?: Article) {
    select(a?.id);
    setDraft(a ? { title: a.title, content: a.content, category: a.category, published: a.published } : blank);
    notify('');
  }
  async function save(remove?: Article) {
    if (busy || (remove && !window.confirm('Xóa bài “' + remove.title + '”?'))) return;
    lock(true);
    notify('');
    try {
      if (remove) {
        await api('/knowledge/' + remove.id, { method: 'DELETE' });
        setRows((old) => old.filter((r) => r.id !== remove.id));
        if (id === remove.id) edit();
        notify('Đã xóa bài.');
      } else {
        const item = await api<Article>(id ? '/knowledge/' + id : '/knowledge', {
          method: id ? 'PUT' : 'POST',
          json: draft,
        });
        setRows((old) => [item, ...old.filter((r) => r.id !== item.id)]);
        edit();
        notify('Đã lưu nội dung.');
      }
    } catch {
      notify('Không lưu được. Kiểm tra nội dung và quyền quản lý rồi thử lại.');
    } finally {
      lock(false);
    }
  }
  const field = 'block w-full border rounded-lg p-3 mt-1';
  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-bold">Kho tri thức khách sạn</h1>
      <p>Chỉ công bố thông tin dành cho khách. Không nhập dữ liệu cá nhân hoặc thông tin nội bộ.</p>
      <p role="status">{busy ? 'Đang xử lý…' : status}</p>
      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <form
          className="panel p-5"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <fieldset disabled={busy} className="grid gap-4">
            <legend className="font-bold">{id ? 'Chỉnh sửa bài #' + id : 'Thêm bài'}</legend>
            <label>
              Chuyên mục
              <select
                className={field}
                value={draft.category}
                onChange={(e) => setDraft({ ...draft, category: e.target.value as Entry['category'] })}
              >
                {Object.entries(categories).map(([k, v]) => (
                  <option value={k} key={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Tiêu đề
              <input
                required
                className={field}
                maxLength={120}
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            </label>
            <label>
              Nội dung
              <textarea
                required
                className={field}
                rows={7}
                maxLength={4000}
                value={draft.content}
                onChange={(e) => setDraft({ ...draft, content: e.target.value })}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={draft.published}
                onChange={(e) => setDraft({ ...draft, published: e.target.checked })}
              />{' '}
              Công bố cho khách
            </label>
            <div className="flex gap-4">
              <button
                className="bg-primary text-on-primary rounded-lg px-5 py-2 disabled:opacity-50"
                disabled={!draft.title.trim() || !draft.content.trim()}
              >
                Lưu bài
              </button>
              <button type="button" onClick={() => edit()}>
                Hủy
              </button>
            </div>
          </fieldset>
        </form>
        <div className="space-y-3">
          <input
            aria-label="Tìm bài"
            className={field}
            placeholder="Tìm tiêu đề hoặc nội dung"
            value={search}
            onChange={(e) => filter(e.target.value)}
          />
          {!busy && !rows.length && <p>Chưa có bài viết.</p>}
          {rows
            .filter((r) => (r.title + ' ' + r.content).toLowerCase().includes(search.toLowerCase().trim()))
            .map((r) => (
              <article key={r.id} className="panel p-4 space-y-2 break-words">
                <small>
                  {categories[r.category]} · {r.published ? 'Đã công bố' : 'Bản nháp'}
                </small>
                <h2 className="font-semibold">{r.title}</h2>
                <p className="whitespace-pre-wrap">{r.content}</p>
                <button disabled={busy} className="underline mr-5" onClick={() => edit(r)}>
                  Sửa
                </button>
                <button disabled={busy} className="text-red-700 underline" onClick={() => save(r)}>
                  Xóa
                </button>
              </article>
            ))}
        </div>
      </div>
    </section>
  );
}
