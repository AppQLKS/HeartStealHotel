import { Logger } from '@nestjs/common';
import { KnowledgeService } from './knowledge/knowledge.service.js';
import {
  Body,
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  ParseIntPipe,
  HttpCode,
  NotFoundException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiProperty,
  ApiOkResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiForbiddenResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, IsBoolean, Length, IsIn } from 'class-validator';
import { Department, Prisma } from './generated/prisma/client.js';
import { StaffAuth } from './auth/decorators.js';
import { PrismaService } from './prisma/prisma.service.js';
const categories = ['policy', 'breakfast', 'amenity', 'nearby'];
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
class Entry {
  @ApiProperty({ enum: categories }) @IsIn(categories) category!: string;
  @ApiProperty({ minLength: 1, maxLength: 120 }) @Transform(trim) @IsString() @Length(1, 120) title!: string;
  @ApiProperty({ minLength: 1, maxLength: 4000 }) @Transform(trim) @IsString() @Length(1, 4000) content!: string;
  @ApiProperty({ description: 'Chỉ nội dung đã công bố mới được dùng để trả lời khách.' })
  @IsBoolean()
  published!: boolean;
}
class Article extends Entry {
  @ApiProperty() id!: number;
  @ApiProperty({ type: String, format: 'date-time' }) updatedAt!: Date;
}
@ApiTags('HotelKnowledgeBase')
@ApiUnauthorizedResponse({ description: 'Cần đăng nhập nhân viên' })
@ApiForbiddenResponse({ description: 'Chỉ quản lý được thao tác' })
@ApiBadRequestResponse({ description: 'ID hoặc nội dung không hợp lệ' })
@StaffAuth(Department.MANAGER)
@Controller('knowledge')
export class KnowledgeController {
  constructor(private readonly db: PrismaService, private readonly knowledge: KnowledgeService) {}

  private pending = Promise.resolve();
  private scheduleSync() {
    this.pending = this.pending.then(() => this.knowledge.syncHotel()).catch(() => {
      Logger.warn('Knowledge sync failed. Check Gemini configuration and retry knowledge:ingest -- --hotel.', 'KnowledgeController');
    });
  }
  @Get()
  @ApiOperation({ summary: 'Danh sách bài viết gồm cả bản nháp' })
  @ApiOkResponse({ type: [Article] })
  list() {
    return this.db.hotelKnowledgeBase.findMany({ orderBy: { id: 'desc' } });
  }
  @Post()
  @ApiOperation({ summary: 'Tạo nội dung khách sạn' })
  @ApiCreatedResponse({ type: Article })
  async create(@Body() data: Entry) {
    const row = await this.db.hotelKnowledgeBase.create({ data });
    if (row.published) this.scheduleSync();
    return row;
  }
  @Get(':id')
  @ApiOperation({ summary: 'Đọc chi tiết nội dung' })
  @ApiOkResponse({ type: Article })
  @ApiNotFoundResponse()
  async get(@Param('id', ParseIntPipe) id: number) {
    const row = await this.db.hotelKnowledgeBase.findUnique({ where: { id } });
    if (!row) throw new NotFoundException();
    return row;
  }
  @Put(':id')
  @ApiOperation({ summary: 'Thay nội dung hoặc thay đổi trạng thái công bố' })
  @ApiOkResponse({ type: Article })
  @ApiNotFoundResponse()
  async update(@Param('id', ParseIntPipe) id: number, @Body() data: Entry) {
    try {
      const row = await this.db.hotelKnowledgeBase.update({ where: { id }, data });
      this.scheduleSync();
      return row;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025') throw new NotFoundException();
      throw e;
    }
  }
  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Xóa bài viết' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  async remove(@Param('id', ParseIntPipe) id: number) {
    if (!(await this.db.hotelKnowledgeBase.deleteMany({ where: { id } })).count) throw new NotFoundException();
    this.scheduleSync();
  }
}
