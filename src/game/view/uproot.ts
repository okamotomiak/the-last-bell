// The siege giant tears a post out of the ground: down to it with a hand on either side, the legs and the back against it until
// the rope goes, up with it all at once, and over on to his shoulder. The battle only says when it came out, see clubs.ts there.
import * as THREE from 'three';
import { clubButt, HEAVES, UPROOTS } from '../../sim/clubs.ts';
import { clamp, hash } from '../../sim/math.ts';
import { HZ, type SimEvent } from '../../sim/tune.ts';
import type { Index, Recording } from '../recording.ts';
import { mix, rowAt, seg, stand } from './footPoses.ts';
import { timberGrip } from './timberGrip.ts';
import { GL, GO, GP, GR, GW, GX, GY, GZ, HP, HW, J, LA, LE, LH, LK, LX, LY, LZ, OX, PL, PR, RA, RE, RH, RK, RX, RY, RZ, TR, WL, WR } from './people.ts';

type Rows = readonly (readonly number[])[];
const PI = Math.PI, R = new Float32Array(12);
/** Ticks for which a post is seen to give before it comes, and how far it is up by then, in metres. */
export const GIVES = 92; const LOOSE = .14;
/** How far up it his hands are, in his own measure, as he takes hold of it and when it comes. */
const LOW = .43, HIGH = .52;
/** The post being torn out: how far its near side is from the middle of him, half as thick, as long and as far to his side as it is, all in his own measure, and how far he is with it, 0 to 1. */
export const rip = { on: false, gap: .45, rad: .127, len: 1, side: 0, p: 0, /** room for his hands at either side of it */ room: 1 };
/** Up to the post with his shins nearly against it. */
const closer = () => clamp(rip.gap - .35, -.15, .3);
export const handsAt = (p: number) => mix(LOW, HIGH, seg(p, .18, .55));

/** He keeps his head to the left of it. */
const BESIDE = .1;
/** Moment, hips up, hips ahead, trunk forward, turned, leaning, head, right foot ahead, up, left foot ahead, up. It comes at .55. What follows is for one that held. */
const STRAINS: Rows = [
  [0,   .80,  .00,  .10,  .00,  .00,  .05, -.04, 0,    .06, 0],
  [.05, .74, -.07,  .40,  .07, -.03,  .10, -.02, .05,  .06, 0],
  [.11, .60, -.13,  .72, -.05,  .00,  .06, -.02, 0,    .05, .04],
  [.17, .56, -.14,  .82,  .00, -.03, -.02, -.02, 0,    .04, 0],
  [.25, .58, -.14,  .74,  .03, -.02, -.38, -.02, 0,    .04, 0],
  [.34, .61, -.13,  .63, -.03, -.06, -.62, -.02, 0,    .04, 0],
  [.45, .61, -.12,  .61,  .03, -.02, -.70, -.02, 0,    .04, 0],
  [.55, .65, -.10,  .50,  .00, -.04, -.78, -.02, 0,    .04, 0],
  [.64, .50, -.13,  .68,  .02, -.02, -.48, -.02, 0,    .04, 0],
  [.76, .58, -.12,  .58, -.04,  .00,  .06, -.02, 0,    .04, 0],
  [.88, .74, -.03,  .36,  .00,  .00,  .12, -.03, .04,  .05, 0],
  [1,   .80,  .00,  .10,  .00,  .00,  .05, -.04, 0,    .06, 0],
];
export function strainsAt(p: number) {
  J.fill(0);
  const r = rowAt(STRAINS, p), on = seg(p, .02, .12) * (1 - seg(p, .8, .97)), near = closer() * on;
  stand(r[0], r[1] + near, r[2], r[3], r[4], r[5], r[6] + near, r[7], r[8] + near, r[9]);
  J[OX] = BESIDE * on; flat(); shakes(seg(p, .2, .32) * (1 - seg(p, .57, .66)), p * HEAVES);
  // until they are on it the hands come down in front of him with the fingers open
  J[RX] = J[LX] = -.25 - .55 * seg(p, .01, .09); J[RE] = J[LE] = -.5 + .2 * on; J[RZ] = -.28; J[LZ] = .28;
  J[WR] = J[WL] = -.12 * on;
}
const flat = () => { J[RA] = -J[RH] - J[RK]; J[LA] = -J[LH] - J[LK]; };
const shakes = (by: number, t: number) => { const s = by * (.011 * Math.sin(t * 1.3) + .007 * Math.sin(t * 2.17)); J[TR] += s; J[HP] += 1.6 * s; J[HW] += s; };
/** The legs are out to both sides of it. */
export const straddles = (p: number, up: boolean) => .13 * (up ? 1 - seg(p, .74, .96) : seg(p, .03, .11) * (1 - seg(p, .84, .97)));

