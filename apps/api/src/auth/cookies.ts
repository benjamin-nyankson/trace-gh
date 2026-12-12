import type { CookieOptions, Response } from 'express';
import { type AppConfig, cookiesAreSecure } from '../config/env.js';

export interface CookieNames {
  access: string;
  refresh: string;
  csrf: string;
  oauth: string;
}

/**
 * Cookie names. With Secure cookies the `__Host-` prefix pins them to this host, path `/`
 * and HTTPS, preventing subdomain injection. Plain names are used for local http only.
 */
export function cookieNames(config: AppConfig): CookieNames {
  const prefix = cookiesAreSecure(config) ? '__Host-' : '';
  return {
    access: `${prefix}tgh_at`,
    refresh: `${prefix}tgh_rt`,
    csrf: `${prefix}tgh_csrf`,
    oauth: `${prefix}tgh_oauth`,
  };
}

function base(config: AppConfig): CookieOptions {
  return { secure: cookiesAreSecure(config), path: '/' };
}

export function setAuthCookies(
  res: Response,
  config: AppConfig,
  tokens: { accessToken: string; refreshToken: string; refreshExpiresAt: Date },
): void {
  const names = cookieNames(config);
  res.cookie(names.access, tokens.accessToken, {
    ...base(config),
    httpOnly: true,
    sameSite: 'lax',
    maxAge: config.ACCESS_TOKEN_TTL_MINUTES * 60_000,
  });
  res.cookie(names.refresh, tokens.refreshToken, {
    ...base(config),
    httpOnly: true,
    sameSite: 'strict',
    expires: tokens.refreshExpiresAt,
  });
}

export function clearAuthCookies(res: Response, config: AppConfig): void {
  const names = cookieNames(config);
  res.clearCookie(names.access, { ...base(config), httpOnly: true, sameSite: 'lax' });
  res.clearCookie(names.refresh, { ...base(config), httpOnly: true, sameSite: 'strict' });
}

/** CSRF cookie is readable by the web app (double-submit) but strictly same-site. */
export function setCsrfCookie(res: Response, config: AppConfig, token: string): void {
  res.cookie(cookieNames(config).csrf, token, {
    ...base(config),
    httpOnly: false,
    sameSite: 'strict',
  });
}

/** OAuth transaction cookie must survive the top-level redirect back from Google (Lax). */
export function setOAuthCookie(
  res: Response,
  config: AppConfig,
  value: string,
  maxAgeMs: number,
): void {
  res.cookie(cookieNames(config).oauth, value, {
    ...base(config),
    httpOnly: true,
    sameSite: 'lax',
    maxAge: maxAgeMs,
  });
}

export function clearOAuthCookie(res: Response, config: AppConfig): void {
  res.clearCookie(cookieNames(config).oauth, { ...base(config), httpOnly: true, sameSite: 'lax' });
}

export function readCookie(cookies: unknown, name: string): string | undefined {
  if (typeof cookies !== 'object' || cookies === null) {
    return undefined;
  }
  const value = (cookies as Record<string, unknown>)[name];
  return typeof value === 'string' && value.length > 0 && value.length <= 4096 ? value : undefined;
}
