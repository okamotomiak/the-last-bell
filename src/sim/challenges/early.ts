// Challenges 1 to 6.
import { plan, row, shoulders } from '../layout.ts';
import type { Box, Scenario } from '../model.ts';

const yard = { x0: -10, x1: 10, z0: -10, z1: 11 };
const alcove = shoulders(3.4, -2, -10);
const steps: Box[] = [
  ...shoulders(2.7, 0.5, -10, 2.6),
  ...[0, 1, 2].map((i): Box => ({ c: [0, 0.15 * (i + 1), -0.25 - i * 0.9 - 4], h: [2.7, 0.15 * (i + 1), 0.45 + 4] })),
];

export const EARLY: Record<string, Scenario> = {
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
  },  steps: {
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
  },};
EARLY.timber.starter = plan(EARLY.timber, row('post', 9, -3.1, 0.775, -2.4));
EARLY.steps.starter = plan(EARLY.steps, row('stone', 5, -2.2, 1.05, -2.5));
