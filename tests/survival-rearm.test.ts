import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { RAPIER } from './lab.ts';
import { plan } from '../src/sim/layout.ts';
import { Simulation } from '../src/sim/sim.ts';
import { applyResult, newSurvival, parseSurvival, repair, repairAll, repairCost, survivalScenario, type SurvivalState } from '../src/sim/survival.ts';

function yard() {
  const s = newSurvival('normal', 17);
  s.blueprint = plan(survivalScenario(s), [['caltrops', -3, 5], ['snare', 0, 5], ['pit', 3, 5], ['oil', 0, 8]]);
  return s;
}
function wave(t: TestContext, s: SurvivalState) {
  const sim = new Simulation(RAPIER, s.blueprint, { ...survivalScenario(s), groups: [], engines: [], repel: false });
  t.after(() => sim.free());
  return sim;
}
function finish(s: SurvivalState, sim: Simulation) {
  const next = applyResult(s, { won: true, reason: 'The bell still stands', tick: sim.tick, events: sim.drain().events, survey: sim.survey() });
  return parseSurvival(JSON.parse(JSON.stringify(next)));
}

test('Survival keeps remaining uses through a save, an unpaid wave and a second crossing', t => {
  const s = yard(), first = wave(t, s);
  first.units.recruit('footman', -3, 5);
  first.units.recruit('footman', 0, 5);
  first.units.recruit('footman', 3, 5);
  first.step();
  const next = finish(s, first);
  assert.equal(repairCost(next, 'caltrops-1'), 1);
  assert.equal(repairCost(next, 'snare-1'), 1);
  assert.equal(repairCost(next, 'pit-1'), 6);
  assert.equal(repairCost(next, 'oil-1'), 0);
  const second = wave(t, next);
  assert.equal(second.body('caltrops-1')!.aux, 0.2);
  const safe = second.units.recruit('footman', 0, 5);
  const trapped = second.units.recruit('footman', 3, 5);
  second.units.recruit('footman', -3, 5);
  second.step();
  assert.equal(safe.hold, 0);
  assert.equal(trapped.state, 'down');
  assert.equal(second.body('caltrops-1')!.aux, 0.4);
  const later = finish(next, second);
  assert.equal(repairCost(later, 'pit-1'), 12);
  const third = wave(t, later);
  const across = third.units.recruit('footman', 3, 5);
  third.step();
  assert.notEqual(across.state, 'down');
  assert.equal(repairCost(finish(later, third)), repairCost(later));
});

test('A burning oil patch is spent even before burnout. A single repair and bulk repairs only spend available credits', t => {
  const s = yard(), first = wave(t, s);
  first.units.recruit('footman', 0, 5);
  first.step();
  assert.equal(first.traps.torch([0, 0, 8], 'archer-1'), true);
  const next = { ...finish(s, first), credits: 1 };
  assert.equal(repairCost(next), 8);
  assert.equal(repairCost(next, 'oil-1'), 7);
  assert.equal(repair(next, 'oil-1'), next);
  const one = repair(next, 'snare-1');
  assert.equal(one.credits, 0);
  assert.equal(repairCost(one, 'snare-1'), 0);
  assert.deepEqual(repairAll(next), one);
  assert.equal(repairCost(one), 7);
  const second = wave(t, one);
  assert.equal(second.traps.torch([0, 0, 8], 'archer-1'), false);
  const caught = second.units.recruit('footman', 0, 5);
  second.step();
  assert.ok(caught.hold > 0);
  const ready = repairAll({ ...one, credits: 7 });
  assert.equal(ready.credits, 0);
  assert.equal(repairCost(ready), 0);
  assert.equal(wave(t, ready).traps.torch([0, 0, 8], 'archer-1'), true);
});

test('The last spike is used once and a full refill costs five credits, including in a saved rig', t => {
  const s = yard();
  Object.assign(s.blueprint.pieces[0], { wear: .45, assembly: 'rig-1', designName: 'Spikes' });
  const first = wave(t, s);
  first.units.recruit('footman', -3, 5);
  first.step();
  assert.equal(first.body('caltrops-1')!.aux, 1);
  const next = finish(s, first);
  assert.equal(repairCost(next), 5);
  const second = wave(t, next);
  const safe = second.units.recruit('footman', -3, 5);
  second.step();
  assert.equal(safe.slow, 1);
  const ready = repairAll(next);
  assert.equal(next.credits - ready.credits, 5);
  assert.equal(wave(t, ready).body('caltrops-1')!.aux, 0);
});
