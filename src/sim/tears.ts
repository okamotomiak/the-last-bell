// How a timber comes apart, by what broke it: where the cut falls, and what the two ends it leaves look like.
import type { V3 } from './model.ts';

/** axe: hewn through. bend: torn along the grain. fire: burnt through. crush: beaten to a pulp. */
export type How = 'axe' | 'bend' | 'fire' | 'crush';
export const HOWS = ['axe', 'bend', 'fire', 'crush'] as const;
/** A broken end, and the side of the timber it was struck from: an angle about the grain, in the timber's own frame. */
export interface Tear { how: How; side: number }
/** The broken ends of a timber, the low one first. Null where it is still whole, or where nobody knows. */
export type Ends = [Tear | null, Tear | null];

/** A timber no longer than SHORT does not part at all, and one no longer than LONG only near its middle. */
const SHORT = 0.9, LONG = 1.9;
/** The nearest to an end that a long one parts, as a share of its length, and how far from its middle a shorter one does. */
const END = 0.12, MIDDLE = 0.14;

/** Tells from what the battle says about a break what did it. `standing` is a post on its end: weight on that crushes, where it bends a beam. */
export function howOf(why: string, by: string, buckled: boolean, standing: boolean): How {
  if (/^Burn/.test(why)) return 'fire';
  if (/^(Chopped|Hacked|Undermined)/.test(why)) return 'axe';
  if (buckled || by === 'bending') return 'bend';
  if (/^Crushed under/.test(why)) return standing ? 'crush' : 'bend';
  // a bolt goes in like a wedge and runs along the grain; bare hands and weight only tear
  if (/^(Split|Bent|Broke under|Fell|Went right|Pulled|Jolted)/.test(why)) return 'bend';
  return 'crush';
}

/** Where along the grain it parts, from its middle: where it was hit. Null if it is too short to break.
 * What bends gives way a little to either side of that: `luck`, 0 to 1, says how far. */
export function cutAt(long: number, local: number, how: How, luck: number): number | null {
  if (long <= SHORT) return null;
  const most = long * (long > LONG ? 0.5 - END : MIDDLE), at = local + (how === 'bend' ? (luck - 0.5) * 0.1 * long : 0);
  return Math.max(-most, Math.min(most, at));
}

/** The side it was struck from, from the spot that was hit in the timber's own frame, measured from its middle. Undefined for a spot on the grain itself. */
export function sideOf(spot: V3, ax: 0 | 1 | 2): number | undefined {
  const [x, z] = ax === 1 ? [spot[0], spot[2]] : [spot[1], spot[2]];
  return Math.hypot(x, z) < 0.02 ? undefined : +Math.atan2(z, x).toFixed(2);
}

/** Reads the ends of something out of a save. */
export function readEnds(raw: unknown): Ends | undefined {
  if (!Array.isArray(raw) || raw.length !== 2) return;
  const ends = raw.map(t => t && HOWS.includes(t.how) && Number.isFinite(t.side) && Math.abs(t.side) <= 7 ? { how: t.how as How, side: t.side as number } : null) as Ends;
  return ends[0] || ends[1] ? ends : undefined;
}
