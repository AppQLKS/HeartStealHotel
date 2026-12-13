import { Module } from '@nestjs/common';
import { GuestRequestsController } from './guest-requests.controller.js';
import { GuestRequestsService } from './guest-requests.service.js';

@Module({
  controllers: [GuestRequestsController],
  providers: [GuestRequestsService],
})
export class GuestRequestsModule {}
