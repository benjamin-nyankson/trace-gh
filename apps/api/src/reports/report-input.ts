import { HttpStatus } from '@nestjs/common';
import { ERROR_CODES, REPORT_LIMITS } from '@tracegh/constants';
import {
  maskGhanaNumber,
  type ParsedGhanaNumber,
  parseGhanaNumber,
  redactPhoneNumbers,
} from '@tracegh/validators';
import { AppHttpException } from '../common/app-http.exception.js';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Clock skew allowed on incident dates. */
const FUTURE_TOLERANCE_MS = 10 * 60 * 1000;

export function parseNumberOrThrow(input: string): { number: ParsedGhanaNumber; masked: string } {
  const parsed = parseGhanaNumber(input);
  if (!parsed.ok) {
    throw new AppHttpException(
      HttpStatus.BAD_REQUEST,
      ERROR_CODES.INVALID_PHONE_NUMBER,
      'Enter a Ghana phone number in local (024 XXX XXXX) or +233 format',
      { reason: parsed.reason },
    );
  }
  return {
    number: parsed.number,
    masked: maskGhanaNumber(parsed.number.nationalSignificantNumber),
  };
}

/** Removes phone numbers and checks enough detail remains. */
export function cleanText(
  text: string,
  minLength: number,
  field: 'description' | 'statement',
): { text: string; removed: number } {
  const { text: cleaned, removed } = redactPhoneNumbers(text.trim());
  if (cleaned.length < minLength) {
    throw new AppHttpException(
      HttpStatus.BAD_REQUEST,
      ERROR_CODES.VALIDATION_FAILED,
      `Add a little more detail: at least ${String(minLength)} characters`,
      { field },
    );
  }
  return { text: cleaned, removed };
}

export function incidentDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined || value === null) {
    return value;
  }
  const date = new Date(value);
  const now = Date.now();
  if (Number.isNaN(date.getTime()) || date.getTime() > now + FUTURE_TOLERANCE_MS) {
    throw new AppHttpException(
      HttpStatus.BAD_REQUEST,
      ERROR_CODES.VALIDATION_FAILED,
      "The date can't be in the future",
      { field: 'incidentAt' },
    );
  }
  if (date.getTime() < now - REPORT_LIMITS.incidentMaxAgeDays * DAY_MS) {
    throw new AppHttpException(
      HttpStatus.BAD_REQUEST,
      ERROR_CODES.VALIDATION_FAILED,
      'Reports can only cover the last 12 months',
      { field: 'incidentAt' },
    );
  }
  return date;
}

export function requireNumberKey(key: string | null): string {
  if (!key) {
    throw new AppHttpException(
      HttpStatus.SERVICE_UNAVAILABLE,
      ERROR_CODES.NOT_READY,
      'Reporting is not available right now',
    );
  }
  return key;
}
