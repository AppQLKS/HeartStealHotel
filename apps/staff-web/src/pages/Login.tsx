import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import type { ApiError } from '../api';
import { useAuth } from '../auth';
import { Icon, primaryButton } from '../components/ui';
import { LanguageSwitch, useI18n } from '../i18n';
import type { MessageKey } from '../locales';

// Lỗi từ server (tiếng Anh) -> key bản dịch theo mã HTTP
const ERROR_KEYS: Record<number, MessageKey> = { 400: 'login.error.missing', 401: 'login.error.invalid', 429: 'error.429' };

export default function Login() {
  const { session, login, expired } = useAuth();
  const { t, apiError } = useI18n();
  const [id, setId] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  // Lưu key (hoặc lỗi gốc) để đổi ngôn ngữ thì thông báo đổi theo
  const [error, setError] = useState<{ key?: MessageKey; raw?: unknown } | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/';

  if (session?.token && !busy) return <Navigate to={from} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(id, password);
      navigate(from, { replace: true });
    } catch (err) {
      const status = (err as ApiError).status;
      setError(ERROR_KEYS[status] ? { key: ERROR_KEYS[status] } : { raw: err });
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-sidebar-surface px-4">
      <div className="w-full max-w-sm flex flex-col gap-section">
        <div className="flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md text-on-brand-slate">
            <div className="w-10 h-10 rounded bg-primary flex items-center justify-center shrink-0">
              <Icon name="apartment" className="text-[22px] text-on-primary" />
            </div>
            <div className="flex flex-col">
              <span className="text-title-md">HeartStealHotel</span>
              <span className="text-label-sm text-sidebar-muted">{t('brand.portal')}</span>
            </div>
          </div>
          <LanguageSwitch dark />
        </div>

        <form onSubmit={submit} className="panel p-gutter-xl flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-0.5">
            <h1 className="text-headline-lg">{t('login.title')}</h1>
            <p className="text-body-sm text-on-surface-variant">{t('login.subtitle')}</p>
          </div>

          {(error || expired) && (
            <p role="alert" className="flex items-start gap-2 p-gutter-md rounded bg-error-tint text-on-error-tint text-body-sm">
              <Icon name="error" className="text-[18px] shrink-0" />
              {error?.key ? t(error.key) : error ? apiError(error.raw) : t('login.expired')}
            </p>
          )}

          <label className="flex flex-col gap-1">
            <span className="text-label-md">{t('login.id')}</span>
            <input
              value={id}
              onChange={(e) => setId(e.target.value)}
              required
              autoFocus
              autoComplete="username"
              placeholder={t('login.idPlaceholder')}
              className="input-field"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-label-md">{t('login.password')}</span>
            <div className="relative flex items-center">
              <input
                type={showPwd ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                className="input-field pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                aria-label={showPwd ? t('login.hidePassword') : t('login.showPassword')}
                className="absolute right-1 w-8 h-8 inline-flex items-center justify-center rounded text-on-surface-variant hover:text-on-surface"
              >
                <Icon name={showPwd ? 'visibility_off' : 'visibility'} className="text-[18px]" />
              </button>
            </div>
          </label>

          <button type="submit" disabled={busy} className={`w-full ${primaryButton}`}>
            <Icon name="login" className="text-[18px]" />
            <span className="text-label-lg">{busy ? t('login.busy') : t('login.submit')}</span>
          </button>
        </form>
        <p className="text-center text-label-md text-sidebar-muted">{t('login.forgot')}</p>
      </div>
    </div>
  );
}
