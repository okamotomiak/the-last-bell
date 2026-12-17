// What is made has to be carried home before it counts, and what lies there can burn or walk away.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { Simulation } from '../src/sim/sim.ts';
import { HZ, type SimEvent } from '../src/sim/tune.ts';
import type { Piece } from '../src/sim/model.ts';
import { BASE, GOODS, longScenario, newVillage, readLong, yieldOf, type Stock } from '../src/sim/village.ts';

type Save = ReturnType<typeof newVillage>;
const yard = (f?: (n: Save) => void) => { const n = newVillage('normal', 5); n.village.next = n.village.grow = 9999; f?.(n); return new Simulation(RAPIER, n.blueprint, longScenario(n.village)); };
const run = (s: Simulation, secs: number) => { const out: SimEvent[] = []; for (let i = 0; i < secs * HZ; i++) { s.step(); if (i % 60 === 0) out.push(...s.drain().events); } out.push(...s.drain().events); return out; };
const again = (s: Simulation) => { const r = readLong(JSON.parse(JSON.stringify({ village: s.realm!.save(), blueprint: { ...s.bp, ...s.survey() } }))); s.free(); return new Simulation(RAPIER, r.blueprint, longScenario(r.village)); };
const pile = (n: number, x: number, z: number): Piece => ({ id: `pile-${n}`, kind: 'pile', x, y: 0.1, z, yaw: 0 });
const total = (a: Stock) => GOODS.reduce((n, g) => n + a[g], 0);

