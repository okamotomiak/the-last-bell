// Round stones: they roll where squared ones sit, and keep their shape through edits, saves and leftovers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { blank, bench, designPlan, openDesign, setPart } from '../src/game/designer.ts';
import { ghosts, place, WALL } from '../src/game/editing.ts';
import { SIEGE0, siegeScenario } from '../src/game/siege.ts';
import { brushPart, dressStones, resizeParts, shiftParts, spinParts } from '../src/game/workshopEdits.ts';
import { validTrapPlan } from '../src/game/trapPlans.ts';
import { contacts, cutError, parseBlueprint, pieceCost, roundStone, sizeOf, stoneUnits, type Blueprint, type Piece } from '../src/sim/model.ts';
import { Simulation } from '../src/sim/sim.ts';
import { indexOf, newRecording } from '../src/game/recording.ts';

const brush = { yaw: 0, postHeight: 2.4, roll: 45, foot: true };
const part = (bp: Blueprint, p: Piece, x: number, y: number, z = 0) => { const next = setPart(bp, { ...p, x, y, z }, false); assert.equal(typeof next, 'object', String(next)); return next as Blueprint; };
/** Two posts with a stone let go between them. */
function ramp(round: boolean, high = 3.2) {
  let bp = blank();
  const post = (h: number, x: number) => { bp = part(bp, { ...brushPart(bp, { ...brush, stock: 'post', cuts: { post: [0.3, h, 0.3] } }) }, x, h / 2); };
  post(1.9, -1.1); post(0.9, 1.1);
  const stone = brushPart(bp, { ...brush, stock: 'stone', round });
  return part(bp, stone, 0, high);
}
const settle = (bp: Blueprint, seconds: number, push = 0) => {
  const s = new Simulation(RAPIER, bp, bench), b = s.bodies.find(q => q.id.startsWith('stone'))!;
  for (let t = 0; t < 60; t++) s.step();
  if (push) b.rb.setLinvel({ x: push, y: 0, z: 0 }, true);
  const from = b.rb.translation().x;
  for (let t = 0; t < seconds * 60; t++) s.step();
  const went = Math.abs(b.rb.translation().x - from), left = s.survey();
  return { went, left };
};
test('A round stone keeps rolling where a squared one stops', () => {
  const one = (round: boolean) => { const bp = blank(), p = brushPart(bp, { ...brush, stock: 'stone', round }); return part(bp, p, 0, sizeOf(p)[1] / 2); };
  const ball = settle(one(true), 3, 3).went, block = settle(one(false), 3, 3).went;
  assert.ok(ball > 3 && block < 1.2, `ball ${ball.toFixed(2)} m, block ${block.toFixed(2)} m`);
});
test('It weighs and costs no more than the squared stone it was cut from', () => {
  for (const stock of ['stone', 'block'] as const) {
    const square = brushPart(blank(), { ...brush, stock }), round = brushPart(blank(), { ...brush, stock, round: true });
    assert.equal(cutError(round), null);
    assert.equal(stoneUnits(round), stoneUnits(square));
    assert.ok(pieceCost(round) <= pieceCost(square));
  }
  assert.ok(cutError({ kind: 'beam', cut: [1, 1, 1], round: true }) && cutError({ kind: 'stone', cut: [1, 1, 0.9], round: true }));
});
test('Dressing, resizing and squaring keep it on the ground', () => {
  let bp = part(blank(), brushPart(blank(), { ...brush, stock: 'block' }), 0, 0.35);
  const id = bp.pieces[0].id, foot = () => bp.pieces[0].y - sizeOf(bp.pieces[0])[1] / 2;
  bp = dressStones(bp, [id], true).bp;
  assert.ok(bp.pieces[0].round && Math.abs(foot()) < 1e-5);
  bp = resizeParts(bp, [id], 0, 0.8).bp;
  assert.deepEqual(bp.pieces[0].cut, [0.8, 0.8, 0.8]);
  assert.ok(Math.abs(foot()) < 1e-5);
  bp = dressStones(bp, [id], false).bp;
  assert.ok(!bp.pieces[0].round && Math.abs(foot()) < 1e-5);
});
test('A saved design and the pieces left after a run stay round', () => {
  const bp = ramp(true, 1.6), plan = designPlan(bp, 'Ball');
  assert.ok(validTrapPlan(JSON.parse(JSON.stringify(plan))));
  const open = openDesign(plan) as Blueprint;
  assert.equal(open.pieces.filter(p => p.round).length, 1);
  assert.equal(contacts(open.pieces, []).filter(c => /stone/.test(c.a + c.b)).length, 0, 'nothing to mortar');
  const { left } = settle(bp, 4);
  assert.equal([...left.pieces, ...left.rubble].filter(p => p.round).length, 1);
});
test('The yard places a row of them, and reads it back', () => {
  const sc = siegeScenario({ ...SIEGE0 }), at = (x: number) => ({ x, z: 0, yaw: 0, roll: 0 }), empty = { ...sc.starter, pieces: [], fastenings: [], units: [] } as Blueprint;
  const row = ghosts({ tool: 'stone', yaw: 0, roll: null, lift: 0, fastenWith: 'mortar', wall: { ...WALL, round: true } }, at(-1.5), at(1.5), empty, sc);
  assert.ok(row.length > 3 && row.every(g => !g.error && g.piece?.round));
  const bp = place(row, sc, 'mortar')(empty);
  assert.equal(bp.fastenings.length, 0);
  assert.ok(parseBlueprint(JSON.parse(JSON.stringify(bp)), { [bp.scenario]: sc }).pieces.every(p => p.round));
});
test('A whole design moves and turns as one, joints and all', () => {
  const bp = ramp(false), ids = bp.pieces.map(p => p.id), moved = shiftParts(bp, ids, [2, 0, 1]);
  assert.equal(moved.reason, undefined);
  moved.bp.pieces.forEach((p, i) => assert.ok(Math.abs(p.x - bp.pieces[i].x - 2) < 1e-5 && Math.abs(p.z - bp.pieces[i].z - 1) < 1e-5));
  assert.equal(spinParts(moved.bp, ids, [0, 1, 0], 90).reason, undefined);
  assert.equal(roundStone({ id: 'stone-1', kind: 'stone', x: 0, y: 0.25, z: 0, yaw: 0 }).cut![0], 0.75);
});
test('A ball survives the drop off a ramp, not off a tower', () => {
  const holds = (stock: 'stone' | 'block', round: boolean, h: number) => {
    const p = brushPart(blank(), { ...brush, stock, round }), bp = part(blank(), p, 0, h + sizeOf(p)[1] / 2), s = new Simulation(RAPIER, bp, bench);
    for (let t = 0; t < 150; t++) s.step();
    return !s.bodies.find(b => b.id === p.id)!.gone;
  };
  for (const stock of ['stone', 'block'] as const) {
    assert.ok(holds(stock, true, 2) && !holds(stock, false, 2), stock);
    assert.ok(!holds(stock, true, 8), stock);
  }
});

