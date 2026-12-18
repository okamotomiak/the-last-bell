/** A road behind the bell, outside the construction strip, carries the column.
 * Progress is a pure function of simulation time, including in a replay. */
import { plan, row, shoulders, type Put, type PutUnit } from './layout.ts';
import type { Box, Scenario } from './model.ts';

export const ACT_ONE = ['edrun-postern', 'edrun-mill', 'edrun-fields', 'edrun-ford'] as const;
export const ABBEY = 'edrun-abbey';
export const routes = [...ACT_ONE, ABBEY];
export const chapter = (id: string) => routes.indexOf(id) + 1;
export const roadZ = -8.75;
export const gateX = -6.4;
export function carts(s: Scenario, seconds: number) {
  const n = s.convoy ?? 0;
  if (!n) return { cleared: 0, wagons: [] };
  const time = Math.max(0, Math.min(s.duration, seconds));
  const interval = s.duration / n;
  const cleared = Math.min(n, Math.floor((time * n) / s.duration));
  const span = Math.min(15, interval * 2.75);
  const wagons = Array.from({ length: n }, (_, i) => {
    const f = (time - (i + 1) * interval) / span;
    const x = gateX - 1.12 - f * 16.5;
    return { x, visible: x < 9.25 && x > -9.45 };
  });
  return { cleared, wagons };
}
export function outcome(s: Scenario) {
  return s.id === ABBEY
    ? 'The monks are safe'
    : s.id === ACT_ONE[3]
      ? 'The column crossed the Greywater'
      : 'The last cart is through';
}
const rock = (x: number, z: number, width: number, length: number, height: number): Box => ({
  c: [x, height / 2, z],
  h: [width / 2, height / 2, length / 2],
});
type Yard = Pick<
  Scenario,
  'id' | 'name' | 'lesson' | 'brief' | 'seed' | 'budget' | 'duration' | 'groups' | 'terrain' | 'allowed' | 'weather' | 'convoy'
> &
  Partial<Scenario>;
