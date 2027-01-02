// Shared world-space hand contacts for the human and Infernal skeletons.
import * as THREE from 'three';
import type { BodyMeta } from '../../sim/tune.ts';
import { clamp } from '../../sim/math.ts';
import { BACK, comesOut, gives, handsAt, SIDE } from './uproot.ts';
import { frameAt, pose, POSE, type Index, type Recording } from '../recording.ts';

const seg = THREE.MathUtils.smoothstep;
const up = new THREE.Vector3(), back = new THREE.Vector3(), side = new THREE.Vector3();
const initial = new THREE.Vector3(), center = new THREE.Vector3(), from = new THREE.Vector3(), rotation = new THREE.Quaternion(), turn = new THREE.Quaternion();
export const timberGrip = { radius: 0, upright: false, /** whether both hands fit in beside it, 0 or 1 */ room: 1, loose: 0, height: 0, gap: 0, right: new THREE.Vector3(), left: new THREE.Vector3(), /** the middle of it between his hands, and its way up */ mid: new THREE.Vector3(), up: new THREE.Vector3() };

/** Pick two spots on the near circumference ONCE, in the post's original
 * frame. Transform them by the same rotation as the wood, even on a seek.
 * A horizontal timber needs the hands apart along it instead of up it. */
export function holdTimber(person: Float32Array, current: Float32Array, rest: Float32Array, now: Float32Array, scale: number, radius: number, length: number, /** how far up a standing one, in lengths of the body */ up0?: number) {
  const g = timberGrip;
  rotation.fromArray(rest, 3);
  up.set(0, 1, 0).applyQuaternion(rotation);
  if (up.y < 0) up.negate();
  const vertical = up.y > .6, half = Math.max(0, .5 * length - .04);
  const low = vertical && up0 !== undefined; g.upright = low;
  const stagger = low ? 0 : Math.min(half * .45, scale * (vertical ? .072 : .185));
  const reach = back.fromArray(person).sub(from.fromArray(rest));
  const station = clamp(low ? (person[1] - .87 * scale + up0 * scale - rest[1]) / up.y : reach.dot(up), -half + stagger, half - stagger);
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
  g.mid.copy(from); g.up.copy(up);
  const beside = low && g.room, wide = beside ? SIDE : .66;
  from.addScaledVector(back, girth * (!vertical ? .96 : beside ? BACK : .75));
  if (vertical) {
    g.right.copy(from).addScaledVector(side, -wide * girth).addScaledVector(up, -stagger);
    g.left.copy(from).addScaledVector(side, wide * girth).addScaledVector(up, stagger);
  } else {
    g.right.copy(from).addScaledVector(up, stagger).addScaledVector(side, .28 * girth);
    g.left.copy(from).addScaledVector(up, -stagger).addScaledVector(side, .28 * girth);
  }
}

/** Stagger the grasp. The lower hand goes first on the way in and
 * hangs on a little longer when the post breaks free. */
export function onTimber(p: number, right: boolean) {
  if (timberGrip.upright) return seg(p, right ? .07 : .09, right ? .15 : .17) * (1 - seg(p, right ? .74 : .71, right ? .88 : .85));
  const slip = timberGrip.loose;
  const letGo = (right ? .70 : .66) - .095 * slip;
  return seg(p, right ? .09 : .15, right ? .26 : .32) * (1 - seg(p, letGo, letGo + .14));
}

const near = new Float32Array(POSE), bodyUp = new THREE.Quaternion(), long = new THREE.Vector3(), off = new THREE.Vector3();
/** Whether nothing stands so close beside a post that his hands would not go round it. `at` is the post and `person` whoever takes hold. */
export function roomy(r: Recording, slot: number, at: Float32Array, person: Float32Array, tick: number, hand: number) {
  const fi = frameAt(r, tick), dx = at[0] - person[0], dz = at[2] - person[2], d = Math.hypot(dx, dz) || 1, rad = r.bodies[slot].dims[0];
  for (const b of r.bodies) {
    if (!b || b.slot === slot || b.slot < 0 || b.kind !== 'log' && b.kind !== 'stone' && b.kind !== 'board' || tick < b.born || tick >= b.died || !pose(r, b.slot, tick, fi, near)) continue;
    const x = near[0] - at[0], z = near[2] - at[2]; if (Math.abs(x) + Math.abs(z) > 5) continue;
    // only what reaches up to where his hands are, and lies to one side
    bodyUp.fromArray(near, 3); let wide = b.dims[0], high = b.dims[1];
    if (b.kind === 'log') { long.set(0, b.dims[1] / 2, 0).applyQuaternion(bodyUp); high = Math.abs(long.y) + wide; }
    else { off.set(b.dims[0], 0, 0).applyQuaternion(bodyUp); wide = Math.max(Math.abs(off.x), Math.abs(off.z)) / (b.kind === 'board' ? 2 : 1); if (b.kind === 'board') high /= 2; }
    const top = near[1] + high, low = near[1] - high, hold = person[1] - .8; if (top < hold || low > hold + .8) continue;
    const side = Math.abs(x * dz - z * dx) / d, ahead = Math.abs(x * dx + z * dz) / d; if (ahead < rad + wide && side - wide - rad < hand && side > .1) return 0;
  }
  return 1;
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
  const [radius, length] = r.bodies[slot].dims, out = comesOut(idx, hit.other, tick); if (out) gives(post, out, tick);
  const bare = b.type === 'siegeGiant' && !(idx.clubbed(b.id, tick)?.club === 'takes');
  timberGrip.room = bare ? roomy(r, slot, original, body, first, .2) : 1;
  holdTimber(body, here, original, post, (b.dims[0] + b.dims[1]) / .87, radius, length, bare ? handsAt(here[8] % 1) : undefined);
  return true;
}
