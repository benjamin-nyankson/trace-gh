import { randomInt } from 'node:crypto';
import { Prisma } from '../generated/prisma/client.js';

/** No 0/O, 1/I/L or U, so references read back reliably over the phone. */
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Short random reference such as RPT-7K2Q-49. Not derived from any identifier. */
export function newReference(prefix: 'RPT' | 'DSP'): string {
  let letters = '';
  for (let i = 0; i < 4; i += 1) {
    letters += ALPHABET.charAt(randomInt(ALPHABET.length));
  }
  return `${prefix}-${letters}-${String(randomInt(100)).padStart(2, '0')}`;
}

export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/** YYYY-MM in Africa/Accra (UTC+0 all year, no daylight saving). */
export function accraMonth(date: Date | null): string | null {
  return date ? date.toISOString().slice(0, 7) : null;
}
