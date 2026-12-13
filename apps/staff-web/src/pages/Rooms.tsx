import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { api } from '../api';
import { useStaff } from '../auth';
import { Icon, primaryButton } from '../components/ui';
import { useI18n } from '../i18n';

type RoomStatus = 'VACANT' | 'OCCUPIED' | 'CLEANING';

interface RoomStay {
  id: string;
  guestName: string;
  guests: number;
  checkIn: string;
  checkOut: string;
  checkoutRequested: boolean;
  /** Chỉ Lễ tân / Quản lý nhận được, và chỉ ở API chi tiết phòng */
  accessCode?: string;
}

interface Room {
  number: string;
  floor: number;
  type: string;
  status: RoomStatus;
  stay: RoomStay | null;
}

const MAX_NIGHTS = 60;
/** YYYY-MM-DD theo giờ máy (giờ khách sạn). */
const dayFromToday = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString('en-CA');
};
const nightsUntil = (date: string) =>
  Math.round((new Date(`${date}T00:00:00`).getTime() - new Date(`${dayFromToday(0)}T00:00:00`).getTime()) / 86_400_000);

const closeButton =
  'inline-flex items-center justify-center w-8 h-8 rounded bg-surface-low text-on-surface-variant border border-outline-variant hover:bg-surface-container hover:text-on-surface transition-colors';

function RoomTile({ room, selected, clickable, onSelect }: { room: Room; selected: boolean; clickable: boolean; onSelect: (n: string) => void }) {
  const { t } = useI18n();
  const occupied = room.status === 'OCCUPIED';
  const look = occupied
    ? selected
      ? 'bg-emerald-tint border-status-emerald ring-2 ring-status-emerald/30'
      : `bg-surface-low border-outline-variant ${clickable ? 'hover:border-status-emerald' : ''}`
    : room.status === 'CLEANING'
      ? 'bg-amber-tint/60 border-status-amber/50'
      : `bg-surface-container border-outline-variant ${selected ? 'ring-2 ring-primary/30 border-primary' : clickable ? 'hover:border-primary' : ''}`;
  const dot = occupied ? 'bg-status-emerald' : room.status === 'CLEANING' ? 'bg-status-amber' : 'bg-outline';
  const text = occupied
    ? room.stay?.checkoutRequested
      ? t('room.checkoutPending')
      : room.stay?.guestName
    : room.status === 'CLEANING'
      ? t('room.cleaning')
      : t('room.vacant');

  return (
    <button
      type="button"
      aria-disabled={!clickable}
      aria-pressed={selected}
      onClick={() => clickable && onSelect(room.number)}
      className={`rounded p-gutter-md border text-left transition-colors flex flex-col justify-between gap-2 min-h-[76px] ${
        clickable ? 'cursor-pointer' : 'cursor-default'
      } ${look}`}
    >
      <div className="flex items-center justify-between w-full">
        <span className="text-title-md tabular-nums">{room.number}</span>
        <span className={`w-2 h-2 rounded-full ${dot}`} aria-hidden="true" />
      </div>
      <span className="text-label-sm text-on-surface-variant truncate w-full">{text}</span>
    </button>
  );
}

/** Khung chung cho ngăn bên phải: tiêu đề phòng + nhãn trạng thái + nút đóng. */
function DrawerShell({ room, badge, badgeTone, onClose, children }: { room: Room; badge: string; badgeTone: string; onClose: () => void; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <aside aria-label={t('room.title', { number: room.number })} className="xl:col-span-4 panel !shadow-md p-gutter-xl flex flex-col gap-gutter-lg">
      <div className="flex items-start justify-between gap-gutter-md pb-gutter-md border-b border-outline-variant">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <h3 className="text-headline-md tabular-nums">{t('room.title', { number: room.number })}</h3>
            <span className={`text-label-sm px-2.5 py-0.5 rounded-full ${badgeTone}`}>{badge}</span>
          </div>
          <p className="text-body-sm text-on-surface-variant">{t('room.floor', { type: room.type, floor: room.floor })}</p>
        </div>
        <button type="button" onClick={onClose} aria-label={t('room.close')} className={closeButton}>
          <Icon name="close" className="text-[18px]" />
        </button>
      </div>
      {children}
    </aside>
  );
}

