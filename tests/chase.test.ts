// Orders to the selected soldiers alone: attack that one, fight on the way, stop and hold. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { Simulation } from '../src/sim/sim.ts';
import { crew } from '../src/sim/boarding.ts';
import type { Unit, UnitKind } from '../src/sim/model.ts';
import { HZ } from '../src/sim/tune.ts';
import type { RaiderType } from '../src/sim/model.ts';
import { longScenario, newVillage } from '../src/sim/village.ts';

await RAPIER.init();
const unit = (id: string, x: number, z: number): Unit => ({ id, kind: id.split('-')[0] as UnitKind, x, y: 0, z, yaw: 0 });
const field = (units: Unit[]) => { const n = newVillage('normal', 5); n.blueprint.pieces = []; n.blueprint.fastenings = []; n.blueprint.units = units; const s = new Simulation(RAPIER, n.blueprint, longScenario(n.village)); run(s, .5); return s; };
const run = (s: Simulation, secs: number, until?: () => boolean) => { for (let i = 0; i < secs * HZ; i++) { s.step(); if (until?.()) return true; } return false; };
const man = (s: Simulation, id: string) => s.units.find(id)!, far = (a: { x: number; z: number }, x: number, z: number) => Math.hypot(a.x - x, a.z - z);
const said = (s: Simulation) => s.drains().flatMap(o => o.events).filter(e => e.type === 'noway' || e.type === 'order').map(e => e.observed);
/** A raider who stands where he is put, and takes a lot. */
const dummy = (s: Simulation, kind: RaiderType, x: number, z: number, hp = 200) => { const o = s.units.recruit(kind, x, z); o.hp = o.maxHp = hp; o.nerve = Infinity; o.stamina = 1; return o; };
const pin = (s: Simulation, o: { b: { rb: { setTranslation(p: object, w: boolean): void; setLinvel(p: object, w: boolean): void } }; y: number }, x: number, z: number) => { o.b.rb.setTranslation({ x, y: o.y, z }, true); o.b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); };

