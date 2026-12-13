import { DEVICE_LIMITS } from '@tracegh/constants';
import { isWellFormedEnrollmentCode } from '@tracegh/validators';
import { describe, expect, it } from 'vitest';
import { testConfig } from '../../test/create-test-app.js';
import {
  DeviceSecrets,
  generateEnrollmentCode,
  parseDeviceCredential,
} from './device-credential.js';
import { parseCookieHeader } from './sharing.gateway.js';
import { SharingLifecycleService } from './sharing-lifecycle.service.js';

const DEVICE_ID = '0b5c9b1e-6f53-4a8a-9d0e-4f4b1f1f9a01';
const OTHER_ID = '7d1e2f3a-1111-4c2d-8e9f-0a1b2c3d4e5f';

describe('device credentials', () => {
  it('parses only well-formed `<uuid>.<secret>` values', () => {
    const secret = 'a'.repeat(43);
    expect(parseDeviceCredential(`${DEVICE_ID}.${secret}`)).toEqual({
      deviceId: DEVICE_ID,
      secret,
    });
    for (const bad of [undefined, '', 'nodot', `${DEVICE_ID}.short`, `not-a-uuid.${secret}`]) {
      expect(parseDeviceCredential(bad)).toBeNull();
    }
  });

  it('binds codes to their device and never stores raw values', () => {
    const secrets = new DeviceSecrets(testConfig());
    expect(secrets.hashCode(DEVICE_ID, 'K7Q4M2')).not.toBe(secrets.hashCode(OTHER_ID, 'K7Q4M2'));
    const credential = secrets.newCredential(DEVICE_ID);
    const raw = credential.cookieValue.split('.')[1] ?? '';
    expect(credential.hash).not.toContain(raw);
    expect(secrets.hashCredential(raw)).toBe(credential.hash);
  });

  it('generates codes from the unambiguous alphabet', () => {
    for (let i = 0; i < 200; i += 1) {
      const code = generateEnrollmentCode();
      expect(code).toHaveLength(DEVICE_LIMITS.codeLength);
      expect(isWellFormedEnrollmentCode(code)).toBe(true);
    }
  });
});

describe('parseCookieHeader', () => {
  it('reads name=value pairs and ignores malformed parts', () => {
    expect(parseCookieHeader('tgh_at=abc; tgh_csrf=x%20y; junk; =v')).toEqual({
      tgh_at: 'abc',
      tgh_csrf: 'x y',
    });
    expect(parseCookieHeader(undefined)).toEqual({});
  });
});

describe('SharingLifecycleService.dueReason', () => {
  const lifecycle = new SharingLifecycleService(
    undefined as never,
    undefined as never,
    undefined as never,
    undefined as never,
    testConfig(),
  );
  const now = new Date('2026-12-13T12:00:00.000Z');
  const at = (minutes: number): Date => new Date(now.getTime() + minutes * 60_000);

  it('expires open sessions at their end time and unanswered invitations', () => {
    expect(
      lifecycle.dueReason({ status: 'ACTIVE', expiresAt: at(-1), inviteExpiresAt: at(-50) }, now),
    ).toBe('EXPIRED');
    expect(
      lifecycle.dueReason({ status: 'PENDING', expiresAt: at(30), inviteExpiresAt: at(-1) }, now),
    ).toBe('INVITATION_EXPIRED');
    // An accepted, active session is not ended by the invitation deadline.
    expect(
      lifecycle.dueReason({ status: 'ACTIVE', expiresAt: at(30), inviteExpiresAt: at(-1) }, now),
    ).toBeNull();
    expect(
      lifecycle.dueReason({ status: 'REVOKED', expiresAt: at(-1), inviteExpiresAt: at(-1) }, now),
    ).toBeNull();
  });
});
