/** A road behind the bell, outside the construction strip, carries the column.
 * Progress is a pure function of simulation time, including in a replay. */
import { plan, row, shoulders, type Put, type PutUnit } from './layout.ts';
import type { Box, Scenario } from './model.ts';

export const ACT_ONE = ['edrun-postern', 'edrun-mill', 'edrun-fields', 'edrun-keep', 'edrun-ford'] as const;
export const ABBEY = 'edrun-abbey';
export const ACT_TWO = ['edrun-wolf', 'edrun-stair', 'edrun-eyrie', 'edrun-moor', 'edrun-bridge'] as const;
export const ACT_THREE = ['edrun-harl', 'edrun-ash', 'edrun-camp', 'edrun-gates', 'edrun-tower'] as const;
export const story: string[] = [...ACT_ONE, ...ACT_TWO, ...ACT_THREE];
/** Defenses that arrived after the first twelve. They follow the two visits, so a slot never changes its meaning. */
const LATER = ['edrun-keep', 'edrun-eyrie', 'edrun-harl'];
/** Every stop. Its place here plus one is its slot, which saves, scripts, films and voices all count by. Append only. */
export const sites = [
  'edrun-postern', 'edrun-mill', 'edrun-fields', 'edrun-ford', ABBEY,
  'edrun-wolf', 'edrun-stair', 'edrun-moor', 'edrun-bridge',
  'edrun-ash', 'edrun-camp', 'edrun-gates', 'edrun-tower',
  'edrun-hold', 'edrun-forge', ...LATER,
];
/** The stops with a battle. */
export const routes: string[] = sites.filter((id) => id === ABBEY || story.includes(id));
export const HOLD = 14, FORGE = 15;
/** A visit has a scene and a reward, but no battle. */
export const visited = (slot: number) => slot === HOLD || slot === FORGE;
/** How many defenses each act has. An act ends when this many times its number are won. */
export const ACT = 5;
export const actEnds = (wins: number) => wins > 0 && wins % ACT === 0;
export const orderOf = (slot: number) => story.indexOf(sites[slot - 1]) + 1;
export const slotOf = (order: number) => sites.indexOf(story[order - 1]) + 1;
export const orderBy = (id: string) => story.indexOf(id) + 1;
export const required = (slot: number) =>
  slot === 5 ? orderBy('edrun-mill') : slot === HOLD ? orderBy('edrun-stair') : slot === FORGE ? orderBy('edrun-ash') : orderOf(slot) - 1;
