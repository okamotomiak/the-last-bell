/** A road behind the bell, outside the construction strip, carries the column.
 * Progress is a pure function of simulation time, including in a replay. */
import { plan, row, shoulders, type Put, type PutUnit } from './layout.ts';
import type { Box, Scenario } from './model.ts';

export const ACT_ONE = ['edrun-postern', 'edrun-mill', 'edrun-fields', 'edrun-ford'] as const;
export const ABBEY = 'edrun-abbey';
export const ACT_TWO = ['edrun-wolf', 'edrun-stair', 'edrun-moor', 'edrun-bridge'] as const;
export const ACT_THREE = ['edrun-ash', 'edrun-camp', 'edrun-gates', 'edrun-tower'] as const;
export const story: string[] = [...ACT_ONE, ...ACT_TWO, ...ACT_THREE];
export const routes: string[] = [...ACT_ONE, ABBEY, ...ACT_TWO, ...ACT_THREE];
export const sites = [...routes, 'edrun-hold', 'edrun-forge'];
export const orderOf = (slot: number) => story.indexOf(sites[slot - 1]) + 1;
export const slotOf = (order: number) => routes.indexOf(story[order - 1]) + 1;
export const required = (slot: number) => (slot === 5 ? 2 : slot === 14 ? 6 : slot === 15 ? 9 : orderOf(slot) - 1);
export const actOf = (slot: number) =>
  slot === 5 ? 1 : slot === 14 ? 2 : slot === 15 ? 3 : Math.ceil(orderOf(slot) / 4);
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
  if (s.id === ACT_TWO[3]) return 'The bridge stands';
  if (s.id === ACT_THREE[2]) return 'Both bells held';
  if (s.id === ACT_THREE[3]) return 'The Old Bell is ready to ring';
  return s.id === ABBEY
    ? 'The monks are safe'
    : s.id === ACT_ONE[3]
      ? 'The column crossed the Greywater'
      : 'The last cart is through';
}
/** Open fields build edge to edge, so a wall can close them (defenders need posts). */
const wide = { build: { x0: -10, x1: 10, z0: -4.7, z1: 3 } };
const rock = (x: number, z: number, width: number, length: number, height: number): Box => ({
  c: [x, height / 2, z],
  h: [width / 2, height / 2, length / 2],
});
type Yard = Pick<
  Scenario,
  | 'id'
  | 'name'
  | 'lesson'
  | 'brief'
  | 'seed'
  | 'budget'
  | 'duration'
  | 'groups'
  | 'terrain'
  | 'allowed'
  | 'weather'
  | 'convoy'
> &
  Partial<Scenario>;