for (const kind of ['guard', 'knight', 'pikeman', 'vanguard'] as const) test(`only the ${kind} who is told goes for a raider far from his post, and he comes back afterwards`, () => {
  const s = field([unit(`${kind}-1`, -2, 0), unit(`${kind}-2`, 2, 0)]), o = dummy(s, 'footman', 0, 14); try {
    s.command({ type: 'attack', ids: [`${kind}-1`], id: o.id }); const u = man(s, `${kind}-1`), v = man(s, `${kind}-2`);
    assert.ok(run(s, 14, () => { pin(s, o, 0, 14); return o.hp < 200; }), `${u.x.toFixed(1)} ${u.z.toFixed(1)} ${u.reason}`); assert.ok(far(u, 0, 14) < 3.4); assert.ok(far(v, 2, 0) < 1.5, 'the other one went as well');
    s.units.hurt(o, 999, u.id, 'Test'); run(s, 14); assert.ok(far(u, -2, 0) < 1.5, `${u.x} ${u.z} ${u.reason}`); assert.ok(!u.mem.attack);
  } finally { s.free(); }
});
test('an archer walks until the target is in range, and shoots that one and not the nearer', () => {
  const s = field([unit('archer-1', 0, -6)]); try {
    const u = man(s, 'archer-1'), a = dummy(s, 'footman', 4, 8), b = dummy(s, 'footman', -3, 21); s.command({ type: 'attack', ids: ['archer-1'], id: b.id }); let shot = '';
    run(s, 16, () => { pin(s, a, 4, 8); pin(s, b, -3, 21); shot = String(u.mem.mark ?? ''); return shot === b.id && u.state === 'shoot'; }); assert.equal(shot, b.id, u.reason); assert.ok(u.z > -5.5, 'he did not go nearer'); assert.ok(far(u, -3, 21) > 8, 'he went too near');
  } finally { s.free(); }
});
test('guards wreck the engine they are shown, without a sally of everybody', () => {
  const s = field([unit('guard-1', -1, 2), unit('guard-2', 1, 2), unit('guard-3', 3, 2)]); try {
    const e = s.engines.bring('catapult', 0, 12, false), hp = e.hp; s.command({ type: 'attack', ids: ['guard-1', 'guard-2'], id: e.id }); run(s, 20, () => e.hp < hp); assert.ok(e.hp < hp, man(s, 'guard-1').reason); assert.ok(far(man(s, 'guard-3'), 3, 2) < 2.5);
  } finally { s.free(); }
});
test('an archer can target a captain directly while a mason still declines', () => {
  const s = field([unit('archer-1', 0, 0), unit('mason-1', 2, 0), unit('crossbow-1', 4, 0)]); try {
    const c = dummy(s, 'captain', 0, 16); s.drains(); s.command({ type: 'attack', ids: ['archer-1'], id: c.id }); assert.equal(man(s,'archer-1').mem.attack,c.id); said(s); s.command({ type: 'attack', ids: ['mason-1'], id: c.id }); assert.match(said(s)[0], /Masons/);
    s.command({ type: 'attack', ids: ['archer-1', 'crossbow-1'], id: c.id }); assert.equal(man(s,'crossbow-1').mem.attack,c.id); assert.equal(man(s,'archer-1').mem.attack,c.id);
  } finally { s.free(); }
});
test('a griffin knight flies at the one he is shown', () => {
  const s = field([unit('griffinKnight-1', 0, -4)]); try {
    const near = dummy(s, 'footman', -7, 4), o = dummy(s, 'footman', 6, 20), u = man(s, 'griffinKnight-1'); run(s, 1); s.command({ type: 'attack', ids: [u.id], id: o.id });
    assert.ok(run(s, 25, () => { pin(s, near, -7, 4); return o.hp < 200; }), `${u.x} ${u.z} ${u.reason}`); assert.ok(near.hp === 200);
  } finally { s.free(); }
});
for (const kind of ['guard', 'pikeman', 'archer'] as const) test(`a ${kind} on a plain move walks past a raider, and fights him when told to fight on the way`, () => {
  const go = (fight: boolean) => { const s = field([unit(`${kind}-1`, 0, -4)]), o = dummy(s, 'footman', kind === 'pikeman' ? 1.8 : 3.2, 4), u = man(s, `${kind}-1`); s.command({ type: 'move', ids: [u.id], x: 0, y: 0, z: 14, ...(fight ? { fight: true as const } : {}) }); let hit = false; run(s, 11, () => { pin(s, o, kind === 'pikeman' ? 1.8 : 3.2, 4); hit ||= o.hp < 200; return false; }); const z = u.z, r = { hit, z, why: u.reason }; if (fight) { s.units.hurt(o, 999, u.id, 'Test'); run(s, 14); Object.assign(r, { end: u.z }); } s.free(); return r as { hit: boolean; z: number; why: string; end?: number }; };
  const a = go(false), b = go(true); assert.ok(a.z > 12, `${a.z} ${a.why}`); assert.ok(b.z < 9, `${b.z} ${b.why}`); assert.ok(b.end! > 12.5, `he never went on: ${b.end}`);
});
test('stop halts them where they are, and that is their post from then on', () => {
  const s = field([unit('guard-1', 0, -6), unit('archer-1', 2, -6)]); try {
    s.command({ type: 'move', ids: ['guard-1', 'archer-1'], x: 0, y: 0, z: 14 }); run(s, 4); s.command({ type: 'stay', ids: ['guard-1', 'archer-1'] }); const z = man(s, 'guard-1').z; run(s, 6); for (const id of ['guard-1', 'archer-1']) assert.ok(Math.abs(man(s, id).z - z) < 2 && man(s, id).z < 8, `${id} ${man(s, id).z} ${z}`);
  } finally { s.free(); }
});
test('who holds the spot lets a raider near by pass, and fights one who comes within reach', () => {
  const s = field([unit('guard-1', -6, 0), unit('guard-2', 6, 0)]); try {
    s.command({ type: 'stay', ids: ['guard-1'], hold: true }); s.command({ type: 'stay', ids: ['guard-2'] }); const a = dummy(s, 'footman', -6, 3.6), b = dummy(s, 'footman', 6, 3.6); run(s, 4, () => { pin(s, a, -6, 3.6); pin(s, b, 6, 3.6); return false; });
    assert.ok(far(man(s, 'guard-1'), -6, 0) < .4, 'he left his spot'); assert.ok(far(man(s, 'guard-2'), 6, 0) > 1.5, 'the other one did not go for him'); run(s, 5, () => { pin(s, a, -6, 1.1); return a.hp < 200; }); assert.ok(a.hp < 200, 'he does not fight');
  } finally { s.free(); }
});
test('the crew of a castle engine stays at it and aims at whoever they are shown', () => {
  for (const kind of ['ballista', 'mangonel', 'volley'] as const) for (const pick of [0, 1]) {
    const n = newVillage('normal', 5); n.blueprint.pieces = [{ id: `${kind}-1`, kind, x: 0, y: .6, z: -4, yaw: 0 }]; n.blueprint.fastenings = []; n.blueprint.units = [unit('guard-1', .5, -5.4), unit('guard-2', -.6, -5.4)]; const s = new Simulation(RAPIER, n.blueprint, longScenario(n.village)); run(s, 5); try {
      const e = s.engines.list[0], two = [dummy(s, 'footman', 3, 17, 900), dummy(s, 'footman', -4, 19, 900)], hits = () => two.map(o => 900 - o.hp); assert.ok(e.crew.length); s.command({ type: 'attack', ids: [...e.crew], id: two[pick].id });
      run(s, 20, () => { pin(s, two[0], 3, 17); pin(s, two[1], -4, 19); return hits().some(h => h > 0); }); assert.ok(hits()[pick] > hits()[1 - pick], `${kind} ${hits()}`); assert.ok(far(man(s, e.crew[0]), 0, -5.4) < 1.6);
    } finally { s.free(); }
  }
});
test('shown a bowman on the back of a Dornak, a vanguard goes up to him and the others go for the beast', () => {
  const n = newVillage('normal', 5); n.blueprint.pieces = []; n.blueprint.fastenings = []; n.blueprint.units = [unit('vanguard-1', .5, -4), unit('guard-1', -2, -5), unit('archer-1', 2, -6)]; const s = new Simulation(RAPIER, n.blueprint, longScenario(n.village)); run(s, 5); try {
    const o = s.units.recruit('dornak', 0, 9), u = man(s, 'vanguard-1'), rider = crew(s.units, o)[1]; u.hp = u.maxHp = 900; o.hp = o.maxHp = 900;
    s.command({ type: 'attack', ids: ['vanguard-1', 'guard-1', 'archer-1'], id: rider.id }); run(s, 1);
    assert.equal(u.mem.attack, o.id); assert.equal(man(s, 'guard-1').mem.attack, o.id); assert.equal(man(s, 'archer-1').mem.attack, rider.id);
    s.command({ type: 'stay', ids: ['guard-1', 'archer-1'] }); let on = false; run(s, 60, () => (on ||= u.mem.step === 'deck')); assert.ok(on, 'he never got on its back');
    // an order given up there waits until he is down again
    s.command({ type: 'move', ids: [u.id], x: -8, y: 0, z: 0 }); for (const m of crew(s.units, o)) s.units.hurt(m, 99, u.id, 'Struck', 'cut'); run(s, 30, () => far(u, -8, 0) < 1.5 && !u.mem.step); assert.ok(far(u, -8, 0) < 1.5, `he is ${far(u, -8, 0).toFixed(1)} m from where he was sent`); assert.ok(s.units.feet(u) < .4);
  } finally { s.free(); }
});
for (const kind of ['guard', 'knight', 'pikeman', 'vanguard', 'archer', 'griffinKnight'] as const) test(`a ${kind} shown a raider who runs away goes after him and strikes him down`, () => {
  const s = field([unit(`${kind}-1`, 0, -4)]), o = dummy(s, 'footman', 0, 0, 3), u = man(s, `${kind}-1`); try {
    run(s, .3); s.units.retreat(o); s.command({ type: 'attack', ids: [u.id], id: o.id }); assert.ok(run(s, 25, () => o.hp < 3), `${u.x.toFixed(1)} ${u.z.toFixed(1)} after ${o.x.toFixed(1)} ${o.z.toFixed(1)} gone ${o.b.gone}: ${u.reason}`); assert.ok(o.state === 'retreat' || o.hp < 3);
  } finally { s.free(); }
});
test('the order holds when the raider only turns to run later, and once he is off the field the soldier goes home', () => {
  const s = field([unit('guard-1', 0, -6)]), o = dummy(s, 'footman', 0, 12), u = man(s, 'guard-1'); try {
    s.command({ type: 'attack', ids: [u.id], id: o.id }); run(s, 1.5, () => { pin(s, o, 0, 12); return false; }); s.units.retreat(o); run(s, .5); assert.equal(u.mem.attack, o.id); assert.ok(run(s, 40, () => o.b.gone || o.state === 'down')); run(s, 25); assert.ok(!u.mem.attack); assert.ok(far(u, 0, -6) < 1.5, `${u.x} ${u.z} ${u.reason}`);
  } finally { s.free(); }
});
test('without an order nobody leaves his post for one who runs away', () => {
  const s = field([unit('guard-1', 0, -4)]), o = dummy(s, 'footman', 0, 3), u = man(s, 'guard-1'); try { s.units.retreat(o); run(s, 6); assert.ok(far(u, 0, -4) < 1.5, `${u.z}`); } finally { s.free(); }
});
