// The reinforcements by themselves, for filming: ?gallery&scene=units&only=pikes|pikemarch. Made up by hand, like the rest of the gallery.
import type { Show, Anim } from './show.ts';
import { tip } from './show.ts';
import { ANIM } from '../../sim/tune.ts';

const clamp = (x: number) => Math.max(0, Math.min(.999, x));
/** Down to the ground on his back or face from time t on. */
const fall = (at: number, lean = -1.5): Anim => (t, a) => { const s = Math.max(0, t - at), u = Math.min(1, s * s * 2.6 + s * .8); if (s > 0) { tip(a, [1, 0, 0], lean * u); a[1] -= .6 * u; a[8] = ANIM.down; a[9] = 0; } };

export function reinforceScene(g: Show, only: string) {
  if (only === 'pikes' || only === 'pikemarch') {
    const spots = [[-.45, 0], [.45, 0], [-.45, -.95], [.45, -.95]];
    spots.forEach(([x, z], i) => { const rear = i > 1; g.man('pikeman', 'home', x, z, 0, (t, a) => {
      const walk = Math.min(0, t - 2) * 1.3; a[2] += walk; if (t < 2) { a[8] = ANIM.move; return; }
      const s = t - 2 - i * .06, set = clamp(s / .67) * .49, blow = (s - 2 - i * .35) / 1.3, u = blow > 0 && s < 9 ? blow % 1 : -1;
      a[8] = (rear ? ANIM.roof : ANIM.wall) + (u >= 0 ? .5 + u * .4995 : Math.max(0, set));
    }); });
    if (only === 'pikes') { const id = g.body('unit', 'warg', 'raid', [.25, .32, .25], [0, .57, 14], 180, (t, a) => { const s = Math.max(0, t - 4), run = Math.min(s * 5.2, 9.2); a[2] -= run; const j = Math.max(0, Math.min(1, (run - 7.2) / 2)); a[1] += Math.sin(j * Math.PI) * .7; if (run >= 9.2) fall(4 + 9.2 / 5.2, .001)(t, a); }); g.wound(4 + 9.2 / 5.2, id, 'body', 'cut', { last: true }); g.at(4 + 9.2 / 5.2, 'down', id, [0, .5, 4.8]); }
  }
  return g;
}
