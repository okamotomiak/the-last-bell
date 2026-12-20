import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { place, suspensionPreview } from '../src/game/editing.ts';
import { snapBraces } from '../src/game/swing.ts';
import { plan } from '../src/sim/layout.ts';
import type { Blueprint } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { testBuild } from '../src/sim/stress.ts';
import { hungPiece, type Load } from '../src/sim/suspension.ts';

const yard = SCENARIOS.sandbox;
function hang(bp: Blueprint, left: number, id = 'beam-1', kind: Load = 'beam', angle = 62) {
  const load = hungPiece(id, kind, bp.pieces[left], bp.pieces[left + 1], angle, 0.94, yard.terrain);
  const ghosts = suspensionPreview([load], bp, yard);
  assert.equal(ghosts[0].error, null);
  return place(ghosts, yard)(bp);
}
function posts(tie: 'rope' | 'iron') {
  const bp = plan(
    yard,
    [
      ['post', -2.25, 2.5],
      ['post', 2.25, 2.5],
    ],
    tie,
  );
  for (const p of bp.pieces) Object.assign(p, { postHeight: 4.8, y: 2.4 });
  return bp;
}

// Keep the two trees rigid so any measured motion comes from the rear post.
function rearPost(tie: 'rope' | 'iron' | null, kind: Load = 'beam') {
  const frame = plan(yard, [['post', -2.25, 2.5], ['post', 2.25, 2.5], ['post', 0, -2.4]], tie);
  const [left, right, rear] = frame.pieces;
  for (const tree of [left, right]) Object.assign(tree, { tree: true, y: 2.4 });
  Object.assign(rear, { postHeight: 4.8, y: 2.4 });
  frame.fastenings = frame.fastenings.filter((f) => f.a === rear.id);
  const load = hungPiece(kind + '-1', kind, left, right, 62, 0.94, yard.terrain);
  load.sling!.rear = rear.id;
  const ghosts = suspensionPreview([load], frame, yard);
  assert.equal(ghosts[0].error, null);
  return place(ghosts, yard)(frame);
}

test('a loose rear post fails while armed, before the test cut', () => {
  const bp = rearPost(null);
  const result = testBuild(RAPIER, bp, yard);
  const swing = result.swings!.get('beam-1')!;
  assert.equal(swing.early, true);
  assert.equal(swing.state, 'failed');
  assert.ok(swing.drift > 0.18);
  assert.ok(result.slipped.has('post-3'));
  assert.equal(result.pieces.get('post-3'), 1);
  assert.ok(!result.slipped.has('post-1') && !result.slipped.has('post-2'));
});

test('the iron footing can hold while the overloaded rear timber itself snaps before the cut', () => {
  const result = testBuild(RAPIER, rearPost('iron'), yard);
  assert.equal(result.swings!.get('beam-1')!.early, true);
  assert.equal(result.swings!.get('beam-1')!.state, 'failed');
  assert.ok(result.slipped.has('post-3'));
  assert.ok(result.ties.get('f-3')! < 1);
  assert.ok(result.ties.get('hold-beam-1')! < 1);
});

test('the rear post records peak load and elastic sway while its footing stays intact', () => {
  const bp = rearPost('iron', 'stone');
  const result = testBuild(RAPIER, bp, yard);
  const swing = result.swings!.get('stone-1')!;
  assert.equal(swing.early, undefined);
  assert.equal(swing.state, 'strained');
  assert.ok(swing.drift > 0.36 && swing.drift < 0.55);
  assert.equal(result.slipped.size, 0);
  assert.ok(result.pieces.get('post-3')! > 0.6);
  const footing = result.ties.get('f-3')!;
  assert.ok(footing > 0.6 && footing < 1);
  const tension = result.ties.get('hold-stone-1')!;
  assert.ok(tension > 0.3 && tension < 0.6);
});

test('a saved free swing does not apply a phantom preload to a disconnected rear post', () => {
  const bp = rearPost(null);
  bp.fastenings = [];
  const result = testBuild(RAPIER, bp, yard);
  const swing = result.swings!.get('beam-1')!;
  assert.equal(swing.state, 'held');
  assert.equal(swing.early, undefined);
  assert.ok(swing.drift < 0.001);
  assert.equal(result.ties.size, 0);
});

