import { Body, Controller, Get, HttpCode, Ip, Post, Headers } from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Staff } from '../generated/prisma/client.js';
import { bearerToken } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { CurrentStaff, StaffAuth } from './decorators.js';
import { GuestLoginDto, GuestLoginResponseDto, StaffLoginDto, StaffLoginResponseDto, StaffMeDto } from './dto.js';
import { presentStaff } from './presenters.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('staff')
  @ApiOperation({ summary: 'Nhân viên đăng nhập', description: 'Bằng mã nhân viên hoặc email. Sai 5 lần trong 5 phút thì bị khoá 5 phút.' })
  @ApiCreatedResponse({ type: StaffLoginResponseDto })
  @ApiUnauthorizedResponse({ description: 'Sai mã/mật khẩu hoặc tài khoản đã khoá' })
  @ApiTooManyRequestsResponse({ description: 'Sai quá nhiều lần' })
  staffLogin(@Body() body: StaffLoginDto, @Ip() ip: string) {
    return this.auth.staffLogin(body.login, body.password, body.department, ip);
  }

  @Get('staff/me')
  @StaffAuth()
  @ApiOperation({ summary: 'Nhân viên đang đăng nhập' })
  @ApiOkResponse({ type: StaffMeDto })
  staffMe(@CurrentStaff() staff: Staff) {
    return { staff: presentStaff(staff) };
  }

  @Post('staff/logout')
  @HttpCode(204)
  @ApiOperation({ summary: 'Nhân viên đăng xuất (thiết bị này)' })
  @ApiNoContentResponse()
  staffLogout(@Headers('authorization') authorization?: string) {
    return this.logout(authorization);
  }

  @Post('guest')
  @ApiOperation({
    summary: 'Khách đăng nhập bằng mã phòng',
    description: 'Mã 6 ký tự do lễ tân cấp khi nhận phòng (vd A8K-92P). Sai 5 lần trong 5 phút thì bị khoá 5 phút.',
  })
  @ApiCreatedResponse({ type: GuestLoginResponseDto })
  @ApiUnauthorizedResponse({ description: 'Mã không đúng hoặc đã trả phòng' })
  @ApiTooManyRequestsResponse({ description: 'Sai quá nhiều lần' })
  guestLogin(@Body() body: GuestLoginDto, @Ip() ip: string) {
    return this.auth.guestLogin(body.code, ip);
  }

  @Post('guest/logout')
  @HttpCode(204)
  @ApiOperation({ summary: 'Khách đăng xuất (thiết bị này)' })
  @ApiNoContentResponse()
  guestLogout(@Headers('authorization') authorization?: string) {
    return this.logout(authorization);
  }

  /** Luôn trả 204: token hỏng/hết hạn coi như đã đăng xuất. */
  private async logout(authorization?: string) {
    const token = bearerToken(authorization);
    const payload = token ? await this.auth.verify(token) : null;
    if (payload?.exp) await this.auth.revoke(payload.jti, payload.exp);
  }
}
