// The choices a player makes with the build tools, without a browser. Run: npm test
import assert from 'node:assert/strict';
import test from 'node:test';
import { listPrice, ghosts, nudged, place, spotFor, type Brush, type Tool } from '../src/game/editing.ts';
import { LIMIT, SIEGE0, readDesign, siegeScenario } from '../src/game/siege.ts';
import { cost, KINDS, UNIT_KINDS, UNIT_SPEC, aabbHalf, obb, isStone, isWood, placementError, type Blueprint } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { buy, heal, healCost, newSurvival, parseSurvival, repair, repairCost } from '../src/sim/survival.ts';

const yard = siegeScenario(SIEGE0), empty: Blueprint = { version: 2, scenario: 'sandbox', scenarioVersion: yard.version, seed: 1, pieces: [], fastenings: [], units: [], rubble: [] };
const brush = (tool: Tool, yaw = 0): Brush => ({ tool, yaw, roll: null, lift: 0, fastenWith: 'rope' }), aim = (x: number, z: number, id: string | null = null, y = 0) => ({ x, y, z, n: [0, 1, 0] as [number, number, number], id });
test('every tool can be asked what it is made of, people and arches too', () => { for (const t of [...KINDS, ...UNIT_KINDS, 'arch', 'select']) { assert.equal(typeof isWood(t), 'boolean'); assert.equal(typeof isStone(t), 'boolean'); } assert(!isWood('archer') && !isStone('arch')); });
test('a moat takes a drawbridge', () => {
  const s = siegeScenario({ ...SIEGE0, moat: true }), m = s.moats![0]; for (const x of [-4, 0, 4]) { const b = brush('bridge'), at = spotFor(b, aim(x, (m.z0 + m.z1) / 2), empty, s), g = ghosts(b, at, at, empty, s); assert.equal(g[0].error, null); }
});
test('a second beam aimed at the next post carries on from the first', () => {
  let bp = empty; for (const x of [-3, -1.5, 0, 1.5, 3]) { const b = brush('post'), at = spotFor(b, aim(x, 0), bp, yard); bp = place(ghosts(b, at, at, bp, yard), yard)(bp); }
  const b = brush('beam'); for (const i of [1, 3]) { const p = bp.pieces[i], at = spotFor(b, aim(p.x, p.z, p.id, 2.4), bp, yard), g = ghosts(b, at, at, bp, yard); assert.equal(g[0].error, null); bp = place(g, yard)(bp); }
  const beams = bp.pieces.filter(p => p.kind === 'beam'); assert.equal(beams.length, 2); assert(Math.abs(beams[0].y - beams[1].y) < 0.05, 'side by side, not stacked'); for (const q of beams) assert.equal(placementError(q, bp.pieces.filter(p => p !== q), yard), null);
});
test('selling a hurt defender is no cure, and mending never costs more than replacing', () => {
  const u = { id: 'guard-1', kind: 'guard' as const, x: 0, y: 0, z: 0, yaw: 0 }; let s = newSurvival('normal', 7); const full = s.credits; s = buy(s, { ...s.blueprint, units: [u] }) as typeof s;
  const hurt = { ...s, blueprint: { ...s.blueprint, units: [{ ...u, hp: 1 }] } }, sold = buy(hurt, { ...hurt.blueprint, units: [] }) as typeof s; assert(Math.abs(sold.credits - (full - UNIT_SPEC.guard.cost * 0.8)) < 0.01);
  const gate = { id: 'gate-1', kind: 'gate' as const, x: 0, y: 1.1, z: 2, yaw: 0, wear: 0.9 }, w = { ...newSurvival('normal', 7), carried: ['gate-1'] }; w.blueprint = { ...w.blueprint, pieces: [gate] }; assert.equal(repairCost(w), 8); assert.equal(repair(w).credits, w.credits - 8);
});
test('a file with too many pieces is refused', () => { const pieces = Array.from({ length: LIMIT.pieces + 1 }, (_, i) => ({ id: `post-${i + 1}`, kind: 'post', x: 0, y: 1.2, z: 0, yaw: 0 })); assert.throws(() => readDesign({ ...empty, pieces }, SIEGE0), /holds/); });
test('a beam aimed at an end post slides in until it fits', () => {
  const s = SCENARIOS.timber, bp = s.starter!, posts = bp.pieces.filter(p => p.kind === 'post'), b = brush('beam'); for (const p of posts) { const at = spotFor(b, aim(p.x, p.z, p.id, 2.4), bp, s), g = ghosts(b, at, at, bp, s); assert.equal(g[0].error, null, p.id); }
});
const drop = (bp: Blueprint, tool: Tool, x: number, z: number, free = false) => { const b = { ...brush(tool), free }, at = spotFor(b, aim(x, z), bp, yard), g = ghosts(b, at, at, bp, yard); assert.equal(g[0].error, null); return place(g, yard)(bp); };
test('pieces aimed roughly line up, and not when snapping is off', () => {
  let bp = drop(empty, 'post', 0.06, 1.1); assert.deepEqual([bp.pieces[0].x, bp.pieces[0].z], [0, 1]); bp = drop(bp, 'post', 0.9, 1.2); assert.deepEqual([bp.pieces[1].x, bp.pieces[1].z], [0.775, 1], 'same row, same spacing');
  let st = drop(empty, 'stone', 0, 1); st = drop(st, 'stone', 0.75, 1.2); assert.deepEqual([st.pieces[1].x, st.pieces[1].z], [0.91, 1], 'pushed out flush'); const f = drop(bp, 'post', 1.63, 1.17, true); assert.deepEqual([f.pieces[2].x, f.pieces[2].z], [1.63, 1.17]);
});
test('a nudge moves a piece a little, stops at its neighbour and never climbs it', () => {
  const bp = drop(drop(empty, 'stone', 0, 1), 'stone', 1.5, 1), id = bp.pieces[1].id, a = nudged(id, -0.05, 0, bp, yard)!; assert.equal(a.error, null); assert(Math.abs(a.piece!.x - bp.pieces[1].x + 0.05) < 1e-6); const b = nudged(id, 0.3 - bp.pieces[1].x, 0, bp, yard)!; assert.match(b.error!, /Overlaps/); assert.equal(b.piece!.y, bp.pieces[1].y);
});
test('snapping never pulls a piece onto a trap the pointer was clear of', () => {
  const trap = drop(empty, 'pit' as Tool, 0, 0), p = trap.pieces[0]; let clear = 0;
  for (let x = -3; x <= 3; x += 0.07) for (let z = -2; z <= 2; z += 0.11) { const at = spotFor(brush('stone'), aim(x, z), trap, yard), w = [aabbHalf(obb(p)), aabbHalf(obb({ ...p, kind: 'stone', ...at }))], over = (a: number, b: number) => Math.abs(a - p.x) < w[0][0] + w[1][0] - 0.01 && Math.abs(b - p.z) < w[0][2] + w[1][2] - 0.01; if (!over(x, z) && Math.hypot(x - at.x, z - at.z) > 0.02) clear++; assert(over(x, z) || !over(at.x, at.z), `${x} ${z}`); }
  assert(clear > 50, 'still snaps elsewhere');
});
test('wounds survive a save and a guard with one hit point heals for six credits', () => {
  const u = { id: 'guard-1', kind: 'guard' as const, x: 0, y: 0, z: -1, yaw: 0, hp: 1, wounds: [{ part: 'legL' as const, how: 'arrow' as const }] }, s = { ...newSurvival('normal', 7), carried: [] as string[] }; s.blueprint = { ...s.blueprint, units: [u] };
  const back = parseSurvival(JSON.parse(JSON.stringify(s))); assert.deepEqual(back.blueprint.units[0].wounds, u.wounds); assert.throws(() => parseSurvival(JSON.parse(JSON.stringify(s).replace('legL', 'tail'))));
  const odd = (hp: number) => parseSurvival({ ...s, blueprint: { ...s.blueprint, units: [{ ...u, hp }] } }).blueprint.units[0]; assert.equal(odd(0.4).hp, 1, 'whole hits only'); assert.equal(odd(UNIT_SPEC.guard.hp).wounds, undefined, 'nobody in full health is wounded');
  const price = healCost(s), well = heal(s), gone = buy(s, { ...s.blueprint, units: [] });
  assert.equal(price, 6);
  assert(typeof gone !== 'string' && price < UNIT_SPEC.guard.cost - (gone.credits - s.credits));
  assert.equal(well.credits, s.credits - price); assert.equal(well.blueprint.units[0].hp, UNIT_SPEC.guard.hp); assert.equal(well.blueprint.units[0].wounds, undefined); assert.equal(heal(well), well); assert.equal(heal({ ...s, credits: 0 }).blueprint.units[0].hp, 1);
});
test('individual and group healing use the same rounded prices and heal the cheapest first', () => {
  const s = newSurvival('normal', 7);
  s.blueprint = { ...s.blueprint, units: [
    { id: 'knight-1', kind: 'knight', x: 0, y: 0, z: -1, yaw: 0, hp: 6 },
    { id: 'guard-1', kind: 'guard', x: 2, y: 0, z: -1, yaw: 0, hp: 4 },
  ] };
  assert.equal(healCost(s, 'knight-1'), 5);
  assert.equal(healCost(s, 'guard-1'), 2);
  assert.equal(healCost(s), 7);
  const single = heal({ ...s, credits: 5 }, 'knight-1');
  assert.equal(single.credits, 0);
  assert.equal(healCost(single), 2);
  const some = heal({ ...s, credits: 5 });
  assert.equal(some.credits, 3);
  assert.equal(healCost(some), 5);
  const all = heal({ ...s, credits: 7 });
  assert.equal(all.credits, 0);
  assert.equal(healCost(all), 0);
});

