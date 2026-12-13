import { Module } from '@nestjs/common';
import { SharingModule } from '../sharing/sharing.module.js';
import { LostDevicesController } from './lost-devices.controller.js';
import { LostDevicesService } from './lost-devices.service.js';

@Module({
  imports: [SharingModule],
  controllers: [LostDevicesController],
  providers: [LostDevicesService],
})
export class LostDevicesModule {}
