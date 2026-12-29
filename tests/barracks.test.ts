// Soldiers are ordered at a barracks: paid at once, one villager at a time, and off to the flag.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { Simulation } from '../src/sim/sim.ts';
import { HZ, type SimEvent } from '../src/sim/tune.ts';
import { SPEC } from '../src/sim/model.ts';
import { ARMS, LINE, PRICE, longScenario, newVillage, readLong } from '../src/sim/village.ts';

type Save = ReturnType<typeof newVillage>;
const yard = (f?: (n: Save) => void) => { const n = newVillage('normal', 5), v = n.village; v.next = v.grow = 9999; v.stock = { wood: 200, stone: 200, food: 200 }; v.known = ['knights', 'armour']; v.sites['lumber-1'].want = 0; v.sites['barracks-1'] = { done: 1, want: 0 }; n.blueprint.pieces.push({ id: 'barracks-1', kind: 'barracks', x: 5, y: SPEC.barracks.size[1] / 2, z: -2.5, yaw: 0 }); f?.(n); return new Simulation(RAPIER, n.blueprint, longScenario(v)); };
const run = (s: Simulation, secs: number) => { const out: SimEvent[] = []; for (let i = 0; i < secs * HZ; i++) { s.step(); if (i % 60 === 0) out.push(...s.drain().events); } out.push(...s.drain().events); return out; };
const order = (s: Simulation, kind: 'archer' | 'guard' | 'knight' = 'archer') => s.command({ type: 'train', id: 'barracks-1', kind }), site = (s: Simulation) => s.realm!.s.sites['barracks-1'], army = (s: Simulation) => s.units.home.filter(u => u.type !== 'villager' && !u.b.gone && u.state !== 'down');

