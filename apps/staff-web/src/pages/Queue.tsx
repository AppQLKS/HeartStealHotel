import { io } from 'socket.io-client';
import { useCallback, useEffect, useState } from 'react';
import { api, loadSession, type ApiError, type Department } from '../api';
import { useStaff } from '../auth';
import { Icon, initials } from '../components/ui';
import { useI18n } from '../i18n';
import type { MessageKey } from '../locales';

type QueueDepartment = Extract<Department, 'KITCHEN' | 'HOUSEKEEPING'>;
type RequestType = 'FOOD' | 'HOUSEKEEPING' | 'AMENITY';
type RequestStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
type StatusTab = 'ALL' | RequestStatus;

interface RequestItem {
  id: number;
  menuItemId: string | null;
  amenity: string | null;
  name: string;
  qty: number;
  price: number | null;
}

interface StaffRequest {
  id: number;
  roomNumber: string;
  type: RequestType;
  department: QueueDepartment;
  kind: string | null;
  title: string;
  note: string | null;
  status: RequestStatus;
  assignedTo: { id: string; name: string; department: Department } | null;
  scheduledFor: string | null;
  claimedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  items: RequestItem[];
}

const POLL_INTERVAL_MS = 12_000;
const STATUS_TABS: StatusTab[] = ['ALL', 'PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];
const STATUS_ORDER: Record<RequestStatus, number> = {
  PENDING: 0,
  IN_PROGRESS: 1,
  COMPLETED: 2,
  CANCELLED: 3,
};

const STATUS_STYLE: Record<RequestStatus, { pill: string; dot: string }> = {
  PENDING: { pill: 'bg-amber-tint text-on-amber-tint', dot: 'bg-status-amber' },
  IN_PROGRESS: { pill: 'bg-blue-tint text-on-blue-tint', dot: 'bg-status-blue' },
  COMPLETED: { pill: 'bg-emerald-tint text-on-emerald-tint', dot: 'bg-status-emerald' },
  CANCELLED: { pill: 'bg-surface-container text-on-surface-variant', dot: 'bg-outline' },
};

function formatItems(items: RequestItem[]) {
  return items.map((i) => (i.qty > 1 ? `${i.qty}× ${i.name}` : i.name)).join(' · ');
}

function formatScheduledTime(iso: string, lang: 'en' | 'vi') {
  return new Date(iso).toLocaleTimeString(lang === 'vi' ? 'vi-VN' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Trang hàng chờ dùng chung cho Bếp (/kitchen) và Buồng phòng (/housekeeping) (SCRUM-26).
 * Tải lại khi có sự kiện, dự phòng mỗi 12 giây.
 */
export default function Queue({ department }: { department: QueueDepartment }) {
  const me = useStaff();
  const { lang, t, apiError } = useI18n();
  const [requests, setRequests] = useState<StaffRequest[] | null>(null);
  const [tab, setTab] = useState<StatusTab>('ALL');
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [highlightId, setHighlightId] = useState<number | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const isSupervisor = me.department === 'RECEPTION' || me.department === 'MANAGER';
  const isManager = me.department === 'MANAGER';

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const list = await api<StaffRequest[]>(`/requests?department=${department}`);
        setRequests(list);
      } catch (e) {
        if (!silent) setMessage({ tone: 'error', text: apiError(e) });
      } finally {
        if (!silent) setRefreshing(false);
      }
    },
    [department, apiError],
  );

  // Chuyển giữa /kitchen và /housekeeping -> đặt lại bộ lọc & tải mới
  useEffect(() => {
    setRequests(null);
    setTab('ALL');
    setMessage(null);
    void load(false);
    const timer = window.setInterval(() => void load(true), POLL_INTERVAL_MS);
    const socket = io({
      transports: ['websocket'],
      auth: { token: loadSession()?.token, queue: department },
    });
    const refresh = () => void load(true);
    socket.on('connect', refresh);
    socket.on('queue.changed', refresh);
    return () => {
      socket.off('connect', refresh);
      socket.off('queue.changed', refresh);
      socket.disconnect();
      window.clearInterval(timer);
    };
  }, [load, department]);

  const flashRow = (id: number) => {
    setHighlightId(id);
    window.setTimeout(() => setHighlightId((cur) => (cur === id ? null : cur)), 2500);
  };

  const replaceRow = (updated: StaffRequest) => {
    setRequests((prev) => prev?.map((r) => (r.id === updated.id ? updated : r)) ?? null);
  };

  const claim = async (req: StaffRequest) => {
    setBusyId(req.id);
    setMessage(null);
    try {
      const updated = await api<StaffRequest>(`/requests/${req.id}/claim`, { method: 'POST' });
      replaceRow(updated);
      flashRow(updated.id);
      setMessage({ tone: 'ok', text: t('queue.claimed', { id: updated.id }) });
    } catch (e) {
      const err = e as Partial<ApiError>;
      setMessage({ tone: 'error', text: `REQ-${req.id}: ${apiError(e)}` });
      if (err?.status === 409) void load(true);
    } finally {
      setBusyId(null);
    }
  };

  const complete = async (req: StaffRequest) => {
    setBusyId(req.id);
    setMessage(null);
    try {
      const updated = await api<StaffRequest>(`/requests/${req.id}/status`, {
        method: 'PATCH',
        json: { status: 'COMPLETED' },
      });
      replaceRow(updated);
      flashRow(updated.id);
      setMessage({
        tone: 'ok',
        text:
          updated.kind === 'turnover'
            ? t('queue.completedTurnover', { id: updated.id, room: updated.roomNumber })
            : t('queue.completed', { id: updated.id }),
      });
    } catch (e) {
      const err = e as Partial<ApiError>;
      setMessage({ tone: 'error', text: `REQ-${req.id}: ${apiError(e)}` });
      if (err?.status === 409) void load(true);
    } finally {
      setBusyId(null);
    }
  };

  const release = async (req: StaffRequest) => {
    if (!window.confirm(t('queue.confirmRelease', { id: req.id }))) return;
    setBusyId(req.id);
    setMessage(null);
    try {
      const updated = await api<StaffRequest>(`/requests/${req.id}/status`, {
        method: 'PATCH',
        json: { status: 'PENDING' },
      });
      replaceRow(updated);
      flashRow(updated.id);
      setMessage({ tone: 'ok', text: t('queue.released', { id: updated.id }) });
    } catch (e) {
      const err = e as Partial<ApiError>;
      setMessage({ tone: 'error', text: `REQ-${req.id}: ${apiError(e)}` });
      if (err?.status === 409) void load(true);
    } finally {
      setBusyId(null);
    }
  };

  const cancel = async (req: StaffRequest) => {
    const reason = window.prompt(t('queue.cancelPrompt', { id: req.id }), '');
    if (reason === null) return;
    setBusyId(req.id);
    setMessage(null);
    try {
      const updated = await api<StaffRequest>(`/requests/${req.id}/status`, {
        method: 'PATCH',
        json: { status: 'CANCELLED', ...(reason.trim() && { reason: reason.trim() }) },
      });
      replaceRow(updated);
      flashRow(updated.id);
      setMessage({ tone: 'ok', text: t('queue.cancelled', { id: updated.id }) });
    } catch (e) {
      const err = e as Partial<ApiError>;
      setMessage({ tone: 'error', text: `REQ-${req.id}: ${apiError(e)}` });
      if (err?.status === 409) void load(true);
    } finally {
      setBusyId(null);
    }
  };

  const elapsed = (iso: string) => {
    const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
    if (mins < 1) return t('queue.justNow');
    if (mins < 60) return t('queue.minsAgo', { n: mins });
    const hours = Math.floor(mins / 60);
    if (hours < 24) return t('queue.hoursAgo', { n: hours });
    return t('queue.daysAgo', { n: Math.floor(hours / 24) });
  };

  const count = (status: StatusTab) =>
    !requests ? 0 : status === 'ALL' ? requests.length : requests.filter((r) => r.status === status).length;

  const visible = requests
    ? requests
        .filter((r) => tab === 'ALL' || r.status === tab)
        .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || b.createdAt.localeCompare(a.createdAt))
    : null;

  const title = t(department === 'KITCHEN' ? 'queue.kitchenTitle' : 'queue.housekeepingTitle');

  return (
    <section aria-label={title} className="panel flex flex-col">
      <div className="p-gutter-xl border-b border-outline-variant flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-headline-md">{title}</h2>
          <p className="text-body-sm text-on-surface-variant">
            {requests
              ? t('queue.summary', {
                  pending: count('PENDING'),
                  inProgress: count('IN_PROGRESS'),
                  completed: count('COMPLETED'),
                })
              : t('common.loading')}
          </p>
        </div>

        <div className="flex items-center gap-gutter-md">
          <span className="hidden sm:inline-flex items-center gap-1.5 text-label-sm text-on-surface-variant">
            <span className="w-2 h-2 rounded-full bg-status-emerald" aria-hidden="true" />
            {t('queue.autoRefresh')}
          </span>
          <button type="button" onClick={() => void load(false)} disabled={refreshing} className="btn-sm disabled:opacity-60">
            <Icon name="refresh" className={`text-[16px] ${refreshing ? 'animate-spin' : ''}`} />
            <span className="text-label-md whitespace-nowrap">{t('queue.refresh')}</span>
          </button>
        </div>
      </div>

      {/* Bộ lọc theo trạng thái */}
      <div
        role="tablist"
        aria-label={title}
        className="px-gutter-xl py-gutter-md border-b border-outline-variant flex flex-wrap items-center gap-2"
      >
        {STATUS_TABS.map((status) => {
          const active = tab === status;
          return (
            <button
              key={status}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(status)}
              className={`px-3 py-1.5 rounded-full text-label-md transition-colors ${
                active ? 'bg-primary text-on-primary' : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {t(`queue.tab.${status}` as MessageKey)}
              {requests && <span className="ml-1.5 opacity-80 tabular-nums">({count(status)})</span>}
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
                {t('queue.col.id')}
              </th>
              <th scope="col" className="py-3 px-4 whitespace-nowrap font-medium">
                {t('queue.col.room')}
              </th>
              <th scope="col" className="py-3 px-4 whitespace-nowrap font-medium">
                {t('queue.col.details')}
              </th>
              <th scope="col" className="py-3 px-4 whitespace-nowrap font-medium">
                {t('queue.col.time')}
              </th>
              <th scope="col" className="py-3 px-4 whitespace-nowrap font-medium">
                {t('queue.col.staff')}
              </th>
              <th scope="col" className="py-3 px-4 whitespace-nowrap font-medium">
                {t('queue.col.status')}
              </th>
              <th scope="col" className="py-3 px-4 text-right whitespace-nowrap font-medium">
                {t('common.action')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant">
            {visible && visible.length === 0 && (
              <tr>
                <td colSpan={7} className="py-10 px-4 text-center text-body-sm text-on-surface-variant">
                  {t('queue.empty')}
                </td>
              </tr>
            )}
            {visible?.map((r) => {
              const isBusy = busyId === r.id;
              const isMine = r.assignedTo?.id === me.id;
              const canManageInProgress = isMine || isManager;
              const badge = STATUS_STYLE[r.status];

              return (
                <tr
                  key={r.id}
                  className={`transition-colors ${r.id === highlightId ? 'bg-emerald-tint/50' : 'hover:bg-surface'} ${
                    r.status === 'CANCELLED' ? 'opacity-65' : ''
                  }`}
                >
                  <td className="py-3.5 px-4 font-mono text-mono-sm text-on-surface-variant tabular-nums whitespace-nowrap">
                    REQ-{r.id}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <span className="text-title-md tabular-nums">{r.roomNumber}</span>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex flex-col gap-1 min-w-[240px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-body-md font-medium">{r.title}</span>
                        {r.kind === 'turnover' && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-label-sm bg-amber-tint text-on-amber-tint">
                            {t('queue.turnover')}
                          </span>
                        )}
                        {r.type === 'AMENITY' && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-label-sm bg-surface-container text-on-surface-variant">
                            {t('queue.amenity')}
                          </span>
                        )}
                        {r.scheduledFor && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-label-sm bg-blue-tint text-on-blue-tint tabular-nums">
                            <Icon name="schedule" className="text-[13px]" />
                            {t('queue.scheduled', { time: formatScheduledTime(r.scheduledFor, lang) })}
                          </span>
                        )}
                      </div>
                      {r.items.length > 0 && <span className="text-body-sm text-on-surface">{formatItems(r.items)}</span>}
                      {r.note && <span className="text-body-sm text-on-surface-variant">{t('queue.note', { note: r.note })}</span>}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <span
                      title={new Date(r.createdAt).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')}
                      className="inline-flex items-center px-2.5 py-1 rounded-sm bg-surface-container text-on-surface-variant text-label-sm tabular-nums"
                    >
                      {elapsed(r.createdAt)}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    {r.assignedTo ? (
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-full bg-brand-slate text-on-brand-slate flex items-center justify-center text-label-sm shrink-0">
                          {initials(r.assignedTo.name)}
                        </span>
                        <span className="text-body-sm">
                          {r.assignedTo.name}
                          {isMine && <span className="text-label-sm text-on-surface-variant"> {t('staffAdmin.you')}</span>}
                        </span>
                      </div>
                    ) : (
                      <span className="text-body-sm text-on-surface-variant">{t('queue.unassigned')}</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-label-sm ${badge.pill}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} aria-hidden="true" />
                      {t(`queue.status.${r.status}` as MessageKey)}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      {r.status === 'PENDING' && (
                        <>
                          <button
                            type="button"
                            onClick={() => void claim(r)}
                            disabled={isBusy}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-primary text-on-primary hover:bg-on-blue-tint disabled:opacity-50 transition-colors"
                          >
                            <Icon name="lock" className="text-[15px]" />
                            <span className="text-label-lg">{isBusy ? t('queue.claiming') : t('queue.claim')}</span>
                          </button>
                          {isSupervisor && (
                            <button
                              type="button"
                              onClick={() => void cancel(r)}
                              disabled={isBusy}
                              title={t('queue.cancel')}
                              className="btn-sm !text-on-error-tint disabled:opacity-50"
                            >
                              <Icon name="close" className="text-[15px]" />
                              <span className="text-label-sm">{t('queue.cancel')}</span>
                            </button>
                          )}
                        </>
                      )}

                      {r.status === 'IN_PROGRESS' && (
                        <>
                          {canManageInProgress ? (
                            <>
                              <button
                                type="button"
                                onClick={() => void complete(r)}
                                disabled={isBusy}
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-status-emerald text-white hover:opacity-90 disabled:opacity-50 transition-opacity"
                              >
                                <Icon name="check_circle" className="text-[15px]" />
                                <span className="text-label-lg">{isBusy ? t('queue.completing') : t('queue.complete')}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void release(r)}
                                disabled={isBusy}
                                title={t('queue.release')}
                                className="btn-sm disabled:opacity-50"
                              >
                                <Icon name="undo" className="text-[15px]" />
                                <span className="text-label-sm">{t('queue.release')}</span>
                              </button>
                            </>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-surface-container text-on-surface-variant border border-outline-variant text-label-md">
                              <Icon name="verified_user" className="text-[15px]" />
                              {t('queue.locked')}
                            </span>
                          )}
                          {isSupervisor && (
                            <button
                              type="button"
                              onClick={() => void cancel(r)}
                              disabled={isBusy}
                              title={t('queue.cancel')}
                              className="btn-sm !text-on-error-tint disabled:opacity-50"
                            >
                              <Icon name="close" className="text-[15px]" />
                              <span className="text-label-sm">{t('queue.cancel')}</span>
                            </button>
                          )}
                        </>
                      )}

                      {r.status === 'COMPLETED' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-label-md text-on-emerald-tint">
                          <Icon name="done_all" className="text-[16px]" />
                          {t('queue.done')}
                        </span>
                      )}

                      {r.status === 'CANCELLED' && (
                        <span className="text-label-md text-on-surface-variant">{t('queue.cancelledLabel')}</span>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
