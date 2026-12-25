// The camera on one soldier: behind him, or through his eyes. It only watches. He goes on doing what he would do anyway.
import type { V3 } from '../../sim/model.ts';
import { clamp } from '../../sim/math.ts';
import { POSE, alive, frameAt, indexOf, pose, type Recording } from '../recording.ts';
import { isDown } from '../story.ts';
import { creature } from './mountRig.ts';
import type { BodyMeta } from '../../sim/tune.ts';

const buf = new Float32Array(POSE);
/** Where somebody is. at: under the feet. yaw: which way they face. */
export interface Star { b: BodyMeta; at: V3; yaw: number; tall: number; down: boolean }
/** Somebody by name, or nothing when they are not in the yard at this tick. */
export function starAt(r: Recording, id: string | null, tick: number): Star | null {
  const k = id ? indexOf(r).liveSlot(id, tick) : undefined, b = k === undefined ? undefined : r.bodies[k]; if (!b || b.kind !== 'unit' || !pose(r, b.slot, tick, frameAt(r, tick), buf)) return null;
  const half = b.dims[0] + b.dims[1], down = isDown(r, b.id, tick), [x, y, z, w] = [buf[3], buf[4], buf[5], buf[6]];
  return { b, at: [buf[0], buf[1] - (down ? b.dims[0] : half), buf[2]], yaw: Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)), tall: half * 2, down };
}
/** People with a neck that their eyes can sit on. The others are seen from in front of the face, and left out of the picture. */
export const headed = (b: BodyMeta) => b.kind === 'unit' && !b.animal && !creature(b.type) && !['warg', 'zombear', 'golem', 'dornak'].includes(b.type ?? '');
const fit = (r: Recording, tick: number) => (b: BodyMeta | undefined): b is BodyMeta => b?.kind === 'unit' && alive(b, tick) && !isDown(r, b.id, tick);
/** Whoever killed them, if that one still stands. */
export function killerOf(r: Recording, id: string, tick: number): string | null {
  const e = r.events.findLast(q => q.type === 'down' && q.id === id && q.tick <= tick), k = e?.other ? indexOf(r).slot.get(e.other) : undefined; let b = k === undefined ? undefined : r.bodies[k];
  if (b && b.kind !== 'unit' && b.parent) b = r.bodies[indexOf(r).slot.get(b.parent) ?? -1]; return fit(r, tick)(b) ? b.id : null;
}
/** The next one along: whoever just killed them, else the next of their own side, round and round. */
export function nextStar(r: Recording, id: string | null, tick: number, back = false, avenge = true): string | null {
  const now = r.bodies[indexOf(r).slot.get(id ?? '') ?? -1]; if (avenge && id && isDown(r, id, tick)) { const by = killerOf(r, id, tick); if (by) return by; }
  const side = now?.side, all = r.bodies.filter(fit(r, tick)), list = all.filter(b => b.side === side && b.type !== 'warhorse' && b.type !== 'bayHorse' && b.type !== 'griffin'), pool = now && list.length ? list : all; if (!pool.length) return null;
  const i = pool.findIndex(b => b.id === id); if (i >= 0) return pool[(i + (back ? pool.length - 1 : 1)) % pool.length].id;
  const p = now && pose(r, now.slot, tick, frameAt(r, tick), buf) ? [buf[0], buf[2]] : null; if (!p) return pool[0].id;
  let best = pool[0], near = Infinity; for (const b of pool) if (pose(r, b.slot, tick, frameAt(r, tick), buf)) { const d = Math.hypot(buf[0] - p[0], buf[2] - p[1]); if (d < near) { near = d; best = b; } } return best.id;
}
/** The nearest enemy more or less ahead, for the eyes to rest on. */
export function facing(r: Recording, s: Star, tick: number): V3 | null {
  const fi = frameAt(r, tick); let best: V3 | null = null, score = 26; for (const b of r.bodies) {
    if (!fit(r, tick)(b) || b.side === s.b.side || !pose(r, b.slot, tick, fi, buf)) continue; const dx = buf[0] - s.at[0], dz = buf[2] - s.at[2], d = Math.hypot(dx, dz), off = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - s.yaw), Math.cos(Math.atan2(dx, dz) - s.yaw)));
    if (off < .8 && d > .4 && d + off * 8 < score) { score = d + off * 8; best = [buf[0], buf[1] + b.dims[1] * .5, buf[2]]; }
  } return best;
}
/** Turns an angle towards another the short way round. */
export const turnTo = (a: number, to: number, k: number) => a + Math.atan2(Math.sin(to - a), Math.cos(to - a)) * clamp(k, 0, 1);
