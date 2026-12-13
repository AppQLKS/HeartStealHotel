import { Injectable } from '@nestjs/common';

const MAX_FAILS = 5;
const WINDOW_MS = 5 * 60_000;

/**
 * Chặn dò mã phòng / mật khẩu: sai 5 lần trong 5 phút thì khoá key đó 5 phút.
 * Lưu trong bộ nhớ của tiến trình (đủ cho một instance API; chạy nhiều instance thì chuyển sang Redis).
 */
@Injectable()
export class LoginThrottle {
  private readonly failures = new Map<string, { count: number; resetAt: number }>();

  isLockedOut(key: string): boolean {
    const f = this.failures.get(key);
    if (!f) return false;
    if (Date.now() > f.resetAt) {
      this.failures.delete(key);
      return false;
    }
    return f.count >= MAX_FAILS;
  }

  recordFailure(key: string) {
    const now = Date.now();
    const f = this.failures.get(key);
    if (!f || now > f.resetAt) this.failures.set(key, { count: 1, resetAt: now + WINDOW_MS });
    else f.count += 1;
  }

  clear(key: string) {
    this.failures.delete(key);
  }

  /** Chỉ dùng trong test. */
  reset() {
    this.failures.clear();
  }
}
