import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthService } from './auth.service.js';
import type { AuthedRequest, AuthRequirement } from './auth.types.js';
import { AUTH_KEY } from './decorators.js';

export function bearerToken(header: string | undefined): string | null {
  const [scheme, token] = (header ?? '').split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token : null;
}

const STAFF_401 = 'Please sign in to your shift.';
const GUEST_401 = 'Session expired. Please enter your room code again.';

/**
 * Guard toàn cục (JWT + RBAC). Route không gắn @StaffAuth/@GuestAuth là công khai.
 * Mỗi request kiểm tra lại CSDL để token hết hiệu lực ngay khi: nhân viên bị khoá / đổi mật khẩu,
 * khách trả phòng / lễ tân đổi mã phòng, hoặc token đã đăng xuất.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const need = this.reflector.getAllAndOverride<AuthRequirement | undefined>(AUTH_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!need) return true;

    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const unauthorized = new UnauthorizedException(need.kind === 'staff' ? STAFF_401 : GUEST_401);
    const token = bearerToken(req.headers.authorization);
    const payload = token ? await this.auth.verify(token) : null;
    if (!payload || payload.typ !== need.kind) throw unauthorized;

    if (payload.typ === 'staff' && need.kind === 'staff') {
      const staff = await this.auth.resolveStaff(payload);
      if (!staff) throw unauthorized;
      if (need.departments.length && !need.departments.includes(staff.department)) {
        throw new ForbiddenException('Your role cannot do this.');
      }
      req.staff = staff;
    } else if (payload.typ === 'guest') {
      const stay = await this.auth.resolveGuest(payload);
      if (!stay) throw unauthorized;
      req.stay = stay;
    }
    req.auth = { jti: payload.jti, exp: payload.exp ?? 0 };
    return true;
  }
}
