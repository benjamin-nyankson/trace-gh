import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DevicesController } from './devices.controller.js';
import { DevicesService } from './devices.service.js';
import { PointsService } from './points.service.js';
import { SessionsController } from './sessions.controller.js';
import { SessionsService } from './sessions.service.js';
import { SharingCleanupService } from './sharing-cleanup.service.js';
import { SharingEvents } from './sharing-events.js';
import { SharingGateway } from './sharing.gateway.js';
import { SharingLifecycleService } from './sharing-lifecycle.service.js';

@Module({
  imports: [AuthModule],
  controllers: [DevicesController, SessionsController],
  providers: [
    SharingEvents,
    SharingLifecycleService,
    DevicesService,
    SessionsService,
    PointsService,
    SharingGateway,
    SharingCleanupService,
  ],
  exports: [SharingLifecycleService, SharingCleanupService, DevicesService, SharingGateway],
})
export class SharingModule {}
