// How the necromancer dies, played from his animated model (FALLS in necromancer-data.ts). The blow jerks one shoulder back and folds him over the wound. He stumbles
// one step on, comes down on one knee and then the other, and goes over on to his side. The staff slips out of his fist before he is on his knees, stands for a moment
// by itself, and falls the other way. The bell strikes the ground. All of it goes by the ticks since the blow, waits for the battle if that has him
// standing longer, and ends where the battle has him.
import * as THREE from 'three';
import { clamp, wrap } from '../../sim/math.ts';
import { CLANKS, LIES } from './deaths.ts';
import { HIP, handTo, mix, seg } from './footPoses.ts';
import { SLIPS, falls } from './necromancer.ts';
import { GO, GP, GR, GW, GX, GY, GZ, HY, OW, OX, OZ } from './people.ts';

/** From the tip of the staff to where it is held, in lengths of the body, and where he has set it down: ahead of him and to his right. */
const TIP = 1, FAR = .46, OUT = .17, NEAR = .5;
const UP = new THREE.Vector3(), AXIS = new THREE.Vector3(), HIPS = new THREE.Vector3(), LAID = new THREE.Vector3(), FOOT = new THREE.Vector3(), ALONG = new THREE.Vector3(), W = new THREE.Vector3(), Z1 = new THREE.Vector3(0, 0, 1), SIZE = new THREE.Vector3(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M = new THREE.Matrix4();
export class StaffFall {
  private t = 0; private h = HIP; private readonly pose = new Float32Array(21); private readonly grip = new THREE.Vector3();
  /** Where the staff is by itself, how much of that counts yet, and how far it has gone over, 0 to 1. */
  readonly staff = new THREE.Matrix4(); by = 0; over = 0;
  /** As for the giant: `place` and `turn` are his soles as the battle has them and come out as they are drawn. */
  at(t: number, place: THREE.Vector3, turn: THREE.Quaternion, stood: THREE.Vector3, yaw: number, K: number, floor: number): this {
    UP.set(0, 1, 0).applyQuaternion(turn); const tilt = Math.acos(clamp(UP.y, -1, 1)), rel = tilt > .004 ? wrap(Math.atan2(UP.x, UP.z) - yaw) : 0, side = rel < 0 ? -1 : 1, to = side * clamp(Math.abs(rel), .95, 2);
    this.t = t; falls.at(t, .02 + clamp((tilt - .2) / 1.2, 0, 1), side > 0); this.pose.set(falls.pose); const { f } = falls, h = this.h = falls.h, face = yaw + (rel - to) * seg(t, .12, LIES) * seg(tilt, .02, .3), way = face + to;
    // His hips travel with the step and then over the knee he falls to, which stays where it came down. They are never more than NEAR from where the battle has him.
    const sin = Math.sin(face), cos = Math.cos(face), aside = side * falls.aside, k = seg(f, 0, 1); LAID.copy(place).addScaledVector(UP, HIP * K); HIPS.set(stood.x + (sin * falls.ahead + cos * aside) * K, floor + mix(h * K, Math.max(LAID.y - floor, h * K), k), stood.z + (cos * falls.ahead - sin * aside) * K);
    const dx = LAID.x - HIPS.x, dz = LAID.z - HIPS.z, off = Math.hypot(dx, dz), by = off > NEAR * K ? k * (1 - NEAR * K / off) : 0; HIPS.x += dx * by; HIPS.z += dz * by;
    turn.setFromAxisAngle(AXIS.set(0, 1, 0), face).premultiply(Q1.setFromAxisAngle(AXIS.set(Math.cos(way), 0, -Math.sin(way)), 1.5 * f));
    place.copy(HIPS).addScaledVector(UP.set(0, 1, 0).applyQuaternion(turn), -h * K);
    // The tip stays where it stood until the staff leans so far that it slides out from under it.
    const v = clamp((t - SLIPS) / (CLANKS - SLIPS), 0, 1), jar = t > CLANKS ? .07 * Math.exp(-(t - CLANKS) * 7) * Math.abs(Math.sin((t - CLANKS) * 15)) : 0, goes = way - side * 2.8, a = (Math.PI / 2 - .02) * v ** 1.7 - jar, slid = .35 * K * seg(v, .42, 1), back = .1 * (1 - v); this.over = v; this.by = seg(t, 0, .14);
    FOOT.set(stood.x + (Math.sin(yaw) * FAR - Math.cos(yaw) * OUT) * K - Math.sin(goes) * slid, floor + .03 * v, stood.z + (Math.cos(yaw) * FAR + Math.sin(yaw) * OUT) * K - Math.cos(goes) * slid);
    ALONG.set(Math.sin(goes) * Math.sin(a) - Math.sin(yaw) * back, Math.cos(a), Math.cos(goes) * Math.sin(a) - Math.cos(yaw) * back).normalize();
    this.staff.compose(W.copy(FOOT).addScaledVector(ALONG, TIP * K), Q1.setFromUnitVectors(Z1, ALONG), SIZE.setScalar(K));
    // His fist runs down the wood before it opens.
    Q2.copy(turn).invert(); this.grip.copy(FOOT).addScaledVector(ALONG, (TIP - .2 * seg(t, .02, SLIPS)) * K).sub(place).applyQuaternion(Q2).divideScalar(K);
    return this;
  }
  /** What is drawn of the staff, where the hand would have it at `held`. */
  drawn(held: THREE.Matrix4): THREE.Matrix4 {
    if (this.by >= 1) return this.staff; held.decompose(W, Q1, SIZE); const { by } = this; AXIS.setFromMatrixPosition(this.staff); Q2.setFromRotationMatrix(M.extractRotation(this.staff)); return M.compose(W.lerp(AXIS, by), Q1.slerp(Q2, by), SIZE);
  }
  apply(J: Float32Array) {
    const { t, h } = this; falls.pose.set(this.pose); falls.lay(); J[OX] = J[OZ] = J[OW] = 0; J[HY] = h - HIP;
    // The fist lets go of nothing yet: it is still where he stood with it, until the staff goes by itself.
    if (this.by < 1) { J[GX] = -OUT; J[GY] = TIP; J[GZ] = FAR - .1; J[GP] = -Math.PI / 2 - .1; J[GW] = J[GO] = 0; J[GR] = 1 - this.by; }
    handTo(J, true, this.grip, 1 - seg(t, SLIPS, SLIPS + .2), h);
  }
}
