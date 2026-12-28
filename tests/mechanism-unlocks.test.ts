import assert from 'node:assert/strict';
import test from 'node:test';
import { bench, blank, designPlan, stock } from '../src/game/designer.ts';
import { planIssue, previewTrap } from '../src/game/trapPlans.ts';
import { fittings, type Fitting } from '../src/sim/fittings.ts';
import { Simulation } from '../src/sim/sim.ts';
import { buy, newSurvival, parseSurvival, spend, survivalScenario } from '../src/sim/survival.ts';
import { unlockAfter, waveLock } from '../src/sim/unlocks.ts';
import { buildLock, longScenario, newVillage, readLong } from '../src/sim/village.ts';
import { RAPIER } from './lab.ts';

const at = { x: 1, z: 4, yaw: 0 };
function design(kind: Exclude<Fitting, 'ring'>) {
  const bp = blank(), p = stock(bp, kind);
  p.y = fittings[kind].size[1] / 2;
  bp.pieces.push(p);
  return designPlan(bp, kind);
}

test('Triggers and simple safety devices work immediately in both modes', () => {
  for (const kind of ['plate', 'trip', 'lever', 'contact', 'alarm', 'water'] as const) {
    assert.equal(waveLock(kind, 1), null);
    assert.equal(buildLock(design(kind), []), null);
  }
});

test('Workshop plans follow wave and research progress independently of the underlying timber', () => {
  const start = newSurvival('normal', 83);
  for (const [kind, after, idea] of [
    ['slide', 2, 'gates'], ['dog', 2, 'gates'], ['pitch', 3, 'oil'], ['brazier', 3, 'oil'],
    ['cart', 4, 'logs'], ['smokePot', 5, 'oil'], ['bow', 6, 'crossbows'], ['bear', 8, 'pens'], ['powderKeg', 12, 'powder'],
  ] as const) {
    const plan = design(kind);
    assert.equal(unlockAfter(kind), after);
    assert.match(planIssue(plan, survivalScenario({ ...start, wave: after }))!, new RegExp('after wave ' + after));
    assert.equal(planIssue(plan, survivalScenario({ ...start, wave: after + 1 })), null);
    assert.equal(planIssue(plan, bench), null);
    assert.equal(buildLock(plan, [])?.id, idea);
    assert.equal(buildLock(plan, [idea]), null);
  }
});

test('A saved barrel plan costs credits and can first be placed before wave 13', () => {
  const plan = design('powderKeg');
  for (const army of ['classic','fantasy','zombies'] as const) {
    const s = newSurvival('normal', 83, army);
    s.wave = 12;
    const locked = previewTrap(plan, at, s.blueprint, survivalScenario(s));
    assert.match(locked.error!, /Powder barrel unlocks after wave 12/);
    assert.equal(locked.next, s.blueprint);
    s.wave++;
    const ready = previewTrap(plan, at, s.blueprint, survivalScenario(s));
    assert.equal(ready.error, null);
    const paid = buy(s, ready.next);
    assert.ok(typeof paid !== 'string');
    assert.ok(paid.credits < s.credits);
  }
});

test('Old barrels survive a save and can move, but cannot be copied or substituted for ordinary planks', () => {
  const s = newSurvival('normal', 83);
  const [barrel] = design('powderKeg').pieces;
  s.blueprint.pieces = [barrel];
  const old = parseSurvival(JSON.stringify(s));
  assert.equal(spend(old, { ...old.blueprint, pieces: [{ ...barrel, x: 1 }] }), old.credits);
  assert.match(String(buy(old, { ...old.blueprint, pieces: [barrel, { ...barrel, id: 'plank-2', x: 1 }] })), /wave 12/);
  const plank = stock(blank(), 'plank');
  assert.equal(plank.id, barrel.id);
  assert.match(String(buy({ ...s, blueprint: { ...s.blueprint, pieces: [plank] } }, s.blueprint)), /wave 12/);
});

test('The Long Siege refuses barrels without charging, then accepts the same plan after Black powder', t => {
  const { blueprint, village } = newVillage('normal', 83);
  const sc = longScenario(village), plan = design('powderKeg');
  assert.equal(planIssue(plan, sc, village), 'Needs Black powder in Ideas');
  assert.equal(previewTrap(plan, at, blueprint, sc, village).error, 'Needs Black powder');
  const sim = new Simulation(RAPIER, blueprint, sc);
  t.after(() => sim.free());
  const state = sim.realm!.s, oldStock = { ...state.stock };
  const pieces = plan.pieces.map(p => ({ ...p, ...at }));
  const order = () => sim.command({ type: 'build', pieces, fastenings: [], units: [] });
  order();
  assert.deepEqual(state.stock, oldStock);
  assert.ok(!sim.body(pieces[0].id));
  state.known.push('powder');
  assert.equal(previewTrap(plan, at, blueprint, sc, state).error, null);
  order();
  assert.ok(sim.body(pieces[0].id));
  assert.ok(state.stock.wood < oldStock.wood);
  const saved = readLong({ village: { ...village, known: ['gates', 'logs', 'pens'] }, blueprint });
  assert.equal(buildLock(design('bear'), saved.village.known), null);
});
