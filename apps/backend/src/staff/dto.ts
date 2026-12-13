import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsOptional, IsString } from 'class-validator';
import { Department } from '../generated/prisma/client.js';
import { StaffDto } from '../auth/dto.js';

// Kiểm tra chi tiết (độ dài, email trùng, chuẩn hoá) nằm ở StaffService để thông báo lỗi giống bản cũ.

export class CreateStaffDto {
  @ApiProperty({ example: 'Lan Pham', maxLength: 80 })
  @IsString({ message: 'Enter the staff member’s name.' })
  name: string;

  @ApiProperty({ example: 'lan@heartsteal.vn' })
  @IsString({ message: 'Enter a valid email address.' })
  email: string;

  @ApiProperty({ enum: Department, description: 'Mã nhân viên được tạo theo bộ phận: RC-, KT-, HK-, MG-' })
  @IsEnum(Department, { message: 'Choose a department.' })
  department: Department;

  @ApiProperty({ minLength: 8, maxLength: 128 })
  @IsString({ message: 'Password must be at least 8 characters.' })
  password: string;
}

export class UpdateStaffDto {
  @ApiPropertyOptional({ maxLength: 80 })
  @IsOptional()
  @IsString({ message: 'Enter the staff member’s name.' })
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString({ message: 'Enter a valid email address.' })
  email?: string;

  @ApiPropertyOptional({ enum: Department, description: 'Không đổi được bộ phận của chính mình. Đổi bộ phận thì việc đang làm trả về hàng chờ.' })
  @IsOptional()
  @IsEnum(Department, { message: 'Choose a department.' })
  department?: Department;
}

export class ResetPasswordDto {
  @ApiProperty({ minLength: 8, maxLength: 128 })
  @IsString({ message: 'Password must be at least 8 characters.' })
  password: string;
}

export class SetActiveDto {
  @ApiProperty({ description: 'false = khoá (đăng xuất ngay, việc đang làm trả về hàng chờ)' })
  @IsBoolean({ message: 'Send active: true or false.' })
  active: boolean;
}

export class StaffAdminDto extends StaffDto {
  @ApiProperty({ description: 'Số việc đang làm (IN_PROGRESS)', example: 1 })
  activeTasks: number;
}
