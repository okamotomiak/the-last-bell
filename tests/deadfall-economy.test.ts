import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { WALL, ghosts, place, removePiece } from '../src/game/editing.ts';
import { cost, suspensionError, type Blueprint, type Deadfall, type Scenario } from '../src/sim/model.ts';
import { Simulation, type Survey } from '../src/sim/sim.ts';
import {
  applyResult, buy, newSurvival, parseSurvival, planRebuild, rebuild, salvage, survivalScenario, type SurvivalState,
} from '../src/sim/survival.ts';
import { IDEAS, longScenario, newVillage, priceOf, readLong } from '../src/sim/village.ts';
import { RAPIER } from './lab.ts';

function kit(kind: Deadfall, sc: Scenario) {
  const at = { x: 0, z: 2, yaw: 0, roll: 0 };
  const blank = { ...sc.starter, pieces: [], units: [], fastenings: [], rubble: [] };
  const g = ghosts({ tool: 'logroll', wall: { ...WALL, deadfall: kind, stones: 3 },
    lift: 0, roll: null, yaw: 0, fastenWith: 'iron' }, at, at, blank, sc);
  assert.equal(g[0].error, null);
  return place(g, sc, 'iron')(blank);
}
function start(t: TestContext, bp: Blueprint, sc: Scenario) {
  const sim = new Simulation(RAPIER, bp, sc);
  t.after(() => sim.free());
  return sim;
}
function step(sim: Simulation, ticks = 120) {
  for (let i = 0; i < ticks; i++) sim.step();
}
function long(t: TestContext, kind: Deadfall) {
  const { village, blueprint } = newVillage('normal', 24);
  village.known = IDEAS.map(i => i.id);
  const site = longScenario(village), sim = start(t, blueprint, site);
  const parts = kit(kind, site);
  // A plan's file order must not determine whether its hinges get attached.
  sim.command({ type: 'build', pieces: [...parts.pieces].reverse(), fastenings: parts.fastenings, units: [] });
  step(sim);
  (sim.realm as unknown as { wave(): void }).wave();
  return sim;
}
const roundTrip = (sim: Simulation) => readLong(JSON.parse(JSON.stringify({
  village: sim.realm!.save(), blueprint: { ...sim.bp, ...sim.survey() },
})));
const before = (kind: Deadfall) => {
  const state = newSurvival('normal', 24);
  const paid = buy(state, kit(kind, survivalScenario(state)));
  assert.notEqual(typeof paid, 'string');
  return paid as SurvivalState;
};
const won = (state: SurvivalState, survey: Survey) => applyResult(state, {
  won: true, reason: 'Held', tick: 1200, events: [], survey,
});
function intact(survey: Survey, kind: Deadfall) {
  const deck = survey.pieces.find(p => p.sling?.deadfall === kind)!;
  assert.ok(deck);
  assert.equal(survey.pieces.filter(p => p.cargo === deck.id).length, 3);
  assert.equal(survey.fastenings.filter(f => f.a === deck.id && f.rig?.mode === 'wire').length, 1);
  assert.equal(new Set(survey.fastenings.map(f => f.id)).size, survey.fastenings.length);
  assert.equal(suspensionError(survey.pieces), null);
}

