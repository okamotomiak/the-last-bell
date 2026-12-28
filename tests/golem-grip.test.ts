import assert from 'node:assert/strict';
import test from 'node:test';
import { RAPIER, D, yard, man, Simulation } from './people.lab.ts';
import { ACT, CONTACT, ROOM, clear, crawls, stagger } from '../src/sim/golem.ts';
import { FLUNG, hangs } from '../src/sim/golemLine.ts';
import type { UnitKind } from '../src/sim/model.ts';
import type { Person } from '../src/sim/units.ts';

/** A golem down on its front with these people round it. Each stands where it would have them as its hand comes round. */
const down = (who: [UnitKind, number, number][], f: (s: Simulation, g: Person, home: Person[]) => void, left = false) => {
  const bp = D('timber', []); for (const [k] of who) man(bp, k, 0, 5); const s = new Simulation(RAPIER, bp, yard([]));
  try {
    for (let i = 0; i < 95; i++) s.step(); const g = s.units.recruit('golem', 0, 9); g.act = undefined; g.yaw = Math.PI; g.hp = g.maxHp = 1e5;
    s.units.batter(g, 1, 'x', 'Hit', 'blow', [g.x + 1.05, 1, g.z], [0, 0, 1], 5000, 'stone-1'); for (let i = 0; i < ACT.crash + 2; i++) s.step(); assert.ok(crawls(g));
    if (left) { s.units.batter(g, 1, 'x', 'Hit', 'blow', [g.x + 1.9, 1, g.z - .7], [0, 0, 1], 5000, 'stone-2'); for (let i = 0; i < ACT.stagger + 2; i++) s.step(); }
    const home = s.units.home; home.forEach((u, i) => { u.b.rb.setTranslation({ x: g.x + who[i][1], y: u.hh + u.r + .02, z: g.z - who[i][2] }, true); u.state = 'guard'; }); f(s, g, home);
  } finally { s.free(); }
};
/** Until somebody is held, or not. */
const caught = (s: Simulation, home: Person[]) => { for (let i = 0; i < 400; i++) { s.step(); const o = home.find(u => u.mem.caught); if (o) return o; } return undefined; };
const free = (g: Person, o: Person) => { assert.ok(!o.mem.caught && !o.mem.ride && !g.mem.prey); assert.equal(o.b.rb.gravityScale(), 1); };