export const actOf = (slot: number) => (slot === 5 ? 1 : slot === HOLD ? 2 : slot === FORGE ? 3 : Math.ceil(orderOf(slot) / ACT));
export const chapter = (id: string) => (routes.includes(id) ? sites.indexOf(id) + 1 : 0);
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
  if (s.id === ACT_TWO[4]) return 'The bridge stands';
  if (s.id === ACT_THREE[3]) return 'Both bells held';
  if (s.id === ACT_THREE[4]) return 'The Old Bell is ready to ring';
  return s.id === ABBEY
    ? 'The monks are safe'
    : s.id === ACT_ONE[4]
      ? 'The column crossed the Greywater'
      : 'The last cart is through';
}
/** Open fields build edge to edge, so a wall can close them (defenders need posts). */
const wide = { build: { x0: -10, x1: 10, z0: -4.7, z1: 3 } };
const rock = (x: number, z: number, width: number, length: number, height: number): Box => ({
  c: [x, height / 2, z],
  h: [width / 2, height / 2, length / 2],
});
/** The same, by its edges. from: how high it stands. */
const solid = (x0: number, x1: number, z0: number, z1: number, top: number, as?: Box['as'], from = 0, roof?: string): Box => ({
  c: [(x0 + x1) / 2, (from + top) / 2, (z0 + z1) / 2],
  h: [(x1 - x0) / 2, (top - from) / 2, (z1 - z0) / 2],
  ...(as && { as }),
  ...(roof && { roof }),
});
/** High ground that archers can be posted on without building anything. */
const perch = (...edges: [x0: number, x1: number, z0: number, z1: number, top: number]): Box => ({ ...solid(...edges), post: true });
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
      'Hold the bell for 30 seconds while four carts get away behind you. Posts will close the gaps beside the gate.',
    seed: 617,
    budget: 115,
    duration: 30,
    convoy: 4,
    build: { x0: -3.45, x1: 3.45, z0: -4.6, z1: 1.8 },
    terrain: [-1, 1].flatMap((i) => {
      const at = (a: number, b: number) => (i < 0 ? [-b, -a] : [a, b]) as [number, number];
      return [solid(...at(3.45, 5.65), -3, 0.65, 4.2, 'tower'), solid(...at(5.65, 10), -2.4, -0.4, 3, 'wall')];
    }),
    allowed: wood,
    units: ['guard'],
    groups: [
      { t: 0, count: 3 },
      { t: 7, count: 4 },
      { t: 15, count: 3 },
    ],
    weather: { sky: 'night', rain: 0, wind: [1.2, -0.2] },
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
      'Hold the bell for 38 seconds while the families leave Millford. Everyone who attacks has to cross one narrow bridge between two stone towers.',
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
      'Hold for 42 seconds while six carts cross the burning wheat. Torchbearers set wood on fire, and their bowmen shoot back.',
    seed: 1151,
    budget: 360,
    duration: 42,
    convoy: 6,
    allowed: [...stone, 'caltrops', 'oil', 'pit', 'sand'],
    terrain: [
      rock(-7.47, -2.15, 5.06, 7.8, 1.2),
      rock(7.47, -2.15, 5.06, 7.8, 1.2),
      // a barn splits the way in, and a field wall gives their bowmen somewhere to stand
      solid(-4.3, -1.5, 5.7, 7.5, 2.3, 'house', 0, '#8a7440'),
      solid(1.6, 4.9, 6.1, 6.5, 0.42),
    ],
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
const keep = mission(
  {
    id: ACT_ONE[3],
    name: 'Rook Keep',
    lesson: 'Hold a castle at night',
    brief:
      'Hold the old keep for 55 seconds. The moat guards the gate. On the left the wall has fallen, and that gap is dry ground: the ram and the siege tower will come for it.',
    seed: 1177,
    budget: 520,
    duration: 55,
    convoy: 6,
    allowed: [...stone, 'bridge', 'block', 'rocks', 'caltrops', 'pit', 'oil', 'sand'],
    stoneSupply: 30,
    units: ['archer', 'guard', 'mason'],
    terrain: [
      solid(-10, -7.9, -3.5, -1.5, 2.6, 'wall'),
      solid(-3.9, -1.5, -3.8, -1.2, 3.2, 'wall'),
      solid(1.5, 3.9, -3.8, -1.2, 3.2, 'wall'),
      solid(3.9, 10, -3.5, -1.5, 2.6, 'wall'),
    ],
    build: { x0: -7.8, x1: 10, z0: -4.7, z1: 3.85 },
    moats: [
      { x0: -3.9, x1: -1.3, z0: 1, z1: 4.4 },
      { x0: -1.3, x1: 1.3, z0: 1, z1: 3.6 },
      { x0: 1.3, x1: 10, z0: 1, z1: 4.4 },
    ],
    groups: [
      { t: 0, count: 5 },
      { t: 3, count: 2, type: 'ladder' },
      { t: 8, count: 2, type: 'shield' },
      { t: 10, count: 2, type: 'stealthGrappler' },
      { t: 16, count: 4 },
      { t: 24, count: 2, type: 'ladder' },
      { t: 26, count: 3, type: 'axeman' },
      { t: 34, count: 2, type: 'stealthGrappler' },
      { t: 36, count: 5 },
    ],
    engines: [
      { id: 'ram-1', type: 'ram', x: -5.9, z: 9.5, yaw: 180, t: 9 },
      { id: 'tower-1', type: 'tower', x: -5.6, z: 10.6, yaw: 180, t: 25 },
    ],
    weather: { sky: 'night', rain: 0, wind: [1, -0.4] },
  },
  [['bridge', 0, 2.3], ...row('post', 3, -7.4, 0.5, -2.4)],
  [['guard', 3.3, -2.6]],
);
const ford = mission(
  {
    id: ACT_ONE[4],
    name: 'Greywater Ford',
    ...wide,
    lesson: 'Outlast the volleys',
    brief:
      'Hold the bell for 48 seconds while seven carts cross. The river is shallow in the middle and along the left bank. A catapult is throwing at you, so nothing should depend on one wall.',
    seed: 1203,
    budget: 465,
    duration: 48,
    convoy: 7,
    allowed: [...stone, 'block', 'caltrops', 'pit', 'oil', 'snare', 'ballista', 'sand'],
    units: ['archer', 'guard', 'mason', 'crossbow'],
    terrain: [rock(-4.65, -3, 2.1, 2.52, 1.85), rock(4.65, -3, 2.1, 2.52, 1.85)],
    // The river can be waded in the middle and along the left bank.
    moats: [
      { x0: -6.5, x1: -3, z0: 1.6, z1: 4.6 },
      { x0: 3, x1: 10, z0: 1.6, z1: 4.6 },
    ],
    groups: [
      { t: 0, count: 6 },
      { t: 5, count: 1, type: 'shield' },
      { t: 9, count: 3, type: 'axeman' },
      { t: 11, count: 4 },
      { t: 14, count: 2, type: 'sapper' },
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
      'Hold for 32 seconds while three carts take the monks to safety. There are two paths around the rock. Winning here gives you credits for the fields and for the ford.',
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
      { t: 12, count: 1, type: 'ladder' },
      { t: 15, count: 3 },
      { t: 16, count: 2, type: 'axeman' },
    ],
    weather: { sky: 'day', rain: 0, wind: [0.4, 0.8] },
  },
  [['stone', 2.7, -1.43], ['stone', 2.7, -1.43]],
  [['guard', 2.7, -1.43]],
);
const arsenal: Scenario['allowed'] = [...stone, 'block', 'caltrops', 'pit', 'snare', 'oil', 'ballista', 'rocks', 'logroll', 'sand'];
const garrison: Scenario['units'] = ['guard', 'archer', 'mason', 'longbow', 'crossbow', 'pikeman', 'knight', 'griffinKnight', 'vanguard', 'demolitionist', 'mountainMage'];
/** Rock on both sides of the road, this far from its middle. */
const cliffs = (width: number, y: number) =>
  [-1, 1].map((i) => rock((i * (10 + width)) / 2, -0.35, 10 - width, 6.2, y));
