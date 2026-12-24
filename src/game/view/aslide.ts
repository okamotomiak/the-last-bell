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
  // the hips sink from where they were on to the wood right under his boots
  const hip = HIPS * tall / 1.74; H.copy(at); H.y += f.gap; H.addScaledVector(N, high * tall / 1.74); at.addScaledVector(W.set(0, 1, 0).applyQuaternion(to), hip).lerp(H, k);
  Q1.setFromRotationMatrix(M.makeBasis(X.crossVectors(Y, Z), Y, Z)); to.slerp(Q1, k); W.set(0, 1, 0).applyQuaternion(to);
  // he comes down on to the ground and not into it, whatever hangs lower than his hips
  at.y += Math.max(0, f.floor + (.13 + .71 * Math.abs(W.y) * (1 - .7 * (f.tuck ?? 0))) * tall / 1.74 - at.y); at.addScaledVector(W, -hip);
}
const ball = () => [[TP, .8], [HP, .6], [RH, -1.9], [LH, -1.7], [RK, 2.1], [LK, 1.9], [RX, -.9], [LX, -1.1], [RE, -1.5], [LE, -1.3], [RZ, -.2], [LZ, .2]] as const;
/** And the limbs that go with it. */
export function sprawls(f: Footing, time: number, seed: number) {
  const k = f.lie, w = time * (9 + 3 * seed) + seed * 40, s = Math.sin(w), c = Math.cos(w), set = (i: number, v: number) => { J[i] += (v - J[i]) * k; }; if (k < .005) return;
  set(GR, 0); set(GL, 0); set(HY, 0); set(OX, 0); set(OZ, 0); set(TY, .12 * s); set(TR, .1 * c); set(HW, .3 * c);
  if (f.how === SEAT) { // one hand behind him on the planks and the other in the air, his knees up and one heel after the other in the wood
    set(TP, .1); set(HP, .35); set(RH, -1.5 - .3 * s); set(RK, 1.2 + .5 * s); set(LH, -1.35 + .3 * s); set(LK, 1 - .5 * s); set(RX, .75 + .3 * c); set(LX, -2.3 - .5 * c); set(RZ, -.65); set(LZ, .7); set(RE, -.35); set(LE, -.6);
  } else if (f.how === BELLY) { // hand over hand up the wood, and the knees after them
    set(TP, -.16); set(HP, -.5); set(RH, -.25 - .3 * s); set(RK, .55 + .4 * s); set(LH, -.25 + .3 * s); set(LK, .55 - .4 * s); set(RX, -2.45 - .45 * s); set(LX, -2.45 + .45 * s); set(RZ, -.4); set(LZ, .4); set(RE, -.75 + .5 * s); set(LE, -.75 - .5 * s);
  } else { // the arms go out before him, the legs come over after
    set(TP, .55); set(HP, .45); set(RH, -.5 + .35 * s); set(RK, 1 + .3 * c); set(LH, .15 - .35 * s); set(LK, .7 - .3 * c); set(RX, -2.1 + .3 * c); set(LX, -1.75 - .3 * c); set(RZ, -.5); set(LZ, .55); set(RE, -.5); set(LE, -.7);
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
