import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useI18n } from '../../lib/i18n';
import { useRequests, type GuestRequest, type Status } from '../../lib/requests';
import { colors, radius, space, type } from '../../lib/theme';

function Timeline({ item }: { item: GuestRequest }) {
  const { t, fmtTime } = useI18n();
  const label = (status: Status) => {
    if (status !== 'IN_PROGRESS') return t(`status.${status}`);
    if (item.type === 'FOOD') return t('tracking.preparing');
    return item.type === 'HOUSEKEEPING' ? t('tracking.cleaning') : t('status.IN_PROGRESS');
  };
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <MaterialIcons name={item.type === 'FOOD' ? 'restaurant' : 'cleaning-services'} size={22} color={colors.primary} />
        <Text style={styles.title}>#{item.id} · {item.title}</Text>
      </View>
      {item.history.map((step, i) => {
        const last = i === item.history.length - 1;
        return (
          <View key={i} style={styles.row}>
            <View style={styles.rail}>
              {!last && <View style={styles.line} />}
              <View style={[styles.dot, last && styles.current]} />
            </View>
            <Text style={[styles.label, last && styles.strong]}>{label(step.status)}</Text>
            <Text style={styles.time}>{fmtTime(step.at)}</Text>
          </View>
        );
      })}
    </View>
  );
}

export default function Tracking() {
  const { t } = useI18n();
  const { requests, load, offline } = useRequests();
  const [refreshing, setRefreshing] = useState(false);
  return (
    <SafeAreaView style={styles.screen}>
      <Pressable onPress={() => router.back()} accessibilityRole="button" hitSlop={8} style={styles.row}>
        <MaterialIcons name="arrow-back" size={22} color={colors.primary} />
        <Text style={styles.strong}>{t('common.back')}</Text>
      </Pressable>
      <Text style={styles.heading}>{t('hk.history')}</Text>
      {offline && <Text accessibilityLiveRegion="polite" style={styles.notice}>{t('tracking.offline')}</Text>}
      <FlatList
        data={requests ?? []}
        keyExtractor={item => String(item.id)}
        refreshing={refreshing}
        onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }}
        renderItem={({ item }) => <Timeline item={item} />}
        ListEmptyComponent={<Text style={styles.label}>{requests ? t('tracking.none') : offline ? '' : t('common.loading')}</Text>}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: space.page, gap: space.lg, backgroundColor: colors.surface },
  heading: { ...type.headline, color: colors.onSurface },
  notice: { ...type.bodyMd, color: colors.secondary },
  card: { backgroundColor: colors.surfaceLowest, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.outlineVariant, padding: space.lg, marginBottom: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 36 },
  title: { ...type.titleMd, color: colors.onSurface, flex: 1, paddingVertical: space.sm },
  label: { ...type.bodyMd, color: colors.onSurfaceVariant, flex: 1 },
  strong: { ...type.titleSm, color: colors.primary },
  time: { ...type.bodySm, color: colors.onSurfaceVariant, fontVariant: ['tabular-nums'] },
  rail: { width: 22, alignItems: 'center' },
  line: { position: 'absolute', top: 5, height: 36, width: 2, backgroundColor: colors.outlineVariant },
  dot: { height: 10, width: 10, borderRadius: radius.full, backgroundColor: colors.outlineVariant },
  current: { backgroundColor: colors.primary },
});
