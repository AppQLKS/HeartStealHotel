import { TrackingGateway } from '../requests/tracking.gateway.js';
import { Body, Controller, Post, ConflictException } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsString,
  Min,
  Max,
  MaxLength,
  ValidateNested,
  IsNumber,
  IsObject,
} from 'class-validator';
import { CurrentStay, GuestAuth } from '../auth/decorators.js';
import type { GuestStay } from '../auth/auth.types.js';
import { PrismaService } from '../prisma/prisma.service.js';

class Choice {
  @IsString() @MaxLength(100) id!: string;
  @IsInt() @Min(1) @Max(99) qty!: number;
  @IsNumber() price!: number;
}
class Cart {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => Choice)
  items!: Choice[];
  @IsString() @MaxLength(200) note!: string;
}

@Controller()
export class FoodController {
  constructor(private readonly db: PrismaService, private readonly tracking: TrackingGateway) {}
  @GuestAuth()
  @Post('me/food')
  async order(@CurrentStay() stay: GuestStay, @Body() cart: Cart) {
    const order = await this.db.$transaction(async (tx) => {
      const active = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM stays WHERE id = ${stay.id} AND active AND code_version = ${stay.codeVersion} FOR UPDATE`;
      if (!active.length) throw new ConflictException('Stay closed');
      const menu = await tx.menuItem.findMany({ where: { available: true, id: { in: cart.items.map((i) => i.id) } } });
      if (menu.length !== cart.items.length) throw new ConflictException('Refresh menu');
      const create = cart.items.map((i) => {
        const m = menu.find((x) => x.id === i.id);
        if (!m || Number(m.price) !== i.price) throw new ConflictException('Refresh menu');
        return { menuItemId: m.id, qty: i.qty, price: m.price, name: m.name };
      });
      return tx.serviceRequest.create({
        data: {
          stayId: stay.id,
          roomNumber: stay.roomNumber,
          type: 'FOOD',
          title: 'Room service',
          note: cart.note.trim(),
          items: { create },
          history: { create: { status: 'PENDING' } },
        },
        select: { id: true },
      });
    });
    this.tracking.queueChanged('KITCHEN');
    return order;
  }
}
