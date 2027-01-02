// The stone siege tower: a siege giant pushes it, orc archers shoot from it, and fire hardly touches it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER, run, show } from './lab.ts';
import { D, row } from './designs.ts';
import { SCENARIOS } from './yards.ts';
import { GARRISON, KINDS, type EngineSpec, type Scenario, type Unit } from '../src/sim/model.ts';
import { Simulation, timeOf } from '../src/sim/sim.ts';
import { ENGINE, HZ } from '../src/sim/tune.ts';
import { APART, BACK, GALLERY, LADDER, SILL } from '../src/sim/bastion-plan.ts';
import { aboard } from '../src/sim/dornak.ts';
import { creatures, engineCost, horde, newcomers, TROOP_COST } from '../src/sim/armies.ts';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';

const yard: Scenario = { ...SCENARIOS.timber, impacts: [], groups: [], duration: 90, allowed: KINDS };
const it = (o: Partial<EngineSpec> = {}): EngineSpec => ({ id: 'bastion-1', type: 'bastion', x: 0.3, z: 9, ...o });
const wall = (n: number, units: Unit[] = []) => ({ ...D('timber', Array.from({ length: n }, (_, j) => row('stone', j % 2 ? 6 : 7, j % 2 ? -2.3 : -2.76, 0.92, -2.4)).flat()), units });
const guard: Unit = { id: 'guard-1', kind: 'guard', x: 0, y: 0, z: -5, yaw: 0 }, archer: Unit = { id: 'archer-1', kind: 'archer', x: 1.4, y: 0, z: -4.5, yaw: 0 };
const start = (n: number, units?: Unit[], o?: Partial<EngineSpec>, s: Partial<Scenario> = {}) => { const sim = new Simulation(RAPIER, wall(n, units), { ...yard, ...s, engines: [it(o)] }); while (sim.tick < 100) sim.step(); return sim; };
const tower = (s: Simulation) => s.engines.find('bastion-1')!, giant = (s: Simulation) => s.units.list.find(u => u.type === 'siegeGiant')!;

