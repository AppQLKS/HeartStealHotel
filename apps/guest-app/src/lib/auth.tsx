import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { api, setAuthToken, setUnauthorizedHandler } from './api';

export interface GuestSession {
  token: string;
  guest: { name: string; guests: number };
  room: { number: string; type: string; floor: number };
  stay: { checkIn: string; checkOut: string; checkoutRequested: boolean };
}

const STORAGE_KEY = 'heartsteal.guest';

interface AuthValue {
  /** undefined = đang đọc phiên đã lưu khi mở app. */
  session: GuestSession | null | undefined;
  /** Phiên vừa bị server từ chối (đổi mã phòng / trả phòng). */
  expired: boolean;
  login: (code: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

/** Phiên khách: JWT lưu trong SecureStore (Keystore của Android), kiểm tra lại với server mỗi lần mở app. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<GuestSession | null | undefined>(undefined);
  const [expired, setExpired] = useState(false);

  const update = useCallback((next: GuestSession | null) => {
    setAuthToken(next?.token ?? null);
    setSession(next);
    if (next) void SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(next));
    else void SecureStore.deleteItemAsync(STORAGE_KEY);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      update(null);
      setExpired(true);
    });
  }, [update]);

  // Mở app: đọc phiên đã lưu rồi hỏi server xem mã phòng còn hiệu lực không
  useEffect(() => {
    (async () => {
      const raw = await SecureStore.getItemAsync(STORAGE_KEY).catch(() => null);
      const saved: GuestSession | null = raw ? JSON.parse(raw) : null;
      if (!saved?.token) return setSession(null);
      setAuthToken(saved.token);
      setSession(saved);
      try {
        const me = await api<Omit<GuestSession, 'token'>>('/me');
        update({ ...saved, ...me });
      } catch {
        // 401 đã được xử lý bởi unauthorized handler; lỗi mạng thì giữ phiên đã lưu
      }
    })();
  }, [update]);

  // Quay lại app: hỏi lại server, để khách vừa trả phòng / bị đổi mã được đăng xuất ngay (401 -> unauthorized handler)
  const signedIn = !!session;
  useEffect(() => {
    if (!signedIn) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') api('/me').catch(() => {});
    });
    return () => sub.remove();
  }, [signedIn]);

  const login = async (code: string) => {
    const data = await api<GuestSession>('/auth/guest', { method: 'POST', json: { code } });
    setExpired(false);
    update(data);
  };

  const logout = async () => {
    await api('/auth/guest/logout', { method: 'POST' }).catch(() => {});
    update(null);
  };

  return <AuthContext.Provider value={{ session, expired, login, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}
