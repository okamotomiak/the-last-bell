import assert from 'node:assert/strict';
import test from 'node:test';
import { RAPIER } from './lab.ts';
import { cycleFastening, movePiece, nudged, removePiece } from '../src/game/editing.ts';
import { extractTrap, previewTrap } from '../src/game/trapPlans.ts';
import { plan } from '../src/sim/layout.ts';
import { cost, knotAt, parseBlueprint, wirePoints, type Fastening, type Scenario } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { applyResult, buy, newSurvival, parseSurvival, rebuild, repair, repairCost, survivalScenario } from '../src/sim/survival.ts';
import { IDEAS, longScenario, newVillage, readLong } from '../src/sim/village.ts';

const yard = SCENARIOS.sandbox;
function assembly(sc: Scenario) {
  const bp = plan(sc, [
    ['post', -2, 0], ['post', -1.6, 0], ['post', 0, 0], ['post', 2, 0],
    ['post', 2.4, 0], // ordinary adjacent wall, not part of the rope system
  ], 'iron');
  const cables: Fastening[] = [
    { id: 'via', a: 'post-1', b: 'post-2', kind: 'rope',
      cable: { a: [0, 0.7, 0.2], b: [0, 0.7, 0.2], via: { id: 'post-3', point: [0, 1.2, 0] }, slack: 0.4 },
      rig: { mode: 'wire', dx: 6.5, dz: 0.5, threshold: 150, wire: [6.5, -1, 6.5, 2] } },
    { id: 'parallel', a: 'post-1', b: 'post-2', kind: 'rope',
      cable: { a: [0, 0.9, 0.2], b: [0, 0.9, 0.2], slack: 0.1 } },
    { id: 'extension', a: 'post-2', b: 'post-4', kind: 'rope',
      cable: { a: [0, 0.9, -0.2], b: [0, 0.9, -0.2], slack: 0.3 } },
  ];
  bp.fastenings.unshift(...cables);
  return bp;
}

test('saving a routed rope from its guide follows connected lines but stops at the neighbouring wall', () => {
  const bp = assembly(yard);
  const saved = extractTrap(bp, 'post-3', 'Pulley line')!;
  assert.equal(saved.pieces.length, 4);
  assert.equal(saved.fastenings.filter(f => f.cable).length, 3);
  assert.equal(saved.fastenings.filter(f => f.a === 'post-1' && f.b === 'post-2').length, 3);
  assert.ok(!saved.fastenings.some(f => f.a === 'post-5' || f.b === 'post-5'));
  assert.equal(extractTrap(bp, 'post-5', 'Side wall'), null);
  bp.fastenings[0].cable!.via!.point[0] = 0.12;
  assert.deepEqual(saved.fastenings[0].cable!.via!.point, [0, 1.2, 0]);
  bp.pieces[2].fixed = true;
  assert.equal(extractTrap(bp, 'post-1', 'Castle'), null);
});

test('a second copy rotates world wire ends over 6 m away while retaining local knots and remapping the guide', () => {
  const bp = assembly(yard);
  const saved = extractTrap(bp, 'post-1', 'Pulley line')!;
  const result = previewTrap(JSON.parse(JSON.stringify(saved)), { x: 3, z: 3, yaw: 90 }, bp, yard);
  assert.equal(result.error, null);
  const copy = parseBlueprint(result.next, SCENARIOS);
  assert.equal(cost(copy), cost(bp) + cost(saved));
  assert.equal(new Set(copy.fastenings.map(f => f.id)).size, copy.fastenings.length);
  const f = copy.fastenings.find(t => t.cable?.via && t.id !== 'via')!;
  assert.equal(f.a, 'post-6');
  assert.equal(f.b, 'post-7');
  assert.deepEqual(f.cable!.via, { id: 'post-8', point: [0, 1.2, 0] });
  assert.equal(f.cable!.slack, 0.4);
  const a = copy.pieces.find(p => p.id === f.a)!;
  assert.deepEqual(f.cable!.a, [0, 0.7, 0.2]);
  assert.ok(Math.abs(knotAt(a, f.cable!.a)[0] - 3.2) < 0.00001);
  assert.deepEqual(f.rig!.wire, [-1, -6.5, 2, -6.5]);
  assert.equal(f.rig!.dx, 0.5);
  assert.equal(f.rig!.dz, -6.5);
  assert.deepEqual(wirePoints(a, yard, f.rig!), [[2, 0.24, -3.5], [5, 0.24, -3.5]]);
  assert.deepEqual(saved.fastenings[0].rig!.wire, [6.5, -1, 6.5, 2]);
  const bad = previewTrap(saved, { x: 3, z: -6, yaw: 90 }, bp, yard);
  assert.match(bad.error!, /build area/);
  assert.equal(bad.next, bp);
});

