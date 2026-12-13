import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api } from '../api';
import { Icon, primaryButton } from '../components/ui';
import { useI18n } from '../i18n';
import type { MessageKey } from '../locales';

type MenuCategory = 'breakfast' | 'local' | 'drinks';
type FilterCategory = 'all' | MenuCategory;
type PanelMode = 'create' | 'edit';

interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  prepMinutes: number;
  category: MenuCategory;
  image: string | null;
  available: boolean;
}

interface DeleteResult {
  action: 'deleted' | 'hidden';
  item: MenuItem;
}

const CATEGORIES: MenuCategory[] = ['breakfast', 'local', 'drinks'];

const CATEGORY_BADGE: Record<MenuCategory, string> = {
  breakfast: 'bg-amber-tint text-on-amber-tint',
  local: 'bg-blue-tint text-on-blue-tint',
  drinks: 'bg-emerald-tint text-on-emerald-tint',
};

const fmtPrice = (price: number) => `$${price.toFixed(2)}`;

/** Ngăn bên phải: thêm món mới hoặc chỉnh sửa thông tin món. */
function MenuPanel({
  mode,
  item,
  onClose,
  onSaved,
}: {
  mode: PanelMode;
  item?: MenuItem;
  onClose: () => void;
  onSaved: (text: string, id: string, category: MenuCategory) => void;
}) {
  const { t, apiError } = useI18n();
  const [name, setName] = useState(item?.name ?? '');
  const [category, setCategory] = useState<MenuCategory>(item?.category ?? 'breakfast');
  const [price, setPrice] = useState(item ? String(item.price) : '');
  const [prepMinutes, setPrepMinutes] = useState(item ? String(item.prepMinutes) : '10');
  const [description, setDescription] = useState(item?.description ?? '');
  const [image, setImage] = useState(item?.image ?? '');
  const [available, setAvailable] = useState(item?.available ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');

    const payload = {
      name,
      category,
      price: Number(price),
      prepMinutes: Number(prepMinutes),
      description,
      image: image.trim() ? image.trim() : null,
      available,
    };

    try {
      if (mode === 'create') {
        const created = await api<MenuItem>('/menu', { method: 'POST', json: payload });
        onSaved(t('menu.created', { name: created.name }), created.id, created.category);
      } else if (item) {
        const updated = await api<MenuItem>(`/menu/${item.id}`, { method: 'PATCH', json: payload });
        onSaved(t('menu.updated', { name: updated.name }), updated.id, updated.category);
      }
    } catch (err) {
      setError(apiError(err));
      setBusy(false);
    }
  };

  const title = mode === 'create' ? t('menu.addTitle') : t('menu.editTitle');
  const submitLabel = mode === 'create' ? t('menu.create') : t('menu.save');

  return (
    <aside aria-label={title} className="xl:col-span-4 panel !shadow-md p-gutter-xl flex flex-col gap-gutter-lg">
      <div className="flex items-start justify-between gap-gutter-md pb-gutter-md border-b border-outline-variant">
        <div className="flex flex-col gap-1">
          <h3 className="text-headline-md">{title}</h3>
          {item && (
            <p className="text-body-sm text-on-surface-variant">
              {item.name} · <span className="font-mono">{item.id}</span>
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('menu.close')}
          className="inline-flex items-center justify-center w-8 h-8 rounded bg-surface-low text-on-surface-variant border border-outline-variant hover:bg-surface-container hover:text-on-surface transition-colors"
        >
          <Icon name="close" className="text-[18px]" />
        </button>
      </div>

      <form onSubmit={submit} className="flex flex-col gap-gutter-lg">
        <label className="flex flex-col gap-1">
          <span className="text-label-md">{t('menu.name')}</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={80}
            autoComplete="off"
            placeholder={t('menu.namePlaceholder')}
            className="input-field"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-label-md">{t('menu.category')}</span>
          <select value={category} onChange={(e) => setCategory(e.target.value as MenuCategory)} className="input-field">
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(`menu.cat.${c}` as MessageKey)}
              </option>
            ))}
          </select>
        </label>

        <div className="grid grid-cols-2 gap-gutter-md">
          <label className="flex flex-col gap-1">
            <span className="text-label-md">{t('menu.price')}</span>
            <input
              type="number"
              step="0.01"
              min="0.01"
              max="100000"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              required
              placeholder="12.50"
              className="input-field tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-label-md">{t('menu.prep')}</span>
            <input
              type="number"
              step="1"
              min="1"
              max="240"
              value={prepMinutes}
              onChange={(e) => setPrepMinutes(e.target.value)}
              required
              className="input-field tabular-nums"
            />
          </label>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-label-md">{t('menu.description')}</span>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={240}
            placeholder={t('menu.descriptionPlaceholder')}
            className="input-field resize-none"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-label-md">{t('menu.image')}</span>
          <input
            type="url"
            value={image}
            onChange={(e) => setImage(e.target.value)}
            maxLength={1000}
            placeholder={t('menu.imagePlaceholder')}
            className="input-field"
          />
        </label>

        <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={available}
            onChange={(e) => setAvailable(e.target.checked)}
            className="rounded border-outline text-primary focus:ring-primary"
          />
          <span className="text-body-sm">{t('menu.availableField')}</span>
        </label>

        {error && (
          <p role="alert" className="text-body-sm text-on-error-tint">
            {error}
          </p>
        )}

        <button type="submit" disabled={busy} className={`w-full ${primaryButton}`}>
          <Icon name={mode === 'create' ? 'add' : 'save'} className="text-[18px]" />
          <span className="text-label-lg">{busy ? t('menu.saving') : submitLabel}</span>
        </button>
      </form>
    </aside>
  );
}