test('a villager goes in, a soldier comes out and walks to the flag', () => {
  const s = yard(), n = s.realm!.people, v = s.realm!.villagers.length; s.command({ type: 'flag', id: 'barracks-1', x: -4, y: 0, z: 1 }); order(s); order(s);
  assert.equal(s.realm!.s.stock.food, 200 - 2 * PRICE.archer.food!, 'paid at once'); run(s, 1); assert.equal(s.realm!.villagers.filter(u => u.mem.arms).length, 1, 'one at a time');
  const recruit = s.realm!.villagers.find(u => u.mem.arms)!.id;
  let inside = 0; for (let i = 0; i < 40 * HZ && army(s).length < 2; i++) { s.step(); inside = Math.max(inside, s.realm!.villagers.filter(u => u.mem.hidden === 'barracks-1').length); } assert.equal(inside, 1); assert.equal(s.realm!.people, n); assert.equal(s.realm!.villagers.length, v - 1);
  assert.equal(army(s).find(u => u.type === 'archer')!.b.nameId, recruit);
  const saved = readLong(JSON.parse(JSON.stringify({ village: s.realm!.save(), blueprint: { ...s.bp, ...s.survey() } })));
  assert.equal(saved.blueprint.units.find(u => u.kind === 'archer')!.nameId, recruit);
  run(s, 30); const two = army(s).filter(u => u.type === 'archer'); assert.equal(two.length, 2); for (const u of two) { assert.ok(Math.hypot(u.x + 4, u.z - 1) < 1.8, `${u.x} ${u.z}`); assert.equal(u.maxHp, s.units.home.find(o => o.id === two[0].id)!.maxHp); } assert.ok(Math.hypot(two[0].x - two[1].x, two[0].z - two[1].z) > 0.7, 'not in one spot');
  s.command({ type: 'sell', id: two[0].id });
  assert.ok(s.realm!.villagers.some(u => u.b.nameId === recruit), 'the veteran returns under the same name');
  s.free();
});
test('calling an order off pays it back, the first one too', () => {
  const s = yard(); order(s); order(s, 'guard'); run(s, 5); assert.ok(site(s).left! < ARMS.archer!, 'the first has begun'); s.command({ type: 'untrain', id: 'barracks-1', at: 0 }); s.command({ type: 'untrain', id: 'barracks-1', at: 0 }); assert.deepEqual(s.realm!.s.stock, { wood: 200, stone: 200, food: 200 }); run(s, 3); assert.equal(army(s).length, 1); assert.ok(s.realm!.villagers.every(u => !u.mem.arms && !u.mem.hidden)); s.free();
});
test('a barracks that falls pays back what was waiting, and nobody is lost for good inside', () => {
  const s = yard(); order(s); order(s, 'knight'); run(s, 5); const n = s.realm!.people; s.damage(s.body('barracks-1')!, 1, 'axeman-1', 'Pulled down'); run(s, 2); assert.deepEqual(s.realm!.s.stock, { wood: 200, stone: 200, food: 200 }); assert.equal(s.realm!.people, n); assert.ok(s.realm!.villagers.every(u => !u.mem.arms && !u.mem.hidden)); s.free();
});
test('if the one on the way falls, the next one goes', () => {
  const s = yard(); order(s); run(s, 1); const u = s.realm!.villagers.find(u => u.mem.arms)!; s.units.hurt(u, 9, 'footman-1', 'Cut down', 'cut'); run(s, 25); assert.equal(army(s).filter(u => u.type === 'archer').length, 1); s.free();
});
test('orders go on while raiders are in', () => {
  const s = yard(({ village: v }) => { v.raid = [{ type: 'footman', x: -6, z: -2, hp: 30 }]; }); order(s); let hid = false, got = false; for (let i = 0; i < 25 * HZ && !got; i++) { s.step(); hid ||= s.realm!.hiding; got = army(s).some(u => u.type === 'archer'); } assert.ok(hid); assert.ok(got); s.free();
});
test('what cannot be ordered costs nothing', () => {
  const s = yard(({ village: v }) => { v.known = []; v.stock.food = 1e4; v.stock.wood = 1e4; }), no = (f: () => void, why: RegExp) => { const was = JSON.stringify(s.realm!.s.stock); f(); assert.ok(run(s, 0.1).some(e => e.type === 'refused' && why.test(e.observed)), String(why)); assert.equal(JSON.stringify(s.realm!.s.stock), was); };
  s.realm!.s.sites['lumber-1'].want = 0; no(() => order(s, 'knight'), /Knights/); no(() => s.command({ type: 'train', id: 'house-1', kind: 'archer' }), /barracks first/); no(() => s.command({ type: 'build', pieces: [], fastenings: [], units: [{ id: 'archer-9', kind: 'archer', x: 0, y: 0, z: 0, yaw: 0 }] }), /at the barracks/); for (let i = 0; i < LINE; i++) order(s); no(() => order(s), /waiting here/); s.free();
});
test('orders, the time left and the flag are saved', () => {
  const s = yard(); s.command({ type: 'flag', id: 'barracks-1', x: 0, y: 0, z: 2 }); order(s); order(s, 'guard'); run(s, 5); const r = readLong(JSON.parse(JSON.stringify({ village: s.realm!.save(), blueprint: { ...s.bp, ...s.survey() } }))), a = r.village.sites['barracks-1']; assert.deepEqual(a.queue, ['archer', 'guard']); assert.ok(a.left! < ARMS.archer!); assert.ok(Math.hypot(a.flag![0], a.flag![2] - 2) < 0.4); s.free();
  const t = new Simulation(RAPIER, r.blueprint, longScenario(r.village)); run(t, 40); assert.equal(army(t).length, 3); t.free();
});
test('an active workshop next door keeps its people while somebody in the fields can go', () => {
  const s = yard(n => {
    const v = n.village;
    v.known.push('masonry', 'mortar');
    v.study = { id: 'great', left: 50 };
    v.sites['lumber-1'].want = 2; v.sites['study-1'] = { done: 1, want: 2 }; Object.assign(n.blueprint.pieces.find(p => p.id === 'lumber-1')!, { x: -10, z: -4 }); n.blueprint.pieces.push({ id: 'study-1', kind: 'study', x: 9, y: SPEC.study.size[1] / 2, z: -2.5, yaw: 0 }); });
  run(s, 12); const at = (k: string) => s.realm!.villagers.filter(u => u.mem.site === k).length; assert.equal(at('study-1'), 2); assert.equal(at('lumber-1'), 2);
  const idle = s.realm!.villagers.length - 4; for (let i = 0; i <= idle; i++) order(s); run(s, 25 * (idle + 1)); assert.equal(army(s).filter(u => u.type === 'archer').length, idle + 1); assert.equal(at('study-1'), 2); assert.equal(at('lumber-1'), 1); s.free();
});
test('the draft takes from the trade with plenty, not the last woodcutter', () => {
  const s = yard(n => { const v = n.village; v.stock = { wood: 60, stone: 200, food: 200 }; v.sites['lumber-1'].want = 1; v.sites['quarry-1'] = { done: 1, want: 2 }; n.blueprint.pieces.push({ id: 'quarry-1', kind: 'quarry', x: -10, y: SPEC.quarry.size[1] / 2, z: -4, yaw: 0 }); });
  run(s, 12); const at = (k: string) => s.realm!.villagers.filter(u => u.mem.site === k).length, idle = s.realm!.villagers.length - 3; assert.equal(at('quarry-1'), 2);
  for (let i = 0; i <= idle; i++) order(s); run(s, 30 * (idle + 1)); assert.equal(army(s).filter(u => u.type === 'archer').length, idle + 1); assert.equal(at('lumber-1'), 1, 'wood goes on'); assert.equal(at('quarry-1'), 1); s.free();
});

test('Longbow pairs reserve two places and pay once, with individual refunds', t => {
  const s = yard(n => n.village.known.push('fletching'));
  t.after(() => s.free());
  const pair = () => s.command({ type: 'train', id: 'barracks-1', kind: 'longbow' });
  const hall = site(s), stock = s.realm!.s.stock;
  hall.queue = Array(LINE - 1).fill('guard');
  pair();
  assert.equal(hall.queue.length, LINE - 1);
  assert.equal(stock.wood, 200);
  hall.queue = [];
  pair();
  assert.deepEqual(hall.queue, ['longbow', 'longbow']);
  assert.equal(stock.wood, 184);
  assert.equal(stock.food, 180);
  s.command({ type: 'untrain', id: 'barracks-1', at: 1 });
  assert.equal(stock.wood, 192);
  assert.equal(stock.food, 190);
  s.command({ type: 'untrain', id: 'barracks-1', at: 0 });
  assert.equal(stock.wood, 200);
  assert.equal(stock.food, 200);
  pair();
  run(s, 55);
  assert.equal(army(s).filter(u => u.type === 'longbow').length, 2);
});
