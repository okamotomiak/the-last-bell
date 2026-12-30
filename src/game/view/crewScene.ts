// Every siege engine with its crew at the pace of a real battle, for filming: ?gallery&scene=crew&only=<engine>[-<who works it>[-<degrees it shoots to the left>]], several with commas between.
// Made up by hand, like the rest of the gallery: the winding, the shots and the seats are those of engines.ts and engine-throw.ts.
import type { Anim, Show } from './show.ts';
import { ENGINE, HZ, tickOf, type EngineType } from './types.ts';
import { ANIM, SEATS } from '../../sim/tune.ts';
import { KIT } from '../../sim/engine-throw.ts';
import { towerBuild, isTower } from '../../sim/belfry.ts';
import { bodyShape } from '../../sim/roster.ts';
import { FAN } from '../../sim/volley.ts';
import { HANDS, type RaiderType, type UnitKind, type V3 } from '../../sim/model.ts';

// A siege tower can have its number of storeys after its name, tower4 or bastion6. The giants of the stone one count as its crew.

/** Seconds one ram blow takes, and how long an engine stands loaded before it throws. */
const BLOW = 2, WAIT = .7;
export function crewScene(g: Show, only: string) {
  only.split(',').forEach((one, i, all) => {
    const [kind, who, aside = 0] = one.split('-'), way = +aside * Math.PI / 180, home = kind.startsWith('home'), type = (home ? kind.slice(4) : kind).replace(/\d$/, '') as EngineType, storeys = Number(/\d$/.exec(kind)?.[0]) || undefined, build = isTower(type) ? towerBuild(type, storeys) : undefined, side = home || type === 'mangonel' ? 'home' : 'raid', x = (i - (all.length - 1) / 2) * 5, z = 2;
    const push = type === 'ram' || !!build, cad = push ? BLOW : KIT[type]!.cad, T = cad + (push ? 0 : WAIT), first = 1.5, kills: number[] = [];
    // A cart rolls up for four seconds. The ram then strikes, and the tower stands.
    const roll = (t: number) => push ? -3 + Math.min(3, Math.max(0, t) * .75) : 0;
    const id = g.engine(type, side, x, z, 0, (t, a) => {
      a[2] += roll(t);
      if (push) { a[8] = type === 'ram' && t > 4 ? ((t - 4) / BLOW) % 1 : 0; return; }
      const u = t < first ? cad : (t - first) % T; a[8] = Math.min(1, u / cad) * .999;
    }, storeys);
    if (type === 'ram') for (let t = 4 + BLOW; t < 26; t += BLOW) g.at(t, 'chop', id, [x, 1, z + 2], 1500, 'gate-1');
    if (!push) for (let t = first; t < 40; t += T) kills.push(t);
    if (way) for (const t of [-1, ...kills]) g.aims.push({ tick: Math.max(0, tickOf(t)), id, fireAt: tickOf(t + T), from: [x, 1, z], target: [x + Math.sin(way) * 40, 0, z + Math.cos(way) * 40], flight: 1, side });
    for (const t of kills) {
      if (type === 'volley') { g.at(t, side === 'home' ? 'fired' : 'impact', id, [x, 1.6, z], FAN.bows); continue; }
      const bolt = type === 'ballista', from: V3 = [x, bolt ? 1 : type === 'trebuchet' ? 5.5 : 2.4, z + .6], far = bolt ? 34 : 11, v: V3 = [Math.sin(way) * far, bolt ? 2 : 11, Math.cos(way) * far], born = tickOf(t);
      const shot = g.body(bolt ? 'bolt' : 'boulder', undefined, side, bolt ? [.05, 1.3, .05] : [.24, .24, .24], from, 0, (now, a) => { const s = Math.max(0, now - t); a[0] = from[0] + v[0] * s; a[1] = from[1] + v[1] * s - 4.9 * s * s; a[2] = from[2] + v[2] * s; if (bolt) { a[3] = Math.SQRT1_2; a[6] = Math.SQRT1_2; } }, { parent: id, born, died: born + 100 });
      g.at(t, side === 'home' ? 'fired' : 'impact', id, from, 100, shot);
    }
    (build?.spots ?? SEATS(type, side).slice(0, HANDS[type])).forEach((s, k) => {
      const face = push ? 0 : Math.atan2(-s[0], -s[2]) * 180 / Math.PI, work: Anim = (t, a) => { a[2] += roll(t); a[8] = (push ? ANIM.push : ANIM.crank) + Math.max(0, t * HZ % 80) / 80 * .99; };
      if (type === 'bastion') { const { r, hh: h } = bodyShape('siegeGiant'); const m = g.body('unit', 'siegeGiant', side, [r, h, r], [x + s[0], r + h, z + s[2]], 0, work); g.notes.push({ tick: 0, id: m, state: 'push', reason: 'Pushing', route: null }); return; }
      const m = g.man((who || (side === 'home' ? 'footman' : 'crew')) as RaiderType | UnitKind, side, x + s[0], z + s[2], face, work);
      g.notes.push({ tick: 0, id: m, state: push ? 'push' : 'crew', reason: `${push ? 'Pushing' : 'Working'} the ${ENGINE[type].name.toLowerCase()}`, route: null });
    });
  });
  return g;
}
