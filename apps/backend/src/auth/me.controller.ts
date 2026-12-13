import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { GuestStay } from './auth.types.js';
import { CurrentStay, GuestAuth } from './decorators.js';
import { GuestSessionDto } from './dto.js';
import { presentSession } from './presenters.js';

/** Dữ liệu của khách đang đăng nhập. Các route /me khác (yêu cầu, hoá đơn, trả phòng) thêm ở các phần sau. */
@ApiTags('guest')
@Controller('me')
@GuestAuth()
export class MeController {
  @Get()
  @ApiOperation({ summary: 'Phiên hiện tại của khách (tên, phòng, ngày ở)' })
  @ApiOkResponse({ type: GuestSessionDto })
  me(@CurrentStay() stay: GuestStay) {
    return presentSession(stay);
  }
}
