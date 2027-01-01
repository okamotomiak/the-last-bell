// Pieces that move as one. Pure functions, like the rest of editing.
import {
  TOUCH, aabbHalf, cableError, contacts, controlAt, fasteningMembers, footError, isTrap, nextSet, obb, pairKey, pieceLabel, placementError, restY, sizeOf, spanOf, surfaceAt, suspensionError, wireError, isStone, unitError,
  type Blueprint, type Fastening, type OBB, type Piece, type Scenario, type Unit, type V3,
} from '../sim/model.ts';
import { remapGear } from '../sim/fittings.ts';
import { YardCopy } from './trapPlans.ts';
import { type Wall, NO_HOLD, attached, dragged, foothold, hangs, nudged, removePiece, seat, snapped, tie, turned, type Aim, type Ghost } from './editing.ts';

type Edit = (b: Blueprint) => Blueprint;
const r3 = (v: number) => +v.toFixed(3) + 0;
/** Adds the posts, deck and load that a hung part cannot be parted from. */
function whole(ids: Iterable<string>, bp: Blueprint) {
  const set = new Set(ids);
  for (let n = -1; n !== set.size;) {
    n = set.size;
    for (const p of bp.pieces) {
      const with_ = p.cargo ? [p.id, p.cargo] : p.sling ? [p.id, p.sling.left, p.sling.right, ...(p.sling.rear ? [p.sling.rear] : [])] : [];
      if (with_.some(i => set.has(i))) for (const i of with_) set.add(i);
    }
  }
  return set;
}
/** Everything that moves with this piece. Towers and traps come grouped, a group of your own goes before that. */
export function members(id: string, bp: Blueprint): string[] {
  const p = bp.pieces.find(q => q.id === id); if (!p) return bp.units?.some(u => u.id === id) ? [id] : [];
  const key = p.group ?? p.assembly;
  if (key) return bp.pieces.filter(q => (q.group ?? q.assembly) === key).map(q => q.id);
  return p.group === undefined && attached(id, bp) ? [...whole([id], bp)] : [id];
}
/** The selection: the piece itself and its group, and whatever was picked along with it. */
export function chosen(g: { sel: string | null; squad: string[]; bp: Blueprint }): string[] {
  if (!g.sel) return [];
  return g.squad.includes(g.sel) ? [...new Set(g.squad.flatMap(i => members(i, g.bp)))] : members(g.sel, g.bp);
}
const named = (p: Piece) => pieceLabel(p.id, p).replace(/ \d+$/, '');
/** Every piece of the same sort, whatever its size: all the stones, or all the posts. */
export const alike = (id: string, pieces: Piece[]) => { const p = pieces.find(q => q.id === id); return p ? pieces.filter(q => named(q) === named(p)).map(q => q.id) : []; };
/** The same in the yard, where groups stay whole: a loose stone finds the loose stones, a tower finds the other towers. */
export function similar(id: string, bp: Blueprint): string[] {
  const who = bp.units?.find(u => u.id === id); if (who) return bp.units.filter(u => u.kind === who.kind).map(u => u.id);
  const own = bp.pieces.filter(p => !p.fixed), mine = members(id, bp); if (mine.length < 2) return alike(id, own.filter(p => members(p.id, bp).length < 2));
  const parts = (ids: string[]) => own.filter(p => ids.includes(p.id)).map(named).sort().join(), want = parts(mine), out = new Set<string>();
  for (const p of own) if (!out.has(p.id)) { const all = members(p.id, bp); if (all.length === mine.length && parts(all) === want) for (const i of all) out.add(i); }
  return [...out];
}
/** True for somebody who stands in the yard, not for a piece. */
export const isPerson = (id: string, bp: Blueprint) => !!bp.units?.some(u => u.id === id);
/** The selection after picking these too. It holds people or pieces, never both: a box around a manned wall takes
 * its people, unless pieces were picked before. One that is in already goes out, with its group. */
