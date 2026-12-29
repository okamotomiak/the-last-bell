// How a horse goes down that is killed where it stands: its legs give way under it, fore or hind first, it sinks on to them, rolls over on its side and kicks once or twice more.
// All of it hangs on the seconds since it died, so a jump in the replay shows the same. A horse that is killed at a run pitches over instead, and has a clip for that.
import { hash } from '../../sim/math.ts';

const { sin, min, max, PI } = Math, clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, mix = (a: number, b: number, t: number) => a + (b - a) * t, seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
/** Faster than this, metres a second, it pitches over. */
export const RUNS = 1.9;
/** How each joint of a leg is swung, forward is less: standing, on its knees or sitting, folded under it, and slack when it lies. Shoulder, elbow, knee and fetlock; hip, stifle, hock and fetlock. */
const FORE = [[0, 0, 0, 0], [.12, -.4, 1.85, .35], [.6, -1.65, 2.55, .5], [-.12, -.3, .62, .5]], HIND = [[0, 0, 0, 0], [-.4, .5, -.72, .4], [-.85, 1.05, -1.75, .8], [-.12, .1, .1, .55]];
export interface Sinking { /** how far over it is, radians, less than 0 to its left */ roll: number; /** 0 standing on its legs, 1 lying */ lies: number; legs: number[][]; /** how far each leg still stands on its hoof */ stands: number[]; /** how far the legs hang down to the ground from where the body holds them */ hang: number; neck: number; head: number; /** how far the neck hangs to the ground as it lies */ droop: number; tail: number; /** when its ribs are on the ground */ lands: number }
export function sinking(t: number, seed: number): Sinking {
  const h = (n: number) => hash(seed * 997, n), way = h(1) < .5 ? 1 : -1, slow = .92 + .3 * h(2), rump = h(3) < .35, u = t / slow, first = [.03, .5], then = [.27, .8], [f0, f1] = rump ? then : first, [b0, b1] = rump ? first : then;
  const over = .66, lands = over + .58, r = clamp((u - over) / (lands - over), 0, 1), after = t - lands * slow, rocks = after > 0 ? -.13 * sin(min(1, after / .3) * PI) + .04 * sin(clamp((after - .3) / .24, 0, 1) * PI) : 0, lies = seg(u, over + .08, lands + .06), slack = seg(u, over + .26, lands + .2);
  // it reels to the other side before it goes over
  const breath = after > .5 ? .014 * sin((after - .5) * 5.2) * (1 - seg(after, 1.6, 3)) : 0, roll = way * (-.1 * seg(u, .06, .4) * (1 - seg(u, .55, .85)) + 1.52 * r * r * (1.35 - .35 * r) + rocks + breath);
  const kick = after > .15 ? seg(after, .15, .4) * (1 - seg(after, 1.1, 2.4 + h(4))) : 0;
  const stands = [0, 1, 2, 3].map(n => (1 - (n < 2 ? seg(u, f0 + .1, f1) : seg(u, b0 + .1, b1))) * (1 - lies));
  const legs = [0, 1, 2, 3].map(n => { const rows = n < 2 ? FORE : HIND, k = (n % 2 ? -1 : 1), late = .035 * (h(5) < .5 ? k : -k), x = (n < 2 ? seg(u, f0 + late, f1 + late) : seg(u, b0 + late, b1 + late)) * 2, a = min(1, x), b = max(0, x - 1), upper = k === way, beat = kick * sin((after - .15) * 8.5 + n * 2.1 + h(6) * 6) * (upper ? 1 : .45);
    return rows[0].map((_, j) => mix(mix(mix(rows[0][j], rows[1][j], a), rows[2][j], b), rows[3][j] + (upper ? -.12 : .14) * (j === 0 ? 1 : 0) + (h(7 + n) - .5) * .3 * (j < 3 ? 1 : 0), slack) + beat * [.16, .1, -.3, 0][j] * (n < 2 ? 1 : -1)); });
  const lifts = h(12) < .5 ? seg(after, .7, 1.15) * (1 - seg(after, 1.3, 1.75)) : 0, flung = seg(u, 0, .1) * (1 - seg(u, .1, .34)), late = seg(u, lands - .06, lands + .24);
  return { roll, lies, legs, stands, hang: lies * .42, neck: -.45 * flung + mix(.66 * seg(u, .16, .55) + .5 * seg(u, .48, .74), .42, lies), head: .25 * flung - .3 * seg(u, .35, .75) * (1 - lies), droop: mix(-.18 * seg(u, over, lands - .1), .5, late) - .62 * lifts, tail: .75 * seg(u, 0, .4), lands: lands * slow };
}
/** How thick it is round each joint, metres, by the name of the joint: standing on its feet or its belly, and on its side. */
export const thick = (j: string, lies: number) => /^(body|chest|hips)/.test(j) ? mix(j === 'hips' ? .46 : .47, j === 'hips' ? .3 : .34, lies) : /^neck1/.test(j) ? .2 : /^(neck2|head)/.test(j) ? .13 : /^(elbow|stifle)/.test(j) ? .1 : /^(knee|hock)/.test(j) ? .07 : /^fetlock/.test(j) ? mix(.09, .05, lies) : /^hoof/.test(j) ? mix(.12, .05, lies) : /^tail/.test(j) ? .05 : -9;
