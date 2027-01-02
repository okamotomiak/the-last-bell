// Everything that changes a blueprint: where a tool would put things, and the edits themselves. Pure functions, no React and no store.
import {
  hireCount, lockedCastle,
  cableError, fasteningMembers, wireError,
  suspensionError, canRound, roundStone, type Fastening, ARCH, ARCH_SIZE, type ArchSize, RACK, RISE, boxObb, cost, ROOF, hooked, rackSupport, rampart, footing, HIGHEST, SPEC, UNIT_SPEC, aabbHalf, archPieces, autoFasten, contacts, fastenKinds, inRect, isStairs, stoneUnits, isStone, isTrap, nextId, nextSet, obb, overlaps, pairKey, placementError, pruneFastenings, sizeOf, restY, surfaceAt, touch, unitError,
  roofing, spanOf, type Blueprint, type Deadfall, type FastenKind, type Kind, type Piece, type Rect, type Scenario, type Unit, type FieldKind, type V3, acrossWater, waterOf } from '../sim/model.ts';

import { PLATE_LOAD } from '../sim/fittings.ts';
import type { BuildingSupplies } from '../sim/village.ts';
import { footOf, previewTrap, YardCopy, type TrapPlan } from './trapPlans.ts';
import { deadfallParts, deadfallTrigger } from '../sim/deadfall.ts';
import { hungPiece, type Load } from '../sim/suspension.ts';
import { lockOf, stoneFloors, tieLock } from '../sim/village.ts';
import { BUILDS, LEG, canopy, CRENEL, crenels, corners, gallery, isBuild, PROP, PALE, timber, type Build, type Part, type Timberwork } from '../sim/fortifications.ts';
import { BOARDS, EDGE, OVER, PILLAR, STOREY, THICK, rows, storey, type Side, type Storey } from '../sim/storeys.ts';
import { SCENARIOS } from '../sim/scenarios.ts';
import { edgeOf, isParapet, perch, reach, room, shelterSpot, upright } from './perch.ts';
export type Tool = Build | 'select' | Kind | FieldKind | 'arch' | 'fasten' | 'erase';
export const isPieceTool = (t: Tool): t is Kind => Object.hasOwn(SPEC, t);
export const isUnitTool = (t: Tool): t is FieldKind => Object.hasOwn(UNIT_SPEC, t);
/** Tools that put something down under the cursor. */
export const isPlacing = (t: Tool) => isPieceTool(t) || isUnitTool(t) || t === 'arch' || isBuild(t);

/** What the cursor is over. n is the face normal, id the piece or defender, or null for land. */
import { climb } from './stairs.ts';
export interface Aim { x: number; y: number; z: number; n: V3; id: string | null }
/** yaw and roll in degrees. roll null means the usual slant. */
/** Sizes for the wall tools: a stone wall so many stones wide and high, a timber wall with braces and a walkway or without. */
type CopiedShape = Pick<Piece, 'kind' | 'cut' | 'sawn' | 'pitch' | 'spikes' | 'rim' | 'slate'>;
export interface Wall { shape?: CopiedShape; arch?: ArchSize; /** stones dressed to a ball */ round?: boolean; plan?: TrapPlan; deadfall?: Deadfall; stones?: number; swing?: Load; postHeight?: number; wide: number; high: number; braces: boolean; deck: boolean; /** timber shields along the front of the walkway */ shields?: boolean; /** crenels of stone in place of wood */ masonry?: boolean; /** stairs: steps to build, 0 to fit what they are aimed at */ steps: number; /** roofs and hoardings: metres along the ridge and across it */ span?: [number, number]; /** slates in place of wet hides */ slate?: boolean; /** a roof without posts of its own */ bare?: boolean; /** platforms */ storey?: Storey }
export const WALL: Wall = { wide: 1, high: 1, braces: true, deck: false, steps: 0 };
/** Steps for stairs away from any wall: as chosen, or a standard flight. */
const stepsFor = (b: Brush) => b.wall?.steps || 6;
export interface Brush { supplies?: BuildingSupplies; tool: Tool; yaw: number; roll: number | null; lift: number; fastenWith: FastenKind; /** no snapping at all */ free?: boolean; wall?: Wall }
/** A snapped place for a tool. */
export interface Spot { mounted?: true; /** a roof that goes on timber already there */ onTop?: true; /** the height of the floor or wall top it goes on */ floor?: number; /** on the edge of one, and nothing else */ edge?: true; x: number; z: number; yaw: number; roll: number; y?: number; rise?: number; /** why nothing fits here */ error?: string; /** how high the pointer was: floors well above that are not in the way */ on?: number }
export interface Ghost { mortared?: boolean; assembly?: { base: Blueprint; next: Blueprint; copied?: boolean }; piece?: Piece; unit?: Unit; error: string | null }

