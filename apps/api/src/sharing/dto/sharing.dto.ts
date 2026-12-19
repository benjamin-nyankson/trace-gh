import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ACCOUNT_LIMITS,
  DEVICE_LIMITS,
  PAGINATION,
  PROPOSED_SHARING_DEFAULTS,
  SESSION_END_REASONS,
  SHARING_DURATION_MINUTES,
  SHARING_SESSION_STATUSES,
  type SessionEndReason,
  type SharingSessionStatus,
} from '@tracegh/constants';
import type {
  ApiSuccess,
  CursorPageMeta,
  DeviceDto,
  DeviceEnrollmentChallengeDto,
  DeviceRecoveryDto,
  LastPointState,
  LocationPointDto,
  PointIngestResultDto,
  SessionLocationDto,
  SharingParticipantDto,
  SharingSessionDto,
  TrailSummaryDto,
} from '@tracegh/types';
import { Transform, Type } from 'class-transformer';
import {
  Equals,
  IsBoolean,
  IsDate,
  IsEmail,
  IsIn,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** Fictional example values only (central Accra, rounded). */
const EXAMPLE_TIME = '2026-12-13T12:00:00.000Z';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

// ---- devices ---------------------------------------------------------------------------

export class StartEnrollmentDto {
  @ApiProperty({
    description: 'A name you will recognise. Do not use your phone number.',
    minLength: 1,
    maxLength: DEVICE_LIMITS.labelMaxLength,
    example: 'Galaxy A14',
  })
  @Transform(trim)
  @IsString()
  @Length(1, DEVICE_LIMITS.labelMaxLength)
  label!: string;
}

export class EnrollDeviceDto {
  @ApiProperty({
    description: 'The one-time code (6 characters; spaces, dashes and lower case are accepted).',
    example: 'K7Q4M2',
  })
  @IsString()
  @Length(6, 16)
  code!: string;
}

export class RedeemEnrollmentCodeDto extends EnrollDeviceDto {
  @ApiPropertyOptional({
    description: 'Optional new name for this device.',
    maxLength: DEVICE_LIMITS.labelMaxLength,
    example: 'Galaxy A14',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, DEVICE_LIMITS.labelMaxLength)
  label?: string;
}

export class Device implements DeviceDto {
  @ApiProperty({ example: '7d9f1c2e-4b5a-4c3d-9e8f-1a2b3c4d5e6f', format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'Galaxy A14' }) label!: string;
  @ApiProperty({ enum: ['PENDING', 'ENROLLED', 'REVOKED'], example: 'ENROLLED' })
  status!: DeviceDto['status'];
  @ApiProperty({ example: true, description: 'This browser holds the device credential.' })
  isThisDevice!: boolean;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Coarse browser and OS from enrollment; never the raw user agent.',
    example: 'Chrome on Android',
  })
  platformLabel!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true, example: EXAMPLE_TIME })
  enrolledAt!: string | null;
  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'Last time this device opened TraceGH or sent a point.',
    example: EXAMPLE_TIME,
  })
  lastSeenAt!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true, example: null })
  revokedAt!: string | null;
  @ApiProperty({ format: 'date-time', example: EXAMPLE_TIME }) createdAt!: string;
  @ApiProperty({ description: 'Waiting or active sharing sessions from this device.', example: 1 })
  openSessionCount!: number;
  @ApiProperty({
    type: [String],
    description: 'Viewers who accepted an active session from this device.',
    example: ['Ama'],
  })
  sharingWith!: string[];
}

export class RenameDeviceDto {
  @ApiProperty({
    description: 'A name you will recognise. Do not use your phone number.',
    minLength: 1,
    maxLength: DEVICE_LIMITS.labelMaxLength,
    example: 'Work laptop',
  })
  @Transform(trim)
  @IsString()
  @Length(1, DEVICE_LIMITS.labelMaxLength)
  label!: string;
}

class LastPoint {
  @ApiProperty({
    enum: ['AVAILABLE', 'NONE', 'EXPIRED'],
    description:
      'AVAILABLE: a retained point exists. NONE: nothing was kept (never shared, or live-only). EXPIRED: the last kept point passed the retention limit.',
    example: 'AVAILABLE',
  })
  state!: LastPointState;
  @ApiProperty({ type: () => LocationPoint, nullable: true }) point!: LocationPoint | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true, example: EXAMPLE_TIME })
  keptUntil!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true, example: null })
  removedAt!: string | null;
  @ApiProperty({ example: false }) fromOpenSession!: boolean;
}

class DeviceRecovery implements DeviceRecoveryDto {
  @ApiProperty({ type: Device }) device!: Device;
  @ApiProperty({ type: LastPoint }) lastPoint!: LastPoint;
  @ApiProperty({ example: 168 }) retentionHours!: number;
}

export class DeviceRecoveryResponse implements ApiSuccess<DeviceRecoveryDto> {
  @ApiProperty({ type: DeviceRecovery }) data!: DeviceRecovery;
}

