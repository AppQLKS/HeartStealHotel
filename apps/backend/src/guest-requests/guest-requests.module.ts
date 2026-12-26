import { RequestsModule } from '../requests/requests.module.js';
import {FoodController} from './food.controller.js';
import { Module } from '@nestjs/common';
import { GuestRequestsController } from './guest-requests.controller.js';
import { GuestRequestsService } from './guest-requests.service.js';

@Module({
  imports: [RequestsModule],
  controllers: [GuestRequestsController, FoodController],
  providers: [GuestRequestsService],
})
export class GuestRequestsModule {}
