import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { SIMULATION_LIMITS, SIMULATION_WATERMARK } from '@tracegh/constants';
import type { SimulationScenarioDto } from '@tracegh/types';
import { generateLayout, scenarioShape } from '@tracegh/validators';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import {
  integrationApp,
  PASSWORD,
  prismaOf,
  TestClient,
  uniqueEmail,
} from './integration/test-client.js';
import { TEST_APP_ORIGIN } from './create-test-app.js';

interface Account {
  client: TestClient;
  id: string;
}

const DENSE = { name: 'Dense urban grid', template: 'DENSE_URBAN', seed: 1042 } as const;

describe('synthetic telecom lab (integration)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;

  async function account(role: 'USER' | 'ADMIN' = 'USER'): Promise<Account> {
    const client = await TestClient.create(app);
    const { id } = await client.register(uniqueEmail('lab'));
    if (role !== 'USER') {
      await prisma.user.update({ where: { id }, data: { role } });
    }
    return { client, id };
  }

  async function create(owner: Account, body: object = DENSE): Promise<SimulationScenarioDto> {
    const res = await owner.client.post('/v1/simulation/scenarios', body);
    expect(res.status).toBe(201);
    return res.body.data as SimulationScenarioDto;
  }

  beforeAll(async () => {
    app = await integrationApp();
    prisma = prismaOf(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it('requires sign-in and CSRF', async () => {
    const anonymous = await TestClient.create(app);
    expect((await anonymous.get('/v1/simulation/scenarios')).status).toBe(401);
    const owner = await account();
    const res = await owner.client.agent
      .post('/v1/simulation/scenarios')
      .set('Origin', TEST_APP_ORIGIN)
      .send(DENSE);
    expect(res.status).toBe(403);
  });

  it('creates a labelled synthetic scenario on the grid from the template', async () => {
    const owner = await account();
    const scenario = await create(owner);
    expect(scenario).toMatchObject({
      name: 'Dense urban grid',
      template: 'DENSE_URBAN',
      seed: 1042,
      towerCount: 5,
      deviceCount: 4,
      ticks: 120,
      synthetic: true,
      watermark: SIMULATION_WATERMARK,
      gridSize: SIMULATION_LIMITS.gridSize,
    });
    expect(scenario.towers.map((t) => t.label)).toEqual(['T-01', 'T-02', 'T-03', 'T-04', 'T-05']);
    expect(scenario.devices.map((d) => d.label)).toEqual(['SIM-A', 'SIM-B', 'SIM-C', 'SIM-D']);
    expect(JSON.stringify(scenario)).not.toMatch(/"(lat|lng|lon|latitude|longitude)"/i);

    const list = await owner.client.get('/v1/simulation/scenarios');
    expect(list.status).toBe(200);
    expect(list.body.meta).toEqual({ limit: 10, remaining: 9 });
    expect(list.body.data[0]).toMatchObject({ id: scenario.id, synthetic: true, towerCount: 5 });

    const audit = await prisma.auditLog.findFirst({
      where: { action: 'SIMULATION_SCENARIO_CREATED', resourceId: scenario.id },
    });
    expect(audit?.actorId).toBe(owner.id);
  });

  it('is deterministic: the same seed reproduces the same layout, and reading it back matches', async () => {
    const owner = await account();
    const first = await create(owner);
    const second = await create(owner, { ...DENSE, name: 'Dense again' });
    expect(second.towers).toEqual(first.towers);
    expect(second.devices).toEqual(first.devices);
    const other = await create(owner, { ...DENSE, name: 'Other seed', seed: 1043 });
    expect(other.towers).not.toEqual(first.towers);

    const expected = generateLayout(scenarioShape(DENSE));
    expect(first.towers).toEqual(expected.towers);
    expect(first.devices).toEqual(expected.devices);

    const read = await owner.client.get(`/v1/simulation/scenarios/${first.id}`);
    expect(read.status).toBe(200);
    expect(read.body.data).toEqual(first);
  });

  it('rejects phone numbers, symbols, unknown templates and oversize scenarios', async () => {
    const owner = await account();
    const cases: object[] = [
      { ...DENSE, name: 'Grid 054 123 4567' },
      { ...DENSE, name: 'Grid +233541234567' },
      { ...DENSE, name: '<script>' },
      { ...DENSE, template: 'REAL_NETWORK' },
      { ...DENSE, towerCount: 21 },
      { ...DENSE, deviceCount: 21 },
      { ...DENSE, ticks: 601 },
      { ...DENSE, seed: -1 },
      { ...DENSE, msisdn: '+233541234567' },
    ];
    for (const body of cases) {
      const res = await owner.client.post('/v1/simulation/scenarios', body);
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    expect(await prisma.simulationScenario.count({ where: { ownerId: owner.id } })).toBe(0);

    const max = await create(owner, {
      ...DENSE,
      name: 'Max size',
      towerCount: 20,
      deviceCount: 20,
    });
    expect(max.towers).toHaveLength(20);
    expect(max.devices).toHaveLength(20);
  });

  it('caps each user at 10 scenarios, also under concurrent creates', async () => {
    const owner = await account();
    const results = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        owner.client.post('/v1/simulation/scenarios', { ...DENSE, name: `Run ${String(i)}` }),
      ),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(10);
    expect(results.filter((r) => r.status === 409)).toHaveLength(2);
    expect(await prisma.simulationScenario.count({ where: { ownerId: owner.id } })).toBe(10);
    const list = await owner.client.get('/v1/simulation/scenarios');
    expect(list.body.meta).toEqual({ limit: 10, remaining: 0 });
  });

  it('keeps scenarios private to their owner, including from admins', async () => {
    const owner = await account();
    const scenario = await create(owner);
    for (const other of [await account(), await account('ADMIN')]) {
      expect((await other.client.get(`/v1/simulation/scenarios/${scenario.id}`)).status).toBe(404);
      expect((await other.client.delete(`/v1/simulation/scenarios/${scenario.id}`)).status).toBe(
        404,
      );
      const list = await other.client.get('/v1/simulation/scenarios');
      expect(list.body.data).toEqual([]);
    }
    expect(await prisma.simulationScenario.count({ where: { id: scenario.id } })).toBe(1);
  });

  it('deletes a scenario with its towers and devices', async () => {
    const owner = await account();
    const scenario = await create(owner);
    const res = await owner.client.delete(`/v1/simulation/scenarios/${scenario.id}`);
    expect(res.status).toBe(204);
    expect((await owner.client.get(`/v1/simulation/scenarios/${scenario.id}`)).status).toBe(404);
    expect(await prisma.simulatedTower.count({ where: { scenarioId: scenario.id } })).toBe(0);
    expect(await prisma.simulatedDevice.count({ where: { scenarioId: scenario.id } })).toBe(0);
    expect(
      await prisma.auditLog.count({
        where: { action: 'SIMULATION_SCENARIO_DELETED', resourceId: scenario.id },
      }),
    ).toBe(1);
  });

  it('is isolated from live records', async () => {
    const owner = await account();
    const before = await Promise.all([
      prisma.registeredDevice.count({ where: { ownerId: owner.id } }),
      prisma.trackingSession.count({ where: { ownerId: owner.id } }),
      prisma.notification.count({ where: { userId: owner.id } }),
      prisma.fraudReport.count({ where: { reporterId: owner.id } }),
      prisma.lookupHistory.count({ where: { userId: owner.id } }),
    ]);
    const scenario = await create(owner);
    await owner.client.get(`/v1/simulation/scenarios/${scenario.id}`);
    const after = await Promise.all([
      prisma.registeredDevice.count({ where: { ownerId: owner.id } }),
      prisma.trackingSession.count({ where: { ownerId: owner.id } }),
      prisma.notification.count({ where: { userId: owner.id } }),
      prisma.fraudReport.count({ where: { reporterId: owner.id } }),
      prisma.lookupHistory.count({ where: { userId: owner.id } }),
    ]);
    expect(after).toEqual(before);
    expect(after).toEqual([0, 0, 0, 0, 0]);

    // Simulation tables reference only their scenario (and the scenario only its owner).
    const foreignKeys = await prisma.$queryRaw<{ table: string; target: string }[]>`
      SELECT tc.table_name AS "table", ccu.table_name AS "target"
      FROM information_schema.table_constraints tc
      JOIN information_schema.constraint_column_usage ccu ON tc.constraint_name = ccu.constraint_name
      WHERE tc.constraint_type = 'FOREIGN KEY'
        AND tc.table_name IN ('simulation_scenarios', 'simulated_towers', 'simulated_devices')
      ORDER BY 1, 2`;
    expect(foreignKeys).toEqual([
      { table: 'simulated_devices', target: 'simulation_scenarios' },
      { table: 'simulated_towers', target: 'simulation_scenarios' },
      { table: 'simulation_scenarios', target: 'users' },
    ]);
  });

  it('makes no external calls and imports no live-data modules', () => {
    const dir = join(import.meta.dirname, '..', 'src', 'simulation');
    const files = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) =>
      f.endsWith('.ts'),
    );
    const engine = readFileSync(
      join(import.meta.dirname, '..', '..', '..', 'packages', 'validators', 'src', 'simulation.ts'),
      'utf8',
    );
    const sources = [...files.map((f) => readFileSync(join(dir, f), 'utf8')), engine];
    for (const source of sources) {
      expect(source).not.toMatch(/\bfetch\(|node:https?|node:net|node:dgram|axios|socket\.io/);
      expect(source).not.toMatch(
        /from '\.\.\/(sharing|numbers|reports|lost-devices|notifications)\//,
      );
    }
  });

  it('enforces grid-only data in the database', async () => {
    const owner = await account();
    const scenario = await create(owner);
    await expect(
      prisma.simulatedTower.create({
        data: {
          scenarioId: scenario.id,
          syntheticLabel: 'T-99',
          syntheticCoordinates: { x: 10, y: 10, lat: 5.6, lng: -0.18 },
          coverageRadius: 10,
        },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.simulatedTower.create({
        data: {
          scenarioId: scenario.id,
          syntheticLabel: 'Accra Central',
          syntheticCoordinates: { x: 10, y: 10 },
          coverageRadius: 10,
        },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.simulationScenario.update({
        where: { id: scenario.id },
        data: { name: '0541234567!' },
      }),
    ).rejects.toThrow();
  });

  it('includes scenarios in the account export', async () => {
    const owner = await account();
    const scenario = await create(owner);
    const exported = await owner.client.post('/v1/me/export', { password: PASSWORD });
    expect(exported.status).toBe(200);
    expect(exported.body.data.simulationScenarios).toEqual([
      expect.objectContaining({ id: scenario.id, name: 'Dense urban grid', seed: 1042 }),
    ]);
  });
});
