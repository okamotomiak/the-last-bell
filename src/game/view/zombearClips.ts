// Plays the clips of the zombie bear, which scripts/pack-zombear.mjs read out of its animated model, onto a pose of beastRig.ts.
// The body comes from the clip. Where a paw stands on the ground or on a wall is still worked out by beastGait.ts and zombearMotion.ts; of a paw that walks the clip only says how it is lifted, folded and set down.
import { MathUtils } from 'three';
import { HZ } from '../../sim/tune.ts';
import { BEAR_HEAVES, BEAR_LANDS } from './deaths.ts';
import type { BeastRig, Pose } from './beastRig.ts';
import type { Steps } from './beastGait.ts';
import * as DATA from './zombear-data.ts';

const { clamp, smoothstep: s } = MathUtils, N = DATA.COLUMNS, ROLL = N - 1;
export const KEYS = ['x', 'y', 'z', 'pitch', 'yaw', 'roll', 'flex', 'bend', 'twist', 'neck', 'neckYaw', 'head', 'headYaw', 'headRoll', 'jaw', 'tail', 'tailYaw'] as const;
export type Key = typeof KEYS[number];
/** Those that change sign in a mirror. */
const ODD = new Set<Key>(['x', 'yaw', 'roll', 'bend', 'twist', 'neckYaw', 'headYaw', 'headRoll', 'tailYaw']), SIGN = KEYS.map(k => ODD.has(k) ? -1 : 1), PAW = KEYS.length;
type Clip = { rows: number; at: Float32Array };
const kept = new Map<string, Clip>();
function clip(name: Exclude<keyof typeof DATA, 'COLUMNS' | 'SCALE'>): Clip {
  let c = kept.get(name); if (c) return c;
  const [rows, text] = DATA[name], raw = new Int16Array(Uint8Array.from(atob(text), q => q.charCodeAt(0)).buffer), at = new Float32Array(rows * N);
  for (let k = 0, o = 0; k < N; k++) for (let i = 0, v = 0; i < rows; i++) at[i * N + k] = (v += raw[o++]) / DATA.SCALE;
  kept.set(name, c = { rows, at }); return c;
}
/** A moment of a clip, `u` from 0 to 1, on a smooth line through its rows. */
function read(out: Float32Array, { rows, at }: Clip, u: number, loop: boolean) {
  const x = (loop ? u - Math.floor(u) : clamp(u, 0, 1)) * (rows - 1), i = Math.min(Math.floor(x), rows - 2), f = x - i, h = i ? i - 1 : loop ? rows - 2 : 0, j = i + 2 < rows ? i + 2 : loop ? 1 : rows - 1;
  for (let k = 0; k < N; k++) { const a = at[h * N + k], b = at[i * N + k], c = at[i * N + N + k], d = at[j * N + k]; out[k] = b + .5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); }
  return out;
}
const one = new Float32Array(N), two = new Float32Array(N), sum = new Float32Array(N), step = new Float32Array(N), first = new Float32Array(N);

/** When each paw comes down in the two gaits, and for how much of the stride it stays there: left fore, right fore, left hind, right hind. As art/zombear/clips.py has them, and beastGait.ts too. */
const WALK = { land: [.3, .74, 0, .47], duty: [.59, .64, .64, .64] }, CHARGE = { land: [.7, .47, 0, .11], duty: [.37, .37, .37, .37] };
/** How much of it is running, and how much is moving at all. */
const share = (q: Steps) => ({ go: s(q.speed, .12, .85), run: s(q.gait, .5, 1.7) });
/** It stands for four seconds and more, and never twice for quite as long. */
const idle = (tick: number, seed: number) => { const t = tick / HZ + seed * 40; return t / 4 + .06 * Math.sin(t * .37) + .03 * Math.sin(t * 1.03); };
/** The body at a stand and in both gaits, instead of whatever the pose has. */
export function strides(p: Pose, q: Steps, tick: number, seed: number) {
  const { go, run } = share(q); sum.fill(0);
  for (const [name, u, w] of [['IDLE', idle(tick, seed), 1 - go], ['WALK', q.phase, go * (1 - run)], ['CHARGE', q.phase, go * run]] as const) if (w > .001) { read(one, clip(name), u, true); for (let k = 0; k < N; k++) sum[k] += one[k] * w; }
  for (let k = 0; k < PAW; k++) p[KEYS[k]] = sum[k];
}
/** How it opens its jaw in that. */
export const gape = () => sum[14];
/** How each paw is lifted, folded and set down, `w` of the way. Where it comes down is not touched. */
export function tread(p: Pose, rig: BeastRig, q: Steps, tick: number, seed: number, w: number) {
  if (w <= 0) return; const { go, run } = share(q); read(two, clip('IDLE'), idle(tick, seed), true);
  for (let i = 0; i < 4; i++) {
    const o = PAW + i * 5, a = q.paw[i], g = p.paw[i], to = [0, 0, 0, 0]; if (go < .999) for (let k = 1; k < 5; k++) if (k !== 2) to[k === 1 ? 1 : k - 1] += two[o + k] * (1 - go);
    for (const [name, gait, v] of [['WALK', WALK, go * (1 - run)], ['CHARGE', CHARGE, go * run]] as const) if (v > .001) {
      const d = gait.duty[i], c = clip(name); read(step, c, gait.land[i] + (a.air < 0 ? clamp(a.stand, 0, 1) * d : d + a.air * (1 - d)), true); read(first, c, gait.land[i] + d * .5, true);
      to[0] += (a.air < 0 ? 0 : step[o] - first[o]) * Math.sin(Math.PI * clamp(a.air, 0, 1)) * v; to[1] += step[o + 1] * v; to[2] += step[o + 3] * v; to[3] += step[o + 4] * v;
      // Picked up before its stance is over, it sets out from how it stood then, not from how a paw leaves the ground at the end of one.
      const early = a.air < 0 || a.left >= 1 ? 0 : (1 - s(a.air, 0, .45)) * v; if (early) { read(first, c, gait.land[i] + d, true); read(step, c, gait.land[i] + a.left * d, true); for (const [n, k] of [[1, 1], [2, 3], [3, 4]]) to[n] += (step[o + k] - first[o + k]) * early; }
    }
    g[0] += rig.limbs[i].side * to[0] * w; g[1] += (Math.max(0, to[1]) - g[1]) * w; g[3] += (to[2] - g[3]) * w; g[4] += (to[3] - g[4]) * w;
  }
}

