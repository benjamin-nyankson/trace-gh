import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ERROR_CODES,
  SIMULATION_LIMITS,
  SIMULATION_WATERMARK,
  type SimulationTemplate,
} from '@tracegh/constants';
import type {
  SimulationListMeta,
  SimulationScenarioDto,
  SimulationScenarioSummaryDto,
} from '@tracegh/types';
import {
  containsPhoneNumber,
  generateLayout,
  scenarioShape,
  type GridPoint,
} from '@tracegh/validators';
import type { RequestMeta } from '../auth/auth-context.js';
import { AuditService } from '../audit/audit.service.js';
import { AppHttpException } from '../common/app-http.exception.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateScenarioDto } from './dto/simulation.dto.js';

/** Stored in `simulation_scenarios.configuration`. */
interface ScenarioConfiguration {
  version: 1;
  template: SimulationTemplate;
  ticks: number;
  gridSize: number;
}

const SCENARIO_INCLUDE = {
  towers: { orderBy: { syntheticLabel: 'asc' } },
  devices: { orderBy: { syntheticLabel: 'asc' } },
} satisfies Prisma.SimulationScenarioInclude;

type ScenarioRow = Prisma.SimulationScenarioGetPayload<{ include: typeof SCENARIO_INCLUDE }>;
type ScenarioCountsRow = Prisma.SimulationScenarioGetPayload<{
  include: { _count: { select: { towers: true; devices: true } } };
}>;

function readConfiguration(value: Prisma.JsonValue): ScenarioConfiguration {
  const object = value as Partial<ScenarioConfiguration> | null;
  return {
    version: 1,
    template: object?.template ?? 'DENSE_URBAN',
    ticks: typeof object?.ticks === 'number' ? object.ticks : 120,
    gridSize: typeof object?.gridSize === 'number' ? object.gridSize : SIMULATION_LIMITS.gridSize,
  };
}

function readPoint(value: unknown): GridPoint {
  const point = value as Record<string, unknown> | null;
  const x = point?.['x'];
  const y = point?.['y'];
  return { x: typeof x === 'number' ? x : 0, y: typeof y === 'number' ? y : 0 };
}

function notFound(): AppHttpException {
  return new AppHttpException(HttpStatus.NOT_FOUND, ERROR_CODES.NOT_FOUND, 'Scenario not found');
}

/**
 * The synthetic telecom lab. Scenarios are generated from a template and seed, stored as
 * fictional grid layouts and played back in the browser. This service touches only the
 * simulation tables and never reads or writes devices, sessions, locations or numbers.
 */
