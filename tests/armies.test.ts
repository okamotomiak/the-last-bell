import assert from 'node:assert/strict';
import test from 'node:test';
import { RAPIER, D, row, yard, posts, Simulation } from './people.lab.ts';
import { newSurvival, parseSurvival, survivalScenario } from '../src/sim/survival.ts';
import { longScenario, newVillage, readLong, waveOf } from '../src/sim/village.ts';
import { scoreKey } from '../src/sim/armies.ts';

test('both campaigns keep classic saves and separate scores by army', () => {
  const old = newSurvival('normal', 8), long = newVillage('normal', 8);
  delete old.army;
  delete long.village.army;
  assert.equal(parseSurvival(old).army, 'classic');
  assert.equal(readLong(long).village.army, 'classic');
  assert.equal(scoreKey('hard'), 'hard');
  assert.notEqual(scoreKey('hard', 'fantasy'), scoreKey('hard', 'zombies'));
  assert.throws(() => parseSurvival({ ...old, army: 'bogus' }));
  assert.throws(() => readLong({ ...long, village: { ...long.village, army: 'bogus' } }));
  for (const army of ['zombies', 'fantasy'] as const) {
    assert.equal(parseSurvival(newSurvival('hard', 8, army)).army, army);
    assert.equal(readLong(newVillage('hard', 8, army)).village.army, army);
  }
});

test('zombies stay exclusive and mixed fantasy ranks scale through endless waves', () => {
  for (const d of ['easy', 'normal', 'hard'] as const) for (const army of ['zombies', 'fantasy'] as const) {
    const sv = newSurvival(d, 20, army);
    for (const wave of [1, 2, 3, 5, 10, 11, 20, 80]) {
      sv.wave = wave;
      const sc = survivalScenario(sv), village = waveOf(20, wave, d, army);
      const heads: typeof village.people = {};
      for (const g of sc.groups) heads[g.type!] = g.count;
      for (const [people, cap] of [[heads, 45], [village.people, 30]] as const) {
        assert.ok(Object.values(people).every(v => v > 0 && Number.isInteger(v)));
        assert.ok(Object.values(people).reduce((a, b) => a + b, 0) <= cap);
        if (army === 'zombies') {
          assert.deepEqual(Object.keys(people), ['zombie']);
          assert.equal(sc.engines!.length + village.engines.length, 0);
        } else {
          assert.ok(people.orc && people.footman && !people.zombie);
          if (wave >= 3) assert.ok(people.troll && people.shield && people.bowman);
        }
      }
    }
  }
});

function wall() {
  const sv = newSurvival('normal', 7, 'zombies');
  const timber = D('timber', row('post', 17, -6.2, .775, 1.5));
  Object.assign(sv.blueprint, { pieces: timber.pieces, fastenings: timber.fastenings });
  return new Simulation(RAPIER, sv.blueprint, survivalScenario(sv), {});
}

test('the horde crosses intact posts on living supports without creating a ladder', () => {
  const s = wall();
  try {
    const crossed = new Set<string>();
    let highest = 0, passed = false;
    for (let i = 0; i < 780; i++) {
      s.step();
      for (const u of s.units.raiders) {
        if (u.climb) {
          assert.ok(s.units.raiders.filter(o => o.state === 'climb' && !o.climb && o.hp > 0).length >= 3);
          crossed.add(u.id); highest = Math.max(highest, s.units.feet(u));
        }
        if (crossed.has(u.id) && u.z < 1 && !u.climb) passed = true;
      }
    }
    assert.ok(crossed.size >= 2 && highest > 2.3 && passed);
    assert.equal(s.nav.links.length, 0);
    assert.equal(s.units.ladders.list.length, 0);
    assert.ok(s.bp.pieces.every(p => s.body(p.id) && !s.body(p.id)!.gone));
  } finally { s.free(); }
});

test('removing a live support collapses the pile and drops the climber', () => {
  const s = wall();
  try {
    for (let i = 0; i < 700 && !s.units.raiders.some(u => u.climb && s.units.feet(u) > .7); i++) s.step();
    const climber = s.units.raiders.find(u => u.climb)!;
    const support = s.units.raiders.find(u => !u.climb && u.state === 'climb')!;
    assert.ok(climber && support);
    s.units.hurt(support, 99, 'guard-1', 'Hit at the base');
    s.step();
    assert.equal(climber.climb, null);
    assert.equal(climber.state, 'fallen');
    assert.equal(support.state, 'down');
  } finally { s.free(); }
});

for (const army of ['zombies', 'fantasy'] as const) test('Long Siege spawns and restores ' + army, () => {
  const { village, blueprint } = newVillage('normal', 29, army);
  village.wave = 3; village.next = .1;
  const s = new Simulation(RAPIER, blueprint, longScenario(village));
  try {
    for (let i = 0; i < 205; i++) s.step();
    const types = s.units.raiders.map(u => u.type);
    if (army === 'zombies') assert.ok(types.length > 4 && types.every(t => t === 'zombie'));
    else {
      assert.ok(types.includes('orc') && types.includes('troll') && types.includes('footman'));
      const troll = s.units.raiders.find(u => u.type === 'troll')!;
      assert.ok(troll.hp > 8 && troll.mass > 180);
    }
    const save = readLong({ village: s.realm!.save(), blueprint });
    assert.equal(save.village.army, army);
    assert.equal(save.village.wave, 4);
    assert.deepEqual(save.village.raid.map(u => u.type), types);
    const loaded = new Simulation(RAPIER, save.blueprint, longScenario(save.village));
    try { assert.deepEqual(loaded.units.raiders.map(u => u.type), types); } finally { loaded.free(); }
  } finally { s.free(); }
});


test('trolls reach timber later but breach it faster than orcs', () => {
  function breach(type: 'troll' | 'orc') {
    const s = new Simulation(RAPIER, D('timber', posts()), yard([{ type, t: 0, count: 1 }]));
    try {
      for (let i = 0; i < 1500 && !s.ended; i++) s.step();
      const { events } = s.drain();
      const start = events.find(e => e.type === 'chop')?.tick;
      const end = events.find(e => e.type === 'reroute')?.tick;
      assert.ok(start && end && end > start && events.some(e => e.type === 'captured'));
      return { start, duration: end - start };
    } finally { s.free(); }
  }
  const troll = breach('troll'), orc = breach('orc');
  assert.ok(troll.start > orc.start && troll.duration < orc.duration);
});
