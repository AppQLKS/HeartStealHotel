import { Module } from '@nestjs/common';
import { DevicesController } from './devices.controller.js';
import { FirebasePush } from './firebase-push.js';
import { TrackingGateway } from './tracking.gateway.js';
import { RequestsController } from './requests.controller.js';
import { RequestsService } from './requests.service.js';

@Module({
  controllers: [RequestsController, DevicesController],
  providers: [RequestsService, TrackingGateway, FirebasePush],
  exports: [RequestsService, TrackingGateway],
})
export class RequestsModule {}