test('ordinary contact edits leave cables alone and deleting a guide removes only the routed rope', () => {
  const bp = assembly(yard);
  const loosened = cycleFastening('post-1', 'post-2')(bp);
  assert.equal(loosened.fastenings.filter(f => f.cable).length, 3);
  assert.ok(!loosened.fastenings.some(f => !f.cable && f.a === 'post-1' && f.b === 'post-2'));
  const moved = movePiece({ ...bp.pieces[2], z: 0.4 }, yard)(bp);
  assert.equal(moved.fastenings.filter(f => f.cable).length, 3);
  assert.ok(nudged('post-1', 0, 4.5, bp, yard)?.error);
  const without = removePiece('post-3', yard)(moved);
  assert.deepEqual(without.fastenings.filter(f => f.cable).map(f => f.id), ['parallel', 'extension']);
  assert.doesNotThrow(() => parseBlueprint(without, SCENARIOS));
  const cut = removePiece('post-2', yard)(moved);
  assert.ok(!cut.fastenings.some(f => f.cable));
});

test('Survival repairs a single loose cable independently and restores routed ropes only after the guide is rebuilt', () => {
  const state = newSurvival('normal', 17);
  const bp = assembly(survivalScenario(state));
  const paid = buy(state, bp);
  assert.ok(typeof paid !== 'string');
  const won = (after: typeof bp) => parseSurvival(JSON.stringify(applyResult(paid, {
    won: true, tick: 900, reason: 'Held', events: [], survey: after,
  })));
  const lost = won({ ...bp, fastenings: bp.fastenings.filter(f => f.id !== 'via') });
  assert.deepEqual(lost.loose?.map(f => f.id), ['via']);
  assert.equal(repairCost(lost, 'post-3'), 1);
  const mended = repair(lost, 'post-3');
  assert.equal(mended.credits, lost.credits - 1);
  assert.equal(mended.blueprint.fastenings.filter(f => f.cable).length, 3);
  const fallen = won(removePiece('post-3')(bp));
  assert.ok(fallen.broken?.fastenings.some(f => f.id === 'via'));
  const restored = parseSurvival(JSON.stringify(rebuild(fallen)));
  assert.equal(restored.blueprint.fastenings.filter(f => f.cable).length, 3);
  assert.equal(cost(restored.blueprint), cost(bp));
});

test('Long Siege places, saves, reloads and reconstructs a routed plan alongside independent contact ties', t => {
  const { village, blueprint } = newVillage('normal', 17);
  village.known = IDEAS.map(i => i.id);
  const site = longScenario(village);
  const saved = extractTrap(assembly(site), 'post-1', 'Line')!;
  const placed = previewTrap(saved, { x: -2, z: 2, yaw: 0 }, { ...blueprint, pieces: [], units: [] }, site);
  assert.equal(placed.error, null);
  const sim = new Simulation(RAPIER, blueprint, site);
  t.after(() => sim.free());
  sim.command({ type: 'build', pieces: placed.next.pieces, fastenings: placed.next.fastenings, units: [] });
  for (let i = 0; i < 100; i++) sim.step();
  (sim.realm as unknown as { wave(): void }).wave();
  assert.equal(sim.links.filter(l => l.cable).length, 3);
  const resumed = readLong(JSON.parse(JSON.stringify({ village: sim.realm!.save(), blueprint: { ...sim.bp, ...sim.survey() } })));
  assert.equal(resumed.village.castle!.ties.filter(f => f.cable).length, 3);
  const next = new Simulation(RAPIER, resumed.blueprint, longScenario(resumed.village));
  t.after(() => next.free());
  assert.equal(next.links.filter(l => l.cable).length, 3);
  next.discard(next.body('post-3')!);
  assert.equal(next.links.filter(l => l.cable).length, 2);
  next.command({ type: 'rebuild' });
  assert.equal(next.links.filter(l => l.cable).length, 3);
  assert.equal(next.survey().fastenings.filter(f => f.cable).length, 3);
  next.command({ type: 'sell', id: 'post-3' });
  assert.ok(!next.realm!.s.castle!.ties.some(f => f.cable?.via));
  assert.equal(next.survey().fastenings.filter(f => f.cable).length, 2);
});