/** He shoots up with it and is nearly thrown back, catches the weight on the right foot, looks at what he has, and heaves it over. */
const RISES: Rows = [
  [0,   .65, -.10,  .50,  .00, -.04, -.78, -.02, 0,   .04, 0],
  [.05, .74, -.06,  .26,  .02, -.02, -.58, -.02, 0,   .04, 0],
  [.11, .83, -.04, -.10, -.06,  .03, -.24, -.06, .05, .04, 0],
  [.18, .83, -.09, -.22, -.16,  .06, -.06, -.19, .02, .04, 0],
  [.27, .75, -.09, -.05, -.17,  .03,  .14, -.22, 0,   .05, .03],
  [.34, .72, -.06,  .06, -.12,  .00,  .16, -.22, 0,   .07, 0],
  [.44, .76, -.05, -.02, -.08,  .00,  .10, -.22, 0,   .07, 0],
  [.56, .76, -.05, -.03, -.08,  .01,  .08, -.22, 0,   .07, 0],
  [.63, .70, -.05,  .09,  .10, -.02,  .00, -.22, 0,   .07, 0],
  [.71, .79, -.05, -.08, -.06,  .01, -.12, -.22, 0,   .08, 0],
  [.78, .84, -.05, -.20, -.34,  .05, -.16, -.22, 0,   .08, 0],
  [.87, .73, -.03,  .13, -.20,  .02,  .08, -.20, 0,   .07, 0],
  [.93, .78, -.01,  .11, -.06,  .01,  .05, -.10, .03, .06, 0],
  [1,   .80,  .00,  .10,  .00,  .00,  .05, -.04, 0,   .06, 0],
];
/** Where the lower end of it is, which way it points, and how far up it each hand has hold. The first and the last moment are worked out. */
const SHAFT: number[][] = [
  [0,     0,   0,   0, -PI / 2, 0, HIGH, HIGH],
  [.05,   0,  .17,  0, -PI / 2, 0, HIGH, HIGH],
  [.11, -.02, .37, .43, -1.60, .5, .56,  .52],
  [.18, -.05, .43, .41, -1.68, .9, .72,  .52],
  [.27, -.08, .36, .40, -1.66, .9, .78,  .52],
  [.34, -.09, .31, .40, -1.66, .9, .78,  .52],
  [.44, -.10, .36, .40, -1.69, .9, .78,  .52],
  [.56, -.11, .37, .40, -1.71, .9, .78,  .50],
  [.63, -.06, .31, .43, -1.74, .9, .72,  .44],
  [.71, -.01, .78, .52, -2.10, .8, .60,  .28],
  [.78, -.12, 1.38,.48, -2.72, .45, .45,  .17],
  [.87, -.27, 1.17,.40, -2.52, .1, .2,   .2],
  [1,     0,   0,   0,  -2.35, 0,  .2,   .22],
];
/** The grip on his shoulder that it comes to rest with. */
const REST = [-.29, 1.12, .3, -2.35] as const;
function shaftAt(p: number) {
  const end = clubButt(rip.len * 2.36) * rip.len, last = SHAFT[SHAFT.length - 1], near = SHAFT[SHAFT.length - 2], c = Math.cos(REST[3]), s = Math.sin(REST[3]);
  for (const k of [0, 1]) { SHAFT[k][1] = rip.side; SHAFT[k][3] = mix(rip.gap + rip.rad, .43, .25 * k); }
  last[1] = near[1] = REST[0]; last[2] = REST[1] + end * s; last[3] = REST[2] - end * c; near[2] = last[2] - .035; near[3] = last[3] + .01; last[6] = near[6] = end;
  const r = rowAt(SHAFT, p, R), most = rip.len - .07; r[5] = Math.min(r[5], most); r[6] = Math.min(r[6], most); return r;
}
/** How far he is with it by now: up in no time, then he stands there with it and looks, and then it goes over. */
export const pace = (t: number) => t < .32 ? t / .32 * .44 : t < .72 ? mix(.44, .6, (t - .32) / .4) : mix(.6, 1, (t - .72) / .28);
/** How much of it is below his right hand. */
export const below = () => shaftAt(rip.p)[5] / rip.len;
export function rises(p: number) {
  J.fill(0);
  const r = rowAt(RISES, p), near = closer(), hips = near * (1 - seg(p, .1, .34)), right = near * (1 - seg(p, .08, .2)), left = near * (1 - seg(p, .22, .34));
  stand(r[0], r[1] + hips, r[2], r[3], r[4], r[5], r[6] + right, r[7], r[8] + left, r[9]); J[OX] = BESIDE * (1 - seg(p, .04, .2)); flat();
  shakes(.5 * seg(p, .2, .3) * (1 - seg(p, .6, .7)), p * UPROOTS);
  // the right hand goes up it at once, the left arm is thrown out wide and comes back to it
  const wide = seg(p, .06, .15) * (1 - seg(p, .26, .42));
  J[RX] = -1.5; J[RY] = 0; J[RE] = -1.15; J[RZ] = -.35;
  J[LX] = -.35 - .45 * wide; J[LY] = 0; J[LE] = -.55 - .85 * wide; J[LZ] = .3 + 1.05 * wide;
  const g = shaftAt(p), y = Math.sin(g[3]), h = Math.cos(g[3]), up = g[5];
  J[GX] = g[0] + up * h * Math.sin(g[4]); J[GY] = g[1] - up * y; J[GZ] = g[2] + up * h * Math.cos(g[4]); J[GP] = g[3]; J[GW] = g[4]; J[GO] = 0;
  J[GR] = 1 - .3 * seg(p, .05, .09) * (1 - seg(p, .12, .2));
  J[GL] = 1 - seg(p, .06, .1) * (1 - seg(p, .34, .44)) - seg(p, .9, .98);
  J[PR] = 0; J[PL] = g[6] - up;
}
/** Where his wrists are beside it, in parts of its girth: out to the side, and back towards him. */
export const SIDE = 1.12, BACK = .42;
/** Where a palm is on it: on the side towards him while it stands, at both sides once it is over. */
export function onRipped(t: THREE.Vector3, right: boolean, pl: number) {
  const by = seg(rip.p, .62, .82), girth = rip.rad + .019, room = Math.max(rip.room, seg(rip.p, .04, .12));
  return t.set((right ? -1 : 1) * mix(mix(.66, SIDE, room) * girth, .8 * rip.rad, by), mix(.75, right ? BACK : mix(BACK, .1, seg(rip.p, .3, .42)), room) * girth * (1 - by), right ? 0 : pl);
}

