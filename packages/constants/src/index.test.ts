import { describe, expect, it } from 'vitest';
import { API_VERSION_PREFIX, DISPLAY_TIME_ZONE, ERROR_CODES, PAGINATION } from './index.js';

describe('constants', () => {
  it('uses the documented API prefix and display time zone', () => {
    expect(API_VERSION_PREFIX).toBe('v1');
    expect(DISPLAY_TIME_ZONE).toBe('Africa/Accra');
  });

  it('keeps pagination within the API contract (default 20, max 100)', () => {
    expect(PAGINATION.defaultLimit).toBe(20);
    expect(PAGINATION.maxLimit).toBe(100);
  });

  it('maps every error code key to an identical value', () => {
    for (const [key, value] of Object.entries(ERROR_CODES)) {
      expect(value).toBe(key);
    }
  });
});
