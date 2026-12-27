import assert from 'node:assert/strict';
import { test } from 'node:test';
import { attackCost, CREW, defenseCost, headcount, ENEMY, readDesign, readSiege, SIEGE0, siegeScenario, TROOPS } from '../src/game/siege.ts';
import { MACHINE_COST, TROOP_COST } from '../src/sim/armies.ts';
import { FORTS } from '../src/sim/challenges/castles.ts';
import { cost, defenderCount, lockedCastle, runError, unitError, UNIT_SPEC } from '../src/sim/model.ts';
import { COMPANIES, HELPERS, isRaiderKind, sandboxPrice } from '../src/sim/roster.ts';
import { Simulation } from '../src/sim/sim.ts';
import { HZ, SETTLE } from '../src/sim/tune.ts';
import { RAPIER } from './lab.ts';

test('Sandbox totals count the whole roster, including riders and crew exactly once', () => {
  assert.deepEqual(attackCost(siegeScenario(SIEGE0)), { troops: 48, engines: 42, total: 90 });
  const empty = readSiege({ people: {}, engines: [] });
  assert.equal(attackCost(siegeScenario(empty)).total, 0);
  for (const t of TROOPS) {
    const siege = readSiege({ people: { [t]: 2 }, engines: [], waves: 3 });
    assert.equal(attackCost(siegeScenario(siege)).total, UNIT_SPEC[t].cost * 2, t);
  }
  // no more than five engines fit in one siege, so they are counted in two groups
  for (const kinds of [ENEMY.slice(0, 3), ENEMY.slice(3)]) assert.equal(attackCost(siegeScenario(readSiege({ people: { dornak: 1, crew: 2 }, engines: kinds.map(type => ({type})) }))).total, 75 + 2 * 3 + kinds.reduce((n, type) => n + sandboxPrice(MACHINE_COST[type]) + (type === 'bastion' ? UNIT_SPEC.siegeGiant.cost + 6 * UNIT_SPEC.orcbow.cost : CREW[type] * 3), 0));
  assert.deepEqual(COMPANIES.filter(g => g.kinds.some(t => t === 'dornak')).map(g => g.name), ['Raiders']);
});

test('Sandbox raiders cost half as much again as in a wave, the same on either side, and castle fighters keep their price', () => {
  for (const t of TROOPS) if (isRaiderKind(t) && !HELPERS.has(t)) assert.equal(UNIT_SPEC[t].cost, Math.round(TROOP_COST[t] * 1.5), t);
  assert.deepEqual([UNIT_SPEC.archer.cost, UNIT_SPEC.orcbow.cost, UNIT_SPEC.knight.cost, UNIT_SPEC.troll.cost], [11, 11, 30, 30]);
  assert.deepEqual([TROOP_COST.orcbow, TROOP_COST.troll], [7, 20], 'waves still buy them at the old price');
  const s = siegeScenario(readSiege({ people: { orc: 1, guard: 1 }, engines: [] }));
  const units = (['orc', 'guard'] as const).map(kind => ({ id: kind + '-1', kind, x: 0, y: 0, z: 0, yaw: 0 }));
  assert.equal(attackCost(s).total, 9 + 14);
  assert.equal(defenseCost({ ...s.starter, pieces: [], fastenings: [], units }).total, 9 + 14);
});

test('Unrecognized locations fall back to the original yard', () => {
  assert.deepEqual(readSiege({ ...SIEGE0, location: '__proto__' }), SIEGE0);
  assert.equal(siegeScenario(readSiege({location:'yard'})).fixed, undefined);
});

