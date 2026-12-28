// How the necromancer stands, walks, rings, strikes and is hit, played from his animated model (necromancer-data.ts). The staff
// goes by the ground: while he walks it stays where he set it down. How he dies is in staffFall.ts.
import * as THREE from 'three';
import { clamp, wrap } from '../../sim/math.ts';
import { ANIM } from '../../sim/tune.ts';
import { act } from './folkPoses.ts';
import { mix, seg } from './footPoses.ts';
import { FALLS, JABS, JOLTS, PLANTS, RINGS, STANDS } from './necromancer-data.ts';
import { GL, GO, GP, GR, GW, GX, GY, GZ, HY, J, LA, OX, PL, RA } from './people.ts';

type Rows = readonly (readonly number[])[];
// The nineteen joints as in reinforcePoses.ts. Written out: people.ts loads this file first.
const ROW = [1, 3, 2, 4, 23, 5, 8, 6, 7, 9, 12, 10, 11, 13, 14, 15, 16, 43, 44];
/** Columns after the joints: the ankles, where the staff is held, how far its head goes to his right and back to him, the left hand on it, and how far above the right one that is. */
const ANKLES = 19, STAFF = 21, WIDTH = 28, now = new Float32Array(WIDTH), then = new Float32Array(WIDTH);
/** A row at u, from 0 to 1, by the curve that runs smoothly through the four around it. */
function read(rows: Rows, u: number, out: Float32Array, round = false) {
  const last = rows.length - 1, x = clamp(u, 0, 1) * last, i = Math.min(Math.floor(x), last - 1), f = x - i, at = (n: number) => rows[round ? (n + last) % last : clamp(n, 0, last)], a = at(i - 1), b = rows[i], c = rows[i + 1], d = at(i + 2);
  for (let n = 0; n < b.length; n++) out[n] = (b[n] + .5 * f * (c[n] - a[n] + f * (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n] + f * (3 * (b[n] - c[n]) + d[n] - a[n])))) / 1000;
  return out;
}
const TILT = new THREE.Matrix4(), TURN = new THREE.Matrix4(), E = new THREE.Euler(0, 0, 0, 'YXZ');
function lay(r: Float32Array) {
  for (let n = 0; n < 19; n++) J[ROW[n]] = r[n]; J[RA] = r[ANKLES]; J[LA] = r[ANKLES + 1]; J[HY] = 0;
  J[GX] = r[STAFF]; J[GY] = r[STAFF + 1]; J[GZ] = r[STAFF + 2]; J[GR] = 1; J[GL] = clamp(r[STAFF + 5], 0, 1); J[PL] = r[STAFF + 6];
  // the euler angles of a pole that stands nearly upright flip over there: take the ones that go on from how he carries it
  E.setFromRotationMatrix(TILT.makeRotationZ(r[STAFF + 3]).multiply(TURN.makeRotationX(-Math.PI / 2 - r[STAFF + 4]))); J[GP] = -Math.PI - E.x; J[GW] = wrap(E.y + Math.PI); J[GO] = wrap(E.z + Math.PI);
}

// ---- the bell ----
/** The dead rise with the last toll. How far through the act that is, how far one is from the next, and how many there are. */
const LAST = .8, APART = .165;
export const TOLLS = [3, 2, 1, 0].map(n => LAST - n * APART);
/** Radians the bell is out from hanging straight down, to his left: furthest at every toll and a little further each time, and after the last it swings on. */
export const bellSwings = (p: number) => 1.35 * (p < LAST ? mix(.6, 1, seg(p, .3, LAST)) * seg(p, .19, .3) : Math.exp((LAST - p) * 5)) * Math.cos(Math.PI * (p - LAST) / APART);
/** Ticks he takes to ring. */
const LONG_RING = 170;
/** The same for whatever he does: it swings on when he has done, leaps as the jab lands, and as he is hit. */
export function bell(code: number, p: number) {
  let out = code === ANIM.wall ? bellSwings(p) : act.was === ANIM.wall && act.since < 200 ? bellSwings(1 + act.since / LONG_RING) * Math.exp(-act.since / 60) : 0;
  if (code === ANIM.strike && p > .55) out += .5 * Math.exp((.55 - p) * 7) * Math.sin((p - .55) * 26);
  if (act.hit < 120) out += .42 * Math.exp(-act.hit / 26) * Math.sin(act.hit * .19);
  return out;
}
/** How far each leg is out to its side while he rings. */
export const astride = (p: number) => .22 * seg(p, .05, .165) * (1 - seg(p, .9, .995));
/** Radians both his legs lean aside, so that the boots stay where they are while his hips go from one to the other. */
export const leans = (type: string, pose: Float32Array) => type === 'necromancer' ? pose[OX] / .76 : 0;

