// The grounds a survival siege can be fought on. Raiders come from high z, the bell stands at z -7.
import type { Box, Rect } from './model.ts';

export type SurvivalMap = 'yard' | 'ford' | 'switchback' | 'split' | 'shelf' | 'lake' | 'ruins' | 'gorge' | 'orchard';
export interface Ground { id: SurvivalMap; name: string; note: string; terrain: () => Box[]; moats?: () => Rect[]; build: { x0: number; x1: number };
  /** Credits to start with on Normal, 280 when left out. Open ground costs more to close off, so it brings more. Set from tests/purse.lab.ts. */ purse?: number;
  /** Credits on top of the usual pay for every wave held, on Normal. For grounds that go on asking for more castle than the others. Set from tests/need.lab.ts.
   * `parseSurvival` checks the pay in a save against this, so a new amount has to let sieges that were paid the old one still load. */ wage?: number }

const box = (x0: number, x1: number, z0: number, z1: number, top: number): Box => ({ c: [(x0 + x1) / 2, top / 2, (z0 + z1) / 2], h: [(x1 - x0) / 2, top / 2, (z1 - z0) / 2] });
const rock = (x0: number, x1: number, z0: number, z1: number) => box(x0, x1, z0, z1, 3.8);
/** Low enough to put people on, too high to step over. */
const stone = (x0: number, x1: number, z0: number, z1: number) => box(x0, x1, z0, z1, 1.2);
const water = (x0: number, x1: number, z0: number, z1: number): Rect => ({ x0, x1, z0, z1 });
/** Only the trunk is solid. Arrows and people pass under the crown. */
const tree = (x: number, z: number): Box => ({ c: [x, 1.6, z], h: [0.25, 1.6, 0.25], as: 'tree' });

/** The first yard has rock along both sides. On the others a wall may run right up to the edge. */
const narrow = { x0: -11, x1: 11 }, wide = { x0: -14, x1: 14 };

export const GROUNDS: Ground[] = [
  { id: 'yard', name: 'The Old Yard', note: 'Crags on both sides leave a wide front and two side passages.', build: narrow, terrain: () => [
    ...[-1, 1].flatMap((s): Box[] => [
      { c: [s * 7.9, 1.9, 2], h: [0.9, 1.9, 2.5] },
      { c: [s * 12.4, 2.1, 1], h: [1.6, 2.1, 5] },
    ]),
    { c: [-4.7, 0.6, -3.5], h: [2.1, 0.6, 1.1] },
    // Flank hooks for the dwarves. Keep the raiders' approach to a blocked wall clear.
    tree(-10, 18.75), tree(10, 20),
  ] },
  { id: 'ford', name: 'The Ford', purse: 220, note: 'A river with three crossings. Hold all three, or block one and thicken the others.', build: wide, terrain: () => [tree(-4.25, 18.1), tree(4.25, 18.1)],
    moats: () => [water(-14, -9.25, 9, 12), water(-6.75, -1.75, 9, 12), water(1.75, 6.75, 9, 12), water(9.25, 14, 9, 12)] },
  { id: 'switchback', name: 'The Switchback', note: 'Two long rocks make raiders weave across your front, in view the whole way.', build: wide,
    terrain: () => [rock(-14, -2, 9.5, 12), rock(3, 14, 3, 5.5)] },
  { id: 'split', name: 'Split Rock', note: 'One big rock and two equal lanes. You cannot see both from one spot.', build: wide, terrain: () => [rock(-4, 4, 6, 11)] },
  { id: 'shelf', name: 'The High Shelf', purse: 400, note: 'A wide low shelf in front of the bell. A strong base, but open on both flanks.', build: wide,
    terrain: () => [stone(-4.5, 4.5, -2.5, 0.5), rock(-14, -12, 3, 7), rock(12, 14, 3, 7)] },
  { id: 'lake', name: 'Lakeside', purse: 220, note: 'A lake covers your right, except for a thin path along the far shore.', build: wide,
    terrain: () => [rock(-14, -10, 2, 8)], moats: () => [water(5, 12, -2, 12)] },
  { id: 'ruins', name: 'Old Ruins', purse: 320, note: 'Broken low walls all over the field. Good footings for you, good cover for them.', build: wide,
    terrain: () => [stone(-9, -5, 10, 11.2), stone(3, 7, 12, 13.2), stone(-2, 1.5, 6.5, 7.7), stone(7, 10.5, 4, 5.2), stone(-11, -7.5, 2, 3.2)] },
  { id: 'gorge', name: 'The Gorge', purse: 240, note: 'One wide gorge straight ahead, and a goat path on the left that is easy to forget.', build: wide,
    terrain: () => [rock(-12, -6, 3, 13), rock(6, 14, 3, 13)] },
  { id: 'orchard', name: 'The Orchard', purse: 400, note: 'Scattered trees break up arrow lines, so spread your archers out.', build: wide,
    // Half in front of the wall and half out on the field, where every one of them is in reach of a dwarf's cable from the next. The far ones keep to the
    // building line and the flanks, because engines roll up between them. Those on building ground never move, or they would come up through saved castles.
    terrain: () => ([[-10, 12], [-5, 13], [1, 12], [6, 13.5], [11, 11], [4, 8], [-7.5, 18.2], [-2, 18.7], [3.5, 18], [8.8, 18.5], [12.7, 21.5], [-12.7, 22], [12.4, 29]] as const).map(([x, z]) => tree(x, z)) },
];
/** Saves from before there was a choice stand on the first one. */
export const groundOf = (map?: SurvivalMap): Ground => GROUNDS.find(g => g.id === map) ?? GROUNDS[0];
export const readMap = (map: unknown): SurvivalMap | undefined => GROUNDS.slice(1).find(g => g.id === map)?.id;
