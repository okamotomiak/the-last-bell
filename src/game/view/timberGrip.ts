// Shared world-space hand contacts for the human and Infernal skeletons.
import * as THREE from 'three';
import type { BodyMeta } from '../../sim/tune.ts';
import { clamp } from '../../sim/math.ts';
import { frameAt, pose, POSE, type Index, type Recording } from '../recording.ts';

const seg = THREE.MathUtils.smoothstep;
const up = new THREE.Vector3(), back = new THREE.Vector3(), side = new THREE.Vector3();
const initial = new THREE.Vector3(), center = new THREE.Vector3(), from = new THREE.Vector3(), rotation = new THREE.Quaternion(), turn = new THREE.Quaternion();
export const timberGrip = { radius: 0, loose: 0, height: 0, gap: 0, right: new THREE.Vector3(), left: new THREE.Vector3() };

/** Pick two spots on the near circumference ONCE, in the post's original
 * frame. Transform them by the same rotation as the wood, even on a seek.
 * A horizontal timber needs the hands apart along it instead of up it. */
export function holdTimber(person: Float32Array, current: Float32Array, rest: Float32Array, now: Float32Array, scale: number, radius: number, length: number) {
  const g = timberGrip;
  rotation.fromArray(rest, 3);
  up.set(0, 1, 0).applyQuaternion(rotation);
  if (up.y < 0) up.negate();
  const vertical = up.y > .6, half = Math.max(0, .5 * length - .04);
  const stagger = Math.min(half * .45, scale * (vertical ? .072 : .185));
  const reach = back.fromArray(person).sub(from.fromArray(rest));
  const station = clamp(reach.dot(up), -half + stagger, half - stagger);
  from.addScaledVector(up, station);
  back.fromArray(person).sub(from);
  back.addScaledVector(up, -back.dot(up));
  if (back.lengthSq() < 1e-6) back.set(0, 0, -1).applyQuaternion(turn.fromArray(person, 3));
  side.crossVectors(back.normalize(), up).normalize();
  if (!vertical && side.y < 0) { side.negate(); up.negate(); }
  g.radius = radius;
  g.height = (from.y - person[1]) / scale + .87;
  g.gap = Math.hypot(current[0] - from.x, current[2] - from.z) / scale - radius / scale;

  // The travel of the wood tells us when to stumble, even if only one
  // binding parted and the others withstood the pull.
  turn.fromArray(now, 3).multiply(rotation.invert());
  initial.copy(from);
  from.sub(center.fromArray(rest)).applyQuaternion(turn).add(center.fromArray(now));
  g.loose = seg(from.distanceTo(initial) / scale, .006, .114);
  side.applyQuaternion(turn); up.applyQuaternion(turn); back.applyQuaternion(turn);
  const girth = radius + .019 * scale;
  from.addScaledVector(back, girth * (vertical ? .75 : .96));
  if (vertical) {
    g.right.copy(from).addScaledVector(side, -.66 * girth).addScaledVector(up, -stagger);
    g.left.copy(from).addScaledVector(side, .66 * girth).addScaledVector(up, stagger);
  } else {
    g.right.copy(from).addScaledVector(up, stagger).addScaledVector(side, .28 * girth);
    g.left.copy(from).addScaledVector(up, -stagger).addScaledVector(side, .28 * girth);
  }
}

/** Stagger the grasp. The lower hand goes first on the way in and
 * hangs on a little longer when the post breaks free. */
export function onTimber(p: number, right: boolean) {
  const slip = timberGrip.loose;
  const letGo = (right ? .70 : .66) - .095 * slip;
  return seg(p, right ? .09 : .15, right ? .26 : .32) * (1 - seg(p, letGo, letGo + .14));
}

const here = new Float32Array(POSE), body = new Float32Array(POSE), post = new Float32Array(POSE), original = new Float32Array(POSE);
export function gripAt(r: Recording, idx: Index, b: BodyMeta, tick: number) {
  const hit = idx.pounds.get(b.id)?.findLast(k => k.tick <= tick);
  if (!hit?.haul || !hit.other) return false;
  const slot = idx.liveSlot(hit.other, tick);
  if (slot === undefined || r.bodies[slot].kind !== 'log') return false;
  const first = Math.max(hit.tick, r.bodies[slot].born), fi = frameAt(r, first), now = frameAt(r, tick);
  if (!pose(r, slot, first, fi, original) || !pose(r, b.slot, first, fi, body) ||
      !pose(r, slot, tick, now, post) || !pose(r, b.slot, tick, now, here)) return false;
  const [radius, length] = r.bodies[slot].dims;
  holdTimber(body, here, original, post, (b.dims[0] + b.dims[1]) / .87, radius, length);
  return true;
}
