// The knight on a griffin, played from his own clips (scripts/pack-griffin-knight.mjs): how he sits at a stand, at a walk and in the air, his two thrusts, and how a blow rocks him.
// The feet stay in the stirrups and the point goes to whom he strikes: sit() and griffinSpear.ts see to that.
import type { Spear } from './griffinSpear.ts';
import { GL, GO, GP, GR, GW, GX, GY, GZ, HP, HW, J, LE, LX, LY, LZ, TP, TR, TY } from './people.ts';
import { FLY, HIT, RIDE, STAB, STAND, THRUST } from './griffin-knight-data.ts';

const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** The columns of a row: how far the hips are up, where the right hand is from the hips, how far the spear points up. The trunk, head and left arm come before. */
const UP = 9, X = 10, Y = 11, Z = 12, TALL = 13, N = 14, /** the height of the hips, as people.ts has them */ HIP = .84, /** where the mark of the thrusts is in the clips */ ROUND = -.6;
type Rows = readonly (readonly number[])[]; const R = new Float64Array(N);
/** Lays a clip over the row, `by` of it. u: how far through it is, from 0 to 1. */
function lay(rows: Rows, u: number, by: number, adds = false) { if (by <= 0) return; const f = clamp(u, 0, 1) * (rows.length - 1), i = Math.min(Math.floor(f), rows.length - 2); for (let c = 0; c < N; c++) { const v = mix(rows[i][c], rows[i + 1][c], f - i) / 1000; R[c] = adds ? R[c] + v * by : mix(R[c], v, by); } }
/** Lowering the spear and raising it again is left to `by`, or he would raise it between two thrusts. */
const thrusts = (p: number, low: number) => { const u = clamp(p, .23, .86); lay(THRUST, u, 1); lay(STAB, u, low); };
/** How far the hand goes round with the mark, and across to the left: the neck is in the way straight ahead. */
const about = (yaw: number) => Math.min(0, yaw - ROUND), across = (yaw: number) => .72 * seg(yaw, .12, .5);
/** Where the hand is at that moment of a thrust, for a mark at s.yaw. */
export function holds(s: Spear, p: number) { thrusts(p, s.low); const a = about(s.yaw), c = Math.cos(a), n = Math.sin(a), x = R[X] + across(s.yaw); s.x = x * c + R[Z] * n; s.y = HIP + R[Y]; s.z = R[Z] * c - x * n; }
/** How he sits, once sit() has put him in the saddle. air: how far they are off the ground, with their wing beats. low: 0 to 1, how far he lowers the spear ahead of them to land. Gives how far his hips are up. */
export function rides(s: Spear, a: { gait: number; run: number; rise: number; air?: number; beat?: number; nose?: number; veer?: number }, time: number, seed: number) {
  const air = a.air ?? 0, share = (x: number) => x - Math.floor(x), go = seg(a.run, .04, .3), fast = a.run * a.run, veer = clamp(a.veer ?? 0, -3, 3), nose = a.nose ?? 0;
  R.fill(0); lay(STAND, share(time / 6 + seed * 7), 1); lay(RIDE, share(a.gait), go); lay(FLY, share(a.gait + .1), .6 * fast); /* at a run he is out of the saddle too */ lay(FLY, share(a.beat ?? 0), air); lay(HIT, s.hit, s.hit < 0 ? 0 : 1 - .5 * s.by, true);
  const ride = [...R], by = s.by; if (by) thrusts(s.p, s.low); [TP, TY, TR, HP, HW, LX, LY, LZ, LE].forEach((j, c) => { J[j] = mix(ride[c], R[c], by); });
  // he goes with it into the climb and round the bend, and looks where it is going to go
  const own = 1 - by; J[TP] -= .85 * nose * mix(1, .4, by); J[HP] += .3 * nose; J[HW] += .17 * veer * own; J[TY] += .1 * veer * own; J[TR] -= .11 * veer * own; if (by) { J[TY] += by * clamp(.72 * (s.yaw - ROUND), -1, 1.1); J[HW] += by * clamp(.3 * (s.yaw - ROUND), -.4, .5); }
  const k = (i: number, x: number, y: number) => { J[i] = mix(x, y, by); }; k(GX, ride[X], s.x); k(GY, HIP + ride[Y], s.y); k(GZ, ride[Z] + .06 * a.rise, s.z); k(GP, -ride[TALL] * (1 - .62 * a.rise), s.pitch); k(GW, -.1, s.yaw); J[GO] = 0; J[GR] = 1; J[GL] = 0;
  return mix(ride[UP], R[UP], by) + .06 * a.rise;
}
