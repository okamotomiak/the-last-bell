// Where a horse archer points the bow: the way the arrow really goes, read off the recording and seen from a saddle that pitches and leans.
import { Matrix4, Vector3 } from 'three';
import type { BodyMeta } from '../../sim/tune.ts';
import { indexOf, type Recording } from '../recording.ts';
import { LOOSE } from './shooting.ts';

const V = new Vector3(), M = new Matrix4();
/** by: whether the shot is known. turn: from the way the horse goes round to the mark, to the left. up: how far above the level of the saddle. */
export interface Aim { turn: number; up: number }
/** seat: the frame of the saddle. p: how far the shot has got. */
export function aimOf(r: Recording, b: BodyMeta, tick: number, p: number, seat: Matrix4): Aim | undefined {
  const all = indexOf(r).shotList; let at: Aim | undefined, near = 150;
  for (let i = all.length - 1; i >= 0; i--) { const s = all[i], off = p < LOOSE ? s.born - tick : tick - s.born; if (s.born < tick - 150) break; if (s.by !== b.id || off < 0 || off >= near) continue; near = off; V.fromArray(s.vel).transformDirection(M.copy(seat).invert()); at = { turn: Math.atan2(V.x, V.z), up: Math.asin(V.y) }; }
  return at;
}
