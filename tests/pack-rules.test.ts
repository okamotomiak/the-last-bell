// War dogs that run loose together: whom they spare, what they hunt, how a kennel lets them out, and their chances against a beast.
import assert from 'node:assert/strict'; import test from 'node:test'; import R from '@dimforge/rapier3d-compat';
import { bench, blank, openDesign, stock } from '../src/game/designer.ts'; import { DesignTest } from '../src/game/designerTest.ts'; import { starterPlans } from '../src/game/starterPlans.ts'; import { runError } from '../src/sim/model.ts'; import { packOdds } from '../src/sim/packFight.ts'; import { SETTLE } from '../src/sim/tune.ts'; import { pack, type Foe } from './packs.ts';
await R.init();
/** Loose dogs, a guard of the castle beside them and, if asked for, a raider a little further off. */
function loose(dogs: number, raider?: [number, number]) {
  const bp = blank(), ids = Array.from({ length: dogs }, (_, i) => { const p = stock(bp, 'dog'); Object.assign(p, { id: `plank-${i + 1}`, x: i * 1.1 - .5, y: .5, z: 0 }); bp.pieces.push(p); return p.id; }); bp.units.push({ kind: 'guard', id: 'guard-1', x: 0, y: 0, z: -2.2, yaw: 0 });
  const d = new DesignTest(R, bp, raider && [raider[0], 0, raider[1]]); return { d, ids };
}
test('a lone dog bites whoever is nearest, a pack spares the people of the castle and they spare it', t => {
  const a = loose(1), b = loose(3); t.after(() => { a.d.free(); b.d.free(); }); const bit = a.d.advance(600).data.events, safe = b.d.advance(600).data.events;
  assert.ok(bit.some(e => e.type === 'hurt' && (e.id === 'guard-1' || e.id === a.ids[0])), 'the lone dog and the guard fight'); assert.ok(!safe.some(e => (e.type === 'hurt' || e.type === 'down')), 'nobody is hurt');
});
test('a pack goes for the beast first, though a man is nearer, and all for the same one', t => {
  const { d, ids } = loose(3, [0, 4]); t.after(() => d.free()); const us = d.sim.units; for (let i = 0; i < SETTLE - 2; i++) d.sim.step(); const w = us.recruit('warg', 3, 7), seen = new Set<unknown>(); for (let i = 0; i < 30; i++) { d.sim.step(); for (const id of ids) seen.add(us.find(id)!.mem.prey); }
  assert.ok(seen.has(w.id)); assert.ok(!seen.has('footman-1'), `they hunt ${[...seen]}`);
});
test('the kennel is legal, and one tripwire lets three dogs out, that run as a pack', t => {
  const bp = openDesign(starterPlans().find(s => s.plan.name === 'War dog kennel')!.plan); if (typeof bp === 'string') assert.fail(bp); assert.equal(runError(bp, bench), null); const ids = bp.pieces.filter(p => p.gear?.kind === 'dog').map(p => p.id); assert.equal(ids.length, 3);
  const d = new DesignTest(R, bp, [0, 0, 6]); t.after(() => d.free()); const us = d.sim.units; d.advance(SETTLE + 6); for (const id of ids) assert.ok(Math.abs(us.find(id)!.z + 2) < .2, 'they wait inside'); const { events } = d.advance(900).data;
  assert.ok(events.some(e => e.type === 'gate')); assert.ok(events.some(e => e.id === 'footman-1' && ids.includes(e.other!) && e.type === 'down'), 'the raider falls to them'); for (const id of ids) { const u = us.find(id); assert.ok(!u || u.b.gone || Math.abs(u.x) > 1.5 || u.z > 0 || u.z < -4, `${id} is out`); }
});
test('each dog more makes all of them stronger, and wounds count', () => {
  const at = (n: number, hp: number, bite: number) => Math.round(packOdds(Array(n).fill(3), hp, bite) * 100);
  assert.deepEqual([2, 3, 4].map(n => at(n, 4, 3)), [50, 69, 80]); assert.deepEqual([2, 3, 4].map(n => at(n, 9, 4)), [25, 43, 57]); assert.deepEqual([2, 3, 4].map(n => at(n, 6, 4)), [33, 53, 67]);
  assert.deepEqual([2, 3, 4].map(n => at(n, 12, 3)), [25, 43, 57], 'a troll'); assert.deepEqual([2, 3, 4].map(n => at(n, 16, 3)), [20, 36, 50], 'a siege giant');
  assert.ok(packOdds([3, 3, 1], 4, 3) < packOdds([3, 3, 3], 4, 3)); assert.ok(packOdds([3, 3, 3], 2, 3) > packOdds([3, 3, 3], 4, 3));
});
test('two dogs or more fight every beast as a pack, and seldom twice alike', () => {
  const stories = new Set<string>(); for (const [n, foe, seed] of [[2, 'warg', 1], [4, 'warg', 2], [3, 'zombear', 1], [3, 'zombear', 3], [3, 'bear', 4], [2, 'bear', 5]] as [number, Foe, number][]) {
    const x = pack(n, foe, seed); assert.ok(x.beats.length > 1, `${n} dogs and a ${foe}`); assert.ok(x.beats.some(b => b.dogs === n), "all of them join in"); assert.ok(x.over > x.from + 300); stories.add(x.story); assert.equal(pack(n, foe, seed).story, x.story, 'the same battle twice'); }
  assert.equal(stories.size, 6);
});
test('a troll and a siege giant fight a pack to the death, and no move comes back too often', () => {
  const ends = new Set<string>(); for (const [n, foe, seed] of [[4, 'troll', 11], [4, 'troll', 15], [2, 'troll', 21], [3, 'siegeGiant', 17], [3, 'siegeGiant', 20], [4, 'siegeGiant', 12]] as [number, Foe, number][]) {
    const x = pack(n, foe, seed), what = `${n} dogs and a ${foe}, seed ${seed}: ${x.story}`; assert.ok(x.beats.length > 1 && x.beats[0].dogs > 1, what); const beast = x.beast.hp <= 0, dogs = x.dogs.filter(d => d.hp <= 0).length; assert.ok(beast || dogs, what); ends.add(beast ? 'beast' : 'dogs');
    x.beats.forEach((b, i) => assert.ok(b.name !== x.beats[i - 1]?.name || /dies/.test(b.name), what)); }
  assert.equal(ends.size, 2, 'either side can win');
});
