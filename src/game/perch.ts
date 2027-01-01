// Where things go that stand on top of other things: the floor or wall top under a pointer, its edges, and room for a parapet or for the posts of a roof on it.
import { aabbHalf, boxObb, isTrap, obb, overlaps, sizeOf, solids, surfaceAt, type OBB, type Piece, type Scenario, type V3 } from '../sim/model.ts';

const rad = (d: number) => (d * Math.PI) / 180, UP: V3 = [0, 1, 0], FLAT: [V3, V3, V3] = [[1, 0, 0], UP, [0, 0, 1]];
/** Shields and the thin stones of a parapet stand on a floor and are never one themselves. */
export const isParapet = (p: Piece) => p.kind === 'merlon' || (p.kind === 'stone' && !p.round && sizeOf(p)[1] > 0.7 && Math.min(sizeOf(p)[0], sizeOf(p)[2]) < 0.31);
const carries = (p: Piece) => !isParapet(p) && p.kind !== 'brace' && p.kind !== 'roof' && !p.inactive && !isTrap(p.kind);
/** A turned box standing on the ground plane at a height. */
export const upright = (x: number, y: number, z: number, h: V3, yaw: number): OBB => { const c = Math.cos(rad(yaw)), s = Math.sin(rad(yaw)); return { c: [x, y + h[1], z], h, ax: [[c, 0, -s], UP, [s, 0, c]] }; };

