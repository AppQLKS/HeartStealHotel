import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { API_URL, api } from '../lib/api';

type Health = { status: string; database: string };

/** Màn hình tạm của bước scaffold: kiểm tra app gọi được backend. Đăng nhập bằng mã phòng thêm ở phần auth. */
export default function Index() {
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Health>('/health').then(setHealth, (e: Error) => setError(e.message));
  }, []);

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.card}>
        <Text style={styles.eyebrow}>HEARTSTEAL HOTEL</Text>
        <Text style={styles.title}>Welcome</Text>
        <Text style={styles.muted}>API: {API_URL}</Text>
        {error && <Text style={styles.error}>Cannot reach the API: {error}</Text>}
        {!error && !health && <Text style={styles.muted}>Checking…</Text>}
        {health && (
          <Text style={styles.ok}>
            API {health.status} · database {health.database}
          </Text>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FDF2F4', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: '#fff', borderRadius: 20, padding: 24, gap: 8 },
  eyebrow: { color: '#C2185B', fontWeight: '700', letterSpacing: 2, fontSize: 12 },
  title: { fontSize: 28, fontWeight: '700', color: '#0f172a' },
  muted: { color: '#64748b' },
  ok: { color: '#15803d', fontWeight: '600' },
  error: { color: '#dc2626' },
});
