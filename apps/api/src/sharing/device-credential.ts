import { randomInt } from 'node:crypto';
import type { CookieOptions, Response } from 'express';
import { DEVICE_LIMITS } from '@tracegh/constants';
import { type AppConfig, cookiesAreSecure } from '../config/env.js';
import { deriveKey, hmacSha256, randomToken } from '../common/crypto.js';

const CREDENTIAL_MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The device credential lives in an HttpOnly cookie so page scripts can never read it. */
export function deviceCookieName(config: AppConfig): string {
  return `${cookiesAreSecure(config) ? '__Host-' : ''}tgh_dev`;
}

function cookieOptions(config: AppConfig): CookieOptions {
  return { secure: cookiesAreSecure(config), path: '/', httpOnly: true, sameSite: 'strict' };
}

export function setDeviceCookie(res: Response, config: AppConfig, value: string): void {
  res.cookie(deviceCookieName(config), value, {
    ...cookieOptions(config),
    maxAge: CREDENTIAL_MAX_AGE_MS,
  });
}

export function clearDeviceCookie(res: Response, config: AppConfig): void {
  res.clearCookie(deviceCookieName(config), cookieOptions(config));
}

export interface ParsedDeviceCredential {
  deviceId: string;
  secret: string;
}

/** Cookie value format: `<deviceId>.<secret>`. */
export function parseDeviceCredential(value: string | undefined): ParsedDeviceCredential | null {
  if (!value) {
    return null;
  }
  const dot = value.indexOf('.');
  const deviceId = value.slice(0, dot);
  const secret = value.slice(dot + 1);
  if (dot <= 0 || !UUID.test(deviceId) || secret.length < 32 || secret.length > 128) {
    return null;
  }
  return { deviceId, secret };
}

/** Keyed hashes for device secrets and enrollment codes; raw values are never stored. */
export class DeviceSecrets {
  private readonly credentialKey: Buffer;
  private readonly codeKey: Buffer;

  constructor(config: AppConfig) {
    this.credentialKey = deriveKey(config.JWT_SECRET, 'device-credential');
    this.codeKey = deriveKey(config.JWT_SECRET, 'device-enrollment-code');
  }

  newCredential(deviceId: string): { cookieValue: string; hash: string } {
    const secret = randomToken(32);
    return { cookieValue: `${deviceId}.${secret}`, hash: this.hashCredential(secret) };
  }

  hashCredential(secret: string): string {
    return hmacSha256(this.credentialKey, secret);
  }

  /** Codes are bound to their device, so a code for one device can't enroll another. */
  hashCode(deviceId: string, code: string): string {
    return hmacSha256(this.codeKey, `${deviceId}:${code}`);
  }
}

export function generateEnrollmentCode(): string {
  const alphabet = DEVICE_LIMITS.codeAlphabet;
  let code = '';
  for (let i = 0; i < DEVICE_LIMITS.codeLength; i += 1) {
    code += alphabet.charAt(randomInt(alphabet.length));
  }
  return code;
}
