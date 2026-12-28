// Platforms dragged out one on top of another: what they are built of, that they stand, and that people get to every floor of them.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { RAPIER, Simulation, man, yard } from './people.lab.ts';
import { WALL, floorOf, ghosts, place, spotFor, type Brush } from '../src/game/editing.ts';
import { below, cutAt, floorsOf, nextFloor, shields } from '../src/game/floors.ts';
import { pickBuild } from '../src/game/view/pick.ts';
import { OVER, STOREY, type Storey } from '../src/sim/storeys.ts';
import { parseBlueprint, sizeOf, type Blueprint, type V3 } from '../src/sim/model.ts';

const S = yard([], { build: { x0: -10, x1: 10, z0: -4.3, z1: 9 }, entry: { x0: -4, x1: 4, z0: 24, z1: 27 }, terrain: [], objective: false, budget: null, stoneSupply: 9999, duration: 300 }), ONE = 2.4 + OVER;
const bare = (): Blueprint => ({ version: 2, scenario: S.id, scenarioVersion: S.version, seed: 7, pieces: [], fastenings: [], units: [], rubble: [] });
/** From corner to corner at a height, as the mouse does it. */
const drag = (bp: Blueprint, [x, y, z]: V3, [x1, z1]: [number, number], of: Partial<Storey> = {}, yaw = 0) => {
  const storey = { ...STOREY, ...of }, fastenWith = storey.stone ? 'mortar' : 'rope', brush: Brush = { tool: 'platform', yaw, roll: null, lift: 0, fastenWith, wall: { ...WALL, storey } }, aim = (x: number, z: number) => ({ x, y, z, n: [0, 1, 0] as V3, id: null });
  const list = ghosts(brush, spotFor(brush, aim(x, z), bp, S), spotFor(brush, aim(x1, z1), bp, S), bp, S); return { error: list[0].error, bp: place(list, S, fastenWith)(bp) };
};
const castle = (of: Partial<Storey>, ...floors: [V3, [number, number], number?][]) => floors.reduce((bp, [a, b, yaw]) => { const r = drag(bp, a, b, of, yaw); assert.equal(r.error, null); return r.bp; }, bare());
const step = (sim: Simulation, secs: number, done = () => false) => { for (let i = 0; i < secs * 60 && !done(); i++) { sim.step(); sim.drain(); } };