test('A longbow order buys two independent defenders for 17 credits', () => {
  const at = { x: 0, z: 0, yaw: 90, roll: 0 };
  const pair = ghosts(brush('longbow', 90), at, at, empty, yard);
  const bp = place(pair, yard)(empty);
  assert.equal(listPrice('longbow'), 17);
  assert.equal(cost(bp), 17);
  assert.ok(bp.units.every(u => u.x === 0));
  assert.deepEqual(bp.units.map(u => [u.id, u.z]), [['longbow-1', .4], ['longbow-2', -.4]]);
  const state = { ...newSurvival('normal', 12), wave: 8, blueprint: empty, credits: 17 };
  assert.equal(typeof buy({ ...state, credits: 16 }, bp), 'string');
  const paid = buy(state, bp);
  assert(typeof paid !== 'string');
  assert.equal(paid.credits, 0);
  const single = buy(paid, { ...bp, units: [bp.units[1]] });
  assert(typeof single !== 'string');
  assert.equal(single.credits, 8.5);
  assert.equal(single.blueprint.units[0].id, 'longbow-2');
  const sold = buy(single, empty);
  assert(typeof sold !== 'string');
  assert.equal(sold.credits, 17);
});

test('Clicks and dragged rows reject incomplete longbow pairs', () => {
  const from = { x: -2, z: 0, yaw: 0, roll: 0 };
  const bar = brush('longbow');
  const blocked = { ...empty, units: [{ ...from, id: 'guard-1', kind: 'guard' as const, x: -1.6, y: 0 }] };
  for (const [bp, s] of [[blocked, yard], [empty, { ...yard, crew: 1 }]] as const) {
    const pair = ghosts(bar, from, from, bp, s);
    assert.equal(pair.length, 2);
    assert.ok(pair.every(g => g.error));
    assert.equal(place(pair, s)(bp), bp);
  }
  const row = ghosts(bar, from, { ...from, x: 2 }, empty, { ...yard, crew: 5 });
  const bp = place(row, yard)(empty);
  assert.equal(bp.units.length, 4);
  assert.equal(cost(bp), 34);
  assert.equal(new Set(bp.units.map(u => u.id)).size, 4);
  assert.equal(ghosts(brush('archer'), from, from, empty, yard).length, 1);
});
