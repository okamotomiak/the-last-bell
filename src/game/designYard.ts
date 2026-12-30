import { groundUnder, inRect, obb, pieceLabel, surfaceAt, TOUCH, unitError, zoneError, type Blueprint, type Fastening, type Piece, type Rect, type Scenario, type V3 } from '../sim/model.ts';
import type { BuildingSupplies } from '../sim/village.ts';
import { previewTrap, trapFoot } from './trapPlans.ts';
import { bench, round } from './designer.ts';

export type Centre = { x: number; z: number };
export interface Yard {
  bp: Blueprint;
  sc: Scenario;
  centre: Centre;
  floor: number;
  conflict?: number[];
}

/** The ground parts may stand on, in the bench's own coordinates: the yard's build area when it is shown, else the open grid. */
export function buildArea(yard?: Pick<Yard, 'sc' | 'centre'>): Rect {
  if (!yard) return bench.build;
  const { sc: { build: b }, centre: c } = yard;
  return { x0: round(b.x0 - c.x), x1: round(b.x1 - c.x), z0: round(b.z0 - c.z), z1: round(b.z1 - c.z) };
}
/** Test raiders may walk outside the build zone, but must stay in the yard. */
export function pathFits(points: V3[], yard?: Pick<Yard, 'sc' | 'centre'>) {
  return points.every(([x, , z]) => yard
    ? inRect(yard.sc.yard, x + yard.centre.x, z + yard.centre.z)
    : inRect(bench.build, x, z, .01));
}
/** Why an edit takes something out of that ground, or null. What was already outside may still be moved, so it can be brought back. */
export function outsideError(was: Blueprint, next: Blueprint, yard?: Pick<Yard, 'sc' | 'centre'>): string | null {
  const area = buildArea(yard), sc = yard?.sc ?? bench, c = yard?.centre ?? { x: 0, z: 0 };
  const strays = (p: Piece) => zoneError({ ...p, x: p.x + c.x, z: p.z + c.z }, sc);
  const before = new Map(was.pieces.map((p) => [p.id, p])), ties = new Map(was.fastenings.map((f) => [f.id, f]));
  for (const p of next.pieces) {
    const old = before.get(p.id), issue = old === p ? null : strays(p);
    if (issue && !(old && strays(old))) return issue;
  }
  const loose = (f: Fastening | undefined, p: Piece | undefined) => {
    const w = p && f?.rig?.wire;
    return !!w && [0, 2].some((i) => !inRect(area, p.x + w[i], p.z + w[i + 1], 0.01));
  };
  const now = new Map(next.pieces.map((p) => [p.id, p]));
  for (const f of next.fastenings)
    if (loose(f, now.get(f.a)) && !loose(ties.get(f.id), before.get(f.a))) return 'Keep both ends inside the build area';
  return null;
}

type Land = { sc: Pick<Scenario, 'terrain'>; centre: Centre; floor: number };
/** The yard's ground under a point on the bench, in the bench's own heights. */
export const landAt = (y: Land, x: number, z: number) => surfaceAt(x + y.centre.x, z + y.centre.z, [], y.sc.terrain) - y.floor;
/** Where a ray to the ground lands when the ground has ledges: `cast` gives the point at one height. The highest level that is really there wins. */
export function landUnder(y: Land, cast: (height: number) => V3): V3 {
  const levels = [...new Set([0, ...y.sc.terrain.map(t => t.c[1] + t.h[1])])].sort((a, b) => b - a);
  for (const level of levels) {
    const [x, , z] = cast(level - y.floor);
    if (Math.abs(landAt(y, x, z) - level + y.floor) < .01) return [x, level - y.floor, z];
  }
  return cast(-y.floor);
}
/** A cord lying on the ground from under one point to another, over every ledge between them. */
export function trail(y: Land, from: V3, to: V3): V3[] {
  const n = !y.sc.terrain.length ? 1 : Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[2] - from[2]) / .05));
  const at = (i: number): V3 => { const x = from[0] + (to[0] - from[0]) * i / n, z = from[2] + (to[2] - from[2]) * i / n; return [x, landAt(y, x, z) + .035, z]; };
  const out = [at(0)];
  for (let i = 1, last = out[0]; i <= n; i++) {
    const next = at(i);
    if (Math.abs(next[1] - last[1]) > .05) out.push(last, next);
    last = next;
  }
  return [...out, to];
}

// The bench is a window on the yard. Never put the reference pieces in the
// editable blueprint. Their IDs can coincide with the draft's IDs.
export function workCentre({ build: b }: Scenario, point?: Centre): Centre {
  const centre = (lo: number, hi: number, x = (lo + hi) / 2) => Math.round(Math.max(lo, Math.min(hi, x)) * 4) / 4;
  return { x: centre(b.x0, b.x1, point?.x), z: centre(b.z0, b.z1, point?.z) };
}

