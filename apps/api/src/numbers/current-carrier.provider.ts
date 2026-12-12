import { Injectable } from '@nestjs/common';

export const CURRENT_CARRIER_PROVIDER = Symbol('CURRENT_CARRIER_PROVIDER');

export interface CurrentCarrierResult {
  status: 'UNAVAILABLE';
  currentProvider: null;
}

/**
 * Seam for a future, lawfully authorized carrier integration (e.g. a number-portability
 * query). No such authorization exists, so the only implementation is disabled and there is
 * no configuration switch to enable one: adding a real provider requires a code change plus
 * separate legal and privacy review (IMPLEMENTATION.md, Boundaries).
 */
export interface CurrentCarrierProvider {
  readonly enabled: boolean;
  lookup(e164: string): Promise<CurrentCarrierResult>;
}

@Injectable()
export class DisabledCurrentCarrierProvider implements CurrentCarrierProvider {
  readonly enabled = false;

  /** Never inspects the number and never calls out: the current carrier is unknown. */
  lookup(): Promise<CurrentCarrierResult> {
    return Promise.resolve({ status: 'UNAVAILABLE', currentProvider: null });
  }
}
