import { Body, Controller, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiConflictResponse, ApiCreatedResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentStaff, StaffAuth } from '../auth/decorators.js';
import { Department, type Staff } from '../generated/prisma/client.js';
import { CreateStaffDto, ResetPasswordDto, SetActiveDto, StaffAdminDto, UpdateStaffDto } from './dto.js';
import { StaffService } from './staff.service.js';

@ApiTags('staff')
@Controller('staff')
@StaffAuth(Department.MANAGER)
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get()
  @ApiOperation({ summary: 'Danh sách nhân viên (kèm số việc đang làm)' })
  @ApiOkResponse({ type: [StaffAdminDto] })
  list() {
    return this.staff.list();
  }

  @Post()
  @ApiOperation({ summary: 'Thêm nhân viên', description: 'Mã nhân viên tự sinh theo bộ phận (HK-06...).' })
  @ApiCreatedResponse({ type: StaffAdminDto })
  @ApiConflictResponse({ description: 'Email đã được dùng' })
  create(@Body() body: CreateStaffDto) {
    return this.staff.create(body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Sửa tên / email / bộ phận' })
  @ApiOkResponse({ type: StaffAdminDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'Tự đổi bộ phận, email trùng, hoặc sẽ không còn quản lý nào hoạt động' })
  update(@Param('id') id: string, @Body() body: UpdateStaffDto, @CurrentStaff() actor: Staff) {
    return this.staff.update(id, body, actor);
  }

  @Post(':id/password')
  @HttpCode(200)
  @ApiOperation({ summary: 'Đặt lại mật khẩu', description: 'Nhân viên bị đăng xuất trên mọi thiết bị.' })
  @ApiOkResponse({ type: StaffAdminDto })
  @ApiNotFoundResponse()
  resetPassword(@Param('id') id: string, @Body() body: ResetPasswordDto) {
    return this.staff.resetPassword(id, body);
  }

  @Post(':id/active')
  @HttpCode(200)
  @ApiOperation({ summary: 'Khoá / mở khoá tài khoản', description: 'Khoá: đăng xuất ngay, việc đang làm trả về hàng chờ.' })
  @ApiOkResponse({ type: StaffAdminDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'Tự khoá mình hoặc khoá quản lý cuối cùng' })
  setActive(@Param('id') id: string, @Body() body: SetActiveDto, @CurrentStaff() actor: Staff) {
    return this.staff.setActive(id, body, actor);
  }
}
