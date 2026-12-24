// Off their feet on a deck that has tipped too far to stand on: one sits down hard and slides on hip and back, one goes down on his belly and
// claws at the planks, one pitches over forward. Read off the recording through footing.ts, so that it is the same whenever one looks.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { frameAt, pose, POSE, type Recording } from '../recording.ts';
import { HZ } from '../../sim/tune.ts';
import { footingOf, moving, type Footing } from './footing.ts';
import { GL, GR, HP, HW, HY, J, LE, LH, LK, LX, LZ, OX, OZ, RE, RH, RK, RX, RZ, TP, TR, TY } from './people.ts';

const N = new Vector3(), D = new Vector3(), X = new Vector3(), Y = new Vector3(), Z = new Vector3(), H = new Vector3(), W = new Vector3(), M = new Matrix4(), Q1 = new Quaternion(), HIPS = .84;
/** How each of them goes: on his seat, on his belly, over forward. */
export const SEAT = 0, BELLY = 1, OVER = 2;
/** From this slope on they lose their feet, radians. Nobody goes at the same moment as his neighbour. */
/** And how far askew of the slope he goes down it, radians. */
const ASKEW = [-.4, .55, 0];
export const GIVES = [.5, .59, .7] as const, manner = (slot: number) => slot % 3;
/** Lays the body on the planks. at: his soles, to: which way up it is; both are changed. tall in metres. */
export function lays(f: Footing, at: Vector3, to: Quaternion, tall: number) {
  const k = f.lie; if (k < .005) return; Z.set(0, 0, 1).applyQuaternion(to); const face = Math.atan2(Z.x, Z.z), s = Math.sin(face), c = Math.cos(face), l = Math.hypot(f.ahead, f.side) || 1, dx = (f.ahead * s + f.side * c) / l, dz = (f.ahead * c - f.side * s) / l;
  // the planks' normal, and straight down them
  N.set(dx * Math.sin(f.slope), Math.cos(f.slope), dz * Math.sin(f.slope)); D.set(dx * Math.cos(f.slope), -Math.sin(f.slope), dz * Math.cos(f.slope));
  let high = .15;
  if (f.how === SEAT) { Y.copy(N).multiplyScalar(.42).addScaledVector(D, -.91).normalize(); Z.copy(D).addScaledVector(Y, -D.dot(Y)).normalize(); high = .16; }
  else if (f.how === BELLY) { Y.copy(D).negate(); Z.copy(N).negate(); high = .13; }
  else { const a = 2 * k; Y.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(D, Math.sin(a)); Z.copy(D).multiplyScalar(Math.cos(a)).addScaledVector(N, -Math.sin(a)); high = .34; }
  if (f.how !== OVER) { Q1.setFromAxisAngle(N, ASKEW[f.how] * (1 - (f.tuck ?? 0)) * k); Y.applyQuaternion(Q1); Z.applyQuaternion(Q1); }
  // the hips sink from where they were on to the wood right under his boots
  const hip = HIPS * tall / 1.74; H.copy(at); H.y += f.gap; H.addScaledVector(N, high * tall / 1.74); at.addScaledVector(W.set(0, 1, 0).applyQuaternion(to), hip).lerp(H, k);
  Q1.setFromRotationMatrix(M.makeBasis(X.crossVectors(Y, Z), Y, Z)); to.slerp(Q1, k); W.set(0, 1, 0).applyQuaternion(to);
  // he comes down on to the ground and not into it, whatever hangs lower than his hips: rolled up face down that is his head and his knees
  const tuck = f.tuck ?? 0, down = Math.max(0, -Z.set(0, 0, 1).applyQuaternion(to).y); at.y += Math.max(0, f.floor + (.13 + .71 * Math.abs(W.y) * (1 - .7 * tuck) + .5 * tuck * down) * tall / 1.74 - at.y); at.addScaledVector(W, -hip);
}
const ball = () => [[TP, .8], [HP, .6], [RH, -1.9], [LH, -1.7], [RK, 2.1], [LK, 1.9], [RX, -.9], [LX, -1.1], [RE, -1.5], [LE, -1.3], [RZ, -.2], [LZ, .2]] as const;
/** And the limbs that go with it. */
export function sprawls(f: Footing, time: number, seed: number) {
  const k = f.lie, w = time * (12 + 4 * seed) + seed * 40, s = Math.sin(w), c = Math.cos(w), set = (i: number, v: number) => { J[i] += (v - J[i]) * k; }; if (k < .005) return;
  set(GR, 0); set(GL, 0); set(HY, 0); set(OX, 0); set(OZ, 0); set(TY, .12 * s); set(TR, .1 * c); set(HW, .3 * c);
  if (f.how === SEAT) { // one hand behind him that catches at one plank after another, the other beating the air, his knees up and one heel after the other in the wood
    set(TP, .3 + .12 * s); set(TR, .22 * c); set(TY, .25 * s); set(HP, .3); set(RH, -1.7 - .45 * s); set(RK, 1.75 + .6 * s); set(LH, -1.5 + .45 * s); set(LK, 1.5 - .6 * s); set(RX, .55 + .5 * c); set(LX, -1.5 - .9 * c); set(RZ, -.6 - .2 * s); set(LZ, .75 + .4 * s); set(RE, -.85 - .4 * c); set(LE, -1.15 + .55 * s);
  } else if (f.how === BELLY) { // hand over hand up the wood, one reaching as the other is dragged down past his ear, and the knees after them
    set(TP, -.1); set(TR, .3 + .22 * s); set(TY, .22 * s); set(HP, -.55); set(RH, -.75 - .7 * s); set(RK, 1.35 + .75 * s); set(LH, -.75 + .7 * s); set(LK, 1.35 - .75 * s); set(RX, -2 - .8 * s); set(LX, -2 + .8 * s); set(RZ, -.5); set(LZ, .5); set(RE, -1.2 + .85 * s); set(LE, -1.2 - .85 * s);
  } else { // rolled up over his own head, one arm about it and the other out for something to hold, the legs kicking over after
    set(TP, .8 + .1 * c); set(TR, .2 * s); set(HP, .55); set(RH, -1.35 + .55 * s); set(RK, 1.6 - .5 * c); set(LH, -.9 - .55 * s); set(LK, 1.45 + .5 * c); set(RX, -1.9 + .65 * c); set(LX, -2.35 - .2 * c); set(RZ, -.75 - .25 * s); set(LZ, .15); set(RE, -.85 - .45 * s); set(LE, -1.7);
  }
  // over and over on the ground he is a ball
  if (f.tuck) for (const [i, v] of ball()) J[i] += (v - J[i]) * f.tuck;
}
export interface Slid { name: 'startle' | 'scrape'; vol: number; rate: number; x: number; y: number; z: number }
/** A shout as his feet go, and then his boots and his back down the boards. */
export function slideSounds(r: Recording, a: number, b: number, at: (slot: number, tick: number) => ArrayLike<number> | undefined) {
  const out: Slid[] = []; if (b <= a || b - a > 60) return out;
  for (const m of r.bodies) {
    if (!m || m.kind !== 'unit' || m.animal || m.born > a || m.died <= b) continue; const f = footingOf(r, m, b, 0); if (!f || f.lie < .1) continue; const was = footingOf(r, m, a, 0)?.lie ?? 0, p = at(m.slot, b); if (!p) continue;
    if (was < .1) out.push({ name: 'startle', vol: .5, rate: .92 + .08 * (m.slot % 3), x: p[0], y: p[1], z: p[2] }); if (was < .55 && f.lie >= .55) out.push({ name: 'scrape', vol: .55, rate: .9 + .1 * (m.slot % 3), x: p[0], y: p[1], z: p[2] });
  }
  return out;
}
const P = new Float32Array(POSE), highOf = (r: Recording, slot: number, t: number) => pose(r, slot, t, frameAt(r, t), P) ? P[1] : NaN;
/** Whether a board that was coming down is stopped by something at this tick. */
const stops = (r: Recording, slot: number, t: number) => { const y = highOf(r, slot, t), before = (highOf(r, slot, t - 3) - y) * HZ / 3; return before > 1.2 && (y - highOf(r, slot, t + 3)) * HZ / 3 < .3 * before; };
/** Where and when the boards of a deck that has given way strike, one crash for those that come down together. Most are let down too slowly to count as a thump. */
export function crashes(r: Recording, a: number, b: number) {
  const out: { tick: number; at: [number, number, number] }[] = []; if (b <= a || b - a > 60 || !moving(r, b).length) return out;
  for (let i = frameAt(r, b); i > 0 && r.frames[i].tick > a - 20; i--) {
    const t = r.frames[i].tick; if (t > b || t + 3 > r.frames[r.frames.length - 1].tick) continue;
    for (const { b: d, from } of moving(r, t)) if (t > from + 3 && t + 3 < d.died && stops(r, d.slot, t)) { highOf(r, d.slot, t); out.unshift({ tick: t, at: [P[0], P[1], P[2]] }); break; }
  }
  return out.filter((c, i) => c.tick > a && (!i || c.tick - out[i - 1].tick > 20));
}
