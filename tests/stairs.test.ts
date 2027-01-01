// Stairs that fit themselves to a wall. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { Simulation } from '../src/sim/sim.ts';
import { KINDS, aabbHalf, obb, overlaps, sizeOf, type Blueprint, type Box, type Piece, type Scenario, type V3 } from '../src/sim/model.ts';
import { HZ } from '../src/sim/tune.ts';
import { PRICE, longScenario, newVillage } from '../src/sim/village.ts';
import { WALL, ghosts, spotFor, type Aim, type Brush } from '../src/game/editing.ts';
import { refit, restep } from '../src/game/stairs.ts';
import { GROUPS } from '../src/game/siege.ts';
import { SCENARIOS, layout } from './yards.ts';

await RAPIER.init();
const s: Scenario = { ...SCENARIOS.sandbox, allowed: KINDS, units: ['archer'], terrain: [], build: { x0: -8, x1: 8, z0: -8, z1: 8 } }, up: V3 = [0, 1, 0], out: V3 = [0, 0, -1];
const plan = (pieces: Piece[]): Blueprint => ({ version: 2, scenario: 'sandbox', scenarioVersion: 1, seed: 1, pieces, fastenings: [], units: [], rubble: [] });
const aim = (x: number, y: number, z: number, n = up, id: string | null = null): Aim => ({ x, y, z, n, id });
const set = (a: Aim, bp: Blueprint, sc = s, more: Partial<Brush> = {}) => { const b: Brush = { tool: 'stairs', yaw: 0, roll: null, lift: 0, fastenWith: 'rope', wall: WALL, ...more }, at = spotFor(b, a, bp, sc); return ghosts(b, at, at, bp, sc)[0]!; };
const high = (p: Piece) => p.y + sizeOf(p)[1] / 2, end = (p: Piece) => p.z + sizeOf(p)[2] / 2;
/** Stones 0.5 m high and deep, in courses. The face to climb is at z -0.25. */
const wall = (courses: number, x0 = -3, x1 = 3): Piece[] => Array.from({ length: courses }, (_, c) => Array.from({ length: Math.round((x1 - x0) / 0.92) + 1 }, (_, i): Piece => ({ id: `stone-${c * 20 + i + 1}`, kind: 'stone', x: +(x0 + i * 0.92).toFixed(2), y: 0.25 + c * 0.5, z: 0, yaw: 0 }))).flat();
const at = (bp: Blueprint, x: number, y: number) => bp.pieces.find(p => p.kind === 'stone' && Math.abs(p.x - x) < 0.47 && Math.abs(p.y - y) < 0.26)!.id;

