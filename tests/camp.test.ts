import assert from 'node:assert/strict';
import test from 'node:test';
import { stage } from './reinforce.lab.ts';
import { HZ } from '../src/sim/tune.ts';
import type { UnitKind } from '../src/sim/model.ts';

/** Two of a kind, and a trebuchet with its crew behind the edge of the yard. */
function out(kind: UnitKind, f: (k: ReturnType<typeof stage> & { z: number; ids: string[]; e: ReturnType<ReturnType<typeof stage>['s']['engines']['bring']>; home: () => boolean }) => void) {
  const g = stage(null, [[kind, 0, 4], [kind, 2, 4]], { id: 'survival' }); try {
    const edge = g.s.s.yard.z1, z = edge + 8, e = g.s.engines.bring('trebuchet', 1.85, z, false); g.step(60); for (const u of g.us.home) u.hp = u.maxHp = 60; assert.ok(g.s.nav.cell(0, z) < 0); assert.equal(e.crew.length, 3);
    f({ ...g, z, e, ids: g.us.home.map(u => u.id), home: () => g.us.home.every(u => Math.hypot(u.x - u.home[0], u.z - u.home[2]) < 1.5) });
  } finally { g.free(); }
}
for (const kind of ['knight', 'guard', 'pikeman', 'vanguard'] as const) {
  test(`a ${kind} shown a trebuchet behind the yard wrecks it and walks home`, () => out(kind, g => {
    g.s.command({ type: 'attack', ids: g.ids, id: g.e.id }); assert.ok(g.step(40 * HZ, () => !g.e.alive), g.told()); assert.ok(g.step(30 * HZ, g.home), g.told());
  }));
  test(`a ${kind} shown one of its crew goes out for that one`, () => out(kind, g => {
    const o = g.us.find(g.e.crew[0])!; g.s.command({ type: 'attack', ids: g.ids, id: o.id }); assert.ok(g.step(40 * HZ, () => o.b.gone || o.state === 'down'), g.told()); assert.ok(g.step(30 * HZ, g.home), g.told());
  }));
}
test('soldiers sent out there stand where they were sent, and come in again when told to', () => out('knight', g => {
  for (const o of g.us.list) if (o.type === 'crew') g.us.hurt(o, 99, 'x', 'Test', 'cut'); const o = g.us.recruit('footman', 6, -8); o.hold = o.nerve = 1e9; o.hp = o.maxHp = 1e6; /* or else the battle is over */ g.step(5);
  g.s.command({ type: 'move', ids: g.ids, x: -6, y: 0, z: g.z }); assert.ok(g.step(30 * HZ, () => g.us.home.every(u => Math.hypot(u.x + 6, u.z - g.z) < 1.8)), g.told()); g.step(5 * HZ); assert.ok(g.us.home.every(u => Math.hypot(u.x + 6, u.z - g.z) < 1.8), g.told());
  assert.equal(g.said(/Nobody can stand there/), 0); assert.ok(g.us.survivors().every(u => g.s.nav.cell(u.x, u.z) >= 0), 'the next wave begins inside the yard');
  g.s.command({ type: 'move', ids: g.ids, x: 0, y: 0, z: 2 }); assert.ok(g.step(30 * HZ, () => g.us.home.every(u => Math.hypot(u.x, u.z - 2) < 2)), g.told());
}));
test('a dwarf with a barrel blows up a trebuchet out there', () => out('demolitionist', g => { g.s.command({ type: 'blast', ids: g.ids, id: g.e.id }); assert.ok(g.step(40 * HZ, () => !g.e.alive), g.told()); }));
test('somebody out there can be sent straight at a raider in the yard', () => out('knight', g => {
  for (const o of g.us.list) if (o.type === 'crew') g.us.hurt(o, 99, 'x', 'Test', 'cut'); const o = g.us.recruit('footman', -4, 0); o.hold = o.nerve = 1e9; o.hp = o.maxHp = 40; g.step(5);
  g.s.command({ type: 'move', ids: g.ids, x: -6, y: 0, z: g.z }); g.step(15 * HZ); assert.ok(g.us.home.every(u => u.z > g.z - 2), g.told());
  g.s.command({ type: 'attack', ids: g.ids, id: o.id }); assert.ok(g.step(30 * HZ, () => o.hp < 40), g.told());
}));
