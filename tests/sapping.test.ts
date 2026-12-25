// Sappers dig: in the open while they do it, out of reach once they are down, and buried if the hole goes.
import assert from 'node:assert/strict';
import test from 'node:test';
import { D, RAPIER, Simulation, stones, yard as field } from './people.lab.ts';
import { stage, type Man } from './reinforce.lab.ts';
import type { Blueprint, Scenario } from '../src/sim/model.ts';
import type { Put } from './designs.ts';
import { shoulders } from '../src/sim/layout.ts';
import { depth, ENTER, SAP } from '../src/sim/sapping.ts';
import { frameAt, newRecording, pose, POSE } from '../src/game/recording.ts';
import { standsIn } from '../src/game/view/holes.ts';

const wall = (rows = 4) => D('timber', stones(rows, 0), 'mortar') as Blueprint;
/** Rock on both sides, so that the wall closes the way. */
const shut = { terrain: shoulders(3.3, 1.5, -3, 1.5) };
const deck = () => D('timber', [['post', -1, 0], ['post', 1, 0], ['beam', 0, 0, 0], ['plank', -.5, 0, 90], ['plank', .5, 0, 90]] as Put[], 'iron') as Blueprint;
const step = (g: { log: { hole?: { step: string } }[] }) => g.log.flatMap(e => e.hole && !/stroke|fill$/.test(e.hole.step) ? [e.hole.step] : []).join(' ');
function dig(bp: Blueprint, men: Man[] = [], n = 1, o: Partial<Scenario> = {}, tough = true) { const g = stage(bp, men, { ...(bp.pieces.some(p => p.kind === 'stone') ? shut : {}), ...o }), us = Array.from({ length: n }, (_, i) => g.us.recruit('sapper', i * .9, 9)); if (tough) for (const u of us) u.hp = u.maxHp = 60; return { ...g, u: us[0], men: us, hole: () => g.us.saps.list[0], deep: () => g.step(4000, () => us[0].mem.hidden) }; }

