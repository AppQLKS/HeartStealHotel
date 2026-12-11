import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { api, loadSession, saveSession, setUnauthorizedHandler, type Department, type Session, type Staff } from './api';

interface AuthValue {
  session: Session | null;
  staff: Staff | null;
  /** Phiên vừa bị server từ chối (hết hạn, bị khoá, đổi mật khẩu). */
  expired: boolean;
  login: (login: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(loadSession);
  const [expired, setExpired] = useState(false);

  const update = useCallback((next: Session | null) => {
    saveSession(next);
    setSession(next);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      update(null);
      setExpired(true);
    });
  }, [update]);

  // Mở trang: kiểm tra token còn hiệu lực và lấy thông tin mới nhất (tên, bộ phận có thể đã đổi)
  useEffect(() => {
    const current = loadSession();
    if (current?.token) {
      api<{ staff: Staff }>('/auth/staff/me')
        .then(({ staff }) => update({ ...current, staff }))
        .catch(() => {});
    }
  }, [update]);

  const login = async (loginId: string, password: string) => {
    const data = await api<Session>('/auth/staff', { method: 'POST', json: { login: loginId, password } });
    setExpired(false);
    update(data);
  };

  const logout = async () => {
    await api('/auth/staff/logout', { method: 'POST' }).catch(() => {});
    update(null);
  };

  return <AuthContext.Provider value={{ session, staff: session?.staff ?? null, expired, login, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}

/** Nhân viên đang đăng nhập (chỉ dùng bên trong <RequireStaff>). */
export function useStaff(): Staff {
  const { staff } = useAuth();
  if (!staff) throw new Error('useStaff must be used inside <RequireStaff>');
  return staff;
}

/** Chưa đăng nhập -> về trang đăng nhập (nhớ trang đang mở để quay lại). */
export function RequireStaff({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const location = useLocation();
  if (!session?.token) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

/** Chỉ các bộ phận này xem được trang; còn lại về trang chủ. Server vẫn kiểm tra quyền (RBAC). */
export function RequireRole({ roles, children }: { roles: Department[]; children: ReactNode }) {
  const { staff } = useAuth();
  if (!staff || !roles.includes(staff.department)) return <Navigate to="/" replace />;
  return children;
}
