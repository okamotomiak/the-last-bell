import assert from 'node:assert/strict';
import test from 'node:test';
import { blank } from '../src/game/designer.ts';
import { DesignTest } from '../src/game/designerTest.ts';
import { headcount, moveTo, readSiege, siegeScenario, SIEGE0 } from '../src/game/siege.ts';
import { LAST_WAVE, scoreKey, TROOP_COST, waveBudget } from '../src/sim/armies.ts';
import { scout } from '../src/sim/commander.ts';
import { INFERNAL_RIDERS, runError } from '../src/sim/model.ts';
import { INFERNAL, isInfernalKind } from '../src/sim/roster.ts';
import { Simulation } from '../src/sim/sim.ts';
import { applyResult, newSurvival, parseSurvival, survivalScenario } from '../src/sim/survival.ts';
import { SETTLE, tickOf, type SimEvent } from '../src/sim/tune.ts';
import { longScenario, newVillage, readLong } from '../src/sim/village.ts';
import { RAPIER } from './lab.ts';

test('The Infernal Host brings every troop to the Survival finale, including on No Mercy', () => {
  for (const difficulty of ['easy', 'normal', 'hard'] as const) for (const merciless of [true, false]) for (let seed = 0; seed < 12; seed++) {
    const sc = survivalScenario({
      ...newSurvival(difficulty, seed, 'infernal', merciless), wave: LAST_WAVE, scouted: scout([], []),
      intel: { side: 'left', waves: LAST_WAVE - 1, best: 'imp', threat: 'traps', returns: {} },
    });
    assert.deepEqual(new Set(sc.groups.map(g => g.type)), new Set(INFERNAL));
    assert.equal(sc.engines?.length ?? 0, 0);
    const points = sc.groups.reduce((n, g) => n + (isInfernalKind(g.type) ? TROOP_COST[g.type] * g.count : 0), 0);
    assert.ok(points <= waveBudget(LAST_WAVE, difficulty, false));
  }
});

test('Survival remembers the army, counts its dead and keeps a separate score', () => {
  const start = newSurvival('normal', 17, 'infernal', true);
  const events = INFERNAL.map(k => ({ type: 'down', tick: tickOf(20), id: k + '-1' } as SimEvent));
  const next = applyResult(start, { won: true, reason: 'The bell still stands', tick: tickOf(90), events, survey: start.blueprint });
  const loaded = parseSurvival(JSON.parse(JSON.stringify(next)));
  assert.equal(loaded.army, 'infernal');
  assert.equal(loaded.history[0].down, INFERNAL.length);
  assert.notEqual(scoreKey('normal', loaded.army, true), scoreKey('normal', 'fantasy', true));
});

test('The Long Siege round-trips damaged and broken belfries without refilling them', () => {
  const { village, blueprint } = newVillage('normal', 17, 'infernal');
  const raider = { type: 'infernalGolem' as const, hp: 20, x: 0, z: 12 };
  for (const [crew, carriage] of [[2, 3], [0, 0], [0, 6]]) {
    village.raid = [{ ...raider, crew, carriage }];
    const s = new Simulation(RAPIER, blueprint, longScenario(readLong({ village, blueprint }).village));
    try {
      assert.equal(s.units.activeRaiders(), 1 + crew);
      const saved = readLong(JSON.parse(JSON.stringify({ village: s.realm!.save(), blueprint })));
      assert.equal(saved.village.army, 'infernal');
      assert.equal(saved.village.raid[0].crew, crew);
      assert.equal(saved.village.raid[0].carriage, carriage);
    } finally { s.free(); }
  }
  for (const [crew, carriage] of [[INFERNAL_RIDERS + 1, 4], [1, 0], [0, 7]]) {
    village.raid = [{ ...raider, crew, carriage }];
    assert.throws(() => readLong({ village, blueprint }), /riders|belfry/);
  }
});

test('Reopening a Long Siege preserves the Reaper’s lantern and healing limit', () => {
  const { village, blueprint } = newVillage('normal', 17, 'infernal');
  village.raid = [{ type: 'soulReaper', hp: 4, x: 0, z: 12, souls: 6 }];
  const s = new Simulation(RAPIER, blueprint, longScenario(readLong({ village, blueprint }).village));
  try {
    assert.equal(s.realm!.save().raid[0].souls, 6);
    assert.ok(s.drain().events.some(e => e.infernal === 'soul' && e.power === 6));
  } finally { s.free(); }
  village.raid[0].souls = 7;
  assert.throws(() => readLong({ village, blueprint }), /soul/);
});

test('The Sandbox example includes all ten types, seated Imps and a playable garrison', () => {
  const siege = readSiege(JSON.parse(JSON.stringify(moveTo(SIEGE0, 'infernal'))));
  const sc = siegeScenario(siege);
  assert.equal(headcount(siege), 10 + INFERNAL_RIDERS);
  assert.deepEqual(sc.groups.map(g => g.type), [...INFERNAL]);
  assert.ok(sc.starter.units.length && sc.starter.pieces.length);
  assert.equal(runError(sc.starter, sc), null);
});

test('The Trap Designer sends the selected Infernal unit through the test yard', () => {
  for (const kind of INFERNAL) {
    const trial = new DesignTest(RAPIER, blank(), [0, 0, 4.5], kind);
    try {
      assert.equal(trial.advance(SETTLE + 2).blocked, false);
      assert.equal(trial.sim.units.raiders[0]?.type, kind);
    } finally { trial.free(); }
  }
});
