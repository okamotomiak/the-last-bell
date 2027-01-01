import assert from 'node:assert/strict';
import { test } from 'node:test';
import { framePart, freeToJoin, joinFrame, snapFrame } from '../src/game/autoJoin.ts';
import { blank, designPlan, half, join, joints, locate, openDesign, setPart, stock, type Stock } from '../src/game/designer.ts';
import { shiftParts } from '../src/game/workshopEdits.ts';
import { cost, type Blueprint, type V3 } from '../src/sim/model.ts';
import { buildLock } from '../src/sim/village.ts';

function check(value: Blueprint | string) {
  if (typeof value === 'string') assert.fail(value);
  return value;
}
function put(bp: Blueprint, k: Stock, aim: V3, axis = 2, kind: 'iron' | 'rope' = 'iron') {
  const p = locate(bp, stock(bp, k, 0, 2.4), aim, true, k === 'post' || axis === 1);
  const part = snapFrame(bp, p, aim, axis, 60, 'fitPost');
  return joinFrame(check(setPart(bp, part, true, kind)), part.id, kind);
}
const post = () => put(blank(), 'post', [0, 0, 0]).bp;

test('Deck sits flush on a post and round trips as one ordinary editable bracket', () => {
  const first = post();
  const { bp, marks } = put(first, 'plank', [0.12, 2.4, 0]);
  assert.equal(marks.length, 1);
  assert.equal(bp.pieces[1].y, 2.47);
  assert.equal(bp.pieces[1].x, 0);
  assert.equal(first.fastenings.length, 1);
  assert.equal(cost(bp), 12);
  const copy = check(openDesign(designPlan(bp, 'Platform')));
  assert.equal(cost(copy), cost(bp));
  const spot = joints(copy).find((j) => j.b !== 'ground')!;
  assert.equal(spot.tie?.kind, 'iron');
  const hinged = check(join(copy, spot, 'hinge'));
  assert.equal(joinFrame(hinged, spot.b, 'iron').bp, hinged);
  assert.equal(joints(hinged).find((j) => j.b !== 'ground')?.tie?.hinge, true);
});
test('New posts fit beneath raised decks, stack above, and seat against an end', () => {
  const deck = put(blank(), 'plank', [0, 3, 0]).bp;
  const supported = put(deck, 'post', [0.07, 1, 0]);
  assert.equal(supported.marks.length, 1);
  const leg = supported.bp.pieces[1];
  assert.equal(leg.y, half(leg)[1]);
  assert.equal(leg.cut?.[1], 2.93);
  assert.equal(supported.bp.fastenings.length, 2);
  const top = put(deck, 'post', [0, 3.2, 0]);
  assert.equal(top.bp.pieces[1].y, 4.27);
  assert.equal(top.bp.fastenings.length, 1);
  const end = put(put(blank(), 'plank', [0, 0, 0]).bp, 'post', [1.46, 0, 0]);
  assert.equal(end.bp.pieces[1].x, 1.45);
  assert.equal(end.marks.length, 1);
});
test('Shelf snapping works in both elevations and respects the depth plane', () => {
  assert.equal(put(post(), 'plank', [-0.65, 1.5, 0]).bp.pieces[1].x, -1.45);
  assert.equal(put(post(), 'plank', [0, 1.5, 0.4], 0).bp.pieces[1].z, 0.65);
  assert.equal(put(post(), 'plank', [0, 2.5, 1]).marks.length, 0);
  assert.equal(put(post(), 'plank', [0, 0, 0], 1).marks.length, 1);
});
test('A single dragged deck joins both posts without capturing old contacts', () => {
  const two = put(put(blank(), 'post', [-1, 0, 0]).bp, 'post', [1, 0, 0]).bp;
  const bp = put(two, 'plank', [4, 2.5, 0]).bp;
  const p = bp.pieces[2];
  const snapped = snapFrame(bp, { ...p, x: 0 }, [0, 2.5, 0], 2, 60, 'move');
  const moved = shiftParts(bp, [p.id], [-4, snapped.y - p.y, 0]);
  assert.equal(moved.reason, undefined);
  assert.equal(moved.bp.fastenings.length, 2);
  const result = joinFrame(moved.bp, p.id, 'iron');
  assert.equal(result.marks.length, 2);
  assert.equal(result.bp.fastenings.length, 4);
  assert.equal(freeToJoin(result.bp, p.id), false);
  assert.equal(joinFrame(result.bp, p.id, 'iron').bp, result.bp);
});
test('Moving loads and machinery remain loose, as does manual placement', () => {
  const bp = post();
  for (const k of ['beam', 'stone', 'block', 'brace', 'gate', 'bow'] as const)
    assert.equal(framePart(stock(bp, k)), false);
  assert.equal(framePart({ ...stock(bp, 'post'), tree: true, postHeight: undefined }), false);
  for (const k of ['sawn', 'merlon', 'plank', 'post'] as const) assert.equal(framePart(stock(bp, k)), true);
  const loose = check(setPart(bp, { ...stock(bp, 'plank'), y: 2.47 }));
  assert.equal(loose.fastenings.length, 1);
  assert.equal(put(loose, 'stone', [0, 0, 0], 1).bp.fastenings.length, 1);
});
test('Early village builds use available rope for the foot and joint', () => {
  const base = put(blank(), 'post', [0, 0, 0], 2, 'rope').bp;
  const { bp } = put(base, 'plank', [0, 2.5, 0], 2, 'rope');
  assert.deepEqual(
    bp.fastenings.map((f) => f.kind),
    ['rope', 'rope'],
  );
  assert.equal(buildLock(bp, []), null);
});

test('Post fitting respects a deck leaned with the rotation handles', () => {
  const bp = check(setPart(blank(), { ...stock(blank(), 'plank'), y: 4, pitch: 30 }));
  const aim: V3 = [0, 1, 0];
  const upright = locate(bp, stock(bp, 'post', 0, 2.4), aim, true, true);
  assert.equal(snapFrame(bp, upright, aim, 2, 60, 'fitPost'), upright);
});

test('Auto detach lifts an assembly intact and leaves its original blueprint available for undo', () => {
  const { bp } = put(post(), 'plank', [0.12, 2.4, 0]);
  const ids = bp.pieces.map(p => p.id);
  const before = structuredClone(bp);
  assert.match(shiftParts(bp, ids, [0, 1, 0]).reason!, /Foot is fixed/);
  const lifted = shiftParts(bp, ids, [0, 1, 0], true);
  assert.equal(lifted.reason, undefined);
  assert.equal(lifted.bp.pieces[0].y, 2.2);
  assert.deepEqual(lifted.bp.fastenings, bp.fastenings.filter(f => f.b !== 'ground'));
  assert.deepEqual(shiftParts(bp, ids, [1, 0, 0], true).bp.fastenings, bp.fastenings);
  assert.deepEqual(bp, before);
});

test('Auto detach frees a deck from a stationary post without disturbing the foot', () => {
  const { bp } = put(post(), 'plank', [0.12, 2.4, 0]);
  const lifted = shiftParts(bp, [bp.pieces[1].id], [0, 1, 0], true);
  assert.equal(lifted.reason, undefined);
  assert.deepEqual(lifted.bp.fastenings, bp.fastenings.filter(f => f.b === 'ground'));
  assert.deepEqual(lifted.bp.pieces[0], bp.pieces[0]);
});
