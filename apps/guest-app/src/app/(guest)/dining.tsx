import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { Button, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../../lib/api';
import { colors } from '../../lib/theme';
import { useI18n } from '../../lib/i18n';
type Item = { id: string; name: string; price: number; category: string };
type Order = {
  id: number;
  type: string;
  status: string;
  note: string | null;
  items: { name: string; qty: number; price: number }[];
};
const money = (v: number) => '$' + v.toFixed(2);
export default function Dining() {
  const { lang } = useI18n();
  const vi = lang === 'vi';
  const [menu, setMenu] = useState<Item[]>([]),
    [orders, setOrders] = useState<Order[]>([]);
  const [search, find] = useState(''),
    [category, filter] = useState(''),
    [note, setNote] = useState('');
  const [qty, setQty] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false),
    [message, show] = useState('');
  const cart = menu.filter((i) => qty[i.id] > 0);
  const total = cart.reduce((s, i) => s + Math.round(i.price * 100) * qty[i.id], 0) / 100;
  const reload = async () => {
    const [b, m] = await Promise.allSettled([api<Order[]>('/me/requests'), api<Item[]>('/menu?available=true')]);
    if (b.status === 'fulfilled') setOrders(b.value.filter((o) => o.type === 'FOOD'));
    if (m.status === 'fulfilled') setMenu(m.value);
    if (b.status === 'rejected' || m.status === 'rejected')
      show(vi ? 'Không tải được dữ liệu. Hãy thử lại.' : 'Could not load data. Retry.');
  };
  useEffect(() => {
    const ac = new AbortController();
    Promise.all([
      api<Item[]>('/menu?available=true', { signal: ac.signal }),
      api<Order[]>('/me/requests', { signal: ac.signal }),
    ])
      .then(([m, o]) => {
        if (!ac.signal.aborted) {
          setMenu(m);
          setOrders(o.filter((r) => r.type === 'FOOD'));
        }
      })
      .catch(() => {
        if (!ac.signal.aborted) show(vi ? 'Không tải được dữ liệu.' : 'Could not load data.');
      });
    return () => ac.abort();
  }, [vi]);
  async function send() {
    if (busy) return;
    setBusy(true);
    show('');
    try {
      const result = await api<{ id: number }>('/me/food', {
        method: 'POST',
        json: { note, items: cart.map((i) => ({ id: i.id, price: i.price, qty: qty[i.id] })) },
      });
      setQty({});
      setNote('');
      show((vi ? 'Đã gửi đơn #' : 'Order sent #') + result.id);

      await reload();
    } catch {
      show(
        vi
          ? 'Chưa xác nhận được. Tải lại và kiểm tra lịch sử trước khi gửi lại.'
          : 'Refresh and check history before retrying.',
      );
    } finally {
      setBusy(false);
    }
  }
  const title = { fontSize: 21, fontWeight: '700' as const, color: colors.primary };
  const input = { padding: 12, backgroundColor: colors.surfaceLowest, borderRadius: 12 };
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Button title={vi ? 'Quay lại' : 'Back'} onPress={() => router.back()} />
          <Button
            title={vi ? 'Tải lại' : 'Refresh'}
            disabled={busy}
            onPress={() => {
              show('');
              void reload();
            }}
          />
        </View>
        {message && <Text accessibilityLiveRegion="polite">{message}</Text>}

        <Text style={title}>{vi ? 'Gọi món' : 'Room service'}</Text>
        <TextInput style={input} placeholder={vi ? 'Tìm món' : 'Search menu'} value={search} onChangeText={find} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {['', ...new Set(menu.map((i) => i.category))].map((c) => (
            <Button
              key={c}
              title={c || (vi ? 'Tất cả' : 'All')}
              color={category === c ? colors.primary : colors.outline}
              onPress={() => filter(c)}
            />
          ))}
        </View>
        {menu
          .filter(
            (i) => (!category || i.category === category) && i.name.toLowerCase().includes(search.trim().toLowerCase()),
          )
          .map((i) => (
            <View key={i.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, ...input }}>
              <Text style={{ flex: 1 }}>
                {i.name} · {money(i.price)}
              </Text>
              <Button
                title="−"
                disabled={busy || !qty[i.id]}
                onPress={() => setQty((q) => ({ ...q, [i.id]: q[i.id] - 1 }))}
              />
              <Text>{qty[i.id] || 0}</Text>
              <Button
                title="+"
                disabled={busy || qty[i.id] >= 99}
                onPress={() => setQty((q) => ({ ...q, [i.id]: (q[i.id] || 0) + 1 }))}
              />
            </View>
          ))}
        <Text style={title}>
          {vi ? 'Giỏ hàng' : 'Cart'} · {money(total)}
        </Text>
        {cart.map((i) => (
          <Text key={i.id}>
            {qty[i.id]} × {i.name} · {money(qty[i.id] * i.price)}
          </Text>
        ))}
        <TextInput
          style={input}
          editable={!busy}
          placeholder={vi ? 'Ghi chú cho bếp' : 'Kitchen notes'}
          maxLength={200}
          value={note}
          onChangeText={setNote}
        />
        <Button
          color={colors.primary}
          disabled={busy || !cart.length}
          title={vi ? 'Gửi đơn' : 'Place order'}
          onPress={() => send()}
        />
        {!!message && <Text>{message}</Text>}
        <Text style={title}>{vi ? 'Lịch sử đặt món' : 'Order history'}</Text>
        {orders.map((r) => (
          <View key={r.id} style={input}>
            <Text>
              #{r.id} · {r.status}
            </Text>
            {r.items.map((i, n) => (
              <Text key={n}>
                {i.qty} × {i.name} · {money(i.price * i.qty)}
              </Text>
            ))}
            <Text>{r.note}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
