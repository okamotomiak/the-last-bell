// What the reinforcements cost, when they come, and that saves and everybody else stay as they were.
import assert from 'node:assert/strict';
import test from 'node:test';
import RAPIER from '@dimforge/rapier3d-compat';
import { Simulation } from '../src/sim/sim.ts';
import { TROOP_COST, waveBudget } from '../src/sim/armies.ts';
import { bespeak, CALLS, newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { HELP, longScenario, newVillage, readLong, waveOf } from '../src/sim/village.ts';
import { humanName } from '../src/game/names.ts';
import type { RaiderType } from '../src/sim/model.ts';

await RAPIER.init();
const NEW = { classic: ['batSwarm', 'sapper', 'stealthGrappler', 'mountedArcher'], fantasy: ['powderGoblin', 'harpy', 'necromancer', 'siegeGiant', 'wyvern'], zombies: [] } as Record<string, string[]>;

test('new raiders join their own army only, late enough, and never take more than a third of a raid', () => {
  for (const army of ['classic', 'fantasy', 'zombies'] as const) {
    const met = new Set<string>();
    for (const seed of [3, 17]) for (let wave = 1; wave <= 40; wave++) {
      const sv = { ...newSurvival('normal', seed, army), wave }, survival = survivalScenario(sv).groups.map(g => [g.type!, g.count] as const), long = Object.entries(waveOf(seed, wave, 'normal', army).people);
      for (const [groups, village] of [[survival, false], [long, true]] as const) {
        const guests = groups.filter(([t]) => Object.values(NEW).flat().includes(t)), cost = guests.reduce((n, [t, c]) => n + c * TROOP_COST[t as RaiderType], 0);
        for (const [t] of guests) { assert.ok(NEW[army].includes(t), `${t} among ${army}`); met.add(t); }
        assert.ok(cost <= waveBudget(wave, 'normal', village) / 3 + .01, `${army} ${wave}: ${cost}`); if (wave < 4) assert.equal(guests.length, 0);
      }
    }
    assert.deepEqual([...met].sort(), [...NEW[army]].sort());
  }
});
test('a call is bought once, can be given back, and reaches the battle', () => {
  const s = { ...newSurvival('normal', 5), wave: 9, credits: 200 }; assert.equal(typeof bespeak({ ...s, wave: 1 }, 'horn'), 'string'); assert.equal(typeof bespeak({ ...s, credits: 1 }, 'horn'), 'string');
  const had = bespeak(s, 'horn'); assert.ok(typeof had !== 'string'); assert.equal(had.credits, 200 - CALLS.horn.price); assert.equal(survivalScenario(had).calls?.horn, 1);
  const back = bespeak(had, 'horn'); assert.ok(typeof back !== 'string'); assert.equal(back.credits, 200); assert.ok(!back.calls?.horn);
});
test('in the long siege help costs goods, needs its idea and a rest, and a save remembers that', () => {
  const n = newVillage('normal', 5), s = new Simulation(RAPIER, n.blueprint, longScenario(n.village)); try {
    const R = s.realm!, said = () => s.drains().flatMap(o => o.events), blow = () => { s.command({ type: 'summon', who: 'horn' }); s.step(); return said(); };
    for (let i = 0; i < 60; i++) s.step(); s.drains(); R.s.stock = { wood: 500, stone: 500, food: 500 };
    assert.ok(!blow().some(e => e.type === 'order')); assert.ok(R.s.stock.food > 490);
    R.s.known.push('knights'); assert.ok(blow().some(e => e.type === 'order' && e.other === 'horn')); assert.ok(R.s.stock.food <= 501 - HELP.horn.price.food!);
    const food = R.s.stock.food; assert.ok(blow().some(e => e.type === 'refused')); assert.ok(R.s.stock.food >= food - 1);
const kept = readLong(JSON.parse(JSON.stringify({ village: R.s, blueprint: n.blueprint }))).village; assert.ok((kept.called?.horn ?? 0) > R.s.time);
  } finally { s.free(); }
});
test('nobody who had a name got a new one', () => {
  assert.deepEqual(['guard-1', 'archer-2', 'knight-3', 'footman-4'].map(id => humanName({ id } as never)), ['Johnny Lumberbutt', 'Kit Oatcake', 'Bran Bramble', 'Robin Longjohns']);
});
