// How the necromancer dies. The arrow throws his head and chest back, he catches himself with a step and clutches the staff with both hands, and
// all his weight comes on to it. A knee gives, the staff leans under him, its foot slides away, and he goes down after it on to his side in one go.
// The bell strikes the ground, and the hand that let go creeps after it once more.
// All of it goes by the ticks since the blow, waits for the battle if that has him standing longer, and ends where the battle has him.
import * as THREE from 'three';
import { clamp, wrap } from '../../sim/math.ts';
import { CLANKS, KNEELS, LIES, TIPS } from './deaths.ts';
import { HIP, SOLE, THIGH, handTo, legAt, mix, seg, staffWalk } from './footPoses.ts';
import { GO, GP, GR, GW, GX, GY, GZ, HP, HW, HY, LA, LE, LH, LK, LX, LY, LZ, OW, OX, OZ, RA, RE, RH, RK, RX, RY, RZ, TP, TR, TY } from './people.ts';

/** Metres from the tip of the staff to where it is held as he stands, for someone of ordinary size, and to the hand's own spot in the model of it. */
const HELD = 1.16, TIP = 1;
const UP = new THREE.Vector3(), AXIS = new THREE.Vector3(), HIPS = new THREE.Vector3(), LAID = new THREE.Vector3(), FOOT = new THREE.Vector3(), ALONG = new THREE.Vector3(), W = new THREE.Vector3(), Z1 = new THREE.Vector3(0, 0, 1), SIZE = new THREE.Vector3(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M = new THREE.Matrix4();
export class StaffFall {
  private t = 0; private f = 0; private side = 1; private h = HIP; private hz = 0; private readonly grips = [new THREE.Vector3(), new THREE.Vector3()];
  /** Where the staff is by itself, how much of that counts yet, and how far it has gone over, 0 to 1. */
  readonly staff = new THREE.Matrix4(); by = 0; over = 0;
  /** As for the giant: `place` and `turn` are his soles as the battle has them and come out as they are drawn. */
  at(t: number, place: THREE.Vector3, turn: THREE.Quaternion, stood: THREE.Vector3, yaw: number, K: number, floor: number): this {
    UP.set(0, 1, 0).applyQuaternion(turn); const tilt = Math.acos(clamp(UP.y, -1, 1)), rel = tilt > .004 ? wrap(Math.atan2(UP.x, UP.z) - yaw) : 0, side = this.side = rel < 0 ? -1 : 1, to = side * clamp(Math.abs(rel), .95, 2);
    const goes = clamp((tilt - .2) / 1.2, 0, 1), u = clamp((t - TIPS) / (LIES - TIPS), 0, 1), f = this.f = Math.min(u ** 1.7, goes); this.t = t;
    const face = yaw + (rel - to) * seg(t, .12, LIES) * seg(tilt, .02, .3), way = face + to;
    LAID.copy(place).addScaledVector(UP, HIP * K); this.hz = .05 * seg(t, 0, .12) + .15 * seg(t, .1, KNEELS); this.h = HIP - .07 - .07 * seg(t, .02, .2) - .32 * clamp((t - .12) / (KNEELS - .08), 0, 1) ** 1.7; // his knees give with the blow, and he does not come up from it
    const h = this.h, k = seg(f, 0, 1); HIPS.set(stood.x + Math.sin(face) * this.hz * K, floor + mix(h * K, Math.max(LAID.y - floor, .15 * K), seg(f, .1, 1)), stood.z + Math.cos(face) * this.hz * K); HIPS.x = mix(HIPS.x, LAID.x, k); HIPS.z = mix(HIPS.z, LAID.z, k);
    turn.setFromAxisAngle(AXIS.set(0, 1, 0), face).premultiply(Q1.setFromAxisAngle(AXIS.set(Math.cos(way), 0, -Math.sin(way)), Math.max(tilt, 1.5) * f));
    place.copy(HIPS).addScaledVector(UP.set(0, 1, 0).applyQuaternion(turn), -h * K);
    // The tip stays where it stood until the staff leans so far that it slides out from under him.
    const v = Math.min(clamp((t - .16) / (CLANKS - .16), 0, 1), .5 + .7 * goes), jar = t > CLANKS ? .07 * Math.exp(-(t - CLANKS) * 7) * Math.abs(Math.sin((t - CLANKS) * 15)) : 0, off = way - side * .25, lean = .12 * seg(t, .1, .4), a = (Math.PI / 2 - .02) * v ** 1.9 - jar, slid = .28 * K * seg(v, .48, 1); this.over = v; this.by = seg(t, 0, .14);
    FOOT.set(stood.x + (Math.sin(yaw) * .32 - Math.cos(yaw) * .3) * K - Math.sin(off) * slid, floor + .03 * v, stood.z + (Math.cos(yaw) * .32 + Math.sin(yaw) * .3) * K - Math.cos(off) * slid);
    ALONG.set(Math.sin(off) * Math.sin(a) - Math.sin(yaw) * lean * (1 - v), Math.cos(a), Math.cos(off) * Math.sin(a) - Math.cos(yaw) * lean * (1 - v)).normalize();
    this.staff.compose(W.copy(FOOT).addScaledVector(ALONG, TIP * K), Q1.setFromUnitVectors(Z1, ALONG), SIZE.setScalar(K));
    // Both hands slide down the wood as he sinks, one above the other.
    Q2.copy(turn).invert(); const slides = HELD - .44 * seg(t, .16, LIES - .2); for (const [i, up] of [[0, slides], [1, slides - .13]]) this.grips[i].copy(FOOT).addScaledVector(ALONG, up * K).sub(place).applyQuaternion(Q2).divideScalar(K);
    return this;
  }
  /** What is drawn of the staff, where the hand would have it at `held`. */
  drawn(held: THREE.Matrix4): THREE.Matrix4 {
    if (this.by >= 1) return this.staff; held.decompose(W, Q1, SIZE); const { by } = this; AXIS.setFromMatrixPosition(this.staff); Q2.setFromRotationMatrix(M.extractRotation(this.staff)); return M.compose(W.lerp(AXIS, by), Q1.slerp(Q2, by), SIZE);
  }
  apply(J: Float32Array) {
    const { t, f, side, h, hz } = this, set = (i: number, v: number) => { J[i] = v; }; for (const i of [OX, OZ, OW, RY, LY, HW]) J[i] = 0; const limp = seg(f, .1, .8), jar = t > KNEELS ? Math.exp(-(t - KNEELS) * 8) : 0;
    // The fist lets go of nothing yet: it is still where he stood with it, until the staff goes by itself.
    if (this.by < 1) { const g = staffWalk(0, 0, 0); set(GX, -.3); set(GY, g.y); set(GZ, g.z); set(GP, g.pitch); set(GW, 0); set(GO, 0); set(GR, 1 - this.by); }
    const hit = seg(t, 0, .1) * (1 - seg(t, .16, .44)), sink = seg(t, .16, KNEELS + .1), knelt = seg(t, KNEELS - .16, KNEELS), creeps = seg(t, CLANKS + .1, CLANKS + .42) * (1 - seg(t, CLANKS + .5, CLANKS + .62));
    set(HY, h - HIP); set(TP, mix(.3 - .62 * hit + .1 * sink + .05 * jar, .3, limp)); set(TY, (side * .4 * hit - side * .12 * sink) * (1 - limp)); set(TR, (.1 * sink + side * .16 * seg(t, .2, TIPS + .1)) * (1 - .6 * limp)); set(HP, mix(-.55 * hit + .5 * sink + .25 * jar, .3 - .35 * creeps, limp)); set(HW, side * (.3 * seg(t, KNEELS, TIPS) + .25 * creeps));
    // The foot on the side he goes to steps out to catch him and is left standing there. The other knee goes down where he stood.
    const steps = seg(t, .1, .32), up = .1 * Math.sin(Math.PI * clamp((t - .1) / .22, 0, 1)), [rh, rk] = legAt(.02 + (side > 0 ? 0 : .3 * steps) - hz, h - SOLE - (side > 0 ? 0 : up)), [lh, lk] = legAt(-.14 + (side > 0 ? .46 * steps : 0) - hz, h - SOLE - (side > 0 ? up : 0)), th = Math.acos(clamp((h - .06) / THIGH, -1, 1)), one = knelt * (side > 0 ? 1 : 0), two = knelt - one, lax = seg(f, 0, .5);
    set(RH, mix(mix(rh, -th, one), -.95, lax)); set(RK, mix(mix(rk, Math.PI / 2 + th, one), 1.35, lax)); set(LH, mix(mix(lh, -th, two), -.5, lax)); set(LK, mix(mix(lk, Math.PI / 2 + th, two), .95, lax)); set(RA, .9 * one * (1 - .5 * limp)); set(LA, .9 * two * (1 - .5 * limp));
    // The arm on the wounded side flies back before it too goes to the staff. When he goes over they are flung out before him.
    set(RX, mix(-1, -1.25, limp)); set(RZ, mix(-.15, -.2, limp)); set(RE, mix(-.9, -.5, limp)); set(LX, mix(.5 * hit - .5, -.85 - .55 * creeps, limp)); set(LZ, mix(.2 + .8 * hit, side < 0 ? -.6 : .25, limp)); set(LE, mix(-.7, -.8 + .45 * creeps, limp));
    handTo(J, true, this.grips[0], 1, h); handTo(J, false, this.grips[1], seg(t, .14, .3) * (1 - seg(f, .5, .9)), h); // one fist never opens
  }
}
