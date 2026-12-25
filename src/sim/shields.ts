// Carried shields as thin boxes of their own, apart from the body, in the place the body is drawn holding them.
// Arrows are tested against these first: what meets the board is caught, what goes past it reaches the body.
import { ANIM } from './tune.ts';
import type { V3 } from './model.ts';

/** Half width, half height, half thickness, and the rig scale of whoever carries it (the drawn round, heater and tower shields). */
export const SHIELDS: Record<string, { h: V3; k: number }> = {
  footman: { h: [0.3, 0.3, 0.03], k: 1 },
  guard: { h: [0.24, 0.35, 0.03], k: 1.04 },
  shield: { h: [0.35, 0.63, 0.04], k: 1.04 },
  /** stands on the ground before him on a leg of its own, with its peak cut off here */
  crossbow: { h: [0.33, 0.62, 0.04], k: 1.01 },
};
type Hold = [left: number, up: number, ahead: number, turn: number, /** face tipped up by this, in radians */ tip?: number];
/** Shields locked in a testudo (testudo.ts). Which way each is held rides on the progress of the wall and roof poses, which otherwise stays at a half. */
export type Lock = 'front' | 'left' | 'right' | 'lid';
export const LOCK: Record<Lock, number> = { right: 0.1, front: 0.2, left: 0.3, lid: 0.9 };
export const locked = (pose: number, t: number): Lock | null => (pose === ANIM.roof ? (t > 0.7 ? 'lid' : null) : pose !== ANIM.wall || t > 0.4 ? null : t < 0.15 ? 'right' : t < 0.25 ? 'front' : 'left');
// Those at the sides stand turned a sixth of a circle, and the shield as far again half, so it faces straight out.
export const LOCKED: Record<Lock, Hold> = { front: [0.02, 1.24, 0.44, 0, 0.35], left: [0.2, 1.3, 0.37, Math.PI / 6, 0.4], right: [-0.2, 1.3, 0.37, -Math.PI / 6, 0.4], lid: [0.03, 1.96, 0.5, 0, 1.35] };
// Where the drawn rig holds it, from the feet, before scaling. Small = round and heater, tall = tower.
const SMALL: Record<'carry' | 'brace' | 'wall' | 'roof' | 'cower' | 'back', Hold> = { wall: [0.02, 1.18, 0.48, 0], roof: [0.05, 1.55, 0.45, 0], carry: [0.4, 1.1, 0.35, 0.75], brace: [0.02, 0.93, 0.56, 0], cower: [0.2, 0.97, 0.51, 0.15], back: [0.12, 1.1, -0.35, Math.PI] };
const TALL: typeof SMALL = { wall: [0.02, 1.13, 0.57, 0], roof: [0.05, 1.55, 0.5, 0], carry: [0.25, 1.1, 0.56, 0.1], brace: [0.02, 0.86, 0.63, 0], cower: [0.2, 1.13, 0.51, 0.15], back: [0.12, 1.0, -0.42, Math.PI] };
/** Where a crossbowman has set his down, and on his back when he goes somewhere. */
export const PAVISE: Record<'stand' | 'back', Hold> = { stand: [-0.02, 0.625, 0.65, 0, 0.08], back: [0, 1.0, -0.3, Math.PI] };
/** Work that needs both hands slings the shield on the back. */
const BACK = new Set<number>([ANIM.pull, ANIM.climb, ANIM.push, ANIM.capture, ANIM.carry, ANIM.throw, ANIM.crank, ANIM.repair]);
const hold = (pose: number) => (pose === ANIM.shield ? 'brace' : pose === ANIM.wall ? 'wall' : pose === ANIM.roof ? 'roof' : pose === ANIM.cower ? 'cower' : BACK.has(pose) ? 'back' : 'carry');

export interface Board { c: V3; h: V3; ax: [V3, V3, V3] }
/** The shield of someone of this type standing at x, z with their feet at y, facing yaw, in this pose. walks: they are on their way somewhere. Null if they carry none. */
export function board(type: string, pose: number, x: number, y: number, z: number, yaw: number, poseT = 0.5, walks = false): Board | null {
  const s = SHIELDS[type]; if (!s) return null;
  const how = hold(pose), lock = type === 'shield' ? locked(pose, poseT) : null, [l, u, a, turn, tip = how === 'roof' ? -Math.PI / 6 : 0] = type === 'crossbow' ? PAVISE[walks || BACK.has(pose) ? 'back' : 'stand'] : lock ? LOCKED[lock] : (type === 'shield' ? TALL : SMALL)[how], SA = Math.sin(tip), CA = Math.cos(tip), k = s.k, sn = Math.sin(yaw), cs = Math.cos(yaw), t = yaw + turn;
  return { c: [x + (l * cs + a * sn) * k, y + u * k, z + (-l * sn + a * cs) * k], h: [s.h[0] * k, s.h[1] * k, s.h[2]], ax: [[Math.cos(t), 0, -Math.sin(t)], [-Math.sin(t) * SA, CA, -Math.cos(t) * SA], [Math.sin(t) * CA, SA, Math.cos(t) * CA]] }; // held up before the face, top tipped 30 degrees forward over the shield in front
}
/** How far along the segment from p to p + d (0 to 1) it first enters the board, or null if it misses. */
export function through(p: V3, d: V3, b: Board): number | null {
  let t0 = 0, t1 = 1; const o: V3 = [p[0] - b.c[0], p[1] - b.c[1], p[2] - b.c[2]];
  for (let i = 0; i < 3; i++) {
    const a = b.ax[i], q = a[0] * o[0] + a[1] * o[1] + a[2] * o[2], v = a[0] * d[0] + a[1] * d[1] + a[2] * d[2], h = b.h[i];
    if (Math.abs(v) < 1e-9) { if (Math.abs(q) > h) return null; continue; }
    const e0 = (-h - q) / v, e1 = (h - q) / v; t0 = Math.max(t0, Math.min(e0, e1)); t1 = Math.min(t1, Math.max(e0, e1)); if (t0 > t1) return null;
  }
  return t0;
}
