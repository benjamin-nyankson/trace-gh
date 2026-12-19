import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  LOST_DEVICE_LIMITS,
  LOST_DEVICE_STATUSES,
  type LostDeviceStatus,
} from '@tracegh/constants';
import type {
  ApiSuccess,
  LostDeviceExportDto,
  LostDeviceIncidentDto,
  LostDeviceTimelineEntryDto,
} from '@tracegh/types';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { LocationPoint } from '../../sharing/dto/sharing.dto.js';

const EXAMPLE_TIME = '2026-12-13T12:00:00.000Z';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateLostDeviceDto {
  @ApiProperty({
    example: '7d9f1c2e-4b5a-4c3d-9e8f-1a2b3c4d5e6f',
    format: 'uuid',
    description: 'One of your own enrolled devices.',
  })
  @IsUUID()
  deviceId!: string;

  @ApiPropertyOptional({
    description: "Private notes. Don't include other people's names, numbers or photos.",
    maxLength: LOST_DEVICE_LIMITS.notesMaxLength,
    example: 'Left the bag on a trotro around Circle. Reported at the station.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(LOST_DEVICE_LIMITS.notesMaxLength)
  notes?: string;
}

export class UpdateLostDeviceDto {
  @ApiPropertyOptional({
    example: 'Left in a taxi near Circle on Friday evening.',
    type: String,
    nullable: true,
    description: 'Replace the notes; an empty string or null clears them.',
    maxLength: LOST_DEVICE_LIMITS.notesMaxLength,
  })
  @IsOptional()
  @Transform(trim)
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(LOST_DEVICE_LIMITS.notesMaxLength)
  notes?: string | null;

  @ApiPropertyOptional({
    enum: LOST_DEVICE_STATUSES,
    description: 'RESOLVED marks the incident resolved; OPEN reopens it.',
  })
  @IsOptional()
  @IsIn(LOST_DEVICE_STATUSES)
  status?: LostDeviceStatus;

  @ApiPropertyOptional({
    example: 'Found at home.',
    description: 'Short note when resolving, such as "Found, returned by the driver".',
    maxLength: LOST_DEVICE_LIMITS.resolutionNoteMaxLength,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(LOST_DEVICE_LIMITS.resolutionNoteMaxLength)
  resolutionNote?: string;
}

export class ExportLostDeviceDto {
  @ApiPropertyOptional({
    example: false,
    default: false,
    description:
      'Add the last recorded location (coordinates and accuracy) while it is still retained. Off by default.',
  })
  @IsOptional()
  @IsBoolean()
  includeLocation?: boolean;
}

class TimelineEntry implements LostDeviceTimelineEntryDto {
  @ApiProperty({ enum: ['LAST_POINT', 'LAST_SEEN', 'OPENED', 'RESOLVED'], example: 'OPENED' })
  type!: LostDeviceTimelineEntryDto['type'];
  @ApiProperty({ format: 'date-time', example: EXAMPLE_TIME }) at!: string;
  @ApiProperty({ type: String, nullable: true, example: null }) note!: string | null;
}

class IncidentDevice {
  @ApiProperty({ example: '7d9f1c2e-4b5a-4c3d-9e8f-1a2b3c4d5e6f', format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'Work laptop' }) label!: string;
  @ApiProperty({ type: String, nullable: true, example: 'Edge on Windows' })
  platformLabel!: string | null;
  @ApiProperty({ example: false }) revoked!: boolean;
}

class Incident implements LostDeviceIncidentDto {
  @ApiProperty({ example: '7d9f1c2e-4b5a-4c3d-9e8f-1a2b3c4d5e6f', format: 'uuid' }) id!: string;
  @ApiProperty({ enum: LOST_DEVICE_STATUSES, example: 'OPEN' }) status!: LostDeviceStatus;
  @ApiProperty({ type: IncidentDevice }) device!: IncidentDevice;
  @ApiProperty({
    example: 'Left in a taxi near Circle on Friday evening.',
    type: String,
    nullable: true,
  })
  notes!: string | null;
  @ApiProperty({ type: String, nullable: true, example: null }) resolutionNote!: string | null;
  @ApiProperty({ format: 'date-time', example: EXAMPLE_TIME }) createdAt!: string;
  @ApiProperty({ format: 'date-time', example: EXAMPLE_TIME }) updatedAt!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true, example: null })
  resolvedAt!: string | null;
  @ApiProperty({ type: [TimelineEntry] }) timeline!: TimelineEntry[];
}

export class LostDeviceResponse implements ApiSuccess<LostDeviceIncidentDto> {
  @ApiProperty({ type: Incident }) data!: Incident;
}

export class LostDeviceListResponse implements ApiSuccess<LostDeviceIncidentDto[]> {
  @ApiProperty({ type: [Incident] }) data!: Incident[];
}

class IncidentExport implements LostDeviceExportDto {
  @ApiProperty({ format: 'date-time', example: EXAMPLE_TIME }) generatedAt!: string;
  @ApiProperty({ enum: ['Africa/Accra'] }) timeZone!: 'Africa/Accra';
  @ApiProperty({ type: Incident }) incident!: Incident;
  @ApiProperty({ type: LocationPoint, nullable: true }) lastLocation!: LocationPoint | null;
  @ApiProperty({ example: false }) locationIncluded!: boolean;
  @ApiProperty({ example: 'TraceGH cannot lock, wipe or locate a phone.' }) disclaimer!: string;
}

export class LostDeviceExportResponse implements ApiSuccess<LostDeviceExportDto> {
  @ApiProperty({ type: IncidentExport }) data!: IncidentExport;
}
