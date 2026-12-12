import { describe, expect, it } from 'vitest';
import {
  cursorPaginationSchema,
  isSafeRequestId,
  loginSchema,
  normalizeEmail,
  registerSchema,
} from './index.js';

describe('cursorPaginationSchema', () => {
  it('defaults limit to 20', () => {
    expect(cursorPaginationSchema.parse({})).toEqual({ limit: 20 });
  });

  it('coerces numeric strings from query parameters', () => {
    expect(cursorPaginationSchema.parse({ limit: '50', cursor: 'abc' })).toEqual({
      limit: 50,
      cursor: 'abc',
    });
  });

  it.each([0, 101, -1, 2.5, 'ten'])('rejects invalid limit %s', (limit) => {
    expect(cursorPaginationSchema.safeParse({ limit }).success).toBe(false);
  });
});

describe('isSafeRequestId', () => {
  it('accepts UUIDs and short opaque IDs', () => {
    expect(isSafeRequestId('3f1c2b7a-9a43-4c1e-8a59-1e4c2f0b9d10')).toBe(true);
    expect(isSafeRequestId('req_12345678')).toBe(true);
  });

  it.each(['short', 'has spaces in it', 'line\nbreak-injection', 'x'.repeat(129), 42, undefined])(
    'rejects unsafe value %j',
    (value) => {
      expect(isSafeRequestId(value)).toBe(false);
    },
  );
});

describe('account validators', () => {
  it('normalises emails', () => {
    expect(normalizeEmail('  Ama.Mensah@Example.TEST ')).toBe('ama.mensah@example.test');
  });

  it('accepts a valid registration and normalises fields', () => {
    expect(
      registerSchema.parse({
        email: ' Kofi@Example.test ',
        password: 'correct horse battery',
        displayName: '  Kofi ',
      }),
    ).toEqual({
      email: 'kofi@example.test',
      password: 'correct horse battery',
      displayName: 'Kofi',
    });
  });

  it.each([
    { email: 'not-an-email', password: 'long enough password', displayName: 'A' },
    { email: 'a@example.test', password: 'short', displayName: 'A' },
    { email: 'a@example.test', password: 'x'.repeat(129), displayName: 'A' },
    { email: 'a@example.test', password: 'long enough password', displayName: '   ' },
  ])('rejects invalid registration %#', (input) => {
    expect(registerSchema.safeParse(input).success).toBe(false);
  });

  it('requires a password on login', () => {
    expect(loginSchema.safeParse({ email: 'a@example.test', password: '' }).success).toBe(false);
  });
});
