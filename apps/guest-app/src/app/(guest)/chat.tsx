import { useEffect, useRef, useState } from 'react';
import { fetch } from 'expo/fetch';
import { router } from 'expo-router';
import { Button, Text, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, API_URL } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { streamReply } from '../../lib/stream';
type Message = { role: 'user' | 'assistant'; content: string };
export default function Chat() {
  const { session } = useAuth();
  return session ? <Conversation key={session.token} token={session.token} /> : null;
}
function Conversation({ token }: { token: string }) {
  const pending = useRef<AbortController | null>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [messages, setMessages] = useState<Message[]>([]),
    [input, setInput] = useState(''),
    [error, show] = useState(''),
    [busy, setBusy] = useState(true);
  useEffect(() => {
    const ctrl = new AbortController();
    api<Message[]>('/me/chat', { signal: ctrl.signal })
      .then((m) => {
        if (ctrl.signal.aborted) return;
        if (
          !Array.isArray(m) ||
          !m.every((x) => x && ['user', 'assistant'].includes(x.role) && typeof x.content === 'string')
        )
          throw new Error('history');
        setMessages(m);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) show('Chưa tải được lịch sử của phiên này.');
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setBusy(false);
      });
    return () => {
      ctrl.abort();
      pending.current?.abort();
    };
  }, []);
  async function send() {
    const message = input.trim();
    if (!message || busy || pending.current) return;
    const ctrl = new AbortController();
    pending.current = ctrl;
    setBusy(true);
    show('');
    const next: Message[] = [...messages, { role: 'user', content: message }];
    setMessages(next);
    try {
      const res = await fetch(API_URL + '/api/me/chat', {
        method: 'POST',
        signal: ctrl.signal,
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', Accept: 'text/plain' },
        body: JSON.stringify({ message }),
      });
      await streamReply(res, (content) => setMessages([...next, { role: 'assistant', content }]));
      setInput('');
    } catch (e) {
      setMessages(messages);
      show(
        e instanceof Error && e.message === 'busy'
          ? 'Chatbot đang bận, bạn thử lại sau ít phút nhé.'
          : 'Chatbot chưa sẵn sàng. Hãy thử lại sau.',
      );
    } finally {
      pending.current = null;
      setBusy(false);
    }
  }
  return (
    <SafeAreaView style={{ flex: 1, padding: 20, gap: 12 }}>
      <Button title="Quay lại" onPress={() => router.back()} />
      <ScrollView
        ref={scroll}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
        contentContainerStyle={{ gap: 12 }}
      >
        {messages.map((m, i) => (
          <View
            key={i}
            style={{ backgroundColor: m.role === 'user' ? '#C1ECD4' : 'white', padding: 16, borderRadius: 16 }}
          >
            <Text selectable>{m.content}</Text>
          </View>
        ))}
      </ScrollView>
      {!!error && <Text>{error}</Text>}
      <TextInput
        style={{ padding: 12, backgroundColor: 'white' }}
        value={input}
        onChangeText={setInput}
        editable={!busy}
        maxLength={2000}
        placeholder="Hỏi về khách sạn…"
      />
      <Button title={busy ? 'Đang tải…' : 'Gửi'} disabled={busy || !input.trim()} onPress={send} />
    </SafeAreaView>
  );
}
