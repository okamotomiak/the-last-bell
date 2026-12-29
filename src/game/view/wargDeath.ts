// How a warg dies. Struck by a blade it is knocked off its paws and thrown on its far side; hit by an arrow it rears back, goes down on its elbows and only then tips over; and one that was
// running ploughs in with its chest and its hindquarters come round after it. Then its legs still run for a while, and slacken. All of it hangs on the tick alone.
import type { BodyMeta } from '../../sim/tune.ts';
import { ANIM, HZ } from '../../sim/tune.ts';
import { frameAt, pose, POSE, type Index, type Recording } from '../recording.ts';

const { min, max, sin, cos, exp, floor, abs, hypot, PI } = Math, clamp = (x: number, a: number, b: number) => min(b, max(a, x)), seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const hash = (a: number, b: number) => { const s = sin(a * 127.1 + b * 311.7) * 43758.5453; return s - floor(s); };
/** Tick; how far over on its side; how much lower and nose down the trunk; how far round to its far side; how far forward over its paws; the head: nose down, up from the ground when it lies, over to the side; mouth open; fore and hind legs folded, 0 to 1. */
type Row = readonly [n: number, roll: number, sag: number, pitch: number, round: number, ahead: number, nod: number, look: number, tilt: number, gape: number, fore: number, hind: number];
export const KNOCKED: Row[] = [[0, 0, 0, 0, 0, 0, 0, 0, 0, .2, 0, 0], [5, .14, .05, -.14, .06, -.09, -.36, .4, .22, .9, 0, .05], [11, .3, .15, .04, .11, -.06, -.08, .42, .26, .7, .3, .2], [18, .68, .28, .14, .16, -.02, .25, .42, .18, .4, .7, .55], [24, 1.24, .4, .07, .2, 0, .2, .36, .06, .4, .75, .7], [27, 1.62, .47, .01, .2, 0, .1, .2, 0, .8, .65, .65], [33, 1.42, .44, -.03, .2, 0, .28, -.22, 0, .5, .45, .5], [40, 1.6, .47, 0, .2, 0, .2, -.05, 0, .35, .35, .4], [48, 1.56, .47, 0, .2, 0, .24, -.17, 0, .3, .25, .3]];
export const BUCKLES: Row[] = [[0, 0, 0, 0, 0, 0, 0, 0, 0, .2, 0, 0], [6, .03, .04, -.22, .02, -.13, -.62, .16, .14, 1, 0, .15], [14, .06, .16, .18, .03, .01, -.1, .2, .1, .7, .55, .15], [21, .1, .3, .4, .05, .07, .25, .12, .1, .4, 1, .2], [27, .26, .36, .36, .09, .07, .45, .2, .2, .25, 1, .45], [36, .82, .42, .18, .16, .05, .35, .4, .2, .3, .85, .75], [43, 1.34, .46, .05, .2, .02, .22, .32, .04, .4, .7, .7], [46, 1.6, .47, 0, .2, 0, .15, .16, 0, .7, .6, .6], [52, 1.44, .45, 0, .2, 0, .3, -.2, 0, .45, .45, .5], [59, 1.59, .47, 0, .2, 0, .22, -.07, 0, .3, .35, .4], [67, 1.56, .47, 0, .2, 0, .25, -.17, 0, .28, .25, .3]];
export const PLOUGHS: Row[] = [[0, 0, 0, 0, 0, 0, 0, 0, 0, .2, 0, 0], [5, .02, .16, .28, .03, .06, .1, 0, 0, .6, .8, 0], [12, .1, .2, .58, .14, .12, -.35, .1, .1, .7, 1, 0], [19, .4, .24, .52, .34, .1, -.3, .3, .2, .5, 1, .2], [26, .98, .37, .24, .53, .05, .05, .35, .1, .4, .85, .5], [32, 1.6, .47, .02, .64, 0, .15, .18, 0, .7, .65, .6], [38, 1.44, .45, 0, .66, 0, .3, -.2, 0, .45, .45, .5], [45, 1.59, .47, 0, .67, 0, .22, -.06, 0, .3, .35, .4], [53, 1.56, .47, 0, .67, 0, .25, -.17, 0, .28, .25, .3]];
/** The tick its ribs strike the ground. */
export const LANDS = new Map([[KNOCKED, 26], [BUCKLES, 45], [PLOUGHS, 31]]);
export interface Dying {
  rows: Row[]; lands: number; /** ticks since */ n: number; seed: number;
  /** which of its sides comes to lie uppermost: 1 its right */ way: 1 | -1;
  /** how fast it ran */ speed: number; /** how far through its bite it was, or -1 */ bit: number;
  /** how far the battle has moved its body to its left since */ aside: number;
}
const P = new Float32Array(POSE), S = new Float32Array(POSE), yawOf = (p: Float32Array) => Math.atan2(2 * (p[3] * p[5] + p[6] * p[4]), 1 - 2 * (p[3] * p[3] + p[4] * p[4]));
const got = (r: Recording, slot: number, t: number, out: Float32Array) => pose(r, slot, t, frameAt(r, t), out);
export function dying(r: Recording, ix: Index, b: BodyMeta, down: number, tick: number): Dying | undefined {
  const w = ix.wounds.get(b.id)?.findLast(w => w.last); if (!w || !got(r, b.slot, down, S)) return;
  const yaw = yawOf(S), left = (p: Float32Array) => (p[0] - S[0]) * cos(yaw) - (p[2] - S[2]) * sin(yaw), key = b.slot * 7 + down, from = max(b.born, down - 9), speed = down - from > 2 && got(r, b.slot, from, P) ? hypot(P[0] - S[0], P[2] - S[2]) / (down - from) * HZ : 0;
  const act = got(r, b.slot, max(b.born, down - 3), P) ? P[8] : 0, bit = floor(act + 1e-3) === ANIM.strike ? min(1, act - ANIM.strike + 3 / 49) : -1;
  // It goes over the way the battle tips its body, and where that does not show, away from the blow.
  let aside = got(r, b.slot, down + 12, P) ? left(P) : 0; if (abs(aside) < .02) { const by = r.bodies.find(x => x?.id === w.by); aside = by && got(r, by.slot, down, P) ? -left(P) : hash(key, 1) - .5; }
  const rows = speed > 1.3 || floor(act + 1e-3) === ANIM.leap ? PLOUGHS : w.how === 'arrow' || hash(key, 2) < .22 ? BUCKLES : KNOCKED;
  return { rows, lands: LANDS.get(rows)!, n: tick - down, seed: hash(key, 3), way: aside > 0 ? -1 : 1, speed, bit, aside: got(r, b.slot, tick, P) ? left(P) : 0 };
}
const now: number[] = [];
/** The row at a tick, on a smooth line through all of them. */
export function rowAt({ rows, n }: Dying): number[] {
  let i = 0; while (i < rows.length - 2 && n > rows[i + 1][0]) i++; const a = rows[max(0, i - 1)], b = rows[i], c = rows[i + 1], d = rows[min(rows.length - 1, i + 2)], h = c[0] - b[0], u = clamp((n - b[0]) / h, 0, 1), u2 = u * u, u3 = u2 * u;
  for (let k = 1; k < 12; k++) { const m = a === b ? 0 : (c[k] - a[k]) / (c[0] - a[0]) * h, o = d === c ? 0 : (d[k] - b[k]) / (d[0] - b[0]) * h; now[k] = (2 * u3 - 3 * u2 + 1) * b[k] + (u3 - 2 * u2 + u) * m + (3 * u2 - 2 * u3) * c[k] + (u3 - u2) * o; } return now;
}
/** How far it has gone on along its way: it ran, and stops against the ground rather than on the spot. */
export const slid = (k: Dying) => { const far = min(.75, .2 * k.speed); return far ? far * (1 - exp(-k.n * k.speed / HZ / far)) : 0; };
/** Its legs run on as it lies there, each for itself, and slacken; now and then one last kick goes through them. */
export function kicks(k: Dying, i: number) {
  const t = k.n - k.lands + 8, long = 40 + 70 * k.seed, on = seg(t, 0, 9) * (1 - seg(t, long * .4, long + 14)), rate = .3 + .12 * hash(k.seed * 97, i), last = long + 40 + 60 * hash(k.seed * 31, 5), jerk = max(0, sin(PI * clamp((t - last - i * 2) / 16, 0, 1)));
  return { z: .2 * on * sin(t * rate + i * 1.9) + (i < 2 ? .05 : -.09) * jerk, y: .09 * on * sin(t * rate + i * 1.9 + 1.5) - .05 * jerk };
}
/** Its last: the flank goes up and down a few times, and one or the other lifts its head once more before that sinks back. */
export function lasts(k: Dying) {
  const t = k.n - k.lands - 6, long = 70 + 60 * k.seed, on = seg(t, 0, 12) * (1 - seg(t, long * .5, long)), from = 14 + 12 * hash(k.seed * 53, 1), lifts = hash(k.seed * 71, 2) < .6 ? seg(t, from, from + 15) * (1 - seg(t, from + 19, from + 34)) : 0;
  return { heave: .035 * on * sin(t * .19), lift: .3 * lifts, gape: .35 * lifts + .12 * on * max(0, sin(t * .19)) };
}
/** How slack the uppermost legs hang down on the others. */
export const slack = (k: Dying) => seg(k.n, k.lands - 2, k.lands + 9);
/** What of its run and of its bite it still has. */
export const lingers = (k: Dying) => 1 - seg(k.n, 0, 9);
