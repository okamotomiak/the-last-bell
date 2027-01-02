import assert from 'node:assert/strict';
import test from 'node:test';
import { setPlateLoad } from '../src/game/editing.ts';
import { readSurvival } from '../src/game/store.ts';
import { Simulation } from '../src/sim/sim.ts';
import { applyResult, buy, newSurvival, parseSurvival, survivalScenario } from '../src/sim/survival.ts';
import { RAPIER } from './lab.ts';
import { Rig } from './trial-machines.ts';

function yard() {
  const save = newSurvival('normal', 17);
  const rig = new Rig(), line = rig.ramp(0, 2), alarm = rig.gear('alarm', 3, 3);
  const plate = rig.trigger(0, 5, [line, alarm], 0, 'plate', { threshold: 60 });
  plate.gear!.cords![1].via = [2, 1, 4];
  save.blueprint = rig.bp(survivalScenario(save));
  save.blueprint.pieces.reverse(); // the plate is read before either target
  return { save, plate, line, alarm };
}

test('a yard trip-load edit changes one plate without paying again, altering its cords or breaking its group', () => {
  const { save, plate, alarm } = yard();
  const bp = save.blueprint;
  plate.assembly = alarm.assembly = 'rig-1';
  for (const load of [0, 5001, NaN, Infinity, 60]) assert.equal(setPlateLoad(plate.id, load)(bp), bp);
  assert.equal(setPlateLoad(alarm.id, 80)(bp), bp);
  const changed = buy(save, setPlateLoad(plate.id, 175)(bp));
  if (typeof changed === 'string') assert.fail(changed);
  assert.equal(changed.credits, save.credits);
  assert.equal(plate.gear!.threshold, 60);
  const expected = structuredClone(bp);
  expected.pieces.find(p => p.id === plate.id)!.gear!.threshold = 175;
  assert.deepEqual(changed.blueprint, expected);
  const reloaded = parseSurvival(JSON.stringify(changed));
  const saved = reloaded.blueprint.pieces.find(p => p.id === plate.id)!;
  assert.equal(saved.assembly, plate.assembly);
  assert.deepEqual(saved.gear, expected.pieces.find(p => p.id === plate.id)!.gear);
});

test('a lone footman trips a yard plate at 50 kg but not at 175 kg', () => {
  const { save, plate, line } = yard();
  for (const threshold of [175, 50]) {
    const bp = setPlateLoad(plate.id, threshold)(save.blueprint);
    const sim = new Simulation(RAPIER, bp, { ...survivalScenario(save), groups: [], engines: [], repel: false });
    try {
      for (let i = 0; i < 100; i++) sim.step();
      sim.units.recruit('footman', plate.x, plate.z);
      for (let i = 0; i < 30; i++) sim.step();
      assert.equal(sim.drain().events.some(e => e.tie === line.id && e.type === 'release' && e.triggeredRelease), threshold === 50);
    } finally { sim.free(); }
  }
});

test('a Survival plate still releases its load and sounds the alarm after save recovery', t => {
  const { save, plate, line, alarm } = yard();
  const clean = parseSurvival(JSON.stringify(save));
  save.blueprint.pieces.push({ id: 'post-99', kind: 'post', x: 99, y: 1.2, z: 99, yaw: 0 });
  assert.throws(() => parseSurvival(save));
  const recovered = readSurvival(JSON.parse(JSON.stringify(save)));
  assert.ok(recovered);
  assert.deepEqual(recovered.blueprint, clean.blueprint);
  const next = parseSurvival(JSON.stringify(recovered));
  const sim = new Simulation(RAPIER, next.blueprint, { ...survivalScenario(next), groups: [], engines: [], repel: false });
  t.after(() => sim.free());
  for (let i = 0; i < 100; i++) sim.step();
  sim.units.recruit('footman', plate.x, plate.z);
  for (let i = 0; i < 30; i++) sim.step();
  const { events } = sim.drain();
  assert.ok(events.some(e => e.id === alarm.id && e.device === 'alarm'));
  assert.ok(events.some(e => e.tie === line.id && e.type === 'release' && e.triggeredRelease));
  const after = applyResult(next, { won: true, reason: 'Held', tick: sim.tick, events, survey: sim.survey() });
  const reloaded = parseSurvival(JSON.stringify(after));
  assert.deepEqual(reloaded.blueprint.pieces.find(p => p.id === plate.id)?.gear, plate.gear);
  assert.ok(reloaded.blueprint.fastenings.some(f => f.id === line.id));
});

test('a missing target costs only its cord, leaving the plate and its other connection intact', () => {
  const { save, plate, alarm } = yard();
  save.blueprint.pieces = save.blueprint.pieces.filter(p => p.id !== alarm.id);
  assert.throws(() => parseSurvival(save), /trigger cord/);
  const next = readSurvival(JSON.stringify(save));
  assert.ok(next);
  const part = next.blueprint.pieces.find(p => p.id === plate.id);
  assert.deepEqual(part?.gear, { ...plate.gear, cords: plate.gear!.cords!.slice(0, 1) });
  assert.equal(plate.gear!.cords!.length, 2);
  assert.doesNotThrow(() => parseSurvival(JSON.stringify(next)));
});

test('recovering a plate connected to a repairable line does not reconnect that line for free', () => {
  const { save, plate, line } = yard();
  save.loose = [line];
  save.blueprint.fastenings = save.blueprint.fastenings.filter(f => f.id !== line.id);
  save.carried = [plate.id, 'post-99'];
  const next = readSurvival(save);
  assert.ok(next);
  assert.deepEqual(next.blueprint.pieces.find(p => p.id === plate.id)?.gear, plate.gear);
  assert.deepEqual(next.loose, [line]);
  assert.ok(!next.blueprint.fastenings.some(f => f.id === line.id));
  assert.deepEqual(next.carried, [plate.id]);
});