export interface Perch { x: number; y: number; z: number; /** the way its timber or stones run */ yaw: number; /** pieces that carry, without parapets and roofs */ base: Piece[] }
/** The top of what the pointer is on, also when it is on the side of it or on a shield that stands there. Null on open ground. */
export function perch(a: { x: number; y: number; z: number; n: V3 }, hit: Piece | undefined, pieces: Piece[], sc: Scenario): Perch | null {
  if (!hit || isTrap(hit.kind) || hit.kind === 'roof' || hit.tree || hit.gear) return null;
  const base = pieces.filter(carries), side = Math.abs(a.n[1]) < 0.5, x = a.x - (side ? a.n[0] * 0.1 : 0), z = a.z - (side ? a.n[2] * 0.1 : 0), half = aabbHalf(obb(hit))[1];
  let y = isParapet(hit) ? hit.y - half : side || hit.kind === 'brace' ? hit.y + half : a.y;
  // from the top of a post up over the beam and the boards on it, but not up a roof post or to the next floor
  for (let n = 0; n < 12; n++) { const up = surfaceAt(x, z, base, sc.terrain, 0.06, y + 0.55); if (up < y + 0.01) break; y = up; }
  const top = surfaceAt(x, z, base, sc.terrain, 0.06, y + 0.05); if (top < 0.05 || Math.abs(top - y) > 0.05) return null;
  return { x, y: top, z, yaw: hit.yaw, base };
}
type Deck = { o: OBB; top: number; r: number };
const decks = new WeakMap<Piece[], Map<number, Deck[]>>();
/** What matters for the floor at a height: what carries it, and what rises out of it. Worked out once for a list of pieces, because a roof looks at hundreds of points. */
function deckOf(p: Perch, sc: Scenario): Deck[] {
  let by = decks.get(p.base); if (!by) decks.set(p.base, by = new Map()); let list = by.get(p.y); if (list) return list;
  list = [...p.base.flatMap(q => solids(q)), ...sc.terrain.map(boxObb)].map(o => { const e = aabbHalf(o); return { o, top: o.c[1] + e[1], r: Math.hypot(e[0], e[2]) + 0.1 }; }).filter(d => d.top > p.y - 0.05 && d.top <= p.y + 0.3);
  by.set(p.y, list); return list;
}
/** Whether the floor is there at a point, at this height. */
function floorAt(p: Perch, sc: Scenario, x: number, z: number): boolean {
  let y = -1; for (const d of deckOf(p, sc)) { const dx = x - d.o.c[0], dz = z - d.o.c[2]; if (d.top > y && dx * dx + dz * dz < d.r * d.r && overlaps({ c: [x, d.o.c[1], z], h: [0.03, 50, 0.03], ax: FLAT }, d.o)) y = d.top; }
  return Math.abs(y - p.y) < 0.05;
}
/** How far the floor goes on in a direction, to the centimetre, at most `most`. A crack between two rows of stones does not end it. */
export function reach(p: Perch, sc: Scenario, x: number, z: number, dx: number, dz: number, most: number): number {
  const on = (d: number) => floorAt(p, sc, x + dx * d, z + dz * d); let lo = 0; if (!on(0)) return 0;
  for (let step; lo < most && (step = [0.05, 0.1, 0.15].find(d => on(lo + d))); ) lo += step; if (lo >= most) return most;
  let hi = lo + 0.05; for (let i = 0; i < 4; i++) { const m = (lo + hi) / 2; if (on(m)) lo = m; else hi = m; } return lo;
}
/** The nearest edge of a floor: which way is out, and how far it is. On top of a wall that is its front or back, never its end, and the side it faced decides. Null in the middle of a floor. */
export function edgeOf(p: Perch, sc: Scenario, yaw: number, near = 0.9, /** how far it has to drop outside, for what hangs out over it */ drop = 0): { yaw: number; out: number; /** from this edge to the one behind */ deep: number } | null {
  const ways = [0, 90, 180, 270].map(t => { const a = (((p.yaw + t) % 360) + 360) % 360; return { yaw: a, out: reach(p, sc, p.x, p.z, Math.sin(rad(a)), Math.cos(rad(a)), 2.5), faces: Math.cos(rad(a - yaw + 1)) }; });
  const deep = (i: number) => ways[i].out + ways[(i + 2) % 4].out, thin = [0, 1].filter(i => deep(i) < 0.75), pick = thin.length === 1 || (thin.length === 2 && deep(0) !== deep(1)) ? [deep(thin[0]) <= deep(thin.at(-1)!) ? thin[0] : thin[1]].flatMap(i => [i, i + 2]) : [0, 1, 2, 3];
  const sheer = (w: { yaw: number; out: number }) => !drop || p.y - surfaceAt(p.x + Math.sin(rad(w.yaw)) * (w.out + 0.3), p.z + Math.cos(rad(w.yaw)) * (w.out + 0.3), p.base, sc.terrain, 0.03, p.y + 0.3) >= drop, clear = pick.filter(i => sheer(ways[i]));
  const best = (clear.length ? clear : pick).map(i => ({ ...ways[i], deep: deep(i) })).sort((a, b) => (thin.length ? 0 : a.out - b.out) + (b.faces - a.faces) * 0.1)[0];
  return best.out > near ? null : best;
}
/** How much room a parapet has to either side of a point on a floor or on open ground, up to what stands there already. */
export function room(x: number, z: number, y: number, yaw: number, thick: number, most: [number, number], p: Perch | null, pieces: Piece[], sc: Scenario): [number, number] {
  const ux = Math.cos(rad(yaw)), uz = -Math.sin(rad(yaw)), far = Math.max(...most) + 1, near = pieces.filter(q => !isTrap(q.kind) && !q.inactive && Math.hypot(q.x - x, q.z - z) < far + 2.5 && q.y + aabbHalf(obb(q))[1] > y + 0.05 && q.y - aabbHalf(obb(q))[1] < y + 1.1).map(q => obb(q));
  const B = sc.build, ok = (d: number) => { const px = x + ux * d, pz = z + uz * d; if (px < B.x0 || px > B.x1 || pz < B.z0 || pz > B.z1 || (p && !floorAt(p, sc, px, pz) && !(floorAt(p, sc, px - ux * 0.07, pz - uz * 0.07) && floorAt(p, sc, px + ux * 0.07, pz + uz * 0.07)))) return false; const o = upright(px, y + 0.02, pz, [0.005, 0.5, thick / 2 - 0.01], yaw); return !near.some(q => overlaps(o, q)); };
  if (!ok(0)) return [0, 0];
  return ([-1, 1] as const).map((s, i) => { let lo = 0; while (lo < most[i] && ok(s * (lo + 0.04))) lo += 0.04; if (lo >= most[i]) return most[i]; let hi = lo + 0.04; for (let n = 0; n < 5; n++) { const m = (lo + hi) / 2; if (ok(s * m)) lo = m; else hi = m; } return lo; }) as [number, number];
}
/** Where a roof goes on a floor: as near the pointer as its four posts find boards to stand on, drawn in from its corners where the floor is narrow. */
export function shelterSpot(p: Perch, yaw: number, wide: number, deep: number, rise: number, clear: number, prop: number, pieces: Piece[], sc: Scenario): { x: number; z: number; posts: [number, number][] } | null {
  // where the floor is hardly deeper than the roof, its middle is the place to begin
  const ahead = [Math.sin(rad(yaw)), Math.cos(rad(yaw))], front = reach(p, sc, p.x, p.z, ahead[0], ahead[1], deep), back = reach(p, sc, p.x, p.z, -ahead[0], -ahead[1], deep); if (front + back < deep) p = { ...p, x: p.x + ahead[0] * (front - back) / 2, z: p.z + ahead[1] * (front - back) / 2 };
  const c = Math.cos(rad(yaw)), s = Math.sin(rad(yaw)), at = (u: number, v: number) => [p.x + c * u + s * v, p.z - s * u + c * v] as const, far = Math.hypot(wide, deep) / 2 + 3.5;
  const near = pieces.filter(q => !isTrap(q.kind) && !q.inactive && Math.hypot(q.x - p.x, q.z - p.z) < far).map(q => { const o = obb(q), h = aabbHalf(o)[1]; return { q, o, top: q.y + h, foot: q.y - h }; }).concat(sc.terrain.map(t => ({ q: { kind: 'stone' } as Piece, o: boxObb(t), top: t.c[1] + t.h[1], foot: t.c[1] - t.h[1] })));
  const inWay = near.filter(k => k.top > p.y + 0.05 && k.foot < p.y + clear), over = near.filter(k => k.top > p.y + clear + 0.01 && k.foot < p.y + clear + rise), seen = new Map<number, boolean>();
  const post = (i: number, j: number) => { const key = i * 1000 + j; let ok = seen.get(key); if (ok === undefined) { const [x, z] = at(i / 10, j / 10), h = prop / 2; ok = [[0, 0], [-0.07, -0.07], [0.07, -0.07], [-0.07, 0.07], [0.07, 0.07]].filter(([u, v]) => floorAt(p, sc, x + u, z + v)).length > 3; if (ok) { const o = upright(x, p.y + 0.02, z, [h + 0.01, clear / 2 - 0.03, h + 0.01], yaw); ok = !inWay.some(k => overlaps(o, k.o)); } seen.set(key, ok); } return ok; };
  const hw = Math.floor((wide / 2 - prop / 2 - 0.03) * 10), hd = Math.floor((deep / 2 - prop / 2 - 0.03) * 10), least = Math.max(5, Math.ceil(deep * 4)), leastWide = Math.max(5, wide * 6), B = sc.build, offs: [number, number][] = [];
  for (let i = -15; i <= 15; i++) for (let j = -15; j <= 15; j++) offs.push([i, j]); offs.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  let best: { x: number; z: number; posts: [number, number][] } | null = null, score = 1e9;
  for (const [i, j] of offs) {
    const d = Math.hypot(i, j) / 10; if (d >= score) break; const [x, z] = at(i / 10, j / 10), slab = upright(x, p.y + clear + 0.02, z, [wide / 2 - 0.005, rise / 2 - 0.02, deep / 2 - 0.005], yaw), e = aabbHalf(slab); if (x - e[0] < B.x0 || x + e[0] > B.x1 || z - e[2] < B.z0 || z + e[2] > B.z1) continue;
    let free: boolean | undefined;
    for (let w = hw; w * 2 >= leastWide; w -= 1) for (let f = hd; f > -hd; f--) for (let b = -hd; f - b >= least; b++) {
      const n = d + (hw - w) * 0.04 + (hd - f + (b + hd)) * 0.01 + Math.abs(f + b) * 0.03; if (n >= score || !post(i - w, j + f) || !post(i + w, j + f) || !post(i - w, j + b) || !post(i + w, j + b)) continue;
      if (!(free ??= !over.some(k => overlaps(slab, k.o)))) break; score = n; best = { x, z, posts: [[-w, b], [-w, f], [w, b], [w, f]].map(([u, v]) => [u / 10, v / 10] as [number, number]) };
    }
  }
  return best;
}

