import { HttpStatus, Injectable } from '@nestjs/common';
import { ERROR_CODES, type LostDeviceStatus } from '@tracegh/constants';
import type {
  LostDeviceExportDto,
  LostDeviceIncidentDto,
  LostDeviceTimelineEntryDto,
} from '@tracegh/types';
import type { RequestMeta } from '../auth/auth-context.js';
import { AuditService } from '../audit/audit.service.js';
import { AppHttpException } from '../common/app-http.exception.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DevicesService } from '../sharing/devices.service.js';

const INCIDENT_INCLUDE = {
  device: {
    select: {
      id: true,
      label: true,
      platformLabel: true,
      revokedAt: true,
      lastSeenAt: true,
      lastKeptPointAt: true,
    },
  },
} satisfies Prisma.LostDeviceReportInclude;

type IncidentRow = Prisma.LostDeviceReportGetPayload<{ include: typeof INCIDENT_INCLUDE }>;

export const LOST_DEVICE_EXPORT_DISCLAIMER =
  'Prepared by the device owner in TraceGH. TraceGH only records what the device sent while ' +
  'TraceGH was open on it and sharing. It cannot locate, lock or erase a device, and this ' +
  'document is not proof of where the device is now.';

function notFound(): AppHttpException {
  return new AppHttpException(HttpStatus.NOT_FOUND, ERROR_CODES.NOT_FOUND, 'Incident not found');
}

function alreadyOpen(): AppHttpException {
  return new AppHttpException(
    HttpStatus.CONFLICT,
    ERROR_CODES.CONFLICT,
    'This device already has an open incident',
  );
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/** Blank notes are stored as no notes. */
function cleanNotes(value: string | null | undefined): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }
  return value === null || value.trim() === '' ? null : value.trim();
}

/**
 * Lost-device incidents for the caller's own enrolled devices. Every query is scoped to the
 * owner; there is no phone-number input and no way to reach someone else's device.
 */
