import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import { io } from 'socket.io-client';
import { api, API_URL } from './api';
import { requestUpdates, syncDevice } from './requestUpdates';

export type Status = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export interface GuestRequest {
  id: number;
  type: 'FOOD' | 'HOUSEKEEPING' | 'AMENITY';
  title: string;
  status: Status;
  note: string | null;
  scheduledFor: string | null;
  createdAt: string;
  assignee: string | null;
  items: { name: string; qty: number; amenity: string | null; price: number | null }[];
  history: { at: string; status: Status }[];
}

interface Feed {
  requests: GuestRequest[] | null;
  offline: boolean;
  load: () => Promise<void>;
}
const Requests = createContext<Feed | null>(null);
export function useRequests() {
  const feed = useContext(Requests);
  if (!feed) throw new Error('RequestsProvider required');
  return feed;
}

function useAndroidPush(token: string) {
  useEffect(() => {
    if (Platform.OS !== 'android' || process.env.EXPO_PUBLIC_ENABLE_FCM !== 'true') return;
    let active = true;
    const subscriptions: { remove(): void }[] = [];
    async function init() {
      const notifications = await import('expo-notifications');
      if (!active) return;
      await notifications.setNotificationChannelAsync('requests', {
        name: 'HeartSteal Hotel', importance: notifications.AndroidImportance.HIGH,
      });
      if (!active) return;
      async function sync(prompt: boolean, rotated?: string) {
        let permission = await notifications.getPermissionsAsync();
        if (active && prompt && permission.status === 'undetermined') {
          permission = await notifications.requestPermissionsAsync();
        }
        if (!active) return;
        await syncDevice(permission.granted, async () => {
          if (rotated) return rotated;
          const device = await notifications.getDevicePushTokenAsync();
          if (device.type !== 'android') throw new Error('Expected Android device');
          return device.data;
        }, async value => {
          if (!active) return;
          await api('/me/devices', value ? { method: 'POST', json: { token: value } } : { method: 'DELETE' });
        });
      }
      subscriptions.push(notifications.addPushTokenListener(device => {
        if (device.type === 'android') void sync(false, device.data).catch(() => {});
      }));
      subscriptions.push(AppState.addEventListener('change', state => {
        if (state === 'active') void sync(false).catch(() => {});
      }));
      await sync(true);
    }
    // An unavailable native module or a denied notification must not block the REST timeline.
    void init().catch(() => {});
    return () => { active = false; subscriptions.forEach(s => s.remove()); };
  }, [token]);
}

export function RequestsProvider({ token, children }: { token: string; children: ReactNode }) {
  const [requests, setRequests] = useState<GuestRequest[] | null>(null);
  const [offline, setOffline] = useState(false);
  const revision = useRef(0);
  useAndroidPush(token);
  const load = useCallback(async () => {
    const id = ++revision.current;
    try {
      const list = await api<GuestRequest[]>('/me/requests');
      if (id === revision.current) { setRequests(list); setOffline(false); }
    } catch {
      if (id === revision.current) setOffline(true);
    }
  }, []);

  useEffect(() => {
    const socket = io(API_URL, { auth: { token }, transports: ['websocket'] });
    socket.on('connect', load);
    socket.on('request.updated', requestUpdates(load));
    socket.on('disconnect', reason => {
      setOffline(true);
      if (reason === 'io server disconnect') void load();
    });
    socket.on('connect_error', () => setOffline(true));
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') { socket.connect(); void load(); }
    });
    const initial = setTimeout(() => void load(), 0);
    return () => {
      clearTimeout(initial);
      sub.remove();
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [token, load]);
  return <Requests.Provider value={{ requests, offline, load }}>{children}</Requests.Provider>;
}
