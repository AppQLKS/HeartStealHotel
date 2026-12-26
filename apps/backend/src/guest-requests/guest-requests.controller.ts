import { TrackingGateway } from '../requests/tracking.gateway.js';
import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBadRequestResponse, ApiConflictResponse, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { GuestStay } from '../auth/auth.types.js';
import { CurrentStay, GuestAuth } from '../auth/decorators.js';
import { CreatedGuestRequestDto, CreateGuestRequestDto, GuestRequestDto } from './dto.js';
import { GuestRequestsService } from './guest-requests.service.js';

/** Yêu cầu dịch vụ của khách đang lưu trú (dọn phòng, vật dụng; đặt món thêm ở SCRUM-24). */
@ApiTags('guest')
@Controller('me/requests')
@GuestAuth()
export class GuestRequestsController {
  constructor(private readonly requests: GuestRequestsService, private readonly tracking: TrackingGateway) {}

  @Get()
  @ApiOperation({ summary: 'Lịch sử yêu cầu của lượt lưu trú hiện tại', description: 'Mới nhất trước. Không gồm yêu cầu của khách ở trước.' })
  @ApiOkResponse({ type: [GuestRequestDto] })
  list(@CurrentStay() stay: GuestStay) {
    return this.requests.list(stay);
  }

  @Post()
  @ApiOperation({
    summary: 'Gửi yêu cầu dọn phòng / xin vật dụng',
    description: 'Dọn ngay hoặc hẹn khung giờ, kèm vật dụng bổ sung. Yêu cầu chuyển tới bộ phận Buồng phòng (SCRUM-25).',
  })
  @ApiCreatedResponse({ type: CreatedGuestRequestDto })
  @ApiBadRequestResponse({ description: 'Dữ liệu không hợp lệ' })
  @ApiConflictResponse({ description: 'Đã có yêu cầu dọn phòng đang chờ' })
  async create(@CurrentStay() stay: GuestStay, @Body() body: CreateGuestRequestDto) {
    const result = await this.requests.create(stay, body);
    this.tracking.queueChanged('HOUSEKEEPING');
    return result;
  }
}
