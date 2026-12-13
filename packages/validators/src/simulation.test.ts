import { SIMULATION_LIMITS } from '@tracegh/constants';
import { describe, expect, it } from 'vitest';
import {
  createScenarioSchema,
  estimateFor,
  frameAt,
  generateLayout,
  isSafeScenarioName,
  scenarioShape,
  seededRandom,
  truePositionAt,
} from './simulation.js';

const DENSE = scenarioShape({ name: 'Dense', template: 'DENSE_URBAN', seed: 1042 });

describe('scenario validation', () => {
  it('accepts template names and fills template defaults', () => {
    const parsed = createScenarioSchema.parse({
      name: ' Dense urban grid ',
      template: 'DENSE_URBAN',
      seed: 1042,
    });
    expect(parsed.name).toBe('Dense urban grid');
    expect(scenarioShape(parsed)).toEqual({
      template: 'DENSE_URBAN',
      seed: 1042,
      towerCount: 5,
      deviceCount: 4,
      ticks: 120,
    });
  });

  it('rejects names with phone numbers or symbols', () => {
    expect(isSafeScenarioName('Test 054 123 4567')).toBe(false);
    expect(isSafeScenarioName('Test 0541234567')).toBe(false);
    expect(isSafeScenarioName('Call +233')).toBe(false);
    expect(isSafeScenarioName('Route 66 v2')).toBe(true);
    expect(
      createScenarioSchema.safeParse({ name: 'Grid 0244123456', template: 'RURAL_SPARSE', seed: 1 })
        .success,
    ).toBe(false);
  });

  it('caps size, seed and ticks', () => {
    const base = { name: 'Big', template: 'DENSE_URBAN', seed: 1 };
    expect(createScenarioSchema.safeParse({ ...base, towerCount: 21 }).success).toBe(false);
    expect(createScenarioSchema.safeParse({ ...base, deviceCount: 21 }).success).toBe(false);
    expect(createScenarioSchema.safeParse({ ...base, ticks: 601 }).success).toBe(false);
    expect(createScenarioSchema.safeParse({ ...base, seed: -1 }).success).toBe(false);
    expect(createScenarioSchema.safeParse({ ...base, seed: 1.5 }).success).toBe(false);
    expect(createScenarioSchema.safeParse({ ...base, template: 'REAL_NETWORK' }).success).toBe(
      false,
    );
  });
});

describe('seeded generation', () => {
  it('is deterministic for a seed and differs between seeds', () => {
    expect(generateLayout(DENSE)).toEqual(generateLayout(DENSE));
    expect(generateLayout({ ...DENSE, seed: 1043 })).not.toEqual(generateLayout(DENSE));
    const a = seededRandom(7);
    const b = seededRandom(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it('labels and bounds every fictional object on the unitless grid', () => {
    for (const template of ['DENSE_URBAN', 'HIGHWAY_CORRIDOR', 'RURAL_SPARSE'] as const) {
      const layout = generateLayout({
        template,
        seed: 99,
        towerCount: 20,
        deviceCount: 20,
        ticks: 120,
      });
      expect(layout.towers).toHaveLength(20);
      expect(layout.devices).toHaveLength(20);
      expect(layout.towers[0]?.label).toBe('T-01');
      expect(layout.towers[19]?.label).toBe('T-20');
      expect(layout.devices[19]?.label).toBe('SIM-T');
      const points = [...layout.towers, ...layout.devices.flatMap((d) => d.waypoints)];
      for (const p of points) {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThanOrEqual(SIMULATION_LIMITS.gridSize);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeLessThanOrEqual(SIMULATION_LIMITS.gridSize);
        expect(Object.keys(p).some((k) => /lat|lng|lon/i.test(k))).toBe(false);
      }
      for (const t of layout.towers) {
        expect(t.radius).toBeGreaterThan(0);
      }
    }
  });
});

describe('frames', () => {
  const layout = generateLayout(DENSE);

  it('plays exactly the same run after a reset', () => {
    const firstRun = Array.from({ length: 121 }, (_, tick) => frameAt(layout, DENSE, tick));
    const secondRun = Array.from({ length: 121 }, (_, tick) => frameAt(layout, DENSE, tick));
    expect(secondRun).toEqual(firstRun);
    expect(frameAt(layout, DENSE, 0).devices.every((d) => d.trail.length === 0)).toBe(true);
  });

  it('moves devices along their loop and clamps ticks', () => {
    const device = layout.devices[0];
    if (!device) throw new Error('no device');
    expect(truePositionAt(device, 0, 120)).toEqual(device.waypoints[0]);
    expect(truePositionAt(device, 120, 120)).toEqual(device.waypoints[0]);
    expect(truePositionAt(device, 30, 120)).not.toEqual(device.waypoints[0]);
    expect(frameAt(layout, DENSE, 999).tick).toBe(120);
    expect(frameAt(layout, DENSE, -5).tick).toBe(0);
    expect(frameAt(layout, DENSE, 42).devices[0]?.trail).toHaveLength(SIMULATION_LIMITS.trailTicks);
  });

  it('shrinks uncertainty as more towers are in range, and has none out of coverage', () => {
    const towers = [
      { label: 'T-01', x: 40, y: 50, radius: 20 },
      { label: 'T-02', x: 60, y: 50, radius: 20 },
      { label: 'T-03', x: 50, y: 65, radius: 20 },
    ];
    const zero = { x: 0, y: 0 };
    const one = estimateFor({ x: 30, y: 50 }, towers, zero);
    const two = estimateFor({ x: 50, y: 42 }, towers, zero);
    const three = estimateFor({ x: 50, y: 52 }, towers, zero);
    expect(one.towersInRange).toEqual(['T-01']);
    expect(two.towersInRange).toEqual(['T-01', 'T-02']);
    expect(three.towersInRange).toEqual(['T-01', 'T-02', 'T-03']);
    expect(one.estimate?.rx).toBeGreaterThan(two.estimate?.rx ?? Infinity);
    expect(two.estimate?.rx).toBeGreaterThan(three.estimate?.rx ?? Infinity);
    expect(two.estimate?.ry).toBeLessThan(two.estimate?.rx ?? 0);
    expect(estimateFor({ x: 95, y: 5 }, towers, zero)).toEqual({
      servingTower: null,
      towersInRange: [],
      estimate: null,
    });
  });
});
