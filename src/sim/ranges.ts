// How far everybody who shoots can shoot. The people in the yard go by it, and the view draws it.
import type { Career } from './veterans.ts';
import { bonus } from './veterans.ts';

/** Metres for an archer or a crossbowman of the castle on level ground. */
export const REACH = 24, LONGBOW_REACH = 38;
/** The same for raiders, and for whoever shoots from the back of a beast. */
export const SIGHT = 20;
/** Up to four metres more from high up, and a third less in heavy rain. `rise` is how high they stand. */
export const bowReach = (type: string, rise: number, rain: number, career?: Career, equipment?: string) =>
  ((type === 'longbow' ? LONGBOW_REACH + (equipment === 'longbow' ? 5 : 0) : REACH) + (type === 'archer' || type === 'longbow' ? bonus(career, 2) : 0) + Math.min(4, Math.max(0, rise))) * (1 - 0.35 * rain);

/** Aiming error in radians up close, and how much every metre adds: from a post of the castle, from the raiders' side, and from the saddle. */
export const AIM = { post: [0.023, 0.0003], raid: [0.021, 0.001], saddle: [0.03, 0.0012] } as const;
export const aimError = (who: keyof typeof AIM, d: number) => AIM[who][0] + d * AIM[who][1];