export function pickedToo(g: { sel: string | null; squad: string[]; bp: Blueprint }, ids: string[]): { sel: string | null; squad: string[] } | null {
  const people = ids.filter(i => isPerson(i, g.bp)), pieces = ids.filter(i => g.bp.pieces.some(p => p.id === i && !p.fixed));
  const had = chosen(g), those = had.length > 0 && !isPerson(had[0], g.bp), loose = those ? (pieces.length ? pieces : people) : people.length ? people : pieces; if (!loose.length) return null;
  const was = had.length && isPerson(had[0], g.bp) === isPerson(loose[0], g.bp) ? had : [];
  const off = loose.length === 1 && was.includes(loose[0]) ? members(loose[0], g.bp) : [], now = off.length ? was.filter(i => !off.includes(i)) : [...new Set([...was, ...loose])];
  return { squad: now, sel: off.length ? now[0] ?? null : loose[0] };
}
/** The upright box around several pieces. */
export function boundsOf(list: Piece[]): OBB {
  const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (const p of list) { const o = obb(p), h = aabbHalf(o); for (const k of [0, 1, 2]) { lo[k] = Math.min(lo[k], o.c[k] - h[k]); hi[k] = Math.max(hi[k], o.c[k] + h[k]); } }
  return { c: [0, 1, 2].map(k => (lo[k] + hi[k]) / 2) as V3, h: [0, 1, 2].map(k => (hi[k] - lo[k]) / 2) as V3, ax: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] };
}
// Keep ordinary pieces on the regular brush for snapping, dragging rows and
// auto-fastening. Assemblies need a single placement with their own joints.
export function copyBrush(p: Piece, ids: string[], bp: Blueprint, wall: Wall) {
  const fresh = { ...wall, wide: 1, high: 1, plan: undefined, shape: undefined,
    postHeight: undefined, round: undefined, deadfall: undefined, swing: undefined };
  if (ids.length > 1 || p.gear || p.sling || p.cargo) {
    const set = whole(ids, bp);
    const pieces = structuredClone(bp.pieces.filter(q => set.has(q.id)));
    if (pieces.some(q => q.fixed || q.tree)) return 'Leave trees and fixed pieces out of the copy.';
    const { c, h } = boundsOf(pieces);
    for (const q of pieces) {
      q.x -= c[0]; q.y -= c[1] - h[1]; q.z -= c[2];
      delete q.wear; delete q.warp; delete q.inactive; delete q.motion;
    }
    const ties = bp.fastenings.filter(f => fasteningMembers(f).every(id => set.has(id)) &&
      (!f.rig?.lift || set.has(f.rig.lift)) && (!f.rig?.weight || set.has(f.rig.weight)));
    const plan = new YardCopy(pieces, structuredClone(ties), c[1] - h[1] > TOUCH);
    return { tool: 'logroll' as const, yaw: 0, roll: null, wall: { ...fresh, plan } };
  }
  const { kind, cut, sawn, pitch, spikes, rim, slate } = p;
  const shape = cut || pitch || spikes || rim ? structuredClone({
    kind, ...(cut && { cut }), ...(sawn && { sawn }), ...(pitch && { pitch }),
    ...(spikes && { spikes }), ...(rim && { rim }), ...(slate && { slate }),
  }) : undefined;
  return { tool: kind, yaw: p.yaw, roll: p.roll ?? null, wall: {
    ...fresh, shape, round: p.round, postHeight: p.postHeight,
    ...(kind === 'roof' && { span: spanOf(p), slate, bare: false }),
    steps: kind === 'stairs' ? (p.rise ?? 6) : wall.steps,
  } };
}
/** True when these are one group already, no more and no less. */
export const grouped = (ids: string[], bp: Blueprint) => ids.length > 1 && members(ids[0], bp).length === ids.length && members(ids[0], bp).every(i => ids.includes(i));
export const group = (ids: string[]): Edit => b => {
  const set = whole(ids, b), name = nextSet(b.pieces);
  return set.size < 2 || b.pieces.some(p => p.fixed && set.has(p.id)) ? b : { ...b, pieces: b.pieces.map(p => (set.has(p.id) ? { ...p, group: name } : p)) };
};
export const ungroup = (ids: string[]): Edit => b => ({ ...b, pieces: b.pieces.map(p => (ids.includes(p.id) ? { ...p, group: '' } : p)) });
export const removeAll = (ids: string[], sc: Scenario): Edit => b => seat(ids.reduce((n, id) => removePiece(id)(n), b), sc);

