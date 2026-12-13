/**
 * Synthetic telecom lab: scenario validation, seeded layout generation and the per-tick
 * frame model. Pure and deterministic, shared by the API (which stores the generated
 * layout) and the browser (which plays it back locally). No I/O, no clocks, no randomness
 * except the seeded generator below, and no real-world data: positions are unitless grid
 * units in [0, gridSize], never latitude or longitude.
 */
import {
  SIMULATION_LIMITS,
  SIMULATION_TEMPLATE_CODES,
  SIMULATION_TEMPLATES,
  type SimulationTemplate,
} from '@tracegh/constants';
import { z } from 'zod';
import { containsPhoneNumber } from './sharing.js';

export interface GridPoint {
  x: number;
  y: number;
}

export interface SyntheticTower extends GridPoint {
  label: string;
  /** Illustrative coverage radius in grid units. */
  radius: number;
}

export interface SyntheticDevice {
  label: string;
  /** Closed loop the device walks once over the scenario's ticks. */
  waypoints: GridPoint[];
}

export interface SyntheticLayout {
  towers: SyntheticTower[];
  devices: SyntheticDevice[];
}

export interface ScenarioShape {
  template: SimulationTemplate;
  seed: number;
  towerCount: number;
  deviceCount: number;
  ticks: number;
}

/** Letters, numbers and spaces only; no phone numbers. */
export function isSafeScenarioName(name: string): boolean {
  return (
    name.length >= 1 &&
    name.length <= SIMULATION_LIMITS.nameMaxLength &&
    /^[A-Za-z0-9 ]+$/.test(name) &&
    !containsPhoneNumber(name)
  );
}

export const createScenarioSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(SIMULATION_LIMITS.nameMaxLength)
    .regex(/^[A-Za-z0-9 ]+$/, 'Use letters, numbers and spaces only')
    .refine((name) => !containsPhoneNumber(name), 'Names cannot contain phone numbers'),
  template: z.enum(SIMULATION_TEMPLATE_CODES as [SimulationTemplate, ...SimulationTemplate[]]),
  seed: z.number().int().min(0).max(SIMULATION_LIMITS.seedMax),
  towerCount: z.number().int().min(1).max(SIMULATION_LIMITS.maxTowers).optional(),
  deviceCount: z.number().int().min(1).max(SIMULATION_LIMITS.maxDevices).optional(),
  ticks: z
    .number()
    .int()
    .min(SIMULATION_LIMITS.minTicks)
    .max(SIMULATION_LIMITS.maxTicks)
    .optional(),
});
export type CreateScenarioInput = z.infer<typeof createScenarioSchema>;

/** Fills template defaults for counts and ticks. */
export function scenarioShape(input: CreateScenarioInput): ScenarioShape {
  const template = SIMULATION_TEMPLATES[input.template];
  return {
    template: input.template,
    seed: input.seed,
    towerCount: input.towerCount ?? template.towers,
    deviceCount: input.deviceCount ?? template.devices,
    ticks: input.ticks ?? template.ticks,
  };
}

/** mulberry32: small, fast, fully deterministic 32-bit generator. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (value: number): number => Math.round(value * 100) / 100;
const clampToGrid = (value: number): number =>
  Math.min(SIMULATION_LIMITS.gridSize, Math.max(0, value));

export function towerLabel(index: number): string {
  return `T-${String(index + 1).padStart(2, '0')}`;
}

export function deviceLabel(index: number): string {
  return `SIM-${String.fromCharCode(65 + index)}`;
}

/**
 * Generates the fictional towers and device paths for a template and seed. The same shape
 * always produces exactly the same layout.
 */
export function generateLayout(shape: ScenarioShape): SyntheticLayout {
  const random = seededRandom(shape.seed);
  const between = (min: number, max: number): number => min + random() * (max - min);
  const point = (min: number, max: number): GridPoint => ({
    x: round(between(min, max)),
    y: round(between(min, max)),
  });

  const towers: SyntheticTower[] = [];
  for (let i = 0; i < shape.towerCount; i += 1) {
    let position: GridPoint;
    let radius: number;
    if (shape.template === 'DENSE_URBAN') {
      position = point(25, 75);
      radius = between(16, 22);
    } else if (shape.template === 'HIGHWAY_CORRIDOR') {
      const step = 80 / Math.max(1, shape.towerCount);
      position = { x: round(10 + step * (i + 0.5) + between(-3, 3)), y: round(between(44, 56)) };
      radius = between(step * 0.7, step * 0.9 + 4);
    } else {
      position = point(10, 90);
      radius = between(22, 30);
    }
    towers.push({
      label: towerLabel(i),
      x: clampToGrid(position.x),
      y: clampToGrid(position.y),
      radius: round(radius),
    });
  }

  const devices: SyntheticDevice[] = [];
  for (let i = 0; i < shape.deviceCount; i += 1) {
    let waypoints: GridPoint[];
    if (shape.template === 'HIGHWAY_CORRIDOR') {
      const lane = between(46, 54);
      waypoints = [
        { x: round(between(4, 10)), y: round(lane) },
        { x: round(between(90, 96)), y: round(lane + between(-2, 2)) },
      ];
    } else {
      const spread: [number, number] = shape.template === 'DENSE_URBAN' ? [22, 78] : [8, 92];
      waypoints = [point(...spread), point(...spread), point(...spread), point(...spread)];
    }
    devices.push({
      label: deviceLabel(i),
      waypoints: waypoints.map((p) => ({ x: clampToGrid(p.x), y: clampToGrid(p.y) })),
    });
  }

  return { towers, devices };
}

