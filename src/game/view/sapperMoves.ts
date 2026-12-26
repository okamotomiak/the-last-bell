// The sapper's own moves, out of his animated model (sapper-data.ts): how he stands, carries his pick, swings it into a post and at a man, takes a blow, and dies.
// All of it goes by the recorded act and the moment in it, or by the ticks since something struck him, so a jump in the replay shows the same. His digging is in reinforcePoses.ts.
import * as THREE from 'three';
import { ANIM } from '../../sim/tune.ts';
import { clamp, wrap } from '../../sim/math.ts';
import { act, alike } from './folkPoses.ts';
import { HIP, mix, seg } from './footPoses.ts';
import { GL, GO, GP, GR, GW, GX, GY, GZ, HP, HW, HY, J, LA, LE, LH, LK, LX, LY, LZ, OW, OX, OZ, PL, PR, RA, RE, RH, RK, RX, RY, RZ, ST, TP, TR, TY } from './people.ts';
import { FALL, POSES } from './sapper-data.ts';
import { biteAt, pointAt } from './sapwork.ts';

type Move = keyof typeof POSES;
const read = new Map<string, Float32Array>(), numbers = (name: string, data: string) => { let v = read.get(name); if (!v) read.set(name, v = Float32Array.from(new Int16Array(Uint8Array.from(atob(data), c => c.charCodeAt(0)).buffer))); return v; };
/** How many columns there are; the first of those for the legs, for the pick and for the ankles; and where he stood when a move began. */
const WIDE = 32, LEGS = 13, PICK = 20, ANKLES = 30, HIPS = 17, now = new Float32Array(WIDE);
/** The columns as pack-sapper.mjs writes them. A function, since people.ts loads this file first. */
let columns: number[] | undefined; const slots = () => columns ??= [TP, TY, TR, HP, HW, RX, RY, RZ, RE, LX, LY, LZ, LE, RH, RK, LH, LK, OX, OZ, ST, GX, GY, GZ, GP, GW, GO, GR, GL, PR, PL, RA, LA];
function moment(name: Move, u: number) {
  const v = numbers(name, POSES[name][2]), n = v.length / WIDE, x = clamp(u, 0, 1) * (n - 1), i = Math.min(n - 2, Math.floor(x)), o = i * WIDE;
  for (let c = 0; c < WIDE; c++) now[c] = mix(v[o + c], v[o + WIDE + c], x - i) / 100;
  now[HIPS] -= v[HIPS] / 100; now[HIPS + 1] -= v[HIPS + 1] / 100; return now;
}
/** Lays one moment of a move over the pose: by for trunk, head and arms, and then for the legs and for the pick. */
function lay(name: Move, u: number, by = 1, legs = by, pick = by) {
  const m = moment(name, u), at = slots(); if (J[GR] || J[GL]) alike(m, PICK + 3, J, GP);
  for (let c = 0; c < WIDE; c++) { const k = c < LEGS ? by : c < PICK || c >= ANKLES ? legs : pick; if (k) J[at[c]] = mix(J[at[c]], m[c], k); }
}
const round = (x: number) => x - Math.floor(x), TAU = Math.PI * 2;
/** Where the point goes in, in the clip: how high over his soles, and how far ahead of where his hips began. */
const NOTCH = .94, AHEAD = .93;
/** Struck, he is thrown back and sinks into his knees. A swing that is on its way goes on, and only his back and head feel it. */
const STAGGER = 48;
function staggers(swings: boolean) { const t = act.hit; if (t >= STAGGER) return; const by = seg(t, 0, 3) * (1 - seg(t, 36, STAGGER)); if (swings) lay('Hit', t / STAGGER, .55 * by, 0, 0); else lay('Hit', t / STAGGER, by); }
/** For reinforcePoses.ts. */
export function sapperMoves(code: number, p: number, gait: number, amp: number, time: number, seed: number) {
  if (code === ANIM.move) {
    const go = seg(amp, .1, .4), u = round(gait / TAU); lay('Stand', round(time / POSES.Stand[0] + seed * 7.3), 1, 1 - go); if (go) { lay('Walk', u, go, 0, go); lay('Run', u, go * act.run, 0, go * act.run); } staggers(go > .5);
  } else if (code === ANIM.strike) {
    lay('Pick_Post', p); const stuck = seg(p, .42, .55) * (1 - seg(p, .79, .88)); J[GY] += (biteAt() - NOTCH) * stuck; J[GZ] += (pointAt() - AHEAD) * stuck; staggers(true);
  }
}
/** The same swing at somebody who fights back, for people.ts. */
export function hacks(p: number) { lay('Strike', p); staggers(true); }

