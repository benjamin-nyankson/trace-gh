import { Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';

/** OWASP-recommended Argon2id parameters (19 MiB, t=2, p=1). Argon2id is the library default. */
const ARGON2_OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

@Injectable()
export class PasswordService {
  private dummyHash: Promise<string> | undefined;

  hash(password: string): Promise<string> {
    return hash(password, ARGON2_OPTIONS);
  }

  async verify(passwordHash: string, password: string): Promise<boolean> {
    try {
      return await verify(passwordHash, password);
    } catch {
      return false;
    }
  }

  /**
   * Runs a verification against a fixed dummy hash so that unknown accounts and
   * OAuth-only accounts take as long to reject as wrong passwords (enumeration resistance).
   */
  async verifyDummy(password: string): Promise<false> {
    this.dummyHash ??= this.hash('tracegh-dummy-password-for-timing');
    await this.verify(await this.dummyHash, password);
    return false;
  }
}
