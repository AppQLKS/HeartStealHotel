import { KnowledgeController } from './knowledge.controller.js';
import { ReportsController } from './reports.controller.js';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module.js';
import { GuestRequestsModule } from './guest-requests/guest-requests.module.js';
import { HealthController } from './health/health.controller.js';
import { MenuModule } from './menu/menu.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { RequestsModule } from './requests/requests.module.js';
import { RoomsModule } from './rooms/rooms.module.js';
import { StaffModule } from './staff/staff.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true }),
    PrismaModule,
    AuthModule,
    StaffModule,
    RoomsModule,
    GuestRequestsModule,
    MenuModule,
    RequestsModule,
  ],
  controllers: [HealthController, ReportsController, KnowledgeController],
})
export class AppModule {}
