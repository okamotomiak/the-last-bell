import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newVillage, longScenario } from '../src/sim/village.ts';
import { ammoSpentAt, creditsAt, newRecording } from '../src/game/recording.ts';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { spendShot } from '../src/sim/ammunition.ts';
import { Simulation } from '../src/sim/sim.ts';
import { RAPIER } from './lab.ts';

test('The HUD shows whole available credits, including when rewinding before a purchase', () => {
  const s = newSurvival('normal', 17);
  s.credits = 123.3416667;
  const r = newRecording(1, s.blueprint, survivalScenario(s));
  const purchase = { type: 'order' as const, id: 'archer-1', other: 'ammo', power: 1, tick: 10, observed: '', contacts: [], pos: [0,0,0] as [number,number,number] };
  r.events.push(purchase, { ...purchase, other: 'gate', power: 30 }, { ...purchase, power: 2, tick: 20 });
  assert.equal(creditsAt(r, 9), 123);
  assert.equal(creditsAt(r, 10), 122);
  assert.equal(creditsAt(r, 20), 120);
  assert.equal(ammoSpentAt(r, 20), 3);
  assert.equal(creditsAt(r, 0), 123);
  assert.equal(r.scenario.supply!.credits, s.credits);
});

test('Carried ammo costs zero until another pack is opened', t => {
  const s = newSurvival('normal', 7);
  s.rounds = { arrows: 1 };
  s.credits = 1.95;
  const sim = new Simulation(RAPIER, s.blueprint, survivalScenario(s));
  t.after(() => sim.free());
  assert.ok(spendShot(sim, 'arrows', 'archer-1'));
  assert.equal(sim.supply?.spent, 0);
  assert.ok(spendShot(sim, 'arrows', 'archer-1'));
  assert.equal(sim.supply?.spent, 1);
  const { events } = sim.drain();
  assert.equal(ammoSpentAt({ events }, sim.tick), 1);
  assert.equal(creditsAt({scenario: sim.s, events}, sim.tick), 0);
  assert.equal(sim.supply?.credits, 0.95);
});

test('A credit or a wood buys twenty shared standard arrows', t => {
  const state = newSurvival('normal', 13);
  const village = newVillage('normal', 17);
  const survival = new Simulation(RAPIER, state.blueprint, survivalScenario({ ...state, credits: 1 }));
  const long = new Simulation(RAPIER, village.blueprint, longScenario(village.village));
  t.after(() => { survival.free(); long.free(); });
  long.realm!.s.stock.wood = 1;
  for (const sim of [survival, long]) {
    for (let i = 0; i < 20; i++) assert.ok(spendShot(sim, 'arrows', i % 2 ? 'archer-1' : 'longbow-1'));
    assert.equal(spendShot(sim, 'arrows', 'archer-1'), false);
  }
  assert.equal(survival.supply!.spent, 1);
  assert.equal(long.realm!.s.stock.wood, 0);
});

test('One credit or resource buys a full pack of each special ammunition', t => {
  const state = newSurvival('normal', 13), village = newVillage('normal', 17);
  const survival = new Simulation(RAPIER, state.blueprint, survivalScenario({ ...state, credits: 4 }));
  const long = new Simulation(RAPIER, village.blueprint, longScenario(village.village));
  t.after(() => { survival.free(); long.free(); });
  const stock = long.realm!.s.stock;
  stock.wood = 3;
  stock.stone = 1;
  for (const [kind, qty] of [['fire', 6], ['bolts', 12], ['heavy', 4], ['stones', 4]] as const) {
    for (const sim of [survival, long]) {
      for (let i = 0; i < qty; i++) assert.ok(spendShot(sim, kind, 'unit-1'));
      assert.equal((sim.supply ?? sim.realm!.s).rounds?.[kind], 0);
    }
  }
  assert.equal(survival.supply!.spent, 4);
  assert.equal(stock.wood, 0);
  assert.equal(stock.stone, 0);
});
