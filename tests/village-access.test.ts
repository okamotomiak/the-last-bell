import assert from 'node:assert/strict';
import test from 'node:test';
import { SPEC, type Piece } from '../src/sim/model.ts';
import { Simulation } from '../src/sim/sim.ts';
import { HZ } from '../src/sim/tune.ts';
import { longScenario, newVillage } from '../src/sim/village.ts';
import { RAPIER } from './lab.ts';

test('a closed gate keeps the last worker on reachable work until the urgent farm opens up', t => {
  const { blueprint, village } = newVillage('normal', 5);
  village.stock.food = 0;
  village.grow = 999;
  village.sites = {};
  blueprint.units = blueprint.units.slice(0, 1);
  const piece = (kind: Piece['kind'], x: number, z: number, yaw = 0): Piece =>
    ({ id: kind + '-1', kind, x, y: SPEC[kind].size[1] / 2, z, yaw });
  blueprint.pieces = [piece('pile', -2.7, -4.4), piece('quarry', -5.5, -4.2),
    piece('gate', 2.7, -4, 90), piece('farm', 5.5, -4.5)];
  // Two cliffs span the playfield except for the width of the gate.
  const land = longScenario(village);
  land.terrain = [{ c: [2.7, 1.5, -10.25], h: [.5, 1.5, 5] }, { c: [2.7, 1.5, 20.25], h: [.5, 1.5, 23] }];
  const s = new Simulation(RAPIER, blueprint, land), r = s.realm!;
  t.after(() => s.free());
  const run = (seconds: number) => { for (let i = 0; i < seconds * HZ; i++) s.step(); };

  run(6);
  const closed = r.report(true)!.ledger;
  assert.equal(closed.hands['farm-1'], 0);
  assert.equal(closed.income.food, 0);
  assert.equal(closed.hands['quarry-1'], 1);
  assert.ok(closed.sites['quarry-1'].waiting! > 0, 'the worker really reached the stone yard');

  s.command({ type: 'gate', id: 'gate-1', open: true });
  run(10);
  const open = r.report(true)!.ledger;
  assert.equal(open.hands['quarry-1'], 0);
  assert.equal(open.hands['farm-1'], 1);
  assert.ok(open.sites['farm-1'].waiting! > 0, 'the worker walked through the open gate and grew food');
});
