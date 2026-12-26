// The line a crawling golem's fist takes as it grabs somebody and throws him, and the line he goes along in it. By itself, because the battle
// (golemGrip.ts) and the drawing (golemLimbs.ts) both go by it.
import { clamp } from './math.ts';
import type { V3 } from './model.ts';

/** The hand closes on him here, so far along the act. */
export const TOUCH = .56;
/** The act lets go of him here. */
export const FLUNG = .75;
/** One arm grabs and throws while the other stands planted. Where its fist is, in metres: how far along the act, how far out to its own side, how high, how far ahead. It is drawn back wide and low, rakes round along the ground behind him, drags him in, whips him up, across and away, lets go at arm's length, reaches on after him the same way, and only then comes down where it started. The clip Grab was animated along this very line. */
const GRASP = [[0, 1.85, .69, 1.78], [.12, 2.15, .92, 1.6], [.31, 2.45, .74, .8], [.45, 2.05, .68, 2], [TOUCH, .5, .85, 2.72], [.62, .8, 1.05, 2.52], [.66, .95, 1.2, 2.36], [.7, .66, 1.45, 2.45], [FLUNG, .1, 1.8, 2.8], [.8, -.72, 2.1, 3.15], [.86, -.4, 1.95, 2.85], [.96, 1.85, .69, 1.78], [1, 1.85, .69, 1.78]] as const;
/** Where that fist is at one moment of the act, in one curve through all of it. */
export function grasp(u: number): V3 {
  let i = 1; while (i < GRASP.length - 1 && u > GRASP[i][0]) i++; const a = GRASP[i - 1], b = GRASP[i], c = GRASP[Math.max(0, i - 2)], d = GRASP[Math.min(GRASP.length - 1, i + 1)], w = b[0] - a[0], s = clamp((u - a[0]) / w, 0, 1), s2 = s * s, s3 = s2 * s;
  const at = (k: 1 | 2 | 3) => { const m = b[0] === .96 ? k === 2 ? -30 : 0 : (d[k] - a[k]) / (d[0] - a[0]), n = a[0] === .96 || !a[0] ? 0 : (b[k] - c[k]) / (b[0] - c[0]); return (2 * s3 - 3 * s2 + 1) * a[k] + (s3 - 2 * s2 + s) * w * n + (3 * s2 - 2 * s3) * b[k] + (s3 - s2) * w * m; }; // it falls the last stretch and stops dead
  return [at(1), at(2), at(3)];
}
export const ease = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
/** The middle of a man who hangs in that fist, from between the golem's feet, out to the side of the arm that has him, and a little further out while he is swept past its face. */
export const hangs = (u: number): V3 => { const f = grasp(u), k = ease(u, TOUCH, .62) * (1 - ease(u, .67, FLUNG)); return [f[0] - .42 + .2 * k, .87 + .8 * Math.max(0, f[1] - .95), f[2] + .16 * k]; };
/** How much is left of the way he was off that line when the hand closed on him. He is drawn onto it. */
export const astray = (u: number) => 1 - ease(u, TOUCH, .68);
