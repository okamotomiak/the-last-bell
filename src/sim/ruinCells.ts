// Where the models of the village buildings come apart: the roof along its slopes, the walls at their corners and knee high.
// The view cuts the models here, and scripts/fit-ruins.ts measures the bodies in ruins.ts from the same cuts.
import type { BuildingKind, V3 } from './model.ts';

/** Keeps what lies on the side `n` points to: n . p >= at. A `rough` cut wanders, the way plaster and boards tear, and the sign tells its two sides apart. */
export interface Plane { n: V3; at: number; rough?: 1 | -1 }
/** How a part comes down: a roof slides or drops in, a wall folds over its foot, what is left of a wall leans out. */
export type Fold = 'slide' | 'drop' | 'out' | 'in' | 'stack';
export interface Cell { /** 1 goes with the roof, 2 with the walls, 3 when nothing is left standing */ stage: 1 | 2 | 3; fold: Fold; planes: Plane[]; /** the way it folds, and the way out of its flat side */ away: V3; flat: V3 }
/** The buildings whose models are cut. The others leave ordinary stones, logs and planks. */
export type CutKind = Exclude<BuildingKind, 'farm' | 'pile' | 'barracks'>;

/** The other side of the same cut. */
const flip = (p: Plane): Plane => ({ n: [-p.n[0], -p.n[1], -p.n[2]], at: -p.at, rough: p.rough && -p.rough as 1 | -1 });
const up = (at: number, rough?: 1): Plane => ({ n: [0, 1, 0], at, rough });
/** A roof with its ridge over (x, z), turned by `turn`. y at the ridge is `peak`, it falls by `slope` for every metre, and is `thick` measured straight down. */
interface House { x: number; z: number; turn: number; peak: number; slope: number; thick: number; /** from the middle to where the end walls begin */ end: number; /** from the ridge to where the side walls begin */ side: number; /** where the walls snap */ knee: number; /** a chimney on the right, and how far over the roof it is told from it */ chimney?: number }
function gabled(h: House): Cell[] {
  const c = Math.cos(h.turn), s = Math.sin(h.turn), U: V3 = [c, 0, s], W: V3 = [-s, 0, c], u0 = h.x * c + h.z * s, w0 = -h.x * s + h.z * c;
  const over = (side: number, drop: number): Plane => ({ n: [side * h.slope * U[0], 1, side * h.slope * U[2]], at: h.peak - drop + side * h.slope * u0 });
  const right = (side: number): Plane => ({ n: [side * U[0], 0, side * U[2]], at: side * u0 }), along = (side: number, at = 0): Plane => ({ n: [side * W[0], 0, side * W[2]], at: side * w0 + at, rough: side as 1 | -1 }), wall = (side: number): Plane => ({ ...right(side), at: side * u0 + h.side, rough: 1 });
  const cells: Cell[] = [], neg = (v: V3): V3 => [-v[0], -v[1], -v[2]];
  for (const side of [-1, 1]) for (const end of [-1, 1]) cells.push({ stage: 1, fold: side === end ? 'slide' : 'drop', away: side > 0 ? U : neg(U), flat: [side * h.slope * U[0], 1, side * h.slope * U[2]], planes: [right(side), along(end), over(side, h.thick), ...(h.chimney ? [flip(over(side, -h.chimney))] : [])] });
  if (h.chimney) cells.push({ stage: 1, fold: 'stack', away: U, flat: W, planes: [right(1), over(1, -h.chimney)] });
  const under = [flip(over(-1, h.thick)), flip(over(1, h.thick))];
  for (const [stage, cut] of [[2, up(h.knee, 1)], [3, flip(up(h.knee, 1))]] as const) {
    for (const end of [-1, 1]) cells.push({ stage, fold: stage === 3 || end > 0 ? 'out' : 'in', away: end > 0 ? W : neg(W), flat: W, planes: [along(end, h.end), ...under, cut] });
    for (const side of [-1, 1]) cells.push({ stage, fold: stage === 3 || side > 0 ? 'out' : 'in', away: side > 0 ? U : neg(U), flat: U, planes: [wall(side), flip(along(1, h.end)), flip(along(-1, h.end)), under[side > 0 ? 1 : 0], cut] });
    // whatever is inside: floors, shelves, what people keep there
    cells.push({ stage, fold: 'drop', away: W, flat: [0, 1, 0], planes: [flip(wall(1)), flip(wall(-1)), flip(along(1, h.end)), flip(along(-1, h.end)), ...under, cut] });
  }
  return cells;
}
/** The woodcutters' shed: one long slope towards the front, in three widths, on posts and a back wall. */
function shed(): Cell[] {
  const over: Plane = { n: [0, 1, .44], at: 1.62 }, X = (n: number, at: number): Plane => ({ n: [n, 0, 0], at, rough: n as 1 | -1 }), cells: Cell[] = [];
  const thirds: Plane[][] = [[X(-1, .38)], [X(1, -.38), X(-1, -.38)], [X(1, .38)]];
  thirds.forEach((t, i) => cells.push({ stage: 1, fold: i === 1 ? 'drop' : 'slide', away: [0, 0, i ? 1 : -1], flat: [0, 1, .44], planes: [...t, over] }));
  for (const [stage, cut] of [[2, up(.78, 1)], [3, flip(up(.78, 1))]] as const) {
    cells.push({ stage, fold: 'out', away: [0, 0, -1], flat: [0, 0, 1], planes: [{ n: [0, 0, -1], at: .62, rough: -1 }, flip(over), cut] });
    for (const s of [-1, 1]) cells.push({ stage, fold: stage === 2 && s < 0 ? 'in' : 'out', away: [s, 0, 0], flat: [1, 0, 0], planes: [X(s, .6), { n: [0, 0, 1], at: -.62, rough: 1 }, flip(over), cut] });
    cells.push({ stage, fold: 'drop', away: [0, 0, 1], flat: [0, 1, 0], planes: [X(1, -.6), X(-1, -.6), { n: [0, 0, 1], at: -.62, rough: 1 }, flip(over), cut] });
  }
  return cells;
}
/** The stone yard: its crane breaks at two heights, and the heap of stones beside it slumps last. */
function crane(): Cell[] {
  const right: Plane = { n: [1, 0, 0], at: .02 }, low = up(.8, 1), high = up(1.62, 1), back: V3 = [0, 0, -1];
  return [
    { stage: 1, fold: 'out', away: [0, 0, 1], flat: [1, 0, 0], planes: [right, high] },
    { stage: 2, fold: 'out', away: [1, 0, 0], flat: [1, 0, 0], planes: [right, low, flip(high)] },
    { stage: 3, fold: 'out', away: back, flat: [1, 0, 0], planes: [right, flip(low)] },
    { stage: 3, fold: 'drop', away: [-1, 0, 0], flat: [0, 1, 0], planes: [flip(right), { n: [0, 0, 1], at: .1, rough: 1 }] },
    { stage: 3, fold: 'drop', away: [-1, 0, 0], flat: [0, 1, 0], planes: [flip(right), { n: [0, 0, -1], at: -.1, rough: -1 }] },
  ];
}
export const CELLS: Record<CutKind, Cell[]> = {
  house: gabled({ x: 0, z: 0, turn: 0, peak: 2.85, slope: 1, thick: .34, end: .74, side: .84, knee: .78, chimney: .16 }),
  store: gabled({ x: 0, z: 0, turn: 0, peak: 2.72, slope: 1, thick: .3, end: .56, side: .62, knee: .74 }),
  healer: gabled({ x: .07, z: -.3, turn: .245, peak: 2.26, slope: .93, thick: .26, end: .72, side: .72, knee: .68, chimney: .3 }),
  study: gabled({ x: 0, z: 0, turn: Math.PI / 2, peak: 2.48, slope: 1.1, thick: .28, end: .86, side: .5, knee: .7 }),
  lumber: shed(), quarry: crane(),
};
/** How far a rough cut strays at this place, m. Both sides of a cut ask here, so they still fit together. */
export const stray = (x: number, y: number, z: number) => .055 * Math.sin(x * 9.1 + z * 5.3 + y * 2.1) + .04 * Math.sin(z * 17.7 - x * 13.3 + y * 11.9) + .022 * Math.sin((x + z) * 37 + y * 29);
/** A worn roof gives in the middle before it goes, m. `k` runs from 0 to 1. The shader does the same, see RISE in material.ts. */
export const SAG = { from: .22, to: .55, deep: .24 };
export const sag = (x: number, y: number, z: number, k: number) => { const t = Math.min(1, Math.max(0, (y - 1.25) / 1.1)); return k * SAG.deep * t * t * (3 - 2 * t) * Math.exp(-1.1 * (x * x + z * z)); };
