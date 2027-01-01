// Blender's way of moving, turning and resizing, kept apart from the drawing so it can be tested.
// Blender counts Z as up. Its axes stay right handed here: X right, Y away from the Front view, Z up.
import { Vector3 } from 'three';
import { canTilt, pieceQ, sizeOf, type Blueprint, type Piece, type V3 } from '../../sim/model.ts';
import { add, dot, mul, rot, sub } from '../../sim/math.ts';
import { centre, locate, round } from '../designer.ts';
import { nameOf } from '../keys.ts';
import { measures, scaleParts, shiftParts, sizeAlong, spinParts, type Change } from '../workshopEdits.ts';
import { gap, onSegment, type Space, type Viewpoint, type XY } from './designerSpace.ts';

export type Grip = 'move' | 'turn' | 'size';
export const AXES: V3[] = [[1, 0, 0], [0, 0, -1], [0, 1, 0]];
const names = ['X', 'Y', 'Z'];
/** One move, turn or resize while it is going on. `axis` holds one index, or two for a plane. */
export type Op = {
  kind: Grip;
  axis?: number[];
  local?: boolean;
  typed: string;
  start?: XY;
  fine?: boolean;
  handle?: boolean;
};
export type Handle = { kind: Grip; axis: number; at: XY; line: XY[] };

type Press = { key: string; code: string; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean };
/** What a key does to the current move. 'set' keeps it, 'drop' puts everything back, null means the key is not ours. */
export function press(op: Op | undefined, e: Press): Op | 'set' | 'drop' | null {
  const n = e.key === ',' ? '.' : nameOf(e),
    kind = ({ G: 'move', R: 'turn', S: 'size' } as Record<string, Grip | undefined>)[n],
    held = e.ctrlKey || e.metaKey;
  if (!op) return kind && !held ? { kind, typed: '' } : null;
  if (n === 'Escape' || (held && n === 'Z')) return 'drop';
  if (n === 'Enter' || n === 'Space') return 'set';
  if (held) return op;
  if (n === 'Shift') return { ...op, fine: true };
  if (kind) return kind === op.kind || op.handle ? op : { kind, typed: '' };
  if (n === 'Backspace') return { ...op, typed: op.typed.slice(0, -1) };
  if (n === '-') return { ...op, typed: op.typed[0] === '-' ? op.typed.slice(1) : '-' + op.typed };
  if (/^\d$/.test(n) || (n === '.' && !op.typed.includes('.'))) return op.typed.length < 8 ? { ...op, typed: op.typed + n } : op;
  const i = names.indexOf(n);
  if (i < 0 || op.handle) return op;
  const axis = e.shiftKey && op.kind !== 'turn' ? [0, 1, 2].filter((k) => k !== i) : [i];
  if (String(axis) !== String(op.axis)) return { ...op, axis, local: false };
  return op.local || op.kind === 'size' ? { ...op, axis: undefined, local: false } : { ...op, local: true };
}
export const typedValue = (op: Op) => (/\d/.test(op.typed) ? Number(op.typed) : undefined);

function basis(space: Space) {
  const to = (x: number, y: number, z: number) => new Vector3(x, y, z).applyQuaternion(space.camera.quaternion).toArray() as V3;
  return { right: to(1, 0, 0), up: to(0, 1, 0), viewer: to(0, 0, 1) };
}
export const direction = (i: number, p: Piece, local?: boolean): V3 => (local ? rot(pieceQ(p), AXES[i]) : AXES[i]);
/** Metres along each direction that follow the pointer from `a` to `b`. */
function drag(space: Space, at: V3, dirs: V3[], a: XY, b: XY): number[] {
  const o = space.screen(at),
    flat = dirs.map((d) => { const s = space.screen(add(at, d)); return { x: s.x - o.x, y: s.y - o.y }; }),
    x = b.x - a.x, y = b.y - a.y;
  const one = (d: XY) => {
    const n = d.x * d.x + d.y * d.y;
    // Pointing at the viewer there is nothing to follow, so up and down push and pull it.
    return n < (space.scale * 0.2) ** 2 ? (b.y - a.y) / space.scale : (x * d.x + y * d.y) / n;
  };
  if (flat.length === 1) return [one(flat[0])];
  const [u, v] = flat,
    det = u.x * v.y - u.y * v.x;
  if (Math.abs(det) > 0.05 * space.scale ** 2) return [(x * v.y - y * v.x) / det, (u.x * y - u.y * x) / det];
  return Math.hypot(u.x, u.y) > Math.hypot(v.x, v.y) ? [one(u), 0] : [0, one(v)];
}
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Degrees about `axis` that follow the pointer round the middle, counter clockwise seen from the tip. */
function sweep(space: Space, at: V3, axis: V3, a: XY, b: XY) {
  const o = space.screen(at),
    { right, up, viewer } = basis(space);
  const facing = dot(axis, viewer),
    n = Math.abs(facing) > 0.2 ? axis : viewer;
  const [p, q] = [a, b].map((pt) => {
    const flat = add(mul(right, pt.x - o.x), mul(up, o.y - pt.y));
    return sub(flat, mul(viewer, dot(n, flat) / dot(n, viewer)));
  });
  return (Math.atan2(dot(n, cross(p, q)), dot(p, q)) * 180) / Math.PI;
}
const tidy = (n: number) => String(+n.toFixed(2) || 0);
const step = (n: number, by: number) => Math.round(n / by) * by;