export function yardFit(
  draft: Blueprint,
  base: Blueprint,
  sc: Scenario,
  centre: Centre,
  supplies?: BuildingSupplies,
  name = 'Workshop trap',
) {
  // Saved plans are re-centred on the cursor. For exact placement keep the
  // original coordinates, including off-centre tripwires and moving pulleys.
  const plan = {
    name,
    workshop: true as const,
    resetAfterRaid: true as const,
    pieces: draft.pieces,
    fastenings: draft.fastenings,
  };
  const result = previewTrap(plan, { ...centre, yaw: 0 }, base, sc, supplies);
  const first = result.ghosts[0]?.piece;
  const floor = first ? round(first.y - draft.pieces[0].y) : 0;
  if (result.uneven) {
    // Name the parts in the editor, not the IDs reserved for the destination yard.
    const { first, other, rise } = result.uneven;
    const label = (i: number) => pieceLabel(draft.pieces[i].id, draft.pieces[i]);
    const [high, low] = rise > 0 ? [other, first] : [first, other];
    const error = `${label(high)} is ${+Math.abs(rise).toFixed(2)} m above ${label(low)}. Both need level ground.`;
    return { ...result, floor, error, conflict: [first, other] };
  }
  return { ...result, floor, conflict: undefined };
}

/** A test inside the yard, in the yard's own coordinates. `at` is where the middle of the bench is. */
export type Site = { bp: Blueprint; sc: Scenario; at: V3; yard: Yard };
/** The start and every bend move with the trap when it is tested in a yard. */
export function testEntry(scout?: V3, route?: V3[], site?: Site) {
  if (!scout) return {};
  if (!site) return { scout, route };
  const shift = ([x, , z]: V3): V3 => [x + site.at[0], 0, z + site.at[2]];
  return { scout: shift(scout), route: route?.map(shift) };
}
/** The draft standing in the yard with everything that is already there, but without its raiders or its rules.
 * The draft keeps its names, so ropes can still be picked and cut. The yard's parts are renumbered instead. */
export function testSite(draft: Blueprint, yard: Yard): Site {
  const { centre: c, floor } = yard, taken = [...draft.pieces, ...draft.fastenings, ...draft.units].map((p) => +(/(\d+)$/.exec(p.id)?.[1] ?? 0));
  const base = Math.max(500, ...taken), own = new Map<string, string>();
  for (const p of [...yard.bp.pieces, ...yard.bp.units]) own.set(p.id, p.id.replace(/\d+$/, (n) => String(+n + base)));
  for (const f of yard.bp.fastenings) own.set(f.id, 'yard-' + f.id);
  const there: Blueprint = JSON.parse(JSON.stringify(yard.bp), (_, v) => (typeof v === 'string' ? own.get(v) ?? v : v));
  delete there.rigMotion;
  return {
    yard, at: [c.x, floor, c.z],
    bp: { ...there,
      pieces: [...draft.pieces.map((p) => ({ ...p, x: round(p.x + c.x), y: round(p.y + floor), z: round(p.z + c.z) })), ...there.pieces],
      fastenings: [...draft.fastenings, ...there.fastenings] },
    // ponytail: a Long Siege yard brings its ground and walls but not its houses, which only stand while the village runs.
    sc: { ...yard.sc, groups: [], impacts: [], engines: [], budget: null, stoneSupply: Infinity, duration: Infinity, objective: false, repel: false,
      goal: undefined, must: undefined, village: undefined, convoy: undefined },
  };
}
/** Nearest clear ground to where the raider should start, on the bench, or undefined. Raiders come in on foot, so never on a ledge. */
export function clearStart(site: Site, from: V3): V3 | undefined {
  const { sc, bp, at } = site, free = { ...sc, build: sc.yard, posts: false, crew: undefined };
  const spots: V3[] = [];
  for (let i = -32; i <= 32; i++) for (let j = -32; j <= 32; j++) spots.push([from[0] + i / 4, 0, from[2] + j / 4]);
  const far = (p: V3) => Math.hypot(p[0] - from[0], p[2] - from[2]);
  return spots.filter((p) => far(p) <= 8).sort((a, b) => far(a) - far(b)).find(([x, , z]) =>
    !unitError({ id: 'scout', kind: 'guard', x: x + at[0], y: 0, z: z + at[2], yaw: 0 }, bp.pieces, bp.units, free));
}

// Search nearby grid points only on request. Keep every joint and stake in
// its original local position, and let the full yard rules approve the move.
export function nearbyFit(draft: Blueprint, yard: Yard, supplies?: BuildingSupplies): Centre | undefined {
  const { sc, centre, bp } = yard;
  const feet = draft.pieces.filter(trapFoot).map(obb);
  if (feet.length < 2) return;
  const points = [];
  const radius = 16; // four metres in quarter-metre grid steps
  for (let i = -radius; i <= radius; i++) for (let j = -radius; j <= radius; j++) {
    const d = i*i + j*j;
    if (!d || d > radius * radius) continue;
    const x = centre.x + i/4, z = centre.z + j/4;
    if (x >= sc.build.x0 && x <= sc.build.x1 && z >= sc.build.z0 && z <= sc.build.z1)
      points.push({x,z,d});
  }
  let checks = 0;
  for (const {x,z} of points.sort((a,b) => a.d-b.d)) {
    const height = (o: typeof feet[number]) =>
      groundUnder({...o,c:[round(o.c[0]+x),o.c[1],round(o.c[2]+z)]},sc.terrain);
    const floor = height(feet[0]);
    if (!feet.every(o => Math.abs(height(o)-floor) < TOUCH)) continue;
    // Bound costly collision checks on crowded yards.
    if (!yardFit(draft,bp,sc,{x,z},supplies).error) return {x,z};
    if (++checks >= 48) break;
  }
}
