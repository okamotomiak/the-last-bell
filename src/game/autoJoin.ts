// Placement assistance belongs to the free-build editor. Recipes, lessons and
// saved plans already specify exactly which parts must be able to move.
import { sized } from './workshopEdits.ts';
import { room, centre, half, round } from './designer.ts';
import { canFasten, fasteningMembers, obb, placementError, touch, type Blueprint, type Piece, type V3 } from '../sim/model.ts';

export type Binding = 'iron' | 'rope';
export function framePart(p: Piece) {
  return (
    !p.gear &&
    !p.tree &&
    !p.sling &&
    !p.cargo &&
    !p.mounted &&
    !p.fixed &&
    (p.kind === 'post' || p.kind === 'plank' || p.kind === 'merlon' || (p.kind === 'beam' && !!p.sawn))
  );
}

export function freeToJoin(bp: Blueprint, id: string) {
  return !bp.fastenings.some((f) => (f.b !== 'ground' || f.cable) && fasteningMembers(f).includes(id));
}

const square = (p: Piece) => !(p.pitch || p.roll || p.yaw % 90);
const dimensions = [0, 1, 2] as const;

// Ignore corner kisses. A shared face must have some bearing in both directions.
function seat(a: Piece, b: Piece) {
  const u = half(a),
    v = half(b),
    at = centre(a),
    bt = centre(b);
  const gaps = dimensions.map((i) => Math.abs(at[i] - bt[i]) - u[i] - v[i]);
  if (gaps.some((d) => d > 0.001) || gaps.filter((d) => d > -0.025).length > 1) return null;
  return touch(obb(a), obb(b));
}

/** Snap to real faces after grid rounding. Never move the hidden depth plane.
 * Front and Side can also aim at the side of an upright or under a deck. */
export function snapFrame(
  bp: Blueprint,
  p: Piece,
  aim: V3,
  axis: number,
  scale: number,
  mode: 'place' | 'move' | 'fitPost' = 'place',
): Piece {
  if (!framePart(p) || !square(p)) return p;
  const reach = Math.min(0.32, Math.max(0.13, 12 / scale));
  const h = half(p),
    pos = centre(p);
  const options: { part: Piece; score: number }[] = [];
  for (const q of bp.pieces) {
    if (q.id === p.id || !framePart(q) || !square(q)) continue;
    const c = centre(q),
      r = half(q);
    if ([0, 2].some((i) => Math.abs(c[i] - pos[i]) > h[i] + r[i] + reach)) continue;
    const align = (i: number) => {
      if (i === axis) return pos[i];
      const inset = Math.abs(r[i] - h[i]);
      const points = [c[i], c[i] - inset, c[i] + inset];
      const nearest = points.reduce((a, b) => (Math.abs(a - aim[i]) < Math.abs(b - aim[i]) ? a : b));
      return Math.abs(nearest - aim[i]) <= reach ? nearest : pos[i];
    };
    const offer = (x: number, y: number, z: number, score: number, shape = p) => {
      const part = { ...shape, x: round(x), y: round(y), z: round(z) };
      if (part.y >= half(part)[1] - 0.00001 && seat(part, q)) options.push({ part, score });
    };
    const above = c[1] + r[1] + h[1],
      below = c[1] - r[1] - h[1];
    const upright = p.kind === 'post' && mode !== 'move' && axis !== 1;
    const across = axis === 0 ? 2 : 0;
    const outside = upright && Math.abs(aim[across] - c[across]) > r[across];
    const clearance = c[1] - r[1];
    // Only a fresh, default post can be cut to fit. Never resize a part on drag.
    const support =
      upright &&
      !outside &&
      aim[1] < clearance - 0.05 &&
      clearance >= 0.4 &&
      (Math.abs(below - h[1]) < 0.001 || (mode === 'fitPost' && q.kind === 'plank'));
    if (support) {
      const fit = mode === 'fitPost';
      offer(align(0), fit ? clearance / 2 : h[1], align(2), -1, fit ? sized(p, 1, clearance) : p);
    } else if (!outside) {
      const rise = Math.abs(p.y - above);
      if (rise < (axis === 1 ? 0.001 : reach)) offer(align(0), above, align(2), rise);
    }
    if (axis !== 1 && !upright && Math.abs(p.y - below) <= reach) offer(align(0), below, align(2), Math.abs(p.y - below));
    for (const i of [0, 2]) {
      if (i === axis) continue;
      const dir = aim[i] < c[i] ? -1 : 1;
      const edge = c[i] + dir * (h[i] + r[i]);
      const distance = Math.abs(edge - pos[i]);
      // A deck overlapping the shaft in elevation fits against its near side.
      const shelf =
        axis !== 1 &&
        q.kind === 'post' &&
        p.kind !== 'post' &&
        p.y < c[1] + r[1] - reach &&
        Math.abs(aim[i] - c[i]) < h[i] + r[i];
      if (distance > reach && !shelf) continue;
      const y = upright ? h[1] : p.y;
      offer(i === 0 ? edge : align(0), y, i === 2 ? edge : align(2), distance + 0.02);
    }
  }
  return options.sort((a, b) => a.score - b.score).find(({ part }) => !placementError(part, bp.pieces, room))?.part ?? p;
}

// Build the exact same fastenings as Join, atomically with the placement.
// Only the edited member is considered, so old loose contacts stay loose.
export function joinFrame(bp: Blueprint, id: string, kind: Binding) {
  const p = bp.pieces.find((q) => q.id === id);
  const marks: { at: V3; host: Piece }[] = [];
  if (!p || !framePart(p) || !freeToJoin(bp, id)) return { bp, marks };
  const fastenings = [...bp.fastenings];
  const ids = new Set(fastenings.map((f) => f.id));
  let serial = 1;
  for (const q of bp.pieces) {
    if (p === q || !framePart(q)) continue;
    const at = seat(p, q);
    if (!at || !canFasten({ a: q.id, b: p.id, p: at }, (key) => (key === q.id ? q.kind : p.kind))) continue;
    while (ids.has('joint-' + serial)) serial++;
    fastenings.push({ id: 'joint-' + serial++, a: q.id, b: p.id, kind });
    marks.push({ at, host: q });
  }
  return { bp: marks.length ? { ...bp, fastenings } : bp, marks };
}