test('stairs reach the top of the wall from any stone in it', () => {
  for (const courses of [2, 3, 5, 6, 8]) for (let c = 0; c < courses; c++) {
    const bp = plan(wall(courses)), g = set(aim(0, 0.25 + c * 0.5, -0.25, out, at(bp, 0, 0.25 + c * 0.5)), bp);
    assert.equal(g.error, null); assert.ok(Math.abs(high(g.piece!) - courses * 0.5) <= 0.21, `${courses} courses, aimed at ${c}: ${high(g.piece!)}`); assert.ok(Math.abs(end(g.piece!) + 0.25) < 0.03, `${end(g.piece!)}`);
  }
});
test('stairs find a wall from the ground beside it, and stand free further away', () => {
  const bp = plan(wall(5));
  for (const z of [-0.4, -1.2, -2.3]) { const g = set(aim(0.5, 0, z), bp).piece!; assert.equal(g.yaw, 0); assert.ok(Math.abs(end(g) + 0.25) < 0.03 && Math.abs(high(g) - 2.5) < 0.21, JSON.stringify(g)); }
  const back = set(aim(0.5, 0, 1.5), bp).piece!; assert.equal(back.yaw, 180, 'on the other side they face the other way');
  assert.ok(Math.abs(set(aim(0.5, 0, -5), bp).piece!.z + 5) < 0.3); assert.ok(Math.abs(set(aim(0.5, 0, -2), bp, s, { free: true }).piece!.z + 2) < 0.02, 'nor without snapping');
});
test('stairs aimed at a post go up to the deck it carries, and past its overhang', () => {
  const bp = layout('sandbox', 1, 5, [['post', -1, 0], ['post', 1, 0], ['post', -1, 0.9], ['post', 1, 0.9], ['plank', 0, 0], ['plank', 0, 0.92]], []);
  for (const a of [aim(-1, 0.6, -0.2, out, 'post-1'), aim(0, 0, -1.5), aim(0, 2.54, 0.4, up, 'plank-1')]) { const g = set(a, bp); assert.equal(g.error, null, JSON.stringify(g)); assert.ok(Math.abs(high(g.piece!) - 2.54) < 0.21 && Math.abs(end(g.piece!) + 0.45) < 0.04, JSON.stringify(g.piece)); }
});
test('battlements are not climbed: stairs end at the wall walk under them', () => {
  const bp = plan([...wall(4), { id: 'merlon-1', kind: 'merlon', x: 0, y: 2.56, z: 0.08, yaw: 0 }]);
  for (const a of [aim(0, 2.6, -0.09, out, 'merlon-1'), aim(0, 1, -0.25, out, at(bp, 0, 0.75))]) { const g = set(a, bp); assert.equal(g.error, null); assert.equal(high(g.piece!).toFixed(1), '2.0'); }
});
test('what stands in front does not keep stairs from the wall, and they move aside for a brace', () => {
  const far = plan([...wall(4), { id: 'post-1', kind: 'post', x: 0, y: 1.2, z: -3.2, yaw: 0 }]), g = set(aim(0, 1, -0.25, out, at(far, 0, 0.75)), far); assert.equal(g.error, null); assert.ok(Math.abs(end(g.piece!) + 0.25) < 0.03);
  const brace: Piece = { id: 'brace-1', kind: 'brace', x: 0.5, y: 0.98, z: -1.15, yaw: 270, roll: 45 }, by = plan([...wall(4), brace]), k = set(aim(0, 1, -0.25, out, at(by, 0, 0.75)), by);
  assert.equal(k.error, null, JSON.stringify(k)); assert.ok(!overlaps(obb(k.piece!), obb(brace)) && Math.abs(end(k.piece!) + 0.25) < 0.03 && Math.abs(k.piece!.x) > 0.05, JSON.stringify(k.piece));
});
test('stairs fit the walls a castle came with', () => {
  const stone: Box[] = [{ c: [0, 1.3, 1], h: [5, 1.3, 1], as: 'wall' }, { c: [0, 3, 1.8], h: [5, 0.4, 0.2], as: 'parapet' }], sc = { ...s, terrain: stone };
  for (const a of [aim(0, 0.8, 0, out), aim(0, 0, -1)]) { const g = set(a, plan([]), sc); assert.equal(g.error, null); assert.ok(Math.abs(high(g.piece!) - 2.6) < 0.21 && Math.abs(end(g.piece!)) < 0.03, JSON.stringify(g.piece)); }
});
test('a wall out of reach says so, unless the steps were set by hand', () => {
  const bp = plan(wall(10)), a = aim(0, 0.75, -0.25, out, at(bp, 0, 0.75)); assert.match(set(a, bp).error!, /reach 4 m/); assert.equal(set(a, bp, s, { wall: { ...WALL, steps: 5 } }).error, null);
});
test('stairs that stand can be fitted again after the wall has grown, and take more or fewer steps against it', () => {
  const low = plan(wall(3)), p = { ...set(aim(0, 1, -0.25, out, at(low, 0, 0.75)), low).piece!, id: 'stairs-1' }, tall = plan([...wall(6), p]), g = refit(p, tall, s)!;
  assert.equal(g.error, null); assert.equal(g.piece!.id, 'stairs-1'); assert.ok(Math.abs(high(g.piece!) - 3) < 0.21 && Math.abs(end(g.piece!) + 0.25) < 0.03, JSON.stringify(g.piece));
  const r = restep(p, 6, tall, s); assert.equal(r.error, null); assert.equal(r.piece!.rise, undefined); assert.ok(Math.abs(end(r.piece!) - end(p)) < 0.01 && Math.abs(r.piece!.y - aabbHalf(obb(r.piece!))[1]) < 0.01);
  assert.equal(refit({ ...p, z: -6 }, plan([]), s), null);
});
test('a soldier walks up fitted stairs of every height', () => {
  for (const courses of [2, 3, 5, 7]) {
    const n = newVillage('normal', 5), sc = longScenario(n.village), stones = wall(courses).map(p => ({ ...p, z: 3 })), bp = { ...n.blueprint, pieces: [...n.blueprint.pieces, ...stones] }, top = courses * 0.5;
    const g = set(aim(0, 0.25, 2.75, out, 'stone-4'), bp, sc); assert.equal(g.error, null);
    n.blueprint.pieces.push(...stones, g.piece!); n.blueprint.units.push({ id: 'archer-1', kind: 'archer', x: 3, y: 0, z: -2, yaw: 0 });
    const sim = new Simulation(RAPIER, n.blueprint, sc), go = (t: number) => { for (let i = 0; i < t * HZ; i++) sim.step(); }; go(0.5); sim.command({ type: 'move', ids: ['archer-1'], x: 0, y: top, z: 3 }); go(10);
    const u = sim.units.find('archer-1')!; assert.ok(Math.abs(sim.units.feet(u) - top) < 0.3 && Math.abs(u.z - 3) < 0.6, `${courses} courses: ${u.x} ${sim.units.feet(u)} ${u.z}`); sim.free();
  }
});
test('short stairs are gone from the build bar, and castles that have them still open', () => {
  assert.ok(!GROUPS.some(g => (g.kinds as string[]).includes('steps')) && GROUPS.some(g => g.kinds.includes('stairs'))); assert.ok(KINDS.includes('steps'));
});
test('in the Long Siege stairs that stand change height for the wood they add, and sell for what they cost', () => {
  const n = newVillage('normal', 5), sc = longScenario(n.village), stones = wall(6).map(p => ({ ...p, z: 3 })), low: Piece = { id: 'stairs-1', kind: 'stairs', rise: 2, x: 0, y: 0.4, z: 2.34, yaw: 0 };
  n.blueprint.pieces.push(...stones, low); const sim = new Simulation(RAPIER, n.blueprint, sc), go = (t: number) => { for (let i = 0; i < t * HZ; i++) sim.step(); }, stock = () => sim.realm!.s.stock.wood, no = () => sim.drains().flatMap(o => o.events).filter(e => e.type === 'refused').map(e => e.observed); go(0.5); for (const site of Object.values(sim.realm!.s.sites)) site.want = 0; go(1); no();
  const g = refit(low, { ...n.blueprint, ...sim.survey('live') }, sc)!; assert.equal(g.error, null); assert.equal(g.piece!.rise, 8); const tall = { ...g.piece!, id: 'stairs-2' }, each = PRICE.stairs.wood! / 6;
  sim.realm!.s.stock.wood = 1; sim.command({ type: 'restep', id: 'stairs-1', piece: tall }); assert.match(no()[0], /Not enough wood/); assert.ok(sim.body('stairs-1') && !sim.body('stairs-2'));
  sim.realm!.s.stock.wood = 50; sim.command({ type: 'restep', id: 'stairs-1', piece: { ...tall, z: tall.z + 1 } }); assert.equal(no().length, 1, 'not into the wall'); assert.equal(stock(), 50);
  sim.command({ type: 'restep', id: 'stairs-1', piece: tall }); assert.ok(Math.abs(stock() - (50 - 6 * each)) < 0.01, `${stock()}`); go(0.5); assert.ok(!sim.body('stairs-1') && sim.body('stairs-2')); assert.equal(sim.survey('live').pieces.find(p => p.id === 'stairs-2')?.rise, 8);
  const had = stock(); sim.command({ type: 'sell', id: 'stairs-2' }); assert.ok(Math.abs(stock() - had - 4 * each) < 0.2, `${stock() - had}`); sim.free();
});
