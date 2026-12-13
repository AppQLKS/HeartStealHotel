import type { Request } from 'express';
import type { Department, Room, Staff, Stay } from '../generated/prisma/client.js';

/** JWT nhân viên: sub = mã nhân viên, ver = Staff.tokenVersion lúc ký. */
export interface StaffJwtPayload {
  typ: 'staff';
  sub: string;
  dept: Department;
  ver: number;
  jti: string;
  exp?: number;
}

/** JWT khách: sub = id lượt lưu trú, cv = Stay.codeVersion lúc ký (đổi mã phòng -> token cũ hết hiệu lực). */
export interface GuestJwtPayload {
  typ: 'guest';
  sub: string;
  room: string;
  cv: number;
  jti: string;
  exp?: number;
}

export type JwtPayload = StaffJwtPayload | GuestJwtPayload;

/** Yêu cầu xác thực gắn lên route bằng @StaffAuth() / @GuestAuth() / @AnyAuth(). */
export type AuthRequirement = { kind: 'staff'; departments: Department[] } | { kind: 'guest' } | { kind: 'any' };

export type GuestStay = Stay & { room: Room };

export interface AuthedRequest extends Request {
  staff?: Staff;
  stay?: GuestStay;
  /** jti + hạn của token hiện tại (dùng khi đăng xuất). */
  auth?: { jti: string; exp: number };
}
