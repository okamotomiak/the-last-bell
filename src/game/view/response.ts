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

export function heaveAt(tick: number, seed = .5) {
  return .5 - .5 * Math.cos(tick / HZ * 5.8 + (seed - .5) * .65);
}
