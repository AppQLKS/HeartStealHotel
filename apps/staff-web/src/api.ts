// Vite proxy chuyển /api -> http://localhost:4000

export type Department = 'RECEPTION' | 'KITCHEN' | 'HOUSEKEEPING' | 'MANAGER';
export const DEPARTMENTS: Department[] = ['RECEPTION', 'KITCHEN', 'HOUSEKEEPING', 'MANAGER'];

export interface Staff {
  id: string;
  name: string;
  email: string;
  department: Department;
  active: boolean;
}

export interface Session {
  token: string;
  staff: Staff;
}

/** Lỗi API theo dạng chung của backend: { statusCode, error }. status = 0 khi không kết nối được. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const STORAGE_KEY = 'heartsteal.staff';

export function loadSession(): Session | null {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
  } catch {
    return null;
  }
}

export function saveSession(session: Session | null) {
  try {
    if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage bị chặn: phiên chỉ sống trong bộ nhớ */
  }
}

let onUnauthorized = () => {};
/** Gọi khi API trả 401 cho một request có token (phiên hết hạn / bị khoá / đổi mật khẩu). */
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

/** Gọi REST API, tự gắn JWT nhân viên. `json` = body gửi đi. */
export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  const token = loadSession()?.token;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      ...rest,
      headers: {
        ...(json !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
        ...headers,
      },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch {
    throw new ApiError(0, 'Network error');
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized();
    throw new ApiError(res.status, body.error ?? `HTTP ${res.status}`);
  }
  return body as T;
}
