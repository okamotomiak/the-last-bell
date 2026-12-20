import assert from 'node:assert/strict';
import test from 'node:test';
import { plan } from '../src/sim/layout.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { controlAt, cost, parseBlueprint, type Blueprint, type Piece } from '../src/sim/model.ts';
import { hungPiece, linesFor } from '../src/sim/suspension.ts';
import { place, suspensionPreview, ghosts, WALL } from '../src/game/editing.ts';
import { adjustSwing, snapBraces, swingSettings } from '../src/game/swing.ts';

const sc = SCENARIOS.sandbox;
function posts(yaw = 0) {
  let bp = plan(sc, []);
  for (const side of [-1, 1]) {
    const at = { x: side * 2.5 * Math.cos(yaw), z: 1.5 - side * 2.5 * Math.sin(yaw), yaw: 0, roll: 0 };
    const g = ghosts(
      { tool: 'post', yaw: 0, roll: null, lift: 0, wall: { ...WALL, postHeight: 4.8 }, fastenWith: 'rope' },
      at,
      at,
      bp,
      sc,
    );
    assert.equal(g[0].error, null);
    bp = place(g, sc)(bp);
  }
  return bp;
}
function hang(bp: Blueprint) {
  const p = hungPiece('beam-1', 'beam', bp.pieces[0], bp.pieces[1], 62, 0.94, sc.terrain);
  const g = suspensionPreview([p], bp, sc);
  assert.equal(g[0].error, null);
  return place(g, sc)(bp);
}
test('two stacked posts use the same swing as one tall post, with raised ground reducing the drop', () => {
  const bp = plan(sc, [
    ['post', -2.5, 1.5],
    ['post', 2.5, 1.5],
    ['post', -2.5, 1.5],
    ['post', 2.5, 1.5],
  ]);
  const [, , a, b] = bp.pieces;
  const p = hungPiece('beam-1', 'beam', a, b);
  const high = hang(posts()).pieces[2];
  assert.ok(Math.abs(high.y - p.y) < 1e-8 && Math.abs(high.z - p.z) < 1e-8);
  const raised = hungPiece('beam-1', 'beam', a, b, 62, 0.94, [{ c: [0, 0.5, 1.5], h: [2, 0.5, 1] }]);
  assert.ok(Math.abs(swingSettings(raised, a, b, sc).drop - 2.72) < 1e-8);
  const braces = snapBraces(a, b, bp, sc);
  const next = place(braces, sc)(bp);
  assert.ok(next.fastenings.some((f) => [f.a, f.b].includes('brace-1') && [f.a, f.b].includes('post-1')));
});
test('changing rope length changes the real joints without moving a trigger, erasing wear or changing price', () => {
  const bp = hang(posts()),
    [a, b, p] = bp.pieces;
  const f = bp.fastenings.find((f) => f.a === p.id)!;
  p.wear = 0.23;
  const settings = swingSettings(p, a, b, sc);
  assert.equal(settings.length, '3.98');
  assert.ok(Math.abs(settings.clearance - 0.63) < 1e-7);
  const next = adjustSwing(settings.at(2.4), bp, sc);
  if (typeof next === 'string') assert.fail(next);
  const load = next.pieces[2];
  assert.equal(load.wear, p.wear);
  assert.equal(cost(next), cost(bp));
  const rig = next.fastenings.find((g) => g.id === f.id)!.rig;
  assert.equal(rig?.mode, 'wire');
  controlAt(load, sc, rig).forEach((v, i) => assert.ok(Math.abs(v - controlAt(p, sc, f.rig)[i]) < 1e-6));
  assert.ok(linesFor(load, next.pieces).every((l) => l.length < 3));
  const saved = parseBlueprint(next, SCENARIOS);
  assert.deepEqual(linesFor(saved.pieces[2], saved.pieces), linesFor(load, next.pieces));
  assert.equal(typeof adjustSwing({ ...load, y: -1 }, bp, sc), 'string');
});
test('brace pair follows the swing, pays for both posts and ground connections and never duplicates', () => {
  for (const yaw of [0, 0.48, Math.PI / 2, Math.PI]) {
    const bp = hang(posts(yaw)),
      [a, b] = bp.pieces;
    const g = snapBraces(a, b, bp, sc);
    assert.equal(g.length, 2);
    assert.ok(
      g.every((v) => !v.error),
      JSON.stringify(g),
    );
    const next = place(g, sc)(bp);
    assert.equal(next.fastenings.length - bp.fastenings.length, 4);
    assert.equal(cost(next) - cost(bp), 10);
    assert.equal(snapBraces(a, b, next, sc).length, 0);
    const one = place(g.slice(0, 1), sc)(bp);
    assert.equal(snapBraces(a, b, one, sc).length, 1);
    assert.deepEqual(snapBraces(a, b, bp, { ...sc, allowed: sc.allowed.filter((k) => k !== 'brace') }), []);
  }
});
test('bracing selects the other face or refuses an obstructed pair as a single edit', () => {
  const bp = hang(posts()),
    [a, b] = bp.pieces;
  const block = (id: string, z: number): Piece => ({ id, kind: 'post', x: a.x, y: 1.2, z, yaw: 0 });
  bp.pieces.push(block('post-3', 0.27));
  const front = snapBraces(a, b, bp, sc);
  assert.ok(front.every((g) => !g.error && g.piece!.z > 1.5));
  bp.pieces.push(block('post-4', 2.73));
  const stopped = snapBraces(a, b, bp, sc);
  assert.ok(stopped.every((g) => g.error));
  assert.equal(place(stopped, sc)(bp), bp);
});
