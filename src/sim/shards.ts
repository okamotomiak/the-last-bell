// How a stone breaks. What is left of it is always the whole stone less what lies beyond a few flat cracks. That is all a broken stone has to remember: the physics, the picture and the save each work the same shape out of it.
import type RAPIER from '@dimforge/rapier3d-compat';
import { add, clamp, dot, hash, len, mul, qinv, rot, sub, v } from './math.ts';
import type { V3 } from './model.ts';
import type { Body, Simulation } from './sim.ts';

/** `of`: the size of the whole stone. `cuts`: four numbers a crack, and only what has n·p <= d is left. All of it measured from the middle of the whole stone. */
export interface Shard { of: V3; cuts: number[] }
/** One side of a shard, its corners in turn as seen from outside. `crack`: which cut made it, or -1 for a side of the whole stone. */
export interface Side { n: V3; p: V3[]; crack: number }
export interface Solid { sides: Side[]; /** middle and size of the box round it */ at: V3; dims: V3; volume: number }

const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => mul(a, 1 / (len(a) || 1));
function whole([w, h, d]: V3): Side[] {
  const half: V3 = [w / 2, h / 2, d / 2], out: Side[] = [];
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
    const i = (k + 1) % 3, j = (k + 2) % 3, n: V3 = [0, 0, 0]; n[k] = s;
    const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const q: V3 = [0, 0, 0]; q[k] = s * half[k]; q[i] = a * half[i]; q[j] = b * half[j]; return q; });
    out.push({ n, p: s > 0 ? p : p.reverse(), crack: -1 });
  }
  return out;
}
/** What is left of a solid on the near side of a crack. */
function clip(sides: Side[], n: V3, d: number, crack: number): Side[] {
  const out: Side[] = [], edge: V3[] = [];
  for (const s of sides) {
    const p: V3[] = [];
    s.p.forEach((a, i) => {
      const b = s.p[(i + 1) % s.p.length], x = dot(n, a) - d, y = dot(n, b) - d;
      if (x <= 0) p.push(a);
      if (x < 0 !== y < 0 && Math.abs(x - y) > 1e-9) { const c = add(a, mul(sub(b, a), x / (x - y))); p.push(c); edge.push(c); }
    });
    if (p.length > 2) out.push({ ...s, p });
  }
  const u = unit(cross(n, Math.abs(n[0]) < .8 ? [1, 0, 0] : [0, 1, 0])), w = cross(n, u), m = mul(edge.reduce((a, b) => add(a, b), [0, 0, 0] as V3), 1 / (edge.length || 1));
  const ring = edge.map(p => ({ p, a: Math.atan2(dot(sub(p, m), w), dot(sub(p, m), u)) })).sort((a, b) => a.a - b.a).map(o => o.p).filter((p, i, l) => len(sub(p, l[(i + 1) % l.length])) > 1e-5);
  if (ring.length > 2) out.push({ n, p: ring, crack });
  return out;
}
const known = new WeakMap<Shard, Solid | null>();
/** The shape of a shard, or null if its cracks leave nothing worth having. */
export function solid(s: Shard): Solid | null {
  let k = known.get(s); if (k !== undefined) return k;
  let sides = whole(s.of); for (let i = 0; i < s.cuts.length; i += 4) sides = clip(sides, [s.cuts[i], s.cuts[i + 1], s.cuts[i + 2]], s.cuts[i + 3], i / 4);
  const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity]; let volume = 0;
  for (const { p } of sides) { for (const q of p) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], q[i]); hi[i] = Math.max(hi[i], q[i]); } for (let i = 2; i < p.length; i++) volume += dot(p[0], cross(p[i - 1], p[i])) / 6; }
  k = sides.length < 4 || volume < 1e-5 ? null : { sides, at: mul(add(lo, hi), .5), dims: sub(hi, lo), volume }; known.set(s, k); return k;
}
/** How much of the box round it a shard fills. */
export const fills = (s: Shard | undefined) => { const k = s && solid(s); return k ? k.volume / (k.dims[0] * k.dims[1] * k.dims[2]) : 1; };
const keep = (s: Shard, n: V3, d: number): Shard => ({ of: s.of, cuts: [...s.cuts, ...n.map(x => +x.toFixed(4)), +d.toFixed(4)] });

