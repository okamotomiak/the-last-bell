import { Quaternion, Vector3 } from 'three';
import { alive, frameAt, pose, POSE, since, type Index, type Recording } from '../recording.ts';

// The back edge of the roof is too high for a troll. Fix a yoke to both
// uprights below it, independent of the swinging log and a destructible roof.
export const RAM_YOKE = { y: 1.56, z: -1.88, half: 1.31, radius: .091 } as const;
const center = new Vector3(), rel = new Vector3(), turn = new Quaternion(), body = new Float32Array(POSE);
const grip = { palms: [new Vector3(), new Vector3()] as const, wind: 0, hit: 0 };
export type RamGrip = typeof grip;

/** Stateless with respect to playback time. Both the hands and the wind-up
 * come from this ram's recorded transform, work fraction and last impact. */
export function ramGrip(r: Recording, idx: Index, id: string, type: string, at: Vector3, tick: number) {
  const site = idx.note(id, tick)?.engine;
  if (!site || (type !== 'siegeGiant' && type !== 'troll')) return;
  const cart = idx.carts.find(b => b.id === site && b.type === 'ram');
  if (!cart || !alive(cart, tick) || !pose(r, cart.slot, tick, frameAt(r, tick), body)) return;
  center.fromArray(body); turn.fromArray(body, 3).normalize();
  rel.copy(at).sub(center).applyQuaternion(turn.invert()); turn.invert();
  if (Math.abs(rel.x) > 1.65 || rel.z > -1.9 || rel.z < -4.25) return;
  const troll = type === 'troll', side = troll && Math.abs(rel.x) > .44 ? Math.sign(rel.x) * .75 : 0;
  const { y, z, radius } = RAM_YOKE;
  const span = troll ? .37 : .63;
  for (let i = 0; i < 2; i++) {
    grip.palms[i].set(side + (i ? span : -span), y - cart.dims[1] / 2 + .04, z - radius).applyQuaternion(turn).add(center);
  }
  const hits = idx.ramBlows.get(site);
  const age = hits ? tick - (hits[since(hits, Math.floor(tick) + 1) - 1]?.tick ?? -Infinity) : Infinity;
  const w = body[8] % 2;
  grip.wind = w < .72 ? .5 - .5 * Math.cos(Math.PI * w / .72) : Math.cos(Math.PI * (w - .72) / .56);
  grip.hit = age < 24 ? Math.cos(age * .25) * (1 - age / 24) ** 2 : 0;
  return grip;
}
