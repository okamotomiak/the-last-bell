// A bay carries all the courses above its footing. The same cuts drive Rapier,
// walking surfaces and the reconstructed castle at any point in the replay.
import type { Box, Scenario, V3 } from './model.ts';

export const bottom = (b: Box) => b.c[1] - b.h[1];
export const top = (b: Box) => b.c[1] + b.h[1];
export interface Bay {
  index: number; seed: number; id: string; kind: NonNullable<Box['as']>; boxes: Box[]; source: Box[];
  base: number; crown: number; supports: number[];
}
export interface MasonryState { index: number; height: number; wear: number; fallen?: Box; loose?: number[]; cracked?: [number, number][]; roofLost?: boolean }
/** How high a gate arch is inside, from the ground it stands on: a golem goes through upright, and so does a Dornak with bowmen on its back (COLOSSUS in nav.ts). */
const ARCH = 4.9;
export const permanent = (b: Box) => !b.as || b.as === 'court' || b.as === 'tree' || b.as === 'hill';

/** The roof over a tower that is `a` from its middle to its face: how far it reaches, and how tall it is. */
export const roofOf = (a: number, land: Scenario['land']) => ({ r: a + 0.24, h: a * (land === 'ice' ? 3.3 : 2.35) + 1 });

/** A wall that runs back from the raiders, along z. */
export const deep = (b: Box) => b.h[2] > 3 * b.h[0];
export function bays(s: Scenario): Bay[] {
  const all = [...s.terrain, ...(s.scenery ?? [])].filter(t => t.as), result: Bay[] = [];
  for (let i = 0; i < all.length; i++) {
    const b = all[i], kind = b.as, seed = i;
    if (!kind || permanent(b)) continue;
    const group = [b], next = all[i + 1];
    // The facing stones and the walk behind them share a foundation.
    if (kind === 'wall' && next?.as === 'parapet' && (next.c[0] === b.c[0] && next.h[0] === b.h[0] || deep(b) && next.c[2] === b.c[2] && next.h[2] === b.h[2])) group.push(all[++i]);
    if (kind === 'step') while (group.length < 4 && all[i + 1]?.as === 'step' && top(all[i + 1]) > top(all[i])) group.push(all[++i]);
    const n = kind === 'keep' ? 4 : kind === 'abbey' ? 3 : kind === 'wall' || kind === 'parapet' ? Math.ceil(b.h[deep(b) ? 2 : 0] * 2 / 3) : 1;
    for (let j = 0; j < n; j++) {
      const boxes = group.map((t): Box => {
        const [x, y, z] = t.c, [a, h, d] = t.h;
        // Leave clearance for the gate, the ram and the largest beasts under the arch.
        if (kind === 'arch') { const under = bottom(t) + ARCH; return { ...t, c: [x, (under + top(t)) / 2, z], h: [a, (top(t) - under) / 2, d] }; }
        if (n > 1 && deep(b)) return { ...t, c: [x, y, z - d + (2 * j + 1) * d / n], h: [a, h, d / n] };
        return n === 1 ? t : { ...t, c: [x - a + (2 * j + 1) * a / n, y, z], h: [a / n, h, d] };
      });
      const index = result.length;
      result.push({ index, seed, id: 'masonry-' + (index + 1), kind, boxes, source: group, base: bottom(boxes[0]), crown: Math.max(...boxes.map(top)), supports: [] });
    }
  }
  for (const b of result) {
    if (b.kind === 'arch') b.supports = result.filter(o => o.kind === 'tower' && Math.abs(o.boxes[0].c[2] - b.boxes[0].c[2]) < 2 &&
      Math.abs(Math.abs(o.boxes[0].c[0] - b.boxes[0].c[0]) - o.boxes[0].h[0] - b.boxes[0].h[0]) < 0.3).map(o => o.index);
    if (b.kind === 'spire') b.supports = result.filter(o => o.kind === 'abbey' && Math.abs(o.boxes[0].c[0] - b.boxes[0].c[0]) < o.boxes[0].h[0]).map(o => o.index);
  }
  return result;
}

export function remaining(b: Bay, height: number): Box[] {
  if (height >= b.crown) return b.boxes;
  if (height <= b.base) return [];
  return b.boxes.map(t => {
    const h = (Math.min(height, top(t)) - bottom(t)) / 2;
    return { ...t, c: [t.c[0], bottom(t) + h, t.c[2]] as V3, h: [t.h[0], h, t.h[2]] as V3, roof: undefined };
  });
}
