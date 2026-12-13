import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ERROR_CODES, PROPOSED_SHARING_DEFAULTS } from '@tracegh/constants';
import type { DeviceDto, DeviceEnrollmentChallengeDto } from '@tracegh/types';
import { isWellFormedEnrollmentCode, normalizeEnrollmentCode } from '@tracegh/validators';
import type { RequestMeta } from '../auth/auth-context.js';
import { AuditService } from '../audit/audit.service.js';
import { AppHttpException } from '../common/app-http.exception.js';
import { safeEqual } from '../common/crypto.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import type { RegisteredDevice } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  DeviceSecrets,
  generateEnrollmentCode,
  type ParsedDeviceCredential,
  parseDeviceCredential,
} from './device-credential.js';
import { SharingLifecycleService } from './sharing-lifecycle.service.js';

const MINUTE_MS = 60_000;

/** A verified device credential presented by this browser. */
export interface VerifiedDevice {
  deviceId: string;
  ownerId: string;
}

function invalidCode(): AppHttpException {
  // One message for wrong, expired, used and exhausted codes: nothing to probe.
  return new AppHttpException(
    HttpStatus.BAD_REQUEST,
    ERROR_CODES.ENROLLMENT_CODE_INVALID,
    'That code is not valid. Codes work once and expire after 10 minutes.',
  );
}

/**
 * Device enrollment: the signed-in owner names a device and receives a short-lived,
 * single-use code; redeeming it on a browser signed in to the same account binds an
 * HttpOnly device credential. No phone number, IMEI or hardware fingerprint is stored.
 */