/** Quản lý thực đơn (Quản lý & Lễ tân; route bọc bởi <RequireRole roles={['MANAGER', 'RECEPTION']}>). */
export default function Menu() {
  const { t, apiError } = useI18n();
  const [items, setItems] = useState<MenuItem[] | null>(null);
  const [filter, setFilter] = useState<FilterCategory>('all');
  const [panel, setPanel] = useState<{ mode: PanelMode; item?: MenuItem } | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    api<MenuItem[]>('/menu')
      .then(setItems)
      .catch((e) => setMessage({ tone: 'error', text: apiError(e) }));
  }, [apiError]);

  useEffect(load, [load]);

  const open = (mode: PanelMode, item?: MenuItem) => {
    setMessage(null);
    setPanel({ mode, item });
  };

  const toggleAvailable = async (item: MenuItem) => {
    const next = !item.available;
    setBusyId(item.id);
    setMessage(null);
    try {
      const updated = await api<MenuItem>(`/menu/${item.id}/available`, {
        method: 'PATCH',
        json: { available: next },
      });
      setItems((prev) => prev?.map((m) => (m.id === updated.id ? updated : m)) ?? null);
      setMessage({
        tone: 'ok',
        text: t(next ? 'menu.markedAvailable' : 'menu.markedUnavailable', { name: updated.name }),
      });
    } catch (e) {
      setMessage({ tone: 'error', text: apiError(e) });
    } finally {
      setBusyId(null);
    }
  };

  const removeItem = async (item: MenuItem) => {
    if (!window.confirm(t('menu.confirmDelete', { name: item.name }))) return;
    setBusyId(item.id);
    setMessage(null);
    try {
      const res = await api<DeleteResult>(`/menu/${item.id}`, { method: 'DELETE' });
      if (panel?.item?.id === item.id) setPanel(null);
      setMessage({
        tone: 'ok',
        text: t(res.action === 'deleted' ? 'menu.deleted' : 'menu.hidden', { name: res.item.name }),
      });
      load();
    } catch (e) {
      setMessage({ tone: 'error', text: apiError(e) });
    } finally {
      setBusyId(null);
    }
  };

  const availableCount = items?.filter((m) => m.available).length ?? 0;
  const visible = items ? (filter === 'all' ? items : items.filter((m) => m.category === filter)) : null;
  const countByCat = (c: FilterCategory) =>
    !items ? 0 : c === 'all' ? items.length : items.filter((m) => m.category === c).length;

  // Khi mở ngăn bên phải, bảng hẹp lại: ẩn cột thời gian chuẩn bị trên màn hình vừa để giữ nút gọn
  const prepCol = panel ? 'hidden 2xl:table-cell' : '';
  const actionLabel = panel ? 'sr-only' : '';

  return (
    <section aria-label={t('menu.title')} className="grid grid-cols-1 xl:grid-cols-12 gap-section items-start">
      <div className={`${panel ? 'xl:col-span-8' : 'xl:col-span-12'} panel flex flex-col`}>
        <div className="p-gutter-xl border-b border-outline-variant flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-headline-md">{t('menu.title')}</h2>
            <p className="text-body-sm text-on-surface-variant">
              {items ? t('menu.summary', { a: availableCount, b: items.length }) : t('common.loading')}
            </p>
          </div>
          <button type="button" onClick={() => open('create')} className={primaryButton}>
            <Icon name="add" className="text-[18px]" />
            <span className="text-label-lg whitespace-nowrap">{t('menu.add')}</span>
          </button>
        </div>

        {/* Bộ lọc theo danh mục */}
        <div className="px-gutter-xl py-gutter-md border-b border-outline-variant flex flex-wrap items-center gap-2">
          {(['all', ...CATEGORIES] as FilterCategory[]).map((cat) => {
            const active = filter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setFilter(cat)}
                className={`px-3 py-1.5 rounded-full text-label-md transition-colors ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {t(`menu.cat.${cat}` as MessageKey)}
                {items && <span className="ml-1.5 opacity-80 tabular-nums">({countByCat(cat)})</span>}
              </button>
            );
          })}
        </div>

        {message && (
          <p
            role={message.tone === 'error' ? 'alert' : 'status'}
            className={`mx-gutter-xl mt-gutter-md flex items-start gap-2 p-gutter-md rounded text-body-sm ${
              message.tone === 'ok' ? 'bg-emerald-tint text-on-emerald-tint' : 'bg-error-tint text-on-error-tint'
            }`}
          >
            <Icon name={message.tone === 'ok' ? 'check_circle' : 'error'} className="text-[18px] shrink-0" />
            {message.text}
          </p>
        )}

        <div className="w-full overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-outline-variant bg-surface text-label-md text-on-surface-variant">
                <th scope="col" className="py-3 px-4 whitespace-nowrap font-medium">
                  {t('menu.col.item')}
                </th>
                <th scope="col" className="py-3 px-4 whitespace-nowrap font-medium">
                  {t('menu.col.category')}
                </th>
                <th scope="col" className="py-3 px-4 whitespace-nowrap font-medium">
                  {t('menu.col.price')}
                </th>
                <th scope="col" className={`py-3 px-4 whitespace-nowrap font-medium ${prepCol}`}>
                  {t('menu.col.prep')}
                </th>
                <th scope="col" className="py-3 px-4 whitespace-nowrap font-medium">
                  {t('menu.col.status')}
                </th>
                <th scope="col" className="py-3 px-4 text-right whitespace-nowrap font-medium">
                  {t('common.action')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {visible && visible.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 px-4 text-center text-body-sm text-on-surface-variant">
                    {t('menu.empty')}
                  </td>
                </tr>
              )}
              {visible?.map((item) => {
                const isBusy = busyId === item.id;
                return (
                  <tr
                    key={item.id}
                    className={`transition-colors ${item.id === highlight ? 'bg-emerald-tint/50' : 'hover:bg-surface'} ${
                      item.available ? '' : '[&>td:first-child]:opacity-60'
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3 min-w-[200px]">
                        {item.image ? (
                          <img
                            src={item.image}
                            alt={item.name}
                            className="w-10 h-10 rounded object-cover bg-surface-container border border-outline-variant shrink-0"
                          />
                        ) : (
                          <span className="w-10 h-10 rounded bg-surface-container border border-outline-variant text-on-surface-variant flex items-center justify-center shrink-0">
                            <Icon name="restaurant_menu" className="text-[18px]" />
                          </span>
                        )}
                        <div className="flex flex-col min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-body-md font-medium truncate">{item.name}</span>
                            <span className="font-mono text-mono-sm text-on-surface-variant shrink-0">{item.id}</span>
                          </div>
                          {item.description && (
                            <span className="text-body-sm text-on-surface-variant truncate max-w-md">{item.description}</span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-label-sm ${CATEGORY_BADGE[item.category]}`}>
                        {t(`menu.cat.${item.category}` as MessageKey)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-body-md font-medium tabular-nums whitespace-nowrap">{fmtPrice(item.price)}</td>
                    <td className={`py-3 px-4 text-body-sm text-on-surface-variant tabular-nums whitespace-nowrap ${prepCol}`}>
                      {t('menu.prepMinutes', { n: item.prepMinutes })}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={item.available}
                        aria-label={t('menu.toggleLabel', { name: item.name })}
                        disabled={isBusy}
                        onClick={() => toggleAvailable(item)}
                        className="inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                      >
                        <span
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                            item.available ? 'bg-status-emerald' : 'bg-outline'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                              item.available ? 'translate-x-4.5' : 'translate-x-1'
                            }`}
                          />
                        </span>
                        <span
                          className={`text-label-sm ${
                            item.available ? 'text-on-emerald-tint' : 'text-on-surface-variant'
                          }`}
                        >
                          {t(item.available ? 'menu.inStock' : 'menu.outOfStock')}
                        </span>
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button type="button" onClick={() => open('edit', item)} className="btn-sm" title={t('menu.edit')}>
                          <Icon name="edit" className="text-[15px]" />
                          <span className={`text-label-sm whitespace-nowrap ${actionLabel}`}>{t('menu.edit')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => removeItem(item)}
                          disabled={isBusy}
                          className="btn-sm !text-on-error-tint disabled:opacity-50"
                          title={t('menu.delete')}
                        >
                          <Icon name="delete" className="text-[15px]" />
                          <span className={`text-label-sm whitespace-nowrap ${actionLabel}`}>{t('menu.delete')}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {panel && (
        <MenuPanel
          key={`${panel.mode}-${panel.item?.id ?? 'new'}`}
          mode={panel.mode}
          item={panel.item}
          onClose={() => setPanel(null)}
          onSaved={(text, id, savedCategory) => {
            setPanel(null);
            setMessage({ tone: 'ok', text });
            if (filter !== 'all' && filter !== savedCategory) setFilter(savedCategory);
            setHighlight(id);
            setTimeout(() => setHighlight(null), 2500);
            load();
          }}
        />
      )}
    </section>
  );
}
