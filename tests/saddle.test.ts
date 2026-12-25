import { able } from '../src/sim/units.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { stage, TOWER } from './reinforce.lab.ts';
import { D, stones } from './people.lab.ts';
import { RELIEF } from '../src/sim/saddle.ts';
import type { Blueprint, UnitKind } from '../src/sim/model.ts';
import { HZ } from '../src/sim/tune.ts';

test('a horse archer circles in the open and shoots while the horse keeps its line', () => {
  const g = stage(null, [['guard', 0, 0]]); try {
    const u = g.us.recruit('mountedArcher', 0, 9), h = g.of('bayHorse')[0]; g.us.home[0].hp = 90; let round = 0, last = Math.atan2(u.x, u.z), side = 0, off = 0, stray = 0;
    g.step(18 * HZ, () => { const a = Math.atan2(u.x, u.z), d = Math.atan2(Math.sin(a - last), Math.cos(a - last)); round += Math.abs(d); last = a; if (u.pose === 2) { const by = Math.abs(Math.atan2(Math.sin(u.yaw - h.yaw), Math.cos(u.yaw - h.yaw))); side += +(by > .8); if (Math.hypot(h.vx, h.vz) > 1.5) off = Math.max(off, Math.abs(Math.atan2(Math.sin(Math.atan2(h.vx, h.vz) - h.yaw), Math.cos(Math.atan2(h.vx, h.vz) - h.yaw)))); } stray = Math.max(stray, Math.hypot(u.x - h.x, u.z - h.z)); return false; });
    assert.ok(round > 4, `went round ${round.toFixed(1)}`); assert.ok(side > 60, `${side} ticks of sideways aim`); assert.ok(off < 1.1, `the horse slid ${off.toFixed(2)}`); assert.ok(stray < .25, `${stray}`);
  } finally { g.free(); }
});
test('her arrows go where she looks, however fast the horse runs', () => {
  const g = stage(null, [['guard', 0, -5]]); try { for (const o of g.us.home) o.hp = o.maxHp = 50; g.us.recruit('mountedArcher', 0, 11); g.step(28 * 60); const off = ([...g.shots.values()] as unknown as { from: number[]; vel: number[] }[]).map(k => Math.abs(k.from[0] + k.vel[0] * (k.from[2] + 5) / -k.vel[2])), mean = off.reduce((a, b) => a + b, 0) / off.length; assert.ok(off.length >= 6 && mean < .8, `${mean} m beside him, ${off.length} arrows`); } finally { g.free(); }
});
test('losing the rider sends the horse away, and losing the horse puts the rider on foot', () => {
  const g = stage(null, [['guard', 0, -5]]), k = stage(null, [['guard', 0, -5]]); try {
    const u = g.us.recruit('mountedArcher', 0, 7); g.step(60); g.us.hurt(u, 9, 'x', 'Test', 'arrow'); g.step(5); const h = g.of('bayHorse')[0]; assert.equal(h.state, 'retreat'); assert.ok(g.step(900, () => h.b.gone), g.told());
    const v = k.us.recruit('mountedArcher', 0, 7); k.step(60); k.us.hurt(k.of('bayHorse')[0], 99, 'x', 'Test', 'arrow'); k.step(5); assert.equal(v.state, 'fallen'); assert.equal(v.hp, 2); k.step(300); assert.ok(!v.mem.ride && v.state !== 'fallen', k.told()); assert.ok(k.us.feet(v) < .3);
  } finally { g.free(); k.free(); }
});

