// How the reinforcements hold themselves: poses that nobody else in the game has. Each is worked out from the recorded act and the
// moment in it, so a jump in the replay shows the same. setPose calls this once the ordinary pose is laid out.
import { ANIM } from '../../sim/tune.ts';
import { J, HY, TP, TR, TY, HP, RH, RK, LH, LK, HW, GX, GY, GZ, GP, GW, GO, GR, GL, GE, ST } from './people.ts';

const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, mix = (a: number, b: number, t: number) => a + (b - a) * t;
const seg = (p: number, a: number, b: number) => { const x = clamp((p - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const grip = (x: number, y: number, z: number, pitch: number, yaw = 0, roll = 0, r = 1, l = 1) => { J[GX] = x; J[GY] = y; J[GZ] = z; J[GP] = pitch; J[GW] = yaw; J[GO] = roll; J[GR] = r; J[GL] = l; };

/** Upright on the march; levelled low in the first rank and over the shoulder of the man in front in the second; the thrust comes from the hips. */
function pike(code: number, p: number, gait: number, amp: number, time: number, seed: number) {
  const st = Math.sin(gait) * amp, br = Math.sin(time * 1.6 + seed * 20), rear = code === ANIM.roof;
  if (code !== ANIM.wall && !rear) {
    if (code === ANIM.strike) { // somebody is past the point: he shoves them off with the shaft held across
      const wind = seg(p, 0, .4) * (1 - seg(p, .44, .56)), hit = seg(p, .44, .56) * (1 - seg(p, .68, .98));
      J[TP] = .06 - .12 * wind + .3 * hit; J[TY] = -.3 * wind + .35 * hit; J[LH] = -.3 - .35 * hit; J[LK] = .3 + .35 * hit; J[RH] = .15 + .2 * hit; J[RK] = .15; J[HP] = -.05;
      return grip(-.05, 1.12 + .08 * wind - .04 * hit, .3 - .06 * wind + .22 * hit, -1.12 + .25 * hit, .5 - .3 * hit);
    }
    if (code === ANIM.move || code === ANIM.shield || code === ANIM.cower) grip(-.17, 1.13 + J[HY] * .6 + .006 * br, .26 + .02 * st, -1.5 + .035 * st + .012 * br, .1);
    return;
  }
  const down = seg(p, 0, .36), u = p > .5 ? (p - .5) * 2 : 0, back = seg(u, .04, .42) * (1 - seg(u, .46, .57)), out = seg(u, .46, .56) * (1 - seg(u, .66, .98));
  const low = rear ? .35 : 1, lunge = out * (rear ? .6 : 1), own = (seed * 37 % 1 - .5) * down;
  J[TP] = mix(.05, rear ? .1 : .3, down) - .08 * back + .13 * lunge; J[TY] = mix(0, -.42, down) - .12 * back + .3 * lunge; J[TR] = 0; J[ST] = 0;
  J[HW] = .36 * down + .1 * back - .24 * lunge; J[HP] = -.03 - (rear ? .02 : .16) * down;
  // the rear boot is planted and turned out, the weight sinks between the feet
  J[LH] = mix(-.05, -.42 - .32 * low, down) - .16 * lunge; J[LK] = mix(.1, .42 + .5 * low, down) + .12 * lunge; J[RH] = mix(.03, .34 + .1 * low, down) + .12 * lunge; J[RK] = mix(.08, .16 + .34 * low, down) - .18 * lunge; J[HY] = -.03 * down - .05 * low * down;
  const y = rear ? 1.47 : 1.0, z = rear ? .16 : .2;
  grip(mix(-.17, rear ? -.27 : -.2, down), mix(1.13, y, down) + .007 * br * down + .02 * own, mix(.26, z, down) - .17 * back + .33 * lunge, mix(-1.5, (rear ? .035 : -.075) + .03 * own, down) + .02 * back, mix(.1, .035, down)); J[GE] = rear ? .3 * down : 0;
}
export function special(type: string, code: number, p: number, gait: number, amp: number, time: number, seed: number) {
  if (type === 'pikeman') pike(code, p, gait, amp, time, seed);
}
