// A crossbow between two shots. After the kick he goes down on one knee behind his standing shield, winds the string back with the
// windlass and lays the next bolt. Being called away or fought with only interrupts it: he goes on where he stopped.
import { ANIM, HZ } from './tune.ts';
import type { Person, Units } from './units.ts';

/** What he is recorded as doing meanwhile. Nobody raises a shield that stands on the ground, so for him this means the winding. */
export const WINDS = ANIM.wall;
/** aim: seconds of a whole shot as it is drawn, of which 55% pass before the bolt leaves. wind: seconds on the knee. kick: how far into the drawn shot he stays up. */
export const SPAN = { aim: 4.2, wind: 5.96, kick: 0.58 };
/** Seconds from one bolt to the next of someone steady and unhurt. */
export const RELOAD = SPAN.aim * SPAN.kick + SPAN.wind;

/** The bolt has left: from here on the bow is slack. */
export function loosed(us: Units, u: Person) { u.mem.wound = 0; u.mem.loosed = us.sim.tick; }
/** Works at the reload for one tick. False when the crossbow is ready to shoot. */
export function reload(us: Units, u: Person): boolean {
  const done = u.mem.wound as number | undefined | null; if (done === undefined || done === null) return false;
  const pace = us.haste(u) / us.sim.T.fireRate, up = 0.55 + (us.sim.tick - (u.mem.loosed as number)) / (SPAN.aim * HZ * pace);
  us.root(u);
  if (up < SPAN.kick) { u.pose = ANIM.shoot; u.poseT = up; return true; }
  const p = done + 1 / (SPAN.wind * HZ * pace * (u.equipment === 'crossbow' ? .75 : 1)); if (p >= 1) { u.mem.wound = null; return false; }
  u.mem.wound = p; u.pose = WINDS; u.poseT = p; return true;
}
