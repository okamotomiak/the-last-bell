import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { MOAT, boxObb, inRect, placementError, restY, surfaceAt, unitError, type Piece } from '../src/sim/model.ts';
import { Nav } from '../src/sim/nav.ts';
import { scoreKey } from '../src/sim/armies.ts';
import { applyResult, buy, groundWage, newSurvival, parseSurvival, startingCredits, survivalScenario, waveEarnings } from '../src/sim/survival.ts';
import { GROUNDS, groundOf, type SurvivalMap } from '../src/sim/survivalMaps.ts';
import { yardEdges, yardGrass } from '../src/game/view/roadsides.ts';

const on = (map: SurvivalMap, wave = 1) => survivalScenario({ ...newSurvival('normal', 823, 'classic', false, map), wave });
const walk = (map: SurvivalMap) => {
  const s = on(map), nav = new Nav(s.yard, s.moats, MOAT.depth); nav.giants = nav.colossi = true;
  nav.setFixed(s.terrain.map(t => ({ ...boxObb(t), id: 'rock', fixed: true, moving: false }))); nav.rebuild([], 0);
  return { s, nav };
};

test('there are nine grounds, and a save without one stands on the old yard', () => {
  assert.equal(GROUNDS.length, 9);
  assert.equal(new Set(GROUNDS.map(g => g.name)).size, 9);
  assert.deepEqual(on('yard').terrain, survivalScenario(newSurvival('normal', 823)).terrain);
  assert.equal(newSurvival('normal', 1, 'classic', false, 'yard').map, undefined);
  assert.equal(groundOf('nowhere' as SurvivalMap).id, 'yard');
});
for (const { id, name } of GROUNDS) test(`${name}: raiders of every size reach the bell from the whole front`, () => {
  const { s, nav } = walk(id);
  for (const size of [0, 1, 2, 3]) for (const x of [-9, 0, 9])
    assert.ok(nav.path(x, s.entry.z0 + 1, s.bell[0], s.bell[2], 1.05, size, 0).ok, `size ${size} from ${x}`);
  for (const wave of [1, 7, 10, 14]) { // machines stand on dry, open ground
    const w = on(id, wave);
    for (const e of w.engines ?? []) assert.ok(!w.terrain.some(t => Math.abs(t.c[0] - e.x) < t.h[0] + 1 && Math.abs(t.c[2] - e.z) < t.h[2] + 1.5) && !(w.moats ?? []).some(m => inRect(m, e.x, e.z, 1.5)), e.id);
  }
});
test('the ford can only be waded at its three crossings, and the lake leaves a path on its far shore', () => {
  const { nav } = walk('ford'), open = (z: number) => { let n = 0, was = true; for (let x = -13.9; x < 14; x += .25) { const shut = !!nav.blocked[0][nav.cell(x, z)]; if (was && !shut) n++; was = shut; } return n; };
  assert.equal(open(10.5), 3);
  const lake = walk('lake').nav; assert.ok(!lake.blocked[0][lake.cell(13, 5)]); assert.ok(lake.blocked[0][lake.cell(8, 5)]);
  const gorge = walk('gorge').nav; assert.ok(!gorge.blocked[0][gorge.cell(-13, 8)]); assert.ok(gorge.height[gorge.cell(-9, 8)] > 3); assert.ok(gorge.height[gorge.cell(-13, 8)] < .1);
});
test('nothing is built or posted in a tree, and people can stand right beside one', () => {
  const s = on('orchard'), { c } = s.terrain[0], p: Piece = { id: 'post-1', kind: 'post', x: c[0], y: 0, z: c[2], yaw: 0 }; p.y = restY(p, [], s.terrain);
  assert.equal(placementError(p, [], s), 'A tree is in the way');
  const man = (x: number) => unitError({ id: 'archer-1', kind: 'archer', x, y: surfaceAt(x, c[2], [], s.terrain), z: c[2], yaw: 0 }, [], [], s);
  assert.equal(man(c[0]), 'A tree is in the way'); assert.equal(man(c[0] + .8), null);
});
for (const { id, name } of GROUNDS) test(`${name}: its save, rock and water come back as they were`, () => {
  let s = newSurvival('normal', 44, 'classic', false, id); const sc = survivalScenario(s), rock = sc.terrain[0];
  const x = rock && !rock.as ? rock.c[0] : 0, z = rock && !rock.as ? rock.c[2] : 0, u = { id: 'archer-1', kind: 'archer' as const, x, y: surfaceAt(x, z, [], sc.terrain), z, yaw: 0 };
  // the first rock of the old yard lies outside its build area
  if (id !== 'yard') { const r = buy(s, { ...s.blueprint, units: [u] }); assert.ok(typeof r !== 'string', String(r)); assert.equal(unitError(u, [], [], sc), null); s = r; }
  const back = parseSurvival(JSON.stringify(s)); assert.equal(back.map, s.map); assert.deepEqual(back.blueprint.units.map(v => [v.x, v.y, v.z]), s.blueprint.units.map(v => [v.x, v.y, v.z]));
  const next = applyResult(s, { won: true, reason: '', tick: 900, events: [], survey: { pieces: [], fastenings: [], rubble: [], units: s.blueprint.units } as never });
  assert.equal(next.map, s.map); assert.deepEqual(survivalScenario(next).terrain, sc.terrain); assert.deepEqual(survivalScenario(next).moats, sc.moats);
});
test('an unknown map in a save falls back to the old yard, and every map keeps its own best', () => {
  assert.equal(parseSurvival({ ...newSurvival('normal', 3), map: 'moon' }).map, undefined);
  assert.equal(scoreKey('hard', 'classic', false, 'yard'), 'hard');
  assert.equal(new Set(GROUNDS.map(g => scoreKey('hard', 'fantasy', true, g.id))).size, 9);
});
test('undergrowth keeps off the ground of every map', () => {
  for (const { id } of GROUNDS) {
    const s = on(id, 7);
    for (const { x, z, y } of [...yardEdges(s, true), ...yardGrass(s, true, () => 0)]) if (y < 1) {
      assert.ok(!inRect(s.build, x, z), id); assert.ok(!(s.moats ?? []).some(m => inRect(m, x, z)), id);
      assert.ok(!s.terrain.some(b => Math.abs(x - b.c[0]) < b.h[0] && Math.abs(z - b.c[2]) < b.h[2]), id);
    }
  }
});
test('every ground has its picture for the map picker', () => { for (const g of GROUNDS) assert.ok(existsSync(new URL(`../public/ui/maps/${g.id}.webp`, import.meta.url)), g.id); });
test('open grounds start with more credits, narrow ones with less, but Hard never starts with less than usual', () => {
  assert.deepEqual((['easy', 'normal', 'hard'] as const).map(d => newSurvival(d, 1).credits), [360, 280, 210]);
  assert.ok(newSurvival('normal', 1, 'classic', false, 'orchard').credits > 280 && newSurvival('normal', 1, 'classic', false, 'lake').credits < 280);
  for (const { id } of GROUNDS) {
    const [easy, normal, hard] = (['easy', 'normal', 'hard'] as const).map(d => newSurvival(d, 1, 'classic', false, id).credits);
    assert.ok(easy > normal && normal > hard && hard >= 210, id); assert.equal(startingCredits('normal', id), normal);
    assert.equal(parseSurvival(JSON.stringify(newSurvival('hard', 1, 'classic', false, id))).credits, hard);
  }
});

