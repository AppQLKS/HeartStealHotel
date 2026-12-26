import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module.js';
import { ChatController } from './chat/chat.controller.js';
import { ChatService } from './chat/chat.service.js';
import { validateEnvironment } from './environment.js';
import { GuestRequestsModule } from './guest-requests/guest-requests.module.js';
import { HealthController } from './health/health.controller.js';
import { KnowledgeService } from './knowledge/knowledge.service.js';
import { KnowledgeController } from './knowledge.controller.js';
import { MenuModule } from './menu/menu.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ReportsController } from './reports.controller.js';
import { RequestsModule } from './requests/requests.module.js';
import { RoomsModule } from './rooms/rooms.module.js';
import { StaffModule } from './staff/staff.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnvironment,
      ignoreEnvFile: process.env.NODE_ENV === 'production',
    }),
    PrismaModule,
    AuthModule,
    StaffModule,
    RoomsModule,
    GuestRequestsModule,
    MenuModule,
    RequestsModule,
  ],
  providers: [KnowledgeService, ChatService],
  controllers: [
    HealthController,
    ChatController,
    ReportsController,
    KnowledgeController,
  ],
})
export class AppModule {}