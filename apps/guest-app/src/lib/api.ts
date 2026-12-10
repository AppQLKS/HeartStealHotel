/** Địa chỉ backend, lấy từ EXPO_PUBLIC_API_URL (xem .env.example / eas.json). */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:4000').replace(/\/$/, '');

/** Lỗi API theo dạng chung của backend: { statusCode, error }. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Gọi REST API; token (JWT khách) được truyền vào khi đã đăng nhập. */
export async function api<T>(path: string, init: RequestInit & { json?: unknown; token?: string | null } = {}): Promise<T> {
  const { json, token, headers, ...rest } = init;
  const res = await fetch(`${API_URL}/api${path}`, {
    ...rest,
    headers: {
      Accept: 'application/json',
      ...(json !== undefined && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(headers as Record<string, string>),
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, body.error ?? `HTTP ${res.status}`);
  return body as T;
}