test('a hard ground pays extra for every wave held, in the share of the difficulty, and the recap says so', () => {
  const held = (s: ReturnType<typeof newSurvival>, won = true) => applyResult(s, { won, reason: won ? 'The bell still stands' : 'The bell fell', tick: 4500, events: [], survey: s.blueprint });
  assert.equal(groundWage('normal'), 0); assert.ok(GROUNDS.some(g => g.wage));
  for (const g of GROUNDS) for (const d of ['easy', 'normal', 'hard'] as const) {
    const s = newSurvival(d, 5, 'classic', false, g.id), plain = held(newSurvival(d, 5)).history[0], a = held(s), h = a.history[0], more = groundWage(d, g.id);
    assert.equal(more, Math.round((g.wage ?? 0) * { easy: 1.45, normal: 1, hard: .72 }[d]));
    assert.equal(h.earned, plain.earned + more, g.id); assert.equal(a.credits, s.credits + h.earned); assert.equal(h.ground, more || undefined);
    assert.equal(waveEarnings(a, h)!.ground, more || undefined);
    assert.deepEqual(parseSurvival(a).history, a.history);
    assert.equal(held(a).history[1].ground, more || undefined); // and again for the next
    assert.equal(held(s, false).history[0].earned, 0); // nothing for a wave that was lost
  }
});
test('a save from before a ground paid extra, or from when it paid another amount, still loads, and made-up pay does not', () => {
  const id = GROUNDS.find(g => g.wage)!.id, s = newSurvival('normal', 5, 'classic', false, id), a = applyResult(s, { won: true, reason: 'The bell still stands', tick: 4500, events: [], survey: s.blueprint });
  const { ground, ...h } = a.history[0], save = (e: object) => parseSurvival({ ...a, history: [{ ...h, ...e }] }).history[0];
  assert.equal(save({ earned: h.earned - ground! }).ground, undefined);
  assert.equal(save({ earned: h.earned + 3, ground: ground! + 3 }).ground, ground! + 3);
  assert.throws(() => save({}), /Invalid wave earnings/); // paid, but it does not say for what
  assert.throws(() => save({ earned: h.earned + 900, ground: ground! + 900 }), /Invalid result/);
  assert.throws(() => save({ ground: -5, earned: h.earned - ground! - 5 }), /Invalid result/);
});
