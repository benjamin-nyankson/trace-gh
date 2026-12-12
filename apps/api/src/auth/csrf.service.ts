import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { deriveKey, hmacSha256, randomToken, safeEqual } from '../common/crypto.js';

/**
 * Signed double-submit CSRF tokens: `<random>.<hmac(random)>`. The token is set as a
 * strict same-site cookie and must be echoed in the `x-csrf-token` header.
 */
@Injectable()
export class CsrfService {
  private readonly key: Buffer;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.key = deriveKey(config.JWT_SECRET, 'csrf');
  }

  issue(): string {
    const nonce = randomToken(24);
    return `${nonce}.${hmacSha256(this.key, nonce)}`;
  }

  isValid(cookieToken: string | undefined, headerToken: string | undefined): boolean {
    if (!cookieToken || !headerToken || !safeEqual(cookieToken, headerToken)) {
      return false;
    }
    const [nonce, signature, extra] = cookieToken.split('.');
    if (!nonce || !signature || extra !== undefined) {
      return false;
    }
    return safeEqual(signature, hmacSha256(this.key, nonce));
  }
}
