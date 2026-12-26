// A troll or a siege giant who goes over comes down on whoever stands there, and a wall of pikes is open until they are back.
import assert from 'node:assert/strict';
import test from 'node:test';
import { RAPIER, D, yard, Simulation } from './people.lab.ts';
import { braced } from '../src/sim/pikes.ts';
import type { Blueprint } from '../src/sim/model.ts';

/** Three ranks of five, set, and one raider before them who is tipped over: along z, -1 is onto them. */
function fall(kind: 'siegeGiant' | 'troll' | 'footman', way: number, dead = true, z = 2.6) {
  const bp = D('timber', []) as Blueprint; bp.units = Array.from({ length: 15 }, (_, i) => ({ id: `pikeman-${i + 1}`, kind: 'pikeman' as const, x: (i % 5 - 2) * .9, y: 0, z: -Math.floor(i / 5) * .95, yaw: 0 }));
  const s = new Simulation(RAPIER, bp, yard([{ t: 60, count: 1, type: 'footman' }] /* or the battle is over with him */, { duration: 200, units: ['pikeman'] })), men = s.units.home, set = () => men.filter(u => braced(s.units, u)).length;
  for (let i = 0; i < 160; i++) s.step();
  const u = s.units.recruit(kind, 0, z), hp = men.reduce((n, o) => n + o.hp, 0), before = set(); s.step(); s.drain();
  if (dead) s.units.hurt(u, 99, 'x', 'Test'); else s.units.topple(u, 'Test', null);
  const q = Math.sin(.12) * way; u.b.rb.setRotation({ x: q, y: 0, z: 0, w: Math.cos(.12) }, true); u.b.rb.setAngvel({ x: way * .6, y: 0, z: 0 }, true); u.b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
  let thrown = 0, least = 15, again = 0; const down = new Set<string>(), slams: string[] = [];
  for (let i = 0; i < 1200; i++) {
    s.step(); for (const e of s.drain().events) { if (e.type === 'slam') slams.push(e.observed); if (e.type === 'fall' && /pikeman/.test(e.id)) down.add(e.id); }
    if (i < 260) { least = Math.min(least, set()); thrown = down.size; } else if (!again && set() >= men.filter(o => o.hp > 0).length) again = i;
  }
  const r = { before, least, thrown, again, slams, alive: men.filter(o => o.hp > 0).length, harm: hp - men.reduce((n, o) => n + Math.max(0, o.hp), 0) }; s.free(); return r;
}

for (const kind of ['siegeGiant', 'troll'] as const) {
  test(`a ${kind} who dies onto the pikes knocks a hole in them, and they close it again`, () => {
    const r = fall(kind, -1); console.log(kind, r); assert.equal(r.before, 15);
    assert.ok(r.thrown >= 3 && r.thrown <= 11, `${r.thrown} thrown down`); assert.ok(r.least <= 15 - r.thrown - 2, `${r.least} pikes stay set: those beside him are jostled too`);
    assert.ok(r.harm >= 2 && r.alive >= 13, `${r.harm} harm, ${r.alive} alive`); assert.equal(r.slams.length, 1, 'he comes down once'); assert.ok(r.again > 0, 'and in the end they stand as before');
  });
  test(`a ${kind} who falls away from them does not touch them`, () => { const r = fall(kind, 1); assert.equal(r.thrown, 0); assert.equal(r.harm, 0); assert.equal(r.slams.length, 0); });
}
test('one who is only knocked over weighs as much', () => { const r = fall('siegeGiant', -1, false); assert.ok(r.thrown >= 2 && r.least <= 11, `${r.thrown} thrown, ${r.least} still set`); });
test('a footman falls on nobody', () => { const r = fall('footman', -1, true, 1.6); assert.equal(r.thrown, 0); assert.equal(r.slams.length, 0); });
