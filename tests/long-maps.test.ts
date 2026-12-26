import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import { MOAT, boxObb, inRect, placementError } from '../src/sim/model.ts';
import { Nav } from '../src/sim/nav.ts';
import { Simulation } from '../src/sim/sim.ts';
import { scoreKey } from '../src/sim/armies.ts';
import { BASE, GOODS, LONG, START, longScenario, newVillage, readLong, startingStock } from '../src/sim/village.ts';
import { LONG_GROUNDS, longGround, readLongMap, type LongMap } from '../src/sim/longMaps.ts';
import { yardEdges, yardGrass } from '../src/game/view/roadsides.ts';

await RAPIER.init();
const fresh = (map?: LongMap) => newVillage('normal', 5, 'classic', false, map);
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x));

test('a siege from before there was a choice stands in the pass, with its old best times', () => {
  const old = fresh(); assert.equal(old.village.map, undefined); assert.deepEqual(fresh('pass'), old);
  const back = readLong(copy(old)); assert.equal(back.village.map, undefined); assert.equal(back.blueprint.pieces.length, old.blueprint.pieces.length);
  assert.deepEqual(longScenario(back.village).terrain, LONG.terrain); assert.equal(longScenario(back.village).moats, undefined);
  assert.equal(readLong(copy({ ...old, village: { ...old.village, map: 'moon' } })).village.map, undefined);
  assert.equal(scoreKey('hard', 'classic', false, readLongMap('pass')), 'hard');
  assert.equal(new Set(LONG_GROUNDS.map(g => scoreKey('hard', 'fantasy', true, readLongMap(g.id)))).size, LONG_GROUNDS.length);
});
for (const { id, name } of LONG_GROUNDS) {
  test(`${name}: raiders of every size reach the bell from the whole front, and engines set up on open ground`, () => {
    const s = longScenario(fresh(id).village), nav = new Nav(s.yard, s.moats, MOAT.depth); nav.giants = nav.colossi = true;
    nav.setFixed(s.terrain.map(t => ({ ...boxObb(t), id: 'rock', fixed: true, moving: false }))); nav.rebuild([], 0);
    for (const size of [0, 1, 2, 3]) for (const x of [-11, 0, 11]) assert.ok(nav.path(x, s.entry.z0 + 1, s.bell[0], s.bell[2], 1.05, size, 0).ok, `size ${size} from ${x}`);
    for (const t of s.terrain) assert.ok(t.c[2] + t.h[2] <= s.build.z1 && t.c[2] - t.h[2] >= 0);
    for (const m of s.moats ?? []) assert.ok(m.z1 <= s.build.z1 && m.z0 >= 0);
  });
  test(`${name}: the village starts whole, and a save comes back on the same ground`, () => {
    const n = fresh(id), sc = longScenario(n.village), pieces = n.blueprint.pieces;
    for (const p of pieces) assert.equal(placementError(p, pieces.filter(q => q !== p), sc), null, p.id);
    const sim = new Simulation(RAPIER, n.blueprint, sc); for (let i = 0; i < 120; i++) sim.step();
    const back = readLong(copy({ village: sim.realm!.save(), blueprint: { ...sim.bp, ...sim.survey() } })); sim.free();
    assert.equal(back.village.map, readLongMap(id)); assert.equal(back.blueprint.pieces.length, pieces.length); assert.equal(back.blueprint.units.length, n.blueprint.units.length);
    const again = longScenario(back.village); assert.deepEqual(again.terrain, longGround(id).terrain()); assert.deepEqual(again.moats, sc.moats); assert.equal(again.land, longGround(id).land);
  });
  test(`${name}: undergrowth keeps off the ground that can be built on`, () => {
    const s = longScenario(fresh(id).village);
    for (const { x, z, y } of [...yardEdges(s, true), ...yardGrass(s, true, () => 0)]) if (y < 1) assert.ok(!inRect(s.build, x, z) && !(s.moats ?? []).some(m => inRect(m, x, z)));
  });
}
test('nothing can be built in a rock, in water or in a wall that is on the map', () => {
  for (const { id } of LONG_GROUNDS) {
    const s = longScenario(fresh(id).village), post = (x: number, z: number) => placementError({ id: 'post-1', kind: 'post', x, y: 1.2, z, yaw: 0 }, [], s);
    for (const t of s.terrain) if (inRect(s.build, t.c[0], t.c[2])) assert.ok(post(t.c[0], t.c[2]), id);
    for (const m of s.moats ?? []) { const x = Math.max(-14, Math.min(14, (m.x0 + m.x1) / 2)); assert.ok(post(x, (m.z0 + m.z1) / 2), id); }
  }
});
test('hard grounds start with more goods and the easy one with less, never more than the stockpile holds', () => {
  assert.deepEqual(fresh().village.stock, START.normal);
  assert.ok(fresh('keep').village.stock.wood > START.normal.wood && fresh('frost').village.stock.wood < START.normal.wood);
  for (const { id } of LONG_GROUNDS) for (const level of ['easy', 'normal', 'hard'] as const) for (const good of GOODS) {
    const n = startingStock(level, id)[good]; if (level === 'hard') assert.ok(n <= startingStock('normal', id)[good]); assert.ok(n >= 15 && n <= BASE.pile, `${id} ${level} ${good} ${n}`);
  }
});
test('every ground has its picture for the map picker', () => { for (const g of LONG_GROUNDS) assert.ok(existsSync(new URL(`../public/ui/maps/long/${g.id}.webp`, import.meta.url)), g.id); });
