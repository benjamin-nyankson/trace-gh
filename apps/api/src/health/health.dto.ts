import { ApiProperty } from '@nestjs/swagger';
import { ERROR_CODES, type ErrorCode } from '@tracegh/constants';
import type {
  ApiError,
  ApiSuccess,
  DependencyState,
  HealthStatusDto,
  ReadinessStatusDto,
} from '@tracegh/types';

export class HealthStatusData implements HealthStatusDto {
  @ApiProperty({ enum: ['ok'], example: 'ok' })
  status!: 'ok';
}

export class HealthResponse implements ApiSuccess<HealthStatusDto> {
  @ApiProperty({ type: HealthStatusData })
  data!: HealthStatusData;
}

export class ReadinessChecks {
  @ApiProperty({ enum: ['up', 'down'], example: 'up' })
  database!: DependencyState;
}

export class ReadinessStatusData implements ReadinessStatusDto {
  @ApiProperty({ enum: ['ready', 'not_ready'], example: 'ready' })
  status!: 'ready' | 'not_ready';

  @ApiProperty({ type: ReadinessChecks })
  checks!: ReadinessChecks;
}

export class ReadinessResponse implements ApiSuccess<ReadinessStatusDto> {
  @ApiProperty({ type: ReadinessStatusData })
  data!: ReadinessStatusData;
}

export class ErrorResponse implements ApiError {
  @ApiProperty({ enum: Object.values(ERROR_CODES), example: ERROR_CODES.NOT_READY })
  code!: ErrorCode;

  @ApiProperty({ example: 'Service dependencies are not ready' })
  message!: string;

  @ApiProperty({ example: '3f1c2b7a-9a43-4c1e-8a59-1e4c2f0b9d10' })
  requestId!: string;

  @ApiProperty({
    required: false,
    type: Object,
    additionalProperties: true,
    example: { checks: { database: 'down' } },
  })
  details?: Record<string, unknown>;
}
