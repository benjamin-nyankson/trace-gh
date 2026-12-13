import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ERROR_CODES,
  NOTIFICATION_RETENTION_DAYS,
  type NotificationType,
} from '@tracegh/constants';
import type { NotificationDto, NotificationPageMeta, NotificationPayloadDto } from '@tracegh/types';
import { AppHttpException } from '../common/app-http.exception.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Keys that must never appear in a notification payload (defence in depth). */
const FORBIDDEN_KEYS =
  /^(lat|lng|lon)$|latitude|longitude|coord|accuracy|address|place|phone|e164|number|email/i;

function assertSafePayload(payload: NotificationPayloadDto): void {
  for (const key of Object.keys(payload)) {
    if (FORBIDDEN_KEYS.test(key)) {
      throw new Error(`Unsafe notification payload key: ${key}`);
    }
  }
}

/** Which preference controls each type. NEW_SIGN_IN has none: sign-in alerts are always on. */
const PREFERENCE_FOR: Record<
  NotificationPayloadDto['type'],
  'notifyReviews' | 'notifySharing' | null
> = {
  REPORT_REVIEWED: 'notifyReviews',
  DISPUTE_REVIEWED: 'notifyReviews',
  SHARE_INVITATION: 'notifySharing',
  SHARE_ENDED: 'notifySharing',
  SHARE_DECLINED: 'notifySharing',
  NEW_SIGN_IN: null,
};

function notFound(): AppHttpException {
  return new AppHttpException(
    HttpStatus.NOT_FOUND,
    ERROR_CODES.NOT_FOUND,
    'Notification not found',
  );
}

/**
 * In-app notifications. Payloads are typed and carry identifiers, references and names
 * only: never coordinates, places, phone numbers or emails. Kept for 30 days.
 */
@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  private cutoff(now = new Date()): Date {
    return new Date(now.getTime() - NOTIFICATION_RETENTION_DAYS * DAY_MS);
  }

  /** Creates a notification, inside the caller's transaction when one is given. */
  async notify(
    userId: string,
    payload: NotificationPayloadDto,
    tx: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    assertSafePayload(payload);
    const preference = PREFERENCE_FOR[payload.type];
    if (preference) {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { notifyReviews: true, notifySharing: true },
      });
      if (user && !user[preference]) {
        return; // the user turned this kind of notification off (screen 18)
      }
    }
    await tx.notification.create({
      data: { userId, type: payload.type, safePayload: payload },
    });
  }

  async purgeExpired(now = new Date()): Promise<number> {
    const result = await this.prisma.notification.deleteMany({
      where: { createdAt: { lt: this.cutoff(now) } },
    });
    return result.count;
  }

  private toDto(row: {
    id: string;
    type: string;
    safePayload: Prisma.JsonValue;
    readAt: Date | null;
    createdAt: Date;
  }): NotificationDto {
    return {
      id: row.id,
      type: row.type as NotificationType,
      payload: row.safePayload as unknown as NotificationPayloadDto,
      readAt: row.readAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async list(
    userId: string,
    options: { unreadOnly: boolean; limit: number; cursor?: string | undefined },
  ): Promise<{ items: NotificationDto[]; meta: NotificationPageMeta }> {
    const since = this.cutoff();
    const where: Prisma.NotificationWhereInput = {
      userId,
      createdAt: { gte: since },
      ...(options.unreadOnly ? { readAt: null } : {}),
    };
    if (options.cursor) {
      const owned = await this.prisma.notification.count({
        where: { id: options.cursor, userId },
      });
      if (owned === 0) {
        throw new AppHttpException(
          HttpStatus.BAD_REQUEST,
          ERROR_CODES.VALIDATION_FAILED,
          'Invalid cursor',
        );
      }
    }
    const [rows, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        take: options.limit + 1,
        ...(options.cursor ? { cursor: { id: options.cursor }, skip: 1 } : {}),
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
      this.prisma.notification.count({
        where: { userId, createdAt: { gte: since }, readAt: null },
      }),
    ]);
    const page = rows.slice(0, options.limit);
    const last = page.at(-1);
    return {
      items: page.map((row) => this.toDto(row)),
      meta: {
        nextCursor: rows.length > options.limit && last ? last.id : null,
        limit: options.limit,
        unreadCount,
      },
    };
  }

  async markRead(userId: string, id: string): Promise<NotificationDto> {
    const row = await this.prisma.notification.findFirst({
      where: { id, userId, createdAt: { gte: this.cutoff() } },
    });
    if (!row) {
      throw notFound();
    }
    if (row.readAt) {
      return this.toDto(row);
    }
    const updated = await this.prisma.notification.update({
      where: { id: row.id },
      data: { readAt: new Date() },
    });
    return this.toDto(updated);
  }

  async markAllRead(userId: string): Promise<number> {
    const result = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return result.count;
  }
}
