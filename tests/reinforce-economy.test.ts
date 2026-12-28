// What the reinforcements cost, when they come, and that saves and everybody else stay as they were.
import assert from 'node:assert/strict';
import test from 'node:test';
import RAPIER from '@dimforge/rapier3d-compat';
import { Simulation } from '../src/sim/sim.ts';
import { TROOP_COST, waveBudget } from '../src/sim/armies.ts';
import { bespeak, CALLS, newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { HELP, longScenario, newVillage, readLong, waveOf } from '../src/sim/village.ts';
import { humanName } from '../src/game/names.ts';
import { HZ } from '../src/sim/tune.ts';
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

test('in the Long Siege the eagles stay for one wave: the next one ends it, and a call just before a wave is for that one', () => {
  for (const eve of [false, true]) { const n = newVillage('normal', 3), s = new Simulation(RAPIER, n.blueprint, longScenario(n.village)), R = s.realm!, step = (secs: number) => { for (let i = 0; i < secs * HZ; i++) s.step(); }, up = () => s.units.list.filter(u => u.type === 'giantEagle' && !u.b.gone && u.reason !== 'Flying home').length; try {
    R.s.known = ['eyrie']; R.s.stock.food = 100; step(1); const foe = s.units.recruit('shield', 0, 12); foe.hp = foe.maxHp = 999; R.s.next = eve ? 10 : 40; /* they leave a shield bearer alone */
    s.command({ type: 'summon', who: 'eagle' }); step(8); assert.equal(up(), 2); const wave = R.s.wave; while (R.s.wave === wave) s.step(); step(2); assert.equal(up(), eve ? 2 : 0, `called ${eve ? 'on the eve' : 'during'} of it`);
  } finally { s.free(); } }
});
test('in the Long Siege eagles called in a quiet moment wait for the wave', () => {
  const n = newVillage('normal', 3), s = new Simulation(RAPIER, n.blueprint, longScenario(n.village)), R = s.realm!, up = () => s.units.list.filter(u => u.type === 'giantEagle' && !u.b.gone).length; try {
    R.s.known = ['eyrie']; R.s.stock.food = 100; s.step(); R.s.next = 40; s.command({ type: 'summon', who: 'eagle' }); for (let i = 0; i < 38 * HZ; i++) s.step(); assert.equal(up(), 2);
  } finally { s.free(); }
});
