import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString } from 'class-validator';

export const MENU_CATEGORIES = ['breakfast', 'local', 'drinks'] as const;
export type MenuCategory = (typeof MENU_CATEGORIES)[number];

// Kiểm tra chi tiết (độ dài, giá > 0, URL ảnh) nằm ở MenuService để thông báo lỗi rõ ràng, thống nhất.

export class CreateMenuItemDto {
  @ApiProperty({ example: 'Bánh Mì Trứng Ốp La', maxLength: 80 })
  @IsString({ message: 'Enter the item name.' })
  name: string;

  @ApiPropertyOptional({ example: 'Crispy baguette, two sunny-side eggs, fresh herbs', maxLength: 240 })
  @IsOptional()
  @IsString({ message: 'Description must be text.' })
  description?: string;

  @ApiProperty({ example: 12.5, minimum: 0, exclusiveMinimum: true, description: 'Giá món (> 0)' })
  @IsNumber({ allowNaN: false, allowInfinity: false }, { message: 'Price must be greater than 0.' })
  price: number;

  @ApiProperty({ example: 10, minimum: 1, maximum: 240, description: 'Thời gian chuẩn bị (phút, số nguyên dương)' })
  @IsInt({ message: 'Preparation time must be a positive whole number.' })
  prepMinutes: number;

  @ApiProperty({ enum: MENU_CATEGORIES, example: 'breakfast' })
  @IsIn(MENU_CATEGORIES, { message: 'Choose a valid category: breakfast, local, drinks.' })
  category: MenuCategory;

  @ApiPropertyOptional({ example: 'https://example.com/pho.jpg', nullable: true })
  @IsOptional()
  @IsString({ message: 'Enter a valid image URL (http or https).' })
  image?: string | null;

  @ApiPropertyOptional({ default: true, description: 'Mặc định true (còn hàng)' })
  @IsOptional()
  @IsBoolean({ message: 'Send available: true or false.' })
  available?: boolean;
}

export class UpdateMenuItemDto {
  @ApiPropertyOptional({ maxLength: 80 })
  @IsOptional()
  @IsString({ message: 'Enter the item name.' })
  name?: string;

  @ApiPropertyOptional({ maxLength: 240 })
  @IsOptional()
  @IsString({ message: 'Description must be text.' })
  description?: string;

  @ApiPropertyOptional({ minimum: 0, exclusiveMinimum: true })
  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false }, { message: 'Price must be greater than 0.' })
  price?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 240 })
  @IsOptional()
  @IsInt({ message: 'Preparation time must be a positive whole number.' })
  prepMinutes?: number;

  @ApiPropertyOptional({ enum: MENU_CATEGORIES })
  @IsOptional()
  @IsIn(MENU_CATEGORIES, { message: 'Choose a valid category: breakfast, local, drinks.' })
  category?: MenuCategory;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString({ message: 'Enter a valid image URL (http or https).' })
  image?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean({ message: 'Send available: true or false.' })
  available?: boolean;
}

export class SetAvailableDto {
  @ApiProperty({ description: 'true = còn hàng, false = hết hàng' })
  @IsBoolean({ message: 'Send available: true or false.' })
  available: boolean;
}

export class MenuItemDto {
  @ApiProperty({ example: 'm1' }) id: string;
  @ApiProperty({ example: 'Tenderloin Beef Pho' }) name: string;
  @ApiProperty({ example: '12-hour star anise broth, rice noodles, fresh herbs' }) description: string;
  @ApiProperty({ example: 18 }) price: number;
  @ApiProperty({ example: 18 }) prepMinutes: number;
  @ApiProperty({ enum: MENU_CATEGORIES, example: 'local' }) category: MenuCategory;
  @ApiPropertyOptional({ nullable: true, example: null }) image: string | null;
  @ApiProperty({ example: true }) available: boolean;
}

export class DeleteMenuItemResultDto {
  @ApiProperty({ enum: ['deleted', 'hidden'], description: 'deleted = đã xoá hẳn; hidden = đã có trong đơn cũ nên ẩn (available=false)' })
  action: 'deleted' | 'hidden';

  @ApiProperty({ type: MenuItemDto })
  item: MenuItemDto;
}
