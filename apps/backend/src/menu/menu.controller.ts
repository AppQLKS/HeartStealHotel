import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiCreatedResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AnyAuth, StaffAuth } from '../auth/decorators.js';
import { Department } from '../generated/prisma/client.js';
import { CreateMenuItemDto, DeleteMenuItemResultDto, MENU_CATEGORIES, MenuItemDto, SetAvailableDto, UpdateMenuItemDto } from './dto.js';
import { MenuService } from './menu.service.js';

@ApiTags('menu')
@Controller('menu')
export class MenuController {
  constructor(private readonly menu: MenuService) {}

  @Get()
  @AnyAuth()
  @ApiOperation({
    summary: 'Danh sách thực đơn (khách & nhân viên)',
    description: 'Trả toàn bộ món kèm trạng thái available, sắp theo danh mục (breakfast -> local -> drinks).',
  })
  @ApiQuery({ name: 'category', required: false, enum: MENU_CATEGORIES })
  @ApiQuery({ name: 'available', required: false, enum: ['true', 'false'] })
  @ApiOkResponse({ type: [MenuItemDto] })
  @ApiBadRequestResponse({ description: 'Tham số lọc không hợp lệ' })
  list(@Query('category') category?: string, @Query('available') available?: string) {
    return this.menu.list({ category, available });
  }

  @Get(':id')
  @AnyAuth()
  @ApiOperation({ summary: 'Chi tiết một món trong thực đơn' })
  @ApiOkResponse({ type: MenuItemDto })
  @ApiNotFoundResponse()
  get(@Param('id') id: string) {
    return this.menu.get(id);
  }

  @Post()
  @StaffAuth(Department.MANAGER, Department.RECEPTION)
  @ApiOperation({ summary: 'Thêm món mới vào thực đơn (Quản lý / Lễ tân)' })
  @ApiCreatedResponse({ type: MenuItemDto })
  @ApiBadRequestResponse({ description: 'Dữ liệu món không hợp lệ' })
  create(@Body() body: CreateMenuItemDto) {
    return this.menu.create(body);
  }

  @Patch(':id')
  @StaffAuth(Department.MANAGER, Department.RECEPTION)
  @ApiOperation({ summary: 'Cập nhật thông tin món (Quản lý / Lễ tân)' })
  @ApiOkResponse({ type: MenuItemDto })
  @ApiNotFoundResponse()
  @ApiBadRequestResponse({ description: 'Dữ liệu cập nhật không hợp lệ' })
  update(@Param('id') id: string, @Body() body: UpdateMenuItemDto) {
    return this.menu.update(id, body);
  }

  @Patch(':id/available')
  @StaffAuth(Department.MANAGER, Department.RECEPTION)
  @ApiOperation({ summary: 'Bật / tắt trạng thái Còn hàng / Hết hàng (Quản lý / Lễ tân)' })
  @ApiOkResponse({ type: MenuItemDto })
  @ApiNotFoundResponse()
  @ApiBadRequestResponse({ description: 'Giá trị available không hợp lệ' })
  setAvailable(@Param('id') id: string, @Body() body: SetAvailableDto) {
    return this.menu.setAvailable(id, body);
  }

  @Delete(':id')
  @StaffAuth(Department.MANAGER, Department.RECEPTION)
  @ApiOperation({
    summary: 'Xoá hoặc ẩn món (Quản lý / Lễ tân)',
    description: 'Món chưa có trong đơn cũ sẽ bị xoá hẳn; món đã có trong đơn cũ sẽ tự chuyển sang available=false để giữ lịch sử đơn.',
  })
  @ApiOkResponse({ type: DeleteMenuItemResultDto })
  @ApiNotFoundResponse()
  remove(@Param('id') id: string) {
    return this.menu.remove(id);
  }
}