test('he digs some metres out, goes under, and the wall comes down over his gallery', () => {
  const g = dig(wall()); try {
    const stood = g.s.bodies.filter(b => b.kind === 'stone' && !b.gone).length, high = () => Math.max(...g.s.bodies.filter(b => b.kind === 'stone' && !b.gone && Math.abs(g.s.pos(b)[0] - g.hole().to[0]) < 1).map(b => g.s.pos(b)[1])); assert.ok(g.deep(), g.told());
    const h = g.hole(); assert.ok(h.long > 3 && h.long < 7.2, `${h.long} m`); const was = high(); assert.ok(g.step(3000, () => h.done), step(g)); g.step(240);
    if (process.env.SHOW) console.log(step(g), was, high(), g.told()); assert.equal(step(g), 'dig under lit fall'); assert.ok(g.s.bodies.filter(b => b.kind === 'stone' && !b.gone).length < stood); assert.ok(was > 1.5 && g.us.war.reach(g.u), `the wall is still shut, ${high()} m`);
    assert.ok(!g.u.mem.hidden && g.u.b.col.isEnabled() && g.us.feet(g.u) > -.1 && g.u.state !== 'down', g.told());
  } finally { g.free(); }
});
test('with the way open he goes under the post that holds the most', () => {
  const g = dig(deck()); try { assert.ok(g.step(5000, () => step(g).endsWith('fall')), step(g) + g.told()); g.step(2000); assert.ok(g.s.bodies.some(b => b.gone && /^post/.test(b.id)) || g.log.some(e => e.type === 'split' && /^post/.test(e.id)), 'the post stands'); assert.ok(Math.min(...g.s.bodies.filter(b => !b.gone && b.kind === 'board').map(b => g.s.pos(b)[1])) < 1.6, 'the deck stands'); } finally { g.free(); }
});
test('archers can shoot him while he digs, and not once he is under', () => {
  const men: Man[] = [['archer', -1, -3], ['archer', 0, -3], ['archer', 1, -3]];
  const a = dig(deck(), men, 1, {}, false); try { assert.ok(a.step(3000, () => a.u.state === 'down' || a.u.state === 'retreat'), a.told()); assert.equal(step(a).split(' ')[0], 'dig'); assert.ok(!/under/.test(step(a)), step(a)); } finally { a.free(); }
  const b = dig(deck(), men); try { assert.ok(b.step(4000, () => { b.u.stress = 0; return b.u.mem.hidden; }), b.told()); assert.ok(b.u.hp < 60, 'nobody shot him as he dug'); const hp = b.u.hp; b.step(600, () => { assert.ok(b.u.mem.hidden); assert.equal(b.u.hp, hp); }); } finally { b.free(); }
});
test('two dig faster than one', () => {
  const t = (n: number) => { const g = dig(wall(), [], n); try { let from = 0, k = 0; g.step(5000, () => { k++; if (!from && g.hole()?.work) from = k; return g.u.mem.hidden || g.men.some(u => u.mem.hidden); }); if (n > 1) { g.step(120); assert.ok(g.men.every(u => u.mem.hidden), g.told()); assert.equal(g.us.saps.list.length, 1); } return k - from; } finally { g.free(); } }, one = t(1), two = t(2); assert.ok(two < one * .85, `${two} against ${one}`);
});
test('a mason fills the hole in, and whoever is inside is buried: the deck stands', () => {
  const g = dig(deck(), [['mason', -4, -2]]); try { g.us.home[0].hp = g.us.home[0].maxHp = 50; assert.ok(g.deep(), g.told()); assert.ok(g.step(1500, () => g.hole().done), g.told()); assert.match(step(g), /filled$/); assert.equal(g.u.state, 'down'); assert.ok(g.us.feet(g.u) < -.5, 'he lies in it'); g.step(200); assert.ok(g.us.feet(g.u) < -.5 && !/fall/.test(step(g)), g.told()); } finally { g.free(); }
});
test('from inside a closed wall a mason breaks into the end of the gallery before the props burn through', () => {
  const g = dig(wall(), [['mason', 0, -4]]); try { assert.ok(g.deep(), g.told()); assert.ok(g.step(3000, () => g.hole().done), g.told()); assert.match(step(g), /filled$/, g.told()); assert.equal(g.u.state, 'down'); } finally { g.free(); }
});
test('a heavy stone on the hole caves it in, one beside it does not', () => {
  const g = dig(wall()); try { assert.ok(g.deep(), g.told()); const [x, , z] = g.hole().at; g.s.boulder([x + 3, 6, z], [0, 0, 0], 60, 'home'); g.step(120); assert.ok(!g.hole().done, step(g)); g.s.boulder([x + .5, 6, z], [0, -4, 0], 60, 'home'); assert.ok(g.step(120, () => g.hole().done), 'still open'); assert.match(step(g), /crushed$/); assert.equal(g.u.state, 'down'); } finally { g.free(); }
});
test('a mangonel of yours aims at the hole and hits it before long', () => {
  let hit = 0, aimed = 0; for (const x of [0, 1.2, -1.2]) {
    const bp = deck(); bp.pieces.push({ id: 'mangonel-1', kind: 'mangonel', x, y: .45, z: -8.5, yaw: 0 } as never); const g = dig(bp, [['guard', x - .8, -10], ['guard', x + .8, -10]]);
    try { assert.ok(g.deep(), g.told()); g.step(3000, () => g.hole().done); if (process.env.SHOW) console.log(step(g), g.log.filter(e => e.type === 'fired').map(e => e.tick + e.observed)); aimed += +g.log.some(e => /at the hole/.test(e.observed)); hit += +/crushed$/.test(step(g)); } finally { g.free(); }
  }
  assert.ok(hit >= 2, `${hit} of 3, aimed ${aimed}`);
});
test('with somebody down in it, the crew aims at the hole itself', () => {
  const bp = deck(); bp.pieces.push({ id: 'mangonel-1', kind: 'mangonel', x: 0, y: .45, z: -8.5, yaw: 0 } as never); const g = dig(bp, [['guard', -.8, -10], ['guard', .8, -10]]);
  try { const e = g.s.engines.list.find(e => e.id === 'mangonel-1')!; assert.ok(g.step(4000, () => { e.next = g.s.tick + 60; return g.u.mem.hidden; }), g.told()); g.step(1100, () => g.hole().done); assert.ok(g.log.some(e => /at the hole/.test(e.observed)), g.log.filter(e => e.type === 'fired').map(e => e.observed).join() + g.told()); assert.match(step(g), /crushed$/); } finally { g.free(); }
});
test('called off, he comes up where he went down; the hole of a dead man stays half dug', () => {
  const g = dig(wall()); try { assert.ok(g.deep(), g.told()); g.us.retreat(g.u); g.step(3); assert.ok(!g.u.mem.hidden && g.us.feet(g.u) > -.1, g.told()); assert.match(step(g), /left$/); } finally { g.free(); }
  const d = dig(wall()); try { assert.ok(d.step(3000, () => d.hole()?.work > 100), d.told()); d.us.hurt(d.u, 99, 'x', 'Test', 'arrow'); d.step(400); assert.match(step(d), /left$/); d.step(1500); assert.ok(!/fall/.test(step(d))); } finally { d.free(); }
});
test('a moat stops them, and the same yard plays the same twice', () => {
  const m = dig(wall(), [], 1, { moats: [{ x0: -12, x1: 12, z0: 1.4, z1: 3 }] }); try { m.step(2500); assert.equal(m.us.saps.list.length, 0, step(m)); } finally { m.free(); }
  const run = () => { const g = dig(wall(), [['mason', 0, -4]], 2); try { g.step(2600); return JSON.stringify([step(g), g.log.map(e => [e.tick, e.observed]), g.men.map(u => [u.x, u.y, u.z])]); } finally { g.free(); } }; assert.equal(run(), run());
});
/** The way is shut by timber alone, between rocks. */
const row = (pitch: number) => D('timber', Array.from({ length: Math.floor(6.4 / pitch) + 1 }, (_, i) => ['post', -3.2 + i * pitch, 0]) as Put[], 'iron') as Blueprint;
for (const [name, pitch] of [['a row of posts', .775], ['a tight palisade', .42]] as const) test(`${name} goes down into the pit and leaves a way through`, () => {
  const g = dig(row(pitch), [], 1, shut); try { assert.ok(!g.us.war.reach(g.u), 'open from the start'); assert.ok(g.deep(), g.told()); assert.ok(g.step(3000, () => g.hole().done), step(g)); g.step(900); assert.ok(g.us.war.reach(g.u), `still shut: ${g.s.bodies.filter(b => !b.gone && b.kind === 'log').map(b => `${b.id} ${g.s.pos(b).map(k => k.toFixed(1))}`).join(' ')}`); } finally { g.free(); }
});
test('chips from a stone beside the hole cut him while he digs, not once he is under', () => {
  for (const under of [false, true]) { const g = dig(wall()); try {
    assert.ok(under ? g.deep() : g.step(3000, () => g.hole()?.work > 60), g.told()); const E = g.s.engines, find = E.find.bind(E); E.find = (id => id === 'mangonel-9' ? { id, type: 'mangonel' } : find(id)) as typeof E.find;
    const b = g.s.boulder([g.u.x + .8, .3, g.u.z], [0, 0, 0], 140, 'home'), hp = g.u.hp; (E.throwing as unknown as { shatter(f: object): void }).shatter({ by: 'mangonel-9', b }); assert.equal(g.u.hp < hp, !under, `${under ? 'under' : 'digging'}: ${hp} to ${g.u.hp}`); assert.equal(g.u.state === 'fallen', !under);
  } finally { g.free(); } }
});
test('two who come out of one hole do not stand in each other', () => {
  const g = dig(wall(), [], 2); try { assert.ok(g.step(5000, () => g.men.every(u => u.mem.hidden)), g.told()); g.men.forEach(u => g.us.retreat(u)); g.step(2); assert.ok(Math.hypot(g.men[0].x - g.men[1].x, g.men[0].z - g.men[1].z) > .7, g.men.map(u => [u.x, u.z]).join(' ')); } finally { g.free(); }
});
test('a mason who runs off leaves the hole to the next one', () => {
  const g = dig(deck(), [['mason', -2, -2], ['mason', 3, -5]]); try { assert.ok(g.deep(), g.told()); assert.ok(g.step(300, () => g.us.home.some(u => u.mem.job === 'fill'))); const one = g.us.home.find(u => u.mem.job === 'fill')!, two = g.us.home.find(u => u !== one)!; g.us.retreat(one); one.mem.job = ''; two.hp = two.maxHp = 50; assert.ok(g.step(1500, () => { one.mem.job = ''; one.mem.fills = g.hole().id; return g.hole().done; }), g.told()); assert.match(step(g), /filled$/); } finally { g.free(); }
});
test('a recording that begins while they are under still has the hole in it', () => {
  const g = dig(wall()); try { assert.ok(g.deep(), g.told()); g.step(200); const h = g.hole(), from = h.open; g.s.drain(); g.s.restart(); const kept = g.s.drain().events.filter(e => e.hole); assert.equal(kept.length, 1); assert.equal(kept[0].observed, ''); assert.equal(kept[0].hole!.was!.open, from); assert.equal(kept[0].hole!.dug, 1); } finally { g.free(); }
});
test('a gate between stone piers goes down too, and lets them in', () => {
  const bp = D('timber', [-2.8, -1.9, 1.9, 2.8].flatMap(x => [0, 1, 2, 3].map(k => ['stone', x, 0, .25 + k * .5] as Put)), 'mortar') as Blueprint; bp.pieces.push({ id: 'gate-1', kind: 'gate', x: 0, y: 1.1, z: 0, yaw: 0 } as never);
  const g = dig(bp); try { assert.ok(!g.us.war.reach(g.u)); assert.ok(g.deep(), g.told()); assert.ok(g.step(3000, () => g.hole().done), step(g)); g.step(900); assert.ok(g.us.war.reach(g.u), 'still shut'); } finally { g.free(); }
});
const yard = (rock: { c: [number, number, number]; h: [number, number, number] }) => { const bp = deck(); bp.pieces.push({ id: 'mangonel-1', kind: 'mangonel', x: 0, y: .45, z: -8.5, yaw: 0 } as never); return dig(bp, [['guard', -.8, -10], ['guard', .8, -10]], 1, { terrain: [rock] }); };
test('no stone is thrown at a hole behind a rock', () => {
  const g = yard({ c: [0, 5, -5.5], h: [2, 5, .5] }); try { const e = g.s.engines.list.find(e => e.id === 'mangonel-1')!; assert.ok(g.step(5000, () => { e.next = g.s.tick + 60; return g.u.mem.hidden; }), g.told()); const from = g.log.length; g.step(700); assert.ok(!g.log.slice(from).some(k => k.type === 'fired'), g.log.filter(k => k.type === 'fired').map(k => k.observed).join()); } finally { g.free(); }
});
test('an engine they cannot hit does not keep them from the hole', () => {
  const bp = deck(); bp.pieces.push({ id: 'mangonel-1', kind: 'mangonel', x: 0, y: .45, z: -8.5, yaw: 0 } as never); const g = dig(bp, [['guard', -.8, -10], ['guard', .8, -10]], 1, { terrain: [{ c: [0, 5, 10.2], h: [2.5, 5, .4] }], engines: [{ id: 'ballista-1', type: 'ballista', x: 0, z: 12 }] } as never);
  try { const e = g.s.engines.list.find(e => e.id === 'mangonel-1')!; assert.ok(g.step(5000, () => { e.next = g.s.tick + 60; return g.u.mem.hidden; }), g.told()); const from = g.log.length; g.step(1100, () => g.hole().done); assert.ok(g.log.slice(from).some(k => k.type === 'fired' && k.id === 'mangonel-1'), g.told()); } finally { g.free(); }
});
test('they climb out of the mouth before the ground gives way, and the wall still falls', () => {
  const g = dig(wall(), [], 2); try { assert.ok(g.step(5000, () => g.men.every(u => u.mem.hidden)), g.told()); assert.ok(g.step(3000, () => g.men.every(u => !u.mem.hidden)), step(g)); assert.equal(step(g), 'dig under lit', 'out before the fall'); assert.ok(g.step(200, () => g.hole().done), step(g)); assert.match(step(g), /fall$/); } finally { g.free(); }
});
test('no stone is left hanging in the air over the pit', () => {
  const g = dig(wall()); try { assert.ok(g.deep(), g.told()); const h = g.hole(); assert.ok(g.step(3000, () => h.fell !== undefined), step(g)); g.step(110);
    const up = g.s.bodies.filter(b => b.kind === 'stone' && !b.gone && b.shifted && Math.hypot(g.s.pos(b)[0] - h.to[0], g.s.pos(b)[2] - h.to[2]) < 1.5 && g.s.pos(b)[1] > h.to[1] + 1.5); assert.equal(up.length, 0, up.map(b => b.id + ' ' + g.s.pos(b).map(k => k.toFixed(1))).join());
  } finally { g.free(); }
});
test('the hole takes them in by steps and never lifts them', () => {
  for (const first of [true, false]) { let was = depth(0, first); for (let t = 1; t <= (first ? SAP.down : ENTER.gone); t++) { const now = depth(t, first); assert.ok(now >= was - 1e-9 && now - was < .12, `${first} ${t}: ${was} to ${now}`); was = now; } assert.ok(was > 1.7, `${was}`); }
});
test('drawn between two records he does not leap out of the hole as he goes under', () => {
  const sc = field([{ t: 0, type: 'sapper', count: 1 }], shut), sim = new Simulation(RAPIER, wall(), sc, {}); try {
    for (let i = 0; i < 6000 && !sim.units.saps.list.some(h => h.open >= 0); i++) sim.step(); const open = sim.units.saps.list[0]?.open; assert.ok(open > 0, 'he never went under'); for (let i = 0; i < 20; i++) sim.step();
    const r = newRecording(1, wall(), sc), out = sim.drain(); for (const b of out.bodies) r.bodies[b.slot] = b; const { frames, events, notes, aims, shots, wounds } = out; Object.assign(r, { frames, events, notes, aims, shots, wounds });
    const man = r.bodies.find(b => b?.type === 'sapper')!, P = new Float32Array(POSE), all = r.frames;
    for (const kept of [true, false]) { r.frames = all.filter(f => kept || f.tick !== open); let was = NaN; // a record is made every other tick: it may or may not fall on the one he goes under at
      for (let t = open - 6; t <= open + 10; t += .25) { pose(r, man.slot, t, frameAt(r, t), P); const y = P[1] - standsIn(r, P[0], P[1], P[2], t, man.dims[0] + man.dims[1]); assert.ok(!(Math.abs(y - was) > .1), `${kept} ${t - open}: ${was} to ${y}`); was = y; } }
  } finally { sim.free(); }
});