for (const location of ['narrows', 'lantern', 'frost'] as const) {
  test('Sandbox at ' + location + ' preserves the fort, custom siege and editable defenses', t => {
    const original = FORTS[location];
    const siege = readSiege({ ...SIEGE0, location, people: { knight: 3 }, waves: 2, large:true, shape:'stair', moat:true });
    const s = siegeScenario(siege), b = s.starter;
    assert.equal(s.id, 'sandbox');
    assert.deepEqual(s.calls, { horn: 2, eagle: 2 });
    assert.equal(s.budget, null);
    assert.equal(s.objective, false);
    assert.equal(s.terrain, original.terrain);
    assert.deepEqual(s.bell, original.bell);
    assert.equal(s.moats?.length ?? 0, original.moats?.length ?? 0);
    assert.equal(lockedCastle(s), false);
    assert.ok(lockedCastle(original) && original.starter.pieces.every(p => p.fixed));
    assert.ok(b.pieces.every(p => !p.fixed));
    assert.equal(runError(b,s), null);
    const troops = cost(original.starter); // Challenge credit rules exclude all fixed pieces.
    assert.deepEqual(defenseCost(b), { troops, construction: cost(b) - troops, total: cost(b) });
    assert.ok(defenseCost(b).construction > 0);
    assert.equal(b.scenario,s.id);
    assert.deepEqual(s.groups.map(g=>[g.type,g.count]), [['knight',2],['knight',1]]);
    assert.ok(s.engines?.every(e => e.z >= s.entry.z0 && e.z <= s.entry.z1));
    const edited = { ...b, units: b.units.slice(1), siege };
    const saved = readDesign(JSON.parse(JSON.stringify(edited)), SIEGE0);
    assert.equal(saved.siege?.location, location);
    assert.equal(cost(saved.bp), cost(b) - UNIT_SPEC[b.units[0].kind].cost);
    assert.equal(saved.bp.fastenings.length, b.fastenings.length);
    const sim = new Simulation(RAPIER, saved.bp, s);
    t.after(() => sim.free());
    assert.ok(sim.fortress);
    for(let i=0;i<SETTLE+HZ*2;i++) sim.step();
    assert.ok(sim.units.raiders.some(u => u.type === 'knight'));
    assert.equal(sim.units.home.length, edited.units.length);
    sim.command({type:'summon', who:'horn'});
    sim.command({type:'summon', who:'eagle'});
    sim.step();
    assert.deepEqual(sim.units.calls, {horn:1, eagle:1});
  });
}

for (const location of ['yard', 'narrows', 'lantern'] as const) test('Relief knights at ' + location + ' come from behind the siege engines, not onto a flank or into the fort', t => {
  const engines = [{ type: 'ram', at: 0 }, { type: 'trebuchet', at: 0 }, { type: 'catapult', at: 1 }, { type: 'tower', at: -1 }];
  const s = siegeScenario(readSiege({ ...SIEGE0, location, large: true, people: { orc: 40, axeman: 10 }, waves: 1, engines }));
  const sim = new Simulation(RAPIER, s.starter, s);
  t.after(() => sim.free());
  for (const at of [5, 15]) {
    while (sim.tick < at * HZ) sim.step();
    const had = new Set(sim.units.list.map(u => u.id));
    sim.command({ type: 'summon', who: 'horn' });
    for (let i = 0; i < 3; i++) sim.step();
    const came = sim.units.list.filter(u => u.type === 'reliefCavalry' && !had.has(u.id));
    assert.equal(came.length, 6);
    for (const u of came) {
      assert.ok(u.z > s.yard.z1 + 15, `${u.id} came in at ${u.x.toFixed(1)}, ${u.z.toFixed(1)}`);
      // and nobody sets off straight at the back of a trebuchet
      for (const e of sim.engines.list) if (!e.b.gone && sim.pos(e.b)[2] > s.yard.z1 - 3) assert.ok(Math.abs(sim.pos(e.b)[0] - u.x) > 1, `${u.id} behind ${e.id}`);
    }
  }
});

test('both castle rosters count mounted pairs and bat swarms by bodies but price them per purchase', () => {
  for (const location of ['narrows', 'lantern', 'frost'] as const) {
    const siege = readSiege({location, people: { griffinKnight: 2, mountedArcher: 2, batSwarm: 60 },
      waves: 3, engines: [{ type: 'catapult', at: 0 }] });
    // Four mounted pairs + two crew leave room for exactly 46 five-bat swarms.
    assert.equal(siege.people.batSwarm, 46);
    assert.equal(headcount(siege), 240);
    const s = siegeScenario(siege);
    const spent = 2 * UNIT_SPEC.griffinKnight.cost + 2 * UNIT_SPEC.mountedArcher.cost + 46 * UNIT_SPEC.batSwarm.cost;
    assert.equal(attackCost(s).troops, spent);
    const units = s.groups.flatMap(g => Array.from({length:g.count}, (_,i) => ({
      id: g.type+'-'+g.t+'-'+i, kind: g.type!, x:0, y:0, z:0, yaw:0,
    })));
    assert.equal(defenderCount(units), 238);
    assert.equal(defenseCost({...s.starter, units}).troops, spent);
    assert.equal(defenderCount(units.concat({...units[0],kind:'mountedArcher',id:'extra'})), 240);
    assert.match(unitError({...units[0],kind:'batSwarm',id:'extra'}, [], units, s)!, /room for/);
    assert.deepEqual(readSiege(JSON.parse(JSON.stringify(siege))), siege);
  }
});
