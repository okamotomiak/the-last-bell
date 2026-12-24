import { MathUtils } from 'three';
import type { Exchange } from '../../sim/tune.ts';

const s = MathUtils.smoothstep;
/** Everything it does after a bite that went home takes this much longer than after one that missed, or nobody sees it hold on. */
export const REST = 26, LINGER = REST / 19;
/** Whether a dog still hangs on to its last bite when it is already meant to wind up for the next one at index i. */
export function clings(all: readonly Exchange[], i: number, tick: number) {
  if (all[i].result === 'windup') for (let j = i - 1; j >= 0 && tick - all[j].tick < REST; j--) if (all[j].from === all[i].from && all[j].result !== 'windup') return all[j].result === 'hit' ? all[j] : undefined;
}

// Signed ticks about actual contact. Before impact the recorded strike
// fraction follows changes in cadence. Never infer a hit from a wind-up.
// `leap` is 0 for a dog that already has its opponent in reach: it bites again from where it stands.
export function dogPose(e: Exchange, tick: number, phase: number, gap: number, down = Infinity, leap = 1) {
  const winding = e.result === 'windup';
  const t = winding ? Math.min(0, (phase - .55) * 43) : (tick - e.tick) / (e.result === 'hit' ? LINGER : 1);
  if (tick < e.tick || (winding ? phase <= 0 || phase > .6 : t >= 19)) return;
  const hit = e.result === 'hit';
  const side = (e.from + e.to) % 2 ? 1 : -1;
  const near = (1 - s(gap, 1.08, 1.39)) * (1 - s(tick-down, 0, 5));
  const pulse = (a:number,b:number,c:number) => s(t,a,b) - s(t,b,c);
  const load = pulse(-23,-13,-6);
  const spring = pulse(-13,-6,2) * (.35 + .65 * leap);
  // Long and low: the forelegs reach, the hind legs are left behind and swing in to land.
  const trail = leap * pulse(-11,-5,3);
  const reach = s(t,-11,0) * (1 - s(t,0,10) + (hit ? near * (s(t,0,10)-s(t,11,19)) : 0));
  // The forepaws come up on his thigh with the bite, hang on there for the first tug and drop to the ground again.
  const climb = leap * near * s(t,-9,-2) * (1 - (hit ? s(t,3,7.6) : s(t,0,5)));
  const hold = hit ? near * (1 - s(t,11,15)) : 0;
  // Offset the second tug on successive bites without changing the hit.
  const pull = hold * (pulse(1,7,11) + (e.tick % 2 ? .57 : .32) * pulse(8,12,16));
  const step = hit ? near * pulse(6,13,19) : 0;
  const catchFeet = s(t,-2,3) * reach;
  const settle = hit ? near * pulse(0,8,19) : 0;
  const recoil = hit ? pulse(10,15,19) : pulse(0,6,14);
  // It lets go with a hop: off all four at once while it springs back, and down again.
  const hop = hit ? near * Math.sin(Math.PI * MathUtils.clamp((t - 11) / 8, 0, 1)) : 0;
  const jaw = pulse(-16,-5,1) + (hit ? pulse(11,15,19) : pulse(0,4,9));
  const weight = s(t,-24,-12) * (1-s(t,hit ? 13 : 3,hit ? 19 : 14));
  const twist = side * (.24 * settle - .1 * pull - .13 * recoil);
  const air = MathUtils.clamp((t+11)/14,0,1);
  const lift = 4 * air * (1-air) * (.012 + .083 * leap);
  return { t, side, near, load, spring, trail, leap, reach, climb, hold, pull, step, catchFeet, settle, recoil, jaw, weight, twist, lift, hop };
}

export type DogPose = NonNullable<ReturnType<typeof dogPose>>;