const distance = (a: GridPoint, b: GridPoint): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Where a device truly is at a tick: it walks its closed loop once over `ticks`. */
export function truePositionAt(device: SyntheticDevice, tick: number, ticks: number): GridPoint {
  const points = device.waypoints;
  const first = points[0];
  if (!first) {
    return { x: 0, y: 0 };
  }
  const loop = [...points, first];
  const legs = loop.slice(1).map((p, i) => distance(loop[i] ?? first, p));
  const total = legs.reduce((sum, leg) => sum + leg, 0);
  if (total === 0) {
    return { ...first };
  }
  const fraction = (((tick % ticks) + ticks) % ticks) / ticks;
  let remaining = fraction * total;
  for (let i = 0; i < legs.length; i += 1) {
    const leg = legs[i] ?? 0;
    const from = loop[i] ?? first;
    const to = loop[i + 1] ?? first;
    if (remaining <= leg && leg > 0) {
      const t = remaining / leg;
      return { x: round(from.x + (to.x - from.x) * t), y: round(from.y + (to.y - from.y) * t) };
    }
    remaining -= leg;
  }
  return { ...first };
}

export interface DeviceEstimate extends GridPoint {
  /** Semi-axes of the illustrative uncertainty ellipse, in grid units. */
  rx: number;
  ry: number;
  rotationDeg: number;
}

export interface DeviceFrame {
  label: string;
  truePosition: GridPoint;
  servingTower: string | null;
  towersInRange: string[];
  /** Null when no fictional tower covers the device. */
  estimate: DeviceEstimate | null;
  trail: GridPoint[];
}

export interface SimulationFrame {
  tick: number;
  ticks: number;
  devices: DeviceFrame[];
}

/** Deterministic noise in [-1, 1] for a seed, tick and device. */
function jitter(seed: number, tick: number, index: number, axis: number): number {
  const random = seededRandom(
    (seed ^ Math.imul(tick + 1, 0x9e3779b1) ^ Math.imul(index + 1, 0x85ebca6b) ^ axis) >>> 0,
  );
  return random() * 2 - 1;
}

/**
 * The illustrative estimate a network could make from which fictional towers are in range:
 * a weighted centre of those towers with an uncertainty ellipse that shrinks as more towers
 * cover the device. This explains why positioning is approximate; it is not a real model.
 */
export function estimateFor(
  truePosition: GridPoint,
  towers: SyntheticTower[],
  noise: GridPoint,
): Pick<DeviceFrame, 'servingTower' | 'towersInRange' | 'estimate'> {
  const inRange = towers
    .map((tower) => ({ tower, d: distance(tower, truePosition) }))
    .filter(({ tower, d }) => d <= tower.radius)
    .sort((a, b) => a.d - b.d);
  const serving = inRange[0];
  if (!serving) {
    return { servingTower: null, towersInRange: [], estimate: null };
  }
  const meanRadius = inRange.reduce((sum, { tower }) => sum + tower.radius, 0) / inRange.length;
  const factor = inRange.length === 1 ? 0.6 : inRange.length === 2 ? 0.35 : 0.2;
  const r = meanRadius * factor;
  let weightSum = 0;
  let cx = 0;
  let cy = 0;
  for (const { tower, d } of inRange) {
    const weight = 1 / Math.max(d, 1);
    weightSum += weight;
    cx += tower.x * weight;
    cy += tower.y * weight;
  }
  // Pull the centre towards the device a little so the ellipse usually contains it.
  const centre = {
    x: (cx / weightSum) * 0.4 + truePosition.x * 0.6 + noise.x * r * 0.3,
    y: (cy / weightSum) * 0.4 + truePosition.y * 0.6 + noise.y * r * 0.3,
  };
  const rx = r;
  let ry = r;
  let rotationDeg = 0;
  const second = inRange[1];
  if (inRange.length === 2 && second) {
    // Two towers fix the position well along their baseline, poorly across it.
    ry = r * 0.55;
    rotationDeg =
      (Math.atan2(second.tower.y - serving.tower.y, second.tower.x - serving.tower.x) * 180) /
        Math.PI +
      90;
  }
  return {
    servingTower: serving.tower.label,
    towersInRange: inRange.map(({ tower }) => tower.label).sort(),
    estimate: {
      x: round(clampToGrid(centre.x)),
      y: round(clampToGrid(centre.y)),
      rx: round(rx),
      ry: round(ry),
      rotationDeg: round(((rotationDeg % 180) + 180) % 180),
    },
  };
}

/** Everything the lab draws at one tick. Pure: same inputs, same frame. */
export function frameAt(
  layout: SyntheticLayout,
  shape: Pick<ScenarioShape, 'seed' | 'ticks'>,
  tick: number,
  trailTicks: number = SIMULATION_LIMITS.trailTicks,
): SimulationFrame {
  const bounded = Math.min(Math.max(0, Math.floor(tick)), shape.ticks);
  return {
    tick: bounded,
    ticks: shape.ticks,
    devices: layout.devices.map((device, index) => {
      const truePosition = truePositionAt(device, bounded, shape.ticks);
      const trail: GridPoint[] = [];
      for (let t = Math.max(0, bounded - trailTicks); t < bounded; t += 1) {
        trail.push(truePositionAt(device, t, shape.ticks));
      }
      return {
        label: device.label,
        truePosition,
        trail,
        ...estimateFor(truePosition, layout.towers, {
          x: jitter(shape.seed, bounded, index, 1),
          y: jitter(shape.seed, bounded, index, 2),
        }),
      };
    }),
  };
}
