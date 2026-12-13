import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { Department } from '../generated/prisma/client.js';

const MISSING = 'Enter your staff ID and password.';

export class StaffLoginDto {
  @ApiProperty({ description: 'Mã nhân viên hoặc email', example: 'RC-01' })
  // class-validator kiểm tra từ dưới lên: để IsString/IsNotEmpty dưới cùng cho thông báo "thiếu" hiện trước
  @MaxLength(120, { message: 'Staff ID or password is incorrect.' })
  @IsNotEmpty({ message: MISSING })
  @IsString({ message: MISSING })
  login: string;

  @ApiProperty({ example: 'shift2026' })
  @MaxLength(128, { message: 'Staff ID or password is incorrect.' })
  @IsNotEmpty({ message: MISSING })
  @IsString({ message: MISSING })
  password: string;

  @ApiPropertyOptional({ enum: Department, description: 'Bộ phận đăng nhập (màn hình mobile theo bộ phận). Quản lý vào được mọi bộ phận.' })
  @IsOptional()
  @IsEnum(Department, { message: 'Unknown department.' })
  department?: Department;
}

export class GuestLoginDto {
  @ApiProperty({ description: 'Mã phòng 6 ký tự, có hoặc không có dấu gạch', example: 'A8K-92P' })
  @IsString({ message: 'Room code must be 6 characters.' })
  @MaxLength(20, { message: 'Room code must be 6 characters.' })
  code: string;
}

export class StaffDto {
  @ApiProperty({ example: 'RC-01' }) id: string;
  @ApiProperty({ example: 'Maya Lin' }) name: string;
  @ApiProperty({ example: 'maya@heartsteal.vn' }) email: string;
  @ApiProperty({ enum: Department }) department: Department;
  @ApiProperty() active: boolean;
}

export class StaffLoginResponseDto {
  @ApiProperty({ description: 'JWT nhân viên, gửi ở header Authorization: Bearer <token>' }) token: string;
  @ApiProperty({ type: StaffDto }) staff: StaffDto;
}

export class StaffMeDto {
  @ApiProperty({ type: StaffDto }) staff: StaffDto;
}

class SessionGuestDto {
  @ApiProperty({ example: 'Elena Rostova' }) name: string;
  @ApiProperty({ example: 2 }) guests: number;
}
class SessionRoomDto {
  @ApiProperty({ example: '305' }) number: string;
  @ApiProperty({ example: 'Deluxe King' }) type: string;
  @ApiProperty({ example: 3 }) floor: number;
}
class SessionStayDto {
  @ApiProperty({ example: '2026-11-28' }) checkIn: string;
  @ApiProperty({ example: '2026-12-02' }) checkOut: string;
  @ApiProperty() checkoutRequested: boolean;
}

export class GuestSessionDto {
  @ApiProperty({ type: SessionGuestDto }) guest: SessionGuestDto;
  @ApiProperty({ type: SessionRoomDto }) room: SessionRoomDto;
  @ApiProperty({ type: SessionStayDto }) stay: SessionStayDto;
}

export class GuestLoginResponseDto extends GuestSessionDto {
  @ApiProperty({ description: 'JWT khách, hết hiệu lực khi trả phòng hoặc khi lễ tân đổi mã phòng' }) token: string;
}
