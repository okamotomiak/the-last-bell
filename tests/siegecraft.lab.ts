// What the raiders' engines throw at, shot by shot, and how a castle fares under them.
// node --experimental-strip-types --no-warnings tests/siegecraft.lab.ts [narrows|lantern] [plan] [seeds 1,2,3]
// @ts-nocheck
import { run } from './lab.ts';
import { CASTLES } from '../src/sim/challenges/castles.ts';
import { CASTLE_PLANS } from './castle.answers.ts';
import { timeOf } from '../src/sim/sim.ts';

const [, , id = 'narrows', name = 'best', seeds = '1,2,3'] = process.argv, p = CASTLE_PLANS[id][name];
for (const seed of seeds.split(',').map(Number)) {
  const r = run({ ...p.bp, seed }, CASTLES[id], { script: p.script }), shots = {};
  for (const e of r.events) if (e.type === 'impact') shots[e.id] = (shots[e.id] ?? 0) + 1;
  console.log(JSON.stringify({ id, name, seed, won: r.result.won, t: Math.round(timeOf(r.result.tick)), stars: r.result.stars, lost: r.sim.units.home.filter(u => u.b.gone || u.state === 'down').length, fractures: r.events.filter(e => e.type === 'fracture').length, shots })); r.sim.free();
}
