import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { ApiError, Department } from './api';
import { en, serverErrorPatternsVi, serverErrorVi, vi, type MessageKey } from './locales';

// Đa ngôn ngữ cho staff web: 'en' | 'vi'. Lưu lựa chọn ở localStorage.
export type Lang = 'en' | 'vi';
const STORAGE_KEY = 'heartsteal.lang';
export const LANGUAGES: { id: Lang; label: string; name: string }[] = [
  { id: 'en', label: 'EN', name: 'English' },
  { id: 'vi', label: 'VI', name: 'Tiếng Việt' },
];
const dictionaries: Record<Lang, Record<MessageKey, string>> = { en, vi };
const LOCALES: Record<Lang, string> = { en: 'en-US', vi: 'vi-VN' };

type Vars = Record<string, string | number>;
const fill = (text: string, vars?: Vars) => (vars ? text.replace(/\{(\w+)\}/g, (m, k) => String(vars[k] ?? m)) : text);

function initialLanguage(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'vi') return saved;
  } catch {
    /* storage bị chặn */
  }
  return navigator.language.toLowerCase().startsWith('vi') ? 'vi' : 'en';
}

interface I18nValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: MessageKey, vars?: Vars) => string;
  /** Tên bộ phận theo ngôn ngữ ('RECEPTION' -> 'Lễ tân'). */
  dept: (department: Department) => string;
  fmtDate: (date: Date | string, opts?: Intl.DateTimeFormatOptions) => string;
  /** Thông báo lỗi từ API (server trả tiếng Anh) theo ngôn ngữ đang chọn. */
  apiError: (e: unknown) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLanguage);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* bỏ qua */
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const value = useMemo<I18nValue>(() => {
    const t = (key: MessageKey, vars?: Vars) => fill(dictionaries[lang][key] ?? en[key] ?? key, vars);
    const dept = (d: Department) => t(`dept.${d.toLowerCase()}` as MessageKey);
    const fmtDate = (date: Date | string, opts?: Intl.DateTimeFormatOptions) => new Date(date).toLocaleDateString(LOCALES[lang], opts);
    const apiError = (e: unknown) => {
      const err = e as Partial<ApiError>;
      if (!err?.status) return t('error.network');
      const message = err.message ?? '';
      if (lang !== 'vi') return message;
      if (serverErrorVi[message]) return serverErrorVi[message];
      for (const [pattern, text] of serverErrorPatternsVi) if (pattern.test(message)) return message.replace(pattern, text);
      const generic = `error.${err.status}` as MessageKey;
      return generic in en ? t(generic) : message;
    };
    return { lang, setLang, t, dept, fmtDate, apiError };
  }, [lang, setLang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used inside <I18nProvider>');
  return value;
}

/** Nút chuyển EN / VI. `dark` dùng trên nền tối (trang đăng nhập). */
export function LanguageSwitch({ className = '', dark = false }: { className?: string; dark?: boolean }) {
  const { lang, setLang, t } = useI18n();
  const shell = dark ? 'bg-sidebar-active border-sidebar-muted/30' : 'bg-surface-low border-outline-variant shadow-sm';
  const idle = dark ? 'text-sidebar-muted hover:text-on-brand-slate' : 'text-on-surface-variant hover:text-on-surface';
  return (
    <div role="radiogroup" aria-label={t('language.label')} className={`inline-flex items-center p-[3px] rounded-full border ${shell} ${className}`}>
      {LANGUAGES.map((l) => {
        const active = l.id === lang;
        return (
          <button
            key={l.id}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={l.name}
            title={l.name}
            onClick={() => setLang(l.id)}
            className={`min-w-[40px] px-2.5 py-1 rounded-full text-label-md transition-colors ${active ? 'bg-primary text-on-primary' : idle}`}
          >
            {l.label}
          </button>
        );
      })}
    </div>
  );
}
