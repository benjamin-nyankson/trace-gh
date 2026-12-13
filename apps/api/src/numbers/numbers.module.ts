import { Module } from '@nestjs/common';
import { AllocationService } from './allocation.service.js';
import {
  CURRENT_CARRIER_PROVIDER,
  DisabledCurrentCarrierProvider,
} from './current-carrier.provider.js';
import { LookupHistoryService } from './lookup-history.service.js';
import { LookupRateLimitGuard } from './lookup-rate-limit.guard.js';
import { LookupsController } from './lookups.controller.js';
import { NumbersController } from './numbers.controller.js';
import { NumbersService } from './numbers.service.js';
import { ReportSignalService } from './report-signal.service.js';

@Module({
  controllers: [NumbersController, LookupsController],
  providers: [
    AllocationService,
    LookupHistoryService,
    LookupRateLimitGuard,
    NumbersService,
    ReportSignalService,
    // Only the disabled implementation is ever bound; there is no switch to enable another.
    { provide: CURRENT_CARRIER_PROVIDER, useClass: DisabledCurrentCarrierProvider },
  ],
  exports: [AllocationService, LookupHistoryService, LookupRateLimitGuard, ReportSignalService],
})
export class NumbersModule {}
