// The dead by themselves, for filming: ?gallery&scene=fighters&only=zombie-<what>. Made up by hand, like the rest of the gallery.
// what: idle (several stand about), crowd (several come on at a walk), file (the same, one behind the other), rush (at a run), hit (one is struck and struck again), hurt (one without each arm and leg, one shot and one cut about the head) or die (one is cut down from the front, and one from behind).
import type { Anim, Show } from './show.ts';
import { tip } from './show.ts';
import { ANIM, HZ, tickOf, type Exchange } from '../../sim/tune.ts';
import { bodyShape } from '../../sim/roster.ts';

/** Goes over on his back or his face from time t on, as the battle tips the dead. */
const falls = (at: number, lean: number, drop: number): Anim => (t, a) => { const s = Math.max(0, t - at), u = Math.min(1, .037 * (Math.exp(2.41 * s) - 1)); if (s > 0) { tip(a, [1, 0, 0], lean * u); a[1] -= drop * (1 - Math.cos(lean * u)); a[8] = ANIM.down; a[9] = 0; } };

export function zombieScene(g: Show, what: string): boolean {
  const { r, hh } = bodyShape('zombie'), y = r + hh, put = (x: number, z: number, yaw: number, f?: Anim) => g.body('unit', 'zombie', 'raid', [r, hh, r], [x, y, z], yaw, f);
  const goes = (v: number): Anim => (t, a) => { a[2] += Math.max(0, t + 1) * v; };
  if (what === 'idle') for (let i = 0; i < 5; i++) put((i - 2) * 1.3, i % 2 * .9, 0);
  else if (what === 'crowd' || what === 'rush') for (let i = 0; i < 6; i++) put((i - 2.5) * 1.25, -5 + (i * 5 % 3) * .8, 0, goes(what === 'rush' ? 2.7 : .85));
  else if (what === 'file') for (let i = 0; i < 6; i++) put(0, -9 + i * 1.7, 0, goes(.85));
  else if (what === 'hit') {
    const first = 1, every = 80, by = g.extra.length; put(0, 0, 0); g.man('guard', 'home', 0, 1.15, 180, (t, a) => { const u = (t - first) * HZ / every; if (u > 0 && u < 4 && u % 1 < .7) a[8] = ANIM.strike + Math.min(.999, u % 1 / .7); });
    const still = g.make().bodies.length - g.extra.length, say = (t: number, result: Exchange['result']) => g.blows.push({ tick: tickOf(t), from: still + by + 1, to: still + by, bash: false, result, pos: [0, 1.2, .5] });
    for (let i = 0; i < 4; i++) { say(first + i * every / HZ, 'windup'); say(first + (i + .55 * .7) * every / HZ, 'hit'); }
  } else if (what === 'die') for (const [x, lean, yaw] of [[-1.1, 1.5, Math.PI], [1.1, -1.5, 0]] as const) { const id = put(x, 0, 0, falls(1, lean, hh)); g.wound(1, id, 'body', 'cut', { last: true, yaw }); g.at(1, 'down', id, [x, y, 0]); }
  else if (what === 'hurt') for (const [i, part] of (['armR', 'armL', 'legR', 'legL', 'body', 'head'] as const).entries()) { const id = put((i - 2.5) * 1.25, -3, 0, goes(i < 4 && i > 1 ? .5 : 1)); g.wound(.5, id, part, i === 4 ? 'arrow' : 'cut', i < 4 ? { off: true } : {}); }
  else return false;
  return true;
}
