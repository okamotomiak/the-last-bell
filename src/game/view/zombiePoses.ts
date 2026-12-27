// How one of the dead stands, reaches, bites, claws, is struck and drops, played from the animated zombie (zombie-data.ts). How it walks and runs is
// recorded, in gait.ts and carriage.ts. Everything follows from who it is, the tick and what the battle has recorded, so a jump in the replay shows the same.
import { BITES, CLAWS, CLINGS, DROPS, GRABS, HAULS, KNOCKED, MAULS, PRESSES, SITS, SWAYS } from './zombie-data.ts';
import { HP, HW, J, LA, LE, LH, LK, LX, LZ, OX, OZ, RA, RE, RH, RK, RX, RZ, TP, TR, TY } from './people.ts';

type Rows = readonly (readonly number[])[];
const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, mix = (a: number, b: number, t: number) => a + (b - a) * t;
const seg = (p: number, a: number, b: number) => { const x = clamp((p - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
/** The columns in slots of people.ts, written out since that file loads this one first: TP TY TR HP HW, right arm RX RY RZ RE, left arm, RH RK LH LK, OX OZ, HY. */
const SLOTS = [1, 3, 2, 4, 23, 5, 8, 6, 7, 9, 12, 10, 11, 13, 14, 15, 16, 43, 44, 0], ARMS = 5, LEGS = 13, HIPS = 17;
/** In a mirror the other side does it: which column each one is taken from, and which change their sign. */
const OTHER = SLOTS.map((_, c) => c < ARMS || c >= HIPS ? c : c < LEGS ? (c < 9 ? c + 4 : c - 4) : c < 15 ? c + 2 : c - 2), TURNS = new Set([1, 2, 4, 6, 7, 10, 11, 17]);

/** One moment of a clip, u from 0 to 1, in radians and metres. */
function moment(out: Float32Array, rows: Rows, u: number, mirror: boolean) {
  const x = clamp(u, 0, 1) * (rows.length - 1.001), i = Math.floor(x), a = rows[i], b = rows[i + 1];
  for (let c = 0; c < a.length; c++) { const o = mirror ? OTHER[c] : c; out[c] = mix(a[o], b[o], x - i) / 100 * (mirror && TURNS.has(c) ? -1 : 1); }
  return out;
}
const A = new Float32Array(SLOTS.length), B = new Float32Array(SLOTS.length);
/** In the mound at the foot of a wall, packed in under the others and never still. kind, 0 to 1, says how it lies there: braced with its back
    bent under the next one, clawing up the slope with both hands, or half buried with one arm out. */
export function heaped(kind: number, seed: number, time: number) {
  const a = Math.sin(time * (2.6 + 2 * seed) + seed * 40), b = Math.sin(time * (1.7 + 1.4 * seed) + seed * 90), set = (...m: number[]) => { for (let i = 0; i < m.length; i += 2) J[m[i]] = m[i + 1]; };
  if (kind < .34) set(TP, .86 + .08 * a, HP, -.4 + .15 * b, RX, -.4 + .35 * a, LX, .1 - .4 * b, RE, -.7, LE, -.5, RH, -1.15 + .08 * b, LH, -.75 - .1 * b, RK, 1.9, LK, 1.7);
  else if (kind < .7) set(TP, .22 + .1 * a, HP, -.62 + .14 * b, RX, -2.45 - .5 * a, LX, -2.2 + .6 * a, RE, -.5 + .4 * a, LE, -.55 - .4 * a, RH, -1.35 + .3 * a, LH, -.35 - .3 * a, RK, 1.75, LK, .75 + .3 * a);
  else set(TP, .55 + .08 * b, HP, .1 + .35 * b, RX, -1.1 + .6 * b, LX, -2.75 + .3 * a, RE, -.9 + .3 * a, LE, -.25 - .3 * b, RH, -.45 + .4 * a, LH, -1.5 + .2 * b, RK, .8 - .4 * a, LK, 1.9);
  J[TR] = .16 * b; J[TY] = .22 * a; J[HW] = .5 * b; J[RZ] = -.25 - .2 * a; J[LZ] = .25 + .2 * b;
}
/** Up over the backs of the others on hands and feet, hauling itself on by whatever it gets hold of. p goes round once for two reaches. */
export function scales(p: number, seed: number) {
  const a = Math.sin(p * Math.PI * 2), step = Math.sin((p - .12) * Math.PI * 2), wild = .8 + .5 * (seed * 173 % 1);
  J[TP] = .3 + .1 * a * a; J[TR] = .17 * a * wild; J[TY] = -.26 * a * wild; J[HP] = -.62 + .12 * step; J[HW] = .2 * a;
  J[RX] = -2.05 - .8 * a * wild; J[LX] = -2.05 + .8 * a * wild; J[RE] = -.62 + .52 * a; J[LE] = -.62 - .52 * a; J[RZ] = -.2 + .14 * a; J[LZ] = .2 + .14 * a;
  J[RH] = -1.02 + .8 * step; J[LH] = -1.02 - .8 * step; J[RK] = 1.3 - .82 * step; J[LK] = 1.3 + .82 * step;
}
/** Which of its legs is the bad one, and with it which shoulder hangs. The same as in tread() of gait.ts. */
export const other = (seed: number) => seed * 997 % 1 > .5;

/** The soles on the ground, whatever hips and knees do. */
const flat = () => { J[RA] = -J[RH] - J[RK]; J[LA] = -J[LH] - J[LK]; };

/** Standing, it sways over its feet with the head hanging and one shoulder low. Each at its own pace, and never two in step. */
export function sways(seed: number, seconds: number, /** 1 on its feet, 0 as it goes */ still: number) {
  const m = moment(A, SWAYS, (seconds * (.82 + .36 * (seed * 29 % 1)) / 4 + seed * 41.7) % 1, other(seed));
  for (let c = 0; c < HIPS; c++) J[SLOTS[c]] = m[c];
  J[TP] += .3 * (seed * 607 % 1) - .04; J[HP] += .3 * (seed * 311 % 1) - .15; // one stoops more than the next
  J[OX] = m[17] * still; J[OZ] = m[18] * still; flat();
}
/** The claw: up on its hind foot with the hand beside the head, and down on its man with all it weighs. Lands at .55 of p.
    right: which hand. both: the other hand comes down too, a little later. shallow: how much of the bow is held back, for want of room. */
export function claws(p: number, right: boolean, both: boolean, own: number, shallow: number) {
  const by = seg(p, 0, .08) * (1 - seg(p, .9, 1)), m = moment(A, CLAWS, p, !right), idle = right ? 9 : 5;
  if (both) { const late = moment(B, CLAWS, p < .55 ? p * .8 : p - .11, right), k = seg(p, .36, .5) * (1 - seg(p, .8, 1)); for (let c = idle; c < idle + 4; c++) m[c] = mix(m[c], late[c], k); }
  // none rears as high as the next, or cocks the arm quite so
  const rears = seg(p, .06, .3) * (1 - seg(p, .36, .5)); m[0] += (.16 * own - .04) * rears; m[(right ? 5 : 9)] += (.7 * own - .2) * rears;
  m[0] += .36 * seg(p, 0, .1) * (1 - seg(p, .13, .32)); // it goes down a little before it comes up
  m[0] -= shallow * seg(p, .4, .56) * (1 - seg(p, .82, 1));
  for (let c = 0; c < HIPS; c++) J[SLOTS[c]] = mix(J[SLOTS[c]], m[c], by); flat();
}
/** With somebody in reach both arms are out at him, pawing and closing by turns, and the head is thrust at him with the jaws first. by: how much of it shows. */
export function gropes(seed: number, seconds: number, by: number) {
  if (by <= 0) return; const m = moment(A, GRABS, (seconds * (.85 + .4 * (seed * 173 % 1)) / 2.4 + seed * 53.3) % 1, other(seed));
  for (let c = 0; c < LEGS; c++) J[SLOTS[c]] = mix(J[SLOTS[c]], m[c], by);
}
/** The bite: hands out and on to his shoulders, a pull that brings chest to chest, and the teeth in the side of the neck at .55 of p. It worries at it and tears its head away.
    right: which side of the neck. shallow: how much of the bow is held back, for want of room. */
export function bites(p: number, right: boolean, own: number, shallow: number) {
  const by = seg(p, 0, .12) * (1 - seg(p, .92, 1)), m = moment(A, BITES, p, !right), in_ = seg(p, .44, .56) * (1 - seg(p, .8, .88)), way = right ? 1 : -1;
  m[0] -= shallow * seg(p, .3, .5) * (1 - seg(p, .8, .95)); m[3] += (.3 * own - .15) * in_; m[2] += way * (.16 * own - .06) * in_; m[1] += way * (.24 * (own * 7 % 1) - .12) * in_;
  for (let c = 0; c < HIPS; c++) J[SLOTS[c]] = mix(J[SLOTS[c]], m[c], by); flat();
}
const S = new Float32Array(SLOTS.length);
/** One of several that have hold of the same man, see swarm() in duels.ts: at his neck, hauling at an arm, hanging on behind him, or reaching over the others. p: how far its bite has got, or below 0. */
export function swarms(p: number, m: { front: number; beside: number; behind: number; row: number; left: boolean }, seed: number, seconds: number, by: number) {
  S.fill(0); const u = p >= 0 ? p : .03 + .05 * Math.sin(seconds * (2 + seed) + seed * 40), own = seed * 607 % 1;
  for (const [rows, w, at, mirror] of [[MAULS, m.front, u, m.left], [HAULS, m.beside, u, m.left], [CLINGS, m.behind, u, other(seed)], [PRESSES, m.row, (seconds * (.8 + .5 * own) / 2.4 + seed * 31.7) % 1, other(seed)]] as const)
    if (w > .001) { moment(B, rows, ((at % 1) + 1) % 1, mirror); for (let c = 0; c < HIPS; c++) S[c] += w * B[c]; }
  S[0] += .16 * own - .08; S[2] += .2 * (seed * 311 % 1) - .1;
  for (let c = 0; c < HIPS; c++) J[SLOTS[c]] = mix(J[SLOTS[c]], S[c], by); flat();
}
/** Struck, it is knocked round like a sack on a string, and its eyes stay where they were. s: seconds since. from: 1 when the blow came from its right. */
export function knocked(s: number, by: number, from: number) {
  if (s < 0 || s >= .5 || by <= 0) return; const m = moment(A, KNOCKED, s / .5, from < 0), rest = moment(B, KNOCKED, 0, from < 0);
  for (let c = 0; c < LEGS; c++) J[SLOTS[c]] += (m[c] - rest[c]) * by;
  const looks = by * seg(s, 0, .06) * (1 - seg(s, .3, .5)); J[HP] = mix(J[HP], above(J[TP] + J[HP], .12) - J[TP], looks); J[HW] = mix(J[HW], clamp(-J[TY], -1.1, 1.1), looks); // whatever the chest does, it looks at its man
}
/** How far a boot has been dragged back by that blow, 0 to 1. */
export const reels = (s: number) => seg(s, .03, .13) * (1 - seg(s, .26, .5));
/** No less than `least`, and coming gently up against it. */
export const above = (x: number, least: number, soft = .15) => x > least + soft ? x : least + soft * Math.exp((x - least - soft) / soft);
/** Dead for good it drops as if somebody had let go of it: knees, hips, chest and face, or down on its heels and over on its back. `J` holds the way the others fall.
    s: seconds since the blow. face: how much it goes on its face. pitch: how far the battle has tipped it already, which the clip has in the joints. by: how much of this shows. */
export function drops(s: number, seed: number, face: number, pitch: number, by: number) {
  if (by <= 0) return; const mirror = seed * 83 % 1 > .5, u = s / 1.05 / (.86 + .28 * (seed * 173 % 1)), m = moment(A, DROPS, u, mirror); if (face < 1) { const back = moment(B, SITS, u, mirror); for (let c = 0; c < m.length; c++) m[c] = mix(back[c], m[c], face); }
  // the side it gives way on, more or less of it
  const way = mirror ? -1 : 1, twist = Math.sin(Math.PI * clamp(u, 0, 1)); m[2] -= way * (.1 + .3 * (seed * 311 % 1)) * twist; m[1] += way * .5 * (seed * 607 % 1) * twist;
  // a shin along the ground has the foot stretched out behind it, and one that still stands has it flat under it
  for (const [hip, ankle] of [[13, RA], [15, LA]]) { const shin = m[hip] + m[hip + 1]; J[ankle] = mix(J[ankle], mix(clamp(-shin, -.6, .5), 1.15, seg(shin, 1.25, 1.5)), by); }
  m[0] -= pitch; m[13] -= pitch; m[15] -= pitch;
  for (let c = 0; c < SLOTS.length; c++) J[SLOTS[c]] = mix(J[SLOTS[c]], m[c], by);
}
