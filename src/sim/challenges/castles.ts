// Castles that are already built, at full size. The walls are locked in the editor: the player only places traps and people.
// Shapes come from photographs of real fortresses: Krak des Chevaliers for the ringed walls, Mont-Saint-Michel for the town on the rock.
import { plan, row, type Put, type PutUnit } from '../layout.ts';
import { steps, type Hill } from '../hills.ts';
import type { Box, Kind, Scenario, UnitKind } from '../model.ts';

/** A solid from x0 to x1 and z0 to z1, standing on `from` and reaching up to h. */
const solid = (as: Box['as'], x0: number, x1: number, z0: number, z1: number, h: number, from = 0, roof?: string): Box => ({ c: [(x0 + x1) / 2, (from + h) / 2, (z0 + z1) / 2], h: [(x1 - x0) / 2, (h - from) / 2, (z1 - z0) / 2], ...(as ? { as } : {}), ...(roof ? { roof } : {}) });
const tower = (x: number, z: number, r: number, h: number, roof?: string) => solid('tower', x - r, x + r, z - r, z + r, h, 0, roof);
/** Steps from a towards b along x, or along z, climbing from `from` to just under h. */
const stairs = (along: 'x' | 'z', a: number, b: number, c0: number, c1: number, from: number, h: number): Box[] => {
  const n = Math.round((h - from) / 0.3) - 1, w = (b - a) / n, rise = (h - from) / (n + 1);
  return Array.from({ length: n }, (_, i) => { const p = Math.min(a + w * i, a + w * (i + 1)), q = p + Math.abs(w), y = from + rise * (i + 1); return along === 'x' ? solid('step', p, q, c0, c1, y, from) : solid('step', c0, c1, p, q, y, from); });
};
/** A wall whose face is at z: a battlement in front and a walk behind it, 2.6 m deep in all. */
const rampart = (x0: number, x1: number, z: number, walk: number): Box[] => [solid('wall', x0, x1, z - 2.6, z - 0.6, walk), solid('parapet', x0, x1, z - 0.6, z, walk + 0.7)];
const TRAPS: Kind[] = ['caltrops', 'pit', 'snare', 'oil', 'logroll'], PEOPLE: UnitKind[] = ['archer', 'guard', 'mason'];
const castle = (s: Scenario, wood: Put[], people: PutUnit[]) => { const all = plan(s, wood, 'iron', people); return { ...all, pieces: all.pieces.map(p => ({ ...p, fixed: true as const })) }; };
const SLATE = '#4f6473', TILE = '#9a5a3c';
const line = (kind: UnitKind, xs: number[], z: number): PutUnit[] => xs.map(x => [kind, x, z]);

