/**
 * Pure sharing rules shared by the browser (before upload) and the API (at ingestion),
 * so both sides reject the same fixes and agree on when a point is stale.
 */
import {
  DEVICE_LIMITS,
  type LocationRejectionReason,
  PROPOSED_SHARING_DEFAULTS,
} from '@tracegh/constants';
import { z } from 'zod';

export interface LocationFixLimits {
  maxPointAgeSeconds: number;
  maxClockSkewSeconds: number;
  maxAccuracyM: number;
}

export const DEFAULT_LOCATION_FIX_LIMITS: LocationFixLimits = {
  maxPointAgeSeconds: PROPOSED_SHARING_DEFAULTS.maxPointAgeSeconds,
  maxClockSkewSeconds: PROPOSED_SHARING_DEFAULTS.maxClockSkewSeconds,
  maxAccuracyM: PROPOSED_SHARING_DEFAULTS.maxAccuracyM,
};

/**
 * Returns why a fix must not be uploaded or accepted, or null when it is usable.
 * Coordinates are range-checked separately (schema/DTO); this checks time and accuracy.
 */
export function assessLocationFix(
  fix: { capturedAt: Date; accuracyM: number },
  now: Date,
  limits: LocationFixLimits = DEFAULT_LOCATION_FIX_LIMITS,
): LocationRejectionReason | null {
  const ageMs = now.getTime() - fix.capturedAt.getTime();
  if (ageMs < -limits.maxClockSkewSeconds * 1000) {
    return 'FUTURE';
  }
  if (ageMs > limits.maxPointAgeSeconds * 1000) {
    return 'STALE';
  }
  if (!Number.isFinite(fix.accuracyM) || fix.accuracyM < 0 || fix.accuracyM > limits.maxAccuracyM) {
    return 'INACCURATE';
  }
  return null;
}

/** A point older than the threshold is never presented as live. */
export function isLocationStale(
  capturedAt: Date,
  now: Date,
  staleAfterSeconds: number = PROPOSED_SHARING_DEFAULTS.staleAfterSeconds,
): boolean {
  return now.getTime() - capturedAt.getTime() > staleAfterSeconds * 1000;
}

/** Point payload for `POST /v1/sessions/:id/points` (browser-side check before upload). */
export const locationPointInputSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracyM: z.number().min(0).max(PROPOSED_SHARING_DEFAULTS.maxAccuracyM),
  capturedAt: z.iso.datetime({ offset: true }),
  clientEventId: z
    .string()
    .min(1)
    .max(128)
    .regex(/^[A-Za-z0-9._:-]+$/),
});
export type LocationPointInput = z.infer<typeof locationPointInputSchema>;

/** Enrollment codes are typed by people: accept lower case, spaces and dashes. */
export function normalizeEnrollmentCode(input: string): string {
  return input.toUpperCase().replace(/[\s·.-]/g, '');
}

const ENROLLMENT_CODE_PATTERN = new RegExp(
  `^[${DEVICE_LIMITS.codeAlphabet}]{${String(DEVICE_LIMITS.codeLength)}}$`,
);

export function isWellFormedEnrollmentCode(code: string): boolean {
  return ENROLLMENT_CODE_PATTERN.test(code);
}

/**
 * True when text contains something that looks like a phone number: 9 or more digits in a
 * run, allowing spaces, dots, dashes, brackets and a leading +. Device names are shown to
 * the people you share with, so they must not carry a number.
 */
export function containsPhoneNumber(text: string): boolean {
  const runs = text.match(/\+?\d[\d\s().-]*\d/g) ?? [];
  return runs.some((run) => run.replace(/\D/g, '').length >= 9);
}

/** am•••@example.com: enough to recognise an address you know, not to harvest it. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at <= 0) {
    return '•••';
  }
  const local = email.slice(0, at);
  return `${local.slice(0, Math.min(2, local.length))}•••${email.slice(at)}`;
}