const AXIS = new THREE.Vector3(), NEAR = new THREE.Vector3(), FINGERS = new THREE.Vector3(), SIDEWAYS = new THREE.Vector3(), TO = new THREE.Quaternion(), FROM = new THREE.Quaternion(), SIZE = new THREE.Vector3(), HAND = new THREE.Matrix4();
/** The flat of a hand lies along the round of it, with the fingers going round the far side. A post is too thick to close them on. How far it does is given back. */
export function wraps(hand: THREE.Matrix4, shaft: THREE.Matrix4, right: boolean, close: number) {
  const held = rip.on ? close * (1 - seg(rip.p, .84, .96)) : timberGrip.radius && timberGrip.upright ? Math.min(1, close / .78) : 0; if (held < .01) return 0;
  hand.decompose(AT, FROM, SIZE);
  if (rip.on) { AXIS.setFromMatrixColumn(shaft, 2).normalize(); NEAR.setFromMatrixPosition(shaft); } else { AXIS.copy(timberGrip.up); NEAR.copy(timberGrip.mid); }
  NEAR.sub(AT).negate(); NEAR.addScaledVector(AXIS, -NEAR.dot(AXIS)).normalize();
  FINGERS.crossVectors(AXIS, NEAR).multiplyScalar(right ? 1 : -1).addScaledVector(NEAR, -.12).addScaledVector(AXIS, .18).normalize();
  // the palm looks along x on the right hand and against it on the left, and the fingers hang down
  SIDEWAYS.copy(NEAR).multiplyScalar(right ? -1 : 1).addScaledVector(FINGERS, -FINGERS.dot(NEAR) * (right ? -1 : 1)).normalize(); FINGERS.negate();
  TO.setFromRotationMatrix(HAND.makeBasis(SIDEWAYS, FINGERS, AXIS.crossVectors(SIDEWAYS, FINGERS)));
  hand.compose(AT, FROM.slerp(TO, held), SIZE); return held;
}

