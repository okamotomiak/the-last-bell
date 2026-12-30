// Visual envelopes only. Their inputs come from recorded simulation ticks,
// so sampling a frame after a seek never depends on the last frame drawn.
import { HZ } from '../../sim/tune.ts';

function rise(x: number) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

export function fireStage(age: number) {
  // A smoking knot, small tongues, then the whole face of the timber.
  return .34 * rise((age / HZ - .42) / .68) + .66 * rise((age / HZ - 1.1) / 1.85);
}

export function bowShock(age: number) {
  const t = age / HZ;
  return t < 0 || t > .64 ? 0 : Math.sin(21 * t) * Math.exp(-6.4 * t) * (1 - rise((t - .38) / .26));
}

// Along the ladder each limb holds a rung for the first half of a stride,
// then eases to the next one on its side. Units are metres along the rail.
export function rungOffset(distance: number, pitch: number, left: boolean) {
  const phase = (distance / pitch - .5) / 2 + .25 + (left ? .5 : 0);
  const t = phase - Math.floor(phase);
  return (.25 - t + rise(2 * t - 1)) * 2 * pitch;
}

/** From the boots to the hands along a ladder, in metres. */
const APART = 1.13;
/** The same for somebody in plate: hands and boots take turns, and each has hold for three quarters of a stride. */
export function heavyRung(distance: number, pitch: number, left: boolean, hand: boolean) {
  const e = APART / pitch + .5, turn = (e - Math.round(e)) * (hand ? .7 : -.3), from = (left ? .75 : -.25) + turn, phase = (distance / pitch - from) / 2, n = Math.floor(phase);
  return (2 * n + (left ? 1.5 : .5) + 2 * rise((phase - n - .75) * 4)) * pitch - distance;
}

export function heaveAt(tick: number, seed = .5) {
  return .5 - .5 * Math.cos(tick / HZ * 5.8 + (seed - .5) * .65);
}

/** Recess only the newly exposed ends. Fixed ends still meet their joints. */
export function cutInset(length: number, width: number, age: number) {
  const burst = 1 - rise((age / HZ - .13) / .58);
  return Math.min(length * .19, (.055 + .13 * burst) * Math.min(1, width / .26));
}

/** Playback trails the recording by this many ticks, so a break this close is already known and can be shown coming. */
export const LEAD = 18;
/** 0 to 1 as a timber about to give way bows under its load. */
export const groan = (until: number) => until <= 0 || until > LEAD ? 0 : (1 - until / LEAD) ** 2;
/** Playback speed around a big fall: slow from the first groan until the pieces are falling, then back up. */
export function slowAt(falls: readonly number[], tick: number) {
  for (let i = falls.length - 1; i >= 0; i--) {
    const d = tick - falls[i];
    if (d >= -LEAD && d < 48) return .3 + .7 * Math.max(rise((-d - LEAD + 5) / 5), rise((d - 16) / 32));
    if (d >= 48) break;
  }
  return 1;
}

/** A simulation notification, never a look ahead in the replay. */
export const strainPulse = (age: number) => age < 0 || age > .44 * HZ ? 0 : Math.sin(Math.PI * age / (.44 * HZ)) ** 2;
