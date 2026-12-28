// Raiders at a wall with two gates side by side, a wooden wall or a stone one. Prints how the way in grows and how fast they get through.
// node --experimental-strip-types --no-warnings tests/widening.lab.ts [gates|posts|stone] [ram|axes|both] [seed] [footmen]
import { D, row } from './designs.ts';
import { run } from './lab.ts';
import { SCENARIOS } from './yards.ts';
import { KINDS, type Blueprint, type Scenario } from '../src/sim/model.ts';
import { timeOf, type Simulation } from '../src/sim/sim.ts';

/** The timber yard, 6.8 m from rock to rock, shut by one wall in front of the bell. */
export function crowded(wall: string, who: string, seed = 1, men = 24): { bp: Blueprint; sc: Scenario } {
  const bp = wall === 'gates' ? D('timber', [['gate', -1.25, -2.4], ['gate', 1.25, -2.4], ['post', -3.1, -2.4], ['post', -2.65, -2.4], ['post', 2.65, -2.4], ['post', 3.1, -2.4]])
    : wall === 'stone' ? D('timber', Array.from({ length: 4 }, () => row('stone', 13, -3.12, 0.52, -2.4, 90)).flat()) : D('timber', row('post', 9, -3.1, 0.775, -2.4));
  const groups: Scenario['groups'] = [{ t: 0, count: Math.min(men, 36) }]; if (men > 36) groups.push({ t: +(process.env.LATE ?? 40), count: men - 36 }); if (who !== 'ram') groups.push({ t: 0, count: 3, type: 'axeman' });
  return { bp: { ...bp, seed }, sc: { ...SCENARIOS.timber, impacts: [], allowed: KINDS, duration: 110, seed: 40 + seed, groups, engines: who === 'axes' ? [] : [{ id: 'ram-1', type: 'ram', x: 0.6, z: 8 }] } };
}
/** Pieces of the wall still in their place. */
export const standing = (s: Simulation) => s.bodies.filter(b => !b.gone && !b.frame && !b.shifted && /^(post|gate|stone)/.test(b.id)).map(b => b.id);

if (process.argv[1]?.endsWith('widening.lab.ts')) {
  const [, , wall = 'gates', who = 'ram', seed = '1', men = '24', quiet] = process.argv, { bp, sc } = crowded(wall, who, +seed, +men); let most = 0, all = 0, k = 0;
  const r = run(bp, sc, { tune: { capture: 999 } }, s => {
    // whoever is through is taken away, so that only the wall holds the others up and not the crowd round the bell
    for (const u of s.units.raiders) if (!u.b.gone && !u.engine && u.z < -3.6) { s.later(() => s.remove(u.b)); if (!u.mem.gone) { u.mem.gone = 1; k++; } }
    if (!most && k >= +men * .75) most = timeOf(s.tick); if (!all && k >= +men * .95) all = timeOf(s.tick); if (quiet || s.tick % 300) return; const e = s.engines.list[0];
    console.log(timeOf(s.tick).toFixed(0).padStart(4), `through ${k}`, `standing ${standing(s).length}`, e?.course ? `ram ${e.course.phase} ${e.course.who} crew ${e.crew.length} at ${s.pos(e.b).map(x => x.toFixed(1))}` : '', s.units.raiders.filter(u => u.mem.job === 'chop').map(u => `${u.id}:${u.mem.piece}`).join(' '));
  });
  if (!quiet) { const why: Record<string, number> = {}; for (const u of r.sim.units.raiders) if (!u.b.gone) why[u.state + " " + u.reason] = (why[u.state + " " + u.reason] ?? 0) + 1; console.log(why); }
  if (!quiet) console.log(r.events.filter(e => /ram|widen/i.test(e.id + e.observed) && e.type !== 'chop').map(e => `${timeOf(e.tick).toFixed(1)} ${e.type} ${e.observed} ${e.inferred ?? ''}`).join('\n'));
  console.log(`${wall} ${who} ${seed}: first breach ${r.events.filter(e => e.type === 'breach').map(e => timeOf(e.tick).toFixed(0))[0] ?? '-'}, three quarters through at ${most ? most.toFixed(0) : 'never'}, nearly all at ${all ? all.toFixed(0) : 'never'}, left standing ${standing(r.sim).length}, ${(r.ms / r.sim.tick).toFixed(2)} ms a tick`);
}