export class DeviceSeenResponse implements ApiSuccess<DeviceDto | null> {
  @ApiProperty({ type: Device, nullable: true }) data!: Device | null;
}

class EnrollmentChallenge implements DeviceEnrollmentChallengeDto {
  @ApiProperty({ type: Device }) device!: Device;
  @ApiProperty({ description: 'Shown once; single use.', example: 'K7Q4M2' }) code!: string;
  @ApiProperty({ format: 'date-time', example: EXAMPLE_TIME }) codeExpiresAt!: string;
}

export class EnrollmentChallengeResponse implements ApiSuccess<DeviceEnrollmentChallengeDto> {
  @ApiProperty({ type: EnrollmentChallenge }) data!: EnrollmentChallenge;
}

export class DeviceResponse implements ApiSuccess<DeviceDto> {
  @ApiProperty({ type: Device }) data!: Device;
}

export class DeviceListResponse implements ApiSuccess<DeviceDto[]> {
  @ApiProperty({ type: [Device] }) data!: Device[];
}

// ---- sessions --------------------------------------------------------------------------

export class CreateSessionDto {
  @ApiProperty({
    example: '7d9f1c2e-4b5a-4c3d-9e8f-1a2b3c4d5e6f',
    format: 'uuid',
    description: 'One of your enrolled devices.',
  })
  @IsUUID()
  deviceId!: string;

  @ApiProperty({
    description:
      'Email of the person who may view your location. The response is the same whether or not an account uses it.',
    example: 'ama@example.test',
  })
  @Transform(trim)
  @IsEmail()
  @MaxLength(ACCOUNT_LIMITS.emailMaxLength)
  viewerEmail!: string;

  @ApiProperty({ enum: SHARING_DURATION_MINUTES, example: 60 })
  @Type(() => Number)
  @IsInt()
  @IsIn([...SHARING_DURATION_MINUTES])
  durationMinutes!: number;

  @ApiPropertyOptional({
    example: false,
    description: 'Keep a trail you can review later. Off by default.',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  historyEnabled?: boolean;
}

export class GrantConsentDto {
  @ApiProperty({
    description: 'Explicit confirmation that you agree to share this device’s location.',
    example: true,
  })
  @Equals(true)
  confirm!: true;
}

export class AcceptInvitationDto {
  @ApiProperty({ description: 'Explicit confirmation of the stated scope.', example: true })
  @Equals(true)
  confirmScope!: true;
}

class Participant implements SharingParticipantDto {
  @ApiProperty({ type: String, nullable: true, example: 'Ama Owusu' })
  displayName!: string | null;
  @ApiProperty({ example: 'am•••@example.test' }) email!: string;
}

class DeviceRef {
  @ApiProperty({ example: '7d9f1c2e-4b5a-4c3d-9e8f-1a2b3c4d5e6f', format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'Galaxy A14' }) label!: string;
}

class SharingSession implements SharingSessionDto {
  @ApiProperty({ example: '7d9f1c2e-4b5a-4c3d-9e8f-1a2b3c4d5e6f', format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ['OWNER', 'VIEWER'] }) role!: 'OWNER' | 'VIEWER';
  @ApiProperty({ enum: SHARING_SESSION_STATUSES, example: 'ACTIVE' })
  status!: SharingSessionStatus;
  @ApiProperty({ example: true }) ownerConsented!: boolean;
  @ApiProperty({ example: true }) viewerAccepted!: boolean;
  @ApiProperty({ example: false }) historyEnabled!: boolean;
  @ApiProperty({ type: DeviceRef }) device!: DeviceRef;
  @ApiProperty({ type: Participant }) owner!: Participant;
  @ApiProperty({ type: Participant }) viewer!: Participant;
  @ApiProperty({ format: 'date-time', example: EXAMPLE_TIME }) createdAt!: string;
  @ApiProperty({ format: 'date-time', example: EXAMPLE_TIME }) inviteExpiresAt!: string;
  @ApiProperty({ format: 'date-time', example: EXAMPLE_TIME }) expiresAt!: string;
  @ApiProperty({ example: null, type: String, format: 'date-time', nullable: true }) endedAt!:
    string | null;
  @ApiProperty({ enum: SESSION_END_REASONS, nullable: true, example: null })
  endReason!: SessionEndReason | null;
}

export class SessionResponse implements ApiSuccess<SharingSessionDto> {
  @ApiProperty({ type: SharingSession }) data!: SharingSession;
}

export class SessionListResponse implements ApiSuccess<SharingSessionDto[]> {
  @ApiProperty({ type: [SharingSession] }) data!: SharingSession[];
}

class TrailSummary implements TrailSummaryDto {
  @ApiProperty({ type: SharingSession }) session!: SharingSession;
  @ApiProperty({ example: 38 }) pointCount!: number;
  @ApiProperty({
    example: '2026-12-13T09:00:00.000Z',
    type: String,
    format: 'date-time',
    nullable: true,
  })
  firstPointAt!: string | null;
  @ApiProperty({
    example: '2026-12-13T10:15:00.000Z',
    type: String,
    format: 'date-time',
    nullable: true,
  })
  lastPointAt!: string | null;
  @ApiProperty({
    example: '2026-12-20T10:15:00.000Z',
    type: String,
    format: 'date-time',
    nullable: true,
  })
  keptUntil!: string | null;
}

export class TrailSummaryListResponse implements ApiSuccess<TrailSummaryDto[]> {
  @ApiProperty({ type: [TrailSummary] }) data!: TrailSummary[];
}

// ---- locations -------------------------------------------------------------------------

export class LocationPointInputDto {
  @ApiProperty({ minimum: -90, maximum: 90, example: 5.6037 })
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-90)
  @Max(90)
  latitude!: number;

  @ApiProperty({ minimum: -180, maximum: 180, example: -0.187 })
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-180)
  @Max(180)
  longitude!: number;

