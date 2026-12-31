// Finds the biggest collapse in a recording and films it. Pure: everything follows from the recording and a tick.
import { obb, type V3 } from '../../sim/model.ts';
import { clamp } from '../../sim/math.ts';
import { headTick, indexOf, terrainAt, type Recording } from '../recording.ts';
import { QP, STRIDE } from '../../sim/tune.ts';
import { HZ, SETTLE } from './types.ts';

/** at runs 0..1 over the film. */
export interface Move { at: number; eye: V3; look: V3; fov: number }
export interface Cinema { fromTick: number; toTick: number; peak: number; focus: V3; moves: Move[]; big: boolean; /** seconds of film */ length: number; /** film seconds passed at each tick from fromTick */ passed: Float32Array }
const WORTH: Record<string, number> = { split: 3, fracture: 3, release: 1.2, shift: 0.8, burnt: 2, wrecked: 6, 'bell-fell': 8, 'bell-detached': 5, breach: 2, slam: 4 }, SPAN = 2.5 * HZ;

/** How much of somebody a film leaves out, 0 to 1. Only whoever the lens is about to go through, since nobody wants to see the inside of them: it is measured from the outside of the body, so whoever is filmed close stays whole, however great. at: the middle of them, dims: as the simulation has them. */
export function atLens(at: ArrayLike<number>, dims: V3, eye: { x: number; y: number; z: number }) {
  const gap = Math.hypot(Math.max(0, Math.hypot(at[0] - eye.x, at[2] - eye.z) - dims[0]), Math.max(0, Math.abs(at[1] - eye.y) - dims[0] - dims[1])); return clamp((.45 - gap) / .25, 0, 1);
}
/** Slow near the peak, close to real time at both ends. */
export const speedAt = (tick: number, peak: number) => { const d = (tick - peak) / HZ; return d < 0 ? 0.22 + 0.68 * clamp((-d - 0.25) / 1.1, 0, 1) : 0.22 + 0.5 * clamp((d - 0.7) / 1.6, 0, 1); };
export function findCollapse(r: Recording): Cinema {
  const ix = indexOf(r), head = headTick(r), hits = [...r.events.filter(e => WORTH[e.type]).map(e => ({ t: e.tick, p: e.pos, w: e.masonry?.fallen ? 7 : WORTH[e.type] })), ...ix.thumps.filter(t => r.bodies[t.slot]?.kind !== 'unit' && !r.bodies[t.slot]?.id.startsWith('boulder')).map(t => ({ t: t.tick, p: t.p, w: 0.5 }))].filter(h => h.t > SETTLE).sort((a, b) => a.t - b.t);
  let best = 0, i0 = 0, i1 = 0, sum = 0; for (let i = 0, j = 0; j < hits.length; j++) { sum += hits[j].w; while (hits[j].t - hits[i].t > SPAN) sum -= hits[i++].w; if (sum > best) { best = sum; i0 = i; i1 = j; } }
  const big = best >= 4, set = hits.slice(i0, i1 + 1), b = r.scenario.bell, mid = (k: number) => { const s = [...set].sort((x, y) => x.p[k] - y.p[k]), half = set.reduce((n, h) => n + h.w, 0) / 2; let n = 0; for (const h of s) if ((n += h.w) >= half) return h.p[k]; return 0; };
  const last = r.result?.tick ?? head, focus: V3 = big ? [mid(0), clamp(mid(1), 0.7, r.scenario.fixed ? 15 : 3.5), mid(2)] : [b[0], b[1] + 1.3, b[2] + 0.6], first = big ? set[0].t : last - 60, peak = big ? first + (set[set.length - 1].t - first) * 0.35 : last - 20;
  const fromTick = Math.max(0, Math.round(first - 1.4 * HZ)), toTick = Math.max(fromTick + 30, Math.min(head, Math.round((big ? set[set.length - 1].t : last) + 2 * HZ))), passed = new Float32Array(toTick - fromTick + 1); for (let i = 1; i < passed.length; i++) passed[i] = passed[i - 1] + 1 / HZ / speedAt(fromTick + i, peak);
  return { fromTick, toTick, peak, focus, moves: path(r, fromTick, focus, big, crowd(r, fromTick, toTick, passed)), big, length: passed[passed.length - 1], passed };
}
const LEGS = 6, along = (u: number) => 0.35 * u + 0.65 * ease(u);
/** Where people are while the camera is near each point of its path. */
function crowd(r: Recording, from: number, to: number, passed: Float32Array): V3[][] {
  const out: V3[][] = Array.from({ length: LEGS + 1 }, () => []), end = Math.max(0.01, passed[passed.length - 1]); let last = -99;
  for (const f of r.frames) { if (f.tick < from || f.tick > to || f.tick - last < 9) continue; last = f.tick; const leg = out[Math.round(along(passed[f.tick - from] / end) * LEGS)]; for (const b of r.bodies) if (b?.kind === 'unit' && b.slot < f.n && b.born <= f.tick && b.died > f.tick) { const o = b.slot * STRIDE; leg.push([f.xf[o] / QP, f.xf[o + 1] / QP, f.xf[o + 2] / QP]); } }
  return out;
}
/** Tries arcs from every side and keeps the one that stays clearest of rock and castle. */
function path(r: Recording, fromTick: number, f: V3, big: boolean, people: V3[][]): Move[] {
  const s = r.scenario, y = s.yard, solid = [...terrainAt(r, fromTick).map(t => ({ c: t.c, h: t.h })), ...r.blueprint.pieces.map(p => { const o = obb(p), m = Math.max(...o.h); return { c: o.c, h: [m * 0.5, o.h[1], m * 0.5] as V3, soft: true }; })], R = big ? 6.4 : 5.6, N = LEGS, arc = big ? 1.15 : 0.8; let best: Move[] = [], low = 1e9;
  const inside = (p: V3, pad: number) => { let n = 0; for (const b of solid) if ([0, 1, 2].every(k => Math.abs(p[k] - b.c[k]) < b.h[k] + pad)) n += 'soft' in b ? 0.15 : 1; return n; };
  for (let a = 0; a < 16; a++) for (const dir of [-1, 1]) for (const lift of [0, 1.6]) {
    const a0 = (a / 16) * Math.PI * 2, m: Move[] = []; let bad = (1 - Math.cos(a0 + (dir * arc) / 2)) * 1.2 + lift * 0.35; // prefers the raiders' side, and low
    for (let i = 0; i <= N; i++) {
      const u = i / N, g = a0 + dir * arc * u, rad = R * (1.22 - 0.42 * Math.sin(u * Math.PI * 0.85)), eye: V3 = [f[0] + Math.sin(g) * rad, Math.max(0.7, f[1] + lift + 0.5 + 1.5 * u * u), f[2] + Math.cos(g) * rad]; m.push({ at: u, eye, look: [f[0], f[1] + 0.25 - 0.45 * u, f[2]], fov: 46 - 7 * Math.sin(u * Math.PI) });
      // a person at the lens, or standing close in front of it, spoils the shot
      let block = 0; for (const p of people[i]) { const dx = p[0] - eye[0], dy = p[1] - eye[1], dz = p[2] - eye[2], lx = f[0] - eye[0], ly = f[1] - eye[1], lz = f[2] - eye[2], L = Math.hypot(lx, ly, lz), t = (dx * lx + dy * ly + dz * lz) / L, miss = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - t * t)); if (Math.hypot(dx, dy, dz) < 1.8) block += 2; else if (t > 0 && t < L * 0.6 && miss < 0.8) block += 0.7; } bad += Math.min(4, block);
      if (eye[0] < y.x0 + 0.3 || eye[0] > y.x1 - 0.3 || eye[2] < y.z0 + 0.3) bad += 2; bad += inside(eye, 0.5) * 3; for (let k = 1; k < 7; k++) { const t = k / 8; bad += inside([eye[0] + (f[0] - eye[0]) * t, eye[1] + (f[1] - eye[1]) * t, eye[2] + (f[2] - eye[2]) * t], 0.08) * (k < 5 ? 0.9 : 0.2); }
    }
    if (bad < low) { low = bad; best = m; }
  }
  return best;
}
const ease = (x: number) => x * x * (3 - 2 * x), cr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
/** Camera for a tick. With reduced motion it holds three still views instead of sweeping. */
export function shotAt(c: Cinema, tick: number, calm: boolean, out: { eye: V3; look: V3; fov: number }) {
  const i = clamp(tick - c.fromTick, 0, c.passed.length - 1), k = Math.floor(i), sec = c.passed[k] + ((c.passed[k + 1] ?? c.passed[k]) - c.passed[k]) * (i - k), u = clamp(sec / Math.max(0.01, c.length), 0, 1), n = c.moves.length - 1, x = calm ? [0.15, 0.5, 0.9][Math.min(2, Math.floor(u * 3))] * n : along(u) * n, j = Math.min(n - 1, Math.floor(x)), t = x - j, m = (e: number) => c.moves[clamp(e, 0, n)], a = m(j - 1), b = m(j), d = m(j + 1), e = m(j + 2);
  for (let q = 0; q < 3; q++) { out.eye[q] = cr(a.eye[q], b.eye[q], d.eye[q], e.eye[q], t); out.look[q] = cr(a.look[q], b.look[q], d.look[q], e.look[q], t); } out.fov = b.fov + (d.fov - b.fov) * t; return out;
}
