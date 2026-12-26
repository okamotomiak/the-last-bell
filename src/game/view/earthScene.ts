// Broken ground, for filming: ?gallery&scene=earth[&land=ice]. From left to right a hole half dug with a sapper in it, one with its gallery run to a wall, one that
// brought the ground down, one a mason has filled, and in front of them where a keg of powder went off, boulders of
// three weights came down and something burnt.
import type { Show } from './show.ts';
import { bodyShape } from '../../sim/roster.ts';
import type { V3 } from '../../sim/model.ts';

export function earthScene(g: Show) {
  const hole = (n: number, x: number, tale: [number, NonNullable<(typeof g.events)[number]['hole']>['step'], number?][]) => {
    const at: V3 = [x, 0, 2.6], to: V3 = [x, 0, -2]; for (const [t, step, dug] of tale) { g.at(t, 'mine', 'sapper-1', at); g.events[g.events.length - 1].hole = { id: `hole-${n}`, step, at, to, ...(dug === undefined ? {} : { dug }) }; }
  };
  hole(1, -5.2, [[0, 'dig'], [.2, 'stroke', .45]]);
  hole(2, -1.8, [[0, 'dig'], [.2, 'stroke', .7], [.5, 'under']]);
  hole(3, 1.8, [[0, 'dig'], [.2, 'stroke', .7], [.5, 'under'], [10.6, 'fall']]);
  hole(4, 5.2, [[0, 'dig'], [.2, 'stroke', .7], [.5, 'under'], [9, 'fill', .5], [10, 'filled']]);
  const { r: wide, hh } = bodyShape('sapper'); g.body('unit', 'sapper', 'raid', [wide, hh, wide], [-5.2, wide + hh, 2.6], 180);
  for (const x of [-3, -2.1, -1.2, -.3]) g.put('stone', x, -2.3);
  for (const [i, [x, r, h]] of ([[-4.4, .24, 5], [-.8, .34, 9], [3.6, .42, 15]] as const).entries()) g.body('boulder', undefined, 'raid', [r, r, r], [x, h, 6.4], 0, (t, a) => {
    const lands = 1 + i * .3, v = Math.sqrt(2 * 9.8 * (h - r)), s = t - lands, falls = v / 9.8, u = Math.max(0, s + falls); a[1] = s < 0 ? h - 4.9 * u * u : r; if (s > 0) a[2] += 1.7 * (1 - Math.exp(-1.6 * s)); });
  g.at(1, 'ignite', 'ember', [7, 0, 6.4], 1); g.at(1, 'blast', 'keg', [-7.4, 0, 6.4], 1);
  return g;
}
