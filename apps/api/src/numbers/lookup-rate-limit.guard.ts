import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { getStorageToken, ThrottlerException, type ThrottlerStorage } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { APP_CONFIG, type AppConfig } from '../config/env.js';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/**
 * Per-user limits on exact number lookups (per minute and per day), on top of the global
 * per-IP limit. Runs after authentication, so it keys on the account rather than the IP and
 * shared networks are not penalised. It runs before validation, so malformed attempts count
 * too, which bounds enumeration. In-memory storage suits the single-instance POC.
 */
@Injectable()
export class LookupRateLimitGuard implements CanActivate {
  constructor(
    @Inject(getStorageToken()) private readonly storage: ThrottlerStorage,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const userId = request.auth?.userId;
    if (!userId) {
      // AuthGuard runs first; reaching here without auth would be a wiring error.
      throw new ThrottlerException();
    }

    const windows = [
      { name: 'lookup-minute', ttl: MINUTE_MS, limit: this.config.LOOKUP_RATE_LIMIT_PER_MINUTE },
      { name: 'lookup-day', ttl: DAY_MS, limit: this.config.LOOKUP_RATE_LIMIT_PER_DAY },
    ];
    for (const window of windows) {
      const record = await this.storage.increment(
        `${window.name}:${userId}`,
        window.ttl,
        window.limit,
        window.ttl,
        window.name,
      );
      if (record.isBlocked) {
        http
          .getResponse<Response>()
          .setHeader('Retry-After', String(Math.max(1, Math.ceil(record.timeToBlockExpire))));
        throw new ThrottlerException();
      }
    }
    return true;
  }
}