const r3 = (v: number) => +v.toFixed(3), grid = (v: number, s = 0.1) => Math.round(v / s) * s, rad = (d: number) => (d * Math.PI) / 180, deg = (a: number) => ((Math.round((a * 180) / Math.PI) % 360) + 360) % 360;
/** Half width and depth on the ground. */
const ext = (kind: Kind, yaw: number, roll = 0, shape?: CopiedShape): [number, number] => { const h = aabbHalf(obb({ ...shape, kind, x: 0, y: 0, z: 0, yaw, roll })); return [h[0], h[2]]; };
/** Ground grid in metres, and how far a piece is pulled to line up with another one. */
export const GRID = 0.25; const PULL = 0.3;
/** Yards whose walls may run into the bank at the sides, and whether something this wide at x already meets it. */
const hasBank = (sc: Scenario) => sc.build.x0 < sc.yard.x0;
const atBank = (sc: Scenario, x: number, half: number) => hasBank(sc) && (x - half < sc.yard.x0 + 0.002 || x + half > sc.yard.x1 - 0.002);
/** Steps of `pitch` in a row along x. One that ends at the bank goes into it, never a part of a piece short of it. */
const steps = (sc: Scenario, from: Spot, to: Spot, half: number, pitch: number, slack: number) => {
  const L = Math.hypot(to.x - from.x, to.z - from.z), n = Math.floor(L / pitch + slack); if (!atBank(sc, to.x, half) || Math.abs(to.x - from.x) < Math.abs(to.z - from.z)) return n;
  return Math.min(Math.ceil(L / pitch - 0.02), Math.max(0, Math.floor(((to.x > from.x ? sc.build.x1 - from.x : from.x - sc.build.x0) - half) / pitch + 0.001)));
};
/** An end this close to the bank is drawn to it: anyone could squeeze through what is left. */
const SQUEEZE = 0.8;
/** Lines a piece up: flush against rock and neighbours, then in line with them at their own spacing, then on the ground grid. Slides in at the edge of the yard. */
export function snapped(kind: Kind, yaw: number, x: number, z: number, pieces: Piece[], sc: Scenario, skip?: string, roll = 0, free = false, shape?: CopiedShape): [number, number] {
  if (kind === 'moat') { // in line with the water that is there, or it would not join up. The first one goes in the middle, so that a row reaches both sides alike
    const s = SPEC.moat.pitch, by = pieces.filter(p => p.kind === 'moat' && p.id !== skip && Math.hypot(p.x - x, p.z - z) < 9).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0], cx = by?.x ?? (sc.build.x0 + sc.build.x1) / 2;
    return [r3(cx + grid(x - cx, s)), r3(by ? by.z + grid(z - by.z, s) : grid(z, 0.5))];
  }
  if (free) return [r3(grid(x, 0.01)), r3(grid(z, 0.01))]; const h = ext(kind, yaw, roll, shape), at = [x, z], out = [grid(x, GRID), grid(z, GRID)], near = [PULL, PULL], trap = isTrap(kind);
  const pull = (i: number, c: number, weak = 0) => { const d = Math.abs(c - at[i]) + weak; if (d < near[i]) { near[i] = d; out[i] = c; } };
  for (const p of pieces) {
    if (p.id === skip || isTrap(p.kind) !== trap) continue; const q = ext(p.kind, p.yaw, p.roll, p), c = [p.x, p.z];
    for (const i of [0, 1]) {
      const j = 1 - i, away = Math.abs(c[j] - at[j]); if (Math.abs(c[i] - at[i]) > 4 || away > 6) continue; pull(i, c[i], away * 0.015); if (away > q[j] + h[j] + 0.1) continue;
      for (const s of [-1, 1]) { pull(i, c[i] + s * (q[i] + h[i] + 0.01)); if (kind === 'post' && p.kind === 'post') pull(i, c[i] + s * SPEC.post.pitch); }
      // Over a stone of its own kind it goes square on top, wherever on that stone the pointer is.
      if (SPEC[kind].shape === 'stone' && p.kind === kind && h[i] > h[j] && Math.abs(q[i] - h[i]) < 0.01 && away < q[j] && Math.abs(c[i] - at[i]) < q[i] + 0.01) pull(i, c[i], -1);
    }
  }
  if (!trap) for (const t of sc.terrain) for (const i of [0, 1]) { const k = i * 2, m = (1 - i) * 2; if (Math.abs(t.c[m] - at[1 - i]) < t.h[m] + h[1 - i] - 0.05) for (const s of [-1, 1]) pull(i, t.c[k] + s * (t.h[k] + h[i] + 0.01)); }
  const B = trap ? null : sc.build; if (B) for (const [i, lo, hi] of [[0, B.x0, B.x1], [1, B.z0, B.z1]] as const) if (hi - lo > 2 * h[i] && at[i] > lo - 0.6 && at[i] < hi + 0.6) out[i] = Math.min(hi - h[i], Math.max(lo + h[i], out[i]));
  if (!trap && hasBank(sc) && !atBank(sc, out[0], h[0])) { const lo = sc.yard.x0 + h[0], hi = sc.yard.x1 - h[0]; if (Math.min(at[0], out[0]) < lo + SQUEEZE) out[0] = lo; else if (Math.max(at[0], out[0]) > hi - SQUEEZE) out[0] = hi; }
  // never pulled onto a trap the pointer was clear of
  const onto = (c: number[]) => !trap && pieces.some(p => { if (p.id === skip || !isTrap(p.kind)) return false; const q = ext(p.kind, p.yaw); return Math.abs(p.x - c[0]) < q[0] + h[0] - 0.01 && Math.abs(p.z - c[1]) < q[1] + h[1] - 0.01; });
  if (onto(out) && !onto(at)) return [r3(x), r3(z)];
  return [r3(out[0]), r3(out[1])];
}
/** A brace slides in from the side you point at until its high end rests on the wall. */
function lean(b: Brush, a: Aim, hit: Piece, sc: Scenario, all: Piece[]): Spot {
  const L = Math.hypot(a.n[0], a.n[2]) || 1, nx = a.n[0] / L, nz = a.n[2] / L, yaw = (deg(Math.atan2(nz, -nx)) + b.yaw) % 360, roll = b.roll ?? 45, near = all.filter(p => !isTrap(p.kind) && Math.hypot(p.x - hit.x, p.z - hit.z) < 5).map(p => obb(p)), along = SPEC[hit.kind].size[0] < 0.6 ? (hit.x - a.x) * -nz + (hit.z - a.z) * nx : 0, x0 = a.x - nz * along, z0 = a.z + nx * along;
  let best: Spot = { x: r3(x0 + nx), z: r3(z0 + nz), yaw, roll };
  for (let t = 2.2; t > 0; t -= 0.02) { const p: Piece = { id: '', kind: 'brace', x: x0 + nx * t, y: 0, z: z0 + nz * t, yaw, roll }; p.y = restY(p, [], sc.terrain); const q = obb(p); if (near.some(o => overlaps(q, o))) break; best = { x: r3(p.x), z: r3(p.z), yaw, roll }; if (near.some(o => touch(q, o))) break; }
  return best;
}
function rackSpot(a: Aim, hit: Piece | undefined, bp: Blueprint, sc: Scenario, yaw: number): Spot | null {
  const terrain = !hit && sc.terrain.find(t => rampart(t) && [a.x, a.y, a.z].every((v, i) => Math.abs(v - t.c[i]) <= t.h[i] + 0.002));
  const wall = hit && rackSupport(hit.kind) ? obb(hit) : terrain ? boxObb(terrain) : null;
  if (!wall || wall.c[1] + wall.h[1] < 0.48) return null;
  // A side click chooses that face. On top, R chooses a face in wall space.
  const angle = Math.abs(a.n[1]) < 0.5 ? Math.atan2(a.n[0], a.n[2]) : rad(yaw);
  const axis = Math.abs(Math.sin(angle - rad(hit?.yaw ?? 0))) > 0.70711 ? 0 : 2;
  const f = wall.ax[axis], sign = Math.sign(f[0] * Math.sin(angle) + f[2] * Math.cos(angle)) || 1;
  const fx = f[0] * sign, fz = f[2] * sign, out = wall.h[axis] + RACK.front;
  const along = (a.x - wall.c[0]) * fz - (a.z - wall.c[2]) * fx;
  const make = (d: number): Spot => ({ mounted: true, roll: 0, yaw: deg(Math.atan2(fx, fz)),
    x: r3(wall.c[0] + out * fx + d * fz), z: r3(wall.c[2] + out * fz - d * fx),
    y: r3(wall.c[1] + wall.h[1] + SPEC.logroll.size[1] / 2) });
  // Let a row of posts support both hooks. Pull towards the centre near an end.
  const margin = Math.max(0, wall.h[2 - axis] - 1.21);
  for (const d of [along, Math.max(-margin, Math.min(margin, along)), 0]) {
    const s = make(d);
    if (hooked({ ...s, y: s.y!, kind: 'logroll', id: '' }, bp.pieces, sc.terrain)) return s;
  }
  return make(along);
}
/** The storey a platform is built as. In the Long Siege it is wood until both squared stones and mortar are known. */
export const floorOf = (w: Wall, ledger?: { known: readonly string[] } | null): Storey => { const o = w.storey ?? STOREY; return o.stone && ledger && !stoneFloors(ledger.known) ? { ...o, stone: false } : o; };
/** What crenels are made of: as chosen, as far as stone can be had here. */
export const stoneCrenels = (w: Wall = WALL, allowed?: readonly Kind[], ledger?: { known: readonly string[] } | null) => (!!w.masonry || (!!allowed && !allowed.includes('merlon'))) && (!allowed || allowed.includes('stone')) && (!ledger || !lockOf('stone', ledger.known));
/** What new pieces are tied with. Stone floors and thin stones on edge go in mortar, as soon as there is any. */
export const tieOf = (t: Tool, w: Wall, kind: FastenKind, allowed?: readonly Kind[], ledger?: { known: readonly string[] } | null): FastenKind => (t === 'platform' && w.storey?.stone) || (t === 'crenels' && stoneCrenels(w, allowed, ledger)) ? (ledger && tieLock('mortar', ledger.known) ? 'rope' : 'mortar') : kind;
/** The size a roof or a hoarding is built in. A hoarding hangs out over the wall and still has to stand on it, so it is never less than 2 m deep. */
export const spanFor = (tool: Tool, w: Wall = WALL): [number, number] => { const [wide, deep] = w.span ?? spanOf({}); return [wide, tool === 'hoarding' ? Math.max(2, deep) : deep]; };
/** What a roof or a hoarding of this size is made of. */
export const piecesOf = (tool: 'roof' | 'hoarding', w: Wall): Timberwork[] => { const [wide, deep] = spanFor(tool, w), all = tool === 'hoarding' ? gallery(wide, deep, w.slate) : canopy(wide, deep, w.slate); return tool === 'roof' && w.bare ? all.slice(-1) : all; };
/** The quarter turn nearest to `yaw` that is square to something at `base`. */
const along = (base: number, yaw: number) => (((base + Math.round((yaw - base) / 90) * 90) % 360) + 360) % 360;
const onFloor = (p: Parameters<typeof shelterSpot>[0], yaw: number, [wide, deep]: [number, number], slate: boolean | undefined, bp: Blueprint, sc: Scenario) => shelterSpot(p, yaw, wide, deep, sizeOf({ kind: 'roof', ...roofing(wide, deep, slate) })[1], ROOF.clear, PROP, bp.pieces, sc);
/** A roof lines up with the roofs beside it. Without posts of its own, or aimed at a post or a beam, it centres on the timber that will carry it. */
function roofSpot(b: Brush, a: Aim, hit: Piece | undefined, bp: Blueprint, sc: Scenario, own: Pick<Piece, 'span' | 'id'> = { id: '' }): Spot {
  const span = b.wall ? spanFor('roof', b.wall) : spanOf(own), [ex, , ez] = aabbHalf(obb({ kind: 'roof', x: 0, y: 0, z: 0, yaw: b.yaw, span })), h = [ex, ez], top = own.id ? null : perch(a, hit, bp.pieces, sc), onTop = !!hit && (hit.kind === 'post' || hit.kind === 'beam') && !(top && top.y > hit.y + aabbHalf(obb(hit))[1] + 0.05), out = b.free ? [a.x, a.z] : [grid(a.x, GRID), grid(a.z, GRID)];
  if (onTop || b.wall?.bare || own.id) {
    // everything one roof could reach from here, and of that as much as fits under it along each side
    const reach = bp.pieces.filter(p => (p.kind === 'post' || p.kind === 'beam') && !p.inactive && !p.sling && Math.abs(p.x - a.x) < 2 * h[0] + 0.3 && Math.abs(p.z - a.z) < 2 * h[1] + 0.3).map(p => ({ p, h: aabbHalf(obb(p)) })), top = Math.max(...reach.map(k => k.p.y + k.h[1])), on = reach.filter(k => k.p.y + k.h[1] > top - 0.05);
    for (const i of [0, 1]) {
      const at = [a.x, a.z][i], ends = on.map(k => [[k.p.x, k.p.z][i] - k.h[i * 2], [k.p.x, k.p.z][i] + k.h[i * 2]]); let most = 0;
      for (const [lo] of ends) { const under = ends.filter(e => e[0] > lo - 0.01 && e[1] < lo + 2 * h[i] + 0.4), hi = Math.max(...under.map(e => e[1])), mid = (lo + hi) / 2, n = under.length - Math.abs(mid - at) * 0.01; if (under.length && lo < at + 0.2 && hi > at - 0.2 && n > most) { most = n; out[i] = mid; } }
    }
  } else if (!b.free) for (const p of bp.pieces) if (p.kind === 'roof' && p.id !== own.id) {
    const q = aabbHalf(obb(p)), c = [p.x, p.z], at = [a.x, a.z]; if (Math.abs(c[0] - at[0]) > h[0] + q[0] + 0.5 || Math.abs(c[1] - at[1]) > h[1] + q[2] + 0.5) continue;
    for (const i of [0, 1]) for (const to of [c[i], c[i] - q[i * 2] - h[i] - 0.02, c[i] + q[i * 2] + h[i] + 0.02]) if (Math.abs(to - at[i]) < PULL) out[i] = to;
  }
  if (top && !onTop && b.wall) {
    // on a floor the posts stand on the boards; a wall too thin for them has the roof in front of the side that is pointed at
    const yaw = along(top.yaw, b.yaw); if (b.wall.bare) return { x: r3(out[0]), z: r3(out[1]), yaw, roll: 0, floor: top.y };
    const beside = Math.hypot(out[0] - top.x, out[1] - top.z) < PULL * 1.5 ? out : [top.x, top.z], spot = onFloor({ ...top, x: beside[0], z: beside[1] }, yaw, span, b.wall.slate, bp, sc) ?? onFloor(top, yaw, span, b.wall.slate, bp, sc);
    if (spot) return { x: r3(spot.x), z: r3(spot.z), yaw, roll: 0, floor: top.y };
    if (Math.abs(a.n[1]) > 0.5) return { x: r3(a.x), z: r3(a.z), yaw, roll: 0, floor: top.y, error: 'Too narrow for the posts of a roof. Try a hoarding' };
    for (const i of [0, 1]) if (Math.abs(a.n[i * 2]) > 0.3) out[i] = [a.x, a.z][i] + Math.sign(a.n[i * 2]) * (h[i] + 0.03);
  }
  const B = sc.build; for (const [i, lo, hi] of [[0, B.x0, B.x1], [1, B.z0, B.z1]] as const) if (hi - lo > 2 * h[i]) out[i] = Math.min(hi - h[i], Math.max(lo + h[i], out[i]));
  return { x: r3(out[0]), z: r3(out[1]), yaw: b.yaw, roll: 0, ...(onTop && { onTop }) };
}
/** What a piece put down at this height can rest on: not the floors overhead. */
const ROOM = 1.6;
export const within = (pieces: Piece[], on?: number) => (on === undefined ? pieces : pieces.filter(p => p.y - aabbHalf(obb(p))[1] < on + ROOM));
/** Where the tool lands for a cursor position, after snapping. */
export function spotFor(b: Brush, a: Aim, bp: Blueprint, sc: Scenario, skip?: string): Spot {
  const s = spotOf(b, a, bp, sc, skip); if (s.floor !== undefined) return { ...s, on: s.floor }; if (s.y !== undefined || s.mounted || !(isPieceTool(b.tool) || isBuild(b.tool)) || b.tool === 'roof') return s;
  // timber aimed at the side of a post or a wall may go up on top of it
  const hit = a.id ? bp.pieces.find(p => p.id === a.id) : undefined, on = hit && Math.abs(a.n[1]) < 0.5 ? Math.max(a.y, hit.y + aabbHalf(obb(hit))[1]) : a.y;
  return within(bp.pieces, on).length < bp.pieces.length ? { ...s, on } : s;
}
/** A copied group lines up as one block with what is beside it. Over something it could stand on, its feet go square on that. */
function copySpot(b: Brush, a: Aim, bp: Blueprint, sc: Scenario, plan: YardCopy): Spot {
  const c = Math.cos(rad(b.yaw)), s = Math.sin(rad(b.yaw)), hit = a.id ? bp.pieces.find(p => p.id === a.id) : undefined, side = Math.abs(a.n[1]) < 0.5, feet = footOf(plan.pieces), at = (x: number, z: number): Spot => ({ x: r3(x), z: r3(z), yaw: b.yaw, roll: 0 });
  const all = plan.pieces.map(p => { const h = aabbHalf(obb(p)); return [p.x - h[0], p.x + h[0], p.z - h[2], p.z + h[2]]; }), size: V3 = [0, 1, 0]; for (const i of [0, 2]) size[i] = r3(Math.max(...all.map(v => v[i + 1])) - Math.min(...all.map(v => v[i])));
  let { x, z } = a;
  // timber that lies flat goes on top of a post aimed at anywhere, anything else in front of what it is aimed at
  if (hit && side) { if (hit.kind === 'post' && feet.every(p => p.kind === 'beam' || p.kind === 'plank')) { x = hit.x; z = hit.z; } else { const h = aabbHalf(obb({ kind: 'plank', cut: size, x: 0, y: 0, z: 0, yaw: b.yaw })); x += a.n[0] * h[0]; z += a.n[2] * h[2]; } }
  if (b.free) return at(x, z);
  if (plan.pieces.every(p => isTrap(p.kind))) return at(grid(x, GRID), grid(z, GRID));
  const [sx, sz] = snapped('plank', b.yaw, x, z, bp.pieces, sc, undefined, 0, false, { kind: 'plank', cut: size }), out = [sx, sz];
  if (hit && b.lift >= 0) {
    const under = bp.pieces.filter(p => !isTrap(p.kind) && p.kind !== 'roof' && p.kind !== 'brace' && Math.abs(p.y + aabbHalf(obb(p))[1] - (side ? hit.y + aabbHalf(obb(hit))[1] : a.y)) < 0.04).map(p => ({ c: [p.x, p.z], h: aabbHalf(obb(p)) })), near = [PULL, PULL], from = [x, z];
    for (const p of feet) { const o = [p.x * c + p.z * s, p.z * c - p.x * s], h = aabbHalf(obb({ ...p, yaw: p.yaw + b.yaw })); for (const u of under) { const d = [0, 1].map(i => u.c[i] - o[i] - from[i]); if ([0, 1].some(i => Math.abs(d[i]) > u.h[i * 2] + h[i * 2])) continue; for (const i of [0, 1]) if (Math.abs(d[i]) < near[i]) { near[i] = Math.abs(d[i]); out[i] = from[i] + d[i]; } } }
  }
  return at(out[0], out[1]);
}
function spotOf(b: Brush, a: Aim, bp: Blueprint, sc: Scenario, skip?: string): Spot {
  if (b.tool === 'logroll' && b.wall?.plan instanceof YardCopy) return copySpot(b, a, bp, sc, b.wall.plan);
  if (b.tool === 'logroll' && (b.wall?.swing || b.wall?.plan || b.wall?.deadfall))
    return {x: b.free ? a.x : grid(a.x, GRID), z: b.free ? a.z : grid(a.z, GRID), yaw:b.yaw, roll:0};
  const hit = a.id ? bp.pieces.find(p => p.id === a.id && p.id !== skip) : undefined, side = Math.abs(a.n[1]) < 0.5, roll = b.roll ?? 0;
  if (isUnitTool(b.tool)) return { x: r3(grid(a.x + (side ? a.n[0] * 0.35 : 0))), z: r3(grid(a.z + (side ? a.n[2] * 0.35 : 0))), yaw: b.yaw, roll: 0, y: side ? undefined : r3(a.y) };
  if (b.tool === 'logroll') {
    const rack = rackSpot(a, hit, bp, sc, b.yaw);
    if (rack) return rack;
  }
  if (b.tool === 'roof') return roofSpot(b, a, hit, bp, sc);
  if (b.tool === 'platform') { // aimed at the side of something it goes in front of it
    const x = a.x + (side ? a.n[0] * 0.3 : 0), z = a.z + (side ? a.n[2] * 0.3 : 0); return { x: r3(x), z: r3(z), yaw: b.yaw, roll: 0, y: r3(side ? surfaceAt(x, z, bp.pieces, sc.terrain, 0.05, a.y + 0.05) : a.y) };
  }
  if (b.tool === 'hoarding') { // aimed at the face of a wall it goes on top of that wall, and out over the nearest edge of it
    const top = b.free ? null : perch(a, hit, bp.pieces, sc), edge = top && edgeOf(top, sc, b.yaw, 2.4, 0.6); if (top) return { x: r3(top.x), z: r3(top.z), yaw: edge ? edge.yaw : along(top.yaw, b.yaw), roll: 0, floor: top.y };
    const [x, z] = snapped('merlon', b.yaw, a.x - (side ? a.n[0] * 0.15 : 0), a.z - (side ? a.n[2] * 0.15 : 0), [], sc, undefined, 0, b.free); return { x, z, yaw: b.yaw, roll: 0 };
  }
  if (b.tool === 'crenels') { // to the nearest edge of what is pointed at, or along the middle of a thin wall
    const top = perch(a, hit, bp.pieces, sc), edge = top && !b.free ? edgeOf(top, sc, b.yaw) : null, thick = stoneCrenels(b.wall, sc.allowed, b.supplies) ? CRENEL.stone : CRENEL.wood;
    if (top) { const d = edge ? (edge.deep < 0.75 ? edge.out - edge.deep / 2 : edge.out - thick / 2 - 0.01) : 0, yaw = edge ? edge.yaw : b.yaw; return { x: r3(top.x + Math.sin(rad(yaw)) * d), z: r3(top.z + Math.cos(rad(yaw)) * d), yaw, roll: 0, floor: top.y, ...(edge && { edge: true as const }), ...(thick === CRENEL.stone && edge && edge.deep < 0.5 && SPEC[hit!.kind].mat === 'wood' && { error: 'Stone would fall off a beam. Choose wood, or add a walkway' }) }; }
    const [x, z] = side ? [a.x + a.n[0] * thick / 2, a.z + a.n[2] * thick / 2] : snapped('merlon', b.yaw, a.x, a.z, bp.pieces, sc, undefined, 0, b.free); return { x: r3(x), z: r3(z), yaw: b.yaw, roll: 0 };
  }
  if (isBuild(b.tool)) {
    const [x, z] = snapped(BUILDS[b.tool].base, b.yaw, a.x, a.z, bp.pieces, sc, undefined, 0, b.free);
    return { x, z, yaw: b.yaw, roll: 0 };
  }
  if (b.tool === 'arch') { const [x, z] = snapped('stone', b.yaw, a.x, a.z, bp.pieces, sc, undefined, 0, b.free); return { x, z, yaw: b.yaw, roll: 0 }; }
  const kind = b.tool as Kind, shape = b.wall?.shape?.kind === kind ? b.wall.shape : undefined, wood = kind === 'beam' || kind === 'plank';
  if (kind === 'brace') { if (!shape && hit && side && !isTrap(hit.kind)) return lean(b, a, hit, sc, bp.pieces); const r = b.roll ?? 45, [x, z] = snapped(kind, b.yaw, a.x, a.z, bp.pieces, sc, skip, r, b.free, shape); return { x, z, yaw: b.yaw, roll: r }; }
  if (isStairs(kind)) { const fit = climb(b, a, hit, bp, sc); if (fit) return fit; }
  if (kind === 'bridge') for (const near of waterOf(sc, bp.pieces)) if (inRect(near, a.x, a.z, 1.2)) {
    // over every section that joins on, from bank to bank
    const m = 'id' in near ? acrossWater(waterOf(sc, bp.pieces), Math.min(near.x1, Math.max(near.x0, a.x)), Math.min(near.z1, Math.max(near.z0, a.z)))! : near;
    const cx = (m.x0 + m.x1) / 2, cz = (m.z0 + m.z1) / 2, over = m.z1 - m.z0 <= m.x1 - m.x0, dx = over ? 0 : Math.sign(sc.bell[0] - cx) || 1, dz = over ? Math.sign(sc.bell[2] - cz) || -1 : 0;
    return { x: r3(over ? grid(a.x) : cx), z: r3(over ? cz : grid(a.z)), yaw: (deg(Math.atan2(-dx, -dz)) + b.yaw) % 360, roll: 0 };
  }
  // a beam or deck aimed anywhere on a post goes on its top
  if (hit && wood && hit.kind === 'post') {
    // the post already carries the end of one: carry on from there instead of stacking a second on top
    const e = ext(kind, b.yaw, roll, shape), i = e[0] > e[1] ? 0 : 1, at = [hit.x, hit.z], q = e[0] === e[1] ? undefined : bp.pieces.find(p => p.kind === kind && (p.yaw - b.yaw) % 180 === 0 && Math.abs([p.x, p.z][1 - i] - at[1 - i]) < 0.3 && Math.abs([p.x, p.z][i] - at[i]) < e[i] + 0.2), d = q ? at[i] - [q.x, q.z][i] : 0;
    if (q && Math.abs(d) > e[i] - 0.6) at[i] = [q.x, q.z][i] + Math.sign(d) * 2 * e[i];
    // near the edge it slides in until it fits, still resting on the post
    const B = sc.build, lo = [B.x0, B.z0][i] + e[i], hi = [B.x1, B.z1][i] - e[i]; if (lo < hi && e[0] !== e[1]) at[i] = Math.min(hi, Math.max(lo, at[i])); return { x: r3(at[0]), z: r3(at[1]), yaw: b.yaw, roll: shape ? roll : 0 };
  }
  let { x, z } = a; if (side && !(wood && hit && hit.kind === 'beam')) { const e = ext(kind, b.yaw, roll, shape); x += a.n[0] * e[0]; z += a.n[2] * e[1]; }
  const [sx, sz] = snapped(kind, b.yaw, x, z, bp.pieces, sc, skip, roll, b.free, shape); return { x: sx, z: sz, yaw: b.yaw, roll: shape || kind === 'wedge' ? roll : 0 };
}
/** One thing for a click, a row for a drag, a course for a dragged rectangle of stones. */
/** Lift below zero means under: the piece goes beneath what it would rest on, onto whatever is under that. */
export function restUnder(p: Piece, all: Piece[], terrain: Scenario['terrain']): number {
  const top = restY(p, all, terrain), foot = top - aabbHalf(obb(p))[1], half = (q: Piece) => aabbHalf(obb(q))[1];
  const roof = all.filter(q => !isTrap(q.kind) && Math.abs(q.y + half(q) - foot) < 0.04); if (!roof.length) return top;
  const low = Math.min(...roof.map(q => q.y - half(q))); return restY(p, all.filter(q => q.y + half(q) < low - 0.04), terrain);
}
export function ghosts(b: Brush, from: Spot, to: Spot, bp: Blueprint, sc: Scenario): Ghost[] {
  if (b.tool === 'logroll' && b.wall?.plan) {
    const {ghosts, next, error} = previewTrap(b.wall.plan, to, bp, sc, b.supplies, { on: to.on, lift: b.lift, kind: b.fastenWith });
    if (!ghosts.length) return [{error: error || 'Invalid trap blueprint'}];
    if (!error) ghosts[0].assembly = { base: bp, next, copied: b.wall.plan instanceof YardCopy };
    return ghosts;
  }
  if (b.tool === 'logroll' && b.wall?.deadfall) {
    const all = [...bp.pieces], angle = rad(to.yaw);
    const posts = [-1.7, 1.7].map(offset => {
      const post: Piece = {
        id: nextId('post', all), kind: 'post', postHeight: 4.8, yaw: to.yaw, y: 0,
        x: r3(to.x + Math.cos(angle) * offset), z: r3(to.z - Math.sin(angle) * offset),
      };
      post.y = r3(restY(post, [], sc.terrain));
      all.push(post);
      return post;
    });
    const load = deadfallParts(b.wall.deadfall, posts[0], posts[1], all, b.wall.stones);
    return suspensionPreview([...posts, ...load], bp, sc);
  }
  if (b.tool === 'logroll' && b.wall?.swing) {
    const kind = b.wall.swing;
    const all = [...bp.pieces], a = rad(from.yaw);
    const trees = [-2.45, 2.45].map(offset => {
      const tree: Piece = {id:nextId('post',all),kind:'post',tree:true,yaw:from.yaw,y:0,
        x:r3(from.x + Math.cos(a)*offset), z:r3(from.z - Math.sin(a)*offset)};
      tree.y = r3(restY(tree,[],sc.terrain));
      all.push(tree);
      return tree;
    });
    trees.push(hungPiece(nextId(kind,all),kind,trees[0],trees[1],62,.94,sc.terrain));
    return suspensionPreview(trees,bp,sc);
  }
  const under = b.lift < 0; if (under) b = { ...b, lift: 0 };
  let dx = to.x - from.x, dz = to.z - from.z; if (!b.free) { if (Math.abs(dz) < Math.abs(dx) * 0.2) dz = 0; else if (Math.abs(dx) < Math.abs(dz) * 0.2) dx = 0; } /* a nearly straight row is meant to be straight */ const L = Math.hypot(dx, dz), out: Ghost[] = [];
  if (b.tool === 'logroll' && from.mounted) {
    const piece: Piece = { id: nextId('logroll', bp.pieces), kind: 'logroll', mounted: true, yaw: from.yaw, x: from.x, z: from.z, y: from.y! };
    return [{ piece, error: placementError(piece, bp.pieces, sc, bp.rubble) }];
  }
  if (b.tool === 'platform') return platform(b, from, to, bp, sc);
  if (b.tool === 'roof') return abreast(b, from, to, bp, sc, canopies);
  if (b.tool === 'hoarding') return abreast(b, from, to, bp, sc, hoarding);
  if (b.tool === 'timberWall') return timberWall(b, from, dx, dz, bp, sc);
  if (b.tool === 'crenels') return crenelRow(b, from, dx, dz, bp, sc);
  if (isBuild(b.tool)) { const g = fortification(BUILDS[b.tool].parts, BUILDS[b.tool].feet, from, bp, sc, b.lift, b.fastenWith); if (b.tool === 'watchtower') { const group = nextSet(bp.pieces); for (const x of g) x.piece!.group = group; } return g; }
  if ((b.tool === 'stone' || b.tool === 'block') && b.wall && !b.wall.round && (b.wall.wide > 1 || b.wall.high > 1)) return stoneWall(b.tool, b.wall, from, to, b.free, bp, sc, b.lift);
  if (b.tool === 'arch') return arch(from, bp, sc, b.lift, b.wall?.arch);
  if (isUnitTool(b.tool)) {
    const spacing = b.tool==='dornak' ? 3 : b.tool==='golem' || b.tool==='infernalGolem' ? 2 : b.tool==='troll' || b.tool==='pitLord' || b.tool==='zombear' || b.tool==='siegeGiant' || b.tool==='harpy' ? 1.3 : b.tool==='mountedArcher' || b.tool==='griffinKnight' || b.tool==='wyvern' ? 2 : .8;
    const units = [...(bp.units ?? [])], count = hireCount(b.tool);
    const spots = Math.min(13, 1 + Math.floor(L / spacing + 0.3));
    const orders = Math.max(1, Math.floor(spots / count));
    // A click centres the pair across its facing. A drag lays whole pairs along the row.
    const centred = count > 1 && spots === 1;
    const ax = centred ? Math.cos(rad(from.yaw)) : L ? dx / L : 0;
    const az = centred ? -Math.sin(rad(from.yaw)) : L ? dz / L : 0;
    for (let order = 0; order < orders; order++) {
      const start = units.length;
      let error: string | null = null;
      for (let j = 0; j < count; j++) {
        const offset = (order * count + j - (centred ? .5 : 0)) * spacing;
        const x = r3(from.x + ax * offset), z = r3(from.z + az * offset);
        const y = !offset && from.y !== undefined ? from.y :
          r3(surfaceAt(x, z, bp.pieces, sc.terrain, .12, from.y === undefined ? Infinity : from.y + .6));
        const unit: Unit = { id: nextId(b.tool, units), kind: b.tool, x, y, z, yaw: from.yaw };
        error ??= unitError(unit, bp.pieces, units, sc);
        if (j && Math.abs(y - units[start].y) > .6) error ??= 'Place both longbowmen on the same level';
        units.push(unit);
      }
      // Place filters out invalid ghosts individually, so reject both partners together.
      for (let i = start; i < units.length; i++) out.push({ unit: units[i], error });
      if (error) units.length = start;
    }
    return out;
  }
  if (!isPieceTool(b.tool)) return out;
  const kind = b.tool, shape = b.wall?.shape?.kind === kind ? b.wall.shape : undefined;
  const ball = b.wall?.round && canRound({ kind }) ? shape?.cut ?? roundStone({ id: '', kind, x: 0, y: 0, z: 0, yaw: 0 }).cut : undefined, e = ball ? [ball[0] / 2, ball[0] / 2] : ext(kind, from.yaw, from.roll, shape), px = kind === 'post' || kind === 'moat' ? SPEC[kind].pitch : e[0] * 2 + 0.02, pz = kind === 'post' || kind === 'moat' ? SPEC[kind].pitch : e[1] * 2 + 0.02, spots: [number, number][] = [];
  if (kind === 'moat') { const nx = Math.min(24, Math.round(Math.abs(dx) / px)), nz = Math.min(24, Math.round(Math.abs(dz) / pz)); for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) spots.push([from.x + Math.sign(dx) * i * px, from.z + Math.sign(dz) * j * pz]); }
  else if (kind === 'stone' || kind === 'block') { const nx = Math.min(24, steps(sc, from, { ...to, z: from.z }, e[0], px, 0.35)), nz = Math.min(24, Math.floor(Math.abs(dz) / pz + 0.35)); for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) spots.push([from.x + Math.sign(dx) * i * px, from.z + Math.sign(dz) * j * pz]); }
  else if (kind === 'bridge' || kind === 'wedge') spots.push([from.x, from.z]);
  else {
    const along = Math.abs(dx) >= Math.abs(dz), pitch = along ? px : pz;
    const u = kind === 'post' && L > 0 ? [dx / L, dz / L] : along ? [Math.sign(dx), 0] : [0, Math.sign(dz)];
    const n = Math.min(40, steps(sc, from, to, e[0], pitch, 0.3));
    for (let i = 0; i <= n; i++) spots.push([from.x + u[0] * i * pitch, from.z + u[1] * i * pitch]);
  }
  const all = [...bp.pieces]; let n = +nextId(kind, all).split('-')[1];
  for (const [x, z] of spots) {
    const piece: Piece = { ...(shape && structuredClone(shape)), id: `${kind}-${n}`, kind, x: r3(x), y: 0, z: r3(z), yaw: from.yaw };
    if (kind === 'post' && b.wall?.postHeight && b.wall.postHeight !== SPEC.post.size[1]) piece.postHeight = b.wall.postHeight;
    if (ball) { piece.cut = [...ball]; piece.round = true; }
    if (from.roll) piece.roll = from.roll; if (kind === 'stairs') { const r = from.rise ?? stepsFor(b); if (r !== 6) piece.rise = r; } if (kind === 'moat') { piece.yaw = 0; piece.y = SPEC.moat.size[1] / 2; } else piece.y = r3(under && !isTrap(kind) ? restUnder(piece, within(all, from.on), sc.terrain) : restY(piece, within(all, from.on), sc.terrain) + (isTrap(kind) ? 0 : b.lift));
    const error = from.error ?? placementError(piece, all, sc, bp.rubble); out.push({ piece, error }); if (!error) { all.push(piece); n++; }
  }
  return out;
}
export function suspensionPreview(parts: Piece[], bp: Blueprint, sc: Scenario): Ghost[] {
  const all = [...bp.pieces];
  let error: string | null = lockedCastle(sc) || !sc.allowed.includes('logroll') ? 'No suspended traps here' : null;
  for (const p of parts) {
    if (!sc.allowed.includes(p.kind)) error ??= 'Load unavailable in this yard';
    error ??= placementError(p,all,sc,bp.rubble);
    all.push(p);
  }
  error ??= suspensionError(all);
  if (parts.some(p => p.kind === 'stone') && all.reduce((n,p)=>n+stoneUnits(p),0) > sc.stoneSupply)
    error ??= 'Not enough stone';
  return parts.map(piece => ({piece,error}));
}

