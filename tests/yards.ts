// Frozen yards for the physics tests. The real challenges change with balancing; these must not.
import { autoFasten, restY, type Blueprint, type Box, type FastenKind, type Kind, type Piece, type Scenario } from '../src/sim/model.ts';

type Put = [Kind, number, number, number?]; // kind, x, z, yaw. Height comes from what is underneath.
export function layout(
  id: string,
  version: number,
  seed: number,
  puts: Put[],
  terrain: Box[],
  fasten: FastenKind | null = 'rope',
): Blueprint {
  const pieces: Piece[] = [],
    n: Partial<Record<Kind, number>> = {};
  for (const [kind, x, z, yaw = 0] of puts) {
    const p: Piece = { id: `${kind}-${(n[kind] = (n[kind] ?? 0) + 1)}`, kind, x, y: 0, z, yaw };
    p.y = restY(p, pieces, terrain);
    pieces.push(p);
  }
  const fastenings = fasten
    ? autoFasten(
        pieces.map((p) => p.id),
        pieces,
        [],
        terrain,
        fasten,
      ).map((f, i) => ({ ...f, id: `f-${i + 1}` }))
    : [];
  return { version: 2, scenario: id, scenarioVersion: version, seed, pieces, fastenings, units: [], rubble: [] };
}
const range = (n: number, f: (i: number) => Put) => Array.from({ length: n }, (_, i) => f(i));
/** Rock shoulders leave one mouth of the given half width in front of the bell. */
const shoulders = (half: number, front: number, back: number, hy = 2.2): Box[] =>
  [-1, 1].map((s) => ({
    c: [s * (half + (10 - half) / 2), hy, (front + back) / 2],
    h: [(10 - half) / 2, hy, (front - back) / 2],
  }));
const yard = { x0: -10, x1: 10, z0: -10, z1: 11 };

const alcove = shoulders(3.4, -2, -10);
const steps: Box[] = [
  ...shoulders(2.7, 0.5, -10, 2.6),
  ...[0, 1, 2].map((i): Box => ({ c: [0, 0.15 * (i + 1), -0.25 - i * 0.9 - 4], h: [2.7, 0.15 * (i + 1), 0.45 + 4] })),
];