/** Phòng có khách: thông tin lưu trú + mã cửa (chỉ Lễ tân / Quản lý thấy mã, đổi mã và trả phòng). */
function StayDrawer({
  room,
  refreshKey,
  justCheckedIn,
  canCheckOut,
  onClose,
  onCheckedOut,
}: {
  room: Room;
  refreshKey: unknown;
  justCheckedIn: boolean;
  canCheckOut: boolean;
  onClose: () => void;
  onCheckedOut: (number: string) => void;
}) {
  const { t, fmtDate, apiError } = useI18n();
  const [detail, setDetail] = useState<Room | null>(null);
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    api<Room>(`/rooms/${room.number}`)
      .then((d) => {
        setDetail(d);
        setCode(d.stay?.accessCode ?? '');
      })
      .catch((e) => setNotice({ tone: 'error', text: apiError(e) }));
  }, [room.number, refreshKey, apiError]);

  useEffect(() => setNotice(null), [room.number]);

  const stay = detail?.stay ?? room.stay;
  if (!stay) return null;

  const copy = () => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const regenerate = async () => {
    if (!window.confirm(t('room.regenConfirm', { number: room.number }))) return;
    setNotice(null);
    try {
      const res = await api<{ accessCode: string }>(`/rooms/${room.number}/code`, { method: 'POST' });
      setCode(res.accessCode);
      setNotice({ tone: 'ok', text: t('room.regenerated') });
    } catch (e) {
      setNotice({ tone: 'error', text: apiError(e) });
    }
  };

  /** Trả phòng (SCRUM-48): đóng lượt lưu trú, khách bị đăng xuất, phòng chuyển Cần dọn. */
  const checkOut = async () => {
    if (!window.confirm(t('room.checkoutConfirm', { number: room.number, name: stay.guestName }))) return;
    setNotice(null);
    setCheckingOut(true);
    try {
      await api(`/rooms/${room.number}/checkout`, { method: 'POST' });
      onCheckedOut(room.number);
    } catch (e) {
      setNotice({ tone: 'error', text: apiError(e) });
      setCheckingOut(false);
    }
  };

  const short = { day: 'numeric', month: 'short' } as const;
  const guests = t(stay.guests > 1 ? 'room.guests' : 'room.guest', { n: stay.guests });

  return (
    <DrawerShell room={room} badge={t('room.occupied')} badgeTone="bg-emerald-tint text-on-emerald-tint" onClose={onClose}>
      {justCheckedIn && code && (
        <p role="status" className="flex items-start gap-2 p-gutter-md rounded bg-emerald-tint text-on-emerald-tint text-body-sm">
          <Icon name="check_circle" className="text-[18px] shrink-0" />
          {t('checkin.success')}
        </p>
      )}

      <div className="grid grid-cols-2 gap-gutter-md">
        <div className="flex flex-col gap-0.5">
          <span className="text-label-sm text-on-surface-variant">{t('room.primaryGuest')}</span>
          <span className="text-title-md">{stay.guestName}</span>
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-label-sm text-on-surface-variant">{t('room.stay')}</span>
          <span className="text-body-sm tabular-nums">
            {t('room.stayLabel', { from: fmtDate(stay.checkIn, short), to: fmtDate(stay.checkOut, short), guests })}
          </span>
        </div>
      </div>

      <div className="bg-surface-container border border-outline-variant rounded p-gutter-lg flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="text-label-md text-on-surface-variant whitespace-nowrap">{t('room.doorCode')}</span>
          <span className="text-label-sm text-on-blue-tint bg-blue-tint px-2 py-0.5 rounded-full shrink-0">{t('room.active')}</span>
        </div>
        {!code ? (
          <p className="flex items-center gap-2 text-body-sm text-on-surface-variant">
            <Icon name="lock" className="text-[16px]" />
            {t('room.codeHidden')}
          </p>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[22px] font-semibold tracking-wider tabular-nums whitespace-nowrap">{code}</span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button type="button" onClick={copy} className="btn-sm">
                <Icon name="content_copy" className="text-[15px]" />
                <span className="text-label-sm whitespace-nowrap">{copied ? t('room.copied') : t('room.copy')}</span>
              </button>
              <button type="button" onClick={regenerate} className="btn-sm">
                <Icon name="refresh" className="text-[15px]" />
                <span className="text-label-sm whitespace-nowrap">{t('room.regenerate')}</span>
              </button>
            </div>
          </div>
        )}
        {notice && (
          <p role={notice.tone === 'error' ? 'alert' : 'status'} className={`text-body-sm ${notice.tone === 'ok' ? 'text-on-emerald-tint' : 'text-on-error-tint'}`}>
            {notice.text}
          </p>
        )}
      </div>

      {canCheckOut && (
        <button type="button" onClick={checkOut} disabled={checkingOut} className={`w-full ${primaryButton}`}>
          <Icon name="logout" className="text-[18px]" />
          <span className="text-label-lg">{checkingOut ? t('room.checkoutBusy') : t('room.checkout')}</span>
        </button>
      )}
    </DrawerShell>
  );
}

