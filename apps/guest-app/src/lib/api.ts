/** Địa chỉ backend, lấy từ EXPO_PUBLIC_API_URL (xem .env.example / eas.json). */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:4000').replace(/\/$/, '');

/** Lỗi API theo dạng chung của backend: { statusCode, error }. status = 0 khi không kết nối được. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

let token: string | null = null;
let onUnauthorized = () => {};

/** auth.tsx đặt token hiện tại (JWT khách) và hàm xử lý khi phiên bị server từ chối. */
export function setAuthToken(next: string | null) {
  token = next;
}
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

/** Gọi REST API, tự gắn JWT khách nếu đã đăng nhập. `json` = body gửi đi. */
export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  const sentToken = token;
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      ...rest,
      headers: {
        Accept: 'application/json',
        ...(json !== undefined && { 'Content-Type': 'application/json' }),
        ...(sentToken && { Authorization: `Bearer ${sentToken}` }),
        ...(headers as Record<string, string>),
      },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch {
    throw new ApiError(0, 'Network error');
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && sentToken && sentToken === token) onUnauthorized();
    throw new ApiError(res.status, body.error ?? `HTTP ${res.status}`);
  }
  return body as T;
}
