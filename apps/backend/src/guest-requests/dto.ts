import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Allow } from 'class-validator';
import { RequestStatus, RequestType } from '../generated/prisma/client.js';

// Kiểm tra chi tiết nằm ở GuestRequestsService để thông báo lỗi rõ ràng.
// @Allow() giữ lại trường (ValidationPipe whitelist bỏ mọi trường không có decorator).

export const SLOTS = ['10:00', '13:00', '16:00', '19:00'] as const;
export const AMENITY_IDS = ['towels', 'water', 'toiletries'] as const;
export const HOUSEKEEPING_SERVICES = ['clean_now', 'scheduled'] as const;

export class CreateGuestRequestDto {
  @ApiProperty({ enum: ['HOUSEKEEPING'], example: 'HOUSEKEEPING', description: 'HOUSEKEEPING = dọn phòng và/hoặc xin vật dụng' })
  @Allow()
  type: string;

  @ApiPropertyOptional({ enum: HOUSEKEEPING_SERVICES, nullable: true, description: 'Dọn ngay / hẹn giờ / null = chỉ xin vật dụng' })
  @Allow()
  service?: string | null;

  @ApiPropertyOptional({ enum: SLOTS, description: 'Bắt buộc khi service = scheduled' })
  @Allow()
  slot?: string;

  @ApiPropertyOptional({ enum: AMENITY_IDS, isArray: true, example: ['towels'] })
  @Allow()
  amenities?: string[];

  @ApiPropertyOptional({ maxLength: 200, example: 'Please knock softly' })
  @Allow()
  note?: string;
}

export class GuestRequestItemDto {
  @ApiProperty({ example: 'Fresh Bath Towels' }) name: string;
  @ApiProperty({ example: 2 }) qty: number;
  @ApiPropertyOptional({ enum: AMENITY_IDS, nullable: true }) amenity: string | null;
  @ApiPropertyOptional({ nullable: true, description: 'Đơn giá (món ăn)' }) price: number | null;
}

export class GuestRequestHistoryDto {
  @ApiProperty({ enum: RequestStatus }) status: RequestStatus;
  @ApiProperty() at: string;
}

export class GuestRequestDto {
  @ApiProperty({ example: 413 }) id: number;
  @ApiProperty({ enum: RequestType }) type: RequestType;
  @ApiProperty({ example: 'Clean Room Now' }) title: string;
  @ApiPropertyOptional({ nullable: true }) note: string | null;
  @ApiProperty({ enum: RequestStatus }) status: RequestStatus;
  @ApiPropertyOptional({ nullable: true, description: 'Giờ hẹn dọn phòng' }) scheduledFor: string | null;
  @ApiProperty() createdAt: string;
  @ApiPropertyOptional({ nullable: true }) completedAt: string | null;
  @ApiPropertyOptional({ nullable: true, description: 'Tên nhân viên nhận việc' }) assignee: string | null;
  @ApiProperty({ type: [GuestRequestItemDto] }) items: GuestRequestItemDto[];
  @ApiProperty({ type: [GuestRequestHistoryDto] }) history: GuestRequestHistoryDto[];
}

export class CreatedGuestRequestDto extends GuestRequestDto {
  @ApiPropertyOptional({ nullable: true, example: 20, description: 'Ước tính phút tới khi nhân viên tới; null nếu là lịch hẹn' })
  etaMinutes: number | null;
}
