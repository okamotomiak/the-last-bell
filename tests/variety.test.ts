import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ORCS, actorName, seedOf } from '../src/game/view/cast.ts';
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

test('orcs with axes and with bows come in three bodies, about as many of each, and everybody keeps his', () => {
  for (const type of ['orc', 'orcbow'] as const) {
    const all = Array.from({ length: 600 }, (_, i) => actorName(type, seedOf(`${type}-${i + 1}`)));
    for (const body of ORCS) assert.ok(all.filter(b => b === body).length > 150, `${type} ${body}`);
    assert.equal(actorName(type, 0), 'orc'); // as on the portrait
  }
  assert.equal(actorName('orc', seedOf('orc-7')), actorName('orc', seedOf('orc-7')));
});
