import { Redirect, Stack } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../../lib/auth';
import { RequestsProvider } from '../../lib/requests';
import { colors } from '../../lib/theme';

/** Các màn hình của khách: chưa đăng nhập (hoặc phiên vừa hết hiệu lực) -> về màn hình nhập mã phòng. */
export default function GuestLayout() {
  const { session } = useAuth();
  if (session === undefined) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (!session) return <Redirect href="/" />;
  return (
    <RequestsProvider key={session.token} token={session.token}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface } }} />
    </RequestsProvider>
  );
}
