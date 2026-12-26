// The trap trials: one way in, two guards, and a raid too big for them. Holding the bell is not enough here, the machines have to do the work.
import { plan } from '../layout.ts';
import type { Box, Scenario } from '../model.ts';

const yard = { x0: -10, x1: 10, z0: -10, z1: 11 };
const rock = (x0: number, x1: number, z0: number, z1: number, h = 3): Box => ({ c: [(x0 + x1) / 2, h / 2, (z0 + z1) / 2], h: [(x1 - x0) / 2, h / 2, (z1 - z0) / 2] });
/** What every trial has in common. */
const common = {
  version: 1, crew: 2, units: ['guard'] as Scenario['units'], objective: true, steep: 1.5, yard,
  build: { x0: -8, x1: 8, z0: -5, z1: 7 }, entry: { x0: -4, x1: 4, z0: 8, z1: 11 }, bell: [0, 0, -7.4] as Scenario['bell'], ring: 1.7, markY: 1.1, impacts: [], starter: null!,
};
const timber: Scenario['allowed'] = ['post', 'beam', 'brace', 'plank'];

export const TRIALS: Record<string, Scenario> = {
  ledge: {
    ...common, id: 'ledge', name: 'The Ledge', lesson: 'A swinging log', seed: 224,
    brief: 'The road runs between a cliff and deep water. There is a hollow in the cliff, wide enough for a frame and a heavy log. A log that swings out of it has nowhere to send them but in.',
    budget: 125, thrift: 76, must: { type: 'machine', n: 3 }, goal: { type: 'machine', n: 4 }, stoneSupply: 0, allowed: timber, duration: 60,
    terrain: [rock(-10, -5.6, -4, 6), rock(-5.6, -1.5, 4, 6), rock(-5.6, -1.5, -4, -2)], moats: [{ x0: 1.8, x1: 10, z0: -4, z1: 6 }],
    groups: [{ t: 0, count: 9 }],
  },
  column: {
    ...common, id: 'column', name: 'The Long Column', lesson: 'A log on a ramp', seed: 223,
    brief: 'They march in one long column past an open bay, with a gully on the far side. A long log held on a ramp could sweep the whole road, if the ramp holds until the front of the column is well past.',
    budget: 190, thrift: 110, must: { type: 'machine', n: 5 }, goal: { type: 'machine', n: 8 }, stoneSupply: 0, allowed: timber, duration: 60,
    terrain: [rock(-10, -7.5, -4, 7), rock(-7.5, -1.9, 4.5, 7), rock(-7.5, -1.9, -4, -2)], moats: [{ x0: 2, x1: 10, z0: -4, z1: 7 }],
    groups: [{ t: 0, count: 7 }, { t: 1.5, count: 1, type: 'captain' }, { t: 2, count: 7 }],
  },
  shields: {
    ...common, id: 'shields', name: 'Over Their Shields', lesson: 'A falling deck', seed: 227,
    brief: 'Shield bearers, shoulder to shoulder. Two guards will not get through that from the front. Nobody is holding a shield over their head.',
    budget: 130, thrift: 80, must: { type: 'machine', n: 3 }, goal: { type: 'machine', n: 5 }, stoneSupply: 6, allowed: [...timber, 'stone'], duration: 60,
    terrain: [rock(-10, -2.2, -4, 5), rock(2.2, 10, -4, 5)],
    groups: [{ t: 0, count: 9, type: 'shield' }],
  },
  ramway: {
    ...common, id: 'ramway', name: 'Break the Ram', lesson: 'Weight against a ram', seed: 229,
    brief: 'Break the ram and the rest go home. It only rolls when there is a wall worth breaking, so give it one, and hang something heavy in front. The men on foot get there first: a plate can be set too heavy for them to press.',
    budget: 200, thrift: 130, must: { type: 'wreck', n: 1 }, goal: { type: 'lost', n: 0 }, stoneSupply: 12, allowed: [...timber, 'stone'], duration: 75,
    terrain: [rock(-10, -2.4, -4, 5), rock(2.4, 10, -4, 5)],
    groups: [{ t: 0, count: 5 }, { t: 5, count: 3, type: 'axeman' }], engines: [{ id: 'ram-1', type: 'ram', x: 0, z: 9.5, yaw: 180 }],
  },
  oilroad: {
    ...common, id: 'oilroad', name: 'Oil and Flame', lesson: 'One wire to spill, one to light', seed: 233,
    brief: 'A cask of oil does little by itself, and neither does a burning bolt. Work out which should go first, and where they will be standing when the second one goes.',
    budget: 155, thrift: 92, must: { type: 'machine', n: 4 }, goal: { type: 'machine', n: 8 }, stoneSupply: 0, allowed: [...timber, 'merlon'], duration: 60,
    terrain: [rock(-10, -2, -4, 5), rock(2, 10, -4, 5)],
    groups: [{ t: 0, count: 7 }, { t: 2, count: 6 }],
  },
  gauntlet: {
    ...common, id: 'gauntlet', name: 'The Gauntlet', lesson: 'One trap after another', seed: 239,
    brief: 'Three waves, one road, and a trap that has gone off stays off. One machine will not do it. Put whatever leaves the road clear at the front, whatever blocks it at the back, and do not let a lone straggler set off the lot.',
    budget: 305, thrift: 200, must: { type: 'machine', n: 4 }, goal: { type: 'machine', n: 8 }, stoneSupply: 10, allowed: [...timber, 'merlon', 'stone'], duration: 100,
    terrain: [rock(-10, -6, -4, 7), rock(-6, -2, -4, 2.2), rock(-6, -2, 6, 7), rock(2, 10, -4, 2.2)], moats: [{ x0: 2, x1: 10, z0: 2.2, z1: 7 }],
    groups: [{ t: 0, count: 9 }, { t: 22, count: 8 }, { t: 44, count: 6, type: 'shield' }],
  },
};
for (const s of Object.values(TRIALS)) s.starter = plan(s, [], null, [['guard', -1, -5], ['guard', 1, -5]]);
// each of these has an answer that was tuned to the man, so nobody tires here
for (const s of Object.values(TRIALS)) s.tiring = 0;