export type Blow = 'MAUL' | 'HOOK' | 'SHOVE' | 'BITE';
/** When in a blow each forepaw is off the ground: up from here to there, and down again. In between it is where the clip has it, beside the body. Left, right. */
const OFF: Record<Blow, number[][]> = { MAUL: [[.24, .39], [.11, .26]], HOOK: [[.11, .26], [.24, .39]], SHOVE: [[.19, .35], [.2, .36]], BITE: [[.24, .39], [.12, .28]] }, DOWN = [.62, .77];
/** One blow, `u` from 0 to 1, laid over how it stands. It lands at .55. flip: in a mirror. */
export function strike(p: Pose, rig: BeastRig, name: Blow, u: number, w: number, flip: boolean) {
  const c = clip(name); read(one, c, u, false); read(first, c, 0, false);
  // In the middle of it the clip has the body almost to itself, however it stood or swayed before.
  const own = .85 * s(u, .05, .25) * (1 - s(u, .8, 1)) * w;
  for (let k = 0; k < PAW; k++) { const side = flip ? SIGN[k] : 1; p[KEYS[k]] += (one[k] - first[k]) * side * w * (1 - own) + (one[k] * side - p[KEYS[k]]) * own; }
  for (let i = 0; i < 2; i++) {
    const from = flip ? i ^ 1 : i, o = PAW + from * 5, [a, b] = OFF[name][from], v = s(u, a, b) * (1 - s(u, DOWN[0], DOWN[1])) * w, g = p.paw[i], h = rig.home[i]; if (!v) continue;
    g[0] += (h.x + rig.limbs[i].side * one[o] - g[0]) * v; g[1] += (one[o + 1] - g[1]) * v; g[2] += (h.z + one[o + 2] - g[2]) * v; g[3] += (one[o + 3] - g[3]) * v; g[4] += (one[o + 4] - g[4]) * v; g[5] *= 1 - v; g[6] *= 1 - v;
  }
}
/** The body on a wall, after `n` heaves. lead: which forepaw took the first hold. Returns the channels, in the order of KEYS. */
export function heave(n: number, lead: number) { return read(one, clip('CLIMB'), (n + lead) / 2, true); }

/** Seconds the death takes. */
export const DYING = 2;
/** How far it has rolled over, 0 to 1 and a little back, so many seconds after the blow. */
export function rolled(age: number) { return Math.abs(read(one, clip('DEATH'), age / DYING, false)[ROLL]); }
/** Dying, over to its left, or with side -1 to its right. The paws stand where they are until the weight is off them. */
export function drop(p: Pose, rig: BeastRig, age: number, side: number) {
  read(one, clip('DEATH'), age / DYING, false);
  for (let k = 0; k < PAW; k++) p[KEYS[k]] = one[k] * (side < 0 ? SIGN[k] : 1);
  for (let i = 0; i < 4; i++) {
    const o = PAW + (side < 0 ? i ^ 1 : i) * 5, g = p.paw[i], h = rig.home[i], loose = s(age, i < 2 ? .1 : .32, i < 2 ? .45 : .62);
    g[0] += (h.x + rig.limbs[i].side * one[o] - g[0]) * loose; g[1] = one[o + 1]; g[2] += (h.z + one[o + 2] - g[2]) * loose; g[3] = one[o + 3]; g[4] = one[o + 4]; g[5] = .5; g[6] *= 1 - loose;
  }
  // Its last groan: the chest fills quickly and sinks slowly, as the sound has it.
  const o = age - (BEAR_LANDS + BEAR_HEAVES) / HZ, air = Math.exp(-((o / (o < 0 ? .17 : .5)) ** 2)); p.breath = .18 * air; p.flex -= .1 * air; p.neck -= .12 * air; p.jaw = Math.max(p.jaw, .7 * air);
}
