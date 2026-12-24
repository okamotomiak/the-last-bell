// The ground under a wyvern: its two feet stay where they came down until it lifts one, and each is heard as it comes down; and what its tail and wings have to clear as it comes in over a wall.
// The steps are worked out from the landing on, on every second tick of the recording, so a jump in the replay shows the same.
import * as T from 'three';
import { ANIM, type BodyMeta } from '../../sim/tune.ts';
import { WING } from '../../sim/air.ts';
import { alive, frameAt, pose, POSE, terrainAt, type Recording } from '../recording.ts';
import { LIFT, type WyvernRig } from './clipRig.ts';
import type { Noise } from './gait.ts';
import { stateAt, still } from './mountRig.ts';
import { stance } from './wings.ts';

const GRID = 2, /** where a foot belongs, across and ahead */ WIDE = .24, BACK = -.36, A = new Float32Array(POSE), now = still('wyvern'), P = new T.Vector3(), ends = new T.Vector3(), mute = {} as WyvernRig;
interface Foot { x: number; z: number; /** the step it is taking: from where, since when, for how long */ fx: number; fz: number; at: number; long: number }
interface Track { at: number; stood: boolean; feet: Foot[] }
/** Where it is drawn at one tick and which way it faces; false while it flies or lies dead. */
function stands(r: Recording, b: BodyMeta, t: number, seed: number, out: T.Vector3): number | undefined {
  if (t < b.born || t >= (b.died ?? Infinity) || !pose(r, b.slot, t, frameAt(r, t), A)) return; const code = Math.floor(A[8] + 1e-3); if (code === ANIM.down || code === WING.fly || code === WING.dive || code === WING.land || code === WING.clutch) return;
  const yaw = Math.atan2(2 * (A[3] * A[5] + A[4] * A[6]), 1 - 2 * (A[3] * A[3] + A[4] * A[4])), down = 1 - stateAt(r, b.slot, 'wyvern', t, seed, now).air; out.set(A[0], 0, A[2]); return yaw + stance(mute, r, b.slot, t, 0, 0, yaw, down, out);
}
const home = (side: number, yaw: number, at: T.Vector3, out: { x: number; z: number }) => { const c = Math.cos(yaw), n = Math.sin(yaw), x = side * WIDE; out.x = at.x + x * c + BACK * n; out.z = at.z - x * n + BACK * c; };
const goal = { x: 0, z: 0 };
export class Talons {
  private tracks = new WeakMap<Recording, Map<string, Track>>();
  /** Tells the rig where its feet are, in its own measure: left and right, across, up and ahead. */
  hold(rig: WyvernRig, r: Recording, b: BodyMeta, tick: number, seed: number, mesh: T.Vector3, facing: number, noises: Noise[]) {
    let all = this.tracks.get(r); if (!all) this.tracks.set(r, all = new Map()); const to = Math.floor(tick / GRID) * GRID; let k = all.get(b.id), cold = !k || k.at > to;
    if (!k || cold) { let t = to; while (t > b.born && stands(r, b, t, seed, P) !== undefined) t -= GRID; all.set(b.id, k = { at: t - GRID, stood: false, feet: [0, 1].map(() => ({ x: 0, z: 0, fx: 0, fz: 0, at: 0, long: 0 })) }); }
    if (to - k.at > 600 && !cold) { let t = to; while (t > k.at && stands(r, b, t, seed, P) !== undefined) t -= GRID; if (t > k.at) { k.at = t - GRID; k.stood = false; } cold = true; }
    for (let t = k.at + GRID; t <= to; t += GRID) {
      k.at = t; const yaw = stands(r, b, t, seed, P); if (yaw === undefined) { k.stood = false; continue; } if (!k.stood) { k.stood = true; k.feet.forEach((f, i) => { home(i ? -1 : 1, yaw, P, f); f.fx = f.x; f.fz = f.z; f.long = 0; }); continue; }
      for (const f of k.feet) if (f.long && t >= f.at + f.long) { f.long = 0; if (!cold && tick - t < 6 && noises.length < 64) noises.push({ what: 'step', type: 'wyvern', x: f.x, y: mesh.y, z: f.z, speed: 1.2 }); }
      if (k.feet.some(f => f.long)) continue;
      // The foot that is farthest from where it belongs goes next, to where the body will be when the other one lifts.
      let far = 0, next = -1; k.feet.forEach((f, i) => { home(i ? -1 : 1, yaw, P, goal); const d = Math.hypot(goal.x - f.x, goal.z - f.z); if (d > far) { far = d; next = i; } }); if (far < .17) continue;
      const long = far > .4 ? 14 : far > .27 ? 18 : 22; let ahead: number | undefined, u = Math.round(long * 1.7); while (u > 0 && (ahead = stands(r, b, t + u, seed, ends)) === undefined) u -= 4; if (ahead === undefined) { ahead = yaw; ends.copy(P); }
      const f = k.feet[next]; home(next ? -1 : 1, ahead, ends, goal); f.fx = f.x; f.fz = f.z; f.x = goal.x; f.z = goal.z; f.at = t; f.long = long;
    }
    rig.steps = undefined; if (!k.stood) return; const c = Math.cos(facing), n = Math.sin(facing);
    rig.steps = k.feet.map(f => { const u = f.long ? Math.min(1, (tick - f.at) / f.long) : 1, e = u * u * (3 - 2 * u), dx = f.fx + (f.x - f.fx) * e - mesh.x, dz = f.fz + (f.z - f.fz) * e - mesh.z; return new T.Vector3(dx * c - dz * n, LIFT * Math.sin(Math.PI * u) * (f.long ? 1 : 0), dx * n + dz * c); });
  }
}
/** Walls and rocks about it, for its tail and wings to go over: how high, at a place in its own measure, seen from `y`. They rise gently on the way there, so nothing jumps. */
export function hills(r: Recording, tick: number, at: T.Vector3, yaw: number): (x: number, z: number) => number {
  const all: [x: number, z: number, hx: number, hz: number, c: number, n: number, top: number][] = [], fi = frameAt(r, tick), add = (x: number, z: number, hx: number, hz: number, turn: number, top: number) => { if (top > .15 && top < 1.7 && Math.hypot(x - at.x, z - at.z) - Math.hypot(hx, hz) < 4.5) all.push([x, z, hx, hz, Math.cos(turn), Math.sin(turn), top]); };
  for (const { c, h } of terrainAt(r, tick)) add(c[0], c[2], h[0], h[2], 0, c[1] + h[1]);
  for (const b of r.bodies) if (b && (b.kind === 'stone' || b.kind === 'board') && alive(b, tick) && pose(r, b.slot, tick, fi, A) && 1 - 2 * (A[3] * A[3] + A[5] * A[5]) > .95) add(A[0], A[2], b.dims[0] / 2, b.dims[2] / 2, 2 * Math.atan2(A[4], A[6]), A[1] + b.dims[1] / 2);
  const c = Math.cos(yaw), n = Math.sin(yaw), px = at.x, py = at.y, pz = at.z;
  return (x, z) => { let up = 0; const wx = px + x * c + z * n, wz = pz - x * n + z * c; for (const [bx, bz, hx, hz, cb, nb, top] of all) { const dx = wx - bx, dz = wz - bz, d = Math.hypot(Math.max(0, Math.abs(dx * cb - dz * nb) - hx), Math.max(0, Math.abs(dx * nb + dz * cb) - hz)); if (d < .8) { const u = 1 - d / .8; up = Math.max(up, top * u * u * (3 - 2 * u)); } } return up - py; };
}
