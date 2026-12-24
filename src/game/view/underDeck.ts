// A deck that drops onto people hangs on its ropes or its posts for a while before it comes all the way down. As long as it is over them they hold it up.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp } from '../../sim/math.ts';
import { STAND } from './deaths.ts';
import type { Roof } from './crush.ts';
import { HP, HW, HY, J, LA, LE, LH, LK, LX, LY, LZ, RA, RE, RH, RK, RX, RY, RZ, TP, TR, TY } from './people.ts';

const seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); }, mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** Upper arm, forearm, thigh with the knee under it, and how far under the wood the fists are with a shield flat against it. */
const UA = .27, FA = .255, THIGH = .41, KNEE = .065, GRIP = .17;
/** How far down whoever holds it up is, 0 to 1: flat once it has come all the way, and down like anybody else when it has slid off over them. */
export const down = (o: Roof, tick: number) => Math.max(o.crushed === undefined ? 0 : seg(tick, o.crushed - 1, o.crushed + 13), o.gone === undefined ? 0 : seg(tick, o.gone, o.gone + 24));
/** Bent legs, one knee and then both, the back round, fists and head against the wood: exactly as low as it takes to be under it at this tick, trembling more and more. */
export function braces(o: Roof, tick: number, K: number, seed: number, lies: number, board: boolean) {
  const on = tick - o.from, k = seg(on, -2, 7) * (1 - seg(lies, .45, 1)); if (k <= 0) return;
  const h = Math.min(2, o.high / K), way = seed < .5 ? -1 : 1, tired = seg(on, 4, 70), s = clamp((1.72 - h) / .75, 0, 1), set = (i: number, v: number) => { J[i] = mix(J[i], v, k); };
  const shake = (.3 + tired) * Math.sin(on * (1.05 + .3 * seed) + seed * 40), bow = .16 + .1 * tired + .8 * s, nod = .3 + 1.05 * s, sag = .12 * Math.sin(Math.PI * seg(on, 0, 18)) + .05 * tired;
  const hips = clamp(Math.min(.71 - sag + .012 * shake, h - (board ? .2 : .13) - .55 * Math.cos(bow) - .26 * Math.max(0, Math.cos(nod))), .2, STAND);
  set(HY, hips - STAND); set(TP, bow + .02 * shake); set(HP, nod - .5 * bow); set(TR, way * (.06 + .1 * s) + .02 * shake); set(TY, way * .22 * s); set(HW, way * (.35 + .1 * s));
  // both feet on the ground first, then one knee is, and then the other
  const bend = Math.acos(clamp((hips - .06) / (STAND - .06), 0, 1));
  for (const side of [-1, 1]) {
    const right = side < 0, first = side === way, fore = first ? .5 : 1.5, kneels = seg(-hips, first ? -.6 : -.42, first ? -.47 : -.33), sits = Math.acos(clamp((hips - KNEE) / THIGH, 0, 1));
    set(right ? RH : LH, mix(-bend * fore, -sits, kneels) + .02 * shake); set(right ? RK : LK, mix(2 * bend, sits + 1.5, kneels)); set(right ? RA : LA, mix(bend * (fore - 2), 1.25, kneels));
    // the fists go straight up from the shoulders, as far as the wood lets them
    const up = clamp(h - (board ? GRIP : .06) - hips - .48 * Math.cos(bow), .2, UA + FA - .01), e = Math.acos(clamp((up * up - UA * UA - FA * FA) / (2 * UA * FA), -1, 1)), x = Math.atan2(FA * Math.sin(e), UA + FA * Math.cos(e));
    set(right ? RX : LX, x - Math.PI - bow); set(right ? RE : LE, -e); set(right ? RZ : LZ, side * .1); set(right ? RY : LY, 0);
  }
}
const Q = new Quaternion(), W = new Quaternion(), E = new Quaternion(), A = new Vector3(), B = new Vector3(), S = new Vector3(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
/** The shield lies flat against the wood on both fists. It comes down with it, onto whoever held it, and falls like any other when the wood has gone. `at` is where the hand would have it, `thrown` where it would lie if it had been dropped at the blow. */
export function boardOver(at: Matrix4, thrown: Matrix4, o: Roof, tick: number, floor: number, face: number, K: number) {
  const on = tick - o.from, gone = o.gone === undefined ? 0 : seg(tick, o.gone, o.gone + 22), fell = o.crushed === undefined ? 0 : seg(tick, o.crushed, o.crushed + 14); if (gone >= 1) return false;
  at.decompose(A, Q, S); const by = seg(on, -1, 5), high = Math.min(2, o.high), side = .08;
  E.setFromAxisAngle(Y, face).multiply(W.setFromAxisAngle(X, -Math.PI / 2)); if (o.q) { B.set(0, 1, 0).applyQuaternion(W.set(o.q[0], o.q[1], o.q[2], o.q[3])); if (B.y < 0) B.negate(); if (B.y > .7) E.premultiply(W.setFromUnitVectors(Y, B)); }
  B.set(o.x + side * Math.cos(face), floor + mix(high - .035 * K, Math.min(high - .035 * K, .4 * K), fell), o.z - side * Math.sin(face)); at.compose(A.lerp(B, by), Q.slerp(E, by), S);
  if (gone) { at.decompose(A, Q, S); thrown.decompose(B, E, W2); at.compose(A.lerp(B, gone), Q.slerp(E, gone), S); } return true;
}
const W2 = new Vector3();