test('a platform is built of parts that were there already, of wood or of stone under slate', () => {
  const wood = castle({}, [[-4, 0, 6], [2, 1]]), stone = castle({ stone: true }, [[-4, 0, 6], [2, 1]]);
  assert.deepEqual([...new Set(wood.pieces.map(p => p.kind))].sort(), ['beam', 'merlon', 'plank', 'post', 'stairs']); assert.deepEqual([...new Set(stone.pieces.map(p => p.kind))].sort(), ['stairs', 'stone']);
  assert.ok(stone.pieces.some(p => p.slate) && stone.fastenings.every(f => f.kind === 'mortar')); assert.ok(wood.fastenings.length > wood.pieces.length);
  for (const bp of [wood, stone]) { assert.equal(new Set(bp.pieces.map(p => p.group)).size, 1); assert.deepEqual(floorsOf(bp).map(y => +y.toFixed(2)), [ONE]); assert.deepEqual(parseBlueprint(JSON.parse(JSON.stringify(bp)), { [S.id]: S }).pieces, bp.pieces); }
});
test('the next floor stands on the last one, up to the height people can still build at', () => {
  const at = (n: number): [V3, [number, number], number] => [[-4, n * ONE, 7], [3, 1], n * 180], bp = castle({}, at(0), at(1), at(2)); assert.equal(floorsOf(bp).length, 3); assert.equal(drag(bp, at(3)[0], at(3)[1]).error, 'Too high');
  assert.ok(drag(castle({}, at(0)), at(1)[0], at(1)[1], { stone: true }).error, 'stone does not go on wood'); assert.equal(drag(castle({ stone: true }, at(0)), at(1)[0], at(1)[1], {}, 180).error, null);
  assert.ok(drag(bare(), [-4, 0, 7], [-4.2, 6.8]).bp.pieces.length > 8, 'a click builds the smallest'); assert.ok(drag(castle({}, at(0)), [-4, 0, 7], [3, 1]).error, 'not inside another');
});
test('without masonry and mortar it is of wood', () => {
  const wall = { ...WALL, storey: { ...STOREY, stone: true } }; assert.equal(floorOf(wall, { known: [] }).stone, false); assert.equal(floorOf(wall, { known: ['masonry', 'mortar', 'great'] }).stone, true); assert.equal(floorOf(wall).stone, true);
});
for (const [name, of, top] of [['wood, the same size', {}, [[-4, ONE, 7], [3, 1], 180]], ['wood with walls, a smaller one on a terrace', { walled: true }, [[-1.5, ONE, 4.5], [1.5, 2]]], ['stone, a smaller one on a terrace', { stone: true }, [[-1.5, ONE, 5.5], [1.5, 2]]]] as [string, Partial<Storey>, [V3, [number, number], number?]][])
  test(`two floors stand, and people go up to both and down again: ${name}`, () => {
    const bp = castle(of, [[-4, 0, 7], [3, 1]], top); man(bp, 'guard', 6, -3.5); man(bp, 'archer', 7, -3);
    const sim = new Simulation(RAPIER, bp, { ...S, march: true }), ids = ['guard-1', 'archer-1'];
    try {
      step(sim, 1);
      for (const [y, x, z] of [[ONE, -3, 4], [2 * ONE, 0, 3.7], [0, 6, -3]]) {
        sim.command({ type: 'move', ids, x, y, z }); const there = () => ids.every(id => { const u = sim.units.find(id)!; return Math.abs(sim.units.feet(u) - y) < 0.3 && Math.hypot(u.x - x, u.z - z) < 2.5; }); step(sim, 40, there);
        assert.ok(there(), `${y}: ${ids.map(id => { const u = sim.units.find(id)!; return [u.x, sim.units.feet(u), u.z].map(v => v.toFixed(1)); }).join(' | ')}`);
      }
      for (const p of bp.pieces) { const b = sim.body(p.id)!; assert.ok(b && !b.gone && !b.shifted && Math.abs(sim.pos(b)[1] - p.y) < 0.06, p.id); }
    } finally { sim.free(); }
  });
test('stairs that stand on a floor come down with it', () => {
  const bp = castle({}, [[-4, 0, 7], [3, 1]], [[-4, ONE, 7], [3, 1], 180]), stairs = bp.pieces.find(p => p.kind === 'stairs' && p.y > ONE)!, sim = new Simulation(RAPIER, bp, S);
  try { step(sim, 1); assert.ok(!sim.body(stairs.id)!.gone); for (const p of bp.pieces) if (p.kind === 'plank' && p.y < 3) { sim.body(p.id)!.rb.setTranslation({ x: 60 + p.x * 9, y: 2, z: 60 }, true); } step(sim, 2); assert.ok(!sim.body(stairs.id) || sim.body(stairs.id)!.gone); } finally { sim.free(); }
});
test('floors can be hidden from the top down, and only what is shown can be pointed at', () => {
  const bp = castle({}, [[-4, 0, 7], [3, 1]], [[-4, ONE, 7], [3, 1], 180]); man(bp, 'archer', 0, 4, ONE); man(bp, 'guard', 0, 4, 2 * ONE);
  assert.deepEqual([null, 1, 0].map(up => nextFloor(bp, up)), [1, 0, null]); assert.equal(nextFloor(bare(), null), null); assert.equal(cutAt(bp, null), Infinity);
  const down = new THREE.Ray(new THREE.Vector3(0, 20, 4), new THREE.Vector3(0, -1, 0)), on = (up: number | null) => pickBuild(down, below(bp, cutAt(bp, up)), S)?.id;
  assert.equal(on(null), 'guard-1'); assert.equal(on(1), 'archer-1'); assert.ok(!['guard-1', 'archer-1'].includes(on(0)!)); assert.ok(below(bp, cutAt(bp, 0)).pieces.every(p => p.y + sizeOf(p)[1] / 2 < ONE + 0.01 || p.kind === 'stairs'));
  assert.ok(bp.pieces.filter(shields).every(p => p.kind === 'merlon'));
});
