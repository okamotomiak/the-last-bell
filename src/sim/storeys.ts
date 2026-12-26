// A storey of a castle: posts or pillars in rows, beams across them, a floor on top, and if asked for walls between the posts, battlements and stairs.
// Only ordinary pieces, so that it is built, chopped, burnt and brought down like anything else.
import type { V3 } from './model.ts';
import type { Timberwork } from './fortifications.ts';

export interface Storey {
  /** Slate on stone pillars in place of planks on posts. */ stone: boolean;
  /** Walls between the posts, with one bay left open to go in by. On an upper floor they are breast high. */ walled: boolean;
  battlements: boolean; stairs: boolean;
  /** Room between the floor and the beams, m. */ height: number;
}
export const STOREY: Storey = { stone: false, walled: false, battlements: true, stairs: true, height: 2.4 };
export const HEIGHTS = [2.4, 3.6] as const;
/** The side of a storey: towards -z, -x, +z and +x, in the order they come by when it is turned. */
export type Side = 0 | 1 | 2 | 3;
/** The furthest apart two rows of posts stand, how far their middles are from the edge, how thick a post is, a pillar, a beam and a floor. Wood and stone come out equally high, so that they join. */
export const BAY = 2.52, EDGE = 0.25, THICK = 0.4, PILLAR = 0.5, BEAM = 0.3, BOARDS = 0.14, OVER = BEAM + BOARDS;
const WIDE = 1.2, STEP = 0.4, GAP = 0.02, LANDING = 1.25, NARROW = 0.8, BREAST = 1.1;
const r4 = (n: number) => +n.toFixed(4);
/** Where the rows of posts go between two edges. */
export const rows = (lo: number, hi: number): number[] => { const a = lo + EDGE, b = hi - EDGE, n = Math.max(1, Math.ceil((b - a) / BAY - 1e-6)); return Array.from({ length: n + 1 }, (_, i) => r4(a + ((b - a) * i) / n)); };
export const stepsUp = (height: number) => Math.round((height + OVER) / STEP);