test('a siege giant pushes it to the wall while the archers shoot, then they climb over', () => {
  let up = 0, pushed = 0, off = 0; const over = new Set<string>(), r = run(wall(7, [guard, archer]), { ...yard, engines: [it()] }, {}, s => {
    const e = tower(s), g = giant(s); if (!g || e.b.gone) return;
    if (s.tick === 300) for (const o of aboard(s.units, e)) { up++; assert.ok(Math.abs(s.units.feet(o) - GALLERY) < .1, `${o.id} stands in the gallery`); }
    if (e.course?.phase === 'go' && s.tick % 30 === 0) { pushed++; const p = s.engines.seat(e, 0); off = Math.max(off, Math.hypot(p[0] - g.x, p[2] - g.z)); }
    for (const u of s.units.list) if (u.climb?.link.id === e.id) over.add(u.type);
  });
  const dock = r.events.find(e => e.type === 'docked'), shot = r.events.find(e => e.type === 'hurt' && /arrow/.test(e.inferred ?? '') && !/orcbow|siegeGiant/.test(e.id));
  assert.ok(dock, show(r.events)); assert.equal(up, GARRISON); assert.ok(pushed > 20); assert.ok(off < .8, `the giant keeps his place, ${off.toFixed(2)} m off`);
  assert.ok(shot && shot.tick < dock!.tick + 20 * HZ, 'the archers hit somebody'); assert.deepEqual([...over], ['orcbow'], 'the giant is too big for the way through it');
});
test('they climb it by the ladder at its back, one after another and facing it', () => {
  let near = 9, off = 0, high = 0, seen = 0; run(wall(7, []), { ...yard, engines: [it()], groups: [{ type: 'orc', count: 4, t: 1 }] }, {}, s => {
    const e = tower(s), up = s.units.list.filter(u => u.climb?.link.id === 'bastion-1' && u.climb.d < 2.4); if (!e || e.b.gone) return; const p = s.pos(e.b), floor = p[1] - e.b.dims[1] / 2;
    const all = s.units.list.filter(u => u.climb?.link.id === 'bastion-1').map(u => u.climb!.d).sort((a, b) => a - b); for (let i = 1; i < all.length; i++) near = Math.min(near, all[i] - all[i - 1]);
    for (const u of up) { const f = [Math.sin(e.course!.yaw), Math.cos(e.course!.yaw)], y = s.units.feet(u) - floor, z = (u.x - p[0]) * f[0] + (u.z - p[2]) * f[1]; if (y < .4 || y > SILL - .1) continue; seen++; high = Math.max(high, y); off = Math.max(off, Math.abs(z - BACK), 1 - Math.sin(u.yaw) * f[0] - Math.cos(u.yaw) * f[1]); }
  });
  assert.ok(seen > 100 && high > 2.2, `${seen} ticks on the ladder, up to ${high.toFixed(2)} m`); assert.ok(off < .1, `beside it or turned away by ${off.toFixed(2)}`); assert.ok(near > APART - .1, `${near.toFixed(2)} m apart`);
  // the hole is at the end of the real rungs, and the last step is as high as the others
  assert.ok(Math.abs(SILL / LADDER.step - Math.round(SILL / LADDER.step)) < 1e-6);
});
test('it is bigger, heavier and tougher than the wooden one, and slower', () => {
  const [w, h, d] = ENGINE.bastion.dims, o = ENGINE.tower.dims; assert.ok(w > o[0] && h > o[1] && d > o[2] && ENGINE.bastion.mass > 3 * ENGINE.tower.mass);
  const sim = start(7), wooden = new Simulation(RAPIER, wall(7), { ...yard, engines: [{ id: 'tower-1', type: 'tower', x: .3, z: 9 }] }); assert.ok(tower(sim).maxHp > 2 * wooden.engines.find('tower-1')!.maxHp);
});
test('fire arrows seldom light it, and it burns slowly when they do', () => {
  const lit = (type: 'bastion' | 'tower') => { const s = new Simulation(RAPIER, wall(5), { ...yard, engines: [{ id: `${type}-1`, type, x: 0, z: 9 }] }), b = s.engines.find(`${type}-1`)!.b; let n = 0; for (let i = 0; i < 1500; i++) { s.tick++; s.fire.spark(s.pos(b), b, 'archer-1'); if (b.fire) { n++; b.fire = 0; } } return n / 1500; };
  const stone = lit('bastion'), wood = lit('tower'); assert.ok(wood > .07 && wood < .13, `${wood}`); assert.ok(stone > .002 && stone < .02, `${stone}`);
  const lasts = (type: 'bastion' | 'tower') => { const s = new Simulation(RAPIER, wall(1), { ...yard, duration: 200, groups: [{ type: 'footman', count: 1, t: 190 }], engines: [{ id: `${type}-1`, type, x: 0, z: 9, crew: 0 }] }), e = s.engines.find(`${type}-1`)!; while (s.tick < 5) s.step(); e.b.fire = 1; const from = s.tick; while (e.alive && !s.ended && s.tick < from + 120 * HZ) { e.b.fire = 1; s.step(); s.drain(); } return timeOf(s.tick) - timeOf(from); };
  const a = lasts('tower'), b = lasts('bastion'); assert.ok(b > 2.5 * a, `stone ${b} s, wood ${a} s`);
});
test('it stands when the giant falls, until another giant or a troll takes his place', () => {
  const sim = start(7, [], {}, { groups: [{ type: 'troll', count: 1, t: 12 }], duration: 120 }), e = tower(sim); while (sim.tick < 6 * HZ) sim.step();
  sim.units.hurt(giant(sim), 99, 'test', 'Test', 'blow'); while (sim.tick < 10 * HZ) sim.step(); const z = sim.pos(e.b)[2]; assert.equal(e.rate, 0);
  while (sim.tick < 11.5 * HZ) sim.step(); assert.ok(Math.abs(sim.pos(e.b)[2] - z) < .05, 'nobody pushes it');
  let slow = 0; while (sim.tick < 60 * HZ && e.course?.phase !== 'done') { sim.step(); sim.drain(); if (e.course?.phase === 'go' && e.rate) slow = Math.max(slow, e.rate); }
  assert.equal(sim.units.find(e.crew[0])?.type ?? 'troll', 'troll'); assert.equal(slow, .6); assert.ok(sim.pos(e.b)[2] < z - 1, 'the troll pushes it on');
});
test('the archers can be shot off it, and are thrown when it comes apart', () => {
  const sim = start(7), e = tower(sim), [one, ...rest] = aboard(sim.units, e); sim.units.hurt(one, 99, 'test', 'Test', 'arrow'); for (let i = 0; i < 150; i++) sim.step();
  assert.equal(one.state, 'down'); assert.ok(sim.units.at(one)[1] < 1.2, `lies on the ground, ${sim.units.at(one)[1]}`); assert.equal(aboard(sim.units, e).length, GARRISON - 1);
  sim.engines.damage(e, 999, 'test', 'Test'); for (let i = 0; i < 240; i++) sim.step(); assert.ok(!e.alive && e.b.gone); assert.equal(aboard(sim.units, e).length, 0);
  for (const o of rest) { const p = sim.units.at(o); assert.ok(p.every(Number.isFinite) && p[1] < 3.2, `${o.id} came down, ${p[1]}`); }
});
test('it comes to the Fantasy army once everybody knows siege giants, and is paid for with all who come with it', () => {
  assert.ok(engineCost('bastion', false) > TROOP_COST.siegeGiant + GARRISON * TROOP_COST.orcbow + 30);
  for (const [village, first] of [[false, 13], [true, 15]] as const) {
    assert.deepEqual(newcomers('fantasy', first, village), ['bastion']);
    for (const level of ['easy', 'normal', 'hard'] as const) for (let n = 1; n <= 22; n++) { const raid = horde('fantasy', n, level, village); assert.deepEqual(raid.engines, n >= first && (n - first) % 3 === 0 ? ['bastion'] : [], `${level} ${n} ${village}`); assert.deepEqual(raid.people, creatures('fantasy', n, level, village)); }
  }
  const s = survivalScenario({ ...newSurvival('normal', 3, 'fantasy'), wave: 13 }); assert.deepEqual(s.engines!.map(e => [e.type, e.crew]), [['bastion', 1]]);
});

test('a tower docks at the near end of a deep beam and opens a crossing', () => {
  const sim = new Simulation(RAPIER, wall(6), { ...yard, engines: [it({ x: 0, z: 6 })] });
  try {
    // A projecting timber caps the wall. Its centre is well behind the first contact.
    const beam = sim.make('beam-1', null, 'board', [1.6, .3, 2.5], [0, 3.2, -2.4], [0, 0, 0, 1], false, { mass: 75, type: 'beam' });
    beam.rb.setBodyType(RAPIER.RigidBodyType.Fixed, true);
    while (!sim.nav.links.length && sim.tick < 20 * HZ) sim.step();
    assert.ok(sim.drain().events.some(e => e.type === 'docked' && e.other === beam.id));
    assert.ok(sim.nav.links.some(l => l.id === 'bastion-1'));
  } finally { sim.free(); }
});
