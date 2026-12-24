import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOOKS, keepLook, lookOf, plainLooks } from '../src/game/view/variety.ts';

test('a person keeps one look: same id, role and map always agree', () => {
  for (const id of ['footman-3', 'guard-17', 'villager-2', 'ladderman-9', 'odd-id']) assert.equal(lookOf(id, 'footman', 42), lookOf(id, 'footman', 42));
});

test('any twelve of a kind in a row wear twelve different looks', () => {
  for (const seed of [0, 1, 99]) for (const start of [1, 5, 30]) {
    const seen = new Set(Array.from({ length: LOOKS }, (_, i) => lookOf(`footman-${start + i}`, 'footman', seed)));
    assert.equal(seen.size, LOOKS);
  }
});

test('the map seed reshuffles who wears what', () => {
  const at = (seed: number) => Array.from({ length: 24 }, (_, i) => lookOf(`orc-${i + 1}`, 'orc', seed)).join();
  assert.ok(new Set([1, 2, 3, 4, 5].map(at)).size > 1);
});

test('named principals keep their look, and plain mode shows originals', () => {
  keepLook('captain-1');
  keepLook('guard-77', 5);
  assert.equal(lookOf('captain-1', 'captain', 7), 0);
  assert.equal(lookOf('guard-77', 'guard', 7), 5);
  plainLooks(true);
  assert.equal(lookOf('guard-77', 'guard', 7), 0);
  plainLooks(false);
});
