import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Logo } from '../../components/Logo';
import { useAuth } from '../../lib/auth';
import { LanguageSwitch, useI18n } from '../../lib/i18n';
import { colors, radius, space, type } from '../../lib/theme';

/** Trang chủ của khách: lối vào các dịch vụ.  */
export default function Home() {
  const { session, logout } = useAuth();
  const { t, fmtDate, lang } = useI18n();
  if (!session) return null;
  const { guest, room, stay } = session;

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.topRow}>
          <Logo size={44} mark={24} />
          <LanguageSwitch />
        </View>

        <View style={styles.hero}>
          <Text style={styles.room}>
            {t('common.room', { n: room.number })} · {room.type}
          </Text>
          <Text style={styles.title}>{t('home.greeting', { name: guest.name.split(' ')[0] })}</Text>
          <Text style={styles.muted}>
            {t('home.stay', {
              checkIn: fmtDate(stay.checkIn),
              checkOut: fmtDate(stay.checkOut),
              guests: t(guest.guests > 1 ? 'home.guests' : 'home.guest', { n: guest.guests }),
            })}
          </Text>
        </View>

        <Pressable accessibilityRole="button" onPress={() => router.push('/tracking')}
          style={({ pressed }) => [styles.service, pressed && { opacity: 0.85 }]}>
          <View style={styles.serviceIcon}>
            <MaterialIcons name="receipt-long" size={24} color={colors.primary} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.serviceTitle}>{t('tracking.link')}</Text>
            <Text style={styles.serviceSub}>{t('tracking.sub')}</Text>
          </View>
          <MaterialIcons name="chevron-right" size={22} color={colors.outline} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/housekeeping')}
          style={({ pressed }) => [styles.service, pressed && { opacity: 0.85 }]}
        >
          <View style={styles.serviceIcon}>
            <MaterialIcons name="cleaning-services" size={24} color={colors.primary} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.serviceTitle}>{t('home.housekeeping')}</Text>
            <Text style={styles.serviceSub}>{t('home.housekeepingSub')}</Text>
          </View>
          <MaterialIcons name="chevron-right" size={22} color={colors.outline} />
        </Pressable>

        <Pressable style={styles.service} onPress={() => router.push('/dining')}>
          <MaterialIcons name="restaurant" size={24} color={colors.primary} />
          <Text style={styles.serviceTitle}>{lang === 'vi' ? 'Đặt món' : 'Room service'}</Text>
        </Pressable>
        <Pressable style={styles.service} onPress={() => router.push('/chat')}>
          <MaterialIcons name="chat" size={24} color={colors.primary} />
          <Text style={styles.serviceTitle}>Chatbot</Text>
        </Pressable>

        <Pressable accessibilityRole="button" onPress={logout} style={({ pressed }) => [styles.signOut, pressed && { opacity: 0.7 }]}>
          <MaterialIcons name="logout" size={18} color={colors.onSurfaceVariant} />
          <Text style={styles.signOutText}>{t('common.signOut')}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  scroll: { padding: space.page, gap: space.xxl },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  hero: { gap: space.xs },
  room: { ...type.labelMd, color: colors.secondary, textTransform: 'uppercase', letterSpacing: 1.5 },
  title: { ...type.headline, color: colors.onSurface },
  muted: { ...type.bodyMd, color: colors.onSurfaceVariant },
  card: {
    flexDirection: 'row',
    gap: space.md,
    alignItems: 'flex-start',
    backgroundColor: colors.secondaryContainer,
    borderRadius: radius.lg,
    padding: space.lg,
  },
  cardText: { ...type.bodyMd, color: colors.onSurface, flex: 1 },
  service: {
    flexDirection: 'row',
    gap: space.md,
    alignItems: 'center',
    backgroundColor: colors.surfaceLowest,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    padding: space.lg,
  },
  serviceIcon: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.primaryContainer, alignItems: 'center', justifyContent: 'center' },
  serviceTitle: { ...type.titleSm, color: colors.onSurface },
  serviceSub: { ...type.bodySm, color: colors.onSurfaceVariant },
  signOut: { flexDirection: 'row', gap: space.sm, alignItems: 'center', justifyContent: 'center', paddingVertical: space.md },
  signOutText: { ...type.titleSm, color: colors.onSurfaceVariant },
});
