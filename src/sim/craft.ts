// The numbers of the dwarven mountain mage that the pictures, the panels and the guide read as well. What he does with them is in mountain.ts.
import { ANIM, HZ, type SimEvent } from './tune.ts';

/** Kilos and metres a second of the rock he throws, and how far from him it may come down. */
export const ROCK = { mass: 30, speed: 15, near: 3.8, reach: 18, /** metres it strays, at his feet and for each metre it flies */ stray: .12, strayFar: .024, /** seconds between two throws at the least */ rest: 1 } as const;
/** His strength: what each move takes, and how it comes back once he has rested for `pause` seconds. */
export const MIGHT = { full: 100, pause: 1.5, perSecond: 7, heave: 18, stop: 26, /** each second */ hold: 6, hurl: 12, aside: 22, /** kept for stones while an engine of theirs can still throw one */ keep: 44, /** all the pieces a siege giant throws at once */ ward: 22, /** at this he is worn out, and until that he rests */ worn: 14, again: 34 } as const;
/** Fallen stones he picks up: from how far, how heavy at the most for one and for two, and from what weight on he calls another mage to help him. */
export const FALLEN = { /** up to so many kilos it is thrown like any rock of his, without raising it first, if it lies so near */ light: 45, small: 7, near: 2.8, reach: 5, least: 25, one: 340, two: 680, heavy: 200 } as const;
/** What it takes out of them to raise a stone of so many kilos, all of them together. */
export const toRaise = (kg: number) => Math.round(2 + kg / 14);
/** What he shows, and how many ticks each move takes. The rock leaves, and the stone is caught, at `HIT` of the move, as in his clips. */
export const CRAFT = { heave: ANIM.crank, catch: ANIM.leap, hold: ANIM.wall, hurl: ANIM.sweep, lower: ANIM.work, aside: ANIM.roof, tired: ANIM.pull } as const;
export const CRAFTS = { heave: 108, catch: 42, hold: 72, hurl: 78, lower: 90, aside: 60, /** a fallen stone comes up */ raise: 56, /** broken stone is stopped and let down */ ward: 110 } as const, HIT = .55;
/** Ticks into a throw at which the rock breaks out of the ground, and at which he sends it off. */
export const RISES = 27, PUNCH = Math.round(CRAFTS.heave * HIT);
/** What is left of his strength so many ticks after a move left him with `left`. */
export const rested = (left: number, ticks: number) => Math.min(MIGHT.full, left + MIGHT.perSecond * Math.max(0, ticks / HZ - MIGHT.pause));
/** The same from a recording. Pass only events at or before the playhead. */
export function mightAt(events: readonly SimEvent[], id: string, tick: number) { const e = events.findLast(e => e.tick <= tick && e.id === id && e.might !== undefined); return e ? rested(e.might!, tick - e.tick) : MIGHT.full; }