const HORN = { type: 'summon', who: 'horn' } as const;
test('one horn brings six knights, one charge each, who stay and fight; more blowing brings nobody', () => {
  const g = stage(null, [['guard', 0, -5]], { calls: { horn: 1 } }); try {
    const foes = Array.from({ length: 10 }, (_, i) => g.us.recruit('footman', (i % 5) - 2, 5 + (i > 4 ? 1.2 : 0))); for (const f of foes) f.hp = f.maxHp = 12; for (let i = 0; i < 5; i++) g.s.command(HORN); const came = new Set<string>(); let near = 9;
    g.step(26 * HZ, () => { const c = g.of('reliefCavalry'); for (const u of c) came.add(u.id); if (c.length === 6) for (const a of c) for (const b of c) if (a !== b && a.mem.ride && b.mem.ride && !a.mem.spent && !b.mem.spent) near = Math.min(near, Math.hypot(a.x - b.x, a.z - b.z)); return false; });
    assert.equal(came.size, RELIEF.knights, g.told()); const lances = new Map<string, number>(); for (const e of g.log) if (/drove a lance home/.test(e.observed)) lances.set(e.id, (lances.get(e.id) ?? 0) + 1); assert.ok(lances.size >= 3, `${lances.size} hits`); assert.ok([...lances.values()].every(n => n === 1)); assert.ok(g.log.some(e => e.type === 'hurt' && /Struck by Relief/.test(e.inferred ?? '')), 'close fighting after the charge');
  } finally { g.free(); }
});
test('they come at a gallop from beyond the map, behind the raiders, and one lance throws more than one man', () => {
  const g = stage(null, [['guard', 0, -7]], { calls: { horn: 1 } }); try {
    const foes = Array.from({ length: 15 }, (_, i) => g.us.recruit('footman', (i % 5) * .9 - 1.8, 1 + Math.floor(i / 5) * .9)); g.s.command(HORN); g.step(2); const team = g.of('reliefCavalry'), y = g.s.s.yard; assert.equal(team.length, RELIEF.knights); assert.ok(team.every(u => u.z > y.z1 + 15), g.told());
    let fast = 0, thrown = 0; const from = new Map<string, number[]>(); g.step(8 * HZ, () => { for (const h of g.of('warhorse')) fast = Math.max(fast, Math.hypot(h.vx, h.vz)); for (const f of foes) if (f.state === 'fallen' || f.state === 'down') { const p = from.get(f.id) ?? [f.x, f.z]; from.set(f.id, p); thrown = Math.max(thrown, Math.hypot(f.x - p[0], f.z - p[1])); } return false; });
    const hits = g.log.filter(e => /drove a lance home/.test(e.observed)).length; console.log(`# ${fast.toFixed(1)} m/s, ${hits} lances, ${from.size} men down, thrown ${thrown.toFixed(1)} m`); assert.ok(fast > 8, `${fast} m/s`); assert.ok(hits >= 3 && from.size > hits, `${from.size} men down by ${hits} lances`); assert.ok(thrown > 2, `thrown ${thrown} m`);
  } finally { g.free(); }
});
test('when it is over they ride off the way they came, past the edge of the yard', () => {
  const g = stage(null, [['guard', 0, -7]], { calls: { horn: 1 } }); try { g.us.recruit('footman', 0, 4); g.us.recruit('footman', 6, 6).mem.hidden = 1; /* or the battle is over */ g.s.command(HORN); let far = 0; assert.ok(g.step(40 * HZ, () => { const c = g.of('reliefCavalry'); if (g.s.tick > 700) for (const u of c) far = Math.max(far, u.z); return g.s.tick > 300 && !c.length; }), g.told()); assert.ok(far > g.s.s.yard.z1 + 12, `${far}`); } finally { g.free(); }
});
test('with the far edge shut the horn is refused and not used up', () => {
  const g = stage(null, [['guard', 0, -5]], { calls: { horn: 1 } }); try {
    g.us.recruit('footman', 0, 4); const n = g.s.nav, y = g.s.s.yard, edge = Array.from({ length: n.w }, (_, i) => n.cell(y.x0 + (i + .5) * .25, y.z1 - .7)), was = edge.map(c => n.blocked[1][c]);
    for (const c of edge) n.blocked[1][c] = 1; g.s.command(HORN); g.step(2); assert.equal(g.of('reliefCavalry').length, 0); assert.equal(g.us.calls.horn, 0); assert.ok(g.said(/Every way in is blocked/));
    edge.forEach((c, i) => { n.blocked[1][c] = was[i]; }); g.s.command(HORN); g.step(2); assert.equal(g.of('reliefCavalry').length, RELIEF.knights);
  } finally { g.free(); }
});
test('where three abreast do not fit they still come from behind, one after another', () => {
  const g = stage(null, [['guard', 0, -5]], { calls: { horn: 1 } }); try {
    g.us.recruit('footman', 0, 4); const n = g.s.nav, y = g.s.s.yard; for (let i = 0; i < n.w; i++) { const x = y.x0 + (i + .5) * .25; if (Math.abs(x - 2) > .8) n.blocked[1][n.cell(x, y.z1 - .7)] = 1; }
    g.s.command(HORN); g.step(2); const team = g.of('reliefCavalry'); assert.equal(team.length, RELIEF.knights); assert.ok(team.every(u => Math.abs(u.x - 2) < 1.2 && u.z > y.z1 + 15), g.told());
  } finally { g.free(); }
});

