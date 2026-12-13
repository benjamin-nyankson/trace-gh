import { Module } from '@nestjs/common';
import { NumbersModule } from '../numbers/numbers.module.js';
import { SharingModule } from '../sharing/sharing.module.js';
import { AdminAuditController } from './admin-audit.controller.js';
import { AdminOverviewController } from './admin-overview.controller.js';
import { AdminOverviewService } from './admin-overview.service.js';

@Module({
  imports: [NumbersModule, SharingModule],
  controllers: [AdminAuditController, AdminOverviewController],
  providers: [AdminOverviewService],
})
export class AdminModule {}
