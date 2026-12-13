import { MaterialIcons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState, type ComponentProps } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import type { MessageKey } from '../../lib/locales';
import { colors, radius, space, type } from '../../lib/theme';

const SLOTS = ['10:00', '13:00', '16:00', '19:00'] as const;
type Slot = (typeof SLOTS)[number];
type AmenityId = 'towels' | 'water' | 'toiletries';
type IconName = ComponentProps<typeof MaterialIcons>['name'];
const AMENITIES: { id: AmenityId; icon: IconName }[] = [
  { id: 'towels', icon: 'dry-cleaning' },
  { id: 'water', icon: 'water-drop' },
  { id: 'toiletries', icon: 'spa' },
];
const MAX_NOTE = 200;

type Status = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
interface GuestRequest {
  id: number;
  type: 'FOOD' | 'HOUSEKEEPING' | 'AMENITY';
  status: Status;
  note: string | null;
  scheduledFor: string | null;
  createdAt: string;
  assignee: string | null;
  items: { name: string; qty: number; amenity: string | null }[];
}
type Created = GuestRequest & { etaMinutes: number | null };

const STATUS_LOOK: Record<Status, { bg: string; fg: string; icon: IconName }> = {
  PENDING: { bg: colors.secondaryContainer, fg: colors.secondary, icon: 'hourglass-empty' },
  IN_PROGRESS: { bg: colors.primaryContainer, fg: colors.primary, icon: 'autorenew' },
  COMPLETED: { bg: colors.surfaceLow, fg: colors.primary, icon: 'done-all' },
  CANCELLED: { bg: colors.surfaceLow, fg: colors.outline, icon: 'cancel' },
};

const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();

