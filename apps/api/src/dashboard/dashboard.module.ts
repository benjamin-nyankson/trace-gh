import { Module } from '@nestjs/common';
import { NumbersModule } from '../numbers/numbers.module.js';
import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from './dashboard.service.js';

@Module({
  imports: [NumbersModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
