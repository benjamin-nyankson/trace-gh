import { CSRF_HEADER } from '@tracegh/constants';
import type { LocationPointInput } from '@tracegh/validators';
import type { UploadOutcome } from './position-sharer';

export interface PointUploaderOptions {
  sessionId: string;
  /** Reads the current CSRF token (double-submit cookie). */
  csrfToken: () => string;
  fetch?: typeof fetch;
  /** Same-origin API proxy prefix. */
  apiBase?: string;
}

/**
 * Sends one fix to `POST /v1/sessions/:id/points` through the same-origin proxy. The device
 * credential and sign-in travel as HttpOnly cookies; coordinates are never logged here.
 */
export function createPointUploader(
  options: PointUploaderOptions,
): (point: LocationPointInput) => Promise<UploadOutcome> {
  const doFetch = options.fetch ?? fetch;
  const url = `${options.apiBase ?? '/api/v1'}/sessions/${encodeURIComponent(options.sessionId)}/points`;
  return async (point) => {
    let response: Response;
    try {
      response = await doFetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', [CSRF_HEADER]: options.csrfToken() },
        body: JSON.stringify(point),
      });
    } catch {
      return 'retry';
    }
    if (response.ok) {
      return 'ok';
    }
    switch (response.status) {
      // Not active any more, wrong or revoked device, or no such session: stop sharing.
      case 403:
      case 404:
      case 409:
        return 'ended';
      // A single rejected fix (stale, imprecise) is skipped; sharing continues.
      case 400:
      case 422:
        return 'ok';
      default:
        return 'retry'; // 401 (token refresh pending), 429, 5xx
    }
  };
}
