import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blank, stock, setPart, join, joints, half } from '../src/game/designer.ts';
import { attachBrace, braceSockets, resizeParts, shiftParts, mirror, brushPart } from '../src/game/workshopEdits.ts';
import { connect, lengthOf } from '../src/game/ropeEditor.ts';
import { sizeOf, cost, type Blueprint, type Piece } from '../src/sim/model.ts';
const near = (n: number, k: number, e = 0.0001) => assert.ok(Math.abs(n - k) < e, n + ' != ' + k);
function build(bp: Blueprint, part: Piece) {
  const placed = setPart(bp, part);
  if (typeof placed === 'string') throw Error(placed);
  return placed;
}
function lineFrame() {
  let bp = blank();
  for (const x of [-1.45, 1.45]) {
    const post = brushPart(bp, { stock: 'post', postHeight: 2.4, roll: 0, foot: true, yaw: 0 });
    bp = build(bp, { ...post, x, y: 1.2 });
  }
  const log = { ...stock(bp, 'beam'), y: 0.8 };
  bp = build(bp, log);
  for (const post of bp.pieces.slice(0, 2)) {
    const line = connect(
      bp,
      { id: post.id, point: [-Math.sign(post.x) * 0.2, 1.2, 0] },
      { id: log.id, point: [Math.sign(post.x) * 1.25, 0, 0] },
    );
    line.cable!.material = 'chain';
    bp.fastenings.push(line);
  }
  return bp;
}
test('Both posts rise 1 m, anchored crossbeam and taut free load follow. Foot braces refit in place', () => {
  let bp = lineFrame();
  const top = { ...stock(bp, 'sawn'), cut: [3.3, 0.3, 0.3] as [number, number, number] };
  bp = build(bp, { ...top, y: 2.4 + half(top)[1] });
  for (const j of joints(bp).filter((j) => j.a === top.id || j.b === top.id)) {
    const next = join(bp, j, 'iron');
    if (typeof next === 'string') throw Error(next);
    bp = next;
  }
  const start = attachBrace(bp, { id: 'post-1', point: [0, 0.6, 0] }, { id: 'ground', point: [-2.75, 0, 0] }, 0.18);
  assert.equal(start.reason, undefined);
  const original = structuredClone(start.bp);
  const { bp: raised, reason } = resizeParts(start.bp, ['post-1', 'post-2'], 1, 3.4);
  assert.equal(reason, undefined);
  assert.deepEqual(original, start.bp);
  near(raised.pieces[2].y, 1.8);
  near(raised.pieces[3].y, 3.55);
  for (const f of raised.fastenings)
    if (f.cable) {
      near(f.cable.a[1], 1.7);
      near(lengthOf(raised.pieces, f), 1.6);
    }
  assert.ok(sizeOf(raised.pieces[4])[0] > sizeOf(original.pieces[4])[0]);
  assert.equal(raised.fastenings.length, original.fastenings.length);
});
test('Brace ends remain editable and both fastenings count', () => {
  const bp = lineFrame();
  const brace = attachBrace(bp, { id: 'ground', point: [-3, 0, 0] }, { id: 'post-1', point: [0, 0.7, 0] }, 0.2);
  assert.equal(brace.reason, undefined);
  assert.ok(cost(brace.bp) >= cost(bp) + 5);
  const p = brace.bp.pieces[3],
    ends = braceSockets(brace.bp, p);
  assert.equal(ends.length, 2);
  const refit = attachBrace(brace.bp, ends[1], { id: 'ground', point: [-3.5, 0, 0] }, 0.2, p);
  assert.equal(refit.reason, undefined);
  assert.equal(refit.bp.pieces.length, 4);
  assert.equal(refit.bp.fastenings.length, bp.fastenings.length + 2);
});
test('Moving or resizing a part changes the length of its ropes and never their slack', () => {
  const bp = lineFrame();
  bp.fastenings[2].cable!.slack = 0.3;
  bp.fastenings[3].cable!.slack = 0.5;
  const long = (b: typeof bp, i: number) => lengthOf(b.pieces, b.fastenings[i]);
  for (const y of [-0.6, 0.4]) {
    const moved = shiftParts(bp, ['beam-1'], [0, y, 0]);
    assert.equal(moved.reason, undefined);
    near(moved.bp.pieces[2].y, bp.pieces[2].y + y);
    for (const [i, slack] of [[2, 0.3], [3, 0.5]]) {
      near(moved.bp.fastenings[i].cable!.slack!, slack);
      assert.ok(y < 0 ? long(moved.bp, i) > long(bp, i) : long(moved.bp, i) < long(bp, i));
    }
  }
  for (const axis of [0, 1, 2] as const) {
    const wide = resizeParts(bp, ['beam-1'], axis, sizeOf(bp.pieces[2])[axis] + (axis ? 0.3 : -0.3));
    assert.equal(wide.reason, undefined);
    near(wide.bp.fastenings[2].cable!.slack!, 0.3);
    near(wide.bp.fastenings[3].cable!.slack!, 0.5);
  }
  assert.match(shiftParts(bp, ['post-1', 'post-2'], [0, 1, 0]).reason!, /foot/i);
});
test('A near-vertical brace stays seated after repeatedly extending its post beyond 65 m', () => {
  let bp = lineFrame();
  bp.fastenings.splice(2);
  bp = attachBrace(bp, { id: 'post-1', point: [0, 0.6, 0] }, { id: 'ground', point: [-3, 0, 0] }, 0.25).bp;
  const x = braceSockets(bp, bp.pieces[3])[1].point[0];
  for (const n of [4, 12, 140, 4, 3]) {
    const next = resizeParts(bp, ['post-1'], 1, n);
    assert.equal(next.reason, undefined);
    bp = next.bp;
    near(braceSockets(bp, bp.pieces[3])[1].point[0], x);
  }
});
test('A pulley keeps a single combined length and mirrored lines get remapped', () => {
  const bp = lineFrame();
  const f = connect(
    bp,
    { id: 'post-1', point: [0, 0.1, 0] },
    { id: 'beam-1', point: [1.25, 0, 0] },
    { id: 'post-2', point: [-0.2, 1.2, 0] },
  );
  bp.fastenings.splice(2, 2, f);
  const result = resizeParts(bp, ['post-2'], 1, 2.8);
  assert.equal(result.reason, undefined);
  near(lengthOf(result.bp.pieces, result.bp.fastenings[2]), lengthOf(bp.pieces, f));
  const copy = mirror(
    bp,
    bp.pieces.map((p) => p.id),
    3,
  );
  assert.equal(copy.issue, undefined);
  assert.equal(copy.outside, 0);
  assert.equal(copy.links.length, 3);
  assert.equal(copy.links[2].cable!.via!.id, copy.copy[1].id);
  near(copy.links[2].cable!.b[0], -1.25);
  near(lengthOf(copy.copy, copy.links[2]), lengthOf(bp.pieces, f));
  assert.equal(mirror(bp, ['post-1'], 3).outside, 1);
});
