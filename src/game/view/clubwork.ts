// The siege giant with a pole for a club, and his bare fists on a wall. The battle only says that he has it, see clubs.ts there: where it is in
// his hands is worked out here, and the log is drawn there instead of where the battle has it.
import * as THREE from 'three';
import { clubButt, CLUBS } from '../../sim/clubs.ts';
import type { BodyMeta } from '../../sim/tune.ts';
import { frameAt, pose, POSE, type Index, type Recording } from '../recording.ts';
import { HIP, legAt, rowAt, SOLE, stance } from './footPoses.ts';
import { POUND } from './giant-data.ts';
import { giantAct } from './reinforcePoses.ts';
import { GL, GO, GP, GR, GW, GX, GY, GZ, HY, J, LH, LK, OZ, PL, PR, HW, TY, RH, RK, TP, HP } from './people.ts';

const K = 2.36, clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, mix = (a: number, b: number, t: number) => a + (b - a) * t;
const seg = (p: number, a: number, b: number) => { const x = clamp((p - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
/** The one being drawn: whether it is in his hands, half as thick and as long as it is, in his own measure, ticks since he took it, how far below his fists the wall ends, 0 to 1, and how far off and how high the club meets it, in metres. */
export const club = { on: false, rad: .085, len: 1, since: 999, low: 0, off: 2, high: 1.15, log: undefined as BodyMeta | undefined };
export const blows = (code: number) => code === CLUBS.smash || code === CLUBS.sweep || code === CLUBS.breach || code === CLUBS.pound;

/** How tightly he closes a hand: on what he holds, and into a fist to hit with. */
export const clenched = (code: number, holds: number, right: boolean) => right && code === CLUBS.pound ? 1 : holds;

/** Hand targets follow the actual post as it tips. Recompute from the recording
 * so that pausing or seeking through the release gives the same grip. */
export const timberGrip = { radius: 0, point: new THREE.Vector3(), side: new THREE.Vector3() };
export function takesClub(r: Recording | null | undefined, idx: Index | null | undefined, b: BodyMeta, tick: number) {
  timberGrip.radius = 0;
  club.on = false; club.log = undefined; club.low = 0; club.off = 2; club.high = 1.15; if (!r || !idx || b.slot < 0) return;
  const e = idx.clubbed(b.id, tick), slot = e?.club === 'takes' ? idx.liveSlot(e.other!, tick) : undefined;
  if (slot !== undefined) { const log = r.bodies[slot]; club.on = true; club.log = log; club.rad = log.dims[0] / K; club.len = log.dims[1] / K; club.since = tick - e!.tick; }
  const hit = idx.pounds.get(b.id)?.findLast(k => k.tick <= tick); if (hit && pose(r, b.slot, tick, frameAt(r, tick), A)) { const y = hit.pos[1] - A[1] + b.dims[0] + b.dims[1]; club.low = clamp((1.7 - y) / .9, 0, 1); club.high = clamp(y, .4, 1.15); club.off = clamp(Math.hypot(hit.pos[0] - A[0], hit.pos[2] - A[2]), 1.2, 2.4);
    if (hit.haul && hit.other) {
      const target = idx.liveSlot(hit.other, tick);
      if (target === undefined || !pose(r, target, tick, frameAt(r, tick), B)) return;
      const [radius, length] = r.bodies[target].dims;
      const { point, side } = timberGrip, end = Math.max(0, length * .5 - .14);
      const axis = S.set(0, 1, 0).applyQuaternion(Q.fromArray(B, 3));
      const along = clamp(P.set(A[0] - B[0], A[1] - B[1] + (b.dims[0] + b.dims[1]) * .2, A[2] - B[2]).dot(axis), -end, end);
      point.fromArray(B).addScaledVector(axis, along);
      const back = P.set(A[0] - point.x, 0, A[2] - point.z).normalize();
      side.set(-back.z, 0, back.x);
      point.addScaledVector(back, .72 * radius);
      timberGrip.radius = radius;
    }
  }
}
/** Whether a log is in somebody's hands. */
export const inHands = (r: Recording, idx: Index, id: string, tick: number) => { const e = idx.clubs.size ? idx.clubbed(id, tick) : undefined; return e?.club === 'takes' && idx.liveSlot(e.id, tick) !== undefined; };

/** How much of it is behind his right hand: he takes it by the middle and lets it slide until he has it by the end, or a long one by where he can still swing it. */
const butt = () => clubButt(club.len * K), held = () => mix(.5, butt(), seg(club.since, 4, 34));
const A = new Float32Array(POSE), B = new Float32Array(POSE), P = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), S = new THREE.Vector3(), ALONG = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
/** The log as it lies in his hands, for the painter to draw like any other: from the ground into them in a third of a second. */
export function clubPose(r: Recording, idx: Index, shaft: THREE.Matrix4, scale: number, tick: number) {
  const meta = club.log; if (!meta || !pose(r, meta.slot, tick, frameAt(r, tick), A)) return; shaft.decompose(P, Q, S); Q.multiply(ALONG);
  P.addScaledVector(S.set(0, 1, 0).applyQuaternion(Q), (.5 - held()) * club.len * K);
  const from = tick - club.since - 1, by = seg(club.since, 0, 20); if (by < 1 && pose(r, meta.slot, from, frameAt(r, from), B)) { P.lerp(S.set(B[0], B[1], B[2]), 1 - by); Q2.set(B[3], B[4], B[5], B[6]); if (S.set(0, 1, 0).applyQuaternion(Q2).dot(new THREE.Vector3(0, 1, 0).applyQuaternion(Q)) < 0) Q2.multiply(FLIP); Q.slerp(Q2, 1 - by); }
  A[0] = P.x; A[1] = P.y; A[2] = P.z; A[3] = Q.x; A[4] = Q.y; A[5] = Q.z; A[6] = Q.w; return { meta, pose: A };
}
const FLIP = new THREE.Quaternion(1, 0, 0, 0);
/** Where a palm of his is on it: the right one on the outside, the left one on the other side and nearer the end. */
export const onClub = (t: THREE.Vector3, right: boolean, pr: number, pl: number) => t.set((right ? -.8 : .8) * club.rad, 0, right ? pr : pl);

type Rows = readonly (readonly number[])[];
const grip = (x: number, y: number, z: number, pitch: number, left: number, right = 1) => { J[GX] = x; J[GY] = y; J[GZ] = z; J[GP] = pitch; J[GW] = J[GO] = 0; J[GR] = right; J[GL] = left; J[PR] = 0; J[PL] = -.12; };
/** On his right shoulder, one hand on the end. It rides up and down with the step. */
const REST = [-.29, 1.12, .3, -2.35, 0];
export function shoulders(gait: number, amp: number, time: number) {
  const bob = Math.cos(gait * 2 + .6) * amp; grip(REST[0], REST[1] + .012 * bob + .004 * Math.sin(time * 1.3), REST[2], REST[3] + .03 * bob, 0);
}
/** Moment, hips up, hips ahead, trunk forward, turned, leaning, head, right foot ahead, up, left foot ahead, up. */
const GRABS: Rows = [
  [0, .8, 0, .1, 0, 0, .05, -.04, 0, .06, 0], [.14, .66, -.1, .45, .1, 0, .1, -.06, 0, .05, 0], [.36, .4, -.1, 1.3, .3, -.05, -.45, -.08, 0, .1, 0], [.46, .41, -.1, 1.26, .3, -.05, -.4, -.08, 0, .1, 0], [.62, .58, -.1, .6, .02, .04, -.1, -.08, 0, .08, 0], [.8, .78, .02, -.02, -.12, .04, .05, -.05, 0, .06, 0], [1, .8, 0, .1, 0, 0, .05, -.04, 0, .06, 0]];
/** The hand down to it and up with it: moment, sideways, up, ahead, pitch, left hand on it, right hand on it. */
const FETCH: Rows = [[0, -.3, .6, .25, -.2, 0, 0], [.2, -.24, .4, .38, -.1, 0, .6], [.36, -.16, .11, .42, 0, .3, 1], [.46, -.16, .14, .42, -.05, .8, 1], [.6, -.2, .55, .42, -.5, .9, 1], [.74, -.26, .95, .38, -1.4, .4, 1], [.88, REST[0], 1.15, .32, -2.2, 0, 1], [1, ...REST, 1]];
/** Off the shoulder and up over his head with both hands, his back arched and the left foot off the ground, and then all of it comes down in front of him. */
const SMASHES: Rows = [
  [0, .8, 0, .1, 0, 0, .05, -.04, 0, .06, 0], [.14, .72, -.08, .12, -.2, .04, 0, -.14, .03, .06, 0], [.3, .79, -.1, -.24, -.26, .04, -.12, -.24, 0, .12, .05], [.41, .82, -.02, -.3, -.16, 0, -.2, -.24, 0, .32, .08], [.48, .74, .1, .06, 0, 0, -.1, -.22, 0, .42, 0], [.55, .6, .2, .52, .1, 0, -.12, -.2, .02, .42, 0],
  [.62, .56, .22, .62, .12, 0, -.24, -.2, .03, .42, 0], [.74, .6, .18, .46, .06, 0, -.18, -.18, 0, .42, 0], [.88, .73, .06, .2, -.05, 0, 0, -.1, .04, .2, .05], [1, .8, 0, .1, 0, 0, .05, -.04, 0, .06, 0]];
const SWING: Rows = [[0, ...REST], [.12, -.25, 1.2, .3, -2.25, .4], [.28, -.1, 1.62, .08, -2.45, 1], [.4, -.05, 1.74, .06, -2.6, 1], [.47, -.03, 1.62, .32, -1.35, 1], [.55, 0, 1.02, .4, .62, 1], [.61, 0, .96, .4, .66, 1], [.72, -.02, 1.02, .38, .4, 1], [.86, -.18, 1.16, .33, -1.1, .6], [1, ...REST]], G = new Float32Array(6);

/** At a wall it comes round from behind his right side, so that nothing of it is ever inside the stones: the feet wide, all of him turned away, and then the hips, the chest and the arms one after another. */
const BREACHES: Rows = [
  [0, .8, 0, .1, 0, 0, .05, -.04, 0, .06, 0], [.14, .74, -.05, .06, -.3, 0, 0, -.2, .02, .06, 0], [.3, .7, -.1, .08, -.85, .06, .05, -.26, 0, .14, .04], [.41, .7, -.09, .1, -.95, .06, .02, -.26, 0, .24, .02], [.48, .69, .02, .18, -.45, .02, 0, -.26, 0, .28, 0], [.55, .66, .1, .28, .22, -.04, -.05, -.24, .03, .28, 0],
  [.62, .66, .1, .27, .2, -.04, -.08, -.24, .03, .28, 0], [.75, .7, .06, .2, -.05, 0, -.05, -.22, 0, .28, 0], [.88, .75, .02, .13, -.1, 0, 0, -.14, .04, .18, .03], [1, .8, 0, .1, 0, 0, .05, -.04, 0, .06, 0]];
/** Where the hands and it go: moment, sideways, up, ahead, pitch, to the left, left hand on it. What meets the wall is worked out. */
const ROUND: number[][] = [[0, -.29, 1.12, .3, -2.35, 0, 0], [.12, -.31, 1.18, .24, -1.7, -.45, .4], [.27, -.34, 1.06, .04, -.8, -1.9, 1], [.4, -.34, 1.02, 0, -.6, -2.35, 1], [.48, -.24, .94, .18, -.15, -1.45, 1], [.55, .1, .85, .28, 0, 0, 1], [.6, .09, .87, .27, 0, 0, 1], [.74, -.08, .95, .3, -.3, -.85, 1], [.88, -.26, 1.12, .31, -1.7, -.4, .4], [1, -.29, 1.12, .3, -2.35, 0, 0]];
function breaks(p: number) {
  J.fill(0); stance(BREACHES, p); const n = (1 - butt()) * club.len, down = Math.asin(clamp((.85 - club.high / K) / n, 0, .8)), round = -Math.acos(clamp((club.off / K - .28) / (n * Math.cos(down)), .3, 1));
  ROUND[5][4] = down; ROUND[5][5] = round; ROUND[6][4] = down - .06; ROUND[6][5] = round - .12; const g = rowAt(ROUND, p, G); grip(g[0], g[1], g[2], g[3], g[5]); J[GW] = g[4];
}
/** Through a crowd: wound up behind his right side as at a wall, but down on bent knees, level at the height of their chests, and nothing stops it. It goes on round to his left with the whole of him after it, and from there back up on to the shoulder. */
const SWEEPING: Rows = [
  [0, .8, 0, .1, 0, 0, .05, -.04, 0, .06, 0], [.14, .74, -.05, .08, -.35, 0, 0, -.2, .02, .06, 0], [.3, .68, -.1, .14, -.95, .06, .05, -.26, 0, .14, .04], [.4, .66, -.1, .16, -1.05, .06, .02, -.26, 0, .24, .02], [.48, .62, .02, .28, -.5, 0, 0, -.26, 0, .3, 0], [.55, .58, .1, .36, .1, -.04, -.05, -.24, .01, .3, 0],
  [.63, .58, .12, .34, .7, -.06, -.05, -.22, .02, .3, 0], [.72, .62, .1, .24, 1, -.04, 0, -.2, .02, .3, 0], [.8, .67, .06, .18, .85, -.02, 0, -.18, .02, .28, 0], [.9, .74, .03, .13, .35, 0, 0, -.1, .04, .18, .03], [1, .8, 0, .1, 0, 0, .05, -.04, 0, .06, 0]];
const LEVEL: Rows = [[0, ...REST.slice(0, 4), 0, 0], [.12, -.31, 1.18, .24, -1.7, -.45, .4], [.27, -.34, 1, .04, -.55, -1.95, 1], [.4, -.34, .9, 0, -.25, -2.4, 1], [.48, -.24, .78, .22, .1, -1.35, 1], [.55, .02, .73, .42, .16, -.1, 1], [.62, .22, .75, .38, .05, 1.05, 1], [.71, .3, .84, .26, -.15, 1.75, 1], [.79, .25, .94, .27, -.5, 1.7, 1], [.9, -.08, 1.12, .32, -1.55, .7, .5], [1, ...REST.slice(0, 4), 0, 0]];
/** What he does with it and to get it, and what his fists do. True if it was one of these. */
export function clubs(code: number, p: number): boolean {
  if (code === CLUBS.grab) { J.fill(0); stance(GRABS, p); const g = rowAt(FETCH, p, G); grip(g[0], g[1], g[2], g[3], g[4], g[5]); return true; }
  if (code === CLUBS.smash) { J.fill(0); stance(SMASHES, p); const g = rowAt(SWING, p, G), far = clamp((2.35 - (1 - butt()) * club.len * K * .8) / K, .18, .42) - .4; /* a long one he keeps closer to him, so that its end is what lands */ grip(g[0], g[1], g[2] + far * seg(p, .42, .54) * (1 - seg(p, .74, .92)), g[3], g[4]); return true; }
  if (code === CLUBS.sweep) { J.fill(0); stance(SWEEPING, p); J[HW] = -.6 * J[TY]; const g = rowAt(LEVEL, p, G); grip(g[0], g[1], g[2], g[3], g[5]); J[GW] = g[4]; return true; }
  if (code === CLUBS.breach) { breaks(p); return true; }
  if (code !== CLUBS.pound) return false;
  J.fill(0); giantAct(POUND, p); const low = club.low; // at a low wall he gets down to it
  J[HY] = -.34 * low; J[TP] += .42 * low; J[HP] -= .4 * low; const hips = HIP - SOLE + J[HY], [rh, rk] = legAt(-.2 - J[OZ], hips), [lh, lk] = legAt(.2 - J[OZ], hips); J[RH] = mix(J[RH], rh, low); J[RK] = mix(J[RK], rk, low); J[LH] = mix(J[LH], lh, low); J[LK] = mix(J[LK], lk, low); return true;
}