export function wireOffset(p: Piece, pieces: Piece[]) {
  if (p.sling?.deadfall) return deadfallTrigger(p);
  const a = pieces.find(q=>q.id===p.sling?.left)!, b = pieces.find(q=>q.id===p.sling?.right)!;
  // Let the first rank approach while the longer log is accelerating.
  const lead = p.kind === 'beam' && a.tree && b.tree ? 1.7 : 1.2;
  return {dx:r3((a.x+b.x)/2 - p.x + Math.sin(rad(p.yaw))*lead), dz:r3((a.z+b.z)/2 - p.z + Math.cos(rad(p.yaw))*lead)};
}
export const attached = (id: string, bp: Blueprint) => bp.pieces.some(p =>
  (p.cargo && p.id === id) || (p.sling && [p.id, p.sling.left, p.sling.right, p.sling.rear].includes(id)));

export const NO_HOLD = 'Nothing would hold it up there';
/** True when each of these is joined to something that stands already. */
export const hangs = (feet: Piece[], rest: Piece[], joints: Fastening[]) => { const ids = new Set(rest.map(p => p.id)); return feet.every(p => joints.some(f => (f.a === p.id && ids.has(f.b)) || (f.b === p.id && ids.has(f.a)))); };
// Validate the entire assembly before offering even one piece. Use the same
// footing and overlap checks as single placements, including rubble and moats.
// Raised, every part of the base needs a joint to what is beside it. A tower
// hung in the air drops when the siege starts, and cracks.
function fortification(parts: readonly Part[], feet: number, at: Spot, bp: Blueprint, sc: Scenario, lift: number, kind: FastenKind): Ghost[] {
  const all = [...bp.pieces], list: Piece[] = [];
  const a = rad(at.yaw), ca = Math.cos(a), sa = Math.sin(a);
  let error: string | null = at.error ?? null;
  for (const [kind, x, z, yaw = 0, roll, cut] of parts) {
    const piece: Piece = { kind, id: nextId(kind, all), x: r3(at.x + ca * x + sa * z) + 0, z: r3(at.z - sa * x + ca * z) + 0 /* never -0, which a save would change */, yaw: (at.yaw + yaw) % 360, y: 0 }; if (roll) piece.roll = roll; if (cut) piece.cut = [...cut];
    // Only the foundation follows the terrain. Projecting an upper course
    // onto a neighbouring wall would leave a gap in the tower.
    const foot = list.length < feet;
    piece.y = r3(foot ? restY(piece, within(bp.pieces, at.on), sc.terrain) + lift : restY(piece, list, []));
    // A stone that only catches the edge of a wall is not standing on it.
    if (foot && isStone(kind) && piece.y - lift - sizeOf(piece)[1] / 2 - surfaceAt(piece.x, piece.z, within(bp.pieces, at.on), sc.terrain) > 0.04) error ??= 'Part of the base hangs over the edge';
    if (foot && list.length && list[0].kind === kind && Math.abs(list[0].y - piece.y) > 0.04) error ??= 'The base needs level ground or a flat wall';
    error ??= placementError(piece, all, sc, bp.rubble);
    all.push(piece); list.push(piece);
  }
  if (lift > 0 && !error && !hangs(list.slice(0, feet), bp.pieces, tie(list.map(p => p.id), all, bp.fastenings, sc, kind))) error = NO_HOLD;
  if (!error && list.filter(p => isStone(p.kind)).length + bp.pieces.reduce((n,p)=>n+stoneUnits(p),0) > sc.stoneSupply) error = 'Not enough stones in supply';
  return list.map(piece => ({ piece, error }));
}

