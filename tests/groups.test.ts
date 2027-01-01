import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { Simulation } from '../src/sim/sim.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { cost, parseBlueprint, surfaceAt, type Blueprint, type Scenario } from '../src/sim/model.ts';
import { WALL, applyGhost, ghosts, place, type Brush, type Spot } from '../src/game/editing.ts';
import { chosen, draggedAll, group, grouped, members, nudgedAll, pickedToo, removeAll, similar, turnedAll, ungroup } from '../src/game/groups.ts';
import { starterPlans } from '../src/game/starterPlans.ts';

const sc: Scenario = { ...SCENARIOS.sandbox, terrain: [], impacts: [], groups: [], engines: [] };
const empty: Blueprint = { ...SCENARIOS.sandbox.starter, pieces: [], fastenings: [], units: [] };
const at = (x: number, z: number): Spot => ({ x, z, yaw: 0, roll: 0 });
const put = (b: Blueprint, tool: Brush['tool'], x: number, z: number, more: Partial<Brush> = {}, kind: Brush['fastenWith'] = 'rope') => {
  const g = ghosts({ tool, yaw: 0, roll: null, lift: 0, fastenWith: kind, wall: WALL, ...more }, at(x, z), at(x, z), b, sc);
  assert.equal(g.find(q => q.error)?.error, undefined); return place(g, sc, kind)(b);
};
const go = (b: Blueprint, g: ReturnType<typeof nudgedAll>) => { assert.ok(g?.length); assert.equal(g[0].error, null); return applyGhost(g[0], sc)(b); };
const stands = (b: Blueprint) => { const sim = new Simulation(RAPIER, structuredClone(b), sc); try { for (let i = 0; i < 240; i++) sim.step(); for (const p of b.pieces) { const q = sim.body(p.id); assert.ok(q && !q.gone && !q.shifted, p.id); } } finally { sim.free(); } };
const saved = (b: Blueprint) => parseBlueprint(JSON.parse(JSON.stringify(b)), SCENARIOS);

test('a tower is one group from the start: it moves and turns whole, with its mortar and its archer', () => {
  let b = put(empty, 'watchtower', 0, 0, {}, 'mortar');
  const n = b.pieces.length, joints = b.fastenings.length, price = cost(b), ids = members('stone-1', b);
  assert.equal(ids.length, n); assert.ok(grouped(ids, b));
  b = { ...b, units: [{ id: 'archer-1', kind: 'archer', x: 0, y: surfaceAt(0, 0, b.pieces, []), z: 0, yaw: 0 }] };
  b = go(b, nudgedAll(ids, 2, 1, b, sc)); assert.deepEqual([b.units[0].x, b.units[0].z], [2, 1]);
  for (let i = 0; i < 9; i++) b = go(b, turnedAll(ids, { yaw: 45 }, b, sc));
  assert.equal(b.pieces.length, n); assert.equal(b.fastenings.length, joints); assert.equal(cost({ ...b, units: [] }), price);
  assert.equal(b.units[0].y, surfaceAt(b.units[0].x, b.units[0].z, b.pieces, [])); stands(b);
  assert.deepEqual(saved(b).pieces, b.pieces);
  assert.equal(removeAll(ids, sc)(b).pieces.length, 0);
});

test('Raise never leaves a tower hanging, and one that hangs can be let down', () => {
  const high = ghosts({ tool: 'watchtower', yaw: 0, roll: null, lift: 0.5, fastenWith: 'mortar', wall: WALL }, at(0, 0), at(0, 0), empty, sc);
  assert.ok(high.every(g => g.error === 'Nothing would hold it up there')); assert.equal(place(high, sc)(empty), empty);
  // Crenels hang from nothing but what they touch.
  const post = [-0.8, 0, 0.8].reduce((bp, x) => put(bp, 'post', x, -0.38), empty), deck = ghosts({ tool: 'crenels', yaw: 0, roll: null, lift: 1, fastenWith: 'rope', wall: WALL }, at(0, 0), at(0, 0), post, sc);
  assert.equal(deck[0].error, null); stands(place(deck, sc)(post));
  const b = put(empty, 'watchtower', 0, 0);
  const ids = members('stone-1', b); assert.equal(turnedAll(ids, { lift: 0.25 }, b, sc)![0].error, 'Nothing would hold it up there');
  let low: Blueprint = { ...b, pieces: b.pieces.map(p => ({ ...p, y: +(p.y + 0.5).toFixed(3) })) };
  for (let i = 0; i < 2; i++) low = go(low, turnedAll(ids, { lift: -0.25 }, low, sc));
  assert.deepEqual(low.pieces.map(p => p.y), b.pieces.map(p => p.y));
});

test('pieces can be grouped, taken apart and saved', () => {
  let b = put(put(put(empty, 'post', 0, 0), 'post', 1.5, 0), 'stone', 4, 0);
  assert.deepEqual(members('post-1', b), ['post-1']);
  assert.deepEqual(chosen({ sel: 'post-2', squad: ['post-1', 'post-2'], bp: b }), ['post-1', 'post-2']);
  assert.deepEqual(chosen({ sel: 'stone-1', squad: ['post-1', 'post-2'], bp: b }), ['stone-1']);
  b = saved(group(['post-1', 'stone-1'])(b)); assert.deepEqual(members('stone-1', b), ['post-1', 'stone-1']);
  const m = go(b, draggedAll('stone-1', members('stone-1', b), { x: 4, y: 0, z: 2, n: [0, 1, 0], id: null }, b, sc));
  assert.deepEqual(m.pieces.map(p => p.z), [2, 0, 2]); assert.equal(m.fastenings.length, b.fastenings.length);
  b = saved(ungroup(['post-1', 'stone-1'])(b)); assert.deepEqual(members('stone-1', b), ['stone-1']);
  const tower = put(empty, 'watchtower', 0, 0); assert.deepEqual(members('stone-3', saved(ungroup(members('stone-3', tower))(tower))), ['stone-3']);
});

