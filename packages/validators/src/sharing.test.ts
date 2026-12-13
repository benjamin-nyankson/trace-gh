import { describe, expect, it } from 'vitest';
import {
  assessLocationFix,
  containsPhoneNumber,
  isLocationStale,
  isWellFormedEnrollmentCode,
  locationPointInputSchema,
  maskEmail,
  normalizeEnrollmentCode,
} from './sharing.js';

const NOW = new Date('2026-12-13T12:00:00.000Z');
const ago = (seconds: number): Date => new Date(NOW.getTime() - seconds * 1000);

describe('assessLocationFix', () => {
  it('accepts a recent, precise fix', () => {
    expect(assessLocationFix({ capturedAt: ago(5), accuracyM: 18 }, NOW)).toBeNull();
  });

  it('rejects stale fixes older than the limit', () => {
    expect(assessLocationFix({ capturedAt: ago(121), accuracyM: 18 }, NOW)).toBe('STALE');
    expect(assessLocationFix({ capturedAt: ago(120), accuracyM: 18 }, NOW)).toBeNull();
  });

  it('rejects fixes from the future beyond the allowed clock skew', () => {
    expect(assessLocationFix({ capturedAt: ago(-31), accuracyM: 18 }, NOW)).toBe('FUTURE');
    expect(assessLocationFix({ capturedAt: ago(-20), accuracyM: 18 }, NOW)).toBeNull();
  });

  it('rejects imprecise or invalid accuracy', () => {
    expect(assessLocationFix({ capturedAt: ago(1), accuracyM: 5001 }, NOW)).toBe('INACCURATE');
    expect(assessLocationFix({ capturedAt: ago(1), accuracyM: -1 }, NOW)).toBe('INACCURATE');
    expect(assessLocationFix({ capturedAt: ago(1), accuracyM: Number.NaN }, NOW)).toBe(
      'INACCURATE',
    );
  });
});

describe('isLocationStale', () => {
  it('uses the 2-minute threshold by default', () => {
    expect(isLocationStale(ago(119), NOW)).toBe(false);
    expect(isLocationStale(ago(121), NOW)).toBe(true);
    expect(isLocationStale(ago(30), NOW, 10)).toBe(true);
  });
});

describe('locationPointInputSchema', () => {
  const valid = {
    latitude: 5.6,
    longitude: -0.19,
    accuracyM: 12,
    capturedAt: NOW.toISOString(),
    clientEventId: 'evt-1',
  };

  it('accepts a valid point', () => {
    expect(locationPointInputSchema.safeParse(valid).success).toBe(true);
  });

  it('rejects out-of-range coordinates and unsafe event ids', () => {
    expect(locationPointInputSchema.safeParse({ ...valid, latitude: 91 }).success).toBe(false);
    expect(locationPointInputSchema.safeParse({ ...valid, longitude: -181 }).success).toBe(false);
    expect(locationPointInputSchema.safeParse({ ...valid, clientEventId: 'a b' }).success).toBe(
      false,
    );
  });
});

describe('enrollment codes', () => {
  it('normalises typed input', () => {
    expect(normalizeEnrollmentCode('k7q·4m2')).toBe('K7Q4M2');
    expect(normalizeEnrollmentCode(' k7q-4m2 ')).toBe('K7Q4M2');
  });

  it('accepts only the unambiguous alphabet and exact length', () => {
    expect(isWellFormedEnrollmentCode('K7Q4M2')).toBe(true);
    expect(isWellFormedEnrollmentCode('K7Q4M')).toBe(false);
    expect(isWellFormedEnrollmentCode('K0Q4M2')).toBe(false);
    expect(isWellFormedEnrollmentCode('KIQ4M2')).toBe(false);
  });
});

describe('maskEmail', () => {
  it('keeps two characters and the domain', () => {
    expect(maskEmail('ama.owusu@example.test')).toBe('am•••@example.test');
    expect(maskEmail('a@example.test')).toBe('a•••@example.test');
    expect(maskEmail('not-an-email')).toBe('•••');
  });
});

describe('containsPhoneNumber', () => {
  it('spots numbers in common written forms (synthetic numbers)', () => {
    expect(containsPhoneNumber('Kofi 0241234567')).toBe(true);
    expect(containsPhoneNumber('+233 24 123 4567')).toBe(true);
    expect(containsPhoneNumber('024-123-4567 phone')).toBe(true);
    expect(containsPhoneNumber('(024) 123.4567')).toBe(true);
  });

  it('allows ordinary device names', () => {
    expect(containsPhoneNumber('Galaxy A14')).toBe(false);
    expect(containsPhoneNumber('iPhone 15 Pro')).toBe(false);
    expect(containsPhoneNumber('Work laptop 2026')).toBe(false);
    expect(containsPhoneNumber('Tecno Spark 10 Pro 128GB')).toBe(false);
  });
});
