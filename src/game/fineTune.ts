// Changing a placed piece by hand while building: longer, taller, turned, tilted. Pure functions, like the rest of editing.
// The trap designer has more of this. Sizes here go in whole steps and stay within what a castle needs.
import {
  HIGHEST, POST_HEIGHTS, SPEC, aabbHalf, cableError, contacts, cutKinds, fasteningMembers, isStone, label, obb, pairKey, placementError, pruneFastenings, restY, sizeOf, stoneUnits, surfaceAt, suspensionError, tilted, unitError, wireError,
  type Blueprint, type ContactSpot, type Piece, type Scenario, type Unit, type V3,
} from '../sim/model.ts';
import { add, mul } from '../sim/math.ts';
import { attached, movedGhost, seat, tie, type Ghost } from './editing.ts';
import { measures, sized } from './workshopEdits.ts';

type Axis = 0 | 1 | 2;
/** One end of a piece that can be pulled. `dir` points outwards, `at` is where that end is now. */
export interface Dial { key: string; name: string; axis: Axis; sign: 1 | -1; step: number; dir: V3; at: V3 }
export interface Change { ghosts: Ghost[]; error: string | null; /** joints that no longer meet */ lost: number }

const r3 = (v: number) => +v.toFixed(3) + 0, UP: V3 = [0, 1, 0];
/** The least and the most a side can measure, m. */
export const rangeOf = (p: Piece, axis: Axis): [number, number] => [p.kind === 'post' && axis === 1 ? .6 : .3, isStone(p.kind) || p.kind === 'merlon' || (p.kind === 'plank' && axis === 2) ? 3 : 8];
const roped = (id: string, bp: Blueprint) => attached(id, bp) || bp.fastenings.some(f => (f.cable || f.rig) && fasteningMembers(f).includes(id));
const resizable = (p: Piece, bp: Blueprint) => !p.fixed && !p.inactive && !p.gear && !p.tree && !p.sling && !p.cargo && cutKinds.some(k => k === p.kind) && !roped(p.id, bp);

/** The ends of a piece that can be pulled. Thickness stays with the trap designer. */
export function dialsOf(p: Piece, bp: Blueprint): Dial[] {
  if (!resizable(p, bp)) return [];
  const o = obb(p), out: Dial[] = [];
  for (const [name, axis, step] of measures(p)) {
    if (/thickness|depth/i.test(name) || (name === 'Diameter' && !p.round)) continue;
    const tall = p.round || axis === 1, along = p.round ? UP : o.ax[axis];
    for (const sign of tall ? [1] as const : [1, -1] as const) {
      const dir = mul(along, sign); out.push({ key: `${axis}${sign}`, name, axis, sign, step, dir, at: add(o.c, mul(dir, sizeOf(p)[axis] / 2)) });
    }
  }
  return out;
}
/** Sizes that are in the shop anyway go without a cut of their own. */
function plain(p: Piece): Piece {
  if (!p.cut || p.sawn || p.round || p.slate) return p;
  const { cut, ...rest } = p, same = (s: readonly number[]) => s.every((n, i) => Math.abs(n - cut[i]) < 1e-6);
  if (p.kind !== 'post') return same(SPEC[p.kind].size) ? rest : p;
  const h = POST_HEIGHTS.find(h => same([SPEC.post.size[0], h, SPEC.post.size[2]])); return h === undefined ? p : h === POST_HEIGHTS[0] ? rest : { ...rest, postHeight: h };
}
/** The far end stays where it is. */
function pulled(p: Piece, axis: Axis, sign: number, by: number): Piece {
  const [x, y, z] = add([p.x, p.y, p.z], mul(p.round ? UP : obb(p).ax[axis], sign * by / 2)); return plain({ ...sized(p, axis, sizeOf(p)[axis] + by), x: r3(x), y: r3(y), z: r3(z) });
}

const met = new WeakMap<Piece[], ContactSpot[]>();
const meets = (bp: Blueprint, sc: Scenario) => { let c = met.get(bp.pieces); if (!c) met.set(bp.pieces, c = contacts(bp.pieces, sc.terrain)); return c; };
/** What goes up and down with the top of a piece: whatever lies on it, and the other posts under that grow or shrink by as much. */
function carried(p: Piece, bp: Blueprint, sc: Scenario): { ride: Set<string>; grow: Set<string>; error: string | null } {
  const by = new Map(bp.pieces.map(q => [q.id, q])), half = new Map<string, number>(), h = (q: Piece) => { let v = half.get(q.id); if (v === undefined) half.set(q.id, v = aabbHalf(obb(q))[1]); return v; };
  const on = new Map<string, string[]>(), under = new Map<string, string[]>(), grounded = new Set<string>(), put = (m: Map<string, string[]>, k: string, v: string) => { m.set(k, [...(m.get(k) ?? []), v]); };
  for (const c of meets(bp, sc)) {
    if (c.b === 'ground') { grounded.add(c.a); continue; }
    const a = by.get(c.a)!, b = by.get(c.b)!, lies = (top: Piece, low: Piece) => Math.abs(top.y - h(top) - low.y - h(low)) < .05;
    if (lies(a, b)) { put(on, b.id, a.id); put(under, a.id, b.id); } else if (lies(b, a)) { put(on, a.id, b.id); put(under, b.id, a.id); }
  }
  const ride = new Set<string>(), grow = new Set([p.id]), why = (error: string) => ({ ride, grow, error });
  for (let n = 0; n !== ride.size + grow.size;) {
    n = ride.size + grow.size;
    for (const id of [...grow, ...ride]) for (const o of on.get(id) ?? []) { if (o === p.id) return why('It holds up what it stands on'); if (!ride.has(o)) { ride.add(o); grow.delete(o); n = -1; } }
    if (n < 0) continue;
    for (const id of [...ride]) {
      if (grounded.has(id)) return why(`${label(id)} also rests on the ground`);
      for (const b of under.get(id) ?? []) {
        if (ride.has(b) || grow.has(b)) continue; const q = by.get(b)!;
        if (q.kind === 'post' && !tilted(q) && resizable(q, bp)) grow.add(b); else if (under.has(b) && !grounded.has(b)) ride.add(b); else return why(`${label(id)} also rests on ${label(b)}`);
      }
    }
  }
  return { ride, grow, error: null };
}