test('a group stays off uneven ground', () => {
  let b = put(put(empty, 'stone', 4, 0), 'watchtower', 0, 0); const ids = members('stone-2', b);
  assert.equal(nudgedAll(ids, 3, 0, b, sc)![0].error, 'The group needs level ground');
  b = go(b, nudgedAll(ids, -3, 0, b, sc)); stands(b);
});

// A trap moved and turned in the yard has to be the trap it would have been, had it been put there.
for (const { plan } of starterPlans()) test('group move: ' + plan.name, () => {
  const g = ghosts({ tool: 'logroll', yaw: 0, roll: null, lift: 0, fastenWith: 'rope', wall: { ...WALL, plan } }, at(0, 0), at(0, 0), empty, sc);
  assert.equal(g[0].error, null); let b = place(g, sc)(empty);
  const ids = members(b.pieces[0].id, b); assert.equal(ids.length, b.pieces.length);
  b = go(b, nudgedAll(ids, 0.5, -0.5, b, sc)); b = go(b, turnedAll(ids, { yaw: 90 }, b, sc));
  assert.equal(b.fastenings.length, place(g, sc)(empty).fastenings.length); assert.equal(cost(b), cost(place(g, sc)(empty)));
  assert.equal(saved(b).pieces.length, b.pieces.length);
});
test('a ready-made rack moves with its posts and its load', () => {
  for (const wall of [{ deadfall: 'chute' as const }, { deadfall: 'grate' as const }, { swing: 'beam' as const }]) {
    let b = put(empty, 'logroll', 0, 0, { wall: { ...WALL, ...wall } }); const n = b.fastenings.length, ids = members(b.pieces[0].id, b);
    assert.equal(ids.length, b.pieces.length); b = go(b, turnedAll(ids, { yaw: 90 }, go(b, nudgedAll(ids, 1, 0, b, sc)), sc));
    assert.equal(b.fastenings.length, n); assert.equal(saved(b).pieces.length, b.pieces.length);
  }
});

test('everything similar: loose stones find loose stones, a tower finds the other towers', () => {
  let b = put(put(empty, 'watchtower', -4, 0, {}, 'mortar'), 'watchtower', 4, 0, {}, 'mortar');
  for (const x of [-1.2, 0, 1.2]) b = put(b, 'stone', x, 4); b = put(b, 'post', 0, -4);
  const loose = b.pieces.filter(p => members(p.id, b).length < 2 && p.kind === 'stone').map(p => p.id);
  assert.equal(loose.length, 3); assert.deepEqual(similar(loose[0], b), loose);
  const towers = similar('stone-1', b); assert.equal(towers.length, b.pieces.length - 4); assert.ok(!towers.some(i => loose.includes(i)));
  assert.equal(similar(b.pieces.at(-1)!.id, b).length, 1); assert.deepEqual(similar('nothing', b), []);
});

test('a box takes the people in it, and they move, turn and leave together', () => {
  let b = put(put(empty, 'post', 0, 0), 'stone', 5, 3);
  const who = (id: string, kind: 'archer' | 'guard', x: number, z: number) => ({ id, kind, x, y: 0, z, yaw: 0 });
  b = { ...b, units: [who('archer-1', 'archer', 1.5, 0), who('archer-2', 'archer', 3, 0), who('guard-1', 'guard', 1.5, 2)] };
  const none = { sel: null, squad: [], bp: b }, box = pickedToo(none, ['archer-1', 'guard-1', 'post-1'])!;
  assert.deepEqual(box.squad, ['archer-1', 'guard-1']);
  assert.deepEqual(pickedToo({ ...box, bp: b }, ['archer-2'])!.squad, ['archer-1', 'guard-1', 'archer-2']); // more join
  assert.deepEqual(pickedToo({ ...box, bp: b }, ['guard-1'])!.squad, ['archer-1']); // one goes out again
  assert.deepEqual(pickedToo({ sel: 'stone-1', squad: [], bp: b }, ['post-1', 'archer-1'])!.squad, ['stone-1', 'post-1']); // pieces first when pieces were picked
  assert.deepEqual(pickedToo({ sel: 'stone-1', squad: [], bp: b }, ['archer-1'])!.squad, ['archer-1']);
  assert.equal(pickedToo(none, []), null); assert.deepEqual(similar('archer-1', b), ['archer-1', 'archer-2']);
  const spots = (c: Blueprint) => c.units.map(u => [u.x, u.z]);
  let c = go(b, nudgedAll(box.squad, 1, -1, b, sc)); assert.deepEqual(spots(c), [[2.5, -1], [3, 0], [2.5, 1]]); assert.deepEqual(c.pieces, b.pieces);
  c = go(b, draggedAll('archer-1', box.squad, { x: 1.5, y: 0, z: -3, n: [0, 1, 0], id: null }, b, sc)); assert.equal(c.units[2].z - c.units[0].z, 2); assert.ok(c.units[0].z < -2);
  c = go(b, turnedAll(box.squad, { yaw: 180 }, b, sc)); assert.deepEqual(spots(c), [[1.5, 2], [3, 0], [1.5, 0]]); assert.equal(c.units[0].yaw, 180);
  assert.ok(nudgedAll(box.squad, 500, 0, b, sc)![0].error); assert.equal(turnedAll(box.squad, { lift: 1 }, b, sc), null);
  c = removeAll(box.squad, sc)(b); assert.deepEqual(c.units.map(u => u.id), ['archer-2']); assert.equal(c.pieces.length, 2);
});