type Step = { dx?: number; dz?: number; yaw?: number; lift?: number };
/** One rigid move of several pieces: joints between them stay as they are, whatever they are. */
export function shift(ids: string[], by: Step, bp: Blueprint, sc: Scenario): Ghost[] {
  const set = new Set(ids), mine = bp.pieces.filter(p => set.has(p.id)), rest = bp.pieces.filter(p => !set.has(p.id));
  const [dx, dz, yaw] = [by.dx ?? 0, by.dz ?? 0, by.yaw ?? 0], a = (yaw * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const mid = (k: 'x' | 'z') => { const v = mine.map(p => p[k]); return r3((Math.min(...v) + Math.max(...v)) / 2); }, [mx, mz] = [mid('x'), mid('z')];
  const spin = (x: number, z: number): [number, number] => [r3(x * c + z * s), r3(z * c - x * s)];
  const at = (x: number, z: number) => { const [u, v] = spin(x - mx, z - mz); return { x: r3(mx + u + dx), z: r3(mz + v + dz) }; };
  const moved = mine.map(p => ({ ...p, ...at(p.x, p.z), yaw: (p.yaw + yaw + 360) % 360 }));

  // Whatever stood on the ground or on something else has to stand on something level again.
  // A plate left hanging on its own comes down onto whatever is below.
  const drops = mine.length === 1 && !!footError(mine[0], bp.pieces, sc.terrain);
  const gap = mine.map(p => (drops ? 0 : p.y - restY(p, rest, sc.terrain))), low = Math.min(...gap), feet = gap.map(g => g < Math.max(low, 0) + 0.05);
  const rise = moved.map((p, i) => r3(restY(p, rest, sc.terrain) - (mine[i].y - gap[i]))).filter((_, i) => feet[i]);
  let error: string | null = null;
  if (Math.max(...rise) - Math.min(...rise) > 0.04) error = 'The group needs level ground';
  let dy = Math.max(...rise);
  // Down as far as the ground, never through it.
  if (by.lift) dy = r3(Math.max(dy + by.lift, ...moved.map((p, i) => (isTrap(p.kind) || p.kind === 'brace' || p.kind === 'wedge' ? -Infinity : restY(p, rest, sc.terrain) - mine[i].y))));
  for (const p of moved) p.y = r3(p.y + dy);
  const index = new Map(moved.map(p => [p.id, p])), pieces = bp.pieces.map(p => index.get(p.id) ?? p);
  if (mine.some(p => p.fixed || p.inactive)) error = mine.some(p => p.fixed) ? 'That belongs to the castle' : 'Restore this trap first';
  moved.forEach((p, i) => {
    if (yaw && p.gear) p.gear = remapGear(p.gear, new Map(bp.pieces.map(q => [q.id, q.id])), new Map(bp.fastenings.map(f => [f.id, f.id])), ([x, y, z]) => { const [u, v] = spin(x, z); return [u, y, v]; });
    if (!by.lift && feet[i] && low < 0.05 && isStone(p.kind) && p.y - sizeOf(p)[1] / 2 - surfaceAt(p.x, p.z, rest, sc.terrain) > 0.04) error ??= 'Part of the base hangs over the edge';
    error ??= placementError(p, p.mounted ? pieces : rest, sc, bp.rubble);
    // A move that would leave a fitting in midair says so now, not when the siege should start. One that hung there before may go anywhere.
    if (p.gear && !footError(mine[i], bp.pieces, sc.terrain)) error ??= footError(p, pieces, sc.terrain);
  });

  // Joints inside the group go along unchanged, turned with it. Joints to the rest hold only where the two still touch.
  const touching = (list: Piece[]) => new Set(contacts(list, sc.terrain).map(k => pairKey(k.a, k.b))), had = touching(bp.pieces), has = touching(pieces);
  const kept = bp.fastenings.flatMap((f): Fastening[] => {
    const who = fasteningMembers(f), all = who.every(i => set.has(i)); if (!who.some(i => set.has(i))) return [f];
    if (!all && f.cable) { if (cableError(f, pieces)) error ??= 'A rope ties this to something else. Take it off, or group both ends'; return [f]; }
    if (!all || (f.b === 'ground' && !f.rig)) return has.has(pairKey(f.a, f.b)) || (all && !had.has(pairKey(f.a, f.b))) ? [f] : [];
    if (!f.rig) return [f];
    const [rx, rz] = spin(f.rig.dx, f.rig.dz), rig = { ...f.rig, dx: rx, dz: rz }, p = index.get(f.a)!;
    if (rig.wire) {
      rig.wire = [...spin(rig.wire[0], rig.wire[1]), ...spin(rig.wire[2], rig.wire[3])];
      rig.dx = (rig.wire[0] + rig.wire[2]) / 2; rig.dz = (rig.wire[1] + rig.wire[3]) / 2;
      error ??= wireError(p, sc, rig);
    } else { const [x, , z] = controlAt(p, sc, rig); if (rig.mode !== 'weak' && Math.hypot(x - p.x - rig.dx, z - p.z - rig.dz) > 0.001) error ??= 'Keep the release inside the build area'; }
    return [{ ...f, rig }];
  });
  if (!error && mine.some(p => p.sling || p.cargo)) error = suspensionError(pieces);
  // Traps keep the ties they were drawn with. Anything else is tied to what it now stands against, as a single piece is.
  const trap = mine.some(p => p.assembly || p.sling || p.cargo || p.gear);
  const ties = trap || error ? [] : tie(ids, pieces, kept, sc, 'rope').filter(f => (f.b === 'ground' ? !had.has(pairKey(f.a, f.b)) : !(set.has(f.a) && set.has(f.b))));
  if ((by.lift ?? 0) > 0 && !error && low + dy - Math.max(...rise) > 0.05 && !hangs(moved.filter((_, i) => feet[i]), rest, [...kept, ...ties])) error = NO_HOLD;

  // Defenders on top come along.
  const riders = (bp.units ?? []).filter(u => { const y = surfaceAt(u.x, u.z, bp.pieces, sc.terrain, 0.12, u.y + 0.05); return Math.abs(y - u.y) < 0.05 && surfaceAt(u.x, u.z, rest, sc.terrain, 0.12, u.y + 0.05) < y - 0.05; })
    .map((u): Unit => ({ ...u, ...at(u.x, u.z), y: r3(u.y + dy), yaw: (u.yaw + yaw + 360) % 360 }));
  for (const u of riders) error ??= unitError(u, pieces, (bp.units ?? []).filter(v => !riders.some(w => w.id === v.id)), sc);
  const ghosts: Ghost[] = [...moved.map(piece => ({ piece, error })), ...riders.map(unit => ({ unit, error }))];
  if (!error) ghosts[0].assembly = { base: bp, next: seat({ ...bp, pieces, units: (bp.units ?? []).map(u => riders.find(r => r.id === u.id) ?? u), fastenings: [...kept, ...ties] }, sc) };
  return ghosts;
}
/** Several people moved or turned together. Each keeps their place among the others and stands on whatever is there. */
function shiftPeople(ids: string[], by: Step, bp: Blueprint, sc: Scenario): Ghost[] {
  const mine = bp.units.filter(u => ids.includes(u.id)), a = ((by.yaw ?? 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const mid = (k: 'x' | 'z') => { const v = mine.map(u => u[k]); return (Math.min(...v) + Math.max(...v)) / 2; }, [mx, mz] = [mid('x'), mid('z')];
  const moved = new Map(mine.map(u => { const dx = u.x - mx, dz = u.z - mz, x = r3(mx + dx * c + dz * s + (by.dx ?? 0)), z = r3(mz + dz * c - dx * s + (by.dz ?? 0)); return [u.id, { ...u, x, z, y: foothold(u, x, z, bp, sc), yaw: (u.yaw + (by.yaw ?? 0) + 360) % 360 }] as const; }));
  const units = bp.units.map(u => moved.get(u.id) ?? u), ghosts: Ghost[] = [...moved.values()].map(unit => ({ unit, error: unitError(unit, bp.pieces, units, sc) }));
  if (!ghosts.some(g => g.error)) ghosts[0].assembly = { base: bp, next: { ...bp, units } };
  // Nobody goes when somebody cannot, and the reason is the first thing in the list.
  return ghosts.sort((a, b) => Number(!!b.error) - Number(!!a.error));
}
const people = (ids: string[], bp: Blueprint) => ids.length > 1 && ids.every(i => isPerson(i, bp));
const one = (g: Ghost | null) => g && [g];
/** Turning, raising or tilting. A single piece keeps the rules it always had. */
export const turnedAll = (ids: string[], by: Step & { roll?: number }, bp: Blueprint, sc: Scenario) =>
  ids.length < 2 ? one(turned(ids[0], by, bp, sc)) : people(ids, bp) ? (by.yaw ? shiftPeople(ids, { yaw: by.yaw }, bp, sc) : null) : by.roll ? null : shift(ids, by, bp, sc);
export const nudgedAll = (ids: string[], dx: number, dz: number, bp: Blueprint, sc: Scenario) =>
  ids.length < 2 ? one(nudged(ids[0], dx, dz, bp, sc)) : people(ids, bp) ? shiftPeople(ids, { dx, dz }, bp, sc) : shift(ids, { dx, dz }, bp, sc);
/** `id` is the piece under the cursor. It lines up with its neighbours, the others follow. */
export function draggedAll(id: string, ids: string[], a: Aim, bp: Blueprint, sc: Scenario, free = false) {
  const u = people(ids, bp) ? bp.units.find(v => v.id === id) : undefined, to = u && dragged(id, a, bp, sc, free)?.unit; if (u && to) return shiftPeople(ids, { dx: to.x - u.x, dz: to.z - u.z }, bp, sc);
  const p = bp.pieces.find(q => q.id === id); if (ids.length < 2 || !p) return one(dragged(id, a, bp, sc, free));
  const [x, z] = snapped(p.kind, p.yaw, a.x, a.z, bp.pieces.filter(q => !ids.includes(q.id)), sc, id, p.roll, free);
  return shift(ids, { dx: x - p.x, dz: z - p.z }, bp, sc);
}