@Injectable()
export class SimulationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private summary(
    row: {
      id: string;
      name: string;
      seed: number;
      configuration: Prisma.JsonValue;
      createdAt: Date;
    },
    towerCount: number,
    deviceCount: number,
  ): SimulationScenarioSummaryDto {
    const configuration = readConfiguration(row.configuration);
    return {
      id: row.id,
      name: row.name,
      template: configuration.template,
      seed: row.seed,
      towerCount,
      deviceCount,
      ticks: configuration.ticks,
      synthetic: true,
      watermark: SIMULATION_WATERMARK,
      createdAt: row.createdAt.toISOString(),
    };
  }

  toDto(row: ScenarioRow): SimulationScenarioDto {
    const configuration = readConfiguration(row.configuration);
    return {
      ...this.summary(row, row.towers.length, row.devices.length),
      gridSize: configuration.gridSize,
      towers: row.towers.map((tower) => ({
        label: tower.syntheticLabel,
        ...readPoint(tower.syntheticCoordinates),
        radius: tower.coverageRadius,
      })),
      devices: row.devices.map((device) => {
        const coordinates = device.syntheticCoordinates as { waypoints?: unknown[] } | null;
        return {
          label: device.syntheticLabel,
          waypoints: (coordinates?.waypoints ?? []).map(readPoint),
        };
      }),
    };
  }

  async list(
    ownerId: string,
  ): Promise<{ data: SimulationScenarioSummaryDto[]; meta: SimulationListMeta }> {
    const rows: ScenarioCountsRow[] = await this.prisma.simulationScenario.findMany({
      where: { ownerId },
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { towers: true, devices: true } } },
    });
    return {
      data: rows.map((row) => this.summary(row, row._count.towers, row._count.devices)),
      meta: {
        limit: SIMULATION_LIMITS.maxScenariosPerUser,
        remaining: Math.max(0, SIMULATION_LIMITS.maxScenariosPerUser - rows.length),
      },
    };
  }

  async get(ownerId: string, id: string): Promise<SimulationScenarioDto> {
    const row = await this.prisma.simulationScenario.findFirst({
      where: { id, ownerId },
      include: SCENARIO_INCLUDE,
    });
    if (!row) {
      throw notFound();
    }
    return this.toDto(row);
  }

  async create(
    ownerId: string,
    input: CreateScenarioDto,
    meta: RequestMeta,
  ): Promise<SimulationScenarioDto> {
    if (containsPhoneNumber(input.name)) {
      throw new AppHttpException(
        HttpStatus.BAD_REQUEST,
        ERROR_CODES.VALIDATION_FAILED,
        'Scenario names cannot contain phone numbers. The lab never uses real numbers.',
      );
    }
    const shape = scenarioShape(input);
    const layout = generateLayout(shape);
    const configuration: ScenarioConfiguration = {
      version: 1,
      template: shape.template,
      ticks: shape.ticks,
      gridSize: SIMULATION_LIMITS.gridSize,
    };

    const row = await this.prisma.$transaction(async (tx) => {
      // Serialise creates per user so the scenario cap cannot be raced past.
      await tx.$queryRaw`SELECT 1 FROM "users" WHERE "id" = ${ownerId}::uuid FOR UPDATE`;
      const existing = await tx.simulationScenario.count({ where: { ownerId } });
      if (existing >= SIMULATION_LIMITS.maxScenariosPerUser) {
        throw new AppHttpException(
          HttpStatus.CONFLICT,
          ERROR_CODES.CONFLICT,
          `You can keep up to ${String(SIMULATION_LIMITS.maxScenariosPerUser)} scenarios. Delete one to make another.`,
        );
      }
      const created = await tx.simulationScenario.create({
        data: {
          ownerId,
          name: input.name,
          seed: shape.seed,
          configuration: configuration as unknown as Prisma.InputJsonValue,
          towers: {
            create: layout.towers.map((tower) => ({
              syntheticLabel: tower.label,
              syntheticCoordinates: { x: tower.x, y: tower.y },
              coverageRadius: tower.radius,
            })),
          },
          devices: {
            create: layout.devices.map((device) => ({
              syntheticLabel: device.label,
              syntheticCoordinates: {
                waypoints: device.waypoints.map((p) => ({ x: p.x, y: p.y })),
              },
            })),
          },
        },
        include: SCENARIO_INCLUDE,
      });
      await this.audit.record(
        {
          actorId: ownerId,
          action: 'SIMULATION_SCENARIO_CREATED',
          resourceType: 'SimulationScenario',
          resourceId: created.id,
          outcome: 'SUCCESS',
          requestId: meta.requestId,
        },
        tx,
      );
      return created;
    });
    return this.toDto(row);
  }

  async remove(ownerId: string, id: string, meta: RequestMeta): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const deleted = await tx.simulationScenario.deleteMany({ where: { id, ownerId } });
      if (deleted.count === 0) {
        throw notFound();
      }
      await this.audit.record(
        {
          actorId: ownerId,
          action: 'SIMULATION_SCENARIO_DELETED',
          resourceType: 'SimulationScenario',
          resourceId: id,
          outcome: 'SUCCESS',
          requestId: meta.requestId,
        },
        tx,
      );
    });
  }
}