  @ApiProperty({ minimum: 0, maximum: PROPOSED_SHARING_DEFAULTS.maxAccuracyM, example: 18 })
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(PROPOSED_SHARING_DEFAULTS.maxAccuracyM)
  accuracyM!: number;

  @ApiProperty({
    format: 'date-time',
    description: `When the browser captured the fix. Rejected if older than ${String(PROPOSED_SHARING_DEFAULTS.maxPointAgeSeconds)} s or in the future.`,
    example: EXAMPLE_TIME,
  })
  @IsISO8601({ strict: true })
  capturedAt!: string;

  @ApiProperty({
    description: 'Client-generated id; resending the same id is idempotent.',
    example: '1f0e9d2c-evt-0001',
  })
  @IsString()
  @Length(1, 128)
  @Matches(/^[A-Za-z0-9._:-]+$/)
  clientEventId!: string;
}

export class LocationPoint implements LocationPointDto {
  @ApiProperty({ example: 5.6037 }) latitude!: number;
  @ApiProperty({ example: -0.187 }) longitude!: number;
  @ApiProperty({ example: 18 }) accuracyM!: number;
  @ApiProperty({ format: 'date-time', example: EXAMPLE_TIME }) capturedAt!: string;
  @ApiProperty({ format: 'date-time', example: EXAMPLE_TIME }) receivedAt!: string;
}

class PointIngestResult implements PointIngestResultDto {
  @ApiProperty({ enum: ['ACCEPTED', 'DUPLICATE', 'OUT_OF_ORDER'], example: 'ACCEPTED' })
  status!: PointIngestResultDto['status'];
  @ApiProperty({ format: 'date-time', example: EXAMPLE_TIME }) receivedAt!: string;
}

export class PointIngestResponse implements ApiSuccess<PointIngestResultDto> {
  @ApiProperty({ type: PointIngestResult }) data!: PointIngestResult;
}

class SessionLocation implements SessionLocationDto {
  @ApiProperty({ example: '7d9f1c2e-4b5a-4c3d-9e8f-1a2b3c4d5e6f', format: 'uuid' })
  sessionId!: string;
  @ApiProperty({ enum: SHARING_SESSION_STATUSES }) status!: SharingSessionStatus;
  @ApiProperty({ type: LocationPoint, nullable: true }) point!: LocationPoint | null;
  @ApiProperty({
    example: false,
    description: 'Older than the stale threshold: never show as live.',
  })
  stale!: boolean;
  @ApiProperty({ example: PROPOSED_SHARING_DEFAULTS.staleAfterSeconds })
  staleAfterSeconds!: number;
}

export class SessionLocationResponse implements ApiSuccess<SessionLocationDto> {
  @ApiProperty({ type: SessionLocation }) data!: SessionLocation;
}

export class HistoryQueryDto {
  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  from?: Date;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  to?: Date;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  cursor?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: PAGINATION.maxLimit, default: PAGINATION.maxLimit })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(PAGINATION.maxLimit)
  limit?: number;
}

class CursorMeta implements CursorPageMeta {
  @ApiProperty({ example: '7d9f1c2e-4b5a-4c3d-9e8f-1a2b3c4d5e6f', type: String, nullable: true })
  nextCursor!: string | null;
  @ApiProperty({ example: PAGINATION.maxLimit }) limit!: number;
}

class DeletedPoints {
  @ApiProperty({ example: 38, description: 'Points permanently removed' }) deleted!: number;
}

export class DeletedPointsResponse implements ApiSuccess<{ deleted: number }> {
  @ApiProperty({ type: DeletedPoints }) data!: DeletedPoints;
}

export class HistoryResponse implements ApiSuccess<LocationPointDto[], CursorPageMeta> {
  @ApiProperty({ type: [LocationPoint] }) data!: LocationPoint[];
  @ApiProperty({ type: CursorMeta }) meta!: CursorMeta;
}