// ---- the walk ----
/** From the hand to the foot of the staff, in lengths of the body. */
const LONG = 1;
/** u: how far it is through standing and going forward, for whoever was posed last. It comes down with his left boot. stride: how far a whole stride takes him now. */
export const cane = { u: 1, stride: 1.24 };
/** How much of the stride the staff stands, and how far ahead of the middle of its way it is set down. */
const PLANTED = .64, AHEAD = .36;
function walks(gait: number, by: number) {
  const u = ((gait / (2 * Math.PI) - PLANTS) % 1 + 1) % 1, on = u < PLANTED, v = on ? 0 : (u - PLANTED) / (1 - PLANTED), e = v * v * (3 - 2 * v); cane.u = u;
  const far = by * cane.stride * (on ? AHEAD - u : mix(AHEAD - PLANTED, AHEAD, e)), lean = clamp(.85 * far / LONG, -.6, .6), t = then;
  t[STAFF] = -.34; t[STAFF + 1] = LONG * Math.sqrt(1 - lean * lean) + (on ? 0 : .13 * by * Math.sin(v * Math.PI)); t[STAFF + 2] = .45 + .15 * far; t[STAFF + 3] = 0; t[STAFF + 4] = Math.asin(lean); t[STAFF + 5] = 0; t[STAFF + 6] = .13;
}

/** Everything he does alive. */
export function tolls(code: number, p: number, gait: number, amp: number, time: number, seed: number) {
  let struck = 1;
  if (code === ANIM.wall) { read(RINGS, p, now); struck = .6; }
  else if (code === ANIM.strike) { read(JABS, p, now); struck = .5; }
  else {
    // By the tick, so that he stands the same after a jump and in a pause. Both hands are on it while he stands: the left one lets go as he sets off, and the staff is out beside him by the first step
    read(STANDS, ((act.now < 0 ? time : act.now / 60) / 4 + seed) % 1, now, true); const go = seg(amp, .04, .32); if (go) { walks(gait, go); now[17] *= 1 - go; for (let i = STAFF; i < WIDTH; i++) now[i] = mix(now[i], then[i], go); }
  }
  const t = act.hit / 36; if (t < 1) { read(JOLTS, t, then); for (let i = 0; i < WIDTH; i++) now[i] += then[i] * struck; }
  lay(now);
}

// ---- the fall ----
/** How long the fall takes in seconds, and when the staff slips out of his fist. */
const DOWN = 2.5; export const SLIPS = .36;
const H = 21, over = (t: number) => { const x = clamp(t / DOWN, 0, 1) * (FALLS.length - 1), i = Math.min(Math.floor(x), FALLS.length - 2); return mix(FALLS[i][H + 3], FALLS[i + 1][H + 3], x - i) / 1000; };
/** Right for left: which joint of the other side goes in each place, and whether it is turned the other way. */
const OTHER = [0, 1, 2, 3, 4, 9, 10, 11, 12, 5, 6, 7, 8, 15, 16, 13, 14, 17, 18, 20, 19], FLIPS = new Set([1, 2, 4, 6, 7, 10, 11, 17]);
/** The fall t seconds after the blow, but no further over than the battle has him. h: hips over the ground. ahead, aside: how far they have come, aside to the side he falls to. f: how far over he is, 0 to 1. */
export const falls = { h: .8, ahead: 0, aside: 0, f: 0, pose: new Float32Array(21), at(t: number, most: number, left: boolean) {
  let u = t; if (over(u) > most) { let a = 0; for (let i = 0; i < 12; i++) { const m = (a + u) / 2; if (over(m) > most) u = m; else a = m; } }
  const r = read(FALLS, u / DOWN, now); this.h = r[H]; this.ahead = r[H + 1]; this.aside = r[H + 2]; this.f = clamp(r[H + 3], 0, 1);
  for (let i = 0; i < 21; i++) this.pose[i] = left ? r[i] : FLIPS.has(i) ? -r[OTHER[i]] : r[OTHER[i]];
}, lay() { for (let n = 0; n < 19; n++) J[ROW[n]] = this.pose[n]; J[RA] = this.pose[19]; J[LA] = this.pose[20]; } };
