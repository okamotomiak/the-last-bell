// Who in plate goes down how, and whether somebody throws and finishes him: plateFinish.ts draws it. Kept apart from that because the sounds and the dust want to know as well.
import { hash } from '../../sim/math.ts';
import { isKnight } from '../../sim/model.ts';
import { ANIM, type BodyMeta } from '../../sim/tune.ts';
import { POSE, frameAt, indexOf, pose, since, type Recording } from '../recording.ts';
import { BLADE_SCALE } from './rocks.ts';
import { shotOf } from './shot.ts';

/** Who is in plate from head to foot. */
export const HEAVY = new Set(['knight', 'blackKnight', 'captain']);
/** Ticks after the blow: his back strikes the ground, the point goes in, the winner lets go of all this, and the last of it is over. */
export const STRIKES = 31, STABS = 63; export const LETS = 96, LAST = 260;
/** How much longer it takes somebody whom nobody throws. */
export const SLOW = 1.22, /** ticks ahead that are known live as well */ AHEAD = 12, BLADE = 1.17, /** where the neck of the one on the ground is, from his heels */ NECK = 1.5, /** and how far beside him the other one kneels, and how far up */ BESIDE = .46, KNEELS = .6;
export interface Fell { down: number; /** where he stood, on what, which way he goes over and which way he faced */ x: number; z: number; way: number; face: number; K: number; /** who throws him, how far off that one stood, ahead and to the side, and on which side he kneels */ by: number; from: [number, number]; side: number; throws: boolean; /** the point going in has been put down to be heard */ rings?: true }
const known = new WeakMap<Recording, Map<string, Fell | null>>(), A = new Float32Array(POSE), B = new Float32Array(POSE);
const up = (a: ArrayLike<number>) => 1 - 2 * (a[3] * a[3] + a[5] * a[5]);
/** The size somebody is drawn at. */
export const sizeOf = (b: BodyMeta) => (b.dims[0] + b.dims[1]) * 2 / 1.74 * ((BLADE_SCALE as Record<string, number>)[b.type === 'blackKnight' ? 'knight' : b.type ?? ''] ?? 1);

/** How this one in plate goes down, if a blade cut him down on open ground with room behind him. */
export function felledOf(r: Recording, b: BodyMeta): Fell | undefined {
  if (!HEAVY.has(b.type ?? '') || b.slot < 0) return; const ix = indexOf(r), down = ix.down.get(b.id); if (down === undefined) return;
  let all = known.get(r); if (!all) known.set(r, all = new Map()); const had = all.get(b.id); if (had !== undefined && (!had || had.down === down)) return had ?? undefined;
  const shot = shotOf(r, b.id), w = ix.wounds.get(b.id)?.findLast(w => w.last), by = w && ix.slot.get(w.by); if (!shot?.over || shot.heads === undefined || w?.how !== 'cut' || by === undefined || !pose(r, by, down, frameAt(r, down), A)) { all.set(b.id, null); return; }
  const way = shot.heads, s = Math.sin(way), c = Math.cos(way), dx = A[0] - shot.x!, dz = A[2] - shot.z!, a = dx * s + dz * c, l = dx * c - dz * s, k: Fell = { down, x: shot.x!, z: shot.z!, way, face: shot.faces!, K: sizeOf(b), by, from: [a, l], side: Math.abs(l) > .1 ? Math.sign(l) : hash(b.slot * 31 + down, 7) < .5 ? -1 : 1, throws: false }; all.set(b.id, k);
  // Only another one in plate, on his feet and right before him, with nobody else to fight and nobody lying where he has to kneel.
  const foe = r.bodies[by], code = Math.floor(A[8] + 1e-3); if (!isKnight(foe.type) || a > -.45 || a < -1.45 || Math.abs(l) > .5 || up(A) < .95 || code !== ANIM.move && code !== ANIM.strike || (ix.down.get(foe.id) ?? Infinity) <= down) return k;
  const free = [true, true], y = A[1], ax = A[0], az = A[2];
  for (const o of r.bodies) { if (!o?.type || o.kind !== 'unit' || o.slot < 0 || o.slot === by || o.slot === b.slot || o.born > down || o.died <= down || !pose(r, o.slot, down, frameAt(r, down), B) || Math.abs(B[1] - y) > 2) continue;
    const dead = (ix.down.get(o.id) ?? Infinity) <= down; if (!dead && o.side !== foe.side && Math.hypot(B[0] - ax, B[2] - az) < 4.5) return k;
    for (const [i, side] of [1, -1].entries()) if (Math.hypot(B[0] - k.x - s * KNEELS - c * side * BESIDE, B[2] - k.z - c * KNEELS + s * side * BESIDE) < (dead ? 1.05 : .6)) free[i] = false; }
  if (!free[k.side > 0 ? 0 : 1]) k.side = -k.side; k.throws = free[k.side > 0 ? 0 : 1]; return k;
}
/** From when on the winner goes back to what the battle has him do: at his leisure, or as soon as that cannot wait. */
export function leavesAt(r: Recording, k: Fell, tick: number) {
  const ix = indexOf(r), me = r.bodies[k.by], end = Math.min(tick + AHEAD, k.down + LETS); let from = k.down + LETS; const give = (t: number) => { from = Math.min(from, Math.max(k.down + 8, t - AHEAD)); };
  const dies = ix.down.get(me.id); if (dies !== undefined && dies <= end) give(dies);
  for (let i = since(ix.exchanges, k.down + 3); i < ix.exchanges.length && ix.exchanges[i].tick <= end; i++) { const e = ix.exchanges[i]; if (e.from === k.by && e.result === 'windup' || e.to === k.by) { give(e.tick); break; } }
  for (let i = frameAt(r, k.down + 3); i < r.frames.length && r.frames[i].tick <= end; i++) { const t = r.frames[i].tick; if (t <= k.down) continue; if (!pose(r, k.by, t, i, B)) break; const code = Math.floor(B[8] + 1e-3);
    if (code !== ANIM.move && (code !== ANIM.strike || t > k.down + 40) || up(B) < .9 || Math.hypot(B[0] - k.x, B[2] - k.z) > 3.2) { give(t); break; } }
  return from;
}

/** The tick his back strikes the ground. */
export const landsAt = (r: Recording, k: Fell) => k.down + Math.round(STRIKES * (k.throws ? 1 : SLOW));

