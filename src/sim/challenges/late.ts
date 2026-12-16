// Challenges 7 to 12.
import { plan, row, shoulders } from '../layout.ts';
import type { Scenario } from '../model.ts';

const yard = { x0: -10, x1: 10, z0: -10, z1: 11 };
const alcove = shoulders(3.4, -2, -10);

export const LATE: Record<string, Scenario> = {
  last: {
    id: 'last',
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
  },};
LATE.last.starter = plan(LATE.last, [...row('post', 9, -3.1, 0.775, -2.4), ...row('stone', 2, -2.6, 1, -3.2)]);
