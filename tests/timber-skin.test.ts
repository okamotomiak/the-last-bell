import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TIMBER } from '../src/game/view/timberSkin.ts';

test('timber stays inside the body the battle knows, at any length, and its nails and edges do not stretch', () => {
  for (const [name, shape] of Object.entries(TIMBER)) {
    const g = shape(), at = g.attributes.position, off = g.attributes.aOff, n = g.attributes.normal, round = /post|beam|brace|roller|log/.test(name);
    for (const a of Object.values(g.attributes)) { assert.equal(a.count, at.count, name); assert.ok(a.array.every(Number.isFinite), name); }
    assert.ok(Math.max(...g.index!.array) < at.count, name);
    for (let i = 0; i < at.count; i++) {
      assert.ok(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < 1e-5, name);
      assert.ok(Math.abs(at.getY(i)) <= .5001 && Math.max(Math.abs(at.getX(i)), Math.abs(at.getZ(i))) <= (round ? 1.0001 : .5001), name);
      for (const half of [.2, 1.25, 2.4]) // along the grain, whatever the length
        if (round) assert.ok(Math.abs(at.getY(i) * 2 * half + off.getY(i)) <= half + 1e-6, name);
      if (name === 'body_deck') assert.ok(at.getX(i) * 2.5 + off.getX(i) <= 1.2501 && at.getY(i) * .14 + off.getY(i) <= .07 + .008, name);
    }
  }
});
