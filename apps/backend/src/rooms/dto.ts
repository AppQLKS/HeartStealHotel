import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsString } from 'class-validator';
import { RoomStatus } from '../generated/prisma/client.js';

// Kiểm tra chi tiết (độ dài tên, số khách, ngày trả phòng) nằm ở RoomsService để thông báo lỗi rõ ràng.

export class CheckInDto {
  @ApiProperty({ example: 'Nguyễn Văn An', maxLength: 80 })
  @IsString({ message: 'Enter the guest name.' })
  guestName: string;

  @ApiProperty({ example: 2, minimum: 1, maximum: 6 })
  @IsInt({ message: 'Number of guests must be from 1 to 6.' })
  guests: number;

  @ApiProperty({ example: '2026-12-15', description: 'Ngày trả phòng YYYY-MM-DD, từ ngày mai đến tối đa 60 đêm' })
  @IsString({ message: 'Choose a check-out date from tomorrow up to 60 nights.' })
  checkOut: string;
}

export class RoomStayDto {
  @ApiProperty() id: string;
  @ApiProperty() guestName: string;
  @ApiProperty() guests: number;
  @ApiProperty({ example: '2026-12-12' }) checkIn: string;
  @ApiProperty({ example: '2026-12-15' }) checkOut: string;
  @ApiProperty() checkoutRequested: boolean;
  @ApiPropertyOptional({ example: 'K4R-92B', description: 'Chỉ Lễ tân và Quản lý thấy' }) accessCode?: string;
}

export class RoomDto {
  @ApiProperty({ example: '101' }) number: string;
  @ApiProperty({ example: 1 }) floor: number;
  @ApiProperty({ example: 'Garden Studio' }) type: string;
  @ApiProperty({ enum: RoomStatus }) status: RoomStatus;
  @ApiPropertyOptional({ type: RoomStayDto, nullable: true, description: 'Lượt lưu trú đang mở (danh sách không kèm mã phòng)' })
  stay: RoomStayDto | null;
}

export class CheckOutResultDto {
  @ApiProperty({ example: '101' }) number: string;
  @ApiProperty({ enum: RoomStatus, example: RoomStatus.CLEANING }) status: RoomStatus;
  @ApiProperty({ example: 'Arthur Pendelton' }) guestName: string;
  @ApiProperty({ example: '2026-12-12T10:30:00.000Z' }) checkedOutAt: string;
  @ApiProperty({ example: 0, description: 'Số yêu cầu còn mở bị huỷ do khách đã trả phòng' }) cancelledRequests: number;
  @ApiProperty({ example: 413, description: 'Việc dọn phòng (turnover) giao cho buồng phòng' }) turnoverRequestId: number;
}

export class AccessCodeDto {
  @ApiProperty({ example: 'K4R-92B' }) accessCode: string;
}
