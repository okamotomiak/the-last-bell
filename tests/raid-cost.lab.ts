// Replayable price probes, independent of the wave generator. One JSON line per battle.
// node --experimental-strip-types --no-warnings tests/raid-cost.lab.ts 16,29,54,83
// Optionally narrow the second argument to types or the third to yards (comma lists).
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { PLANS, shop } from './survival.lab.ts';
import { Simulation } from '../src/sim/sim.ts';
import { engineCost, MACHINE_COST, TROOP_COST } from '../src/sim/armies.ts';
import { raidBodies, type Group, type EngineSpec, type RaiderType } from '../src/sim/model.ts';
import { deployment, newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { timeOf } from '../src/sim/tune.ts';

type Machine = EngineSpec['type'];
type Force = RaiderType | Machine;
const yards: Record<string, typeof PLANS.mixed> = {
  // These are built with the same purchase and placement checks as the player.
  meadow: [
    {unit:['guard',-1,0]}, {unit:['knight',0,0]}, {unit:['guard',1,0]},
    {unit:['archer',-1,-3]}, {unit:['archer',1,-3]},
  ],
  decks: PLANS.decks.slice(0,20),
  timber: PLANS.timber.slice(0,27),
  stone: [...PLANS.stone.slice(0,23),{unit:['guard',1,-4]},{unit:['archer',0,-1]}],
};
const forces = [...Object.keys(TROOP_COST), ...Object.keys(MACHINE_COST)] as Force[];
// Optional counterfactuals reprice only the test contingent (crew included).
// Pass e.g. RAID_PRICES='{"tower":32}'. The game itself never reads this.
const trial: Partial<Record<Force,number>> = JSON.parse(process.env.RAID_PRICES || '{}');
const seeds = (process.argv[2] || '16,29,54,83').split(',').map(Number);
const types = process.argv[3] ? process.argv[3].split(',') as Force[] : forces;
const maps = process.argv[4] ? process.argv[4].split(',') : Object.keys(yards);

for (const seed of seeds) for (const yard of maps) for (const type of types) {
  assert.ok(yards[yard] && forces.includes(type) && Number.isInteger(seed));
  const sv = shop({...newSurvival('normal', seed), wave:11, credits:500}, yards[yard]);
  const bp = sv.blueprint;
  // Same unpromoted defenders, clear weather, stocked ammunition and 75 s clock.
  // Keep breach support for every variant. Swap a ~50 point contingent, spend
  // the change on footmen. A captain normally leads a group, never a whole army of captains.
  const sc = survivalScenario({...sv, credits:80, wave:1});
  const machine = Object.hasOwn(MACHINE_COST, type);
  const price = trial[type] ?? (machine ? engineCost(type as Machine,false) : TROOP_COST[type as RaiderType]);
  assert.ok(Number.isSafeInteger(price) && price > 0);
  const support = TROOP_COST.ladder + TROOP_COST.axeman;
  // The stone siege tower alone costs more than the usual purse. RAID_BUDGET=160 gives every kind one it fits in.
  const purse = Number(process.env.RAID_BUDGET || 0), budget = purse || Math.max(64 + 8 * (seed % 4), price + support);
  const count = Math.min(type === 'captain' ? 2 : Infinity, Math.max(1, Math.floor((purse ? purse * .7 : 50) / price)));
  const escort = Math.floor((budget - count * price - support) / TROOP_COST.footman);
  const spent = count * price + support + escort * TROOP_COST.footman;
  assert.ok(escort >= 0 && spent <= budget && budget - spent < TROOP_COST.footman);
  const groups: Group[] = [{type:'ladder',count:1,t:0},{type:'axeman',count:1,t:0}];
  if (!machine) groups.push({type:type as RaiderType,count,t:0});
  if (escort) groups.push({type:'footman',count:escort,t:.4});
  sc.groups = groups;
  sc.engines = deployment(machine ? Array(count).fill(type) : [],sv);
  const expected = groups.reduce((n,g)=>n+raidBodies(g.type)*g.count,0)+sc.engines.reduce((n,e)=>n+e.crew!,0);
  const s = new Simulation(RAPIER,bp,sc);
  try {
    let contested = false;
    const lost = new Set<string>(), buildings = new Set(bp.pieces.map(p=>p.id)), home = new Set(bp.units.map(u=>u.id));
    const fallen = new Set<string>();
    while (!s.result && !s.ended) {
      s.step();
      for (const e of s.drain().events) {
        if (e.type === 'capture-start') contested = true;
        if (['split','fracture','burnt','ruin','wrecked'].includes(e.type) && buildings.has(e.id)) lost.add(e.id);
        if (e.type === 'down' && home.has(e.id)) fallen.add(e.id);
      }
    }
    assert.ok(s.result);
    const raiders = s.units.raiders;
    const hurt = s.units.home.reduce((n,u)=>n+Math.min(u.maxHp,Math.max(0,u.maxHp-u.hp)),0);
    console.log(JSON.stringify({seed,yard,type,budget,price,count,escort,spent,expected,entered:raiders.length,
      defenders:home.size,pieces:buildings.size,won:!s.result.won,contested,reason:s.result.reason,
      seconds:+timeOf(s.result.tick).toFixed(2),casualties:fallen.size,damage:+hurt.toFixed(2),broken:lost.size,
      kills:raiders.filter(u=>u.state==='down').length,ammo:s.supply?.spent}));
  } finally { s.free(); }
}
