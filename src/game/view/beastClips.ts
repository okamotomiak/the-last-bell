// Plays what scripts/pack-beast-clips.mjs read out of the animated dog and bear onto a pose of beastRig.ts.
// The trunk, the head and the tail come from the clip. Paws that stand stay with beastGait.ts, unless a clip is laid with its own.
import { MathUtils } from 'three';
import * as BEAR from './bear-data.ts';
import * as DOG from './dog-data.ts';
import type { BeastRig, Pose } from './beastRig.ts';

type Rows = readonly (readonly number[])[];
const KEYS = ['x', 'y', 'z', 'pitch', 'yaw', 'roll', 'flex', 'bend', 'twist', 'neck', 'neckYaw', 'head', 'headYaw', 'headRoll', 'jaw', 'tail', 'tailYaw'] as const, N = KEYS.length;
/** Those that change sign in a mirror. */
const ODD = new Set<string>(['x', 'yaw', 'roll', 'bend', 'twist', 'neckYaw', 'headYaw', 'headRoll', 'tailYaw']);
const row = new Float64Array(N + 20);
/** Which way the elbows and knees point and how the paws are turned, at a moment of a clip that tells. */
export function bends(rows: Rows, u: number, out: Float64Array) {
  const x = Math.min(1, Math.max(0, u)) * (rows.length - 1), i = Math.min(Math.floor(x), rows.length - 2); for (let k = 0; k < out.length; k++) out[k] = MathUtils.lerp(rows[i][N + 20 + k], rows[i + 1][N + 20 + k], x - i) / 100; return out;
}
function read(rows: Rows, u: number, loop: boolean) {
  const v = loop ? u - Math.floor(u) : Math.min(1, Math.max(0, u)), x = v * (rows.length - 1), i = Math.min(Math.floor(x), rows.length - 2), f = x - i, a = rows[i], b = rows[i + 1];
  for (let k = 0; k < row.length; k++) row[k] = (a[k] + (b[k] - a[k]) * f) / 100;
}
/** Lays a moment of a clip over the pose, `w` of the way. paws: which of them go with it, one bit each. side -1 shows it in a mirror. */
export function lay(p: Pose, rig: BeastRig, rows: Rows, u: number, w: number, paws = 0, side = 1, loop = false) {
  if (w <= 0) return; read(rows, u, loop);
  for (let k = 0; k < N; k++) p[KEYS[k]] += (row[k] * (side < 0 && ODD.has(KEYS[k]) ? -1 : 1) - p[KEYS[k]]) * w;
  for (let i = 0; i < 4; i++) if (paws >> i & 1) {
    const o = N + (side < 0 ? i ^ 1 : i) * 5, q = p.paw[i], h = rig.home[i]; q[0] += (h.x + side * row[o] - q[0]) * w; q[1] += (Math.max(0, row[o + 1]) - q[1]) * w; q[2] += (h.z + row[o + 2] - q[2]) * w; q[3] += (row[o + 3] - q[3]) * w; q[4] += (row[o + 4] - q[4]) * w; q[6] *= 1 - w;
  }
}
const sum: Record<string, number> = {};
/** The body at a stand and in each gait: 0 to 1 of each, together no more than 1. What is left stays as it is. phase: of the stride, the left hind paw landing at 0. */
export function gaits(p: Pose, dog: boolean, phase: number, time: number, seed: number, stand: number, walk: number, trot: number, run: number, sit = 0) {
  const T = dog ? DOG : BEAR, all: [Rows, number, number][] = [[dog ? DOG.STAND : BEAR.IDLE, time / (dog ? 5 : 8) + seed, stand - sit], [T.WALK, phase, dog ? walk : walk + trot], [dog ? DOG.GALLOP : BEAR.CHARGE, phase, run]];
  if (dog) all.push([DOG.TROT, phase + .5, trot], [DOG.SIT, time / 5 + seed, sit]);
  const left = 1 - stand - walk - trot - run, nose = Math.min(1, Math.max(0, Math.sin(time * .6 + seed * 25) * 1.5 + .5)); for (const k of KEYS) sum[k] = p[k] * left;
  for (const [rows, u, w] of all) if (w > .001) { read(rows, u, true); for (let k = 0; k < N; k++) sum[KEYS[k]] += row[k] * w * (rows === DOG.WALK && (k === 9 || k === 11) ? .25 + .5 * nose : 1); }
  for (const k of KEYS) p[k] = sum[k];
}
/** When its blow lands, in the clip of a bear that swipes standing up. */
const at = (phase: number) => phase < .55 ? phase * .56 / .55 : .56 + .3 * (phase - .55) / .2;
/** Up on its hind legs, across him with one paw, and down again. The clip's right paw strikes. */
export function swipe(p: Pose, rig: BeastRig, phase: number, w: number, side: number) {
  lay(p, rig, BEAR.SWIPE, at(phase) / 1.7, w, 3, -side);
  // In the clip it stands closer. Here its whole weight goes into the blow, forward over the hind paws, and the paw reaches out as far as the leg is long.
  const on = MathUtils.smoothstep(phase, .36, .53) * (1 - MathUtils.smoothstep(phase, .64, .86)) * w, hit = MathUtils.smoothstep(phase, .26, .56) * (1 - MathUtils.smoothstep(phase, .55, .66)) * w, q = p.paw[side > 0 ? 0 : 1];
  // On the way up both forepaws are carried in front of the belly. Hanging straight down from a rearing chest an elbow could point anywhere.
  const front = .34 * MathUtils.smoothstep(phase, .02, .16) * (1 - MathUtils.smoothstep(phase, .24, .46)) * Math.min(1, w * 3); p.paw[0][2] += front; p.paw[1][2] += front;
  p.z += .3 * on; p.y += .13 * on; q[2] += (1.2 - q[2]) * hit; q[1] += (1.15 - q[1]) * hit;
}
export const tug = (p: Pose, rig: BeastRig, secs: number, w: number) => lay(p, rig, DOG.TUG, secs / 3, w, 0, 1, true);
/** From the crouch until its teeth meet, u from 0 to 1. */
export const leap = (p: Pose, rig: BeastRig, u: number, w: number) => { const { x, z } = p; lay(p, rig, DOG.LEAP, (.75 + .38 * u) / 3, w); p.x = x; p.z = z; };
export const hit = (p: Pose, rig: BeastRig, u: number, w: number) => lay(p, rig, BEAR.HIT, u, w);