function mission(data: Yard, pieces: Put[], people: PutUnit[] = []): Scenario {
  const s: Scenario = {
    version: 1,
    thrift: 0,
    stoneSupply: 22,
    objective: true,
    posts: true,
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
    budget: 115,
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
    budget: 160,
    duration: 38,
    convoy: 5,
    allowed: stone,
    stoneSupply: 12,
    terrain: [rock(-3.14, -1.51, 2.4, 2.56, 2.88), rock(3.14, -1.51, 2.4, 2.56, 2.88)].map((t) => ({ ...t, as: 'tower' as const })),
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
    budget: 360,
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
    ...wide,
    lesson: 'Outlast the volleys',
    brief:
      'Hold the bell for 48 seconds. Seven carts must reach the far bank. Spread out your archers and keep a second line behind the first. The catapult can hit its own men.',
    seed: 1203,
    budget: 465,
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
      { t: 5, count: 1, type: 'shield' },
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
  [...row('stone', 5, -1.86, 0.93, -0.48), ['stone', 0, -4.1], ['stone', 0, -4.1]],
  [['guard', 0, -4.1]],
);
const abbey = mission(
  {
    id: ABBEY,
    name: 'Hearth Abbey',
    lesson: 'Shelter the brothers',
    brief:
      'Three carts carry the monks to safety. Mardek’s soldiers will try both paths around the rock. Cover both with archers. Hold for 32 seconds to earn one hero point.',
    seed: 1403,
    budget: 180,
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
  [['stone', 2.7, -1.43], ['stone', 2.7, -1.43]],
  [['guard', 2.7, -1.43]],
);
// These IDs are append-only. Save slot 5 has always meant Hearth Abbey.
const arsenal: Scenario['allowed'] = [...stone, 'block', 'caltrops', 'pit', 'snare', 'ballista', 'rocks', 'logroll'];
const garrison: Scenario['units'] = ['guard', 'archer', 'mason', 'crossbow', 'knight'];
const cliffs = (width: number, y: number) =>
  [-1, 1].map((i) => rock((i * (10 + width)) / 2, -0.35, 10 - width, 6.2, y));
function defense(
  index: number,
  name: string,
  lesson: string,
  brief: string,
  budget: number,
  duration: number,
  convoy: number,
  weather: Scenario['weather'],
  terrain: Box[],
  waves: [number, number, NonNullable<Scenario['groups'][number]['type']>][],
  pieces: Put[],
  people: PutUnit[] = [],
  config: Partial<Scenario> = {},
) {
  return mission(
    {
      id: story[index - 1],
      roadOrders: true,
      name,
      lesson,
      brief,
      seed: 7503 + 193 * index,
      budget,
      duration,
      convoy,
      weather,
      terrain,
      allowed: arsenal,
      units: garrison,
      groups: waves.map(([t, count, type]) => ({ t, count, type })),
      ...config,
    },
    pieces,
    people,
  );
}
const forest = defense(
  5,
  'The Wolf Road',
  'Keep the torches burning',
  'Wargs leap low barriers in the dark. The torches mark the narrow road. Use snares on the approach and guards behind the first wall.',
  405,
  44,
  6,
  { sky: 'night', wind: [1.2, -0.6], rain: 0 },
  cliffs(5.42, 1.38),
  [
    [0, 3, 'warg'],
    [6, 4, 'orc'],
    [12, 4, 'warg'],
    [19, 5, 'orc'],
    [25, 4, 'warg'],
    [29, 3, 'orc'],
  ],
  [
    ['post', -2.73, -0.8],
    ['post', 2.73, -0.8],
    ['snare', 0, 1.85],
  ],
);
const stair = defense(
  6,
  'Stair Village',
  'Hold the foot of the cliff',
  'The village can see you from the terraces. Cover both approaches. At the second horn the villagers lower their stair and send archers.',
  410,
  48,
  6,
  { sky: 'dawn', wind: [1.7, 0.2], rain: 0 },
  [rock(-4.7, -0.3, 3.2, 5.5, 2.4), rock(4.7, -0.3, 3.2, 5.5, 1.8)],
  [
    [0, 4, 'orc'],
    [6, 4, 'warg'],
    [11, 5, 'orc'],
    [19, 5, 'orc'],
    [25, 5, 'warg'],
    [31, 7, 'orc'],
    [35, 3, 'warg'],
  ],
  [['gate', 0, -0.94]],
  [],
  wide,
);
const moor = defense(
  7,
  'Sodden Moor',
  'Build a second line',
  'The front earthwork will sink halfway through the storm. There’s no fire in this rain. Put a mason behind the stones and leave room for a second defense.',
  560,
  52,
  7,
  { sky: 'storm', wind: [4, 0.64], rain: 1 },
  [rock(-5.5, -1.1, 1.72, 2.44, 1.15), rock(5.5, -1.1, 1.72, 2.44, 1.15)],
  [
    [0, 3, 'orc'],
    [4, 4, 'warg'],
    [12, 5, 'orc'],
    [19, 5, 'orc'],
    [26, 4, 'warg'],
    [30, 7, 'orc'],
    [37, 5, 'warg'],
  ],
  row('stone', 5, -1.84, 0.92, 1.12),
  [],
  wide,
);
const bridge = defense(
  8,
  'The Troll Bridge',
  'Survive Ungar’s crossing',
  'Two trolls can shatter a wall or sweep a whole rank aside. Spread your archers on the flanks and slow the wolves before they reach your guards.',
  405,
  57,
  7,
  { sky: 'dusk', wind: [3.5, -0.6], rain: 0 },
  cliffs(5.22, 1.78),
  [
    [0, 4, 'orc'],
    [5, 4, 'warg'],
    [10, 1, 'troll'],
    [16, 6, 'orc'],
    [23, 5, 'warg'],
    [29, 1, 'troll'],
    [32, 6, 'orc'],
    [39, 6, 'warg'],
  ],
  [
    ['gate', 0, -0.65],
    ['stone', 1.76, -0.65],
    ['stone', -1.76, -0.65],
  ],
  [],
  {
    moats: [
      { x0: -10, x1: -2.35, z0: 3.15, z1: 6.9 },
      { x0: 2.35, x1: 10, z0: 3.15, z1: 6.9 },
    ],
  },
);
const dead = (...counts: number[]): [number, number, 'zombie'][] => counts.map((c, i) => [i * 6, c, 'zombie']);
const ash = defense(
  9,
  'Ashen Village',
  'Bring the families inside',
  'Cover the villagers crossing from both houses. Get at least four of six to safety and guard the bell. The dead climb over each other at walls.',
  550,
  51,
  6,
  { sky: 'dusk', wind: [0.82, -0.12], rain: 0.23 },
  [rock(0, 1.9, 2.72, 2.05, 1.84)],
  dead(7, 8, 8, 10, 10, 12, 10),
  [
    ['caltrops', -2.17, 2],
    ['caltrops', 2.17, 2],
  ],
  [],
  wide,
);
const camp = defense(
  10,
  'Varen’s Camp',
  'Reinforce the north wall',
  'Varen’s guard holds the gate. The forward palisade cannot last. Reinforce it from inside before the dead reach the bell.',
  460,
  54,
  6,
  { sky: 'night', wind: [-1.52, 0.6], rain: 0 },
  cliffs(5.78, 1.37),
  dead(8, 9, 10, 11, 13, 12, 14, 10),
  [['gate', 0, 0.72], ...row('post', 4, -2.84, 0.43, 0.72), ...row('post', 4, 1.55, 0.43, 0.72)],
  [['guard', 0, -1.15]],
);
const gates = defense(
  11,
  'The Two Gates',
  'Neither bell can fall',
  'Keep watch at both bells. Losing either gate leaves a way through. Split your guards between west and east. Listen for the horns from the north.',
  575,
  58,
  7,
  { sky: 'dawn', wind: [-0.45, 0.3], rain: 0.14 },
  [rock(0, 0.47, 2.68, 6, 2.88)],
  dead(10, 10, 12, 14, 12, 12, 14, 14),
  [
    ['gate', -3.42, -0.65],
    ['gate', 3.42, -0.65],
  ],
  [],
  { ...wide, bell: [-3.42, 0, -6.2], watchBell: [3.42, 0, -6.2] },
);
const tower = defense(
  12,
  'The Last Bell',
  'Hold until both brothers can ring',
  'Keep the tower stair clear. Varen stands beside you. When the Old Bell rises the dead rush the stair. Keep them away until the last cart is through.',
  385,
  64,
  8,
  { sky: 'night', wind: [2.74, 1.31], rain: 0.48 },
  cliffs(4.78, 2.03),
  dead(10, 11, 11, 13, 13, 14, 15, 16, 18),
  [
    ['gate', 0, 0.57],
    ['stone', -1.75, 0.57],
    ['stone', 1.75, 0.57],
  ],
  [['knight', 0, -1.25]],
);
// Defenders need posts, and a battle is won by its castle, not a crowd: at most about two more defenders than its castle needs.
// Raider archers pick off defenders who have no cover, so a castle needs timber shields (defenders need posts).
for (const [s, type, n] of [[fields, 'bowman', 2], [ford, 'bowman', 4], [forest, 'orcbow', 4], [stair, 'orcbow', 4], [moor, 'orcbow', 4], [bridge, 'orcbow', 4]] as const) {
  s.groups.push(...[3, 14, 25].map((t) => ({ t, count: n, type })));
  s.groups.sort((a, b) => a.t - b.t);
}
for (const [s, n] of [[postern, 3], [mill, 9], [fields, 10], [ford, 12], [abbey, 8], [forest, 11], [stair, 12], [moor, 14], [bridge, 11], [ash, 14], [camp, 11], [gates, 14], [tower, 11]] as const) s.crew = n;
export const CAMPAIGN: Record<string, Scenario> = Object.fromEntries(
  [postern, mill, fields, ford, abbey, forest, stair, moor, bridge, ash, camp, gates, tower].map((s) => [s.id, s]),
);
