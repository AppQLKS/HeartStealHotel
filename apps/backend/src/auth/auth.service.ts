import { ForbiddenException, HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'node:crypto';
import { verifyPassword } from '../common/passwords.js';
import { Department, type Staff } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { GuestJwtPayload, GuestStay, JwtPayload, StaffJwtPayload } from './auth.types.js';
import { LoginThrottle } from './login-throttle.service.js';
import { presentSession, presentStaff } from './presenters.js';

/** Một ca làm việc. */
export const STAFF_TOKEN_TTL = 12 * 60 * 60;
/** Token khách sống tối đa 30 ngày, nhưng hết hiệu lực ngay khi trả phòng hoặc lễ tân đổi mã. */
export const GUEST_TOKEN_TTL = 30 * 24 * 60 * 60;

// Hash giả để vẫn chạy scrypt khi không tìm thấy tài khoản (thời gian phản hồi tương đương)
const DUMMY_HASH = 'scrypt$00000000000000000000000000000000$' + '0'.repeat(64);

/** Chuẩn hoá mã phòng: bỏ ký tự không phải chữ/số, viết hoa ("a8k-92p" -> "A8K92P"). */
export const normalizeCode = (code: unknown) => String(code ?? '').replace(/[^a-z0-9]/gi, '').toUpperCase();

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly throttle: LoginThrottle,
  ) {}

  // ---- Nhân viên ----

  /**
   * Đăng nhập bằng mã nhân viên (HK-04) hoặc email + mật khẩu.
   * department (nếu gửi) phải khớp bộ phận của tài khoản; quản lý đăng nhập được mọi bộ phận.
   */
  async staffLogin(login: string, password: string, department: Department | undefined, ip: string) {
    const key = `staff:${ip}`;
    if (this.throttle.isLockedOut(key)) {
      throw new HttpException('Too many attempts. Please wait a few minutes or contact your manager.', HttpStatus.TOO_MANY_REQUESTS);
    }

    const needle = login.trim().toLowerCase();
    const staff = await this.prisma.staff.findFirst({
      where: { OR: [{ id: { equals: needle, mode: 'insensitive' } }, { email: { equals: needle, mode: 'insensitive' } }] },
    });
    const ok = verifyPassword(password, staff?.passwordHash ?? DUMMY_HASH);
    // Tài khoản bị khoá trả lỗi giống sai mật khẩu (không lộ tài khoản nào tồn tại)
    if (!staff || !ok || !staff.active) {
      this.throttle.recordFailure(key);
      throw new UnauthorizedException('Staff ID or password is incorrect.');
    }
    if (department && staff.department !== department && staff.department !== Department.MANAGER) {
      throw new ForbiddenException(`This account belongs to ${staff.department}, not ${department}.`);
    }
    this.throttle.clear(key);
    return { token: await this.signStaff(staff), staff: presentStaff(staff) };
  }

  signStaff(staff: Staff) {
    const payload: StaffJwtPayload = { typ: 'staff', sub: staff.id, dept: staff.department, ver: staff.tokenVersion, jti: randomUUID() };
    return this.jwt.signAsync(payload, { expiresIn: STAFF_TOKEN_TTL });
  }

  /** Nhân viên còn hợp lệ: tồn tại, đang hoạt động, chưa đổi mật khẩu / bị khoá kể từ lúc ký token. */
  async resolveStaff(payload: StaffJwtPayload) {
    const staff = await this.prisma.staff.findUnique({ where: { id: payload.sub } });
    return staff && staff.active && staff.tokenVersion === payload.ver ? staff : null;
  }

  // ---- Khách ----

  /** Đăng nhập bằng mã phòng 6 ký tự của lượt lưu trú đang mở. */
  async guestLogin(rawCode: string, ip: string) {
    const key = `guest:${ip}`;
    if (this.throttle.isLockedOut(key)) {
      throw new HttpException('Too many attempts. Please wait a few minutes or dial 0 for reception.', HttpStatus.TOO_MANY_REQUESTS);
    }
    const code = normalizeCode(rawCode);
    if (code.length !== 6) throw new HttpException('Room code must be 6 characters.', HttpStatus.BAD_REQUEST);

    const stay = await this.prisma.stay.findFirst({ where: { accessCode: code, active: true }, include: { room: true } });
    if (!stay) {
      this.throttle.recordFailure(key);
      throw new UnauthorizedException('That code is not valid. Check your keycard or dial 0 for reception.');
    }
    this.throttle.clear(key);
    return { token: await this.signGuest(stay), ...presentSession(stay) };
  }

  signGuest(stay: GuestStay) {
    const payload: GuestJwtPayload = { typ: 'guest', sub: stay.id, room: stay.roomNumber, cv: stay.codeVersion, jti: randomUUID() };
    return this.jwt.signAsync(payload, { expiresIn: GUEST_TOKEN_TTL });
  }

  /** Lượt lưu trú còn hợp lệ: chưa trả phòng và mã phòng chưa bị đổi kể từ lúc ký token. */
  async resolveGuest(payload: GuestJwtPayload): Promise<GuestStay | null> {
    const stay = await this.prisma.stay.findUnique({ where: { id: payload.sub }, include: { room: true } });
    return stay && stay.active && stay.accessCode && stay.codeVersion === payload.cv ? stay : null;
  }

  // ---- Token ----

  /** Giải mã + kiểm tra chữ ký/hạn; null nếu không hợp lệ hoặc đã đăng xuất. */
  async verify(token: string): Promise<JwtPayload | null> {
    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(token);
    } catch {
      return null;
    }
    if (!payload.jti) return null;
    const revoked = await this.prisma.revokedToken.findUnique({ where: { jti: payload.jti } });
    return revoked ? null : payload;
  }

  /** Đăng xuất một token (chỉ thiết bị này). Dọn luôn các dòng đã hết hạn. */
  async revoke(jti: string, exp: number) {
    const expiresAt = new Date(exp * 1000);
    await this.prisma.$transaction([
      this.prisma.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${jti}))::text`,
      this.prisma.pushDevice.deleteMany({ where: { jti } }),
      this.prisma.revokedToken.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
      this.prisma.revokedToken.upsert({ where: { jti }, create: { jti, expiresAt }, update: {} }),
    ]);
  }

  /** Đăng xuất mọi thiết bị của một nhân viên (đổi mật khẩu, khoá tài khoản). */
  async revokeAllStaffTokens(staffId: string) {
    await this.prisma.staff.update({ where: { id: staffId }, data: { tokenVersion: { increment: 1 } } });
  }
}