export const CASTLES: Record<string, Scenario> = {
  narrows: {
    id: 'narrows', version: 1, name: 'The Old Narrows', lesson: 'A great wall with one poor patch', seed: 211,
    brief: 'One wall shuts the whole gorge. Long ago a piece of it fell, and somebody filled the hole with timber. Heavy stones can bring down a tower or open a fresh breach. Keep soldiers in reserve. The castle is built, so all you can add is traps and soldiers.',
    goal: { type: 'trapped', n: 50 }, budget: 450, thrift: 323, stoneSupply: Infinity, allowed: TRAPS, units: PEOPLE, crew: 36, fixed: true, land: 'gorge',
    duration: 170, objective: true,
    terrain: [
      solid(undefined, -24, -19, -6, 2.4, 9), solid(undefined, 19, 24, -6, 2.4, 8),
      ...rampart(-19, -14.6, 0, 4.2), tower(-13, -0.6, 1.8, 6.2), ...rampart(-11.4, -6.9, 0.6, 4.2),
      ...rampart(-1.5, 1.3, 0.6, 4.2), tower(3.1, 0.6, 1.8, 7.4), tower(11.7, 0.6, 1.8, 7.4), ...rampart(13.5, 19, 0, 4.2),
      ...stairs('x', -19, -14, -4.2, -2.6, 0, 4.2), ...stairs('x', 18.9, 13.9, -4.2, -2.6, 0, 4.2), ...stairs('x', 3, -1.8, -3.6, -2, 0, 4.2),
      solid('court', -24, 24, -30, -14, 3), solid('parapet', -20, -2.4, -14.6, -14, 3.8), solid('parapet', 2.4, 20, -14.6, -14, 3.8), ...stairs('z', -10.4, -14, -2.4, 2.4, 0, 3),
      tower(-20.6, -14, 2.2, 8), tower(20.6, -14, 2.2, 8), solid('keep', -8, 8, -30, -24, 13, 3),
    ],
    scenery: [solid('tower', -10.8, -6.4, -27.4, -23, 16, 3), solid('tower', 6.4, 10.8, -27.4, -23, 16, 3), solid('arch', 4.8, 10, 0.5, 1.9, 6.2)],
    yard: { x0: -24, x1: 24, z0: -30, z1: 36 }, build: { x0: -20, x1: 20, z0: -23, z1: 4 }, entry: { x0: -15, x1: 15, z0: 26, z1: 35 },
    bell: [0, 3, -19], ring: 1.9, markY: 1.1, view: { eye: [18, 14, 35], look: [0, 3.5, -7] },
    groups: [
      { t: 0, count: 22, type: 'shield' }, { t: 0, count: 8, type: 'axeman' }, { t: 0, count: 10, type: 'bowman' },
      { t: 16, count: 17 }, { t: 16, count: 6, type: 'ladder' },
      { t: 50, count: 17, type: 'shield' }, { t: 50, count: 8, type: 'axeman' }, { t: 50, count: 1, type: 'captain' }, { t: 50, count: 4, type: 'ladder' },
      { t: 90, count: 26 }, { t: 90, count: 12, type: 'shield' }, { t: 90, count: 10, type: 'bowman' }, { t: 90, count: 4, type: 'ladder' }, { t: 90, count: 1, type: 'captain' },
    ],
    impacts: [], engines: [{ id: 'ram-1', type: 'ram', x: 7.4, z: 30, yaw: 180, t: 16 }, { id: 'catapult-1', type: 'catapult', x: -14, z: 27, t: 20 }, { id: 'catapult-2', type: 'catapult', x: 14, z: 27, t: 42 }],
    weather: { rain: 0.35, wind: [2, -2], sky: 'storm' }, starter: null!,
  },
  lantern: {
    id: 'lantern', version: 1, name: 'Lantern Hill', lesson: 'Three streets, three stands', seed: 223,
    brief: 'A town on a rock in the sea, three streets high, with the bell under its spire. The gate, walls and even the abbey can fall under bombardment. What matters is how many of them are left at the top of the stairs.',
    goal: { type: 'lost', n: 16 }, budget: 520, thrift: 369, stoneSupply: Infinity, allowed: TRAPS, units: PEOPLE, crew: 40, fixed: true, land: 'sea',
    duration: 190, objective: true,
    terrain: [
      tower(-21.3, -1.2, 2.8, 6.4, SLATE), ...rampart(-18.4, -11.3, 0, 3.7), tower(-9.4, -0.8, 1.9, 5.6), ...rampart(-7.5, -5.9, 0, 3.7), tower(-4.2, 0.4, 1.7, 7.6, SLATE),
      tower(4.2, 0.4, 1.7, 7.6, SLATE), ...rampart(5.9, 7.5, 0, 3.7), tower(9.4, -0.8, 1.9, 5.6), ...rampart(11.3, 18.4, 0, 3.7), tower(21.3, -1.2, 2.8, 6.4, SLATE),
      ...stairs('x', -18, -13.8, -4.2, -2.6, 0, 3.7), ...stairs('x', 18, 13.8, -4.2, -2.6, 0, 3.7),
      // the first street, then the second and the third, each 2.1 m higher, with stairs on alternate sides
      solid('court', -24, 24, -40, -10, 2.1), ...stairs('x', -11, -14.4, -10, -7.8, 0, 2.1), solid('court', -24, -14.4, -10, -7.8, 2.1), solid('parapet', -14.4, 22, -10.5, -10, 2.8),
      solid('court', -19, 19, -40, -18.5, 4.2, 2.1), ...stairs('x', 9, 12.4, -18.5, -16.3, 2.1, 4.2), solid('court', 12.4, 19, -18.5, -16.3, 4.2, 2.1), solid('parapet', -18, 12.4, -19, -18.5, 4.9, 4.2),
      solid('court', -14, 14, -40, -26.5, 6.3, 4.2), ...stairs('x', -5, -8.4, -26.5, -24.3, 4.2, 6.3), solid('court', -14, -8.4, -26.5, -24.3, 6.3, 4.2), solid('parapet', -8.4, 13.4, -27, -26.5, 7, 6.3),
      ...[[-23, -19.6, -7.4, -4.4, 0, 3.4, 0], [-8.6, -5.6, -8.8, -6, 0, 3.2, 1], [4.4, 7.6, -8.8, -6, 0, 3.6, 0], [8.4, 11.2, -8.8, -6, 0, 2.9, 1], [19.6, 23.4, -8, -4.6, 0, 3.4, 1],
        [-22.6, -19.4, -17, -13, 2.1, 5.4, 1], [-9, -5.8, -17.6, -14.8, 2.1, 5.6, 0], [-5.2, -2.2, -17.6, -14.8, 2.1, 5.1, 1], [2, 5.4, -17.6, -14.8, 2.1, 5.8, 0], [19.6, 23, -16, -12, 2.1, 5.2, 0],
        [-17.6, -14.6, -25.6, -22, 4.2, 7.5, 0], [0.4, 3.6, -25.6, -22.8, 4.2, 7.6, 1], [4.2, 7.2, -25.6, -22.8, 4.2, 7.2, 0], [15, 18.4, -25.6, -21.6, 4.2, 7.4, 1], [-13.4, -10.4, -35, -31, 6.3, 9.4, 1], [10.4, 13.4, -35, -31, 6.3, 9.6, 0],
        [-19.6, -16.2, -36, -32, 4.2, 7, 1], [16, 18.8, -36, -31, 4.2, 7.2, 0]].map(([x0, x1, z0, z1, from, h, r]) => solid('house', x0, x1, z0, z1, h, from, r ? TILE : SLATE)),
      solid('abbey', -5.5, 5.5, -40, -35.6, 12, 6.3, SLATE),
    ],
    scenery: [solid('arch', -2.6, 2.6, 0.5, 1.9, 6.2), solid('spire', -2.2, 2.2, -40, -35.6, 27, 12, SLATE)],
    yard: { x0: -24, x1: 24, z0: -40, z1: 36 }, build: { x0: -20, x1: 20, z0: -34, z1: 4 }, entry: { x0: -15, x1: 15, z0: 26, z1: 35 },
    bell: [0, 6.3, -31.5], ring: 1.9, markY: 1.1, view: { eye: [22, 19, 40], look: [0, 6.5, -13] },
    groups: [
      { t: 0, count: 21, type: 'shield' }, { t: 0, count: 10, type: 'axeman' }, { t: 0, count: 10, type: 'bowman' },
      { t: 20, count: 19 }, { t: 20, count: 10, type: 'ladder' },
      { t: 56, count: 17, type: 'shield' }, { t: 56, count: 10, type: 'axeman' }, { t: 56, count: 14 }, { t: 56, count: 1, type: 'captain' },
      { t: 88, count: 34 }, { t: 88, count: 13, type: 'shield' }, { t: 88, count: 10, type: 'bowman' }, { t: 88, count: 10, type: 'ladder' }, { t: 88, count: 1, type: 'captain' },
    ],
    impacts: [], engines: [{ id: 'ram-1', type: 'ram', x: 0, z: 30, yaw: 180, t: 12 }, { id: 'tower-1', type: 'tower', x: -13, z: 30, yaw: 180, t: 30 }, { id: 'catapult-1', type: 'catapult', x: -7, z: 27, t: 10 }, { id: 'catapult-2', type: 'catapult', x: 12, z: 27, t: 24 }],
    weather: { rain: 0, wind: [0, -1], sky: 'dusk' }, starter: null!,
  },
};

