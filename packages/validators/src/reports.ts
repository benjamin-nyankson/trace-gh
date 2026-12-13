import { REDACTED_NUMBER_MARKER } from '@tracegh/constants';

const NUMBER_RUN = /\+?\d[\d\s().-]*\d/g;

/**
 * Replaces phone-number-like runs (9 or more digits, allowing spaces, dots, dashes,
 * brackets and a leading +) with a fixed marker, so report text never carries another
 * number to moderators. Returns the cleaned text and how many runs were removed.
 */
export function redactPhoneNumbers(text: string): { text: string; removed: number } {
  let removed = 0;
  const cleaned = text.replace(NUMBER_RUN, (run) => {
    if (run.replace(/\D/g, '').length >= 9) {
      removed += 1;
      return REDACTED_NUMBER_MARKER;
    }
    return run;
  });
  return { text: cleaned, removed };
}
