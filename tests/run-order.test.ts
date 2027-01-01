// Told to run: a double right click. They get there sooner and pay for it with their wind. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { Simulation } from '../src/sim/sim.ts';
import type { Unit, UnitKind } from '../src/sim/model.ts';
import { HZ, type Command } from '../src/sim/tune.ts';
import { longScenario, newVillage } from '../src/sim/village.ts';
import { running, SPENT } from '../src/sim/wind.ts';

await RAPIER.init();
const unit = (id: string, x: number, z: number): Unit => ({ id, kind: id.split('-')[0] as UnitKind, x, y: 0, z, yaw: 0 });
const field = (units: Unit[]) => { const n = newVillage('normal', 5); n.blueprint.pieces = []; n.blueprint.fastenings = []; n.blueprint.units = units; const s = new Simulation(RAPIER, n.blueprint, longScenario(n.village)); go(s, .5); return s; };
const go = (s: Simulation, secs: number, until?: () => boolean) => { for (let i = 0; i < secs * HZ; i++) { if (until?.()) return i / HZ; s.step(); } return secs; };
const to = (id: string, z: number, more: object = {}) => ({ type: 'move', ids: [id], x: 0, y: 0, z, ...more }) as Command;

for (const kind of ['guard', 'knight', 'pikeman', 'archer', 'mason'] as const) test(`a ${kind} told to run is there sooner and out of breath, and one who walks is not`, () => {
  const trip = (run: boolean) => { const s = field([unit(`${kind}-1`, 0, -6)]), u = s.units.home[0]; try { s.command(to(u.id, 14, run ? { run: true } : {})); const t = go(s, 20, () => !u.mem.march); return { t, left: u.stamina, told: s.drain().winds.length }; } finally { s.free(); } };
  const walk = trip(false), run = trip(true); assert.ok(run.t < walk.t * .75, `${run.t} s at a run, ${walk.t} s walking`);
  assert.equal(walk.left, 1); assert.ok(run.left < .85 && run.left > .5, `${run.left}`); assert.ok(run.told > 0);
});
test('out of breath they walk the rest, and the next plain order is at a walk', () => {
  const s = field([unit('guard-1', 0, -6)]), u = s.units.home[0]; try {
    u.stamina = SPENT + .05; s.command(to(u.id, 14, { run: true })); s.step(); assert.ok(running(u)); go(s, 3); assert.ok(!running(u) && u.mem.march, 'he is still on the way'); assert.ok(u.stamina > SPENT - .02);
    u.stamina = 1; s.command(to(u.id, 14, { run: true })); assert.ok(running(u)); s.command(to(u.id, 10)); assert.ok(!running(u)); s.command(to(u.id, 14, { run: true })); s.command({ type: 'stay', ids: [u.id] }); assert.ok(!running(u));
  } finally { s.free(); }
});
test('they can run at a raider, and a troll never runs', () => {
  const s = field([unit('guard-1', 0, -6)]), u = s.units.home[0]; try {
    const o = s.units.recruit('footman', 0, 14); s.command({ type: 'attack', ids: [u.id], id: o.id, run: true }); assert.ok(running(u)); assert.ok(!running({ ...u, type: 'troll' }));
  } finally { s.free(); }
});
test('with Shift the second click turns the last order into a run instead of adding one', () => {
  const s = field([unit('guard-1', 0, -6)]), u = s.units.home[0]; try {
    s.command(to(u.id, 0, { then: true })); s.command(to(u.id, 0, { then: true, run: true })); assert.ok(running(u), 'the first order is under way, so he runs at once');
    s.command(to(u.id, 10, { then: true })); s.command(to(u.id, 10, { then: true, run: true })); const q = s.drain().events.filter(e => e.queue).at(-1)!.queue!; assert.equal(q.legs.length, 2); assert.ok('run' in q.legs[1] && q.legs[1].run);
    go(s, 20, () => u.z > 1.5); assert.ok(running(u)); 
  } finally { s.free(); }
});
test('R makes those on the way run, a second time they walk, and the place they were sent to stays', () => {
  const s = field([unit('guard-1', 0, -6), unit('archer-1', 2, -6), unit('guard-2', 6, -6)]), [a, b, c] = s.units.home, ids = [a.id, b.id, c.id]; try {
    s.drains(); s.command({ type: 'run', ids }); const no = s.drains().flatMap(o => o.events).find(e => e.type === 'noway'); assert.match(no!.observed, /somewhere first/);
    s.command({ type: 'move', ids: [a.id, b.id], x: 0, y: 0, z: 14 }); go(s, 1); const home = [...a.home]; assert.ok(!running(a) && !running(b));
    s.command({ type: 'run', ids }); assert.ok(running(a) && running(b) && !running(c)); assert.deepEqual(a.home, home); go(s, .5); assert.ok(running(a));
    s.command({ type: 'run', ids }); assert.ok(!running(a) && !running(b) && a.mem.march); a.stamina = SPENT - .1; b.stamina = SPENT - .1;
    s.drains(); s.command({ type: 'run', ids }); assert.match(s.drains().flatMap(o => o.events).find(e => e.type === 'noway')!.observed, /Too tired/);
    go(s, 20); assert.ok(Math.abs(a.z - 14) < 2, `${a.z}`);
  } finally { s.free(); }
});
test('R counts for the orders after this one as well, and for an attack', () => {
  const s = field([unit('guard-1', 0, -6)]), u = s.units.home[0]; try {
    s.command(to(u.id, 0)); s.command(to(u.id, 10, { then: true })); s.command({ type: 'run', ids: [u.id] }); const q = s.drain().events.filter(e => e.queue).at(-1)!.queue!; assert.ok(q.legs.length === 2 && q.legs.every(l => 'run' in l && l.run));
    go(s, 20, () => u.z > 2); assert.ok(running(u)); const o = s.units.recruit('footman', 0, 20); s.command({ type: 'attack', ids: [u.id], id: o.id }); assert.ok(!running(u)); s.command({ type: 'run', ids: [u.id] }); assert.ok(running(u)); assert.equal(u.mem.attack, o.id);
  } finally { s.free(); }
});
