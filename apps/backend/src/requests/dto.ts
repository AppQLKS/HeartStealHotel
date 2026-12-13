import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { Department, RequestStatus, RequestType } from '../generated/prisma/client.js';

export const UPDATABLE_STATUSES = [RequestStatus.COMPLETED, RequestStatus.CANCELLED, RequestStatus.PENDING] as const;
export type UpdatableRequestStatus = (typeof UPDATABLE_STATUSES)[number];

export class UpdateRequestStatusDto {
  @ApiProperty({
    enum: UPDATABLE_STATUSES,
    example: RequestStatus.COMPLETED,
    description: 'COMPLETED = hoàn tất, CANCELLED = huỷ, PENDING = trả lại hàng chờ',
  })
  @IsIn(UPDATABLE_STATUSES, { message: 'Invalid request status.' })
  status: UpdatableRequestStatus;

  @ApiPropertyOptional({ maxLength: 200, description: 'Lý do huỷ hoặc trả lại hàng chờ (không bắt buộc)' })
  @IsOptional()
  @IsString({ message: 'Reason must be text.' })
  reason?: string;
}

export class RequestStaffDto {
  @ApiProperty({ example: 'KT-02' }) id: string;
  @ApiProperty({ example: 'Marco Rossi' }) name: string;
  @ApiPropertyOptional({ enum: Department }) department?: Department;
}

export class StaffRequestItemDto {
  @ApiProperty({ example: 1 }) id: number;
  @ApiPropertyOptional({ nullable: true, example: 'm5' }) menuItemId: string | null;
  @ApiPropertyOptional({ nullable: true, example: null }) amenity: string | null;
  @ApiProperty({ example: 'Truffle Wagyu Burger' }) name: string;
  @ApiProperty({ example: 1 }) qty: number;
  @ApiPropertyOptional({ nullable: true, example: 28 }) price: number | null;
}

export class StaffRequestHistoryDto {
  @ApiProperty({ enum: RequestStatus }) status: RequestStatus;
  @ApiProperty({ example: '2026-12-12T05:00:00.000Z' }) at: string;
  @ApiPropertyOptional({ type: RequestStaffDto, nullable: true }) by: RequestStaffDto | null;
  @ApiPropertyOptional({ nullable: true }) reason: string | null;
}

export class StaffRequestDto {
  @ApiProperty({ example: 412 }) id: number;
  @ApiProperty({ example: '204' }) roomNumber: string;
  @ApiProperty({ enum: RequestType }) type: RequestType;
  @ApiProperty({ enum: [Department.KITCHEN, Department.HOUSEKEEPING] }) department: Department;
  @ApiPropertyOptional({ nullable: true, example: 'turnover' }) kind: string | null;
  @ApiProperty({ example: 'Room Service' }) title: string;
  @ApiPropertyOptional({ nullable: true }) note: string | null;
  @ApiProperty({ enum: RequestStatus }) status: RequestStatus;
  @ApiPropertyOptional({ type: RequestStaffDto, nullable: true }) assignedTo: RequestStaffDto | null;
  @ApiPropertyOptional({ nullable: true }) scheduledFor: string | null;
  @ApiPropertyOptional({ nullable: true }) claimedAt: string | null;
  @ApiPropertyOptional({ nullable: true }) completedAt: string | null;
  @ApiProperty({ example: '2026-12-12T05:00:00.000Z' }) createdAt: string;
  @ApiProperty({ type: [StaffRequestItemDto] }) items: StaffRequestItemDto[];
  @ApiProperty({ type: [StaffRequestHistoryDto] }) history: StaffRequestHistoryDto[];
}
