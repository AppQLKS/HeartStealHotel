import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiConflictResponse, ApiCreatedResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentStaff, StaffAuth } from '../auth/decorators.js';
import { Department, type Staff } from '../generated/prisma/client.js';
import { AccessCodeDto, CheckInDto, CheckOutResultDto, RoomDto } from './dto.js';
import { RoomsService } from './rooms.service.js';

@ApiTags('rooms')
@Controller('rooms')
@StaffAuth()
export class RoomsController {
  constructor(private readonly rooms: RoomsService) {}

  @Get()
  @ApiOperation({ summary: 'Sơ đồ phòng (mọi bộ phận)', description: 'Không trả mã phòng trong danh sách.' })
  @ApiOkResponse({ type: [RoomDto] })
  list() {
    return this.rooms.list();
  }

  @Get(':number')
  @ApiOperation({ summary: 'Chi tiết phòng', description: 'Mã phòng chỉ trả cho Lễ tân và Quản lý.' })
  @ApiOkResponse({ type: RoomDto })
  @ApiNotFoundResponse()
  get(@Param('number') number: string, @CurrentStaff() actor: Staff) {
    return this.rooms.get(number, actor);
  }

  @Post(':number/checkin')
  @StaffAuth(Department.RECEPTION, Department.MANAGER)
  @ApiOperation({ summary: 'Nhận phòng (check-in)', description: 'Tạo lượt lưu trú, sinh mã phòng 6 ký tự (SCRUM-21, SCRUM-52).' })
  @ApiCreatedResponse({ type: RoomDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'Phòng đang có khách hoặc chưa dọn' })
  checkIn(@Param('number') number: string, @Body() body: CheckInDto, @CurrentStaff() actor: Staff) {
    return this.rooms.checkIn(number, body, actor);
  }

  @Post(':number/checkout')
  @HttpCode(200)
  @StaffAuth(Department.RECEPTION, Department.MANAGER)
  @ApiOperation({
    summary: 'Trả phòng (check-out)',
    description: 'Đóng lượt lưu trú, vô hiệu mã phòng và mọi phiên khách, phòng chuyển Cần dọn và tạo việc dọn cho buồng phòng (SCRUM-48).',
  })
  @ApiOkResponse({ type: CheckOutResultDto })
  @ApiNotFoundResponse({ description: 'Phòng không tồn tại hoặc không có khách' })
  checkOut(@Param('number') number: string, @CurrentStaff() actor: Staff) {
    return this.rooms.checkOut(number, actor);
  }

  @Post(':number/code')
  @HttpCode(200)
  @StaffAuth(Department.RECEPTION, Department.MANAGER)
  @ApiOperation({ summary: 'Đổi mã phòng', description: 'Khách báo lộ mã: sinh mã mới, mọi thiết bị dùng mã cũ bị đăng xuất.' })
  @ApiOkResponse({ type: AccessCodeDto })
  @ApiNotFoundResponse({ description: 'Phòng không tồn tại hoặc không có khách' })
  rotateCode(@Param('number') number: string) {
    return this.rooms.rotateCode(number);
  }
}