test('a golem on the ground takes hold of a man, lifts him off his feet and throws him away', () => {
  for (const kind of ['guard', 'knight', 'shield'] as UnitKind[]) for (const left of [false, true]) down([[kind, .4, 2.4]], (s, g, [u]) => {
    const hp = u.hp; assert.ok(caught(s, [u]) === u, `nobody held: ${u.id} ${u.state} ${(u.x - g.x).toFixed(1)},${(u.z - g.z).toFixed(1)} ${g.act?.kind}`); assert.equal(u.hp, hp, 'the hand alone does not hurt'); let ticks = 0, high = 0, jump = 0, p = s.pos(u.b);
    while (u.mem.caught) { s.step(); ticks++; const q = s.pos(u.b); jump = Math.max(jump, Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])); p = q; high = Math.max(high, s.units.feet(u)); }
    const from = Math.hypot(u.x - g.x, u.z - g.z); assert.ok(Math.abs(ticks - ACT.grab * (FLUNG - CONTACT.grab)) < 2, `${ticks} ticks`); assert.ok(high > .5, `${high.toFixed(2)} m up`); assert.ok(jump * 60 < 9, `${(jump * 60).toFixed(1)} m/s`);
    free(g, u); assert.ok(u.hp < hp); assert.ok(u.state === 'fallen' || u.state === 'down'); for (let i = 0; i < 70; i++) s.step(); assert.ok(Math.hypot(u.x - g.x, u.z - g.z) > from + 1.5, 'he flies'); assert.ok(s.units.feet(u) < .4, 'and comes down');
  }, left);
});
test('he hangs on the line the hand is drawn on', () => down([['guard', 0, 2.6]], (s, g, [u]) => {
  assert.ok(caught(s, [u]) === u, `nobody held: ${u.id} ${u.state} ${(u.x - g.x).toFixed(1)},${(u.z - g.z).toFixed(1)} ${g.act?.kind}`); while (s.tick - g.act!.start < ACT.grab * .71) s.step();
  const k = (s.tick - g.act!.start) / ACT.grab, [x, y, z] = hangs(k), sn = Math.sin(g.act!.yaw), cs = Math.cos(g.act!.yaw), dx = u.x - g.x, dz = u.z - g.z, p = s.pos(u.b);
  assert.ok(Math.hypot(-(dx * cs - dz * sn) - x, dx * sn + dz * cs - z, p[1] - s.units.feet(g) - y) < .12);
}));
test('one hand holds one man, and the others in its way are knocked down', () => down([['guard', 0, 2.5], ['guard', -.9, 2.3], ['guard', .9, 2.3]], (s, g, home) => {
  assert.ok(caught(s, home)); assert.equal(home.filter(u => u.mem.caught).length, 1); assert.equal(home.filter(u => u.state === 'fallen').length, 2);
}));
test('it lets go of him unhurt when it is staggered or its arm is struck off, and when either of them dies he is simply dropped', () => {
  for (const [name, end] of [['staggered', (s, g) => stagger(s.units, g, 'Hit')], ['arm', (s, g) => s.units.batter(g, 1, 'x', 'Hit', 'blow', [g.x + Math.cos(g.yaw) * -1.9 + Math.sin(g.yaw) * .7, 1, g.z + Math.sin(g.yaw) * 1.9 + Math.cos(g.yaw) * .7], [0, 0, 1], 5000, 'stone-3')], ['golem', (s, g) => s.units.hurt(g, 1e6, 'x', 'Out')], ['man', (s, _, u) => s.units.hurt(u, 99, 'x', 'Shot')]] as [string, (s: Simulation, g: Person, u: Person) => void][])
    down([['guard', 0, 2.6]], (s, g, [u]) => { g.mem.steady = 0; assert.ok(caught(s, [u]) === u, `nobody held: ${u.id} ${u.state} ${(u.x - g.x).toFixed(1)},${(u.z - g.z).toFixed(1)} ${g.act?.kind}`); for (let i = 0; i < 12; i++) s.step(); const hp = u.hp; end(s, g, u); s.step(); s.step(); free(g, u); assert.ok(name === 'man' ? u.state === 'down' : u.hp === hp && u.state === 'fallen', `${name}: ${u.state} ${u.hp}`); for (let i = 0; i < 120; i++) s.step(); assert.ok(s.units.feet(u) < .5); });
});
test('whoever fights one that lies there keeps out from under it, and still reaches it', () => down([['guard', 0, 1], ['knight', 1, .6]], (s, g, home) => {
  g.mem.steady = 0; let inside = 0, n = 0, blows = g.hp; for (const u of home) u.hp = u.maxHp = 1e4;
  for (let i = 0; i < 900; i++) { s.step(); if (i < 90) continue; for (const u of home) if (u.state !== 'fallen' && u.state !== 'recovering' && !u.mem.ride) { n++; if (clear(g, u.x, u.z).d < ROOM - .35) inside++; } }
  assert.ok(inside < n * .15, `${inside} of ${n}`); /* only while it swings round on him */ assert.ok(g.hp < blows, 'their blades reach it');
}));
test('a wall in the way knocks him out of the hand instead of letting him through', () => down([['guard', 0, 2.6]], (s, g, [u]) => {
  assert.ok(caught(s, [u]) === u, `nobody held: ${u.id} ${u.state} ${(u.x - g.x).toFixed(1)},${(u.z - g.z).toFixed(1)} ${g.act?.kind}`); for (let i = 0; i < 6; i++) s.step(); const sn = Math.sin(g.act!.yaw), cs = Math.cos(g.act!.yaw); const b = s.make('wall-1', '', 'stone', [6, 3, .3], [g.x + sn * 2.95, 1.5, g.z + cs * 2.95], [0, Math.sin(g.act!.yaw / 2), 0, Math.cos(g.act!.yaw / 2)], true, { side: 'home' });
  for (let i = 0; i < 40; i++) s.step(); free(g, u); const p = s.pos(b), d = (u.x - p[0]) * sn + (u.z - p[2]) * cs; assert.ok(d < .1, `${d.toFixed(2)} m past the wall`);
}));