@Injectable()
export class LostDevicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly devices: DevicesService,
  ) {}

  toDto(row: IncidentRow): LostDeviceIncidentDto {
    const timeline: LostDeviceTimelineEntryDto[] = [];
    if (row.device.lastKeptPointAt) {
      timeline.push({
        type: 'LAST_POINT',
        at: row.device.lastKeptPointAt.toISOString(),
        note: null,
      });
    }
    if (row.device.lastSeenAt) {
      timeline.push({ type: 'LAST_SEEN', at: row.device.lastSeenAt.toISOString(), note: null });
    }
    timeline.push({ type: 'OPENED', at: row.createdAt.toISOString(), note: null });
    if (row.resolvedAt) {
      timeline.push({
        type: 'RESOLVED',
        at: row.resolvedAt.toISOString(),
        note: row.resolutionNote,
      });
    }
    timeline.sort((a, b) => a.at.localeCompare(b.at));
    return {
      id: row.id,
      status: row.status,
      device: {
        id: row.device.id,
        label: row.device.label,
        platformLabel: row.device.platformLabel,
        revoked: row.device.revokedAt !== null,
      },
      notes: row.notes,
      resolutionNote: row.resolutionNote,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      resolvedAt: row.resolvedAt?.toISOString() ?? null,
      timeline,
    };
  }

  private async findOwned(ownerId: string, id: string): Promise<IncidentRow> {
    const row = await this.prisma.lostDeviceReport.findFirst({
      where: { id, ownerId },
      include: INCIDENT_INCLUDE,
    });
    if (!row) {
      throw notFound();
    }
    return row;
  }

  async create(
    ownerId: string,
    input: { deviceId: string; notes?: string | undefined },
    meta: RequestMeta,
  ): Promise<LostDeviceIncidentDto> {
    const device = await this.prisma.registeredDevice.findFirst({
      where: { id: input.deviceId, ownerId },
      select: { id: true, enrolledAt: true },
    });
    if (!device) {
      throw new AppHttpException(HttpStatus.NOT_FOUND, ERROR_CODES.NOT_FOUND, 'Device not found');
    }
    if (!device.enrolledAt) {
      throw new AppHttpException(
        HttpStatus.CONFLICT,
        ERROR_CODES.CONFLICT,
        'This device was never enrolled, so TraceGH has nothing recorded for it',
      );
    }
    let row: IncidentRow;
    try {
      row = await this.prisma.lostDeviceReport.create({
        data: { ownerId, deviceId: device.id, notes: cleanNotes(input.notes) ?? null },
        include: INCIDENT_INCLUDE,
      });
    } catch (error: unknown) {
      if (isUniqueViolation(error)) {
        throw alreadyOpen();
      }
      throw error;
    }
    await this.audit.record({
      action: 'LOST_DEVICE_OPENED',
      resourceType: 'LostDeviceReport',
      resourceId: row.id,
      actorId: ownerId,
      outcome: 'SUCCESS',
      requestId: meta.requestId,
    });
    return this.toDto(row);
  }

  async list(ownerId: string): Promise<LostDeviceIncidentDto[]> {
    const rows = await this.prisma.lostDeviceReport.findMany({
      where: { ownerId },
      include: INCIDENT_INCLUDE,
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });
    return rows.map((row) => this.toDto(row));
  }

  async get(ownerId: string, id: string): Promise<LostDeviceIncidentDto> {
    return this.toDto(await this.findOwned(ownerId, id));
  }

  async update(
    ownerId: string,
    id: string,
    input: {
      notes?: string | null | undefined;
      status?: LostDeviceStatus | undefined;
      resolutionNote?: string | undefined;
    },
    meta: RequestMeta,
  ): Promise<LostDeviceIncidentDto> {
    const current = await this.findOwned(ownerId, id);
    const resolving = input.status === 'RESOLVED' && current.status !== 'RESOLVED';
    const reopening = input.status === 'OPEN' && current.status !== 'OPEN';
    if (input.resolutionNote !== undefined && input.status !== 'RESOLVED') {
      throw new AppHttpException(
        HttpStatus.BAD_REQUEST,
        ERROR_CODES.VALIDATION_FAILED,
        'A resolution note can only be given when resolving',
        { fields: { resolutionNote: 'Send it with status RESOLVED' } },
      );
    }

    const data: Prisma.LostDeviceReportUpdateInput = {};
    const notes = cleanNotes(input.notes);
    if (notes !== undefined) {
      data.notes = notes;
    }
    if (resolving) {
      data.status = 'RESOLVED';
      data.resolvedAt = new Date();
      data.resolutionNote = cleanNotes(input.resolutionNote) ?? null;
    } else if (reopening) {
      data.status = 'OPEN';
      data.resolvedAt = null;
      data.resolutionNote = null;
    }

    let row: IncidentRow;
    try {
      row = await this.prisma.lostDeviceReport.update({
        where: { id: current.id },
        data,
        include: INCIDENT_INCLUDE,
      });
    } catch (error: unknown) {
      if (isUniqueViolation(error)) {
        throw alreadyOpen();
      }
      throw error;
    }
    if (resolving || reopening) {
      await this.audit.record({
        action: resolving ? 'LOST_DEVICE_RESOLVED' : 'LOST_DEVICE_REOPENED',
        resourceType: 'LostDeviceReport',
        resourceId: row.id,
        actorId: ownerId,
        outcome: 'SUCCESS',
        requestId: meta.requestId,
      });
    }
    return this.toDto(row);
  }

  /**
   * A document for the owner to save or print. The last location is included only when the
   * owner asks for it and the point is still retained; it is never a live position.
   */
  async export(
    ownerId: string,
    id: string,
    includeLocation: boolean,
    meta: RequestMeta,
  ): Promise<LostDeviceExportDto> {
    const row = await this.findOwned(ownerId, id);
    let lastLocation: LostDeviceExportDto['lastLocation'] = null;
    if (includeLocation) {
      const recovery = await this.devices.recovery(ownerId, row.deviceId, undefined);
      lastLocation = recovery.lastPoint.point;
    }
    await this.audit.record({
      action: 'LOST_DEVICE_EXPORTED',
      resourceType: 'LostDeviceReport',
      resourceId: row.id,
      actorId: ownerId,
      outcome: 'SUCCESS',
      requestId: meta.requestId,
    });
    return {
      generatedAt: new Date().toISOString(),
      timeZone: 'Africa/Accra',
      incident: this.toDto(row),
      lastLocation,
      locationIncluded: lastLocation !== null,
      disclaimer: LOST_DEVICE_EXPORT_DISCLAIMER,
    };
  }
}
