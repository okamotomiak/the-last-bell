import * as THREE from 'three';
import { ANIM, type BodyMeta } from '../../sim/tune.ts';
import { frameAt, pose, POSE, type Index, type Recording } from '../recording.ts';

const samplePoint = new THREE.Vector3();
const sample = new Float32Array(POSE), facing = new THREE.Quaternion(), origin = new THREE.Vector3();
const right = new THREE.Vector3(), left = new THREE.Vector3(), hands = [right, left] as const;
const smooth = THREE.MathUtils.smoothstep;

export function dressing(p: number) {
  return smooth(p, 0, .21) * (1 - smooth(p, .82, 1));
}

export function cinch(p: number) {
  return smooth(p, .69, .77) * (1 - smooth(p, .77, .86));
}

// Both actors reach into the same space on the patient's right forearm.
// Read the recorded pair even in a crowd, independently of draw order or seeking.
export function careHands(r: Recording, idx: Index, body: BodyMeta, at: Float32Array, code: number, tick: number) {
  const helping = code === ANIM.bandage;
  if (!helping && code !== ANIM.patient) return;
  let patient = body, a = at;
  if (helping) {
    const id = idx.note(body.id, tick)?.patient;
    if (!id) return;
    const slot = idx.liveSlot(id, tick);
    if (slot === undefined || !pose(r, slot, tick, frameAt(r, tick), sample) || Math.floor(sample[8]) !== ANIM.patient) return;
    patient = r.bodies[slot]; a = sample;
  }
  const p = a[8] - ANIM.patient, hold = dressing(p), pull = cinch(p);
  const half = patient.dims[0] + patient.dims[1], scale = half / .87;
  origin.fromArray(a); origin.y -= half;
  facing.fromArray(a, 3);
  const y = .86 + .14 * hold + .045 * pull;
  if (helping) {
    // Cradle the wrist, make two passes with the roll, pull the end taut and let go.
    const turn = smooth(p, .18, .71) * 4 * Math.PI;
    right.set(-.1 + .115 * Math.cos(turn) + .15 * pull, y + .115 * Math.sin(turn), .31 + .04 * pull);
    left.set(-.15, y - .068, .43);
  } else {
    right.set(-.11, y, .42);
    left.set(.065, y - .07, .23);
  }
  for (const v of hands) v.multiplyScalar(scale).applyQuaternion(facing).add(origin);
  if (hold < 1) {
    // Take the hands back to their owner's sides as they part.
    facing.fromArray(at, 3);
    origin.fromArray(at);
    const k = (body.dims[0] + body.dims[1]) / .87;
    right.lerp(samplePoint.set(-.24, -.06, .21).multiplyScalar(k).applyQuaternion(facing).add(origin), 1 - hold);
    left.lerp(samplePoint.set(.24, -.06, .21).multiplyScalar(k).applyQuaternion(facing).add(origin), 1 - hold);
  }
  return hands;
}
