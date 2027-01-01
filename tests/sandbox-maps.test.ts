import assert from 'node:assert/strict';
import test from 'node:test';
import { findLocations, LOCATION_GROUPS } from '../src/game/sandboxMaps.ts';
import { LOCATIONS, moveTo, readDesign, siegeScenario, SIEGE0 } from '../src/game/siege.ts';
import { CAMPAIGN } from '../src/sim/campaign.ts';
import { FORTS } from '../src/sim/challenges/castles.ts';
import { LONG_GROUNDS } from '../src/sim/longMaps.ts';
import { runError } from '../src/sim/model.ts';
import { CHALLENGES, SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { GROUNDS } from '../src/sim/survivalMaps.ts';
import { HZ, SETTLE } from '../src/sim/tune.ts';
import { RAPIER } from './lab.ts';

test('Every battlefield has one Sandbox slot, including distinct fords and frost maps', () => {
  const all = ['yard', 'infernal', ...Object.keys(FORTS), ...GROUNDS.map(m => 'survival-' + m.id),
    ...LONG_GROUNDS.map(m => 'long-' + m.id), ...Object.keys(CAMPAIGN).map(id => 'campaign-' + id),
    ...CHALLENGES.filter(id => !Object.hasOwn(FORTS, id)).map(id => 'challenge-' + id)];
  assert.deepEqual([...LOCATIONS].sort(), all.sort());
  assert.deepEqual(LOCATIONS, ['yard', ...LOCATION_GROUPS.flatMap(g => g.maps.map(m => m.id))]);
});

test('Map search filters by partial names and modes while keeping separate locations', () => {
  const ids = (q: string) => findLocations(q).flatMap(group => group.maps.map(map => map.id));
  assert.deepEqual(ids('  '), LOCATIONS);
  assert.deepEqual(ids('your ya'), ['yard']);
  assert.deepEqual(ids(' FORD   surviv '), ['survival-ford']);
  assert.deepEqual(ids('long harv'), ['long-ford']);
  assert.deepEqual(ids("harl's"), ids('Harls'));
  assert.deepEqual(ids('Harls'), ['campaign-edrun-harl']);
  assert.deepEqual(findLocations('last bell').map(g => g.label), ['Campaign', 'Challenges']);
  assert.deepEqual(ids('no-such-map'), []);
});

test('Imported battlefields preserve their terrain and scenery without importing mission rules', () => {
  for (const g of GROUNDS) {
    const s = siegeScenario(moveTo(SIEGE0, `survival-${g.id}`));
    assert.deepEqual(s.terrain, g.terrain());
    assert.deepEqual(s.moats, g.moats?.());
    assert.equal(s.ground, g.id);
  }
  for (const g of LONG_GROUNDS) {
    const s = siegeScenario(moveTo(SIEGE0, `long-${g.id}`));
    assert.deepEqual(s.terrain, g.terrain());
    assert.deepEqual(s.moats, g.moats?.());
    assert.equal(s.longMap, g.id);
    assert.equal(s.starter.pieces.length + s.starter.units.length, 0);
  }
  for (const original of Object.values(CAMPAIGN)) {
    const s = siegeScenario(moveTo(SIEGE0, `campaign-${original.id}`));
    assert.equal(s.campaignSite, original.id);
    assert.deepEqual(s.terrain, original.terrain);
    assert.deepEqual(s.moats, original.moats);
    assert.deepEqual(s.starter.units, original.starter.units);
    assert.equal(s.weather?.sky, original.weather?.sky ?? 'day');
  }
});

for (const location of LOCATIONS) test(`Sandbox can save, reopen and start a siege at ${location}`, t => {
  const siege = moveTo(SIEGE0, location);
  const s = siegeScenario(siege);
  assert.equal(s.id, 'sandbox');
  assert.equal(s.allowed, SCENARIOS.sandbox.allowed);
  assert.equal(s.budget, null);
  assert.equal(s.objective, location === 'infernal');
  assert.ok(!s.convoy && !s.village && !s.goal && !s.must && !s.supply && !s.survivalWave);
  const saved = readDesign(JSON.parse(JSON.stringify({ ...s.starter, siege })), SIEGE0);
  assert.equal(saved.siege?.location ?? 'yard', location);
  assert.equal(saved.bp.pieces.length, s.starter.pieces.length);
  assert.equal(saved.bp.units.length, s.starter.units.length);
  assert.equal(runError(saved.bp, s), null);
  const sim = new Simulation(RAPIER, saved.bp, s);
  t.after(() => sim.free());
  for (let i = 0; i < SETTLE + HZ; i++) sim.step();
  if (location === 'infernal') {
    assert.ok(sim.units.raiders.some(u => u.type === 'imp'));
    assert.equal(sim.engines.list.length, 0);
  } else {
    assert.ok(sim.units.raiders.some(u => u.type === 'footman'));
    assert.ok(sim.engines.list.some(e => e.type === 'catapult'));
  }
});