test('an armed heavy log pulls loose the two otherwise steady rope footings before release', () => {
  const frame = posts('rope');
  const still = testBuild(RAPIER, frame, yard);
  assert.equal('swings' in still, false);
  assert.equal(still.slipped.size, 0);
  const bp = hang(frame, 0);
  const result = testBuild(RAPIER, bp, yard);
  const swing = result.swings!.get('beam-1')!;
  assert.equal(swing.state, 'failed');
  assert.equal(swing.early, true);
  assert.ok(swing.drift > 1);
  for (const f of frame.fastenings) {
    assert.ok(still.ties.get(f.id)! < 0.3);
    assert.equal(result.ties.get(f.id), 1);
    assert.equal(result.pieces.get(f.a), 1);
    assert.ok(result.slipped.has(f.a));
  }
  const tension = result.ties.get('hold-beam-1')!;
  assert.ok(tension > 0.3 && tension < 0.6);
});

test('shorter posts hold the raised log but lose their footing after the cut', () => {
  const frame = plan(yard, [['post', -2.25, 2.5], ['post', 2.25, 2.5]], 'rope');
  const bp = hang(frame, 0);
  const result = testBuild(RAPIER, bp, yard);
  const swing = result.swings!.get('beam-1')!;
  assert.equal(swing.state, 'failed');
  assert.equal(swing.early, undefined);
  for (const f of frame.fastenings) assert.equal(result.ties.get(f.id), 1);
  const tension = result.ties.get('hold-beam-1')!;
  assert.ok(tension > 0.3 && tension < 0.6);
});

test('a full pull on tall iron-fastened posts produces more peak drift and flex than a short pull', () => {
  const frame = posts('iron');
  const bp = hang(frame, 0);
  const before = structuredClone(bp);
  const result = testBuild(RAPIER, bp, yard);
  const low = testBuild(RAPIER, hang(frame, 0, 'beam-1', 'beam', 38), yard);
  const swing = result.swings!.get('beam-1')!;
  assert.equal(swing.state, 'strained');
  assert.equal(swing.early, undefined);
  assert.ok(swing.drift > 0.25 && swing.drift < 0.4);
  assert.ok(swing.drift > low.swings!.get('beam-1')!.drift);
  assert.ok(result.ties.get('f-1')! > low.ties.get('f-1')!);
  assert.ok(result.pieces.get('post-1')! > 0.5);
  assert.equal(result.slipped.size, 0);
  const tension = result.ties.get('hold-beam-1')!;
  assert.ok(tension > 0.3 && tension < 0.6);
  assert.ok(tension > low.ties.get('hold-beam-1')!);
  assert.equal(result.pieces.get('beam-1'), tension);
  assert.deepEqual(result, testBuild(RAPIER, bp, yard));
  assert.deepEqual(bp, before);
});

test('bracing the same iron posts brings their sway and joint loads back into the steady band', () => {
  const bp = hang(posts('iron'), 0);
  const braces = snapBraces(bp.pieces[0], bp.pieces[1], bp, yard);
  const braced = place(braces, yard, 'iron')(bp);
  const result = testBuild(RAPIER, braced, yard);
  const swing = result.swings!.get('beam-1')!;
  assert.equal(swing.state, 'held');
  assert.ok(swing.drift > 0 && swing.drift < 0.18);
  assert.ok(result.ties.get('f-1')! < 0.3);
  assert.equal(result.slipped.size, 0);
});

test('separate swings report independent outcomes, including a stone already free to swing at the start', () => {
  const frame = plan(
    yard,
    [
      ['post', -6.5, 2.5],
      ['post', -2, 2.5],
      ['post', 2, 2.5],
      ['post', 6.5, 2.5],
    ],
    null,
  );
  for (const p of frame.pieces.slice(0, 2)) Object.assign(p, { tree: true, y: 2.4 });
  const bp = hang(hang(frame, 0, 'plank-1', 'plank'), 2, 'stone-1', 'stone');
  bp.fastenings = bp.fastenings.filter((f) => f.a !== 'stone-1');
  const result = testBuild(RAPIER, bp, yard);
  assert.equal(result.swings!.size, 2);
  assert.equal(result.swings!.get('plank-1')!.state, 'held');
  assert.ok(result.swings!.get('plank-1')!.drift < 0.001);
  assert.ok(!result.slipped.has('plank-1'));
  assert.equal(result.swings!.get('stone-1')!.state, 'failed');
  assert.equal(result.swings!.get('stone-1')!.early, undefined);
  assert.ok(result.slipped.has('post-3'));
});