test('A rolling stone leaves a track, a sliding block does not', () => {
  const trail = (round: boolean) => {
    const empty = blank(), p = brushPart(empty, { ...brush, stock: 'stone', round }), bp = part(empty, p, 0, sizeOf(p)[1] / 2);
    const sim = new Simulation(RAPIER, bp, bench, {});
    sim.bodies.find((b) => b.id.startsWith('stone'))!.rb.setLinvel({ x: 3, y: 0, z: 0 }, true);
    for (let i = 0; i < 180; i++) sim.step();
    const r = newRecording(1, bp, bench), out = sim.drain();
    for (const b of out.bodies) r.bodies[b.slot] = b;
    Object.assign(r, { frames: out.frames, events: out.events });
    sim.free();
    return indexOf(r);
  };
  const ball = trail(true);
  assert.ok(ball.rolls.length > 6, `${ball.rolls.length} steps of track`);
  assert.ok(ball.marks.some((m) => m.observed === 'rut'));
  assert.equal(trail(false).rolls.length, 0);
});

test('Dragging a whole footed design slides it along the ground', () => {
  let bp = blank();
  const post = brushPart(bp, { ...brush, stock: 'post' });
  bp = setPart(bp, { ...post, x: 0, y: sizeOf(post)[1] / 2, z: 0 }, true) as Blueprint;
  const stone = brushPart(bp, { ...brush, stock: 'stone', round: true });
  bp = part(bp, stone, 1.2, sizeOf(stone)[1] / 2);
  const ids = bp.pieces.map((p) => p.id), low = bp.pieces.map((p) => p.y);
  const moved = shiftParts(bp, ids, [0.5, 0.07, 0.2]);
  assert.equal(moved.reason, undefined);
  assert.deepEqual(moved.bp.pieces.map((p) => +p.x.toFixed(2)), [0.5, 1.7]);
  assert.deepEqual(moved.bp.pieces.map((p) => p.y), low);
  assert.ok(shiftParts(bp, ids, [0, 0.5, 0]).reason, 'a straight lift still says why not');
});
