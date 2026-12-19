import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  SIMULATION_LIMITS,
  SIMULATION_TEMPLATE_CODES,
  SIMULATION_WATERMARK,
  type SimulationTemplate,
} from '@tracegh/constants';
import type {
  ApiSuccess,
  SimulationDeviceDto,
  SimulationListMeta,
  SimulationScenarioDto,
  SimulationScenarioSummaryDto,
  SimulationTowerDto,
} from '@tracegh/types';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const EXAMPLE_TIME = '2026-12-13T12:00:00.000Z';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateScenarioDto {
  @ApiProperty({
    description: 'Letters, numbers and spaces. Names that contain a phone number are rejected.',
    minLength: 1,
    maxLength: SIMULATION_LIMITS.nameMaxLength,
    example: 'Dense urban grid',
  })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(SIMULATION_LIMITS.nameMaxLength)
  @Matches(/^[A-Za-z0-9 ]+$/, { message: 'name may contain letters, numbers and spaces only' })
  name!: string;

  @ApiProperty({ enum: SIMULATION_TEMPLATE_CODES, example: 'DENSE_URBAN' })
  @IsIn(SIMULATION_TEMPLATE_CODES)
  template!: SimulationTemplate;

  @ApiProperty({
    description: 'Same seed, same run.',
    minimum: 0,
    maximum: SIMULATION_LIMITS.seedMax,
    example: 1042,
  })
  @IsInt()
  @Min(0)
  @Max(SIMULATION_LIMITS.seedMax)
  seed!: number;

  @ApiPropertyOptional({
    example: 5,
    minimum: 1,
    maximum: SIMULATION_LIMITS.maxTowers,
    description: 'Defaults to the template.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(SIMULATION_LIMITS.maxTowers)
  towerCount?: number;

  @ApiPropertyOptional({
    example: 4,
    minimum: 1,
    maximum: SIMULATION_LIMITS.maxDevices,
    description: 'Defaults to the template.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(SIMULATION_LIMITS.maxDevices)
  deviceCount?: number;

  @ApiPropertyOptional({
    example: 120,
    minimum: SIMULATION_LIMITS.minTicks,
    maximum: SIMULATION_LIMITS.maxTicks,
    description: 'Length of the run. Defaults to the template (120).',
  })
  @IsOptional()
  @IsInt()
  @Min(SIMULATION_LIMITS.minTicks)
  @Max(SIMULATION_LIMITS.maxTicks)
  ticks?: number;
}

export class SimulationScenarioSummary implements SimulationScenarioSummaryDto {
  @ApiProperty({ example: '7d9f1c2e-4b5a-4c3d-9e8f-1a2b3c4d5e6f', format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'Dense urban grid' }) name!: string;
  @ApiProperty({ enum: SIMULATION_TEMPLATE_CODES }) template!: SimulationTemplate;
  @ApiProperty({ example: 1042 }) seed!: number;
  @ApiProperty({ example: 5 }) towerCount!: number;
  @ApiProperty({ example: 4 }) deviceCount!: number;
  @ApiProperty({ example: 120 }) ticks!: number;
  @ApiProperty({ enum: [true], description: 'Always true: everything in the lab is fictional.' })
  synthetic!: true;
  @ApiProperty({ example: SIMULATION_WATERMARK }) watermark!: string;
  @ApiProperty({ example: EXAMPLE_TIME }) createdAt!: string;
}

export class SimulationTower implements SimulationTowerDto {
  @ApiProperty({ example: 'T-01' }) label!: string;
  @ApiProperty({ description: 'Grid units (0–100), not a real coordinate.', example: 42.5 })
  x!: number;
  @ApiProperty({ description: 'Grid units (0–100), not a real coordinate.', example: 37.1 })
  y!: number;
  @ApiProperty({ description: 'Illustrative coverage radius in grid units.', example: 18.4 })
  radius!: number;
}

export class GridPointDto {
  @ApiProperty({ example: 30 }) x!: number;
  @ApiProperty({ example: 55 }) y!: number;
}

export class SimulationDevice implements SimulationDeviceDto {
  @ApiProperty({ example: 'SIM-A' }) label!: string;
  @ApiProperty({ type: [GridPointDto], description: 'Closed loop walked once per run.' })
  waypoints!: GridPointDto[];
}

export class SimulationScenario extends SimulationScenarioSummary implements SimulationScenarioDto {
  @ApiProperty({ example: SIMULATION_LIMITS.gridSize }) gridSize!: number;
  @ApiProperty({ type: [SimulationTower] }) towers!: SimulationTower[];
  @ApiProperty({ type: [SimulationDevice] }) devices!: SimulationDevice[];
}

export class SimulationListMetaDto implements SimulationListMeta {
  @ApiProperty({ example: SIMULATION_LIMITS.maxScenariosPerUser }) limit!: number;
  @ApiProperty({ example: 7 }) remaining!: number;
}

export class SimulationListResponse implements ApiSuccess<
  SimulationScenarioSummaryDto[],
  SimulationListMeta
> {
  @ApiProperty({ type: [SimulationScenarioSummary] }) data!: SimulationScenarioSummary[];
  @ApiProperty({ type: SimulationListMetaDto }) meta!: SimulationListMetaDto;
}

export class SimulationScenarioResponse implements ApiSuccess<SimulationScenarioDto> {
  @ApiProperty({ type: SimulationScenario }) data!: SimulationScenario;
}
