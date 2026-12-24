// Where a horse archer points the bow: the way the arrow really goes, read off the recording and seen from a saddle that pitches and leans.
import { Matrix4, Vector3 } from 'three';
import type { BodyMeta } from '../../sim/tune.ts';
import { frameAt, indexOf, pose, POSE, type Recording } from '../recording.ts';
import { LOOSE } from './shooting.ts';
import { mountOf } from './unhorsed.ts';

const V = new Vector3(), M = new Matrix4();
/** by: whether the shot is known. turn: from the way the horse goes round to the mark, to the left. up: how far above the level of the saddle. */
export interface Aim { turn: number; up: number }
const A = new Float32Array(POSE), TURN = 2 * Math.PI, wrap = (x: number) => x - TURN * Math.round(x / TURN);
/** Which way round he has gone to shoot is settled by where the mark is as he looses. While the horse wheels under him he stays round that way, or he would be thrown from one side to the other the moment the mark goes past its tail. */
export const roundTo = (mark: number) => mark < -2.4 ? mark + TURN : mark;
function sameWay(r: Recording, b: BodyMeta, tick: number, when: number, mark: number) {
  const horse = mountOf(r, b), yaw = (t: number) => pose(r, horse, t, frameAt(r, t), A) ? Math.atan2(2 * (A[3] * A[5] + A[4] * A[6]), 1 - 2 * (A[3] * A[3] + A[4] * A[4])) : 0, went = wrap(yaw(tick) - yaw(when)), then = roundTo(wrap(mark + went)); return mark + TURN * Math.round((then - went - mark) / TURN);
}
/** seat: the frame of the saddle. p: how far the shot has got. */
export function aimOf(r: Recording, b: BodyMeta, tick: number, p: number, seat: Matrix4): Aim | undefined {
  const all = indexOf(r).shotList; let at: Aim | undefined, near = 150, when = tick;
  for (let i = all.length - 1; i >= 0; i--) { const s = all[i], off = p < LOOSE ? s.born - tick : tick - s.born; if (s.born < tick - 150) break; if (s.by !== b.id || off < 0 || off >= near) continue; near = off; V.fromArray(s.vel).transformDirection(M.copy(seat).invert()); at = { turn: Math.atan2(V.x, V.z), up: Math.asin(V.y) }; when = s.born; }
  if (at) at.turn = sameWay(r, b, tick, when, at.turn);
  return at;
}