/** Lễ tân nhận phòng cho khách mới: tên, số khách, ngày trả phòng -> server sinh mã cửa (SCRUM-52). */
function CheckInDrawer({ room, onClose, onDone }: { room: Room; onClose: () => void; onDone: (number: string) => void }) {
  const { t, apiError, fmtDate } = useI18n();
  const [name, setName] = useState('');
  const [guests, setGuests] = useState(1);
  const [checkOut, setCheckOut] = useState(dayFromToday(1));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const nights = nightsUntil(checkOut);

  useEffect(() => {
    setName('');
    setGuests(1);
    setCheckOut(dayFromToday(1));
    setError('');
  }, [room.number]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api(`/rooms/${room.number}/checkin`, { method: 'POST', json: { guestName: name, guests, checkOut } });
      onDone(room.number);
    } catch (err) {
      setError(apiError(err));
      setBusy(false);
    }
  };

  return (
    <DrawerShell room={room} badge={t('room.vacant')} badgeTone="bg-surface-container text-on-surface-variant" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-gutter-lg">
        <div className="flex flex-col gap-0.5">
          <h4 className="text-title-md">{t('checkin.title')}</h4>
          <p className="text-body-sm text-on-surface-variant">{t('checkin.hint')}</p>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-label-md">{t('checkin.name')}</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={80}
            autoComplete="off"
            placeholder={t('checkin.namePlaceholder')}
            className="input-field"
          />
        </label>

        <div className="grid grid-cols-2 gap-gutter-md">
          <label className="flex flex-col gap-1">
            <span className="text-label-md">{t('checkin.guests')}</span>
            <select value={guests} onChange={(e) => setGuests(Number(e.target.value))} className="input-field">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {t(n > 1 ? 'room.guests' : 'room.guest', { n })}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-label-md">{t('checkin.checkOut')}</span>
            <input
              type="date"
              value={checkOut}
              min={dayFromToday(1)}
              max={dayFromToday(MAX_NIGHTS)}
              onChange={(e) => setCheckOut(e.target.value)}
              required
              className="input-field"
            />
          </label>
        </div>

        <div className="flex items-center justify-between px-3 py-2 rounded bg-surface-container text-body-sm">
          <span className="text-on-surface-variant">{t('checkin.from', { date: fmtDate(new Date(), { weekday: 'short', month: 'short', day: 'numeric' }) })}</span>
          <span className="text-label-md tabular-nums">{nights > 0 ? t(nights > 1 ? 'checkin.nights' : 'checkin.night', { n: nights }) : '—'}</span>
        </div>

        {error && (
          <p role="alert" className="text-body-sm text-on-error-tint">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy || !name.trim() || nights < 1} className={`w-full ${primaryButton}`}>
          <Icon name="key" className="text-[18px]" />
          <span className="text-label-lg">{busy ? t('checkin.busy') : t('checkin.submit')}</span>
        </button>
      </form>
    </DrawerShell>
  );
}