/** Khách yêu cầu dọn phòng (ngay / hẹn giờ) và xin vật dụng; yêu cầu vào hàng chờ Buồng phòng (SCRUM-25). */
export default function Housekeeping() {
  const { session } = useAuth();
  const { t, fmtTime, apiError } = useI18n();
  const [service, setService] = useState<'clean_now' | 'scheduled' | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [amenities, setAmenities] = useState<AmenityId[]>([]);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState<Created | null>(null);
  const [requests, setRequests] = useState<GuestRequest[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const list = await api<GuestRequest[]>('/me/requests');
      setRequests(list.filter((r) => r.type !== 'FOOD'));
    } catch {
      // 401 -> tự về màn hình nhập mã; lỗi mạng -> giữ danh sách đang có
      setRequests((prev) => prev ?? []);
    }
  }, []);

  // Mỗi lần mở màn hình: tải lại trạng thái yêu cầu
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (!session) return null;
  const { room } = session;

  const cleaning = requests?.find((r) => r.type === 'HOUSEKEEPING' && (r.status === 'PENDING' || r.status === 'IN_PROGRESS')) ?? null;
  const hasSelection = !!service || amenities.length > 0;

  const touch = () => {
    setError('');
    setSent(null);
  };
  const toggleCleanNow = () => {
    touch();
    setService((s) => (s === 'clean_now' ? null : 'clean_now'));
    setSlot(null);
  };
  const pickSlot = (s: Slot) => {
    touch();
    const same = service === 'scheduled' && slot === s;
    setService(same ? null : 'scheduled');
    setSlot(same ? null : s);
  };
  const toggleAmenity = (id: AmenityId) => {
    touch();
    setAmenities((list) => (list.includes(id) ? list.filter((a) => a !== id) : [...list, id]));
  };

  const send = async () => {
    setSending(true);
    setError('');
    try {
      const created = await api<Created>('/me/requests', {
        method: 'POST',
        json: { type: 'HOUSEKEEPING', service, ...(slot && { slot }), amenities, note },
      });
      setSent(created);
      setService(null);
      setSlot(null);
      setAmenities([]);
      setNote('');
      void load();
    } catch (e) {
      setError(apiError(e));
    } finally {
      setSending(false);
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const dayOf = (iso: string) => t(isToday(iso) ? 'common.today' : 'common.tomorrow');
  const itemLabel = (i: GuestRequest['items'][number]) => {
    const name = i.amenity ? t(`hk.amenity.${i.amenity}` as MessageKey) : t('hk.item.clean');
    return i.qty > 1 ? `${i.qty}× ${name}` : name;
  };
  const summary = [
    service === 'clean_now' && t('hk.summary.cleanNow'),
    service === 'scheduled' && slot && t('hk.summary.cleanAt', { slot }),
    ...amenities.map((a) => t(`hk.amenity.${a}` as MessageKey)),
  ].filter(Boolean);

  const cleanNowOn = service === 'clean_now' || !!cleaning;

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right', 'bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
            style={({ pressed }) => [styles.back, pressed && { opacity: 0.7 }]}
          >
            <MaterialIcons name="arrow-back" size={22} color={colors.onSurface} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{t('hk.title')}</Text>
            <Text style={styles.muted}>
              {t('common.room', { n: room.number })} · {room.type}
            </Text>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.primary]} />}
        >
          {sent && (
            <View accessibilityRole="alert" style={styles.success}>
              <MaterialIcons name="check-circle" size={20} color={colors.primary} />
              <Text style={styles.successText}>
                {t('hk.sent', { id: sent.id })}{' '}
                {sent.etaMinutes
                  ? t('hk.sentEta', { n: sent.etaMinutes })
                  : sent.scheduledFor
                    ? t('hk.sentScheduled', { time: fmtTime(sent.scheduledFor), day: dayOf(sent.scheduledFor) })
                    : ''}
              </Text>
            </View>
          )}

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: service === 'clean_now', disabled: !!cleaning }}
            disabled={!!cleaning}
            onPress={toggleCleanNow}
            style={[styles.card, styles.row, cleanNowOn && styles.cardOn, !!cleaning && { opacity: 0.75 }]}
          >
            <View style={[styles.iconBox, { backgroundColor: colors.primaryContainer }]}>
              <MaterialIcons name="cleaning-services" size={24} color={colors.primary} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.cardTitle}>{t('hk.cleanNow')}</Text>
              <Text style={styles.muted}>{cleaning ? t('hk.onItsWay', { id: cleaning.id }) : t('hk.cleanNowSub')}</Text>
            </View>
            <MaterialIcons name={cleanNowOn ? 'check-circle' : 'chevron-right'} size={22} color={cleanNowOn ? colors.primary : colors.outline} />
          </Pressable>

          <View style={[styles.card, { gap: space.md }, !!cleaning && { opacity: 0.75 }]}>
            <View style={styles.row}>
              <View style={[styles.iconBox, { backgroundColor: colors.secondaryContainer }]}>
                <MaterialIcons name="schedule" size={24} color={colors.secondary} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.cardTitle}>{t('hk.schedule')}</Text>
                <Text style={styles.muted}>{t('hk.scheduleSub')}</Text>
              </View>
            </View>
            <View accessibilityRole="radiogroup" accessibilityLabel={t('hk.slots')} style={styles.slots}>
              {SLOTS.map((s) => {
                const on = service === 'scheduled' && slot === s;
                return (
                  <Pressable
                    key={s}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on, disabled: !!cleaning }}
                    disabled={!!cleaning}
                    onPress={() => pickSlot(s)}
                    style={[styles.slot, on && styles.slotOn]}
                  >
                    <Text style={[styles.slotText, on && { color: colors.onPrimary }]}>{s}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={[styles.card, { gap: space.md }]}>
            <View style={[styles.row, { justifyContent: 'space-between' }]}>
              <Text style={styles.cardTitle}>{t('hk.amenities')}</Text>
              <Text style={styles.muted}>{t('hk.tapToAdd')}</Text>
            </View>
            <View style={styles.amenities}>
              {AMENITIES.map((a) => {
                const on = amenities.includes(a.id);
                return (
                  <Pressable
                    key={a.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    onPress={() => toggleAmenity(a.id)}
                    style={[styles.amenity, on && styles.amenityOn]}
                  >
                    <MaterialIcons name={a.icon} size={24} color={on ? colors.primary : colors.onSurfaceVariant} />
                    <Text style={[styles.amenityText, on && { color: colors.primary }]}>{t(`hk.amenity.${a.id}` as MessageKey)}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={{ gap: space.md }}>
            <Text style={styles.sectionTitle}>{t('hk.history')}</Text>
            {requests === null ? (
              <Text style={styles.muted}>{t('common.loading')}</Text>
            ) : requests.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.muted}>{t('hk.none')}</Text>
              </View>
            ) : (
              requests.map((r) => {
                const look = STATUS_LOOK[r.status];
                return (
                  <View key={r.id} style={[styles.card, { gap: space.xs }]}>
                    <View style={[styles.row, { justifyContent: 'space-between' }]}>
                      <Text style={styles.requestId}>
                        #{r.id} · {fmtTime(r.createdAt)}
                      </Text>
                      <View style={[styles.pill, { backgroundColor: look.bg }]}>
                        <MaterialIcons name={look.icon} size={14} color={look.fg} />
                        <Text style={[styles.pillText, { color: look.fg }]}>{t(`status.${r.status}` as MessageKey)}</Text>
                      </View>
                    </View>
                    <Text style={styles.cardTitle}>{r.items.map(itemLabel).join(' + ')}</Text>
                    {r.scheduledFor && <Text style={styles.muted}>{t('hk.scheduledFor', { time: fmtTime(r.scheduledFor), day: dayOf(r.scheduledFor) })}</Text>}
                    {r.assignee && <Text style={styles.muted}>{t('hk.by', { name: r.assignee })}</Text>}
                    {r.note && <Text style={[styles.muted, { fontStyle: 'italic' }]}>“{r.note}”</Text>}
                  </View>
                );
              })
            )}
          </View>
        </ScrollView>

        {hasSelection && (
          <View style={styles.panel}>
            <View style={styles.noteRow}>
              <MaterialIcons name="edit-note" size={22} color={colors.secondary} />
              <TextInput
                value={note}
                onChangeText={setNote}
                maxLength={MAX_NOTE}
                accessibilityLabel={t('hk.noteAria')}
                placeholder={t('hk.notePlaceholder')}
                placeholderTextColor={colors.outline}
                style={styles.note}
              />
            </View>
            {!!error && (
              <View accessibilityRole="alert" style={styles.errorRow}>
                <MaterialIcons name="error-outline" size={16} color={colors.error} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}
            <View style={[styles.row, { justifyContent: 'space-between' }]}>
              <Text numberOfLines={1} style={[styles.muted, { flex: 1 }]}>
                {summary.join(' • ')}
              </Text>
              <Pressable
                accessibilityRole="button"
                disabled={sending}
                onPress={send}
                style={({ pressed }) => [styles.button, sending && { opacity: 0.5 }, pressed && { opacity: 0.85 }]}
              >
                <Text style={styles.buttonText}>{sending ? t('common.sending') : t('hk.send')}</Text>
              </Pressable>
            </View>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.page, paddingTop: space.lg, paddingBottom: space.md },
  back: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceLowest,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  title: { ...type.headline, color: colors.onSurface },
  scroll: { paddingHorizontal: space.page, paddingBottom: space.xxxl, gap: space.lg },
  muted: { ...type.bodySm, color: colors.onSurfaceVariant },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  card: {
    backgroundColor: colors.surfaceLowest,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    padding: space.lg,
  },
  cardOn: { borderColor: colors.primary, borderWidth: 2 },
  cardTitle: { ...type.titleSm, color: colors.onSurface },
  iconBox: { width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  slots: { flexDirection: 'row', gap: space.sm },
  slot: { flex: 1, paddingVertical: space.sm, borderRadius: radius.md, alignItems: 'center', backgroundColor: colors.surfaceLow },
  slotOn: { backgroundColor: colors.primary },
  slotText: { ...type.titleSm, fontFamily: 'monospace', color: colors.onSurfaceVariant },
  amenities: { flexDirection: 'row', gap: space.sm },
  amenity: {
    flex: 1,
    alignItems: 'center',
    gap: space.xs,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surfaceLow,
  },
  amenityOn: { borderColor: colors.primary, backgroundColor: colors.primaryContainer },
  amenityText: { ...type.labelMd, color: colors.onSurfaceVariant },
  sectionTitle: { ...type.titleMd, color: colors.onSurface, marginTop: space.sm },
  requestId: { ...type.bodySm, fontFamily: 'monospace', color: colors.secondary },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: space.sm, paddingVertical: 2, borderRadius: radius.full },
  pillText: { ...type.labelMd },
  success: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start', padding: space.md, borderRadius: radius.md, backgroundColor: colors.primaryContainer },
  successText: { ...type.bodyMd, color: colors.onSurface, flex: 1 },
  panel: {
    backgroundColor: colors.surfaceLowest,
    borderTopWidth: 1,
    borderColor: colors.outlineVariant,
    paddingHorizontal: space.page,
    paddingTop: space.md,
    paddingBottom: space.lg,
    gap: space.md,
  },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  note: {
    flex: 1,
    ...type.bodyMd,
    color: colors.onSurface,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surfaceLow,
  },
  errorRow: { flexDirection: 'row', gap: space.xs, alignItems: 'flex-start' },
  errorText: { ...type.bodySm, color: colors.error, flex: 1 },
  button: { backgroundColor: colors.primary, borderRadius: radius.full, paddingVertical: space.md, paddingHorizontal: space.xl },
  buttonText: { ...type.titleSm, color: colors.onPrimary },
});