/** The way he goes over in the clip, to the left of straight ahead, how far to either side of that he can go over without turning round first, and how far he is over in the end. */
const LEFT = 1.9, LEAST = .65, RIGHT = -1, WAY = .95, OVER = 1.5, ROWS = 11, SECS = POSES.Death[0];
const TRUNK = new THREE.Euler(0, 0, 0, 'YXZ'), BULK = [[-.17, .45, .1], [.17, .45, .1], [0, .68, .11]];
const UP = new THREE.Vector3(), AXIS = new THREE.Vector3(), MID = new THREE.Vector3(), LAID = new THREE.Vector3(), W = new THREE.Vector3(), SIZE = new THREE.Vector3(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M = new THREE.Matrix4();
/** How he dies: he is thrown back, the pick drops out of his hands, one knee gives and then the other, and he goes over on to his side. Waits for the battle on his knees, if that has him standing longer, and ends where the battle has him. */
export class PickFall {
  private u = 0; private readonly pick = new THREE.Matrix4(); private by = 0; private readonly row = new Float32Array(ROWS); over = 0;
  private fall(t: number) { const v = numbers('fall', FALL), n = v.length / ROWS, x = clamp(t / SECS, 0, 1) * (n - 1), i = Math.min(n - 2, Math.floor(x)), o = i * ROWS; for (let c = 0; c < ROWS; c++) this.row[c] = mix(v[o + c], v[o + ROWS + c], x - i); return this.row; }
  /** As for the necromancer in staffFall.ts: `place` and `turn` are his soles as the battle has them and come out as they are drawn. */
  at(t: number, place: THREE.Vector3, turn: THREE.Quaternion, stood: THREE.Vector3, yaw: number, K: number, floor: number): this {
    UP.set(0, 1, 0).applyQuaternion(turn); const tilt = Math.acos(clamp(UP.y, -1, 1)), rel = tilt > .004 ? wrap(Math.atan2(UP.x, UP.z) - yaw) : WAY; LAID.copy(place).addScaledVector(UP, HIP * K);
    // The clip goes no further than the battle has him over.
    const goes = clamp((tilt - .2) / 1.1, 0, 1); let s = Math.min(t, SECS); while (s > .36 && s > t - 1.5 && this.fall(s)[0] / 100 / OVER > Math.max(goes, .02)) s -= 1 / 60; this.u = s / SECS; const r = this.fall(s), f = clamp(r[0] / 100 / OVER, 0, 1); this.over = f; this.by = seg(t, 0, .14);
    const over = rel > (LEFT + RIGHT) / 2 - Math.PI ? rel : rel + TAU, to = over > -.35 ? clamp(over, LEAST, LEFT) : clamp(over, RIGHT, -LEAST), face = yaw + (over - to) * seg(t, .12, 1) * seg(tilt, .02, .3), c = Math.cos(face), n = Math.sin(face);
    const bent = (to - WAY) * f, x = (r[1] * Math.cos(bent) + r[3] * Math.sin(bent)) / 1000 * K, z = (r[3] * Math.cos(bent) - r[1] * Math.sin(bent)) / 1000 * K, k = seg(f, .1, 1);
    MID.set(stood.x + x * c + z * n, floor + mix(r[2] / 1000 * K, Math.max(LAID.y - floor, r[2] / 1000 * K), k), stood.z + z * c - x * n); MID.x = mix(MID.x, LAID.x, k); MID.z = mix(MID.z, LAID.z, k);
    turn.setFromAxisAngle(AXIS.set(0, 1, 0), face).premultiply(Q1.setFromAxisAngle(AXIS.set(Math.cos(face + to), 0, -Math.sin(face + to)), r[0] / 100)); MID.y += this.sunk(turn, (MID.y - floor) / K) * K; place.copy(MID).addScaledVector(UP.set(0, 1, 0).applyQuaternion(turn), -HIP * K);
    // The pick stays by where he stood.
    const a = Math.sin(yaw), b = Math.cos(yaw), px = r[4] / 1000 * K, pz = r[6] / 1000 * K; this.pick.compose(W.set(stood.x + px * b + pz * a, floor + r[5] / 1000 * K, stood.z + pz * b - px * a), Q1.set(r[7], r[8], r[9], r[10]).normalize().premultiply(Q2.setFromAxisAngle(AXIS.set(0, 1, 0), yaw)), SIZE.setScalar(K));
    return this;
  }
  /** How deep some part of him would be in the ground, with his hips that high: knees, hips, shoulders and head, each as thick as it is. */
  private sunk(turn: THREE.Quaternion, high: number) {
    const m = moment('Death', this.u); let most = .15 - high; const low = (v: THREE.Vector3, thick: number) => { most = Math.max(most, thick - high - v.applyQuaternion(turn).y); };
    for (const x of [-1, 1]) low(W.set(x * .115, .01 - .41 * Math.cos(m[x < 0 ? 13 : 15]), -.41 * Math.sin(m[x < 0 ? 13 : 15])).applyAxisAngle(AXIS.set(0, 1, 0), m[19]), .08);
    Q2.setFromEuler(TRUNK.set(m[0], m[1] + m[19], m[2])); for (const [x, y, thick] of BULK) low(W.set(x, y, 0).applyQuaternion(Q2), thick); return Math.max(0, most);
  }
  /** What is drawn of the pick, where his hand would have it at `held`. */
  drawn(held: THREE.Matrix4): THREE.Matrix4 {
    if (this.by >= 1) return this.pick; held.decompose(W, Q1, SIZE); AXIS.setFromMatrixPosition(this.pick); Q2.setFromRotationMatrix(M.extractRotation(this.pick)); return M.compose(W.lerp(AXIS, this.by), Q1.slerp(Q2, this.by), SIZE);
  }
  apply(pose: Float32Array) { const m = moment('Death', this.u), at = slots(); for (let c = 0; c < WIDE; c++) pose[at[c]] = m[c]; pose[HY] = pose[OX] = pose[OZ] = pose[OW] = 0; pose[GR] = 1 - this.by; pose[GL] = 0; }
}