export const SCENARIOS: Record<string, Scenario> = {
  timber: {
    id: 'timber',
    version: 1,
    name: 'Timber Yard',
    lesson: 'Wood and joints',
    seed: 11,
    brief: 'Eight raiders, two boulders, nothing but logs. Find out whether your posts split or your fastenings let go.',
    budget: 80,
    thrift: 62,
    stoneSupply: 0,
    allowed: ['post', 'beam'],
    duration: 35,
    objective: true,
    terrain: alcove,
    yard,
    build: { x0: -3.4, x1: 3.4, z0: -4.3, z1: 3 },
    entry: { x0: -7, x1: 7, z0: 8, z1: 11 },
    bell: [0, 0, -6.6],
    ring: 1.7,
    markY: 1.1,
    groups: [
      { t: 0, count: 4 },
      { t: 8, count: 4 },
    ],
    impacts: [
      { t: 5, from: [1.5, 3.5, 17], target: [1.1, 0.55, -2.4], mass: 170, flight: 1.15 },
      { t: 14, from: [-3, 3.5, 17], target: [-1.5, 1.5, -2.4], mass: 170, flight: 1.15 },
    ],
    starter: null!,
  },
  steps: {
    id: 'steps',
    version: 1,
    name: 'The Stone Steps',
    lesson: 'Sliding and settling',
    seed: 23,
    brief: 'The bell sits at the top of a short stair. Loose stone has no fastenings. Only weight and friction hold it.',
    budget: 96,
    thrift: 66,
    stoneSupply: 16,
    allowed: ['stone'],
    duration: 40,
    objective: true,
    terrain: steps,
    yard,
    build: { x0: -2.7, x1: 2.7, z0: -4.6, z1: 3 },
    entry: { x0: -7, x1: 7, z0: 8, z1: 11 },
    bell: [0, 0.9, -6.6],
    ring: 1.7,
    markY: 1.1,
    groups: [
      { t: 0, count: 5 },
      { t: 9, count: 5 },
    ],
    impacts: [
      { t: 6, from: [0.5, 4, 17], target: [0.5, 1.2, -2.2], mass: 165, flight: 1.1 },
      { t: 15, from: [-3, 4, 17], target: [-1.4, 1.2, -2.2], mass: 165, flight: 1.1 },
      { t: 24, from: [3, 4, 17], target: [1.6, 1.2, -2.2], mass: 165, flight: 1.1 },
    ],
    starter: null!,
  },
  bell: {
    id: 'bell',
    version: 1,
    name: 'The Last Bell',
    lesson: 'Wood and stone together',
    seed: 37,
    brief: 'Twelve raiders in two waves and three boulders. Hold the bell for 45 seconds.',
    budget: 100,
    thrift: 80,
    stoneSupply: 12,
    allowed: ['post', 'beam', 'stone'],
    duration: 45,
    objective: true,
    terrain: alcove,
    yard,
    build: { x0: -3.4, x1: 3.4, z0: -4.3, z1: 3 },
    entry: { x0: -7, x1: 7, z0: 8, z1: 11 },
    bell: [0, 0, -6.6],
    ring: 1.7,
    markY: 1.1,
    groups: [
      { t: 0, count: 6 },
      { t: 10, count: 6 },
    ],
    impacts: [
      { t: 5, from: [-2, 3.5, 17], target: [-0.4, 0.35, -2.4], mass: 190, flight: 1.5 },
      { t: 12, from: [3, 3.5, 17], target: [2, 1.2, -2.4], mass: 200, flight: 1.1 },
      { t: 20, from: [-3, 4, 17], target: [-2, 1, -2.4], mass: 240, flight: 1.1 },
    ],
    starter: null!,
  },
  sandbox: {
    id: 'sandbox',
    version: 1,
    name: 'Sandbox',
    lesson: 'No budget, no bell to lose',
    seed: 5,
    brief: 'Build anything. Set the crowd, the boulders and their timing, then see what breaks first.',
    budget: null,
    thrift: Infinity,
    stoneSupply: Infinity,
    allowed: ['post', 'beam', 'stone'],
    duration: 45,
    objective: false,
    terrain: [],
    yard,
    build: { x0: -8, x1: 8, z0: -5, z1: 6 },
    entry: { x0: -7, x1: 7, z0: 8, z1: 11 },
    bell: [0, 0, -7.5],
    ring: 1.7,
    markY: 1.1,
    groups: [{ t: 0, count: 8 }],
    impacts: [{ t: 4, from: [0, 3.5, 17], target: [0, 1, 0], mass: 180, flight: 1.1 }],
    starter: null!,
  },
};
const S = SCENARIOS,
  mk = (id: string, puts: Put[]) => {
    S[id].starter = layout(id, S[id].version, S[id].seed, puts, S[id].terrain);
  };
mk(
  'timber',
  range(9, (i) => ['post', -3.1 + i * 0.775, -2.4]),
);
mk(
  'steps',
  range(5, (i) => ['stone', -2.2 + i * 1.05, -2.5]),
);
mk('bell', [...range(9, (i): Put => ['post', -3.1 + i * 0.775, -2.4]), ...range(2, (i): Put => ['stone', -2.6 + i * 1.0, -3.2])]);
mk('sandbox', [
  ...range(7, (i): Put => ['post', -6 + i * 0.75, 0]),
  ...range(5, (i): Put => ['stone', 1 + i * 0.95, 0]),
  ...range(4, (i): Put => ['stone', 1.5 + i * 0.95, 0]),
  ...range(3, (i): Put => ['stone', 2 + i * 0.95, 0]),
]);
export const ORDER = ['timber', 'steps', 'bell', 'sandbox'];