/** The pull that tears this log out next, if one does soon. */
export function comesOut(idx: Index, id: string, tick: number) {
  const e = idx.clubs.get(id)?.find(k => k.tick > tick); return e?.uproots && e.tick - tick <= GIVES ? e : undefined;
}
const AT = new THREE.Vector3(), TURN = new THREE.Quaternion(), WAS = new THREE.Quaternion(), ROCK = new THREE.Vector3();
/** It works loose: up a little with every heave, and rocking on its foot. */
export function gives(a: Float32Array, e: SimEvent, tick: number) {
  const left = e.tick - tick, q = 1 - left / GIVES, rock = .022 * Math.sin(left * .27) * seg(q, 0, .4) * (1 - seg(q, .9, 1));
  a[1] += LOOSE * (.3 * seg(q, .1, .3) + .3 * seg(q, .42, .62) + .4 * seg(q, .78, 1)) + .006 * Math.sin(left * 2.1) * seg(q, .05, .2) * (1 - seg(q, .9, 1));
  AT.set(0, -e.power! / 2, 0).applyQuaternion(WAS.fromArray(a, 3)); ROCK.copy(AT);
  TURN.setFromAxisAngle(XY.set(Math.cos(left * .11), 0, Math.sin(left * .11)).normalize(), rock); AT.applyQuaternion(TURN);
  a[0] += ROCK.x - AT.x; a[1] += ROCK.y - AT.y; a[2] += ROCK.z - AT.z; TURN.multiply(WAS).toArray(a, 3);
}
const XY = new THREE.Vector3();
export const LIFTED = LOOSE;
/** How far its foot is off the ground, near enough, t ticks after it came. */
export const footUp = (t: number) => .14 + .9 * seg(t, 2, 26);

/** The earth it tears up, read off the recording. `what`: the ground cracks, it bursts, or soil drops from the foot of the post. */
export function earthUp(idx: Index, tick: number, throws: (what: 'crack' | 'burst' | 'drop', at: [number, number, number], secs: number, key: number, wide: number) => void) {
  for (const e of idx.ripped) {
    if (tick < e.tick - GIVES || tick > e.tick + 170) continue;
    const foot: [number, number, number] = [e.pos[0], e.pos[1] - e.power! / 2 + .03, e.pos[2]], key = Math.round(e.pos[0] * 97 + e.pos[2] * 31) + e.tick, wide = e.wide ?? .2;
    for (const [k, before] of [76, 42, 12].entries()) throws('crack', foot, (tick - e.tick + before) / HZ, key + k * 41, wide);
    throws('burst', foot, (tick - e.tick) / HZ, key + 7, wide);
    for (let k = 0; k < 9; k++) { const t = 5 + k * 7; if (tick - e.tick < t) break; throws('drop', [foot[0], foot[1] + footUp(t) * .8, foot[2]], (tick - e.tick - t) / HZ, key + 300 + k * 13, wide); }
  }
}
