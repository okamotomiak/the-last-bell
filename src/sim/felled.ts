// A troll or a siege giant is as heavy as several men, and when he goes over he comes down on whoever stands there. Those under him are
// crushed and thrown aside, those next to him are jostled out of their place, and a wall of pikes has a hole in it until they are back.
// He falls the way the physics tips him, so it can be away from them.
import { knock, standing, vast } from './golem.ts';
import { rot } from './math.ts';
import type { V3 } from './model.ts';
import { brawny } from './roster.ts';
import type { Person, Units } from './units.ts';

/** How far to either side of his middle he crushes, how much farther he only jostles, and how much of him, from the soles up, is only shins. */
export const WIDTH = { siegeGiant: 1.15, troll: 1, pitLord: 1.05, infernalGolem: 1.5 } as Record<string, number>, JOSTLE = .9;
const SHINS = .5, /** steeper than this he is still on his way */ LANDS = .3;

/** Shoves somebody who stays on his feet out of his place. A pike has to be set anew, which takes its owner a moment. near is 1 right beside it, 0 where it is hardly felt. */
export function jostle(us: Units, by: Person, o: Person, out: V3, near: number) { o.mem.set = undefined; us.push(o, out, .8 + 2.4 * near, by.id); }

/** Runs while he is off his feet, alive or dead. Counts once for every fall that began upright. */
export function fells(us: Units, u: Person) {
  if (!WIDTH[u.type] || u.mem.felled === 2) return;
  const S = us.sim, up = rot(S.rotation(u.b), [0, 1, 0]);
  if (up[1] > .7) { u.mem.felled = 1; return; }
  if (u.mem.felled !== 1 || up[1] > LANDS) return;
  u.mem.felled = 2;
  const long = u.hh + u.r, flat = Math.hypot(up[0], up[2]) || 1, x = up[0] / flat, z = up[2] / flat, wide = WIDTH[u.type], c = us.at(u), under: Person[] = [];
  for (const o of [...us.list]) {
    if (o === u || brawny(o.type) || o.type === 'infernalGolem' || vast(o) || !standing(o) || o.mem.prey === u.id && o.b.animal || us.packs.busy(o) || us.duels.busy(o) || us.skies.busy(o) || us.bears.held(o)) continue;
    const dx = o.x - c[0], dz = o.z - c[2], f = dx * x + dz * z, a = dx * z - dz * x, off = Math.max(0, Math.abs(a) - wide, f - long, SHINS - long - f), foe = o.side !== u.side;
    if (off > JOSTLE || Math.abs(us.feet(o) - (c[1] + f / flat * up[1] - u.r)) > 1.2) continue;
    const s = a < 0 ? -1 : 1, out: V3 = [z * s + x * .5, 0, -x * s + z * .5];
    if (off > 0) { if (foe) jostle(us, u, o, out, 1 - off / JOSTLE); continue; }
    under.push(o);
    // his own side only takes a tumble, as under a golem
    knock(us, u, o, out[0], out[2], 2.4, 1.2, foe ? Math.abs(a) < wide * .55 ? 2 : 1 : 0, `Crushed under ${us.name(u)}`, `Knocked down as ${us.name(u)} fell on them`);
  }
  if (under.length) S.emit('slam', u.id, `${us.name(u)} came down on ${under.length === 1 ? us.name(under[0]) : `${under.length} people`}`, [c[0] + x * .8, us.feet(under[0]), c[2] + z * .8], { power: .45 });
}