@Injectable()
export class DevicesService {
  private readonly secrets: DeviceSecrets;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly lifecycle: SharingLifecycleService,
    @Inject(APP_CONFIG) config: AppConfig,
  ) {
    this.secrets = new DeviceSecrets(config);
  }

  toDto(device: RegisteredDevice, credential: ParsedDeviceCredential | null): DeviceDto {
    const status = device.revokedAt
      ? 'REVOKED'
      : device.enrollmentCredentialHash
        ? 'ENROLLED'
        : 'PENDING';
    return {
      id: device.id,
      label: device.label,
      status,
      isThisDevice: status === 'ENROLLED' && credential?.deviceId === device.id,
      enrolledAt: device.enrolledAt?.toISOString() ?? null,
      lastSeenAt: device.lastSeenAt?.toISOString() ?? null,
      revokedAt: device.revokedAt?.toISOString() ?? null,
      createdAt: device.createdAt.toISOString(),
    };
  }

  /** Never-enrolled devices whose code has expired are removed rather than listed forever. */
  async purgeAbandoned(now = new Date(), ownerId?: string): Promise<number> {
    const result = await this.prisma.registeredDevice.deleteMany({
      where: {
        ...(ownerId ? { ownerId } : {}),
        enrollmentCredentialHash: null,
        revokedAt: null,
        enrolledAt: null,
        OR: [{ enrollmentCodeExpiresAt: null }, { enrollmentCodeExpiresAt: { lte: now } }],
      },
    });
    return result.count;
  }

  async start(
    ownerId: string,
    label: string,
    cookie: string | undefined,
    meta: RequestMeta,
  ): Promise<DeviceEnrollmentChallengeDto> {
    await this.purgeAbandoned(new Date(), ownerId);
    const active = await this.prisma.registeredDevice.count({
      where: { ownerId, revokedAt: null },
    });
    if (active >= PROPOSED_SHARING_DEFAULTS.maxActiveDevices) {
      throw new AppHttpException(
        HttpStatus.CONFLICT,
        ERROR_CODES.CONFLICT,
        `You can have up to ${String(PROPOSED_SHARING_DEFAULTS.maxActiveDevices)} devices. Revoke one first.`,
      );
    }
    const code = generateEnrollmentCode();
    const expiresAt = new Date(
      Date.now() + PROPOSED_SHARING_DEFAULTS.enrollmentCodeMinutes * MINUTE_MS,
    );
    const device = await this.prisma.$transaction(async (tx) => {
      const created = await tx.registeredDevice.create({
        data: { ownerId, label: label.trim(), enrollmentCodeExpiresAt: expiresAt },
      });
      return tx.registeredDevice.update({
        where: { id: created.id },
        data: { enrollmentCodeHash: this.secrets.hashCode(created.id, code) },
      });
    });
    await this.audit.record({
      action: 'DEVICE_ENROLLMENT_STARTED',
      resourceType: 'RegisteredDevice',
      resourceId: device.id,
      actorId: ownerId,
      outcome: 'SUCCESS',
      requestId: meta.requestId,
    });
    return {
      device: this.toDto(device, parseDeviceCredential(cookie)),
      code,
      codeExpiresAt: expiresAt.toISOString(),
    };
  }

  /**
   * Redeems a code for one of the caller's own pending devices (a specific one, or any of
   * them when the code is typed on the new device). Returns the new credential cookie value.
   */
  async enroll(
    ownerId: string,
    deviceId: string | null,
    rawCode: string,
    label: string | undefined,
    meta: RequestMeta,
  ): Promise<{ device: DeviceDto; cookieValue: string }> {
    const now = new Date();
    const code = normalizeEnrollmentCode(rawCode);
    const pending = await this.prisma.registeredDevice.findMany({
      where: {
        ownerId,
        ...(deviceId ? { id: deviceId } : {}),
        revokedAt: null,
        enrollmentCredentialHash: null,
        enrollmentCodeHash: { not: null },
      },
    });
    if (deviceId && pending.length === 0) {
      const exists = await this.prisma.registeredDevice.count({ where: { id: deviceId, ownerId } });
      if (exists === 0) {
        throw new AppHttpException(HttpStatus.NOT_FOUND, ERROR_CODES.NOT_FOUND, 'Device not found');
      }
    }

    const usable = pending.filter(
      (d) => d.enrollmentCodeExpiresAt !== null && d.enrollmentCodeExpiresAt > now,
    );
    const match = isWellFormedEnrollmentCode(code)
      ? usable.find((d) => safeEqual(d.enrollmentCodeHash ?? '', this.secrets.hashCode(d.id, code)))
      : undefined;

    if (!match) {
      await this.recordFailedAttempt(usable.map((d) => d.id));
      await this.audit.record({
        action: 'DEVICE_ENROLLMENT_FAILED',
        resourceType: 'RegisteredDevice',
        resourceId: deviceId,
        actorId: ownerId,
        outcome: 'FAILURE',
        requestId: meta.requestId,
      });
      throw invalidCode();
    }

    const credential = this.secrets.newCredential(match.id);
    // Single use: the update only succeeds while this exact code hash is still pending.
    const claimed = await this.prisma.registeredDevice.updateMany({
      where: {
        id: match.id,
        ownerId,
        revokedAt: null,
        enrollmentCredentialHash: null,
        enrollmentCodeHash: match.enrollmentCodeHash,
      },
      data: {
        enrollmentCredentialHash: credential.hash,
        enrollmentCodeHash: null,
        enrollmentCodeExpiresAt: null,
        enrollmentAttempts: 0,
        enrolledAt: now,
        lastSeenAt: now,
        ...(label?.trim() ? { label: label.trim() } : {}),
      },
    });
    if (claimed.count !== 1) {
      throw invalidCode();
    }
    await this.audit.record({
      action: 'DEVICE_ENROLLED',
      resourceType: 'RegisteredDevice',
      resourceId: match.id,
      actorId: ownerId,
      outcome: 'SUCCESS',
      requestId: meta.requestId,
    });
    const device = await this.prisma.registeredDevice.findUniqueOrThrow({
      where: { id: match.id },
    });
    return {
      device: this.toDto(device, { deviceId: device.id, secret: '' }),
      cookieValue: credential.cookieValue,
    };
  }

  /** Each wrong guess counts against every live code; a code dies after the maximum. */
  private async recordFailedAttempt(deviceIds: string[]): Promise<void> {
    if (deviceIds.length === 0) {
      return;
    }
    await this.prisma.registeredDevice.updateMany({
      where: { id: { in: deviceIds } },
      data: { enrollmentAttempts: { increment: 1 } },
    });
    await this.prisma.registeredDevice.updateMany({
      where: {
        id: { in: deviceIds },
        enrollmentAttempts: { gte: PROPOSED_SHARING_DEFAULTS.enrollmentCodeMaxAttempts },
      },
      data: { enrollmentCodeHash: null, enrollmentCodeExpiresAt: null },
    });
  }

  async list(ownerId: string, cookie: string | undefined): Promise<DeviceDto[]> {
    await this.purgeAbandoned(new Date(), ownerId);
    const credential = parseDeviceCredential(cookie);
    const devices = await this.prisma.registeredDevice.findMany({
      where: { ownerId },
      orderBy: [{ revokedAt: { sort: 'desc', nulls: 'first' } }, { createdAt: 'desc' }],
    });
    return devices.map((d) => this.toDto(d, credential));
  }

  /** Revokes enrollment: the credential stops working and every open session ends now. */
  async revoke(
    ownerId: string,
    deviceId: string,
    meta: RequestMeta,
  ): Promise<{ wasThisDevice: (cookie: string | undefined) => boolean }> {
    const device = await this.prisma.registeredDevice.findFirst({
      where: { id: deviceId, ownerId },
      select: { id: true, revokedAt: true },
    });
    if (!device) {
      throw new AppHttpException(HttpStatus.NOT_FOUND, ERROR_CODES.NOT_FOUND, 'Device not found');
    }
    if (!device.revokedAt) {
      await this.prisma.registeredDevice.update({
        where: { id: deviceId },
        data: {
          revokedAt: new Date(),
          enrollmentCredentialHash: null,
          enrollmentCodeHash: null,
          enrollmentCodeExpiresAt: null,
        },
      });
      await this.lifecycle.endMany({ deviceId }, 'DEVICE_REVOKED', {
        actorId: ownerId,
        requestId: meta.requestId,
      });
      await this.audit.record({
        action: 'DEVICE_REVOKED',
        resourceType: 'RegisteredDevice',
        resourceId: deviceId,
        actorId: ownerId,
        outcome: 'SUCCESS',
        requestId: meta.requestId,
      });
    }
    return {
      wasThisDevice: (cookie) => parseDeviceCredential(cookie)?.deviceId === deviceId,
    };
  }

  /** Verifies this browser's device credential: it must belong to `ownerId` and be enrolled. */
  async verify(cookie: string | undefined, ownerId: string): Promise<VerifiedDevice | null> {
    const parsed = parseDeviceCredential(cookie);
    if (!parsed) {
      return null;
    }
    const device = await this.prisma.registeredDevice.findFirst({
      where: { id: parsed.deviceId, ownerId, revokedAt: null },
      select: { id: true, ownerId: true, enrollmentCredentialHash: true },
    });
    if (
      !device?.enrollmentCredentialHash ||
      !safeEqual(device.enrollmentCredentialHash, this.secrets.hashCredential(parsed.secret))
    ) {
      return null;
    }
    return { deviceId: device.id, ownerId: device.ownerId };
  }
}