export type Work = { change: Change; text: string; guides: { axis: number; dir: V3 }[] };
export function work(op: Op, cursor: XY | undefined, ctx: { bp: Blueprint; ids: string[]; hub: V3; space: Space; view: Viewpoint; snap: boolean; autoDetach?: boolean }): Work | undefined {
  const { bp, ids, hub, space, view, snap } = ctx,
    p = bp.pieces.find((q) => q.id === ids[0]),
    typed = typedValue(op),
    { start, fine } = op;
  if (!p) return;
  const still = typed === undefined && (!start || !cursor),
    a = start!, b = cursor!;
  const chosen = op.axis?.map((i) => ({ axis: i, dir: direction(i, p, op.local) })) ?? [];
  const label = op.axis ? ' ' + op.axis.map((i) => names[i]).join('') + (op.local ? ' (own axis)' : '') : '';
  const done = (change: Change, text: string): Work => ({ change, text, guides: chosen });
  if (op.kind === 'turn') {
    // Seen from an angle, a plain R spins the part on the floor. The flat views turn it as drawn.
    const axis = chosen[0]?.dir ?? (view === 'Angle' ? AXES[2] : basis(space).viewer);
    const raw = still ? 0 : typed ?? sweep(space, hub, axis, a, b);
    const degrees = typed ?? (snap ? step(raw, fine ? 1 : 5) : +raw.toFixed(1));
    return done(spinParts(bp, ids, axis, degrees), 'Rotate' + label + ' · ' + tidy(degrees) + '°');
  }
  if (op.kind === 'size') {
    const o = space.screen(hub);
    const factor = still ? 1 : typed ?? gap(b, o) / Math.max(12, gap(a, o));
    const change = factor === 1 ? { bp } : scaleParts(bp, ids, op.axis && chosen.map((c) => c.dir), factor, snap && !fine && typed === undefined);
    const now = change.bp.pieces.find((q) => q.id === p.id)!;
    const sizes = op.axis ? chosen.map((c) => sizeAlong(p, c.dir)).filter((m) => !!m).filter((m, i, all) => all.findIndex((n) => n[1] === m[1]) === i) : measures(p);
    const text = sizes.map(([name, axis]) => name + ' ' + tidy(sizeOf(now)[axis]) + ' m').join(' · ');
    return done(change, 'Resize · ' + text);
  }
  const from = centre(p);
  let delta: V3 = [0, 0, 0];
  if (typed !== undefined) delta = mul(chosen[0]?.dir ?? AXES[0], typed);
  else if (!still) {
    const pull = chosen.length
      ? drag(space, hub, chosen.map((c) => c.dir), a, b).map((n, i) => mul(chosen[i].dir, n)).reduce(add)
      : sub(space.world(b, from[space.axis]), space.world(a, from[space.axis]));
    const level = fine || op.local;
    // Snapping catches the grid and the tops of other parts, as dragging does. On a tilted axis it counts even steps.
    const grid = locate(bp, p, add(from, pull), snap && !level);
    delta = sub(centre(grid), from);
    if (level) {
      const by = snap ? (fine ? 0.05 : 0.25) : 0.01;
      delta = (chosen.length ? chosen.map((c) => c.dir) : AXES).map((d) => mul(d, step(dot(pull, d), by))).reduce(add);
    } else {
      const free = chosen.length ? chosen.map((c) => AXES[c.axis].findIndex((n) => n)) : [0, 1, 2].filter((i) => i !== space.axis);
      delta = delta.map((n, i) => (free.includes(i) ? n : 0)) as V3;
    }
  }
  delta = delta.map(round) as V3;
  const change = shiftParts(bp, ids, delta, ctx.autoDetach), now = change.bp.pieces.find((q) => q.id === p.id);
  if (now && delta[1] && centre(now)[1] === from[1]) delta[1] = 0; // footed parts stay down, so the readout does too
  const shown = (op.axis ?? [0, 1, 2]).map((i) => {
    const n = tidy(dot(delta, direction(i, p, op.local)));
    return op.axis?.length === 1 ? n : names[i] + ' ' + n;
  });
  return done(change, 'Move' + (op.axis?.length === 1 ? label : op.local ? ' (own axes)' : '') + ' · ' + shown.join(' · ') + ' m');
}