test('the griffin knight flies to a tower nobody holds, lands and stays; not to one that is taken', () => {
  const g = stage(TOWER(), [['griffinKnight', 0, -4]]), k = stage(TOWER(), [['griffinKnight', 0, -4], ['archer', 0, 3, 2.85]]); try {
    for (const y of [g, k]) y.us.recruit('siegeGiant', 3, 9).hold = 1e9; /* nobody it could knock down */ const u = g.us.home[0]; assert.ok(g.step(900, () => g.said(/landed on the tower/)), g.told()); g.step(300); assert.ok(g.us.feet(u) > 3 && u.mem.ride, g.told()); assert.ok(!k.step(900, () => k.said(/landed on the tower/)), k.told());
  } finally { g.free(); k.free(); }
});
test('if somebody takes the tower on the way there, it turns back', () => { const g = stage(TOWER(), [['griffinKnight', 0, -4]]); try { g.us.recruit('siegeGiant', 3, 9).hold = 1e9; assert.ok(g.step(300, () => g.us.home[0].mem.fx), g.told()); g.us.enlist({ id: 'guard-9', kind: 'guard', x: 0, y: 2.85, z: 3, yaw: 0 }); assert.ok(g.step(600, () => g.said(/found no room to land/)), g.told()); g.step(500); assert.ok(g.us.feet(g.of('griffin')[0]) < .4, g.told()); } finally { g.free(); } });
test('griffin and rider are lost separately', () => {
  const g = stage(null, [['griffinKnight', 0, -4]]), k = stage(null, [['griffinKnight', 0, -4]]); try {
    g.us.recruit('footman', 0, 9); k.us.recruit('footman', 0, 9); g.us.hurt(g.us.home[0], 99, 'x', 'Test', 'cut'); g.step(5); assert.equal(g.of('griffin')[0].state, 'retreat'); assert.ok(g.step(1200, () => !g.of('griffin').length), g.told());
    k.us.hurt(k.of('griffin')[0], 99, 'x', 'Test', 'cut'); k.step(300); const u = k.us.home[0]; assert.ok(!u.mem.ride && u.hp > 0 && u.state !== 'fallen', k.told());
  } finally { g.free(); k.free(); }
});
test('mounts and flocks are not saved as people of their own', () => { const g = stage(null, [['griffinKnight', 0, -4], ['batSwarm' as UnitKind, 2, -4]]); try { assert.deepEqual(g.us.survivors().map(u => u.kind), ['griffinKnight', 'batSwarm']); } finally { g.free(); } });
test('a griffin knight flies wherever they are sent, over ground they could walk, and on again in mid flight', () => {
  const g = stage(TOWER(), [['griffinKnight', 0, -6], ['griffinKnight', 4, -6], ['guard', -4, -6]]); try {
    g.us.recruit('footman', 8, 9).mem.hidden = 1; const [u, v, guard] = g.us.home, send = (ids: string[], x: number, y: number, z: number) => g.s.command({ type: 'move', ids, x, y, z }); let top = 0; const lands = (n: number) => g.step(900, () => { top = Math.max(top, g.us.feet(u)); return g.said(/landed at a new post/) >= n; });
    send([u.id, v.id, guard.id], -6, 0, 5); assert.ok(lands(2), g.told()); assert.ok(top > 1.5, 'they flew'); for (const k of [u, v]) assert.ok(Math.hypot(k.x + 6, k.z - 5) < 3.2, g.told()); assert.ok(Math.hypot(u.x - v.x, u.z - v.z) > 1.4, 'side by side'); assert.ok(Math.hypot(guard.x + 4, guard.z + 6) < 1.5, 'the guard holds his post in a short battle');
    send([u.id], 7, 0, -7); g.step(40); send([u.id], 0, 3, 3); assert.ok(lands(3), g.told()); assert.ok(g.us.feet(u) > 2.5, `on the deck: ${g.told()}`); send([u.id], 30, 0, 30); g.step(5); assert.ok(g.said(/No room for the griffin/)); g.step(600); assert.ok(g.us.feet(u) > 2.5, 'and stays there');
  } finally { g.free(); }
});
test('a griffin lands on a crowd, throws it back and stuns it; not on its own people, nor on a giant', () => {
  const run = (who: [string, number, number][], own = false) => { const g = stage(null, [['griffinKnight', 0, -6], ...(own ? [['guard', 0, 5]] as [UnitKind, number, number][] : [])]), S = g.s, foes = who.map(([t, x, z]) => g.us.recruit(t as never, x, z)); for (const o of foes) o.hold = 1e9; S.command({ type: 'move', ids: [g.us.home[0].id], x: 0, y: 0, z: 5 }); return { g, foes }; };
  const { g, foes } = run([['orc', 0, 5], ['orc', .9, 5.4], ['orc', -.9, 5.4], ['orc', 0, 6.6]]); try {
    assert.ok(g.step(600, () => g.said(/landed on 4 of them/)), g.told()); assert.ok(Math.hypot(g.us.home[0].x, g.us.home[0].z - 5) < .6, 'where it was sent'); assert.ok(foes[0].hp < foes[0].maxHp, 'hurt underneath'); assert.equal(foes[3].hp, foes[3].maxHp, 'only thrown at the edge'); for (const o of foes) if (o.hp > 0) o.hp = o.maxHp = 60; /* the spear comes round to them next */
    const till = g.s.tick + 175; g.step(400, () => { if (g.s.tick < till) for (const o of foes) assert.ok(o.state === 'fallen' || o.state === 'down', `${o.id} ${o.state}`); return g.s.tick >= till; }); assert.ok(foes[3].z > 7.4, `thrown back: ${foes[3].z}`); assert.ok(g.step(600, () => able(foes[3])), 'and gets up again');
  } finally { g.free(); }
  for (const [who, own] of [[[['footman', 8, 9]], true], [[['siegeGiant', 0, 5]], false]] as [[string, number, number][], boolean][]) { const k = run(who, own); try { k.g.step(600, () => k.g.said(/landed/)); const u = k.g.us.home[0]; assert.ok(!k.g.said(/landed on /), k.g.told()); assert.ok(Math.hypot(u.x, u.z - 5) > .7, 'beside them'); } finally { k.g.free(); } }
});
test('left to itself a griffin knight goes after raiders: lands on them, spears those who are down, and flies home when nobody is left', () => {
  for (const x of [0, .3]) { const g = stage(null, [['griffinKnight', x, -5]]); try {
    const foes = [-1.6, -.5, .6, 1.7, .1].map((x, i) => g.us.recruit('footman', x, i > 3 ? 9.2 : 8)), u = g.us.home[0], speared = () => g.log.filter(e => e.type === 'down' && /^Speared on the ground/.test(e.inferred ?? '')); for (const o of foes) o.nerve = 1e9;
    assert.ok(g.step(8 * HZ, () => g.said(/griffin landed on|landed on \d of them/)), g.told()); assert.ok(u.z > 0, `it went to them: ${u.z}`); assert.ok(g.step(6 * HZ, () => speared().length >= 2), g.told());
    for (const o of foes) if (o.state !== 'down') g.us.hurt(o, 99, 'x', 'Test', 'cut'); g.us.recruit('footman', 20, 40).mem.hidden = 1; assert.ok(g.step(15 * HZ, () => Math.hypot(u.x - x, u.z + 5) < 1.2 && g.us.feet(g.of('griffin')[0]) < .3), g.told());
  } finally { g.free(); } }
});
test('the spear reaches as far as a pike, and hurts somebody on the ground far more than somebody standing', () => {
  const hits = (lies: boolean) => { const g = stage(null, [['griffinKnight', 0, -5]]); try { const o = g.us.recruit('footman', 0, -2.4), h = g.of('griffin')[0]; o.hp = o.maxHp = 60; o.hold = 1e9; o.nerve = 1e9; h.mem.rested = 1e9; if (lies) { g.us.topple(o, 'Test', null); o.mem.stunned = 1e9; } g.step(8 * HZ); return 60 - o.hp; } finally { g.free(); } };
  const up = hits(false), down = hits(true); assert.ok(up > 0 && down > 3 * up, `${up} standing, ${down} on the ground`);
});
test('told to hold a deck a griffin knight stays there, whoever is about; told to fall back it keeps to the bell', () => {
  const g = stage(TOWER(), [['griffinKnight', 0, -6]]); try { const u = g.us.home[0]; g.s.command({ type: 'move', ids: [u.id], x: 0, y: 3, z: 3 }); assert.ok(g.step(600, () => g.said(/landed at a new post/)), g.told()); for (const x of [-4, 4]) { const o = g.us.recruit('footman', x, 9); o.hold = 1e9; } g.step(10 * HZ); assert.ok(g.us.feet(u) > 2.5, g.told()); } finally { g.free(); }
  const k = stage(null, [['griffinKnight', 0, -5]]); try { k.s.command({ type: 'stance', stance: 'back' } as never); const o = k.us.recruit('footman', 0, 9); o.hold = 1e9; k.step(10 * HZ); assert.ok(k.us.home[0].z < -2, k.told()); } finally { k.free(); }
});