test('nothing counts until it is set down on the pile', () => {
  const s = yard(), was = s.realm!.s.stock.wood; for (let i = 0; i < 40 * HZ && !s.units.home.some(u => u.mem.load); i++) s.step();
  const u = s.units.home.find(u => u.mem.load)!; assert.ok(u, 'someone carries an armful'); assert.equal(s.realm!.s.stock.wood, was); const got = run(s, 12).find(e => e.type === 'delivered' && e.id === u.id)!; assert.ok(got); assert.equal(got.other, 'pile-1'); assert.ok(s.realm!.s.stock.wood >= was + BASE.load); s.free();
});
test('a pile next door brings in more than one across the yard, about as much as the screen says', () => {
  const go = (x: number, z: number) => { const s = yard(({ village: v, blueprint: b }) => { b.pieces = b.pieces.filter(p => p.kind !== 'pile'); b.pieces.push(pile(1, x, z)); v.stock.wood = 0; }); run(s, 30); const a = s.realm!.s.stock.wood, says = s.realm!.report(true)!.ledger.income.wood; run(s, 180); const r = (s.realm!.s.stock.wood - a) / 180; s.free(); return [r, says]; };
  const [near, saysNear] = go(5, -4.6), [far, saysFar] = go(-11, -8); assert.ok(near > far * 1.25); for (const [a, b] of [[near, saysNear], [far, saysFar]]) assert.ok(Math.abs(a / b - 1) < 0.15, `${a} ${b}`);
});
test('with no pile at all goods go to the bell, where little fits', () => {
  const s = yard(({ village: v, blueprint: b }) => { b.pieces = b.pieces.filter(p => p.kind !== 'pile'); v.stock = { wood: 50, stone: 0, food: 0 }; }); assert.equal(s.realm!.cap, BASE.bare); assert.ok(run(s, 60).some(e => e.type === 'delivered' && e.other === 'bell')); assert.equal(s.realm!.s.stock.wood, BASE.bare); s.free();
});
test('a burnt pile costs its share, bit by bit, and putting it out saves the rest', () => {
  const s = yard(({ village: v, blueprint: b }) => { b.pieces.push(pile(2, 9, -3)); v.stock = { wood: 200, stone: 100, food: 0 }; v.sites['lumber-1'].want = 0; b.units = []; }); run(s, 1); const b = s.body('pile-2')!;
  b.wear = 0.4; run(s, 1); const half = s.realm!.s.stock.wood; assert.ok(half < 165 && half > 155, `${half}`); s.damage(b, 1, 'fire', 'Burnt'); const said = run(s, 1); assert.ok(b.gone); assert.ok(said.some(e => e.type === 'lost')); const left = s.realm!.s.stock.wood; assert.ok(left > 95 && left < 130, `${left}`); s.free();
});
test('raiders grab an armful from a pile nobody guards, and it comes back when they fall', () => {
  const s = yard(({ blueprint: b, village: v }) => { b.units = []; v.sites['lumber-1'].want = 0; }); const had = total(s.realm!.s.stock), L = [0, 1, 2, 3].map(i => s.units.recruit('axeman', -6 + i * 1.3, 2)); let took = 0, most = 0, u = L[0];
  for (let i = 0; i < 20 * HZ && took < 2; i++) { s.step(); const n = L.filter(u => u.mem.load).length; if (n) u = L.find(u => u.mem.load)!; took = Math.max(took, n); most = Math.max(most, L.filter(u => u.mem.load || (u.mem.job === 'raze' && u.mem.loot)).length); }
  assert.ok(took >= 2, 'they help themselves'); assert.ok(most <= 3); const now = total(s.realm!.s.stock); assert.equal(Math.round(had - now), L.filter(u => u.mem.load).length * BASE.grab); const n = total(s.realm!.save().stock); assert.ok(Math.abs(n - had) < 0.01, 'a save loses nothing');
  s.units.hurt(u, 99, 'guard-1', 'Struck'); assert.equal(Math.round(total(s.realm!.s.stock) - now), BASE.grab); run(s, 25); assert.ok(L.filter(o => o.b.gone && o.state !== 'down').length >= 1, 'the rest get away with it'); s.free();
});
test('a guarded pile is not looted', () => {
  const s = yard(({ blueprint: b }) => { b.units = [-3.9, -2.7, -1.5].map((x, i) => ({ id: `knight-${i + 1}`, kind: 'knight', x, y: 0, z: -2.6, yaw: 0 })); }); for (let i = 0; i < 3; i++) s.units.recruit('axeman', -5 + i * 1.3, 3); assert.ok(!run(s, 20).some(e => e.type === 'looted')); s.free();
});
test('armfuls survive a save, and an old siege gets a pile for free', () => {
  let s = yard(); for (let i = 0; i < 40 * HZ && !s.units.home.some(u => u.mem.load); i++) s.step(); s = again(s); assert.ok(s.realm!.s.sites['lumber-1'].waiting! >= BASE.load); const was = s.realm!.s.stock.wood; assert.ok(run(s, 20).some(e => e.type === 'delivered')); assert.ok(s.realm!.s.stock.wood > was); s.free();
  const old = newVillage('normal', 5); delete old.village.piles; delete old.village.sites['pile-1']; old.blueprint.pieces = old.blueprint.pieces.filter(p => p.kind !== 'pile'); old.village.stock.wood = 400; const r = readLong(JSON.parse(JSON.stringify(old))), p = r.blueprint.pieces.filter(p => p.kind === 'pile'); assert.equal(p.length, 1); assert.ok(Math.hypot(p[0].x, p[0].z + 7) < 7); assert.equal(r.village.stock.wood, 400);
  const lost = readLong(JSON.parse(JSON.stringify({ village: r.village, blueprint: { ...r.blueprint, pieces: r.blueprint.pieces.filter(p => p.kind !== 'pile') } }))); assert.ok(!lost.blueprint.pieces.some(p => p.kind === 'pile'), 'only once');
});
test('six metres from a pile a workplace earns a fifth to a half more than before there were piles, since raiders take some back', () => { for (const [k, was] of [['lumber', 0.85], ['quarry', 0.8], ['farm', 0.85]] as const) assert.ok(yieldOf(k, 6 - 2.2) / was > 1.05 && yieldOf(k, 6 - 2.2) / was < 1.5, `${k} ${yieldOf(k, 6 - 2.2)}`); });