for (const kind of ['grate', 'chute'] as const) {
  test('Long Siege ' + kind + ' survives a save, spends its cargo on release and re-arms after rebuilding', t => {
    const sim = long(t, kind);
    const live = roundTrip(sim);
    intact(live.blueprint, kind);
    const resumed = start(t, live.blueprint, longScenario(live.village));
    step(resumed, 30);
    resumed.release(resumed.links.find(l => l.retainer)!, null, 100);
    assert.equal(resumed.realm!.report(true)!.ledger.broke, 4);
    assert.ok(!resumed.survey().pieces.some(p => p.sling || p.cargo));
    step(resumed);
    const spent = roundTrip(resumed);
    assert.ok(!spent.blueprint.pieces.some(p => p.sling || p.cargo));
    const rebuilding = start(t, spent.blueprint, longScenario(spent.village));
    rebuilding.command({ type: 'rebuild' });
    step(rebuilding, 30);
    intact(roundTrip(rebuilding).blueprint, kind);
    assert.equal(rebuilding.realm!.report(true)!.ledger.broke, 0);
    assert.equal(rebuilding.links.filter(l => l.retainer).length, 1);
  });

  test('Survival ' + kind + ' rebuilds the deck before its stones and charges for a complete load just once', t => {
    const s = before(kind), sim = start(t, s.blueprint, survivalScenario(s));
    step(sim);
    intact(sim.survey(), kind);
    sim.release(sim.links.find(l => l.retainer)!, null, 100);
    step(sim);
    const hit = parseSurvival(JSON.stringify(won(s, sim.survey())));
    assert.equal(hit.history[0].lost, 4);
    assert.equal(hit.broken!.pieces.length, 4);
    const clear = salvage(hit);
    const oneStone = { ids: new Set([hit.broken!.pieces.find(p => p.cargo)!.id]), supports: true };
    const brush = planRebuild(clear, oneStone);
    assert.equal(brush.ready.size, 4);
    assert.equal(brush.total, cost(hit.broken!));
    assert.equal(parseSurvival(JSON.stringify(brush.after)).broken, undefined);
    const poor = { ...clear, credits: cost(hit.broken!) - 1 };
    assert.equal(planRebuild(poor, oneStone).after, poor);
    const blocked = rebuild(poor);
    assert.equal(blocked.broken!.pieces.length, 4);
    assert.equal(blocked.credits, cost(hit.broken!) - 1);
    assert.ok(!blocked.blueprint.pieces.some(p => p.cargo || p.sling));
    const resumed = parseSurvival(JSON.stringify(blocked));
    const fixed = rebuild({ ...resumed, credits: clear.credits });
    assert.equal(fixed.credits, clear.credits - cost(hit.broken!));
    assert.equal('stones' in fixed, false);
    assert.equal(fixed.broken, undefined);
    intact(parseSurvival(JSON.stringify(fixed)).blueprint, kind);
    assert.equal(rebuild(fixed).credits, fixed.credits);
  });
}

test('selling a deck, a post or one stone retires the complete load from both live and pending Long Siege work', t => {
  for (const id of ['plank-1', 'post-1', 'stone-2']) {
    const sim = long(t, 'chute');
    sim.command({ type: 'sell', id });
    const saved = roundTrip(sim);
    for (const pieces of [saved.blueprint.pieces, saved.village.castle!.pieces]) {
      assert.ok(!pieces.some(p => p.cargo || p.sling?.deadfall));
      assert.equal(pieces.filter(p => p.kind === 'post').length, id === 'post-1' ? 1 : 2);
    }
    assert.ok(!saved.village.castle!.ties.some(f => f.a === 'plank-1'));
    const stock = { ...sim.realm!.s.stock };
    sim.command({ type: 'sell', id });
    sim.command({ type: 'rebuild' });
    assert.deepEqual(sim.realm!.s.stock, stock);
    assert.equal(sim.realm!.report(true)!.ledger.broke, 0);
    assert.ok(!sim.survey().pieces.some(p => p.cargo || p.sling));
  }
});

test('Long Siege rebuild can replace a missing support but waits for the whole stone load before charging for the deck', t => {
  const sim = long(t, 'grate');
  for (const id of ['post-1', 'stone-2', 'plank-1', 'stone-1', 'stone-3']) sim.discard(sim.body(id)!);
  const stock = sim.realm!.s.stock;
  stock.stone = 3;
  sim.command({ type: 'rebuild' });
  const pending = roundTrip(sim);
  assert.equal(pending.blueprint.pieces.filter(p => p.kind === 'post').length, 2);
  assert.ok(!pending.blueprint.pieces.some(p => p.cargo || p.sling));
  assert.equal(stock.stone, 2);
  const price = priceOf({ pieces: pending.village.castle!.pieces.filter(p => p.cargo || p.sling) });
  const wood = stock.wood;
  stock.stone = price.stone!;
  sim.command({ type: 'rebuild' });
  assert.equal(stock.stone, 0);
  assert.equal(stock.wood, wood - price.wood!);
  intact(roundTrip(sim).blueprint, 'grate');
});

test('Survival discards orphaned cargo from a partial survey and cancels the pending load when its support is sold', () => {
  const s = before('chute');
  const survey = { ...s.blueprint, pieces: s.blueprint.pieces.filter(p => p.id !== 'plank-1') };
  const hit = won(s, survey);
  assert.equal(hit.broken!.pieces.length, 4);
  assert.ok(!hit.blueprint.pieces.some(p => p.cargo));
  assert.equal(typeof buy(hit, survey), 'string');
  const sold = buy(hit, removePiece('post-1')(hit.blueprint)) as SurvivalState;
  assert.equal(sold.broken, undefined);
  const back = rebuild(parseSurvival(JSON.stringify(sold)));
  assert.deepEqual(back.blueprint.pieces.map(p => p.id), ['post-2']);
});