/** Pieces smaller than this, in cubic metres, or thinner than this, in metres, are not kept apart: they are crumbs. */
const LEAST = .012, THIN = .1;
/** Breaks a shard where it was struck, `hit`, into `n` pieces or fewer. The first crack runs through the blow, the next ones each part the biggest piece left. */
export function shatter(s: Shard, hit: V3, n: number, seed: number): Shard[] {
  let left = [s], k = 0;
  for (let tries = 0; left.length < n && tries < n * 3; tries++) {
    const big = left.reduce((a, b) => (solid(a)!.volume >= solid(b)!.volume ? a : b)), { at, dims } = solid(big)!, r = (i: number) => hash(seed + 31 * tries, i) - .5;
    const ax = dims.indexOf(Math.max(...dims)), lean = tries ? .95 : .6, N: V3 = [r(1) * lean, r(2) * lean, r(3) * lean]; N[ax] = 1;
    // a flat stone breaks right through, not along its bed
    for (let i = 0; i < 3; i++) if (i !== ax && dims[i] < .3) N[i] *= dims[i] / .3;
    const p: V3 = [...at]; p[ax] = clamp(k ? at[ax] + r(4) * dims[ax] * .34 : hit[ax] + r(4) * .06, at[ax] - dims[ax] * .27, at[ax] + dims[ax] * .27);
    const u = unit(N), d = dot(u, p), halves = [keep(big, u, d), keep(big, mul(u, -1), -d)];
    if (halves.some(h => { const q = solid(h); return !q || q.volume < LEAST || Math.min(...q.dims) < Math.min(THIN, Math.min(...dims) * .8); })) continue;
    left = left.filter(o => o !== big).concat(halves); k++;
  }
  return left;
}
/** A lump of about this size with its corners broken off, for what a castle's stones leave. */
export function rough(size: V3, seed: number): Shard {
  const dims = mul(size, 1.04); // so that it weighs what a plain block of that size weighs
  let s: Shard = { of: dims, cuts: [] };
  for (let i = 0; i < 4; i++) { const n = unit(dims.map((d, k) => (hash(seed + i, k) < .5 ? -1 : 1) * (.5 + hash(seed + i, k + 3)) / d) as V3), reach = n.reduce((a, x, k) => a + Math.abs(x) * dims[k] / 2, 0), t = keep(s, n, reach * (.52 + .24 * hash(seed + i, 6))), k = solid(t); if (k && k.volume > dims[0] * dims[1] * dims[2] * .45) s = t; }
  return s;
}
/** Knocks the corner off that is nearest to the blow. Null if there is none near, or too much would go with it. */
export function chip(s: Shard, hit: V3, size: number, seed: number): Shard | null {
  const k = solid(s); if (!k) return null; let c: V3 | undefined, near = .4;
  for (const { p } of k.sides) for (const q of p) { const d = len(sub(q, hit)); if (d < near) { near = d; c = q; } }
  if (!c) return null;
  const n = unit(sub(c, k.at).map((x, i) => Math.sign(x) * (.55 + .9 * hash(seed, i + 7))) as V3), left = keep(s, n, dot(n, c) - size * .62), q = solid(left);
  return q && q.volume > k.volume * .9 && q.volume < k.volume - 1e-6 ? left : null;
}
/** Reads a shard out of a save. Anything may be in there. */
export function readShard(raw: unknown, dims: V3): Shard | undefined {
  const s = raw as Shard | undefined, ok = (l: unknown, n: number) => Array.isArray(l) && l.length === n && l.every(x => Number.isFinite(x) && Math.abs(x) <= 100);
  if (!s || !ok(s.of, 3) || !s.of.every(x => x >= .01) || !Array.isArray(s.cuts) || !s.cuts.length || s.cuts.length > 160 || s.cuts.length % 4 || !ok(s.cuts, s.cuts.length)) return;
  for (let i = 0; i < s.cuts.length; i += 4) if (Math.abs(Math.hypot(s.cuts[i], s.cuts[i + 1], s.cuts[i + 2]) - 1) > .01) return;
  const t: Shard = { of: [...s.of], cuts: [...s.cuts] }, k = solid(t); return k && k.dims.every((d, i) => Math.abs(d - dims[i]) < .01) ? t : undefined;
}

export const shardShape = (R: Simulation['R'], s: Shard): RAPIER.ColliderDesc | null => { const k = solid(s); return k && R.ColliderDesc.convexHull(new Float32Array(k.sides.flatMap(f => f.p.flatMap(p => sub(p, k.at))))); };
/** A stone as it is now: whole, or what is left of one, less the corners it has lost. */
const shardOf = (b: Body): Shard => b.chipped ?? b.shard ?? { of: b.dims, cuts: [] };
/** From the middle of a body to a place in the whole stone. */
const inWhole = (S: Simulation, b: Body, p: V3): V3 => add(rot(qinv(S.rotation(b)), sub(p, S.pos(b))), b.shard ? solid(b.shard)!.at : [0, 0, 0]);

