import { Body, Controller, Delete, HttpCode, Post, Req, UnauthorizedException } from '@nestjs/common';
import { ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';
import type { AuthedRequest, GuestStay } from '../auth/auth.types.js';
import { CurrentStay, GuestAuth } from '../auth/decorators.js';
import { PrismaService } from '../prisma/prisma.service.js';

class DeviceDto {
  @ApiProperty()
  @IsString()
  @Matches(/^[A-Za-z0-9_:-]{32,4096}$/)
  token: string;
}

@ApiTags('guest')
@Controller('me/devices')
@GuestAuth()
export class DevicesController {
  constructor(private readonly db: PrismaService) {}

  @Post()
  @HttpCode(204)
  async register(@CurrentStay() stay: GuestStay, @Req() req: AuthedRequest, @Body() { token }: DeviceDto) {
    const { jti, exp } = req.auth!;
    await this.db.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM stays WHERE id = ${stay.id} FOR UPDATE`;
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${jti}))::text`;
      const current = await tx.stay.findUnique({ where: { id: stay.id } });
      if (!current?.active || current.codeVersion !== stay.codeVersion ||
          await tx.revokedToken.findUnique({ where: { jti } })) throw new UnauthorizedException();
      const data = { stayId: stay.id, jti, expiresAt: new Date(exp * 1000) };
      await tx.pushDevice.deleteMany({ where: { OR: [{ jti }, { expiresAt: { lte: new Date() } }] } });
      await tx.pushDevice.upsert({ where: { token }, create: { token, ...data }, update: data });
    });
  }

  @Delete()
  @HttpCode(204)
  async remove(@Req() req: AuthedRequest) {
    await this.db.pushDevice.deleteMany({ where: { jti: req.auth!.jti } });
  }
}