/** Sơ đồ phòng: mọi bộ phận xem trạng thái; Lễ tân / Quản lý nhận phòng và xem, đổi mã cửa (SCRUM-21, SCRUM-52). */
export default function Rooms() {
  const me = useStaff();
  const { t, apiError } = useI18n();
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null); // phòng vừa nhận -> nhắc đưa mã cửa cho khách
  const [checkedOut, setCheckedOut] = useState<string | null>(null); // phòng vừa trả -> báo đã giao dọn phòng
  const canCheckIn = me.department === 'RECEPTION' || me.department === 'MANAGER';

  const load = useCallback(() => {
    api<Room[]>('/rooms')
      .then((list) => {
        setRooms(list);
        setError('');
      })
      .catch((e) => setError(apiError(e)));
  }, [apiError]);

  useEffect(load, [load]);

  const canOpen = (room: Room) => room.status === 'OCCUPIED' || (room.status === 'VACANT' && canCheckIn);
  const current = rooms?.find((r) => r.number === selected);
  const open = current && canOpen(current) ? current : null;
  const select = (number: string | null) => {
    setFresh(null);
    setCheckedOut(null);
    setSelected(number);
  };
  const count = (s: RoomStatus) => rooms?.filter((r) => r.status === s).length ?? 0;

  return (
    <section aria-label={t('room.gridTitle')} className="grid grid-cols-1 xl:grid-cols-12 gap-section items-start">
      <div className={`${open ? 'xl:col-span-8' : 'xl:col-span-12'} panel p-gutter-xl flex flex-col gap-gutter-lg`}>
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-headline-md">{t('room.gridTitle')}</h2>
            <p className="text-body-sm text-on-surface-variant">{canCheckIn ? t('room.gridHint') : t('room.gridHintStaff')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-md text-label-md text-on-surface-variant">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-status-emerald" />
              {t('room.occupied')} ({count('OCCUPIED')})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-outline" />
              {t('room.vacant')} ({count('VACANT')})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-status-amber" />
              {t('room.cleaning')} ({count('CLEANING')})
            </span>
          </div>
        </div>

        {error && (
          <p role="alert" className="p-gutter-md rounded bg-error-tint text-on-error-tint text-body-sm">
            {error}
          </p>
        )}
        {checkedOut && (
          <p role="status" className="flex items-start gap-2 p-gutter-md rounded bg-emerald-tint text-on-emerald-tint text-body-sm">
            <Icon name="check_circle" className="text-[18px] shrink-0" />
            {t('room.checkedOut', { number: checkedOut })}
          </p>
        )}
        {!rooms && !error && <p className="text-body-sm text-on-surface-variant">{t('common.loading')}</p>}
        {rooms && (
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 2xl:grid-cols-8 gap-gutter-md">
            {rooms.map((r) => (
              <RoomTile key={r.number} room={r} selected={r.number === open?.number} clickable={canOpen(r)} onSelect={select} />
            ))}
          </div>
        )}
      </div>

      {open?.status === 'OCCUPIED' && (
        <StayDrawer
          room={open}
          refreshKey={rooms}
          justCheckedIn={fresh === open.number}
          canCheckOut={canCheckIn}
          onClose={() => select(null)}
          onCheckedOut={(number) => {
            select(null);
            setCheckedOut(number);
            load();
          }}
        />
      )}
      {open?.status === 'VACANT' && (
        <CheckInDrawer
          room={open}
          onClose={() => select(null)}
          onDone={(number) => {
            load();
            setSelected(number);
            setFresh(number);
          }}
        />
      )}
    </section>
  );
}
