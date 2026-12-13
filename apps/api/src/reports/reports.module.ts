import { Module } from '@nestjs/common';
import { NumbersModule } from '../numbers/numbers.module.js';
import { DisputesController } from './disputes.controller.js';
import { DisputesService } from './disputes.service.js';
import { ModerationController } from './moderation.controller.js';
import { ModerationService } from './moderation.service.js';
import { ReportsCleanupService } from './reports-cleanup.service.js';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';

@Module({
  imports: [NumbersModule],
  controllers: [ReportsController, DisputesController, ModerationController],
  providers: [ReportsService, DisputesService, ModerationService, ReportsCleanupService],
  exports: [ReportsCleanupService],
})
export class ReportsModule {}