/** Balls, spiked stones and stones that carry a rope still break the old way, see Simulation.split. */
export const shatters = (S: Simulation, b: Body) => b.kind === 'stone' && !b.wreckPart && !b.round && !b.spikes && !b.frame && !b.ring && !S.links.some(l => l.cable && (l.a === b || l.b === b || l.cable.guides.some(g => g.body === b)));
/** How much more than a fall or a crush it takes to break a stone with a shot from an engine. It then goes into more pieces than it used to, and a wall would fall sooner without this: measured over some hundred battles for each setting. */
export const SHOT = 1.2;
/** How many pieces a blow makes that is so many times what the stone can take. */
export const piecesFor = (over: number, dims: V3) => Math.min(over < 1.3 ? 2 : over < 1.8 ? 3 : over < 2.5 ? 4 : 6, 1 + Math.floor(dims[0] * dims[1] * dims[2] / .035));

/** A piece of less than this, m³, does not break again: most of a building stone, or a quarter of a great one. Whoever smashes it grinds it to crumbs. */
const SMALL = .165;
/** The stone goes and its pieces take its place, with its motion and whatever mortar still holds them. False if it is too small to break. */
export function breakStone(S: Simulation, b: Body, at: V3, by: string, over: number, power: number, why: string): boolean {
  if (Math.max(...b.dims) <= .5 || fills(b.shard) * b.dims[0] * b.dims[1] * b.dims[2] < SMALL) return false;
  const was = shardOf(b), p = S.pos(b), q = S.rotation(b), hit = inWhole(S, b, at), from = b.shard ? solid(b.shard)!.at : [0, 0, 0] as V3, seed = S.tick * 13 + b.slot * 7;
  const parts = shatter(was, hit, piecesFor(over, b.dims), seed); if (parts.length < 2) return false;
  const lv = arr(b.rb.linvel()), wv = arr(b.rb.angvel()), near = S.touching(b), mine = S.links.filter(l => l.a === b || l.b === b);
  const held = S.takeApart(b, mine, by, power);
  const burst = parts.length > 2 ? Math.min(1.5, .35 * over) : 0;
  const made = parts.map((s, i) => {
    const k = solid(s)!, o = rot(q, sub(k.at, from)), away = unit(rot(q, sub(k.at, hit)));
    const n = S.make(b.id + 'abcdefgh'[i], b.id, 'stone', k.dims, add(p, o), q, false, { cut: [true, true], type: b.type, slate: b.slate, shard: s, wear: Math.min(.5, b.wear * .5) });
    n.shifted = true; n.fire = b.fire; n.origin = b.origin ?? b.parent ?? b.id;
    const spin = cross(wv, o); n.rb.setLinvel(v([lv[0] + spin[0] + away[0] * burst, lv[1] + spin[1] + Math.max(0, away[1]) * burst, lv[2] + spin[2] + away[2] * burst]), true); n.rb.setAngvel(v(add(wv, mul(cross(away, [0, 1, 0]), burst))), true);
    return { n, s, at: k.at };
  });
  S.putBack(held.map(l => {
    const isA = l.a === b, anchor = add(isA ? l.pa : l.pb, from), to = made.reduce((a, c) => (outside(a.s, anchor) <= outside(c.s, anchor) ? a : c));
    if (isA) { l.a = to.n; l.pa = sub(anchor, to.at); } else { l.b = to.n; l.pb = sub(anchor, to.at); } return l;
  }));
  S.emit('fracture', b.id, `${S.name(b)} ${parts.length > 2 ? 'burst into ' + parts.length + ' pieces' : 'cracked in two'}`, at, { other: by, contacts: near, power, inferred: why });
  S.units.scare(p, 3, .5, 'breaking'); return true;
}
/** How far a place in the whole stone lies outside a shard, 0 or less when it is in it. */
export function outside(s: Shard, p: V3) { let far = -Infinity; for (let i = 0; i < 3; i++) far = Math.max(far, Math.abs(p[i]) - s.of[i] / 2); for (let i = 0; i < s.cuts.length; i += 4) far = Math.max(far, s.cuts[i] * p[0] + s.cuts[i + 1] * p[1] + s.cuts[i + 2] * p[2] - s.cuts[i + 3]); return far; }

/** Corners a stone can lose before it breaks, and ticks between two of them. */
const CORNERS = 4, PAUSE = 12;
/** A knock that the stone survives takes a corner off. It is for the eye alone: what the stone weighs and rests on stays as it was until it breaks. */
export function knock(S: Simulation, b: Body, at: V3, by: string, over: number) {
  if (!shatters(S, b) || (b.chips ?? 0) >= CORNERS || S.tick - (b.chipAt ?? -PAUSE) < PAUSE) return;
  const s = chip(shardOf(b), inWhole(S, b, at), .1 + .14 * clamp(over, 0, 1), S.tick + b.slot); if (!s) return;
  b.chipped = s; b.chips = (b.chips ?? 0) + 1; b.chipAt = S.tick; S.emit('chip', b.id, `${S.name(b)} lost a corner`, at, { other: by, power: over, shard: s });
}
const arr = (p: { x: number; y: number; z: number }): V3 => [p.x, p.y, p.z];