const both = (f: (s: 1 | -1) => Box[]) => [...f(-1), ...f(1)];
/** solid() on the right side of the yard, or mirrored on the left. */
const on = (s: 1 | -1, as: Box['as'], x0: number, x1: number, z0: number, z1: number, h: number, from = 0, roof?: string) => solid(as, s > 0 ? x0 : -x1, s > 0 ? x1 : -x0, z0, z1, h, from, roof);
const wing = (s: 1 | -1, x0: number, x1: number, z: number, walk: number) => (s > 0 ? rampart(x0, x1, z, walk) : rampart(-x1, -x0, z, walk));
const AZURE = '#2f8fc9', SNOW = '#e6eff5';
/** A harbour town of ice blocks in the bowl of a glacier. The Sandbox has it, the challenges do not. */
const frost: Scenario = {
  id: 'frost', version: 1, name: 'Frostharbor', lesson: 'An ice city behind canals', seed: 241,
  brief: 'A city cut from the glacier it stands in. One great wall shuts the mouth of the ice, and behind it a canal leaves only three crossings to the bell.',
  budget: null, thrift: Infinity, stoneSupply: Infinity, allowed: TRAPS, units: PEOPLE, fixed: true, land: 'ice', snow: true,
  duration: 180, objective: true,
  terrain: [
    ...both(s => [
      on(s, undefined, 19, 24, -7, 3, 11),
      tower(s * 4.2, 0.4, 1.7, 8.6, AZURE), ...wing(s, 5.9, 11, 0, 4.2), tower(s * 12.8, -0.4, 1.8, 7.2, AZURE), ...wing(s, 14.6, 19, -1, 4.2),
      ...stairs('x', s * 11, s * 6.2, -4.2, -2.6, 0, 4.2), ...stairs('x', s * 19, s * 14.7, -5.2, -3.6, 0, 4.2),
    ]),
    // the canal has three crossings, and every crossing leads to a flight of stairs
    solid('court', -15, 15, -40, -18, 2.1), ...stairs('z', -15, -18, -2.4, 2.4, 0, 2.1),
    solid('court', -9, 9, -40, -27.5, 4.2, 2.1), ...stairs('z', -24.5, -27.5, -2.4, 2.4, 2.1, 4.2),
    ...both(s => [
      ...stairs('z', -15, -18, s > 0 ? 8 : -10.6, s > 0 ? 10.6 : -8, 0, 2.1),
      on(s, 'parapet', 2.4, 8, -18.5, -18, 2.8), on(s, 'parapet', 2.4, 9, -28, -27.5, 4.9, 4.2), tower(s * 13.1, -19.4, 1.5, 5.8, AZURE),
      on(s, 'house', 14.4, 17.6, -8.9, -6.3, 3.2, 0, SNOW), on(s, 'house', 19.6, 23.2, -9, -6.6, 2.9, 0, AZURE),
      on(s, 'house', 10.6, 13.8, -26.6, -23.4, 5.4, 2.1, s > 0 ? AZURE : SNOW), on(s, 'house', 11, 14.4, -36, -32, 5.8, 2.1, SNOW),
      on(s, 'house', 19.6, 23, -19, -15.6, 3.3, 0, s > 0 ? SNOW : AZURE), on(s, 'house', 19.4, 22.6, -26.4, -23, 3.6, 0, SNOW), on(s, 'house', 19.8, 23.2, -34, -30, 3.4, 0, AZURE),
    ]),
  ],
  scenery: [solid('arch', -2.6, 2.6, 0.5, 1.9, 6.2)],
  moats: [
    ...([[-24, -10.6], [-8, -2.6], [2.6, 8], [10.6, 24]] as const).map(([x0, x1]) => ({ x0, x1, z0: -14, z1: -9.6 })),
    ...([[-19.2, -15.2], [15.2, 19.2]] as const).map(([x0, x1]) => ({ x0, x1, z0: -40, z1: -14 })),
  ],
  yard: { x0: -24, x1: 24, z0: -40, z1: 36 }, build: { x0: -20, x1: 20, z0: -36, z1: 4 }, entry: { x0: -15, x1: 15, z0: 26, z1: 35 },
  bell: [0, 4.2, -33], ring: 1.9, markY: 1.1, view: { eye: [6, 33, 50], look: [0, 3, -15] },
  groups: [], impacts: [], weather: { rain: 0, wind: [1, 1], sky: 'day' }, starter: null!,
};
const HILLTOP: Hill[] = [
  { x: 0, z: -15, flat: [15.6, 19.4], run: [10, 14], h: 3 },
  // two low swells in the field, enough to hide a man lying down
  { x: -21, z: 21, flat: [0, 0], run: [7, 7], h: 1.05 }, { x: 20, z: 22, flat: [0, 0], run: [6, 6], h: 0.9 }, { x: 6, z: 19, flat: [0, 0], run: [4, 4], h: 0.45 },
], HOLD = { x0: -24, x1: 24, z0: -30, z1: 36 };
/** A walled stronghold on top of a gentle hill in open country. */
const hilltop: Scenario = {
  id: 'hilltop', version: 1, name: 'Highmeadow Hold', lesson: 'Hold the high ground', seed: 257,
  brief: 'A stronghold on a green hill in open country. The road winds up to its gate, and the slopes are gentle on every side.',
  budget: null, thrift: Infinity, stoneSupply: Infinity, allowed: TRAPS, units: PEOPLE, fixed: true,
  duration: 180, objective: true, hills: HILLTOP,
  terrain: [
    ...steps(HILLTOP, HOLD),
    ...both(s => [
      on(s, 'tower', 2.5, 5.9, -1.3, 2.1, 10, 3), on(s, 'wall', 5.9, 10.4, -2.6, -0.6, 6.5, 3), on(s, 'parapet', 5.9, 10.4, -0.6, 0, 7.2, 3),
      on(s, 'tower', 10.4, 14, -3, 0.6, 9, 3), ...stairs('x', s * 10.6, s * 6, -4.2, -2.6, 3, 6.5),
      on(s, 'wall', 11.2, 13.2, -26.4, -3, 6.5, 3), on(s, 'parapet', 13.2, 13.8, -26.4, -3, 7.2, 3), on(s, 'tower', 10.4, 14, -30, -26.4, 9, 3),
      on(s, 'wall', 6, 10.4, -29.8, -27.8, 6.5, 3),
      on(s, 'house', 7.4, 10.4, s > 0 ? -13 : -17, s > 0 ? -9.6 : -13.4, 6, 3, s > 0 ? TILE : SLATE),
    ]),
    solid('keep', -6, 6, -30, -25, 13, 3),
  ],
  scenery: [solid('arch', -2.6, 2.6, -0.3, 1.1, 9.2, 3)],
  yard: HOLD, build: { x0: -20, x1: 20, z0: -23, z1: 12 }, entry: { x0: -15, x1: 15, z0: 26, z1: 35 },
  bell: [0, 3, -17], ring: 1.9, markY: 1.1, view: { eye: [26, 17, 38], look: [0, 2.5, -2] },
  groups: [], impacts: [], weather: { rain: 0, wind: [1, 1], sky: 'day' }, starter: null!,
};
/** Every ready-made place the Sandbox can stand in. */
export const FORTS = { narrows: CASTLES.narrows, lantern: CASTLES.lantern, frost, hilltop };
hilltop.starter = castle(hilltop, [['gate', -1.22, 0.4], ['gate', 1.22, 0.4]],
  [...line('archer', [-9.4, -7.4, 7.4, 9.4], -1.4), ...line('guard', [-1.2, 1.2], -6)]);
frost.starter = castle(frost, [['gate', -1.22, -0.2], ['gate', 1.22, -0.2]],
  [...line('archer', [-16.8, -10, -8.4, -6.8, 6.8, 8.4, 10, 16.8], -1.4), ...line('guard', [-9.3, -1.2, 1.2, 9.3], -14.5)]);
const { narrows, lantern } = CASTLES, patch = row('post', 12, -6.68, 0.45, -0.6);
narrows.starter = castle(narrows, [...patch, ...patch, ['gate', 6.18, -0.2], ['gate', 8.62, -0.2]],
  [...line('archer', [-17.5, -9.5, -8, -0.9, 0.6, 14.6, 16.6], -1.2), ...line('guard', [-1.4, 0, 1.4], -15.4)]);
lantern.starter = castle(lantern, [['gate', -1.22, -0.2], ['gate', 1.22, -0.2]],
  [...line('archer', [-16, -12.5, -7, -6.3, 6.3, 7, 12.5, 16], -1.2), ['guard', -12.6, -11.2], ['guard', -13.6, -11.2], ['guard', 11, -19.8], ['guard', -9, -27.6]]);
// each of these has an answer that was tuned to the man, so nobody tires here
for (const s of Object.values(CASTLES)) s.tiring = 0;
