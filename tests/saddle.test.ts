import { able } from '../src/sim/units.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { stage, TOWER } from './reinforce.lab.ts';
import { D, stones } from './people.lab.ts';
import { CHARGE, RELIEF } from '../src/sim/saddle.ts';
import type { Blueprint, UnitKind } from '../src/sim/model.ts';
import { DRIVE, LASTS } from '../src/sim/wind.ts';
import { HZ, type SimEvent } from '../src/sim/tune.ts';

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
test('one horn brings six knights, who charge again and again; more blowing brings nobody', () => {
  const g = stage(null, [['guard', 0, -5]], { calls: { horn: 1 } }); try {
    g.us.home[0].hp = 900; const foes = Array.from({ length: 10 }, (_, i) => g.us.recruit('footman', (i % 5) - 2, 5 + (i > 4 ? 1.2 : 0))); for (const f of foes) { f.hp = f.maxHp = 60; f.nerve = Infinity; f.pace = .1; } for (let i = 0; i < 5; i++) g.s.command(HORN); const came = new Set<string>();
    g.step(45 * HZ, () => { for (const u of g.of('reliefCavalry')) came.add(u.id); return false; });
    assert.equal(came.size, RELIEF.knights, g.told()); const runs = new Map<string, SimEvent[]>(); for (const e of g.log) if (e.type === 'slam' && e.lance) runs.set(e.id, [...runs.get(e.id) ?? [], e]); const all = [...runs.values()]; assert.ok(all.length >= 4 && all.filter(l => l.length > 1).length >= 3, `${all.map(l => l.length)} charges`);
    for (const l of all) { for (let i = 1; i < l.length; i++) assert.ok(l[i].tick - l[i - 1].tick > 5 * HZ, `${l[i].tick - l[i - 1].tick} ticks apart`); const broke = l.findIndex(e => e.lance === 'broke'); assert.ok(l.every((e, i) => e.lance === (broke < 0 || i < broke ? 'whole' : i === broke ? 'broke' : 'gone')), l.map(e => e.lance).join()); }
  } finally { g.free(); }
});
test('in the saddle only charging tires a relief knight, and on foot they tire like a knight', () => {
  const g = stage(null, [['guard', 0, -5]], { calls: { horn: 1 } }); try {
    g.us.home[0].hp = 900; for (let i = 0; i < 10; i++) { const f = g.us.recruit('footman', (i % 5) - 2, 5 + (i > 4 ? 1.2 : 0)); f.hp = f.maxHp = 900; f.nerve = Infinity; f.pace = .1; } g.s.command(HORN); g.step(2);
    const team = g.of('reliefCavalry'), was = new Map(team.map(u => [u.id, 1])); for (const u of team) { u.nerve = Infinity; u.hp = u.maxHp = 900; const m = g.us.find(u.mem.ride as string)!; m.hp = m.maxHp = 900; }
    let from = g.log.length, charges = 0; g.step(40 * HZ, () => { const hit = new Set(g.log.slice(from).filter(e => e.type === 'slam').map(e => e.id)); from = g.log.length;
      for (const u of team) { const drop = was.get(u.id)! - u.stamina; if (drop > 1e-9) { assert.ok(u.mem.ride && hit.has(u.id) && drop < DRIVE + 1e-9, `${u.id} lost ${drop} without a charge`); charges++; } was.set(u.id, u.stamina); } return false; });
    assert.ok(charges > 6, `${charges} charges`); assert.ok(team.some(u => u.stamina < 1 - 2 * DRIVE));
    const u = team[0]; u.stamina = 1; const fresh = g.us.combat(u).time; u.stamina = .1; assert.ok(g.us.combat(u).time > fresh);
  } finally { g.free(); }
  const k = stage(null, [['guard', 0, -5]]); try { const u = k.us.summon('reliefCavalry', 0, 0, 0, 0); u.stamina = .2; k.step(5 * HZ); assert.ok(u.mem.ride && u.stamina > .3, `rest in the saddle gives ${u.stamina}`); } finally { k.free(); }
  assert.equal(LASTS.reliefCavalry, LASTS.knight);
  const f = stage(null, [['guard', 0, -5]]); try {
    const u = f.us.summon('reliefCavalry', 0, 0, 0, 0); u.hp = u.maxHp = 900; f.step(5); f.us.hurt(f.us.find(u.mem.ride as string)!, 99, 'x', 'Test', 'arrow'); f.step(4 * HZ); assert.ok(!u.mem.ride); u.stamina = 1;
    const o = f.us.recruit('footman', u.x, u.z + 1.5); o.hp = o.maxHp = 900; o.nerve = Infinity; f.step(5 * HZ); assert.ok(u.stamina < .9, `on foot beside a raider: ${u.stamina}`);
  } finally { f.free(); }
});
test('two lances in five break on the man they hit', () => {
  let broke = 0, n = 0; for (let k = 0; k < 14; k++) { const g = stage(null, [['guard', 0, -7]], { calls: { horn: 1 } }); g.s.bp.seed = 40 + k; try { for (let i = 0; i < 12; i++) g.us.recruit('footman', (i % 6) * 1.2 - 3, 3 + Math.floor(i / 6)); g.s.command(HORN); g.step(6 * HZ); for (const e of g.log) if (e.type === 'slam' && (e.lance === 'broke' || e.lance === 'whole')) { n++; broke += +(e.lance === 'broke'); } } finally { g.free(); } }
  console.log(`# ${broke} of ${n}`); assert.equal(CHARGE.breaks, .4); assert.ok(n > 40 && Math.abs(broke / n - .4) < .16, `${broke} of ${n}`);
});
test('a knight with people all round him fights where he is, and rides out as soon as there is a gap', () => {
  const g = stage(null, [['guard', 0, -8]]); try {
    const u = g.us.summon('reliefCavalry', 0, 0, 3, 0), ring = Array.from({ length: 9 }, (_, i) => g.us.recruit('footman', Math.sin(i * .698) * 1.45, 3 + Math.cos(i * .698) * 1.45)); u.nerve = Infinity; u.hp = u.maxHp = 90; const m = g.us.find(u.mem.ride as string)!; m.hp = m.maxHp = 90; for (const f of ring) { f.hp = f.maxHp = 90; f.nerve = Infinity; }
    const at = ring.map(f => [f.x, f.z]), pin = () => ring.forEach((f, i) => { if (!f.b.gone) { const p = f.b.rb.translation(); f.b.rb.setTranslation({ x: at[i][0], y: p.y, z: at[i][1] }, true); f.b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); } }); let struck = 0; g.step(6 * HZ, () => { pin(); struck += +/Fighting/.test(u.reason); return false; });
    assert.equal(u.mem.leg, 'press', g.told()); assert.ok(struck > 60, `${struck} ticks of fighting`); assert.ok(Math.hypot(u.x, u.z - 3) < 1.2); for (const f of ring.slice(0, 5)) g.s.remove(f.b); at.length = 0; for (const f of ring) at.push([f.x, f.z]);
    assert.ok(g.step(4 * HZ, () => { pin(); return Math.hypot(u.x, u.z - 3) > 4; }), g.told()); assert.ok(g.step(14 * HZ, () => { pin(); return g.log.some(e => e.type === 'slam' && e.id === u.id); }), `no charge after he got out\n${g.told()}`);
  } finally { g.free(); }
});
test('they go and look for raiders wherever they are, and stop one at the bell before anything else', () => {
  const g = stage(null, [['guard', 0, -8]]), k = stage(null, [['guard', 6, 6]]); try {
    const u = g.us.summon('reliefCavalry', -8, 0, 0, 90); u.nerve = Infinity; const f = g.us.recruit('bowman', 7, 9); f.nerve = Infinity; f.pace = 0; f.hp = f.maxHp = 30; assert.ok(g.step(12 * HZ, () => g.log.some(e => e.type === 'slam' && e.other === f.id)), g.told());
    const v = k.us.summon('reliefCavalry', 2, 0, 0, 0), B = k.s.s.bell, crowd = [0, 1, 2].map(i => k.us.recruit('footman', i - 1, 9)), thief = k.us.recruit('footman', B[0] + .5, B[2] + 1); for (const o of [...crowd, thief]) { o.nerve = Infinity; o.hp = o.maxHp = 40; } k.step(6 * HZ); assert.ok(Math.hypot(v.x - B[0], v.z - B[2]) < 4.5, k.told()); assert.ok(k.log.some(e => e.type === 'hurt' && e.id === thief.id), 'nobody touched him');
  } finally { g.free(); k.free(); }
});
test('a relief knight who lost the horse goes after the raiders on foot', () => {
  const g = stage(null, [['guard', 0, -8]]); try {
    const u = g.us.summon('reliefCavalry', -6, 0, 0, 0), f = g.us.recruit('footman', 5, 8); u.hp = u.maxHp = 40; f.nerve = Infinity; f.hp = f.maxHp = 40; f.pace = .05; g.step(5); g.us.hurt(g.us.find(u.mem.ride as string)!, 99, 'x', 'Test', 'arrow'); assert.ok(g.step(25 * HZ, () => !u.mem.ride && Math.hypot(u.x - f.x, u.z - f.z) < 1.4), g.told());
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
test('left to itself a griffin knight goes for raiders who come near: lands on them, spears those who are down, and flies home when nobody is left', () => {
  for (const x of [0, .3]) { const g = stage(null, [['griffinKnight', x, -5]]); try {
    const foes = [-1.6, -.5, .6, 1.7, .1].map((x, i) => g.us.recruit('footman', x, i > 3 ? 9.2 : 8)), u = g.us.home[0], speared = () => g.log.filter(e => e.type === 'down' && /^Speared on the ground/.test(e.inferred ?? '')); for (const o of foes) o.nerve = 1e9;
    assert.ok(g.step(8 * HZ, () => g.said(/griffin landed on|landed on \d of them/)), g.told()); assert.ok(u.z > -2, `it went to them: ${u.z}`); assert.ok(g.step(6 * HZ, () => speared().length >= 2), g.told());
    for (const o of foes) if (o.state !== 'down') g.us.hurt(o, 99, 'x', 'Test', 'cut'); g.us.recruit('footman', 20, 40).mem.hidden = 1; assert.ok(g.step(15 * HZ, () => Math.hypot(u.x - x, u.z + 5) < 1.2 && g.us.feet(g.of('griffin')[0]) < .3), g.told());
  } finally { g.free(); } }
});
test('a griffin knight with no orders waits for raiders to come near its post, and goes further only when told to', () => {
  const run = (z: number, tell?: (g: ReturnType<typeof stage>, foe: string) => void) => { const g = stage(null, [['griffinKnight', 0, -6]]); try { const u = g.us.home[0], o = g.us.recruit('footman', 0, z); o.hold = o.nerve = 1e9; o.hp = o.maxHp = 60; tell?.(g, o.id); let most = 0; g.step(8 * HZ, () => { most = Math.max(most, Math.hypot(u.x, u.z + 6)); return false; }); return most; } finally { g.free(); } };
  assert.ok(run(9) < 1, 'fifteen metres off'); assert.ok(run(3.5) < 1, 'nine and a half'); assert.ok(run(1) > 4, 'seven: near enough');
  assert.ok(run(9, g => g.s.command({ type: 'sally', on: true })) > 8, 'the order to sally'); assert.ok(run(9, (g, id) => g.s.command({ type: 'attack', ids: [g.us.home[0].id], id })) > 8, 'shown one of them');
  const g = stage(null, [['griffinKnight', 0, -6]]); try { const u = g.us.home[0], o = g.us.recruit('footman', 7, 9); o.hold = o.nerve = 1e9; g.s.command({ type: 'move', ids: [u.id], x: -5, y: 0, z: 2 }); assert.ok(g.step(600, () => g.said(/landed at a new post/)), g.told()); g.step(8 * HZ); assert.ok(Math.hypot(u.x + 5, u.z - 2) < 1, `stays where it was sent: ${g.told()}`); } finally { g.free(); }
});
test('the spear reaches as far as a pike, and hurts somebody on the ground far more than somebody standing', () => {
  const hits = (lies: boolean) => { const g = stage(null, [['griffinKnight', 0, -5]]); try { const o = g.us.recruit('footman', 0, -2.4), h = g.of('griffin')[0]; o.hp = o.maxHp = 60; o.hold = 1e9; o.nerve = 1e9; h.mem.rested = 1e9; if (lies) { g.us.topple(o, 'Test', null); o.mem.stunned = 1e9; } g.step(8 * HZ); return 60 - o.hp; } finally { g.free(); } };
  const up = hits(false), down = hits(true); assert.ok(up > 0 && down > 3 * up, `${up} standing, ${down} on the ground`);
});
test('told to hold a deck a griffin knight stays there, whoever is about; told to fall back it keeps to the bell', () => {
  const g = stage(TOWER(), [['griffinKnight', 0, -6]]); try { const u = g.us.home[0]; g.s.command({ type: 'move', ids: [u.id], x: 0, y: 3, z: 3 }); assert.ok(g.step(600, () => g.said(/landed at a new post/)), g.told()); for (const x of [-4, 4]) { const o = g.us.recruit('footman', x, 9); o.hold = 1e9; } g.step(10 * HZ); assert.ok(g.us.feet(u) > 2.5, g.told()); } finally { g.free(); }
  const k = stage(null, [['griffinKnight', 0, -5]]); try { k.s.command({ type: 'stance', stance: 'back' } as never); const o = k.us.recruit('footman', 0, 9); o.hold = 1e9; k.step(10 * HZ); assert.ok(k.us.home[0].z < -2, k.told()); } finally { k.free(); }
});
test('a griffin gets at a trebuchet behind the edge of the yard: by landing beside it, shown one of its crew, or shown the engine', () => {
  const run = (tell: (g: ReturnType<typeof stage>, x: number, z: number) => void, until: (g: ReturnType<typeof stage>) => boolean) => {
    const g = stage(null, [['griffinKnight', 0, 2], ['griffinKnight', 4, 2]]); try {
      const z = g.s.s.yard.z1 + 8, e = g.s.engines.bring('trebuchet', 0, z, false); g.step(60); assert.equal(e.crew.length, 3, 'worked by three'); assert.ok(g.s.nav.cell(0, z) < 0, 'outside the yard');
      const crew = e.crew.map(id => g.us.find(id)!); tell(g, 0, z); assert.ok(g.step(25 * HZ, () => until(g)), g.told()); return { g, crew, z, said: g.log.filter(k => /noway/.test(k.type)).length };
    } finally { g.free(); }
  }, both = (g: ReturnType<typeof stage>) => g.us.home.map(u => u.id), down = (g: ReturnType<typeof stage>) => !g.us.list.some(o => o.side === 'raid' && !o.b.gone && o.state !== 'down' && o.hp > 0);
  const moved = run((g, x, z) => g.s.command({ type: 'move', ids: both(g), x: x + 5, y: 0, z }), g => g.said(/landed at a new post/) === 2); assert.equal(moved.said, 0);
  run((g) => g.s.command({ type: 'attack', ids: both(g), id: g.us.list.find(o => o.type === 'crew')!.id }), g => g.us.list.filter(o => o.type === 'crew' && (o.state === 'down' || o.hp <= 0)).length > 0);
  run((g) => g.s.command({ type: 'attack', ids: both(g), id: g.s.engines.list.find(e => e.type === 'trebuchet')!.id }), down);
});