/** The piece with one side `by` metres longer or shorter. Nothing changes until the first ghost is applied. */
export function resized(p: Piece, dial: Pick<Dial, 'axis' | 'sign'>, by: number, bp: Blueprint, sc: Scenario): Change | null {
  if (!by || !resizable(p, bp)) return null;
  const { axis, sign } = dial, up = (p.round ? UP : obb(p).ax[axis])[1] * sign > .99, own = pulled(p, axis, sign, by), moved = new Map([[p.id, own]]);
  const { ride, grow, error: held } = up ? carried(p, bp, sc) : { ride: new Set<string>(), grow: new Set<string>(), error: null };
  let error = held;
  for (const q of bp.pieces) if (q.id !== p.id) {
    if (grow.has(q.id)) { if (sizeOf(q)[1] + by < rangeOf(q, 1)[0] - 1e-6) error ??= `${label(q.id)} would be too short`; else moved.set(q.id, pulled(q, 1, 1, by)); }
    else if (ride.has(q.id)) { if (q.fixed) error ??= 'That belongs to the castle'; moved.set(q.id, { ...q, y: r3(q.y + by) }); }
  }
  const pieces = bp.pieces.map(q => moved.get(q.id) ?? q), rest = bp.pieces.filter(q => !moved.has(q.id));
  const stones = (list: Piece[]) => list.reduce((n, q) => n + stoneUnits(q), 0); if (stones(pieces) > Math.max(sc.stoneSupply, stones(bp.pieces))) error ??= 'Stone limit';
  for (const q of moved.values()) { if (error) break; error = by > 0 && q.y + aabbHalf(obb(q))[1] > HIGHEST ? 'Too high' : placementError(q, pieces, sc, bp.rubble); }
  if (!error) for (const f of bp.fastenings) if ((f.cable || f.rig?.wire) && fasteningMembers(f).some(i => moved.has(i))) error ??= f.cable ? cableError(f, pieces) : wireError(pieces.find(q => q.id === f.a)!, sc, f.rig!);
  if (!error && [...moved.values()].some(q => q.sling || q.cargo)) error = suspensionError(pieces);

  // Whoever stands on what goes up goes up with it.
  const riders = !up ? [] : (bp.units ?? []).filter(u => { const y = surfaceAt(u.x, u.z, bp.pieces, sc.terrain, .12, u.y + .05); return Math.abs(y - u.y) < .05 && surfaceAt(u.x, u.z, rest, sc.terrain, .12, u.y + .05) < y - .05; }).map((u): Unit => ({ ...u, y: r3(u.y + by) }));
  const others = (bp.units ?? []).filter(u => !riders.some(r => r.id === u.id)); for (const u of riders) error ??= unitError(u, pieces, others, sc);
  const ghosts: Ghost[] = [...[...moved.values()].map(piece => ({ piece, error })), ...riders.map(unit => ({ unit, error }))];
  if (error) return { ghosts, error, lost: 0 };
  const kept = pruneFastenings(pieces, bp.fastenings, sc.terrain), had = new Set(meets(bp, sc).map(c => pairKey(c.a, c.b)));
  // What only now meets is tied, as with a piece that is moved. What touched before and was left loose stays loose.
  const ties = tie([...moved.keys()], pieces, kept, sc, 'rope').filter(f => !had.has(pairKey(f.a, f.b)));
  ghosts[0].assembly = { base: bp, next: seat({ ...bp, pieces, units: (bp.units ?? []).map(u => riders.find(r => r.id === u.id) ?? u), fastenings: [...kept, ...ties] }, sc) };
  return { ghosts, error, lost: bp.fastenings.length - kept.length };
}
/** How far a side can really go, in whole steps from the size it has. */
export function stepped(p: Piece, dial: Dial, by: number, step = dial.step): number {
  const now = sizeOf(p)[dial.axis], [least, most] = rangeOf(p, dial.axis), n = Math.round(by / step);
  let k = n; while (k < 0 && now + k * step < least - 1e-6) k++; while (k > 0 && now + k * step > most + 1e-6) k--;
  return r3(k * step);
}

/** Logs and boards can lean. Stones lie flat, and a leaning post is a brace. */
export const leans = (p: Piece, bp: Blueprint) => (p.kind === 'beam' || p.kind === 'brace' || p.kind === 'plank') && resizable(p, bp);
export function leaned(p: Piece, by: number, bp: Blueprint, sc: Scenario): Change | null {
  if (!by || !leans(p, bp)) return null;
  const { roll: was, ...rest } = p, roll = ((((was ?? 0) + by) % 360) + 360) % 360, q: Piece = roll || p.kind === 'brace' ? { ...rest, roll } : rest;
  // What rested on something still does. What hung in the air keeps its middle.
  const low = Math.abs(p.y - restY(p, bp.pieces, sc.terrain)) < .05; q.y = r3(Math.max(aabbHalf(obb(q))[1], low ? restY(q, bp.pieces, sc.terrain) : p.y));
  const g = movedGhost(q, bp, sc); return { ghosts: [g], error: g.error, lost: 0 };
}
