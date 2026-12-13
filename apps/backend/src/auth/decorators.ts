import { applyDecorators, createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';
import type { Department } from '../generated/prisma/client.js';
import type { AuthedRequest, AuthRequirement } from './auth.types.js';

export const AUTH_KEY = 'heartsteal:auth';

/**
 * Route chỉ dành cho nhân viên đã đăng nhập.
 *   @StaffAuth()                                  -> mọi bộ phận
 *   @StaffAuth(Department.RECEPTION, Department.MANAGER) -> chỉ các bộ phận này (khác -> 403)
 * Gắn ở method sẽ ghi đè yêu cầu gắn ở controller.
 */
export function StaffAuth(...departments: Department[]) {
  const requirement: AuthRequirement = { kind: 'staff', departments };
  return applyDecorators(
    SetMetadata(AUTH_KEY, requirement),
    ApiBearerAuth('staff'),
    ApiUnauthorizedResponse({ description: 'Thiếu hoặc hết hạn token nhân viên' }),
    ...(departments.length ? [ApiForbiddenResponse({ description: `Chỉ bộ phận: ${departments.join(', ')}` })] : []),
  );
}

/** Route chỉ dành cho khách đang lưu trú (đăng nhập bằng mã phòng). */
export function GuestAuth() {
  const requirement: AuthRequirement = { kind: 'guest' };
  return applyDecorators(
    SetMetadata(AUTH_KEY, requirement),
    ApiBearerAuth('guest'),
    ApiUnauthorizedResponse({ description: 'Phiên khách hết hạn (đã trả phòng hoặc mã phòng đã đổi)' }),
  );
}

/** Route cho cả nhân viên và khách đang lưu trú (ví dụ: đọc thực đơn). */
export function AnyAuth() {
  const requirement: AuthRequirement = { kind: 'any' };
  return applyDecorators(
    SetMetadata(AUTH_KEY, requirement),
    ApiBearerAuth('staff'),
    ApiBearerAuth('guest'),
    ApiUnauthorizedResponse({ description: 'Thiếu hoặc hết hạn token nhân viên / khách' }),
  );
}

/** Nhân viên đang đăng nhập (route có @StaffAuth). */
export const CurrentStaff = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<AuthedRequest>().staff);

/** Lượt lưu trú của khách đang đăng nhập, kèm phòng (route có @GuestAuth). */
export const CurrentStay = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<AuthedRequest>().stay);
