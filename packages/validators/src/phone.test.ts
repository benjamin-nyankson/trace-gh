import { describe, expect, it } from 'vitest';
import { maskGhanaNumber, numberLookupSchema, parseGhanaNumber } from './phone.js';

// Synthetic placeholder digits only; no real personal numbers.
describe('parseGhanaNumber', () => {
  it('treats local, +233, 233, 00233 and formatted input as the same number', () => {
    const inputs = [
      '0240000001',
      '+233240000001',
      '233240000001',
      '00233240000001',
      '024 000 0001',
      '024-000-0001',
      '+233 (0)24 000 0001',
      '  +233 24 000 0001  ',
    ];
    const results = inputs.map((input) => parseGhanaNumber(input));
    for (const result of results) {
      expect(result).toEqual({
        ok: true,
        number: {
          e164: '+233240000001',
          nationalSignificantNumber: '240000001',
          nationalFormat: '024 000 0001',
          possibleFormat: true,
          validFormat: true,
          numberType: 'MOBILE',
        },
      });
    }
  });

  it('rejects numbers from other countries as NOT_GHANA', () => {
    expect(parseGhanaNumber('+447700900001')).toEqual({ ok: false, reason: 'NOT_GHANA' });
    expect(parseGhanaNumber('+12025550101')).toEqual({ ok: false, reason: 'NOT_GHANA' });
    expect(parseGhanaNumber('+2348000000001')).toEqual({ ok: false, reason: 'NOT_GHANA' });
  });

  it('rejects malformed input', () => {
    for (const input of [
      '',
      '   ',
      'abc',
      '024 000 000I',
      '0240000001x12',
      '0240000001;1',
      '++233240000001',
      '#233240000001',
    ]) {
      expect(parseGhanaNumber(input)).toEqual({ ok: false, reason: 'MALFORMED' });
    }
    expect(parseGhanaNumber('0'.repeat(33))).toEqual({ ok: false, reason: 'MALFORMED' });
  });

  it('rejects any national number that is not exactly 9 digits', () => {
    expect(parseGhanaNumber('024000000')).toEqual({ ok: false, reason: 'INVALID_LENGTH' });
    expect(parseGhanaNumber('02400000012')).toEqual({ ok: false, reason: 'INVALID_LENGTH' });
    expect(parseGhanaNumber('+2332400000')).toEqual({ ok: false, reason: 'INVALID_LENGTH' });
  });

  it('distinguishes a possible format from a valid format', () => {
    // NDC 25 is reserved for mobile broadband in the NCA plan; length fits, pattern does not.
    const result = parseGhanaNumber('0250000001');
    expect(result.ok && result.number.possibleFormat).toBe(true);
    expect(result.ok && result.number.validFormat).toBe(false);
    expect(result.ok && result.number.numberType).toBe('UNKNOWN');
  });

  it('classifies fixed-line and toll-free formats without implying service', () => {
    const fixed = parseGhanaNumber('0302000001');
    expect(fixed.ok && fixed.number.numberType).toBe('FIXED_LINE');
    const tollFree = parseGhanaNumber('0800000001');
    expect(tollFree.ok && tollFree.number.numberType).toBe('TOLL_FREE');
  });
});

describe('maskGhanaNumber', () => {
  it('keeps only the destination code and last two digits', () => {
    expect(maskGhanaNumber('240000001')).toBe('+233 24 *** **01');
    expect(maskGhanaNumber('240000001')).not.toContain('0000');
  });

  it('refuses anything but a 9-digit national number', () => {
    expect(() => maskGhanaNumber('24000000')).toThrow();
    expect(() => maskGhanaNumber('+233240000001')).toThrow();
  });
});

describe('numberLookupSchema', () => {
  it('accepts exactly one number and defaults history to off', () => {
    expect(numberLookupSchema.parse({ number: '0240000001' })).toEqual({
      number: '0240000001',
      saveToHistory: false,
    });
  });

  it('rejects lists of numbers and over-long input', () => {
    expect(numberLookupSchema.safeParse({ number: ['0240000001', '0240000002'] }).success).toBe(
      false,
    );
    expect(numberLookupSchema.safeParse({ number: '0'.repeat(33) }).success).toBe(false);
  });
});