/** A click sets a timber wall of four posts around the cursor. A drag draws one from post to post, its ends where the drag began and where the pointer is, and its braces on the side they were on before. */
function timberWall(b: Brush, from: Spot, dx: number, dz: number, bp: Blueprint, sc: Scenario): Ghost[] {
  const { braces, deck, shields } = b.wall ?? WALL, L = Math.hypot(dx, dz), drawn = L > 0.6, n = !drawn ? 3 : L < 0.9 ? 1 : Math.ceil(L / PALE - 0.05), { parts, feet } = timber(n + 1, braces, deck, drawn ? Math.max(0.5, L / n) : PALE, shields);
  if (!drawn) return fortification(parts, feet, from, bp, sc, b.lift, b.fastenWith);
  // of the two ways it can face along this line the one nearer to the way it faced; for a line straight ahead a degree decides
  const way = rad(from.yaw - 1), s = -dz * Math.sin(way) + dx * Math.cos(way) < 0 ? -1 : 1, yaw = ((Math.atan2(-dz * s, dx * s) * 180) / Math.PI + 360) % 360;
  return fortification(parts, feet, { ...from, x: from.x + dx / 2, z: from.z + dz / 2, yaw: r3(yaw) }, bp, sc, b.lift, b.fastenWith);
}
/** A row of crenels: two metres for a click, as long as the drag otherwise. On an edge it keeps to it. It ends where the floor ends or something stands already, and goes right up to that. */
function crenelRow(b: Brush, from: Spot, dx: number, dz: number, bp: Blueprint, sc: Scenario): Ghost[] {
  const stone = stoneCrenels(b.wall, sc.allowed, b.supplies), thick = stone ? CRENEL.stone : CRENEL.wood, L = Math.hypot(dx, dz), drawn = L > 0.4; let yaw = from.yaw;
  if (drawn && !from.edge) { const way = rad(yaw - 1), s = -dz * Math.sin(way) + dx * Math.cos(way) < 0 ? -1 : 1; yaw = ((Math.atan2(-dz * s, dx * s) * 180) / Math.PI + 360) % 360; }
  const c = Math.cos(rad(yaw)), s = Math.sin(rad(yaw)), run = drawn ? dx * c - dz * s : 0, CLICK_LONG = 2, CLOSE = 0.3;
  const base = bp.pieces.filter(p => !isParapet(p) && p.kind !== 'roof' && p.kind !== 'brace' && !isTrap(p.kind)), on = from.floor === undefined ? null : { x: from.x, y: from.floor, z: from.z, yaw, base }, y = from.floor ?? surfaceAt(from.x, from.z, base, sc.terrain, 0.06, 0.5);
  const free = room(from.x, from.z, y, yaw, thick, drawn ? [run < 0 ? -run + CLOSE : CLOSE, run > 0 ? run + CLOSE : CLOSE] : [CLICK_LONG, CLICK_LONG], on, bp.pieces, sc);
  // a drag ends at the pointer, unless what is left up to the edge or the next piece is hardly a gap
  const end = (i: 0 | 1, want: number) => (free[i] < want + CLOSE - 0.001 ? free[i] : want); let lo = end(0, Math.max(0, -run)), hi = end(1, Math.max(0, run));
  if (!drawn) { const long = Math.min(CLICK_LONG, free[0] + free[1]); lo = Math.min(free[0], Math.max(long / 2, long - free[1])); hi = long - lo; }
  const long = lo + hi, short = long < 0.3, mid = short ? 0 : (hi - lo) / 2, parts = crenels(short ? CLICK_LONG : long, stone), spot: Spot = { ...from, x: from.x + c * mid, z: from.z - s * mid, yaw: r3(yaw), on: y };
  return fortification(parts, parts.length, short ? { ...spot, error: 'No room for crenels here' } : spot, bp, sc, b.lift, tieOf('crenels', b.wall ?? WALL, b.fastenWith, sc.allowed, b.supplies));
}
/** The smallest a platform is dragged, how large it is for a click, and how many squares go in one drag, m. */
const LEAST = 2, CLICK = 3, MANY = 48;
/** The rectangle dragged out, drawn to what is there: on a floor the rows of posts under it, on the ground the edges of the platforms beside it. */
function platform(b: Brush, from: Spot, to: Spot, bp: Blueprint, sc: Scenario): Ghost[] {
  const o = b.wall?.storey ?? STOREY, level = from.y ?? 0, side = ((Math.round(b.yaw / 90) % 4) + 4) % 4 as Side, stands = bp.pieces.filter(p => !p.inactive && !isTrap(p.kind) && p.kind !== 'roof').map(p => { const q = obb(p), h = aabbHalf(q); return { p, q, h, top: p.y + h[1], foot: p.y - h[1] }; });
  // rows of posts and pillars that carry the floor it is aimed at
  const below = level > OVER ? stands.filter(k => (k.p.kind === 'post' || (k.p.kind === 'stone' && k.h[1] > 0.6 && k.h[0] < 0.4 && k.h[2] < 0.4)) && Math.abs(k.top + OVER - level) < 0.05) : [], B = sc.build;
  const lines = (i: 0 | 1) => { const v = below.map(k => [k.p.x, k.p.z][i]).sort((p, q) => p - q); return v.filter((c, n) => !n || c - v[n - 1] > 0.05); };
  const beside = stands.filter(k => k.p.kind === 'post' && k.h[0] === THICK / 2 && Math.abs(k.foot - level) < 0.3);
  const across = (i: 0 | 1): number[] => {
    const p = [from.x, from.z][i], q = [to.x, to.z][i], far = Math.max(Math.abs(to.x - from.x), Math.abs(to.z - from.z)) > 1, [min, max] = i ? [B.z0, B.z1] : [B.x0, B.x1], s = Math.sign(q - p) || (i ? -1 : 1), on = lines(i);
    let lo = p - CLICK / 2, hi = p + CLICK / 2; if (far) { const d = Math.max(LEAST, Math.abs(q - p)); lo = Math.min(p, p + s * d); hi = Math.max(p, p + s * d); }
    if (on.length > 1 && !b.free) { // at least one square of the floor below
      const near = (v: number) => on.reduce((m, c, n) => (Math.abs(c - v) < Math.abs(on[m] - v) ? n : m), 0); let m = near(lo + EDGE), n = near(hi - EDGE); if (m === n) { if (n + 1 < on.length && (p >= on[n] || !n)) n++; else m--; }
      return on.slice(m, n + 1);
    }
    if (!b.free) {
      const edges = beside.flatMap(k => { const c = [k.p.x, k.p.z][i]; return [c - EDGE, c + EDGE]; }), snap = (v: number, out: number) => { let best = grid(v, GRID), d = 0.35; for (const e of edges) for (const c of [e, e + out * 0.01]) if (Math.abs(c - v) < d) { d = Math.abs(c - v); best = c; } return best; };
      const size = hi - lo, l = snap(lo, 1), h = snap(hi, -1); lo = far || l !== grid(lo, GRID) ? l : h - size; hi = far ? h : lo + size;
    }
    const size = Math.min(max - min, Math.max(LEAST, hi - lo)); lo = Math.min(max - size, Math.max(min, lo)); hi = Math.min(max, Math.max(lo + size, hi)); return rows(lo, hi);
  };
  const xs = across(0), zs = across(1), feet = xs.map(x => zs.map(z => surfaceAt(x, z, bp.pieces, sc.terrain, 0.12, level + 0.6))), floor = Math.max(level, ...feet.flat()), top = floor + o.height + OVER;
  const free = stands.filter(k => k.top > floor + 0.04 && k.foot < top - 0.04), decks = stands.filter(k => Math.abs(k.top - floor) < 0.04 && SPEC[k.p.kind].mat !== 'engine' && !isStairs(k.p.kind)), ground = floor < 0.04;
  const flat = (x: number, z: number) => decks.some(k => { const dx = x - k.p.x, dz = z - k.p.z; return [0, 2].every(i => Math.abs(k.q.ax[i][1]) < 0.01 && Math.abs(dx * k.q.ax[i][0] + dz * k.q.ax[i][2]) < k.q.h[i] + 0.05); }) || ((ground || sc.terrain.length > 0) && Math.abs(surfaceAt(x, z, ground ? bp.pieces : [], sc.terrain, 0.08, floor + 0.05) - floor) < 0.04);
  const clear = (x0: number, x1: number, z0: number, z1: number) => {
    if (x0 < B.x0 - 0.005 || x1 > B.x1 + 0.005 || z0 < B.z0 - 0.005 || z1 > B.z1 + 0.005 || Math.hypot(Math.max(x0 - sc.bell[0], 0, sc.bell[0] - x1), Math.max(z0 - sc.bell[2], 0, sc.bell[2] - z1)) < sc.ring) return false;
    const box = { c: [(x0 + x1) / 2, (floor + top) / 2, (z0 + z1) / 2] as V3, h: [(x1 - x0) / 2, (top - floor) / 2 - 0.05, (z1 - z0) / 2] as V3, ax: obb({ kind: 'post', x: 0, y: 0, z: 0, yaw: 0 }).ax };
    if (free.some(k => overlaps(box, k.q)) || sc.terrain.some(t => overlaps(box, boxObb(t)))) return false; const nx = Math.max(1, Math.ceil((x1 - x0) / 0.6)), nz = Math.max(1, Math.ceil((z1 - z0) / 0.6));
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) if (!flat(x0 + 0.04 + ((x1 - x0 - 0.08) * i) / nx, z0 + 0.04 + ((z1 - z0 - 0.08) * j) / nz)) return false;
    return true;
  };
  // the floor it stands on in squares, for whether people still get to the stairs and past them
  let walk: { w: number; d: number; x: number; z: number; free: boolean[]; from: number[] } | undefined; const NEAR = 0.36;
  const floorPlan = () => {
    const half = (o.stone ? PILLAR : THICK) / 2;
    const X = [...xs, ...stands.filter(k => Math.abs(k.top - floor) < 0.06).flatMap(k => [k.p.x - k.h[0], k.p.x + k.h[0]])], Z = [...zs, ...stands.filter(k => Math.abs(k.top - floor) < 0.06).flatMap(k => [k.p.z - k.h[2], k.p.z + k.h[2]])], x = Math.max(xs[0] - 6, Math.min(...X)), z = Math.max(zs[0] - 6, Math.min(...Z)), w = Math.ceil((Math.min(xs[xs.length - 1] + 6, Math.max(...X)) - x) / GRID), d = Math.ceil((Math.min(zs[zs.length - 1] + 6, Math.max(...Z)) - z) / GRID);
    const open = Array.from({ length: w * d }, (_, c) => { const px = x + ((c % w) + 0.5) * GRID, pz = z + (Math.floor(c / w) + 0.5) * GRID; return flat(px, pz) && !xs.some(u => Math.abs(u - px) < half + NEAR && zs.some(v => Math.abs(v - pz) < half + NEAR)) && !free.some(k => Math.abs(k.p.x - px) < k.h[0] + NEAR && Math.abs(k.p.z - pz) < k.h[2] + NEAR); });
    const tops = stands.filter(k => isStairs(k.p.kind) && Math.abs(k.top - floor) < 0.3).map(k => { const a = rad(k.p.yaw), r = sizeOf(k.p)[2] / 2 + 0.4; return [k.p.x + Math.sin(a) * r, k.p.z + Math.cos(a) * r]; });
    return { w, d, x, z, free: open, from: open.flatMap((o, c) => (o && tops.some(t => Math.hypot(x + ((c % w) + 0.5) * GRID - t[0], z + (Math.floor(c / w) + 0.5) * GRID - t[1]) < 0.5) ? [c] : [])) };
  };
  const reach = (x0: number, x1: number, z0: number, z1: number, foot: [number, number]) => {
    if (level < OVER) return 1; const { w, d, x, z, free: open, from: starts } = (walk ??= floorPlan()), px = (c: number) => x + ((c % w) + 0.5) * GRID, pz = (c: number) => z + (Math.floor(c / w) + 0.5) * GRID;
    const ok = (c: number) => open[c] && !(px(c) > x0 - NEAR && px(c) < x1 + NEAR && pz(c) > z0 - NEAR && pz(c) < z1 + NEAR), end = open.flatMap((_, c) => (ok(c) && Math.hypot(px(c) - foot[0], pz(c) - foot[1]) < 0.3 ? [c] : [])); if (!end.length) return 0;
    const list = (starts.length ? starts : end).filter(ok), seen = new Set(list); for (let i = 0; i < list.length; i++) { const c = list[i], u = c % w; for (const m of [u ? c - 1 : -1, u < w - 1 ? c + 1 : -1, c - w, c + w]) if (m >= 0 && m < w * d && !seen.has(m) && ok(m)) { seen.add(m); list.push(m); } }
    return end.some(c => seen.has(c)) ? list.length : 0;
  };
  const beyond = (x: number, z: number) => stands.some(k => isStairs(k.p.kind) && Math.abs(k.top - floor) < 0.3 && Math.abs(k.p.x - x) < k.h[0] + 0.2 && Math.abs(k.p.z - z) < k.h[2] + 0.2) ? 'stairs' : flat(x, z) ? 'floor' : null;
  const made = storey({ xs, zs, upper: level > OVER && below.length > 0, beyond, reach, drop: (i, j) => r3(floor - feet[i][j]), clear, joined: (x, z) => stands.some(k => Math.abs(k.top - top) < 0.06 && Math.abs(k.p.x - x) < k.h[0] + 0.1 && Math.abs(k.p.z - z) < k.h[2] + 0.1) }, o, side);
  let error: string | null = (xs.length - 1) * (zs.length - 1) > MANY ? 'Too large to build in one go' : top > HIGHEST - 1.1 ? 'Too high' : Math.max(...feet.flat().map(y => floor - y)) > (below.length ? BOARDS + 0.04 /* beside a stairwell a post stands on the bare beam */ : level > OVER ? 0.04 : 1.2) ? (level > OVER ? 'Part of it hangs over the edge' : 'The posts need more level ground') : o.stone && below.some(k => k.p.kind === 'post') ? 'Wood cannot carry a floor of stone. Build this one in wood too' : b.lift > 0 ? NO_HOLD : null;
  if (!error && o.stairs && !made.stairs) error = 'No room for stairs. Make it longer, or build it without';
  const missing = made.parts.find(p => !sc.allowed.includes(p.kind)); if (missing) error ??= `${SPEC[missing.kind].name}s are not available in this challenge`;
  const group = nextSet(bp.pieces), next = new Map<Kind, number>(), pieces = made.parts.map(({ yaw = 0, y, ...of }): Piece => {
    const n = next.get(of.kind) ?? +nextId(of.kind, bp.pieces).split('-')[1]; next.set(of.kind, n + 1); if (of.kind === 'stairs' && of.rise === 6) delete of.rise;
    const piece: Piece = { ...of, id: `${of.kind}-${n}`, x: r3(of.x) + 0, y: r3(floor + y), z: r3(of.z) + 0, yaw, group };
    if (of.kind === 'post' && stands.some(k => k.p.kind === 'stone' && Math.abs(k.top - piece.y + sizeOf(piece)[1] / 2) < 0.04 && Math.abs(k.p.x - piece.x) < k.h[0] + 0.05 && Math.abs(k.p.z - piece.z) < k.h[2] + 0.05)) piece.pegged = true;
    return piece;
  });
  if (o.stone && pieces.reduce((n, p) => n + stoneUnits(p), bp.pieces.reduce((n, p) => n + stoneUnits(p), 0)) > sc.stoneSupply) error ??= 'Not enough stones in supply';
  // its own pieces fit together, so each is held only against what is there already
  for (const p of pieces) { if (error) break; error = placementError(p, bp.pieces, sc, bp.rubble); }
  return pieces.map(piece => ({ piece, error }));
}
/** Timberwork set down at a spot, `y` being the height it stands at. All of it or nothing. */
function timberwork(list: readonly Timberwork[], at: Spot, y: number, bp: Blueprint, sc: Scenario, error: string | null = null): Ghost[] {
  const all = [...bp.pieces], a = rad(at.yaw), ca = Math.cos(a), sa = Math.sin(a), group = nextSet(all), made = list.map(({ x, y: up, z, yaw = 0, ...of }): Piece => {
    const piece: Piece = { ...of, id: nextId(of.kind, all), x: r3(at.x + ca * x + sa * z) + 0, y: r3(y + up), z: r3(at.z - sa * x + ca * z) + 0, yaw: (at.yaw + yaw) % 360, group };
    error ??= placementError(piece, all, sc, bp.rubble); all.push(piece); return piece;
  });
  return made.map(piece => ({ piece, error }));
}
/** Roofs or hoardings side by side along a drag, each standing on what the last one left. */
function abreast(b: Brush, from: Spot, to: Spot, bp: Blueprint, sc: Scenario, one: (b: Brush, at: Spot, bp: Blueprint, sc: Scenario) => Ghost[]): Ghost[] {
  const a = rad(from.yaw), along = (to.x - from.x) * Math.cos(a) - (to.z - from.z) * Math.sin(a), pitch = spanFor(b.tool, b.wall)[0] + 0.02, n = Math.min(12, Math.floor(Math.abs(along) / pitch + 0.3)), out: Ghost[] = []; let now = bp;
  for (let i = 0; i <= n; i++) {
    const s = Math.sign(along) * i * pitch, made = one(b, { ...from, x: r3(from.x + Math.cos(a) * s), z: r3(from.z - Math.sin(a) * s) }, now, sc);
    out.push(...made); if (made.every(g => !g.error)) now = { ...now, pieces: [...now.pieces, ...made.map(g => g.piece!)] };
  }
  return out;
}
/** A roof on posts of its own, long enough each to reach it from the ground under them, or a roof laid on what stands there. */
function canopies(b: Brush, at: Spot, bp: Blueprint, sc: Scenario): Ghost[] {
  const [wide, deep] = spanFor('roof', b.wall), slate = b.wall?.slate, a = rad(at.yaw);
  if (at.floor !== undefined && !b.wall?.bare) {
    const base = bp.pieces.filter(p => !isParapet(p) && p.kind !== 'roof' && p.kind !== 'brace' && !isTrap(p.kind)), fit = at.error ? null : onFloor({ x: at.x, y: at.floor, z: at.z, yaw: at.yaw, base }, at.yaw, [wide, deep], slate, bp, sc), list = canopy(wide, deep, slate);
    if (fit) for (const [i, [x, z]] of fit.posts.entries()) { list[i].x = x; list[i].z = z; }
    const made = timberwork(list, fit ? { ...at, x: r3(fit.x), z: r3(fit.z) } : at, at.floor + Math.max(0, b.lift), bp, sc, fit ? null : at.error ?? 'No room for the posts of a roof here'); if (b.lift > 0) for (const g of made) g.error ??= NO_HOLD; return made;
  }
  if (b.wall?.bare || at.onTop) {
    const piece: Piece = { id: nextId('roof', bp.pieces), kind: 'roof', x: at.x, y: 0, z: at.z, yaw: at.yaw, ...roofing(wide, deep, slate) }, flat = at.floor !== undefined ? 'It would lie on the floor. Choose With posts' : null, rest = restY(piece, bp.pieces, sc.terrain); piece.y = r3(rest + Math.max(0, b.lift));
    return [{ piece, error: flat ?? placementError(piece, bp.pieces, sc, bp.rubble) ?? (rest - sizeOf(piece)[1] / 2 < 0.05 && b.lift <= 0 ? 'Set it on posts or beams' : null) }];
  }
  const feet = corners(wide, deep).map(([x, z]) => surfaceAt(at.x + Math.cos(a) * x + Math.sin(a) * z, at.z - Math.sin(a) * x + Math.cos(a) * z, bp.pieces, sc.terrain)), top = Math.max(...feet);
  const made = timberwork(canopy(wide, deep, slate, feet.map(y => r3(top - y))), at, top + Math.max(0, b.lift), bp, sc, top - Math.min(...feet) > 2.5 ? 'The posts need more level ground' : null);
  if (b.lift > 0) for (const g of made) g.error ??= NO_HOLD;
  return made;
}
/** Its floor lies across the top of a wall and hangs out over the front. Where the wall is too thin to carry the back as well, posts behind it do. */
const JUT = 0.8;
function hoarding(b: Brush, at: Spot, bp: Blueprint, sc: Scenario): Ghost[] {
  const [wide, deep] = spanFor('hoarding', b.wall), a = rad(at.yaw), sa = Math.sin(a), ca = Math.cos(a), base = bp.pieces.filter(p => !isParapet(p)), near = base.filter(p => Math.hypot(p.x - at.x, p.z - at.z) < wide + 9);
  const top = (x: number, z: number) => Math.max(...[-0.07, 0.07].map(d => surfaceAt(at.x + ca * (x + d) + sa * z, at.z - sa * (x + d) + ca * z, near, sc.terrain, 0.03, at.floor === undefined ? Infinity : at.floor + 0.3))), y = top(0, 0);
  const edge = (s: number) => { const on = (d: number) => Math.abs(top(0, s * d) - y) < 0.04; let d = 0; for (let step; d < 6 && (step = [0.05, 0.1, 0.15].find(s => on(d + s))); ) d += step; let far = d + 0.05; for (let i = 0; i < 4; i++) { const m = (d + far) / 2; if (on(m)) d = m; else far = m; } return d; }, front = edge(1), back = edge(-1), thick = front + back; let error: string | null = at.error ?? null;
  if (y < 0.95 || y - top(0, front + 0.3) < 0.6) error ??= 'Aim at the top of a wall';
  // hung out as far as leaves its weight on the wall, or with posts behind to hold it down
  const alone = Math.min(JUT, 0.3 * deep), held = deep - alone - thick <= 0.05, jut = held ? alone : Math.max(0.3, Math.min(JUT, deep - thick - LEG - 0.06)), mid = front + jut - deep / 2;
  const level = (shift: number) => Array.from({ length: wide }, (_, i) => top(shift + i - (wide - 1) / 2, front - Math.min(0.15, thick / 2))).every(h => Math.abs(h - y) <= 0.04);
  const build = (shift: number, inset: number, error: string | null) => {
    const spot: Spot = { ...at, x: r3(at.x + sa * mid + ca * shift), z: r3(at.z + ca * mid - sa * shift) }, foot = (s: number) => { const h = r3(y - top(shift + s * (wide / 2 - inset), mid - deep / 2 + LEG / 2 + 0.02)); return h < 0.05 ? 0 : h; }, legs: [number, number] = error ? [2, 2] : held ? [0, 0] : [foot(-1), foot(1)];
    if (error && y < 0.95) { spot.x = at.x; spot.z = at.z; } if (legs.some(h => h > 0 && h < 0.2)) error ??= 'Something behind the wall is in the way';
    return timberwork(gallery(wide, deep, b.wall?.slate, legs, inset), spot, Math.max(y, error ? 2 : 0), bp, sc, error);
  };
  const inset = wide > 1 ? 0.3 : 0.2; if (error) return build(0, inset, error);
  // near the end of a wall, or beside another one, it moves along to where it fits. Its posts step aside for the braces of a timber wall
  const shifts = Array.from({ length: 41 }, (_, i) => (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.1).filter(level); if (!shifts.length) return build(0, inset, 'The wall is too short for that width');
  const shields = bp.pieces.filter(p => isParapet(p) && Math.abs(p.y - sizeOf(p)[1] / 2 - y) < 0.1 && Math.hypot(p.x - at.x, p.z - at.z) < wide + deep + 4).map(p => obb(p)), free = shifts.filter(shift => { const o = upright(at.x + sa * mid + ca * shift, y + 0.05, at.z + ca * mid - sa * shift, [wide / 2 - 0.01, 0.8, deep / 2 - 0.01], at.yaw); return !shields.some(q => overlaps(o, q)); });
  if (!free.length) return build(0, inset, 'Crenels or a hoarding stand there already. Take them off first, or choose a roof');
  let first: Ghost[] | null = null;
  for (const shift of free.slice(0, 24)) for (const step of held || wide < 2 ? [0] : [0, 0.15, 0.3, 0.45]) { const made = build(shift, inset + step, null); if (made.every(g => !g.error)) return made; first ??= made; }
  return first!;
}
/** The same roof in another size or covering, on what carries it now. */
export function reroof(p: Piece, slate: boolean): Piece { const { slate: _, ...rest } = p; return slate ? { ...rest, slate: true } : rest; }

/** Stones in courses: so many wide along the stone's length, so many high, every stone square on the one below. A click centres it on the cursor; a drag sets the width. */
function stoneWall(kind: 'stone' | 'block', w: Wall, from: Spot, to: Spot, free: boolean | undefined, bp: Blueprint, sc: Scenario, lift: number): Ghost[] {
  const p = SPEC[kind].pitch, a = rad(from.yaw); let dx = to.x - from.x, dz = to.z - from.z; if (!free) { if (Math.abs(dz) < Math.abs(dx) * 0.2) dz = 0; else if (Math.abs(dx) < Math.abs(dz) * 0.2) dx = 0; }
  const L = Math.hypot(dx, dz), drag = L > p * 0.6, u = drag ? [dx / L, dz / L] : [Math.cos(a), -Math.sin(a)], wide = drag ? Math.min(12, steps(sc, from, { ...to, x: from.x + dx, z: from.z + dz }, SPEC[kind].size[0] / 2, p, 0.35) + 1) : w.wide, yaw = drag ? deg(Math.atan2(-u[1], u[0])) : from.yaw;
  let start = drag ? 0 : -(wide - 1) / 2;
  // An even number centred on one stone would sit over the joints: it moves half a stone, to the side with more wall under it.
  const over = (s: number) => bp.pieces.some(q => q.kind === kind && !q.round && Math.abs(Math.sin(rad(q.yaw - yaw))) < 0.02 && Math.hypot(q.x - from.x - u[0] * s * p, q.z - from.z - u[1] * s * p) < 0.05);
  if (!drag && !free && wide % 2 === 0 && over(0)) { const carried = (first: number) => Array.from({ length: wide }, (_, i) => first + i).filter(over).length; start = carried(-wide / 2) > carried(1 - wide / 2) ? -wide / 2 : 1 - wide / 2; }
  const all = [...bp.pieces], out: Ghost[] = []; let n = +nextId(kind, all).split('-')[1];
  for (let r = 0; r < w.high; r++) for (let i = 0; i < wide; i++) {
    const s = (start + i) * p, piece: Piece = { id: `${kind}-${n}`, kind, x: r3(from.x + u[0] * s), y: 0, z: r3(from.z + u[1] * s), yaw };
    piece.y = r3(restY(piece, within(all, from.on === undefined ? undefined : from.on + r * 0.5), sc.terrain) + (r ? 0 : lift)); const error = placementError(piece, all, sc, bp.rubble); out.push({ piece, error }); if (!error) { all.push(piece); n++; }
  }
  return out;
}
// Each ring is real masonry, including its two piers. Test all feet before
// placing anything so a vault cannot silently bridge an uneven foundation.
export function arch(at: Spot, bp: Blueprint, sc: Scenario, lift: number, size = ARCH_SIZE): Ghost[] {
  const { width, pier, depth } = size;
  const thick = ARCH.thick * width / ARCH_SIZE.width, radius = (width + thick) / 2;
  const angle = rad(at.yaw), c = Math.cos(angle), s = Math.sin(angle);
  const rows = Array.from({ length: depth / ARCH_SIZE.depth }, (_, i) => {
    const offset = (i + .5) * ARCH_SIZE.depth - depth / 2;
    const x = at.x + offset * s, z = at.z + offset * c;
    const feet = [-radius, radius].map(r => ({ x: x + r * c, z: z - r * s }));
    return { x, z, feet };
  });
  const levels = rows.flatMap(row => row.feet.map(p => surfaceAt(p.x, p.z, bp.pieces, sc.terrain)));
  const base = Math.max(...levels) + lift;
  let wedge = +nextId('wedge', bp.pieces).split('-')[1], stone = +nextId('stone', bp.pieces).split('-')[1];
  const list: Piece[] = [];
  for (const row of rows) {
    if (pier) for (const foot of row.feet) list.push({
      id: 'stone-' + stone++, kind: 'stone', x: foot.x, y: base + pier / 2, z: foot.z,
      yaw: at.yaw, cut: [thick, pier, ARCH_SIZE.depth],
    });
    list.push(...archPieces(row.x, base + pier, row.z, at.yaw, wedge, width));
    wedge += ARCH.n;
  }
  const error = Math.max(...levels) - Math.min(...levels) > .05 ? 'All arch feet need the same height'
    : pier && !sc.allowed.includes('stone') ? 'Stone piers are unavailable here'
    : list.map(p => placementError(p, bp.pieces, sc, bp.rubble)).find(Boolean) ?? null;
  return list.map(piece => ({ piece, error, mortared: true }));
}

// ---- edits: each takes what changes and gives back a function for store.edit ----
type Edit = (b: Blueprint) => Blueprint;

/** Calibrate just the selected plate, even when its trap moves as a group. */
export const setPlateLoad = (id: string, threshold: number): Edit => bp => {
  const plate = bp.pieces.find(p => p.id === id);
  if (!plate || plate.fixed || plate.inactive || plate.gear?.kind !== 'plate' || plate.gear.threshold === threshold ||
      !Number.isFinite(threshold) || threshold < PLATE_LOAD.min || threshold > PLATE_LOAD.max) return bp;
  const updated = { ...plate, gear: { ...plate.gear, threshold } };
  return { ...bp, pieces: bp.pieces.map(p => p === plate ? updated : p) };
};
/** Puts defenders back on their feet after the ground under them changed. Anyone with nowhere to stand leaves. */
export function seat(b: Blueprint, sc: Scenario): Blueprint {
  const units: Unit[] = []; let same = true;
  for (const u of b.units ?? []) {
    const ok = (v: Unit) => !unitError(v, b.pieces, units, sc), held = Math.abs(surfaceAt(u.x, u.z, b.pieces, sc.terrain, 0.12, u.y + 0.05) /* on whichever floor */ - u.y) < 0.05 || (u.y < 0.02 && !sc.terrain.length);
    if (held && ok(u)) { units.push(u); continue; } same = false; let v: Unit | null = null;
    for (let r = 0; r < 2 && !v; r += 0.4) for (let k = 0; k < (r ? 8 : 1) && !v; k++) { const x = r3(u.x + Math.cos((k * Math.PI) / 4) * r), z = r3(u.z + Math.sin((k * Math.PI) / 4) * r), w = { ...u, x, z, y: r3(surfaceAt(x, z, b.pieces, sc.terrain)) }; if (ok(w)) v = w; }
    if (v) units.push(v);
  }
  return same ? b : { ...b, units };
}
export const tie = (ids: string[], pieces: Piece[], have: Blueprint['fastenings'], sc: Scenario, kind: FastenKind) => {
  // Cargo is loose. Neither a new stone nor neighbouring masonry can mortar it to the trap.
  pieces = pieces.filter(p => !p.cargo);
  const suspended = pieces.filter(p => p.sling && ids.includes(p.id));
  const kinds = new Map(pieces.map(p => [p.id, p.kind]));
  ids = ids.filter(id => kinds.has(id) && !suspended.some(p=>p.id===id));
  const releases: Fastening[] = suspended.filter(p => !have.some(f=>f.a===p.id)).map(p => ({
    id:'hold-'+p.id, a:p.id, b:'ground', kind:'rope',
    rig:{mode:'wire',threshold:150,...wireOffset(p,pieces)},
  }));
  const stone = ids.filter(i => isStone(kinds.get(i))), wood = ids.filter(i => !isStone(kinds.get(i))), a = autoFasten(wood, pieces, have, sc.terrain, kind === 'iron' ? 'iron' : 'rope'); return [...releases, ...a, ...autoFasten(stone, pieces, [...have, ...a], sc.terrain, kind === 'mortar' ? 'mortar' : 'rope')]; };
/** True when an edit leaves the castle that came with the yard alone. */
export const spares = (was: Blueprint, now: Blueprint) => { const left = new Set(now.pieces); return was.pieces.every(p => !p.fixed || left.has(p)) && (!was.pieces.some(p => p.fixed) || now.fastenings.length === was.fastenings.length && now.fastenings.every((f, i) => f.kind === was.fastenings[i].kind)); };
/** Adds everything in a ghost that has no error. */
export const place = (g: Ghost[], sc: Scenario, kind: FastenKind = 'rope'): Edit => b => {
  // Keep saved joins and trigger offsets exactly as previewed, without
  // auto-tying the trap to nearby pieces or charging twice for its ties.
  if (g[0]?.assembly) return g[0].assembly.base === b ? g[0].assembly.next : b;
  const add = g.filter(x => !x.error), ps = add.flatMap(x => (x.piece ? [x.piece] : [])), us = add.flatMap(x => (x.unit ? [x.unit] : [])); if (!add.length) return b;
  const pieces = [...b.pieces, ...ps];
  if (g.some(x => x.piece?.cargo || x.piece?.sling?.deadfall)) {
    if (add.length !== g.length || new Set(pieces.map(p => p.id)).size !== pieces.length) return b;
    if (ps.some(p => p.sling?.deadfall && !ps.some(q => q.cargo === p.id))) return b;
    if (suspensionPreview(ps, b, sc).some(x => x.error)) return b;
  }
  const joints = ps.length ? tie(ps.map(p => p.id), pieces, b.fastenings, sc, add[0].mortared ? 'mortar' : kind) : [];
  return seat({ ...b, pieces, units: [...(b.units ?? []), ...us], fastenings: [...b.fastenings, ...joints] }, sc);
};
import { pruneCords } from '../sim/fittings.ts';
export const removePiece = (id: string, sc?: Scenario): Edit => b => {
  // The rack and its fitted stones form one removable load. Leave unaffected posts in the yard.
  const removed = new Set([id]);
  for (const p of b.pieces) {
    if (p.sling && [p.sling.left, p.sling.right, p.sling.rear].includes(id)) removed.add(p.id);
    if (p.id === id && p.cargo) removed.add(p.cargo);
  }
  for (const p of b.pieces) if (p.cargo && removed.has(p.cargo)) removed.add(p.id);
  const fastenings = b.fastenings.filter(f => !fasteningMembers(f).some(id => removed.has(id))).map(f => {
    if (!f.rig || !(removed.has(f.rig.weight ?? '') || removed.has(f.rig.lift ?? ''))) return f;
    const { mode, dx, dz, threshold } = f.rig;
    return { ...f, rig: { mode, dx, dz, threshold } };
  });
  const n = { ...b, pieces: pruneCords(b.pieces.filter(p => !removed.has(p.id)),fastenings), units: (b.units ?? []).filter(u => u.id !== id), fastenings };
  return sc ? seat(n, sc) : n;
};
/** A cable follows a moved endpoint or guide. Never silently cut the line by
 * letting a drag take it beyond its legal range. */
function ropeIssue(p: Piece, bp: Blueprint, sc: Scenario) {
  let moved: Piece[] | undefined;
  for (const f of bp.fastenings) {
    if (f.a === p.id && f.rig?.wire) {
      const error = wireError(p, sc, f.rig);
      if (error) return error;
    }
    if (!f.cable || !fasteningMembers(f).includes(p.id)) continue;
    moved ??= bp.pieces.map(q => q.id === p.id ? p : q);
    const error = cableError(f, moved);
    if (error) return error;
  }
  return null;
}
export const movedGhost = (piece: Piece, bp: Blueprint, sc: Scenario): Ghost =>
  ({ piece, error: placementError(piece, bp.pieces, sc, bp.rubble) ?? ropeIssue(piece, bp, sc) });
/** Swaps in a changed piece, keeps joints that still touch, with the kind they had, and ties new contacts. */
export const movePiece = (p: Piece, sc: Scenario, kind: FastenKind = 'rope'): Edit => b => {
  if (p.cargo || p.sling || attached(p.id, b) || ropeIssue(p, b, sc)) return b;
  const pieces = b.pieces.map(q => (q.id === p.id ? p : q)), kept = pruneFastenings(pieces, b.fastenings, sc.terrain);
  return seat({ ...b, pieces, fastenings: [...kept, ...tie([p.id], pieces, kept, sc, kind)] }, sc);
};
export const moveUnit = (u: Unit): Edit => b => ({ ...b, units: (b.units ?? []).map(v => (v.id === u.id ? u : v)) });
/** Turns or tilts a placed piece or defender. Returns the changed copy with any reason it cannot stay. */
export function turned(id: string, by: { yaw?: number; roll?: number; lift?: number }, bp: Blueprint, sc: Scenario): Ghost | null {
  const u = bp.units?.find(v => v.id === id); if (u) return { unit: { ...u, yaw: (u.yaw + (by.yaw ?? 0) + 360) % 360 }, error: null };
  const p = bp.pieces.find(v => v.id === id); if (!p || attached(id,bp)) return null; if (p.kind === 'moat') return { piece: p, error: null }; const q = { ...p, yaw: (p.yaw + (by.yaw ?? 0) + 360) % 360 }; if (by.roll && (p.kind === 'brace' || p.kind === 'wedge')) q.roll = ((p.roll ?? 0) + by.roll) % 360;
  const was = p.y - restY(p, bp.pieces, sc.terrain); q.y = r3(Math.max(aabbHalf(obb(q))[1], by.lift ? p.y + by.lift : Math.abs(was) < 0.05 ? restY(q, bp.pieces, sc.terrain) : p.y)); return movedGhost(q, bp, sc);
}
/** What a piece stands on and how high it hangs above that, in words. */
export function standing(p: Piece, pieces: Piece[], sc: Scenario): string {
  if (p.cargo) return 'Loose stone on the deadfall';
  if (p.sling?.deadfall) return 'Held between two posts';
  if (p.sling) return 'Hanging from two ropes';
  if (p.tree) return 'Rooted tree anchor';
  if (isTrap(p.kind)) return ''; const me = { ...p, id: p.id || 'hand' }, near = pieces.filter(q => q.id !== me.id && Math.abs(q.x - p.x) < 5 && Math.abs(q.z - p.z) < 5), up = me.y - restY(me, near, sc.terrain);
  const touch = contacts([...near, me], sc.terrain).filter(c => c.a === me.id || c.b === me.id).map(c => (c.a === me.id ? c.b : c.a)), name = (id?: string) => { const q = near.find(x => x.id === id); return q && SPEC[q.kind].name.toLowerCase(); };
  if (up > 0.02) return `Raised +${up.toFixed(2)} m · ${touch.length ? `held by ${name(touch[0]) ?? 'the ground'}` : 'no support'}`;
  const foot = me.y - aabbHalf(obb(me))[1], on = touch.includes('ground') ? undefined : touch.find(id => { const q = near.find(x => x.id === id); return q && Math.abs(q.y + aabbHalf(obb(q))[1] - foot) < 0.04; }); return `${name(on) ? `On top of ${name(on)}` : 'On the ground'} · +0.00 m`;
}
/** Where somebody comes to stand who is moved here: on the floor they are on, a step up or anything lower, or on top where that has no room. */
export function foothold(u: Unit, x: number, z: number, bp: Blueprint, sc: Scenario): number {
  const y = r3(surfaceAt(x, z, bp.pieces, sc.terrain, 0.12, u.y + 0.6)), top = r3(surfaceAt(x, z, bp.pieces, sc.terrain)); return y === top || !unitError({ ...u, x, z, y }, bp.pieces, [], sc) ? y : top;
}
/** A small step sideways. It never climbs onto what it bumps into, but comes down when the ground under it ends. */
export function nudged(id: string, dx: number, dz: number, bp: Blueprint, sc: Scenario): Ghost | null {
  const u = bp.units?.find(v => v.id === id); if (u) { const x = r3(u.x + dx), z = r3(u.z + dz), v = { ...u, x, z, y: foothold(u, x, z, bp, sc) }; return { unit: v, error: unitError(v, bp.pieces, bp.units, sc) }; }
  const p = bp.pieces.find(v => v.id === id); if (!p || attached(id,bp)) return null; if (p.kind === 'moat') { dx = Math.sign(dx) * SPEC.moat.pitch; dz = Math.sign(dz) * SPEC.moat.pitch; return movedGhost({ ...p, x: r3(p.x + dx), z: r3(p.z + dz) }, bp, sc); } const q = { ...p, x: r3(p.x + dx), z: r3(p.z + dz) }, held = Math.abs(p.y - restY(p, bp.pieces, sc.terrain)) < 0.05; if (held && !p.mounted) q.y = r3(Math.min(p.y, restY(q, bp.pieces, sc.terrain))); return movedGhost(q, bp, sc);
}
/** Where a dragged piece or defender would go. */
export function dragged(id: string, a: Aim, bp: Blueprint, sc: Scenario, free = false): Ghost | null {
  const u = bp.units?.find(v => v.id === id); if (u) { const s = spotFor({ tool: u.kind, yaw: u.yaw, roll: null, lift: 0, fastenWith: 'rope' }, a, bp, sc, id), v = { ...u, x: s.x, z: s.z, y: s.y ?? r3(surfaceAt(s.x, s.z, bp.pieces, sc.terrain)) }; return { unit: v, error: unitError(v, bp.pieces, bp.units, sc) }; }
  const p = bp.pieces.find(v => v.id === id); if (!p || attached(id,bp)) return null; if (p.kind === 'logroll') {
    const s = spotFor({ tool: p.kind, yaw: p.yaw, roll: null, lift: 0, fastenWith: 'rope', free }, a, bp, sc, id);
    const q: Piece = { ...p, x: s.x, z: s.z, yaw: s.yaw, mounted: s.mounted };
    q.y = s.y ?? r3(restY(q, bp.pieces, sc.terrain));
    return { piece: q, error: placementError(q, bp.pieces, sc, bp.rubble) };
  }
  const hit = p.kind === 'roof' ? bp.pieces.find(q => q.id === a.id && q.id !== id) : undefined, at = p.kind === 'roof' && roofSpot({ tool: 'roof', yaw: p.yaw, roll: null, lift: 0, fastenWith: 'rope', free }, a, hit, bp, sc, p);
  const [x, z] = at ? [at.x, at.z] : snapped(p.kind, p.yaw, a.x, a.z, bp.pieces, sc, id, p.roll, free), q = { ...p, x, z };
  // what is taken from under a floor stays under it
  const foot = p.y - aabbHalf(obb(p))[1], here = within(bp.pieces, foot), all = here.length < bp.pieces.length && restY(p, here, sc.terrain) < restY(p, bp.pieces, sc.terrain) - 0.05 ? here : bp.pieces;
  if (p.kind !== 'moat') q.y = r3(restY(q, all, sc.terrain)); return movedGhost(q, bp, sc);
}
export const applyGhost = (g: Ghost, sc: Scenario): Edit => (g.assembly ? place([g], sc) : g.piece ? movePiece(g.piece, sc) : g.unit ? moveUnit(g.unit) : b => b);
/** Steps a joint through none and each kind that suits the pair. */
export const cycleFastening = (a: string, z: string): Edit => b => {
  if (b.pieces.some(p => (p.sling || p.cargo) && (p.id === a || p.id === z))) return b;
  const k = pairKey(a, z), kindOf = (id: string) => b.pieces.find(p => p.id === id)?.kind, kinds = fastenKinds(kindOf(a), z === 'ground' ? undefined : kindOf(z)), f = b.fastenings.find(x => !x.cable && pairKey(x.a, x.b) === k), next = kinds[f ? kinds.indexOf(f.kind) + 1 : 0];
  if (!f) return { ...b, fastenings: [...b.fastenings, { id: `f-${Date.now().toString(36)}`, a, b: z, kind: next }] };
  return { ...b, fastenings: next ? b.fastenings.map(x => (x === f ? { ...f, kind: next, ...(f.rig && {rig: undefined}) } : x)) : b.fastenings.filter(x => x !== f) };
};
export const rectOf = (r: Rect, y = 0.04): V3[] => [[r.x0, y, r.z0], [r.x1, y, r.z0], [r.x1, y, r.z1], [r.x0, y, r.z1], [r.x0, y, r.z0]];
export const FLAT: Scenario = { ...SCENARIOS.sandbox, terrain: [] }; const alone = new Map<Tool, Blueprint>();
/** The pieces a click puts down for a platform of this kind on flat, empty ground. */
export const storeyAlone = (w: Wall): Piece[] => ghosts({ tool: 'platform', yaw: 0, roll: null, lift: 0, fastenWith: 'rope', wall: w }, { x: 0, z: 0, yaw: 0, roll: 0 }, { x: 0, z: 0, yaw: 0, roll: 0 }, { ...FLAT.starter, pieces: [], units: [], fastenings: [], rubble: [] }, FLAT).map(g => g.piece!);
export function archAlone(wall: Wall) {
  const empty: Blueprint = { ...FLAT.starter, pieces: [], units: [], fastenings: [], rubble: [] };
  const draft = arch({ x: 0, z: 0, yaw: 0, roll: 0 }, empty, FLAT, 0, wall.arch);
  return place(draft, FLAT)(empty);
}
/** This tool placed alone on flat, empty ground, with its automatic ties. */
export function placedAlone(t: Tool): Blueprint {
  if (!alone.has(t)) { const empty = t === 'hoarding' ? walled() : { pieces: [], units: [], fastenings: [], rubble: [] } as unknown as Blueprint, at: Spot = { x: 0, z: 0, yaw: 0, roll: 0 };
    alone.set(t, isPlacing(t) ? place(ghosts({ tool: t, yaw: 0, roll: null, lift: 0, fastenWith: 'rope', wall: WALL }, at, at, empty, FLAT), FLAT)(empty) : empty); }
  return alone.get(t)!;
}
/** A stretch of wall for what cannot be shown or priced without one. */
const walled = (): Blueprint => { const empty = { ...FLAT.starter, pieces: [], units: [], fastenings: [], rubble: [] }, at: Spot = { x: 0, z: 0, yaw: 0, roll: 0 }; return place(stoneWall('stone', { ...WALL, wide: 5, high: 4 }, at, at, false, empty, FLAT, 0), FLAT)(empty); };
/** What placing it there costs, ties included: the price on its tile. */
export function listPrice(t: Tool, wall: Wall = WALL, fastenWith: FastenKind = 'rope') {
  fastenWith = tieOf(t, wall, fastenWith);
  if (!isPlacing(t) || (fastenWith === 'rope' && wall === WALL)) return cost(placedAlone(t)) - (t === 'hoarding' ? cost(walled()) : 0);
  const empty = t === 'hoarding' ? walled() : { ...FLAT.starter, pieces: [], units: [], fastenings: [], rubble: [] };
  const at: Spot = { x: 0, z: 0, yaw: 0, roll: 0 };
  const brush = { tool: t, yaw: 0, roll: null, lift: 0, fastenWith, wall };
  return cost(place(ghosts(brush, at, at, empty, FLAT), FLAT, fastenWith)(empty)) - cost(empty);
}