/** round: what the seed is made from. The first twelve keep theirs, so their battles do not change when a stop is added before them. */
function defense(
  id: string,
  round: number,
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
      id,
      roadOrders: true,
      name,
      lesson,
      brief,
      seed: 7503 + 193 * round,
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
  'edrun-wolf',
  5,
  'The Wolf Road',
  'Pikes in a narrow road',
  'Hold for 44 seconds in the dark. The clans send wolves first, and a wolf leaps anything low. Full posts stop it, and so does a pike.',
  430,
  44,
  6,
  { sky: 'night', wind: [1.2, -0.6], rain: 0 },
  [
    ...cliffs(3.4, 1.38),
    // the old kings’ stones stand on both sides of the road
    solid(-3.3, -2.5, 5.2, 5.7, 1.7),
    solid(2.6, 3.4, 5.9, 6.4, 1.5),
  ],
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
  [],
  { snow: true },
);
const stair = defense(
  'edrun-stair',
  6,
  'Stair Village',
  'Fight from high ground',
  'Hold for 48 seconds below the terraces. Goblins run at the wall with kegs of powder, so shoot them on the way in. Halfway through, the village lowers its stair and sends two archers.',
  470,
  48,
  6,
  { sky: 'day', wind: [1.7, 0.2], rain: 0 },
  [
    // two steps of the cliff on the left, one on the right, with a house on each
    perch(-7.2, -4.2, -3.6, 2.2, 1.2),
    perch(-10, -7.2, -3.6, 2.2, 2.4),
    perch(4.2, 10, -3.6, 2, 1.8),
    solid(7.4, 9.8, -3.3, -0.9, 4, 'house', 1.8, '#6d6f78'),
    solid(-9.8, -7.8, -3.3, -1.1, 4.5, 'house', 2.4, '#6d6f78'),
  ],
  [
    [0, 4, 'orc'],
    [6, 4, 'warg'],
    [9, 2, 'powderGoblin'],
    [11, 5, 'orc'],
    [19, 5, 'orc'],
    [22, 2, 'powderGoblin'],
    [25, 5, 'warg'],
    [31, 7, 'orc'],
    [35, 3, 'warg'],
  ],
  [['gate', 0, -0.94]],
  [],
  { build: { x0: -7.2, x1: 7.2, z0: -4.7, z1: 3 }, snow: true },
);
const eyrie = defense(
  'edrun-eyrie',
  13,
  'The Eyrie',
  'Watch the sky',
  'Hold the ridge for 52 seconds until the eagle can fly. Bats, harpies and a wyvern go over any wall. Keep people in pairs, and call the eagles when the wyvern comes.',
  520,
  52,
  5,
  { sky: 'day', wind: [2.6, -0.8], rain: 0 },
  [
    // the nest is on top of the tall rock
    perch(3.6, 7, -3.4, -0.6, 3.4),
    solid(5.3, 7, -3.4, -1.75, 3.95, undefined, 3.4),
    perch(-6.6, -3.2, -2.9, -0.5, 1.2),
  ],
  [
    [0, 4, 'orc'],
    [4, 2, 'batSwarm'],
    [12, 4, 'orc'],
    [14, 1, 'harpy'],
    [20, 2, 'warg'],
    [24, 1, 'wyvern'],
    [28, 5, 'orc'],
    [32, 1, 'harpy'],
    [34, 2, 'batSwarm'],
  ],
  [['post', -0.5, -1.4], ['post', 0, -1.4], ['post', 0.5, -1.4]],
  [],
  {
    ...wide,
    snow: true,
    calls: { eagle: 1 },
    // the ridge falls away on both sides
    moats: [
      { x0: -10, x1: -5.4, z0: 2.6, z1: 7.2 },
      { x0: 5.4, x1: 10, z0: 2.6, z1: 7.2 },
    ],
  },
);
const moor = defense(
  'edrun-moor',
  7,
  'Sodden Moor',
  'Build a second line',
  'Hold for 52 seconds. The ground under the front stones gives way halfway through, so have a second line behind them. A giant throws whatever lies on the ground.',
  590,
  52,
  7,
  { sky: 'storm', wind: [4, 0.64], rain: 1 },
  [rock(-5.5, -1.1, 1.72, 2.44, 1.15), rock(5.5, -1.1, 1.72, 2.44, 1.15)],
  [
    [0, 3, 'orc'],
    [4, 4, 'warg'],
    [12, 5, 'orc'],
    [16, 1, 'siegeGiant'],
    [19, 4, 'orc'],
    [26, 4, 'warg'],
    [30, 6, 'orc'],
    [37, 5, 'warg'],
  ],
  row('stone', 5, -1.84, 0.92, 1.12),
  [],
  {
    ...wide,
    // three dry paths between the pools
    moats: [
      { x0: -10, x1: -6, z0: 3.4, z1: 6.8 },
      { x0: -3.6, x1: -1.2, z0: 4.2, z1: 6.4 },
      { x0: 3, x1: 6.8, z0: 3.6, z1: 6.6 },
    ],
  },
);
const bridge = defense(
  'edrun-bridge',
  8,
  'The Troll Bridge',
  'Set a trap for something big',
  'Hold for 57 seconds. Everything has to cross one bridge, trolls and golem included. A swinging log or a falling stone hurts them more than a hundred arrows.',
  470,
  57,
  7,
  { sky: 'day', wind: [3.5, -0.6], rain: 0 },
  cliffs(3.2, 1.78).map((t) => ({ ...t, post: true as const })),
  [
    [0, 4, 'orc'],
    [5, 4, 'warg'],
    [10, 1, 'troll'],
    [16, 6, 'orc'],
    [23, 4, 'warg'],
    [27, 1, 'golem'],
    [32, 2, 'orc'],
    [36, 1, 'troll'],
    [40, 2, 'warg'],
  ],
  [
    ['gate', 0, -0.65],
    ['stone', 1.76, -0.65],
    ['stone', -1.76, -0.65],
  ],
  [],
  {
    snow: true,
    allowed: [...arsenal, 'wedge'],
    moats: [
      { x0: -10, x1: -2.35, z0: 3.15, z1: 6.9 },
      { x0: 2.35, x1: 10, z0: 3.15, z1: 6.9 },
    ],
  },
);
const harl = defense(
  'edrun-harl',
  14,
  'Harl’s Ford',
  'Lead them yourself',
  'Hold for 60 seconds on open ground. Here you can move people during the battle: select several, choose a formation and drag a line. The King’s Riders come once when you sound the horn.',
  500,
  60,
  6,
  { sky: 'day', wind: [1.4, 0.3], rain: 0 },
  [perch(-8.6, -4.8, -4.6, -2.4, 1.2), perch(4.8, 8.6, -4.6, -2.4, 1.2)],
  [
    [0, 5, 'shield'],
    [2, 5, 'footman'],
    [8, 3, 'mountedArcher'],
    [14, 6, 'footman'],
    [18, 1, 'captain'],
    [20, 1, 'dornak'],
    [28, 5, 'axeman'],
    [34, 2, 'mountedArcher'],
    [36, 6, 'footman'],
  ],
  [['stone', -1.2, -3.6], ['stone', 1.2, -3.6]],
  [['guard', 0, -3.6]],
  {
    ...wide,
    march: true,
    posts: false,
    calls: { horn: 1 },
    // two fords, with deep water between and beside them
    moats: [
      { x0: -10, x1: -6.8, z0: 5.4, z1: 7.4 },
      { x0: -2, x1: 2, z0: 5.4, z1: 7.4 },
      { x0: 6.8, x1: 10, z0: 5.4, z1: 7.4 },
    ],
    engines: [
      { id: 'trebuchet-1', type: 'trebuchet', x: 7, z: 17, t: 6, hp: 0.6 },
      { id: 'ballista-1', type: 'ballista', x: -8, z: 9.6, t: 12, hp: 0.6 },
    ],
  },
);
const dead = (...counts: number[]): [number, number, 'zombie'][] => counts.map((c, i) => [i * 6, c, 'zombie']);
const ash = defense(
  'edrun-ash',
  9,
  'Ashen Village',
  'Bring the families inside',
  'Hold for 51 seconds. Six villagers run for the carts from the two burned houses, and at least four must make it. The dead climb over each other at a wall, and they come back until fire or a heavy blow ends them.',
  570,
  51,
  6,
  { sky: 'storm', wind: [0.82, -0.12], rain: 0.23 },
  [
    rock(0, 1.9, 2.72, 2.05, 1.84),
    solid(-8.9, -5.4, 3.6, 6.4, 2.2, 'house', 0, '#2f2b29'),
    solid(5.4, 8.9, 3.6, 6.4, 2.2, 'house', 0, '#2f2b29'),
  ],
  dead(6, 7, 7, 9, 9, 10, 9),
  [
    ['caltrops', -2.17, 2],
    ['caltrops', 2.17, 2],
  ],
  [],
  wide,
);
const camp = defense(
  'edrun-camp',
  10,
  'Varen’s Camp',
  'Build on another man’s wall',
  'Hold for 54 seconds. The palisade that stands here breaks halfway through, so build behind it. A necromancer rings the fallen back up. Shoot him first.',
  500,
  54,
  6,
  { sky: 'dusk', wind: [-1.52, 0.6], rain: 0 },
  cliffs(5.78, 1.37),
  [...dead(8, 9, 9, 10, 11, 11, 12, 9), [15, 1, 'zombear'], [21, 1, 'necromancer'], [33, 1, 'zombear']],
  [['gate', 0, 0.72], ...row('post', 4, -2.84, 0.43, 0.72), ...row('post', 4, 1.55, 0.43, 0.72)],
  [['guard', 0, -1.15]],
  { march: true },
);
const gates = defense(
  'edrun-gates',
  11,
  'The Two Gates',
  'Neither bell can fall',
  'Hold for 58 seconds. There are two gates in the city wall with a bell behind each, and losing either bell loses the day. Harpies fly over the wall. Listen for a horn from the north.',
  640,
  58,
  7,
  { sky: 'dawn', wind: [-0.45, 0.3], rain: 0.14 },
  [
    solid(-10, -5.3, -2.6, -0.4, 2.9, 'wall'),
    solid(-1.5, 1.5, -2.6, 3.4, 2.9, 'wall'),
    solid(5.3, 10, -2.6, -0.4, 2.9, 'wall'),
  ],
  [...dead(8, 8, 9, 10, 9, 9, 11, 11), [16, 1, 'harpy'], [25, 1, 'zombear'], [38, 1, 'harpy']],
  [
    ['gate', -3.42, -0.65],
    ['gate', 3.42, -0.65],
  ],
  [],
  { ...wide, march: true, bell: [-3.42, 0, -6.2], watchBell: [3.42, 0, -6.2] },
);
const tower = defense(
  'edrun-tower',
  12,
  'The Last Bell',
  'Everything you have learned',
  'Hold for 64 seconds, until both brothers can ring. When the Old Bell rises the dead rush the stair. You have the eagles, the King’s Riders, and Varen beside you.',
  520,
  64,
  8,
  { sky: 'night', wind: [2.74, 1.31], rain: 0.48 },
  cliffs(4.78, 2.03),
  [...dead(9, 10, 10, 11, 11, 12, 12, 13, 14), [14, 1, 'zombear'], [22, 1, 'necromancer'], [30, 1, 'wyvern'], [40, 1, 'zombear']],
  [
    ['gate', 0, 0.57],
    ['stone', -1.75, 0.57],
    ['stone', 1.75, 0.57],
  ],
  [['knight', 0, -1.25]],
  { march: true, calls: { horn: 1, eagle: 1 } },
);
// Defenders need posts, and a battle is won by its castle, not a crowd: at most about two more defenders than its castle needs.
// Raider archers pick off defenders who have no cover, so a castle needs timber shields (defenders need posts).
for (const [s, type, n] of [[fields, 'bowman', 2], [keep, 'bowman', 2], [ford, 'bowman', 4], [forest, 'orcbow', 4], [stair, 'orcbow', 4], [eyrie, 'orcbow', 2], [moor, 'orcbow', 4], [bridge, 'orcbow', 4], [harl, 'bowman', 3]] as const) {
  s.groups.push(...[3, 14, 25].map((t) => ({ t, count: n, type })));
}
for (const [s, n] of [[postern, 3], [mill, 9], [fields, 10], [keep, 13], [ford, 12], [abbey, 8], [forest, 12], [stair, 13], [eyrie, 14], [moor, 14], [bridge, 12], [harl, 20], [ash, 14], [camp, 13], [gates, 16], [tower, 14]] as const) s.crew = n;
export const CAMPAIGN: Record<string, Scenario> = Object.fromEntries(
  [postern, mill, fields, keep, ford, abbey, forest, stair, eyrie, moor, bridge, harl, ash, camp, gates, tower].map((s) => {
    s.groups.sort((a, b) => a.t - b.t);
    return [s.id, s];
  }),
);
