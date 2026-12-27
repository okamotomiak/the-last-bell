// Orders one after another, given with Shift. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { Simulation } from '../src/sim/sim.ts';
import type { Unit, UnitKind } from '../src/sim/model.ts';
import { HZ, type SimEvent } from '../src/sim/tune.ts';
import { longScenario, newVillage } from '../src/sim/village.ts';

await RAPIER.init();
const unit = (id: string, x: number, z: number): Unit => ({ id, kind: id.split('-')[0] as UnitKind, x, y: 0, z, yaw: 0 });
const field = (units: Unit[]) => { const n = newVillage('normal', 5); n.blueprint.pieces = []; n.blueprint.fastenings = []; n.blueprint.units = units; const s = new Simulation(RAPIER, n.blueprint, longScenario(n.village)); run(s, .5); return s; };
const run = (s: Simulation, secs: number, until?: () => boolean) => { for (let i = 0; i < secs * HZ; i++) { s.step(); if (until?.()) return true; } return false; };
const man = (s: Simulation, id: string) => s.units.find(id)!, far = (a: { x: number; z: number }, x: number, z: number) => Math.hypot(a.x - x, a.z - z);
const queues = (s: Simulation): NonNullable<SimEvent['queue']>[] => s.drains().flatMap(o => o.events).flatMap(e => (e.type === 'queue' ? [e.queue!] : []));
const go = (ids: string[], x: number, z: number, then?: true) => ({ type: 'move' as const, ids, x, y: 0, z, ...(then && { then }) });

test('they go from one place to the next in the order they were told, and stay at the last', () => {
  const s = field([unit('guard-1', -2, 0), unit('guard-2', 2, 0)]), ids = ['guard-1', 'guard-2'], u = man(s, 'guard-1'); try {
    s.command(go(ids, 0, 8)); s.command(go(ids, 7, 8, true)); s.command(go(ids, 7, 0, true)); assert.deepEqual(queues(s).at(-1)!.legs.map(l => l.type === 'move' && [l.x, l.z]), [[0, 8], [7, 8], [7, 0]]);
    assert.ok(run(s, 12, () => far(u, 0, 8) < 1.5), 'first'); assert.ok(run(s, 12, () => far(u, 7, 8) < 1.5), 'second'); assert.ok(run(s, 12, () => far(u, 7, 0) < 1.5), 'third'); run(s, 6); for (const i of ids) assert.ok(far(man(s, i), 7, 0) < 2); assert.equal(queues(s).at(-1)!.legs.length, 1);
  } finally { s.free(); }
});
test('the first order with Shift is done at once when they are idle', () => {
  const s = field([unit('guard-1', 0, 0)]); try { s.command(go(['guard-1'], 0, 7, true)); assert.ok(run(s, 10, () => far(man(s, 'guard-1'), 0, 7) < 1)); } finally { s.free(); }
});
test('an order without Shift, Stop and Fall back all end the line', () => {
  for (const c of [go(['guard-1'], -6, 0), { type: 'stay' as const, ids: ['guard-1'] }, { type: 'stance' as const, stance: 'back' as const }]) {
    const s = field([unit('guard-1', 0, 0)]), u = man(s, 'guard-1'); try { s.command(go(['guard-1'], 0, 8)); s.command(go(['guard-1'], 9, 8, true)); run(s, 1); s.command(c); assert.deepEqual(queues(s).at(-1)!.legs, []); assert.ok(!run(s, 14, () => far(u, 9, 8) < 3), c.type); } finally { s.free(); }
  }
});
test('they attack first and then move on, also when the target dies on the way', () => {
  const s = field([unit('guard-1', 0, 0), unit('guard-2', 2, 0)]), ids = ['guard-1', 'guard-2'], o = s.units.recruit('footman', 0, 14); o.hp = o.maxHp = 200; o.nerve = Infinity; try {
    s.command({ type: 'attack', ids, id: o.id }); s.command(go(ids, 8, 2, true)); run(s, 3); assert.ok(man(s, 'guard-1').mem.attack === o.id); s.units.hurt(o, 9999, 'guard-1', 'Test'); assert.ok(run(s, 15, () => ids.every(i => far(man(s, i), 8, 2) < 1.8)), man(s, 'guard-1').reason);
  } finally { s.free(); }
});
test('one of them who is given something else leaves the line and the others go on', () => {
  const s = field([unit('guard-1', -2, 0), unit('guard-2', 2, 0)]); try {
    s.command(go(['guard-1', 'guard-2'], 0, 6)); s.command(go(['guard-1', 'guard-2'], 8, 6, true)); s.command(go(['guard-2'], -8, 0)); run(s, 14); assert.ok(far(man(s, 'guard-1'), 8, 6) < 1.5); assert.ok(far(man(s, 'guard-2'), -8, 0) < 1.5);
    s.command(go(['guard-1', 'guard-2'], 0, 6)); s.command(go(['guard-1', 'guard-2'], 8, 6, true)); s.command(go(['guard-2'], 0, -4, true)); run(s, 25); assert.ok(far(man(s, 'guard-1'), 8, 6) < 1.5); assert.ok(far(man(s, 'guard-2'), 0, -4) < 1.5);
  } finally { s.free(); }
});
test('a place nobody can reach is passed over', () => {
  const s = field([unit('guard-1', 0, 0)]); try { s.command(go(['guard-1'], 0, 6)); s.command({ type: 'attack', ids: ['guard-1'], id: 'nobody-9', then: true }); s.command(go(['guard-1'], -8, 0, true)); assert.ok(run(s, 24, () => far(man(s, 'guard-1'), -8, 0) < 1), man(s, 'guard-1').reason + ' ' + man(s, 'guard-1').x); } finally { s.free(); }
});
test('a demolitionist walks to a place first and then takes his barrel to a spot', () => {
  const s = field([unit('demolitionist-1', 0, -4)]), u = man(s, 'demolitionist-1'), ids = [u.id]; try {
    s.command(go(ids, -8, 0)); s.command({ type: 'blast', ids, id: null, at: [0, 0, 8], then: true }); assert.ok(!u.mem.prey); assert.ok(run(s, 15, () => far(u, -8, 0) < 1.5), 'first the place'); assert.ok(run(s, 25, () => !!u.mem.spent), u.reason); assert.ok(far(u, 0, 8) < 6, `${u.x} ${u.z}`);
  } finally { s.free(); }
});
