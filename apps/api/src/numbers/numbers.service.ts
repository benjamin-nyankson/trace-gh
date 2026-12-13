import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ERROR_CODES, LOOKUP_DISCLAIMERS } from '@tracegh/constants';
import type { NumberLookupResultDto } from '@tracegh/types';
import { maskGhanaNumber, parseGhanaNumber } from '@tracegh/validators';
import { AppHttpException } from '../common/app-http.exception.js';
import { AllocationService } from './allocation.service.js';
import {
  CURRENT_CARRIER_PROVIDER,
  type CurrentCarrierProvider,
} from './current-carrier.provider.js';
import { LookupHistoryService } from './lookup-history.service.js';
import { ReportSignalService } from './report-signal.service.js';

/**
 * Exact single-number lookup. Returns format facts, the original range allocation from a
 * cited NCA dataset, and the moderated community signal. Never returns or infers the current
 * carrier, subscriber identity, activity or location.
 */
@Injectable()
export class NumbersService {
  constructor(
    private readonly allocations: AllocationService,
    private readonly reportSignals: ReportSignalService,
    private readonly history: LookupHistoryService,
    @Inject(CURRENT_CARRIER_PROVIDER) private readonly carrier: CurrentCarrierProvider,
  ) {}

  async lookup(
    userId: string,
    input: string,
    saveToHistory: boolean,
  ): Promise<NumberLookupResultDto> {
    const parsed = parseGhanaNumber(input);
    if (!parsed.ok) {
      throw new AppHttpException(
        HttpStatus.BAD_REQUEST,
        ERROR_CODES.INVALID_PHONE_NUMBER,
        'Enter a Ghana phone number in local (024 XXX XXXX) or +233 format',
        { reason: parsed.reason },
      );
    }
    const { number } = parsed;
    const maskedNumber = maskGhanaNumber(number.nationalSignificantNumber);

    const [allocation, datasetVersion, reportSummary, carrier] = await Promise.all([
      this.allocations.findOriginalAllocation(number.nationalSignificantNumber),
      this.allocations.currentDatasetVersion(),
      this.reportSignals.summarize(number.e164),
      this.carrier.lookup(number.e164),
    ]);

    await this.history.countUsage(userId, 'LOOKUP');
    if (saveToHistory) {
      await this.history.record(userId, {
        kind: 'LOOKUP',
        maskedNumber,
        originalProvider: allocation?.providerName ?? null,
        reportLabel: reportSummary.label,
      });
    }

    return {
      normalized: number.e164,
      nationalFormat: number.nationalFormat,
      maskedNumber,
      possibleFormat: number.possibleFormat,
      validFormat: number.validFormat,
      numberType: number.numberType,
      allocationStatus: allocation ? 'FOUND' : 'UNKNOWN',
      originalProvider: allocation,
      currentProvider: carrier.currentProvider,
      currentProviderStatus: carrier.status,
      reportSummary,
      datasetVersion: allocation?.datasetVersion ?? datasetVersion,
      savedToHistory: saveToHistory,
      disclaimers: [...LOOKUP_DISCLAIMERS],
    };
  }
}
