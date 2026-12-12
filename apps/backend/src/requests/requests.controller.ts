import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentStaff, StaffAuth } from '../auth/decorators.js';
import { Department, RequestStatus, type Staff } from '../generated/prisma/client.js';
import { StaffRequestDto, UpdateRequestStatusDto } from './dto.js';
import { RequestsService } from './requests.service.js';

@ApiTags('requests')
@Controller('requests')
@StaffAuth()
export class RequestsController {
  constructor(private readonly requests: RequestsService) {}

  @Get()
  @ApiOperation({
    summary: 'Hàng chờ yêu cầu dịch vụ theo bộ phận',
    description: 'Bếp chỉ thấy đơn đồ ăn (FOOD); Buồng phòng thấy dọn phòng & vật dụng (HOUSEKEEPING, AMENITY); Lễ tân và Quản lý thấy tất cả.',
  })
  @ApiQuery({ name: 'status', required: false, enum: RequestStatus })
  @ApiQuery({ name: 'department', required: false, enum: [Department.KITCHEN, Department.HOUSEKEEPING] })
  @ApiQuery({ name: 'room', required: false, example: '204' })
  @ApiOkResponse({ type: [StaffRequestDto] })
  @ApiBadRequestResponse({ description: 'Tham số lọc không hợp lệ' })
  list(
    @CurrentStaff() actor: Staff,
    @Query('status') status?: string,
    @Query('department') department?: string,
    @Query('room') room?: string,
  ) {
    return this.requests.list(actor, { status, department, room });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết một yêu cầu dịch vụ' })
  @ApiOkResponse({ type: StaffRequestDto })
  @ApiForbiddenResponse({ description: 'Yêu cầu thuộc bộ phận khác' })
  @ApiNotFoundResponse()
  get(@Param('id') id: string, @CurrentStaff() actor: Staff) {
    return this.requests.get(id, actor);
  }

  @Post(':id/claim')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Nhận xử lý yêu cầu (Claim)',
    description: 'Khoá trạng thái sang IN_PROGRESS và gắn tên nhân viên. Nếu người khác đã nhận trước sẽ trả 409.',
  })
  @ApiOkResponse({ type: StaffRequestDto })
  @ApiForbiddenResponse({ description: 'Không thể nhận yêu cầu của bộ phận khác' })
  @ApiConflictResponse({ description: 'Yêu cầu đã được người khác nhận hoặc không còn ở trạng thái PENDING' })
  @ApiNotFoundResponse()
  claim(@Param('id') id: string, @CurrentStaff() actor: Staff) {
    return this.requests.claim(id, actor);
  }

  @Patch(':id/status')
  @ApiOperation({
    summary: 'Hoàn tất / trả lại / huỷ yêu cầu',
    description:
      'COMPLETED: người đã nhận việc hoặc Quản lý (dọn turnover xong tự đổi phòng về VACANT). ' +
      'PENDING: người nhận hoặc Quản lý trả việc về hàng chờ. CANCELLED: Lễ tân hoặc Quản lý.',
  })
  @ApiOkResponse({ type: StaffRequestDto })
  @ApiBadRequestResponse({ description: 'Trạng thái hoặc lý do không hợp lệ' })
  @ApiForbiddenResponse({ description: 'Không có quyền đổi trạng thái yêu cầu này' })
  @ApiConflictResponse({ description: 'Trạng thái hiện tại không cho phép chuyển đổi' })
  @ApiNotFoundResponse()
  updateStatus(@Param('id') id: string, @Body() body: UpdateRequestStatusDto, @CurrentStaff() actor: Staff) {
    return this.requests.updateStatus(id, body, actor);
  }
}
