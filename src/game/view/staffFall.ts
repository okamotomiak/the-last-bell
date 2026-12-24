// How the necromancer dies. The arrow jerks one shoulder back and folds him over the wound. His knees give with it: he stumbles one step on, comes down on
// one knee and then the other, and goes on over them on to his side, all in one direction. The staff slips out of his fist before he is on his knees,
// stands for a moment by itself, and falls the other way. The bell strikes the ground, and the hand that let go creeps after it once more.
// All of it goes by the ticks since the blow, waits for the battle if that has him standing longer, and ends where the battle has him.
import * as THREE from 'three';
import { clamp, wrap } from '../../sim/math.ts';
import { CLANKS, KNEELS, LIES, TIPS } from './deaths.ts';
import { HIP, SOLE, handTo, legAt, mix, seg, staffWalk } from './footPoses.ts';
import { GO, GP, GR, GW, GX, GY, GZ, HP, HW, HY, LA, LE, LH, LK, LX, LY, LZ, OW, OX, OZ, RA, RE, RH, RK, RX, RY, RZ, TP, TR, TY } from './people.ts';

/** Metres from the tip of the staff to where it is held as he stands, for someone of ordinary size, and to the hand's own spot in the model of it. */
const HELD = 1.16, TIP = 1;
/** When the staff slips out of his fist, in seconds after the blow. */
export const SLIPS = .2;
const UP = new THREE.Vector3(), AXIS = new THREE.Vector3(), HIPS = new THREE.Vector3(), LAID = new THREE.Vector3(), FOOT = new THREE.Vector3(), ALONG = new THREE.Vector3(), W = new THREE.Vector3(), Z1 = new THREE.Vector3(0, 0, 1), SIZE = new THREE.Vector3(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M = new THREE.Matrix4();
export class StaffFall {
  private t = 0; private f = 0; private side = 1; private h = HIP; private hz = 0; private far = 1; private readonly grip = new THREE.Vector3(); private readonly prop = new THREE.Vector3();
  /** Where the staff is by itself, how much of that counts yet, and how far it has gone over, 0 to 1. */
  readonly staff = new THREE.Matrix4(); by = 0; over = 0;
  /** As for the giant: `place` and `turn` are his soles as the battle has them and come out as they are drawn. */
  at(t: number, place: THREE.Vector3, turn: THREE.Quaternion, stood: THREE.Vector3, yaw: number, K: number, floor: number): this {
    UP.set(0, 1, 0).applyQuaternion(turn); const tilt = Math.acos(clamp(UP.y, -1, 1)), rel = tilt > .004 ? wrap(Math.atan2(UP.x, UP.z) - yaw) : 0, side = this.side = rel < 0 ? -1 : 1, to = side * clamp(Math.abs(rel), .95, 2);
    const goes = clamp((tilt - .2) / 1.2, 0, 1), u = clamp((t - TIPS) / (LIES - TIPS), 0, 1), f = this.f = Math.min(u ** 1.7, goes); this.t = t;
    const face = yaw + (rel - to) * seg(t, .12, LIES) * seg(tilt, .02, .3), way = face + to;
    // Down and on, never up or back: his hips travel with the step until both knees are on the ground.
    const far = this.far = clamp(.55 + Math.cos(rel), .3, 1); LAID.copy(place).addScaledVector(UP, HIP * K); this.hz = .42 * far * clamp(t / (KNEELS + .06), 0, 1) ** 1.3; this.h = HIP - .07 - .36 * clamp((t + .02) / (KNEELS + .06), 0, 1) ** 1.8;
    const h = this.h, k = seg(f, 0, 1); HIPS.set(stood.x + Math.sin(face) * this.hz * K, floor + mix(h * K, Math.max(LAID.y - floor, .15 * K), seg(f, .1, 1)), stood.z + Math.cos(face) * this.hz * K); HIPS.x = mix(HIPS.x, LAID.x, k); HIPS.z = mix(HIPS.z, LAID.z, k);
    turn.setFromAxisAngle(AXIS.set(0, 1, 0), face).premultiply(Q1.setFromAxisAngle(AXIS.set(Math.cos(way), 0, -Math.sin(way)), Math.max(tilt, 1.5) * f));
    place.copy(HIPS).addScaledVector(UP.set(0, 1, 0).applyQuaternion(turn), -h * K);
    // The tip stays where it stood until the staff leans so far that it slides out from under it.
    const v = clamp((t - SLIPS) / (CLANKS - SLIPS), 0, 1), jar = t > CLANKS ? .07 * Math.exp(-(t - CLANKS) * 7) * Math.abs(Math.sin((t - CLANKS) * 15)) : 0, off = way - side * 1.45, lean = .12 * seg(t, .04, .3), a = (Math.PI / 2 - .02) * v ** 1.9 - jar, slid = .28 * K * seg(v, .6, 1); this.over = v; this.by = seg(t, 0, .14);
    FOOT.set(stood.x + (Math.sin(yaw) * .32 - Math.cos(yaw) * .3) * K - Math.sin(off) * slid, floor + .03 * v, stood.z + (Math.cos(yaw) * .32 + Math.sin(yaw) * .3) * K - Math.cos(off) * slid);
    ALONG.set(Math.sin(off) * (Math.sin(a) + lean * (1 - v)), Math.cos(a), Math.cos(off) * (Math.sin(a) + lean * (1 - v))).normalize();
    this.staff.compose(W.copy(FOOT).addScaledVector(ALONG, TIP * K), Q1.setFromUnitVectors(Z1, ALONG), SIZE.setScalar(K));
    // His fist runs down the wood before it opens; then that hand goes to the ground ahead of him.
    Q2.copy(turn).invert(); this.grip.copy(FOOT).addScaledVector(ALONG, (HELD - .3 * seg(t, .02, SLIPS)) * K).sub(place).applyQuaternion(Q2).divideScalar(K); this.prop.set(-.24, .05, .4);
    return this;
  }
  /** What is drawn of the staff, where the hand would have it at `held`. */
  drawn(held: THREE.Matrix4): THREE.Matrix4 {
    if (this.by >= 1) return this.staff; held.decompose(W, Q1, SIZE); const { by } = this; AXIS.setFromMatrixPosition(this.staff); Q2.setFromRotationMatrix(M.extractRotation(this.staff)); return M.compose(W.lerp(AXIS, by), Q1.slerp(Q2, by), SIZE);
  }
  apply(J: Float32Array) {
    const { t, f, side, h, hz, far } = this, set = (i: number, v: number) => { J[i] = v; }; for (const i of [OX, OZ, OW, RY, LY, HW]) J[i] = 0; const limp = seg(f, .1, .8), jar = seg(t, KNEELS - .02, KNEELS + .06) * Math.exp(-Math.max(0, t - KNEELS) * 6);
    // The fist lets go of nothing yet: it is still where he stood with it, until the staff goes by itself.
    if (this.by < 1) { const g = staffWalk(0, 0, 0); set(GX, -.3); set(GY, g.y); set(GZ, g.z); set(GP, g.pitch); set(GW, 0); set(GO, 0); set(GR, 1 - this.by); }
    const hit = seg(t, 0, .09) * (1 - seg(t, .14, .46)), folds = seg(t, .02, KNEELS), creeps = seg(t, CLANKS + .1, CLANKS + .42) * (1 - seg(t, CLANKS + .5, CLANKS + .85));
    set(HY, h - HIP); set(TP, mix(.3 + .62 * folds + .18 * seg(t, KNEELS, .8) + .1 * jar * folds, .42, limp)); set(TY, side * (.5 * hit - .1 * folds) * (1 - limp)); set(TR, -side * .16 * folds * (1 - limp)); set(HP, mix(.1 + .3 * folds + .25 * jar, .3 - .35 * creeps, limp)); set(HW, side * (.2 * hit + .3 * seg(t, KNEELS, LIES) + .25 * creeps));
    // The foot on the side he goes to steps on. That one stays behind whose knee comes down first, the other knee follows.
    for (const right of [true, false]) {
      const leads = right === side < 0, from = right ? .02 : -.14, z = leads ? mix(from, .3 * far, seg(t, .06, .3)) : from, up = leads ? .07 * Math.sin(Math.PI * clamp((t - .06) / .24, 0, 1)) : 0, [hip, knee] = legAt(z - hz, h - SOLE - up);
      const th = Math.atan2(z + .3 - hz, Math.max(.1, h - .06)), knelt = leads ? seg(t, KNEELS - .06, KNEELS + .14) : seg(t, KNEELS - .2, KNEELS), lax = seg(f, .04, .6);
      set(right ? RH : LH, mix(mix(hip, -th, knelt), leads ? -.95 : -.5, lax)); set(right ? RK : LK, mix(mix(knee, Math.PI / 2 + th, knelt), leads ? 1.35 : .95, lax)); set(right ? RA : LA, .9 * knelt * (1 - .5 * limp));
    }
    // One hand is pressed on the wound, the other falls open from the staff and gives way under him. When he goes over they are flung out before him.
    const clutch = seg(t, .06, .3); set(RX, mix(-.9, -1.25, limp)); set(RZ, mix(-.15, -.2, limp)); set(RE, mix(-.5, -.5, limp)); set(LX, mix(mix(-.2, -.75, clutch), -.85 - .55 * creeps, limp)); set(LZ, mix(.2 * (1 - clutch) - .1 * clutch, side < 0 ? -.6 : .25, limp)); set(LE, mix(mix(-.5, -1.75, clutch), -.8 + .45 * creeps, limp)); set(LY, -.5 * clutch * (1 - limp));
    handTo(J, true, this.grip, 1 - seg(t, SLIPS, SLIPS + .2), h); handTo(J, true, this.prop, seg(t, KNEELS - .14, KNEELS + .08) * (1 - seg(f, .1, .45)), h);
  }
}
