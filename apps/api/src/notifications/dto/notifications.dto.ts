import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { NOTIFICATION_TYPES, type NotificationType, PAGINATION } from '@tracegh/constants';
import type {
  ApiSuccess,
  NotificationDto,
  NotificationPageMeta,
  NotificationPayloadDto,
} from '@tracegh/types';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class NotificationQueryDto {
  @ApiPropertyOptional({ description: 'Only unread notifications', default: false })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  unreadOnly?: boolean;

  @ApiPropertyOptional({ format: 'uuid', description: 'nextCursor from the previous page' })
  @IsOptional()
  @IsUUID()
  cursor?: string;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: PAGINATION.maxLimit,
    default: PAGINATION.defaultLimit,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(PAGINATION.maxLimit)
  limit?: number;
}

class Notification implements NotificationDto {
  @ApiProperty({ example: '7d9f1c2e-4b5a-4c3d-9e8f-1a2b3c4d5e6f', format: 'uuid' }) id!: string;
  @ApiProperty({ enum: NOTIFICATION_TYPES, example: 'REPORT_REVIEWED' }) type!: NotificationType;
  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description:
      'Typed by `type`. Identifiers, references and names only: never coordinates, places, phone numbers or emails.',
    example: {
      type: 'REPORT_REVIEWED',
      reportId: '0b9f6c1e-2d4a-4e1b-8c2a-1f0e9d8c7b6a',
      reference: 'RPT-7K2Q-49',
      decision: 'APPROVE',
    },
  })
  payload!: NotificationPayloadDto;
  @ApiProperty({ example: null, type: String, format: 'date-time', nullable: true }) readAt!:
    string | null;
  @ApiProperty({ example: '2026-12-13T10:15:00.000Z', format: 'date-time' }) createdAt!: string;
}

class NotificationMeta implements NotificationPageMeta {
  @ApiProperty({ example: '7d9f1c2e-4b5a-4c3d-9e8f-1a2b3c4d5e6f', type: String, nullable: true })
  nextCursor!: string | null;
  @ApiProperty({ example: 20 }) limit!: number;
  @ApiProperty({ example: 3 }) unreadCount!: number;
}

export class NotificationListResponse implements ApiSuccess<
  NotificationDto[],
  NotificationPageMeta
> {
  @ApiProperty({ type: [Notification] }) data!: Notification[];
  @ApiProperty({ type: NotificationMeta }) meta!: NotificationMeta;
}

export class NotificationResponse implements ApiSuccess<NotificationDto> {
  @ApiProperty({ type: Notification }) data!: Notification;
}

class MarkedCount {
  @ApiProperty({ example: 3 }) updated!: number;
}

export class MarkAllReadResponse implements ApiSuccess<{ updated: number }> {
  @ApiProperty({ type: MarkedCount }) data!: MarkedCount;
}