function mission(data: Yard, pieces: Put[], people: PutUnit[] = []): Scenario {
  const s: Scenario = {
    version: 1,
    thrift: 0,
    stoneSupply: 22,
    objective: true,
    repel: false,
    yard: { x0: -10, x1: 10, z0: -10, z1: 12 },
    build: { x0: -6, x1: 6, z0: -4.7, z1: 3 },
    entry: { x0: -6, x1: 6, z0: 8, z1: 11 },
    bell: [0, 0, -6.2],
    ring: 1.7,
    markY: 1.1,
    impacts: [],
    units: ['guard', 'archer'],
    starter: null!,
    ...data,
  };
  s.starter = plan(s, pieces, 'rope', people);
  return s;
}
const wood: Scenario['allowed'] = ['post', 'beam', 'brace', 'gate', 'plank'];
const stone: Scenario['allowed'] = [...wood, 'stone', 'merlon', 'steps', 'stairs'];
const postern = mission(
  {
    id: ACT_ONE[0],
    name: 'The Postern Gate',
    lesson: 'Hold the wall road',
    brief:
      'The bell is through. Hold it for 30 seconds while four carts escape behind you. Close both gaps beside the gate with posts. Put a guard behind the gate in case it breaks.',
    seed: 617,
    budget: 86,
    duration: 30,
    convoy: 4,
    build: { x0: -3.45, x1: 3.45, z0: -4.6, z1: 1.8 },
    terrain: shoulders(3.45, 0.65, -7.25, 1.47),
    allowed: wood,
    units: ['guard'],
    groups: [
      { t: 0, count: 3 },
      { t: 7, count: 4 },
      { t: 15, count: 3 },
    ],
    weather: { sky: 'dusk', rain: 0, wind: [1.2, -0.2] },
  },
  [
    ['gate', 0, -1.5],
    ['post', -1.5, -1.5],
    ['post', 1.5, -1.5],
  ],
);
const mill = mission(
  {
    id: ACT_ONE[1],
    name: 'Millford Bridge',
    lesson: 'Cover the stone crossing',
    brief:
      'Five carts carry families out of Millford. Put archers on both stone towers and keep guards at the foot of the bridge. Hold the bell for 38 seconds.',
    seed: 734,
    budget: 94,
    duration: 38,
    convoy: 5,
    allowed: stone,
    stoneSupply: 12,
    terrain: [rock(-3.14, -1.51, 2.4, 2.56, 2.88), rock(3.14, -1.51, 2.4, 2.56, 2.88)],
    moats: [
      { x0: -10, x1: -1.65, z0: 0.4, z1: 4.6 },
      { x0: 1.65, x1: 10, z0: 0.4, z1: 4.6 },
    ],
    groups: [
      { t: 0, count: 4 },
      { t: 5, count: 2, type: 'shield' },
      { t: 9, count: 5 },
      { t: 16, count: 2, type: 'axeman' },
      { t: 20, count: 5 },
    ],
    weather: { sky: 'dawn', rain: 0, wind: [0.6, 0.5] },
  },
  [],
  [['archer', -3.14, -1.51]],
);
const fields = mission(
  {
    id: ACT_ONE[2],
    name: 'The Burning Fields',
    lesson: 'Stop the torch bearers',
    brief:
      'Six carts are on the road. Torch bearers can ignite oil and timber. Lay oil well ahead of your line. Leave room for archers behind the stone and hold for 42 seconds.',
    seed: 1151,
    budget: 122,
    duration: 42,
    convoy: 6,
    allowed: [...stone, 'caltrops', 'oil', 'pit'],
    terrain: [rock(-7.47, -2.15, 5.06, 7.8, 1.2), rock(7.47, -2.15, 5.06, 7.8, 1.2)],
    build: { x0: -4.94, x1: 4.94, z0: -4.9, z1: 5.1 },
    groups: [
      { t: 0, type: 'torch', count: 3 },
      { t: 1, count: 4 },
      { t: 8, count: 3, type: 'bowman' },
      { t: 9, count: 5 },
      { t: 17, count: 3, type: 'torch' },
      { t: 21, count: 4, type: 'axeman' },
      { t: 24, count: 5 },
    ],
    weather: { sky: 'dusk', rain: 0, wind: [4, -1.6] },
  },
  [...row('stone', 4, -1.4, 0.93, -1.26), ['oil', -0.25, 3.75]],
);
const ford = mission(
  {
    id: ACT_ONE[3],
    name: 'Greywater Ford',
    lesson: 'Outlast the volleys',
    brief:
      'Hold the bell for 48 seconds. Seven carts must reach the far bank. Spread out your archers and keep a second line behind the first. The catapult can hit its own men.',
    seed: 1203,
    budget: 148,
    duration: 48,
    convoy: 7,
    allowed: [...stone, 'block', 'caltrops', 'pit', 'oil', 'snare', 'ballista'],
    units: ['archer', 'guard', 'mason', 'crossbow'],
    terrain: [rock(-4.65, -3, 2.1, 2.52, 1.85), rock(4.65, -3, 2.1, 2.52, 1.85)],
    moats: [
      { x0: -10, x1: -3.5, z0: -1, z1: 3.7 },
      { x0: 3.5, x1: 10, z0: -1, z1: 3.7 },
    ],
    groups: [
      { t: 0, count: 6 },
      { t: 5, count: 2, type: 'shield' },
      { t: 9, count: 3, type: 'axeman' },
      { t: 11, count: 4 },
      { t: 17, count: 1, type: 'captain' },
      { t: 17, count: 6 },
      { t: 24, count: 4, type: 'bowman' },
      { t: 29, count: 5 },
    ],
    engines: [
      {
        id: 'catapult-1',
        type: 'catapult',
        x: 7.75,
        z: 9.4,
        shots: [
          { t: 7, target: [-0.8, 0.8, 0], mass: 190, flight: 1.42 },
          { t: 16, target: [1.23, 0.91, -0.18], mass: 202, flight: 1.36 },
          { t: 26, target: [-4.41, 2.24, -3], mass: 210, flight: 1.53 },
          { t: 36, target: [2.1, 0.8, -3.7], mass: 218, flight: 1.4 },
        ],
      },
    ],
    weather: { sky: 'storm', rain: 0.46, wind: [1.8, 0.1] },
  },
  [...row('stone', 5, -1.86, 0.93, -0.48)],
  [['guard', 0, -2.57]],
);
const abbey = mission(
  {
    id: ABBEY,
    name: 'Hearth Abbey',
    lesson: 'Shelter the brothers',
    brief:
      'Three carts carry the monks to safety. Mardek’s soldiers will try both paths around the rock. Cover both with archers. Hold for 32 seconds to earn one hero point.',
    seed: 1403,
    budget: 81,
    duration: 32,
    convoy: 3,
    allowed: [...wood, 'stone', 'snare'],
    terrain: [...shoulders(4.33, 1, -7, 1.16), rock(0, 0.5, 3.64, 3.28, 2.23)],
    groups: [
      { t: 0, count: 4 },
      { t: 7, count: 2, type: 'shield' },
      { t: 8, count: 4 },
      { t: 15, count: 3 },
      { t: 16, count: 2, type: 'axeman' },
    ],
    weather: { sky: 'day', rain: 0, wind: [0.4, 0.8] },
  },
  [],
  [['guard', 2.7, -1.43]],
);
export const CAMPAIGN: Record<string, Scenario> = Object.fromEntries([postern, mill, fields, ford, abbey].map((s) => [s.id, s]));
