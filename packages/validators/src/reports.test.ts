import { REDACTED_NUMBER_MARKER } from '@tracegh/constants';
import { describe, expect, it } from 'vitest';
import { redactPhoneNumbers } from './reports.js';

// Synthetic placeholder digits only.
describe('redactPhoneNumbers', () => {
  it('removes local, international and spaced numbers', () => {
    const { text, removed } = redactPhoneNumbers(
      'Call 024 000 0001 or +233 (0)20-000-0002 now, ref 12345',
    );
    expect(removed).toBe(2);
    expect(text).toBe(`Call ${REDACTED_NUMBER_MARKER} or ${REDACTED_NUMBER_MARKER} now, ref 12345`);
    expect(text).not.toMatch(/0000/);
  });

  it('keeps short numbers such as amounts and times', () => {
    expect(redactPhoneNumbers('They asked for GHS 500 at 14:30 on 12.12.2026')).toEqual({
      text: 'They asked for GHS 500 at 14:30 on 12.12.2026',
      removed: 0,
    });
  });
});
