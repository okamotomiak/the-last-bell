// The grounds a Long Siege can be fought on. All of them share the yard, the entry and the bell, so the village behind has the same room everywhere.
// Raiders come from high z. Keep solids and water off z < 0, where the first buildings stand, and off z > 19, where their engines set up.
import type { Box, Rect, Scenario } from './model.ts';

export type LongMap = 'pass' | 'frost' | 'ford' | 'coast' | 'keep';
export interface LongGround { id: LongMap; name: string; note: string; terrain: () => Box[]; moats?: () => Rect[]; land?: Scenario['land']; snow?: true;
  /** Starting goods as a share of the usual, 1 when left out. Set from tests/long.lab.ts: more where a village falls sooner. */ goods?: number }

const box = (x0: number, x1: number, z0: number, z1: number, top: number, as?: Box['as']): Box => ({ c: [(x0 + x1) / 2, top / 2, (z0 + z1) / 2], h: [(x1 - x0) / 2, top / 2, (z1 - z0) / 2], ...(as && { as }) });
const water = (x0: number, x1: number, z0: number, z1: number): Rect => ({ x0, x1, z0, z1 });
const tree = (x: number, z: number): Box => ({ c: [x, 1.6, z], h: [0.25, 1.6, 0.25], as: 'tree' });
/** Steps up to a wall walk, from a towards b. */
const flight = (a: number, b: number, z0: number, z1: number, top: number): Box[] => {
  const n = Math.round(top / 0.3) - 1, w = (b - a) / n;
  return Array.from({ length: n }, (_, i) => box(Math.min(a + w * i, a + w * (i + 1)), Math.max(a + w * i, a + w * (i + 1)), z0, z1, (top * (i + 1)) / (n + 1), 'step'));
};

export const LONG_GROUNDS: LongGround[] = [
  { id: 'pass', name: 'The Old Pass', note: 'Crags leave three ways in: a wide one straight ahead and one on each side.', terrain: () =>
    [-1, 1].flatMap((s): Box[] => [{ c: [s * 15.2, 2, 6], h: [2.8, 2, 1.7] }, { c: [s * 16.6, 1.4, 9.4], h: [1.4, 1.4, 1.7] }, { c: [s * 6.2, 1.5, 6], h: [1.5, 1.5, 1.3] }]) },
  { id: 'frost', name: 'Frostmere', goods: 0.65, note: 'Two cracks in the ice make raiders cross your front twice, and you can shoot at them over the water the whole way.', land: 'ice', snow: true,
    terrain: () => [box(-18, -15.6, 3.6, 7.6, 3.6), box(15.6, 18, 11.6, 15.6, 3.6), box(-15.4, -13.6, 7.2, 8.8, 1.4), box(16.2, 18, 0.6, 3, 2.4)],
    moats: () => [water(-18, -11.5, 13.2, 15.4), water(-11.5, -4, 12.6, 14.7), water(-4, 3, 13.4, 15), water(-3, 4.5, 4.4, 6), water(4.5, 11.5, 4.9, 7), water(11.5, 18, 4.2, 6.3)] },
  { id: 'ford', name: 'Harvest Ford', note: 'A river with three crossings, the widest one in the middle. Whatever cannot cross has to queue on the far bank.',
    terrain: () => ([[-12, 16.5], [-6, 17.5], [7, 17], [13, 15.8], [-15.5, 6.5], [15, 5.5]] as const).map(([x, z]) => tree(x, z)),
    moats: () => [water(-18, -13.5, 9.5, 12.5), water(-10, -3, 9.5, 12.5), water(3, 10, 9.5, 12.5), water(13.5, 18, 9.5, 12.5)] },
  { id: 'coast', name: 'Saltcliff', goods: 1.5, note: 'A headland with the sea on both sides. One broad gap between the rocks, and a shore path on the left.', land: 'sea',
    terrain: () => [box(-14, -5, 8.4, 11, 3.6), box(6, 18, 8.4, 11, 3.6), box(8.5, 13, 2.6, 4.2, 1.2)] },
  { id: 'keep', name: 'The Fallen Keep', goods: 1.5, note: 'What is left of a castle wall, with stairs up to the walk. It has a gateway, a breach and two open ends.',
    terrain: () => [box(-13, -2.2, 5.4, 7.4, 2.7, 'wall'), box(2.2, 6.2, 5.4, 7.4, 2.7, 'wall'), box(10.2, 13, 5.4, 7.4, 2.7, 'wall'), ...flight(-10, -6, 3.9, 5.4, 2.7)] },
];
/** Sieges from before there was a choice stand in the pass. */
export const longGround = (map?: LongMap): LongGround => LONG_GROUNDS.find(g => g.id === map) ?? LONG_GROUNDS[0];
/** What a save keeps: nothing for the pass, so that old saves and old best times still count there. */
export const readLongMap = (map: unknown): LongMap | undefined => LONG_GROUNDS.slice(1).find(g => g.id === map)?.id;