export interface Frame {
  xs: number[]; zs: number[];
  /** How far below the foot of the storey the post at row i, j has to reach. */ drop: (i: number, j: number) => number;
  /** Whether stairs can stand on this rectangle at the foot of the storey. */ clear: (x0: number, x1: number, z0: number, z1: number) => boolean;
  /** Whether a floor of the same height goes on beyond this point of the edge. */ joined: (x: number, z: number) => boolean;
  /** Whether it stands on another floor. */ upper?: boolean;
  /** How much of the floor somebody who came up to it can still walk with stairs on this rectangle, 0 when that leaves out the foot of them. */ reach: (x0: number, x1: number, z0: number, z1: number, foot: [number, number]) => number;
  /** What somebody steps onto who leaves at this point at the foot of the storey. */ beyond: (x: number, z: number) => 'stairs' | 'floor' | null;
}
/** Where the floor is left open: between which two beams, and from where to where along them, m. */
type Hole = { row: number; from: number; to: number };
type Flight = { x: number; z: number; yaw: number; side?: Side; bay?: number; /** beside the wall instead of straight up to it */ along?: true; hole?: Hole };
/** Every piece of a storey, its middle in metres, `y` from the foot of the storey. What carries comes first. */
export function storey(f: Frame, o: Storey, side: Side = 0): { parts: Timberwork[]; stairs: boolean } {
  const { xs, zs } = f, H = o.height, parts: Timberwork[] = [], half = EDGE;
  // beams run along the longer side, and the floor lies across them from beam to beam
  const alongX = xs.length > zs.length || (xs.length === zs.length && xs[xs.length - 1] - xs[0] >= zs[zs.length - 1] - zs[0]), us = alongX ? xs : zs, vs = alongX ? zs : xs, at = (u: number, v: number) => (alongX ? { x: r4(u), z: r4(v) } : { x: r4(v), z: r4(u) }), yaw = alongX ? 0 : 90;
  const u0 = us[0] - half, u1 = us[us.length - 1] + half, wide = u1 - u0;
  const flight = o.stairs ? climb(f, o, side, alongX, us, vs, u0) : null, hole = flight?.hole;
  const thick = o.stone ? PILLAR : THICK;
  for (let i = 0; i < us.length; i++) for (let j = 0; j < vs.length; j++) {
    const d = alongX ? f.drop(i, j) : f.drop(j, i), p = at(us[i], vs[j]);
    if (!o.stone) { parts.push({ kind: 'post', ...p, y: r4((H - d) / 2), ...(d < 0.005 && H === 2.4 ? {} : { cut: [THICK, r4(H + d), THICK] as V3 }) }); continue; }
    parts.push({ kind: 'stone', ...p, y: r4((H - d) / 2), cut: [PILLAR, r4(H + d), PILLAR] });
  }
  // the wall between two posts, left out where people go in
  const E: { side: Side; bays: number }[] = [{ side: 0, bays: xs.length - 1 }, { side: 1, bays: zs.length - 1 }, { side: 2, bays: xs.length - 1 }, { side: 3, bays: zs.length - 1 }];
  const edge = (s: Side, b: number) => { const l = s % 2 ? zs : xs, mid = (l[b] + l[b + 1]) / 2, wide = l[b + 1] - l[b]; return { wide, x: s % 2 ? (s === 1 ? xs[0] : xs[xs.length - 1]) : mid, z: s % 2 ? mid : (s === 0 ? zs[0] : zs[zs.length - 1]), yaw: s % 2 ? 90 : 0, nx: s === 1 ? -1 : s === 3 ? 1 : 0, nz: s === 0 ? -1 : s === 2 ? 1 : 0 }; };
  if (o.walled) {
    const own = E[side].bays, ways = f.upper ? E.flatMap(e => Array.from({ length: e.bays }, (_, bay) => { const p = edge(e.side, bay); return { side: e.side, bay, to: f.beyond(p.x + p.nx * (EDGE + 0.3), p.z + p.nz * (EDGE + 0.3)) }; })) : [];
    const first = flight?.side === side && (own < 2 || flight.along) ? { side: ((side + 1) % 4) as Side, bay: 0 } : { side, bay: flight?.side === side && flight.bay === own - 1 ? 0 : own - 1 };
    // on a floor that goes on around it there is a way out to that as well
    const outs = ways.filter(w => w.to === 'floor' && !(flight?.side === w.side && (flight.along || flight.bay === w.bay))), door = !f.upper ? first : outs.find(w => w.side === first.side && w.bay === first.bay) ?? outs.find(w => w.side === first.side) ?? outs[0];
    const opens = (s: Side, bay: number) => ways.some(w => w.side === s && w.bay === bay && w.to === 'stairs') || (s === door?.side && bay === door.bay);
    for (const e of E) for (let b = 0; b < e.bays; b++) {
      const p = edge(e.side, b), long = r4(p.wide - thick - GAP), deep = o.stone ? 0.36 : 0.12; if (long < 0.3 || opens(e.side, b)) continue;
      if (f.upper) { // breast high, to shoot over, unless the battlements of the floor below stand there already
        const dx = (p.nx ? deep : long) / 2, dz = (p.nx ? long : deep) / 2; if (!f.clear(p.x - dx, p.x + dx, p.z - dz, p.z + dz)) continue;
        parts.push({ kind: o.stone ? 'stone' : 'merlon', x: r4(p.x), z: r4(p.z), yaw: p.yaw, y: r4(BREAST / 2 + (o.stone ? 0 : 0.015)), cut: [long, BREAST, deep] }); continue;
      }
      const k = Math.round(H / 0.8), low = 0.08; // boards clear of the beam and of the floor, or they would carry what is above
      if (o.stone) for (let c = 0; c < k; c++) parts.push({ kind: 'stone', x: r4(p.x), z: r4(p.z), yaw: p.yaw, y: r4(((c + 0.5) * H) / k), cut: [long, r4(H / k), deep] });
      else parts.push({ kind: 'merlon', x: r4(p.x), z: r4(p.z), yaw: p.yaw, y: r4((H - low) / 2 + 0.015), cut: [long, r4(H - low - 0.03), deep] });
    }
  }
  for (const v of vs) for (let i = 0; i + 1 < us.length; i++) {
    const lo = us[i] - (i ? 0 : half) + (i ? GAP / 2 : 0), hi = us[i + 1] + (i + 2 < us.length ? -GAP / 2 : half), L = r4(hi - lo);
    parts.push({ kind: o.stone ? 'stone' : 'beam', ...at((lo + hi) / 2, v), yaw, y: r4(H + BEAM / 2), ...(!o.stone && L === 2.5 ? {} : { cut: [L, BEAM, o.stone ? PILLAR : BEAM] as V3 }) });
  }
  for (let j = 0; j + 1 < vs.length; j++) for (const [a, b] of hole?.row === j ? [[0, hole.from], [hole.to, wide]] : [[0, wide]]) {
    const n = Math.max(1, Math.round((b - a) / (o.stone ? 1 : 0.84))), board = (b - a) / n, lo = vs[j] - (j ? 0 : half) + (j ? GAP / 2 : 0), hi = vs[j + 1] + (j + 2 < vs.length ? -GAP / 2 : half); if (board < 0.1) continue;
    for (let i = 0; i < n; i++) parts.push({ kind: o.stone ? 'stone' : 'plank', ...at(u0 + a + (i + 0.5) * board, (lo + hi) / 2), yaw: (yaw + 90) % 180, y: r4(H + BEAM + BOARDS / 2), cut: [r4(hi - lo), BOARDS, r4(board - GAP)], ...(o.stone && { slate: true as const }) });
  }
  if (o.battlements) for (const e of E) for (let b = 0; b < e.bays; b++) {
    if (flight?.side === e.side && flight.bay === b) continue;
    const p = edge(e.side, b), d: V3 = o.stone ? [0.7, 0.9, 0.25] : [0.76, 1.12, 0.34], w = Math.min(d[0], p.wide * 0.3), out = half - d[2] / 2; if (w < 0.3) continue;
    if (f.joined(p.x + p.nx * (half + 0.3), p.z + p.nz * (half + 0.3))) continue;
    // clear of the rows of posts, so that another storey can go on top
    const end = alongX === !(e.side % 2) ? null : e.side === (alongX ? 1 : 0) ? 0 : wide; if (hole && end !== null && b === hole.row && end > hole.from - LANDING + 0.1 && end < hole.to + LANDING - 0.1) continue;
    for (const s of [-1, 1]) {
      const off = s * Math.min(p.wide * 0.24, p.wide / 2 - PILLAR / 2 - 0.02 - w / 2), x = p.x + (e.side % 2 ? 0 : off) + p.nx * out, z = p.z + (e.side % 2 ? off : 0) + p.nz * out;
      if (hole && end === null && hole.row === ((e.side === (alongX ? 0 : 1)) ? 0 : vs.length - 2)) { const c = (alongX ? x : z) - u0; if (c + w / 2 > hole.from && c - w / 2 < hole.to) continue; }
      parts.push({ kind: o.stone ? 'stone' : 'merlon', x: r4(x), z: r4(z), yaw: p.yaw, y: r4(H + OVER + d[1] / 2 + (o.stone ? 0 : 0.015)), ...(w === d[0] && !o.stone ? {} : { cut: [r4(w), d[1], d[2]] as V3 }) });
    }
  }
  if (flight) { const rise = stepsUp(H); parts.push({ kind: 'stairs', x: r4(flight.x), z: r4(flight.z), yaw: flight.yaw, y: r4((rise * STEP) / 2), rise }); }
  return { parts, stairs: !!flight };
}
/** Where the stairs go: outside on the side asked for, else on another side, else beside the wall, else up through a hole in the floor. */
function climb(f: Frame, o: Storey, side: Side, alongX: boolean, us: number[], vs: number[], u0: number): Flight | null {
  const H = o.height, { xs, zs } = f, long = stepsUp(H) * STEP, half = EDGE, X = [xs[0] - half, xs[xs.length - 1] + half], Z = [zs[0] - half, zs[zs.length - 1] + half];
  // of all the places the one that leaves the most of the floor to walk on, the first of them where it makes no difference
  let best: Flight | null = null, most = 0;
  const offer = (made: Flight, up: boolean, a: number, sign: number, tight = false) => {
    const w = WIDE / 2, dx = up ? w : a, dz = up ? a : w, foot: [number, number] = up ? [made.x, made.z + sign * (a + 0.35)] : [made.x + sign * (a + 0.35), made.z], n = f.reach(made.x - dx, made.x + dx, made.z - dz, made.z + dz, foot) * (tight ? 0.6 : 1); if (n > most * 1.03) { most = n; best = made; }
  };
  for (const turn of [0, 1, 3, 2]) {
    const s = ((side + turn) % 4) as Side, l = s % 2 ? zs : xs, mid = (l.length - 2) / 2;
    for (const b of l.slice(1).map((_, i) => i).sort((p, q) => Math.abs(p - mid) - Math.abs(q - mid))) {
      if (l[b + 1] - l[b] < WIDE + 0.1) continue;
      const c = (l[b] + l[b + 1]) / 2, near = s === 0 ? Z[0] : s === 1 ? X[0] : s === 2 ? Z[1] : X[1], out = s === 0 || s === 1 ? -1 : 1, m = near + out * (long / 2 + 0.01), x = s % 2 ? m : c, z = s % 2 ? c : m, a = s % 2 ? long / 2 : WIDE / 2, d = s % 2 ? WIDE / 2 : long / 2, foot = s % 2 ? [x + (out > 0 ? 0 : -0.7), x + (out > 0 ? 0.7 : 0)] : [z + (out > 0 ? 0 : -0.7), z + (out > 0 ? 0.7 : 0)];
      // room to step on as well
      if (f.clear(s % 2 ? foot[0] - a : x - a, s % 2 ? foot[1] + a : x + a, s % 2 ? z - d : foot[0] - d, s % 2 ? z + d : foot[1] + d)) offer({ x, z, yaw: [0, 90, 180, 270][s], side: s, bay: b }, !(s % 2), long / 2, out);
    }
    if (best) return best;
  }
  // no room to go straight up to it: along the side, and off to the side at the top
  for (const turn of [0, 1, 3, 2]) {
    const s = ((side + turn) % 4) as Side, l = s % 2 ? zs : xs, near = s === 0 ? Z[0] : s === 1 ? X[0] : s === 2 ? Z[1] : X[1], v = near + (s === 0 || s === 1 ? -1 : 1) * (WIDE / 2 + 0.01), w = WIDE / 2, a = long / 2;
    for (let b = 0; b + 1 < l.length; b++) for (const up of [1, -1]) for (const on of [0, 0.25, 0.5]) { // the last two steps lie between two posts
      if ((l[b + 1] - l[b]) / 2 < STEP + on + 0.25) continue;
      const u = (l[b] + l[b + 1]) / 2 + up * (STEP + on - a), foot = up > 0 ? [u - a - 0.7, u + a] : [u - a, u + a + 0.7], x = s % 2 ? v : u, z = s % 2 ? u : v;
      if (f.clear(s % 2 ? v - w : foot[0], s % 2 ? v + w : foot[1], s % 2 ? foot[0] : v - w, s % 2 ? foot[1] : v + w)) offer({ x, z, yaw: s % 2 ? (up > 0 ? 0 : 180) : up > 0 ? 90 : 270, side: s, bay: b, along: true }, !!(s % 2), a, -up);
    }
    if (best) return best;
  }
  // the floor is open over the whole flight, with room to step off at the top of it and to step on at its foot
  const width = us[us.length - 1] + half - u0, open = long + 0.08;
  const last = vs.length - 2, order = vs.slice(1).map((_, i) => ((alongX ? side === 2 : side === 3) ? last - i : i));
  // on a small floor with a narrower landing, so that there is room for the foot as well
  for (const least of [LANDING, NARROW]) { if (best) break; for (const row of order) if (vs[row + 1] - vs[row] > WIDE + 0.3) for (const up of [1, -1]) for (let land = least; land + open + 0.5 <= width; land += 0.25) {
    const edge = up > 0 ? width - land : land, ends = [edge, edge - up * open]; if (us.some(n => ends.some(e => Math.abs(u0 + e - n) < PILLAR / 2))) continue; // a post of the next storey stands on the boards or on the beam, not half and half
    const u = u0 + edge - up * open / 2, v = (vs[row] + vs[row + 1]) / 2, x = alongX ? u : v, z = alongX ? v : u, a = long / 2, w = WIDE / 2, foot = up > 0 ? [u - a - 0.5, u + a] : [u - a, u + a + 0.5];
    if (f.clear(alongX ? foot[0] : x - w, alongX ? foot[1] : x + w, alongX ? z - w : foot[0], alongX ? z + w : foot[1])) offer({ x, z, yaw: alongX ? (up > 0 ? 90 : 270) : up > 0 ? 0 : 180, hole: { row, from: up > 0 ? edge - open : edge, to: up > 0 ? edge : edge + open } }, !alongX, a, -up, us.some(n => { const d = (u0 + ends[1] - n) * up; return d > -0.2 && d < 0.8; }) /* a post right before the foot leaves no way round the lowest step */);
  } }
  return best;
}
