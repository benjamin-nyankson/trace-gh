import { SetMetadata } from '@nestjs/common';

export const AUTH_RATE_LIMITED_KEY = 'tracegh:authRateLimited';

/** Applies the stricter `auth` throttler (AUTH_RATE_LIMIT_PER_MINUTE per IP). */
export const AuthRateLimited = (): MethodDecorator => SetMetadata(AUTH_RATE_LIMITED_KEY, true);
