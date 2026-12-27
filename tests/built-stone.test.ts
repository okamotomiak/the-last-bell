import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Kit } from '../src/game/view/shapes.ts';
import { OWN, SLAB } from '../src/game/view/field.ts';
import { S } from '../src/game/view/material.ts';

test('every built-in stone has a number of its own, also in a turned group, and keeps its sort', () => {
  const k = new Kit(), row = () => { for (let i = 0; i < 20; i++) k.box(1, .3, .5, { s: 'stone', slab: i % 2 ? 'green' : undefined, at: [i, 0, 0] }); };
  row(); k.group(0, 0, 4, 1, row); k.box(1, 1, 1, { s: 'wood', ax: 0 });
  const s = k.done().attributes.aS, seen = new Set<number>(), each = (s.count - 0) / 41;
  for (let b = 0; b < 40; b++) {
    const own = s.getY(b * each), sort = Math.floor(own / OWN);
    assert.equal(sort, b % 2 ? SLAB.green : 1); assert.ok(own - sort * OWN < 1); seen.add(own);
    for (let i = 0; i < each; i++) { assert.equal(s.getX(b * each + i), S.stone); assert.equal(s.getY(b * each + i), own); }
  }
  assert.ok(seen.size > 38); assert.equal(s.getY(s.count - 1), 0);
});
