import { CSRF_HEADER, type ErrorCode } from '@tracegh/constants';
import type { ApiError } from '@tracegh/types';

/** Same-origin proxy to the API (next.config.ts rewrites /api/v1 to API_ORIGIN/v1). */
export const API_BASE = '/api/v1';

/** A failed API call, carrying the API's error code and request ID for support. */
export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: ErrorCode | 'NETWORK_ERROR' | 'UNKNOWN';
  readonly requestId: string | null;
  readonly details: Record<string, unknown> | undefined;
  /** Seconds to wait before retrying, from the Retry-After header of a 429. */
  retryAfter: number | null = null;

  constructor(
    status: number,
    code: ApiRequestError['code'],
    message: string,
    requestId: string | null,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.details = details;
  }

  /** The browser could not reach the server (offline, DNS, server down). */
  get isNetwork(): boolean {
    return this.code === 'NETWORK_ERROR';
  }
}

export interface ApiResult<T, M = undefined> {
  data: T;
  meta: M | undefined;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | null | undefined>;
  signal?: AbortSignal;
  /** Skip the one automatic refresh-and-retry on 401 (used by the auth calls themselves). */
  noRefresh?: boolean;
}

type SessionListener = () => void;
const sessionExpiredListeners = new Set<SessionListener>();

/** Called when a refresh fails: the sign-in has ended and private data must be cleared. */
export function onSessionExpired(listener: SessionListener): () => void {
  sessionExpiredListeners.add(listener);
  return () => sessionExpiredListeners.delete(listener);
}

function readCsrfCookie(): string | null {
  if (typeof document === 'undefined') return null;
  for (const part of document.cookie.split(';')) {
    const [rawName, ...rest] = part.trim().split('=');
    if (rawName === 'tgh_csrf' || rawName === '__Host-tgh_csrf') {
      return decodeURIComponent(rest.join('='));
    }
  }
  return null;
}

let csrfPromise: Promise<string> | null = null;

/** The double-submit CSRF token: from the readable cookie, or fetched once if missing. */
export async function csrfToken(force = false): Promise<string> {
  const existing = force ? null : readCsrfCookie();
  if (existing) return existing;
  csrfPromise ??= fetch(`${API_BASE}/auth/csrf`, { credentials: 'same-origin', cache: 'no-store' })
    .then(async (res) => {
      const body = (await res.json()) as { data: { csrfToken: string } };
      return body.data.csrfToken;
    })
    .finally(() => {
      csrfPromise = null;
    });
  return csrfPromise;
}

/** Synchronous read for code that needs the token without awaiting (the point uploader). */
export function currentCsrfToken(): string {
  return readCsrfCookie() ?? '';
}

let refreshPromise: Promise<boolean> | null = null;

/** One refresh at a time; concurrent 401s wait for the same attempt. */
export function refreshSession(): Promise<boolean> {
  refreshPromise ??= (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { [CSRF_HEADER]: await csrfToken() },
      });
      return res.ok;
    } catch {
      return false;
    }
  })().finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

function buildUrl(path: string, query: RequestOptions['query']): string {
  const url = `${API_BASE}${path}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

async function toError(res: Response): Promise<ApiRequestError> {
  let body: Partial<ApiError> | null = null;
  try {
    body = (await res.json()) as Partial<ApiError>;
  } catch {
    body = null;
  }
  const message =
    typeof body?.message === 'string' && body.message
      ? body.message
      : `Request failed (${String(res.status)})`;
  const error = new ApiRequestError(
    res.status,
    body?.code ?? 'UNKNOWN',
    message,
    body?.requestId ?? res.headers.get('x-request-id'),
    body?.details,
  );
  const retryAfter = Number(res.headers.get('retry-after'));
  error.retryAfter = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.ceil(retryAfter) : null;
  return error;
}

/**
 * Calls the API through the same-origin proxy with the HttpOnly sign-in cookies. Mutations
 * carry the CSRF header. A 401 triggers one refresh and retry; if that fails, listeners are
 * told the session expired. Responses are never cached by the browser.
 */
export async function api<T, M = undefined>(
  path: string,
  options: RequestOptions = {},
): Promise<ApiResult<T, M>> {
  const method = options.method ?? 'GET';
  const send = async (freshCsrf = false): Promise<Response> => {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (method !== 'GET') headers[CSRF_HEADER] = await csrfToken(freshCsrf);
    return fetch(buildUrl(path, options.query), {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers,
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      ...(options.signal ? { signal: options.signal } : {}),
    });
  };

  let res: Response;
  try {
    res = await send();
    if (res.status === 401 && !options.noRefresh) {
      if (await refreshSession()) {
        res = await send();
      }
      if (res.status === 401) {
        for (const listener of sessionExpiredListeners) listener();
      }
    } else if (res.status === 403) {
      // An expired CSRF cookie: fetch a fresh token once and retry the mutation.
      const err = await toError(res.clone());
      if (err.code === 'CSRF_INVALID' && method !== 'GET') {
        res = await send(true); // GET /auth/csrf issues a new cookie and token
      }
    }
  } catch (error: unknown) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiRequestError(0, 'NETWORK_ERROR', "Couldn't reach TraceGH", null);
  }

  if (!res.ok) throw await toError(res);
  if (res.status === 204) return { data: undefined as T, meta: undefined };
  const body = (await res.json()) as { data: T; meta?: M };
  return { data: body.data, meta: body.meta };
}

/** Shorthand returning only `data`. */
export async function apiData<T>(path: string, options?: RequestOptions): Promise<T> {
  return (await api<T>(path, options)).data;
}
