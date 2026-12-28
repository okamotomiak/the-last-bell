// Plays what scripts/pack-dornak.mjs read out of the animated Dornak onto a pose of beastRig.ts: the body of its walk and its charge, how it lifts a foot, and everything it does to
// walls and people. Where a foot stands is still up to beastGait.ts, so none of them slides: a clip only says how far from there it steps, and how it is carried.
import { MathUtils } from 'three';
import { CLIPS, SCALE } from './dornak-data.ts';
import { PAW, type BeastRig, type Pose } from './beastRig.ts';
import type { Steps } from './beastGait.ts';

const { smoothstep: s, clamp } = MathUtils;
/** The columns of a row: these, then pitch and yaw of each of the four parts of its tail beyond what the hips give them, then of each foot how far out, up and ahead it is, heel and toes. */
export const KEYS = ['x', 'y', 'z', 'pitch', 'yaw', 'roll', 'flex', 'bend', 'twist', 'neck', 'neckYaw', 'head', 'headYaw', 'headRoll', 'jaw', 'ears', 'breath', 'jam'] as const, TAIL = 8, LEG = 5;
const K = KEYS.length, FEET = K + TAIL, N = FEET + 4 * LEG, JAM = K - 1, YAWS = new Set(['x', 'yaw', 'roll', 'bend', 'twist', 'neckYaw', 'headYaw', 'headRoll']), ODD = KEYS.map(k => YAWS.has(k));
export type ClipName = keyof typeof CLIPS;
/** Every row of every clip, one after the other, unpacked when it is first asked for. */
const kept = new Map<ClipName, Float32Array>();
function rowsOf(name: ClipName) {
  let all = kept.get(name); if (all) return all;
  const { rows, cols, data } = CLIPS[name], bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0)), raw = new Int16Array(bytes.buffer); all = new Float32Array(rows * N);
  cols.forEach((c, j) => { let v = 0; for (let i = 0; i < rows; i++) { v += raw[j * rows + i]; all![i * N + c] = v / SCALE; } });
  kept.set(name, all); return all;
}
const row = new Float64Array(N), other = new Float64Array(N);
/** The clip at `u`, 0 to 1. */
export function read(name: ClipName, u: number, out = row) {
  const all = rowsOf(name), n = CLIPS[name].rows, x = clamp(u, 0, 1) * (n - 1), i = Math.min(Math.floor(x), n - 2), f = x - i;
  for (let c = 0; c < N; c++) { const a = all[i * N + c]; out[c] = a + (all[(i + 1) * N + c] - a) * f; } return out;
}
/** Adds a row to a pose, `w` of it, in a mirror if `side` is -1. Returns how far its neck is driven back into its shoulders. */
export function put(p: Pose, rig: BeastRig, r: ArrayLike<number>, w: number, side: number, feet = true) {
  for (let k = 0; k < JAM; k++) p[KEYS[k] as Exclude<typeof KEYS[number], 'jam'>] += r[k] * w * (ODD[k] ? side : 1);
  for (let k = 0; k < 4; k++) { rig.whip[k * 2] += r[K + k * 2] * w; rig.whip[k * 2 + 1] += r[K + k * 2 + 1] * w * side; }
  if (feet) for (let i = 0; i < 4; i++) {
    const o = FEET + (side < 0 ? i ^ 1 : i) * LEG, q = p.paw[i], h = rig.home[i], up = r[o + 1] * w;
    // A foot that is well off the ground is carried beside its own shoulder, wherever it stood before.
    const free = s(up, .16, .3); q[0] += (h.x - q[0]) * free; q[2] += (h.z - q[2]) * free; q[PAW - 1] *= 1 - free; q[5] *= 1 - free;
    q[0] += rig.limbs[i].side * r[o] * w; q[1] += Math.max(0, up); q[2] += r[o + 2] * w; q[3] += r[o + 3] * w; q[4] += r[o + 4] * w;
  }
  return r[JAM] * w;
}
/** One deed, `u` of the way through, showing as `w`. */
export const play = (p: Pose, rig: BeastRig, name: ClipName, u: number, w: number, side: number) => put(p, rig, read(name, u), w, side);

/** Where in its stride each foot comes down, as in beastGait.ts, and the share of it that foot then stands, in the walk and in the charge. */
const LAND = [.25, .75, 0, .5], DUTY = [.72, .56], wrap = (v: number) => v - Math.floor(v);
/** The body on the move, `on` of it, `run` of that at a charge. */
export function roam(p: Pose, rig: BeastRig, phase: number, on: number, run: number) {
  if (on * (1 - run) > .001) put(p, rig, read('Walk', wrap(phase)), on * (1 - run), 1, false);
  if (on * run > .001) put(p, rig, read('Charge', wrap(phase)), on * run, 1, false);
}
/** How high a foot is, how far the heel is up and the toes hang: `stand` 0 to 1 through its time on the ground, or `air` through the swing. */
function foot(i: number, run: number, stand: number, air: number, out: typeof row) {
  const at = (name: ClipName, duty: number, to: typeof row) => read(name, wrap(LAND[i] + (air < 0 ? stand * duty : duty + air * (1 - duty))), to), o = FEET + i * LEG + 1; at('Walk', DUTY[0], row); at('Charge', DUTY[1], other);
  out[0] = row[o] + (other[o] - row[o]) * run; out[1] = row[o + 2] + (other[o + 2] - row[o + 2]) * run; out[2] = row[o + 3] + (other[o + 3] - row[o + 3]) * run; return out;
}
const now = new Float64Array(3), left = new Float64Array(3), gone = new Float64Array(3);
/** Lifts and folds the feet that are in the air and peels the heels of those about to go. Where they are over the ground stays as it is. */
export function tread(p: Pose, steps: Steps, on: number, run: number) {
  for (let i = 0; i < 4; i++) {
    const q = steps.paw[i], paw = p.paw[i]; foot(i, run, q.stand, q.air, now);
    if (q.air < 0) { paw[1] = 0; paw[3] = now[1] * on; paw[4] = 0; }
    else {
      // One that had to go early leaves the ground as it stood, not as it would have at the end of a full stride.
      foot(i, run, q.left, -1, left); foot(i, run, 0, 0, gone); const early = 1 - s(q.air, 0, .3);
      paw[1] = now[0] * (.8 + .2 * on); paw[3] = now[1] - (gone[1] - left[1] * on) * early; paw[4] = now[2] - (gone[2] - left[2] * on) * early;
    }
    paw[1] += Math.max(0, .2 * Math.sin(clamp(paw[4], 0, 1.5)) - .01) + .022 * s(paw[3], .1, .8); // hanging toes and claws clear the ground
  }
}
