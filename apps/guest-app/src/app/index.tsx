import { MaterialIcons } from '@expo/vector-icons';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Logo } from '../components/Logo';
import type { ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { LanguageSwitch, useI18n } from '../lib/i18n';
import type { MessageKey } from '../lib/locales';
import { colors, radius, space, type } from '../lib/theme';

const LENGTH = 6;
const clean = (s: unknown) =>
  String(s ?? '')
    .replace(/[^a-z0-9]/gi, '')
    .toUpperCase()
    .slice(0, LENGTH);

// Lỗi từ server -> key bản dịch theo mã HTTP (0 = mất mạng)
const ERROR_KEYS: Record<number, MessageKey> = {
  0: 'login.error.network',
  400: 'login.error.format',
  401: 'login.error.invalid',
  429: 'login.error.locked',
};

/**
 * Đăng nhập bằng mã phòng 6 ký tự. QR trên thẻ phòng mở link heartsteal://?code=A8K92P
 * (hoặc https://<host>/?code=...) -> tự điền và đăng nhập.
 */
export default function Login() {
  const params = useLocalSearchParams<{ code?: string }>();
  const qrCode = clean(params.code);
  const { session, login, expired } = useAuth();
  const { t } = useI18n();
  const [code, setCode] = useState(qrCode);
  const [focused, setFocused] = useState(false);
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  const signIn = async (value: string) => {
    setBusy(true);
    setErrorKey(null);
    try {
      await login(value);
    } catch (e) {
      setErrorKey(ERROR_KEYS[(e as ApiError).status] ?? 'login.error.invalid');
      setBusy(false);
    }
  };

  useEffect(() => {
    if (qrCode.length !== LENGTH || session !== null) return;
    const timer = setTimeout(() => void signIn(qrCode), 0);
    return () => clearTimeout(timer);
  }, [qrCode, session === null]); // eslint-disable-line react-hooks/exhaustive-deps

  if (session === undefined) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (session) return <Redirect href="/home" />;

  const activeIndex = Math.min(code.length, LENGTH - 1);
  const box = (i: number) => {
    const active = focused && i === activeIndex;
    return (
      <View key={i} style={[styles.box, active && styles.boxActive, errorKey && styles.boxError]}>
        <Text style={styles.boxText}>{code[i] ?? ''}</Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.langRow}>
            <LanguageSwitch />
          </View>

          <View style={styles.header}>
            <Logo />
            <Text style={styles.eyebrow}>{t('login.eyebrow')}</Text>
            <Text style={styles.title}>{t('login.title')}</Text>
            <Text style={styles.subtitle}>{t('login.subtitle')}</Text>
          </View>

          <View style={styles.card}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>{t('login.codeLabel')}</Text>
              <Text style={styles.example}>{t('login.example')}</Text>
            </View>

            {/* Một ô nhập ẩn giữ cả mã; 6 ô vuông chỉ để hiển thị (gõ nhanh / dán không rơi ký tự) */}
            <Pressable onPress={() => inputRef.current?.focus()} accessibilityLabel={t('login.codeAria')} style={styles.boxes}>
              {[0, 1, 2].map(box)}
              <Text style={styles.dash}>-</Text>
              {[3, 4, 5].map(box)}
              <TextInput
                ref={inputRef}
                value={code}
                onChangeText={(v) => {
                  setCode(clean(v));
                  setErrorKey(null);
                }}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onSubmitEditing={() => code.length === LENGTH && !busy && signIn(code)}
                maxLength={LENGTH + 1}
                autoCapitalize="characters"
                autoCorrect={false}
                autoComplete="one-time-code"
                editable={!busy}
                caretHidden
                style={styles.hiddenInput}
              />
            </Pressable>

            {(errorKey || expired) && (
              <View accessibilityRole="alert" style={styles.errorRow}>
                <MaterialIcons name="error-outline" size={16} color={colors.error} />
                <Text style={styles.errorText}>{t(errorKey ?? 'login.expired')}</Text>
              </View>
            )}

            <Pressable
              accessibilityRole="button"
              disabled={code.length < LENGTH || busy}
              onPress={() => signIn(code)}
              style={({ pressed }) => [styles.button, (code.length < LENGTH || busy) && styles.buttonDisabled, pressed && { opacity: 0.85 }]}
            >
              <Text style={styles.buttonText}>{busy ? t('login.checking') : t('login.submit')}</Text>
            </Pressable>

            <View style={styles.qrRow}>
              <MaterialIcons name="qr-code-scanner" size={18} color={colors.accent} />
              <Text style={styles.qrHint}>{t('login.qrHint')}</Text>
            </View>
          </View>

          <Text style={styles.help}>{t('login.help')}</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  screen: { flex: 1, backgroundColor: colors.surface },
  scroll: { flexGrow: 1, padding: space.page, gap: space.xxl, justifyContent: 'center' },
  langRow: { alignItems: 'flex-end' },
  header: { alignItems: 'center', gap: space.sm },
  eyebrow: { ...type.labelMd, color: colors.secondary, textTransform: 'uppercase', letterSpacing: 2, marginTop: space.md },
  title: { ...type.display, color: colors.onSurface, textAlign: 'center' },
  subtitle: { ...type.bodyMd, color: colors.onSurfaceVariant, textAlign: 'center', maxWidth: 320 },
  card: {
    backgroundColor: colors.surfaceLowest,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    padding: space.xxl,
    gap: space.lg,
  },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { ...type.labelMd, color: colors.onSurface },
  example: { ...type.bodySm, color: colors.secondary, fontFamily: 'monospace' },
  boxes: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  box: {
    width: 42,
    height: 54,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surfaceLow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxActive: { borderColor: colors.primary, borderWidth: 2, backgroundColor: colors.surfaceLowest },
  boxError: { borderColor: colors.error },
  boxText: { ...type.mono, color: colors.onSurface },
  dash: { ...type.mono, color: colors.secondary },
  hiddenInput: { position: 'absolute', width: '100%', height: '100%', opacity: 0 },
  errorRow: { flexDirection: 'row', gap: space.xs, alignItems: 'flex-start' },
  errorText: { ...type.bodySm, color: colors.error, flex: 1 },
  button: { backgroundColor: colors.primary, borderRadius: radius.full, paddingVertical: space.lg, alignItems: 'center' },
  buttonDisabled: { opacity: 0.45 },
  buttonText: { ...type.titleSm, color: colors.onPrimary },
  qrRow: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  qrHint: { ...type.bodySm, color: colors.onSurfaceVariant, flex: 1 },
  help: { ...type.bodySm, color: colors.onSurfaceVariant, textAlign: 'center' },
});
