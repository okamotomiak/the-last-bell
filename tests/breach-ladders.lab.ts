// A wall that is already open in one place, and raiders with ladders. Prints how fast a crowd gets in, and which way.
// node --experimental-strip-types --no-warnings tests/breach-ladders.lab.ts [posts|stone] [ladder carriers] [seed] [footmen] [quiet]
import { D, row } from './designs.ts';
import { run } from './lab.ts';
import { SCENARIOS } from './yards.ts';
import { KINDS, UNIT_KINDS, type Blueprint, type Scenario } from '../src/sim/model.ts';
import { timeOf } from '../src/sim/sim.ts';

/** The timber yard, 6.8 m from rock to rock, shut by one wall with a hole in it, HOLE metres from post to post. */
export function open(wall: string, carriers: number, seed = 1, men = 40, hole = +(process.env.HOLE ?? 1.7)): { bp: Blueprint; sc: Scenario } {
  const bp = wall === 'stone' ? D('timber', Array.from({ length: 4 }, () => row('stone', 13, -3.12, 0.52, -2.4, 90)).flat().filter(p => Math.abs(p[1] as number) > hole / 2)) : D('timber', row('post', 15, -3.15, 0.45, -2.4).filter(p => Math.abs(p[1] as number) > hole / 2));
  // GUARDS hold the hole from inside
  const held = +(process.env.GUARDS ?? 0); for (let i = 0; i < held; i++) bp.units.push({ id: `guard-${i + 1}`, kind: 'guard', x: (i % 4 - 1.5) * 0.7, y: 0, z: -3.3 - Math.floor(i / 4) * 0.7, yaw: 0 });
  const groups: Scenario['groups'] = [{ t: 0, count: men }]; if (carriers) groups.push({ t: 0, count: carriers, type: 'ladder' });
  return { bp: { ...bp, seed }, sc: { ...SCENARIOS.timber, impacts: [], allowed: KINDS, units: UNIT_KINDS, duration: 90, seed: 40 + seed, groups, engines: [] } };
}

if (process.argv[1]?.endsWith('breach-ladders.lab.ts')) {
  const [, , wall = 'posts', carriers = '4', seed = '1', men = '40', quiet] = process.argv, { bp, sc } = open(wall, +carriers, +seed, +men), all = +men + +carriers; let k = 0, half = 0, most = 0, last = 0; const over = new Set<string>();
  const r = run(bp, sc, { tune: { capture: 999 } }, s => {
    for (const u of s.units.raiders) { if (u.climb) over.add(u.id); if (!u.b.gone && u.z < -4.2 && !u.climb) { s.later(() => s.remove(u.b)); if (!u.mem.gone) { u.mem.gone = 1; k++; } } }
    const t = timeOf(s.tick); if (!half && k >= all * .5) half = t; if (!most && k >= all * .75) most = t; if (!last && k >= all * .95) last = t;
    if (!quiet && s.tick % 180 === 0) console.log(t.toFixed(0).padStart(4), `through ${k}`, `gap ${s.units.war.widening.gap ? 'crowded' : '-'}`, s.units.ladders.list.map(l => `${l.id} ${l.state} ${s.nav.links.find(k => k.id === l.id)?.queue ?? ''}`).join(', '));
  });
  if (!quiet) console.log(r.events.filter(e => /ladder/.test(e.type)).map(e => `${timeOf(e.tick).toFixed(1)} ${e.observed} ${e.inferred ?? ''}`).join('\n'));
  console.log(`${wall} ${carriers} carriers ${seed}: half through at ${half.toFixed(0)}, three quarters ${most.toFixed(0)}, nearly all ${last.toFixed(0)}, over a ladder ${over.size} of ${all}, guards left ${r.sim.units.list.filter(u => u.side === 'home' && !u.b.gone && u.hp > 0 && u.state !== 'down').length}, ladders up ${r.events.filter(e => e.type === 'ladder-up').length}, ${(r.ms / r.sim.tick).toFixed(2)} ms a tick`);
}
