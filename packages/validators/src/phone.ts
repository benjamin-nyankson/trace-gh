/**
 * Ghana (+233) phone number parsing. Pure and browser-safe.
 *
 * Format checks only: a valid format says nothing about whether the number is in
 * service, who holds it, its current carrier or where it is.
 */
import { GHANA_NUMBERING, type PhoneRejectionReason } from '@tracegh/constants';
import type { PhoneNumberType } from '@tracegh/types';
import { parsePhoneNumberFromString } from 'libphonenumber-js/max';
import { z } from 'zod';

/** Digits, spaces, a leading plus, brackets, dots and dashes. No letters or extensions. */
const ALLOWED_INPUT = /^\+?[0-9\s().-]+$/;

const KNOWN_TYPES = new Set<PhoneNumberType>([
  'MOBILE',
  'FIXED_LINE',
  'FIXED_LINE_OR_MOBILE',
  'TOLL_FREE',
  'PREMIUM_RATE',
  'SHARED_COST',
  'VOIP',
  'PERSONAL_NUMBER',
  'PAGER',
  'UAN',
  'VOICEMAIL',
]);

export interface ParsedGhanaNumber {
  /** E.164, e.g. +233241234567. */
  e164: string;
  /** 9-digit national significant number, e.g. 241234567. */
  nationalSignificantNumber: string;
  /** Local presentation, e.g. 024 123 4567. */
  nationalFormat: string;
  possibleFormat: boolean;
  validFormat: boolean;
  numberType: PhoneNumberType;
}

export type GhanaNumberParseResult =
  { ok: true; number: ParsedGhanaNumber } | { ok: false; reason: PhoneRejectionReason };

/**
 * Parses local (024…), national with trunk prefix, +233, 233 and 00233 forms into one
 * E.164 value. Rejects non-Ghana numbers, extensions, letters and any national
 * significant number that is not exactly 9 digits (NCA numbering plan).
 */
export function parseGhanaNumber(input: string): GhanaNumberParseResult {
  const trimmed = input.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > GHANA_NUMBERING.maxInputLength ||
    !ALLOWED_INPUT.test(trimmed)
  ) {
    return { ok: false, reason: 'MALFORMED' };
  }

  const parsed = parsePhoneNumberFromString(trimmed, GHANA_NUMBERING.regionCode);
  if (!parsed || parsed.ext) {
    return { ok: false, reason: 'MALFORMED' };
  }
  if (parsed.countryCallingCode !== GHANA_NUMBERING.countryCallingCode) {
    return { ok: false, reason: 'NOT_GHANA' };
  }

  const nationalSignificantNumber: string = parsed.nationalNumber;
  if (
    !/^[0-9]+$/.test(nationalSignificantNumber) ||
    nationalSignificantNumber.length !== GHANA_NUMBERING.nationalSignificantNumberLength
  ) {
    return { ok: false, reason: 'INVALID_LENGTH' };
  }

  const type = parsed.getType();
  return {
    ok: true,
    number: {
      e164: `+${GHANA_NUMBERING.countryCallingCode}${nationalSignificantNumber}`,
      nationalSignificantNumber,
      nationalFormat: formatGhanaNational(nationalSignificantNumber),
      possibleFormat: parsed.isPossible(),
      validFormat: parsed.isValid(),
      numberType: type !== undefined && KNOWN_TYPES.has(type) ? type : 'UNKNOWN',
    },
  };
}

/** 241234567 -> "024 123 4567". */
function formatGhanaNational(nsn: string): string {
  return `0${nsn.slice(0, 2)} ${nsn.slice(2, 5)} ${nsn.slice(5)}`;
}

/**
 * Masks a Ghana number for storage and display: keeps the 2-digit destination code and
 * the last 2 digits, e.g. +233241234567 -> "+233 24 *** **67".
 */
export function maskGhanaNumber(nationalSignificantNumber: string): string {
  if (
    !/^[0-9]+$/.test(nationalSignificantNumber) ||
    nationalSignificantNumber.length !== GHANA_NUMBERING.nationalSignificantNumberLength
  ) {
    throw new Error('Expected a 9-digit Ghana national significant number');
  }
  return `+${GHANA_NUMBERING.countryCallingCode} ${nationalSignificantNumber.slice(0, 2)} *** **${nationalSignificantNumber.slice(-2)}`;
}

/** Body of `POST /v1/numbers/lookup` (exactly one number per request; no bulk input). */
export const numberLookupSchema = z.object({
  number: z.string().min(1).max(GHANA_NUMBERING.maxInputLength),
  saveToHistory: z.boolean().default(false),
});

export type NumberLookupInput = z.infer<typeof numberLookupSchema>;
