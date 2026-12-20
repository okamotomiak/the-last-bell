import test from 'node:test';
import assert from 'node:assert/strict';
import { deadfallRig } from '../src/game/deadfalls.ts';
import {
  WALL, attached, cycleFastening, dragged, ghosts, movePiece, nudged, place, removePiece, spotFor, turned,
  type Brush,
} from '../src/game/editing.ts';
import { extractTrap, previewTrap } from '../src/game/trapPlans.ts';
import { deadfallTrigger } from '../src/sim/deadfall.ts';
import { plan } from '../src/sim/layout.ts';
import { cost, parseBlueprint, sizeOf, suspensionError, type Deadfall } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';

const yard = SCENARIOS.sandbox, empty = plan(yard, []);
const aim = { x: -3, y: 0, z: 0, id: null, n: [0, 1, 0] as [number, number, number] };
function kit(deadfall: Deadfall, stones?: number, yaw = 0) {
  const brush: Brush = {
    tool: 'logroll', wall: { ...WALL, deadfall, stones }, fastenWith: 'iron', roll: null, lift: 0, yaw,
  };
  const pos = spotFor(brush, aim, empty, yard);
  return ghosts(brush, pos, pos, empty, yard);
}

for (const kind of ['grate', 'chute'] as const) {
  test(kind + ' brush builds two full posts, a wire-held deck and individually priced loose stones', () => {
    for (const count of [1, 2, 3, 4]) {
      const g = kit(kind, count, 45);
      assert.equal(g.length, 3 + count);
      assert.equal(g[0].error, null);
      const bp = place(g, yard, 'iron')(empty);
      const [left, right, deck, ...stones] = bp.pieces;
      assert.equal(left.postHeight, 4.8);
      assert.equal(right.postHeight, 4.8);
      assert.ok(!left.tree && !right.tree);
      assert.ok(Math.abs(Math.hypot(left.x - right.x, left.z - right.z) - 3.4) < 0.002);
      assert.deepEqual(deck.sling, { left: left.id, right: right.id, deadfall: kind });
      assert.equal(stones.length, count);
      for (const p of stones) {
        assert.equal(p.cargo, deck.id);
        assert.deepEqual(sizeOf(p), [0.54, 0.54, 0.54]);
      }
      assert.equal(bp.fastenings.length, 3);
      assert.equal(bp.fastenings.filter(f => f.kind === 'iron' && f.b === 'ground').length, 2);
      assert.deepEqual(bp.fastenings.find(f => f.a === deck.id)?.rig,
        { mode: 'wire', threshold: 150, ...deadfallTrigger(deck) });
      const parsed = parseBlueprint(JSON.parse(JSON.stringify(bp)), SCENARIOS);
      assert.equal(cost(parsed), cost(bp));
      assert.equal(parsed.pieces.filter(p => p.cargo === deck.id).length, count);
      assert.equal(parsed.pieces[2].sling?.deadfall, kind);
    }
  });

  test(kind + ' fits existing posts, faces the selected direction and rejects unavailable or occupied posts', () => {
    const bp = plan(yard, [['post', -1.7, 0], ['post', 1.7, 0]], 'iron');
    const [left, right] = bp.pieces;
    const g = deadfallRig(kind, right, left, bp, yard);
    assert.equal(g[0].error, null);
    assert.equal(g.length, 4);
    const next = place(g, yard, 'mortar')(bp);
    assert.equal(next.pieces.length, 6);
    assert.equal(next.pieces[2].sling?.left, right.id);
    assert.ok(next.fastenings.find(f => f.rig)!.rig!.dz < 0);
    assert.equal(next.fastenings.filter(f => f.kind === 'mortar').length, 0);
    assert.ok(deadfallRig(kind, right, left, next, yard)[0].error);
    assert.ok(deadfallRig(kind, left, left, bp, yard)[0].error);
    assert.ok(deadfallRig(kind, right, left, empty, yard)[0].error);
    assert.ok(deadfallRig(kind, right, left, bp, { ...yard, stoneSupply: 2 })[0].error);
    assert.equal(place(g, yard)(empty), empty);
  });

  test(kind + ' blueprint can be saved from any part, rotated and placed beside the original', () => {
    const original = place(kit(kind, 4), yard, 'iron')(empty);
    const saved = extractTrap(original, 'post-1', 'West pass')!;
    assert.ok(saved);
    for (const p of original.pieces) assert.deepEqual(extractTrap(original, p.id, saved.name), saved);
    const at = { x: 3, z: 0, yaw: 90 };
    const restored = JSON.parse(JSON.stringify(saved));
    const copy = previewTrap(restored, at, original, yard);
    assert.equal(copy.error, null);
    const bp = parseBlueprint(copy.next, SCENARIOS);
    assert.equal(cost(bp), cost(original) * 2);
    assert.equal(bp.pieces.filter(p => p.cargo === 'plank-1').length, 4);
    assert.equal(bp.pieces.filter(p => p.cargo === 'plank-2').length, 4);
    const deck = bp.pieces.find(p => p.id === 'plank-2')!;
    assert.deepEqual(deck.sling, { left: 'post-3', right: 'post-4', deadfall: kind });
    assert.equal(deck.yaw, 90);
    assert.deepEqual(bp.fastenings.find(f => f.a === deck.id)?.rig,
      { mode: 'wire', threshold: 150, ...deadfallTrigger(deck) });
    assert.equal(previewTrap(saved, at, original, { ...yard, stoneSupply: 7 }).next, original);
    restored.pieces[3].cargo = 'plank-2';
    assert.equal(previewTrap(restored, at, original, yard).next, original);
  });
}

test('a rack and its load cannot be dragged, nudged, tilted, mortared, or left dangling', () => {
  const bp = place(kit('chute'), yard, 'iron')(empty);
  for (const p of bp.pieces) {
    assert.equal(attached(p.id, bp), true);
    assert.equal(dragged(p.id, aim, bp, yard), null);
    assert.equal(turned(p.id, { yaw: 45 }, bp, yard), null);
    assert.equal(nudged(p.id, 0.1, 0.1, bp, yard), null);
    assert.equal(movePiece({ ...p, x: 5 }, yard)(bp), bp);
    if (p.cargo) assert.equal(cycleFastening(p.id, 'stone-2')(bp), bp);
    const removed = removePiece(p.id, yard)(bp);
    assert.equal(suspensionError(removed.pieces), null);
    assert.ok(removed.pieces.every(q => q.kind === 'post'));
    assert.equal(removed.pieces.length, p.kind === 'post' ? 1 : 2);
    assert.equal(removed.fastenings.length, removed.pieces.length);
  }
});

test('a shortage or stale preview cannot deploy only the frame or bypass yard restrictions', () => {
  const g = kit('grate', 4);
  assert.equal(place(g.slice(0, 3), yard)(empty), empty);
  assert.equal(place(g, { ...yard, stoneSupply: 3 })(empty), empty);
  assert.equal(place(g, { ...yard, allowed: yard.allowed.filter(k => k !== 'stone') })(empty), empty);
  const occupied = plan(yard, [['stone', aim.x, aim.z]]);
  assert.equal(place(g, yard)(occupied), occupied);
});
