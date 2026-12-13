import { getLocales } from 'expo-localization';
import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ApiError } from './api';
import { en, serverErrorPatternsVi, serverErrorVi, vi, type MessageKey } from './locales';
import { colors, radius, type } from './theme';

export type Lang = 'en' | 'vi';
const STORAGE_KEY = 'heartsteal.lang';
const dictionaries: Record<Lang, Record<MessageKey, string>> = { en, vi };
const LOCALES: Record<Lang, string> = { en: 'en-US', vi: 'vi-VN' };

type Vars = Record<string, string | number>;
const fill = (text: string, vars?: Vars) => (vars ? text.replace(/\{(\w+)\}/g, (m, k) => String(vars[k] ?? m)) : text);

const deviceLang = (): Lang => (getLocales()[0]?.languageCode === 'vi' ? 'vi' : 'en');

interface I18nValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: MessageKey, vars?: Vars) => string;
  fmtDate: (isoDate: string, opts?: Intl.DateTimeFormatOptions) => string;
  /** Giờ:phút theo giờ máy của một thời điểm ISO. */
  fmtTime: (iso: string) => string;
  /** Thông báo lỗi API cho khách: server trả tiếng Anh, dịch sang tiếng Việt khi cần. */
  apiError: (e: unknown) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(deviceLang);

  useEffect(() => {
    SecureStore.getItemAsync(STORAGE_KEY).then((saved) => {
      if (saved === 'en' || saved === 'vi') setLangState(saved);
    });
  }, []);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    void SecureStore.setItemAsync(STORAGE_KEY, next);
  }, []);

  const value = useMemo<I18nValue>(() => {
    const t = (key: MessageKey, vars?: Vars) => fill(dictionaries[lang][key] ?? en[key] ?? key, vars);
    // Ngày dạng YYYY-MM-DD: hiển thị theo ngày đó, không lệch múi giờ
    const fmtDate = (isoDate: string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) =>
      new Date(`${isoDate}T00:00:00Z`).toLocaleDateString(LOCALES[lang], { timeZone: 'UTC', ...opts });
    const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString(LOCALES[lang], { hour: '2-digit', minute: '2-digit', hour12: false });
    const apiError = (e: unknown) => {
      const err = e as Partial<ApiError>;
      if (!err?.status) return t('error.network');
      const message = err.message ?? '';
      if (err.status >= 500 || !message) return t('error.generic');
      if (lang !== 'vi') return message;
      if (serverErrorVi[message]) return serverErrorVi[message];
      for (const [pattern, text] of serverErrorPatternsVi) if (pattern.test(message)) return message.replace(pattern, text);
      return message;
    };
    return { lang, setLang, t, fmtDate, fmtTime, apiError };
  }, [lang, setLang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used inside <I18nProvider>');
  return value;
}

/** Nút chuyển EN / VI. */
export function LanguageSwitch() {
  const { lang, setLang, t } = useI18n();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('language.label')} style={styles.shell}>
      {(['en', 'vi'] as const).map((id) => {
        const active = id === lang;
        return (
          <Pressable
            key={id}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            onPress={() => setLang(id)}
            style={[styles.option, active && styles.optionActive]}
          >
            <Text style={[styles.label, active && styles.labelActive]}>{id.toUpperCase()}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surfaceLowest,
  },
  option: { minWidth: 40, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.full, alignItems: 'center' },
  optionActive: { backgroundColor: colors.primary },
  label: { ...type.labelMd, color: colors.onSurfaceVariant },
  labelActive: { color: colors.onPrimary },
});
