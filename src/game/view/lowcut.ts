// Whoever cuts a standing post cuts it low, where it is to part: he goes down over a bent lead knee and brings the blow in just above the ground.
import type { BodyMeta } from '../../sim/tune.ts';
import { ANIM } from '../../sim/tune.ts';
import { frameAt, pose, POSE, type Index, type Recording } from '../recording.ts';
import { GP, GR, GY, GZ, HP, J, LA, LH, LK, RA, RH, RK, RX, TP, seg } from './people.ts';

/** How high above his soles a man strikes who stands up straight, as if he were 1.74 m tall. */
const CHEST = .96;
/** How far down he has to bring it, as if he were 1.74 m tall: 0 for whatever is within reach of a straight back. */
export function stoopOf(idx: Index | null | undefined, b: BodyMeta, tick: number, soles: number, K: number) {
  const cut = idx?.hewn.get(b.id)?.findLast(e => e.tick <= tick), note = cut && idx!.note(b.id, tick); if (!cut || note?.state !== 'breach') return 0;
  const by = CHEST - (cut.pos[1] - soles) / K; return by > .3 && by < 1.1 ? by : 0;
}
/** How far from the face of the wood they stand to it with an axe, as if they were 1.74 m tall. */
export const HEWS: Partial<Record<string, number>> = { axeman: 1.15, orc: 1.15 };
const A = new Float32Array(POSE);
/** Whether he was at the wood with his axe at a tick, and not at a man. */
export const hewsAt = (r: Recording, idx: Index | null | undefined, b: BodyMeta, tick: number) => tick >= b.born && !!idx?.hewn.has(b.id) && pose(r, b.slot, tick, frameAt(r, tick), A) && Math.floor(A[8] + 1e-3) === ANIM.strike && idx.note(b.id, tick)?.state === 'breach';
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function stoops(p: number, by: number) {
  const hit = seg(p, .3, .54) * (1 - seg(p, .74, 1)), k = by / .66 * (.72 + .28 * hit);
  J[LH] = mix(J[LH], -1, k); J[LK] = mix(J[LK], 1.3, k); J[RH] = mix(J[RH], .12, k); J[RK] = mix(J[RK], 1.05, k); J[LA] = -J[LH] - J[LK]; J[RA] = -.62 * (J[RH] + J[RK]);
  J[TP] += .62 * k; J[HP] -= .1 * k;
  if (J[GR] > .3) { J[GY] -= .42 * k; J[GZ] += .1 * k; J[GP] += .3 * k; } else J[RX] += .1 * k;
}