/** The arrows, rings and cubes for a selection, in screen space. Ones seen end on are left out. */
export function handles(space: Space, parts: Piece[], hub: V3, show: Grip[]): Handle[] {
  const p = parts[0],
    out: Handle[] = [];
  if (!p) return out;
  const reach = Math.max(58, Math.min(96, Math.min(space.w, space.h) * 0.2)),
    metre = reach / space.scale,
    { viewer } = basis(space),
    o = space.screen(hub);
  const rooted = parts.some((q) => q.tree || q.kind === 'gate' || q.kind === 'logroll' || q.kind === 'sand');
  const point = (dir: V3, k: number) => space.screen(add(hub, mul(dir, metre * k)));
  for (const i of [0, 1, 2]) {
    if (show.includes('move') && !(i === 2 && rooted) && gap(point(AXES[i], 1), o) > reach * 0.3)
      out.push({ kind: 'move', axis: i, at: point(AXES[i], 1), line: [point(AXES[i], 0.2), point(AXES[i], 1)] });
    if (show.includes('turn') && spins(parts, i) && Math.abs(dot(AXES[i], viewer)) > 0.2) {
      const u = AXES[(i + 1) % 3], v = AXES[(i + 2) % 3], ring: V3[] = [];
      // Only the near half, unless the ring faces the viewer.
      const near = Math.abs(dot(AXES[i], viewer)) > 0.99;
      const edge = near ? 0 : Math.atan2(dot(v, viewer), dot(u, viewer)) - Math.PI / 2;
      const count = near ? 48 : 24;
      for (let k = 0; k <= count; k++) {
        const t = edge + (k / count) * Math.PI * (near ? 2 : 1);
        ring.push(add(mul(u, Math.cos(t)), mul(v, Math.sin(t))));
      }
      const line = ring.map((d) => point(d, 0.74));
      out.push({ kind: 'turn', axis: i, at: line[count >> 1], line });
    }
    const own = direction(i, p, true);
    if (show.includes('size') && sizeAlong(p, own) && gap(point(own, 1), o) > reach * 0.3)
      out.push({ kind: 'size', axis: i, at: point(own, 0.5), line: [o, point(own, 0.5)] });
  }
  return out;
}
const spins = (parts: Piece[], i: number) => parts.every((p) => !p.tree && (i === 2 || canTilt(p)));
/** The handle under the pointer. Arrows only answer near their tip, so the part itself can still be dragged. */
export function grab(list: Handle[], pt: XY, reach: number): Handle | undefined {
  let best: Handle | undefined, d = reach;
  for (const h of list) {
    const [a, b] = h.line;
    const mid = { x: a.x + (b.x - a.x) * 0.6, y: a.y + (b.y - a.y) * 0.6 };
    const far = h.kind === 'size' ? gap(pt, h.at) - 4
      : h.kind === 'move' ? Math.min(onSegment(pt, mid, b), gap(pt, b) - 6)
      : Math.min(...h.line.slice(1).map((q, i) => onSegment(pt, h.line[i], q)));
    if (far < d) { best = h; d = far; }
  }
  return best;
}
