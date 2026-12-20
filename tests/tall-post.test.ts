import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { Simulation } from '../src/sim/sim.ts';
import { POST_HEIGHTS, cost, parseBlueprint, placementError, restY, sizeOf, type Piece } from '../src/sim/model.ts';
import { buy, newSurvival, parseSurvival, repairCost, salvageValue, spend, survivalScenario } from '../src/sim/survival.ts';
import { longScenario, newVillage, priceOf, readLong } from '../src/sim/village.ts';
import { WALL, ghosts, place } from '../src/game/editing.ts';
import { makeTies, pieceThing } from '../src/game/view/painter.ts';
import { hungPiece, linesFor } from '../src/sim/suspension.ts';

const start = newSurvival('normal', 8);
const yard = survivalScenario(start);
const empty = start.blueprint;
const post = (h: number, x = 0): Piece => ({
  id: 'post-1',
  kind: 'post',
  x,
  y: h / 2,
  z: 1,
  yaw: 0,
  postHeight: h,
});

test('post height drives placement, visible ties, collision, mass and placement costs', (t) => {
  for (const [i, height] of POST_HEIGHTS.entries()) {
    const spot = { x: 0, z: 1, yaw: 0, roll: 0 };
    const ghostsHere = ghosts(
      { tool: 'post', wall: { ...WALL, postHeight: height }, yaw: 0, lift: 0, roll: null, fastenWith: 'rope' },
      spot,
      spot,
      empty,
      yard,
    );
    assert.equal(ghostsHere[0].error, null);
    const bp = place(ghostsHere, yard)(empty);
    const p = bp.pieces[0],
      price = 4 + 2 * i;
    assert.equal(p.y, height / 2);
    if (!i) assert.ok(!('postHeight' in p));
    assert.deepEqual(sizeOf(p), [0.4, height, 0.4]);
    assert.equal(cost(bp), price + 1); // Including the ground rope.
    assert.deepEqual(priceOf({ pieces: [p] }), { wood: price });
    assert.equal(makeTies(bp, yard.terrain)[0].parts[0].along, -height / 2);
    const deck: Piece = { ...spot, id: 'plank-1', kind: 'plank', y: 0 };
    assert.equal(restY(deck, bp.pieces, []), height + 0.07);
    const sim = new Simulation(RAPIER, bp, yard);
    t.after(() => sim.free());
    const body = sim.body(p.id)!;
    assert.deepEqual(pieceThing(p, 1).meta.dims, body.dims);
    assert.deepEqual(body.dims, [0.2, height, 0.2]);
    assert.ok(Math.abs(body.rb.mass() - 600 * Math.PI * 0.2 ** 2 * height) < 0.001);
    assert.ok(Math.abs(body.col.halfHeight() - height / 2) < 0.00001);
    assert.equal(sim.survey().pieces[0].postHeight, p.postHeight);
  }
});

test('suspension pivots follow the top of a tall post and invalid heights are rejected', () => {
  const a = post(4.8, -2),
    b = { ...post(4.8, 2), id: 'post-2' };
  const load = hungPiece('beam-1', 'beam', a, b);
  const lines = linesFor(load, [a, b, load]);
  assert.equal(lines.length, 2);
  assert.ok(lines.every((l) => Math.abs(l.pivot[1] - 4.66) < 1e-6));
  assert.equal(placementError({ ...a, y: 6 }, [], yard), 'Too high');
  for (const invalid of [
    { ...a, tree: true as const },
    { ...a, kind: 'beam' as const, id: 'beam-1' },
    ...[0, -1, 3, 5, NaN, Infinity].map((postHeight) => ({ ...a, postHeight })),
  ]) {
    assert.equal(placementError(invalid, [], yard), 'Invalid post height');
    assert.throws(() => parseBlueprint({ ...empty, pieces: [invalid] }, { survival: yard }), /post height/);
  }
});

test('Survival preserves tall posts, prorates repairs and refunds, and reloads long rubble', () => {
  const paid = buy(start, { ...empty, pieces: [post(4.8)] });
  if (typeof paid === 'string') assert.fail(paid);
  const saved = parseSurvival(JSON.stringify(paid));
  assert.equal(saved.blueprint.pieces[0].postHeight, 4.8);
  assert.equal(spend(saved, empty), start.credits);
  saved.carried = ['post-1'];
  assert.equal(spend(saved, empty), start.credits - 4);
  saved.blueprint.pieces[0].wear = 0.5;
  assert.equal(repairCost(saved, 'post-1'), 4);
  saved.carried = [];
  saved.blueprint.pieces = [];
  saved.blueprint.rubble = [
    {
      id: 'rubble-1',
      kind: 'log',
      from: 'post',
      dims: [0.2, 4.8, 0.2],
      p: [0, 2.4, 1],
      q: [0, 0, 0, 1],
      wear: 0.5,
      cut: [false, false],
    },
  ];
  const [r] = parseSurvival(JSON.stringify(saved)).blueprint.rubble;
  assert.equal(salvageValue(r), 4);
  assert.equal(salvageValue({ ...r, dims: [0.2, 3.6, 0.2] }), 3);
  r.dims[1] = 5;
  assert.throws(() => parseSurvival({ ...saved, blueprint: { ...saved.blueprint, rubble: [r] } }), /rubble/);
});

test('Long Siege charges a tall post once and refunds the correct amount before and after the grace period', (t) => {
  const { village, blueprint } = newVillage('normal', 9);
  const sim = new Simulation(RAPIER, blueprint, longScenario(village));
  t.after(() => sim.free());
  const realm = sim.realm!,
    before = realm.s.stock.wood;
  const build = { type: 'build' as const, pieces: [post(3.6)], fastenings: [], units: [] };
  sim.command(build);
  assert.equal(realm.s.stock.wood, before - 6);
  const restored = readLong({ village: realm.save(), blueprint: { ...sim.bp, ...sim.survey() } });
  assert.equal(restored.blueprint.pieces.find((p) => p.id === 'post-1')?.postHeight, 3.6);
  sim.command({ type: 'sell', id: 'post-1' });
  assert.equal(realm.s.stock.wood, before);
  sim.command({ ...build, pieces: [{ ...post(4.8), id: 'post-2' }] });
  assert.equal(realm.s.stock.wood, before - 8);
  sim.tick += 601;
  sim.command({ type: 'sell', id: 'post-2' });
  assert.equal(realm.s.stock.wood, before - 4);
});
