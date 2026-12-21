// Defenders who live through waves get better at their work. One number is kept for each: the waves they have held.
import { isBlade, isBow, type UnitKind } from './model.ts';
export const RANKS = [{ at: 0, name: '' }, { at: 2, name: 'Seasoned' }, { at: 5, name: 'Veteran' }] as const;
export const rankOf = (held = 0) => held >= RANKS[2].at ? 2 : held >= RANKS[1].at ? 1 : 0;
export const rankName = (held?: number) => RANKS[rankOf(held)].name;
/** For a sentence: somebody is now ... */
export const rankWord = (held?: number) => ['', 'seasoned', 'a veteran'][rankOf(held)];
/** How a rank changes a fight: less time between blows or shots, a smaller aiming error, more blows that land. */
export const DRILL = [{ time: 1, spread: 1, hit: 1 }, { time: 0.95, spread: 0.88, hit: 1.08 }, { time: 0.9, spread: 0.76, hit: 1.16 }] as const;
/** How much faster a mason works. */
export const HANDY = [1, 1.25, 1.5] as const;
export const skillOf = (kind: UnitKind) => isBow(kind) ? 'Shoots straighter and faster' : isBlade(kind) ? 'Strikes faster and lands more blows' : kind === 'mason' ? 'Works faster' : '';
/** Read from a save, where anything can stand. */
export const readHeld = (n: unknown, most: number) => Number.isSafeInteger(n) && (n as number) > 0 ? Math.min(n as number, most) : undefined;
