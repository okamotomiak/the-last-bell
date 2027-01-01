import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reachOf, struck, tornBoard } from '../src/game/view/tornBoard.ts';
import { HOWS } from '../src/sim/tears.ts';

test('a broken end keeps to its timber, and its splinters keep their size on a block as on a board', () => {
  for (const [thick, wide] of [[.07, .17], [.14, .9], [.4, .4], [1.6, 1.5], [8, 3]]) for (const how of HOWS) for (const high of [true, false]) for (const from of [1, -1, 2, -2]) {
    const g = tornBoard({ how, high, thick, wide, boards: wide > .7 ? 4 : 1, from }), at = g.attributes.position, n = g.attributes.normal, name = `${how} ${thick} ${wide} ${high} ${from}`, spread = .55 * Math.max(.034 + .036 * Math.min(thick, wide), Math.sqrt(thick * wide / 600));
    for (const a of Object.values(g.attributes)) { assert.equal(a.count, at.count, name); assert.ok(a.array.every(Number.isFinite), name); }
    assert.ok(at.count % 3 === 0 && at.count / 3 < 20000, name);
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i) * (high ? 1 : -1); assert.ok(x <= 1.0001 && x * reachOf(how, Math.min(thick, wide)) >= -.0501, name);
      assert.ok(Math.abs(at.getY(i)) <= thick / 2 + spread && Math.abs(at.getZ(i)) <= wide / 2 + spread, name); assert.ok(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < 1e-4, name);
    }
  }
  const pieces = (t: number) => tornBoard({ how: 'bend', high: true, thick: t, wide: t, boards: 1, from: 1 }).attributes.position.count;
  assert.ok(pieces(1.5) > pieces(.3) * 4, 'a great block has many more splinters, not greater ones');
});

test('a thin board is struck on a broad side, a block on any', () => {
  assert.equal(struck(Math.PI / 2, .14, .9), 1); assert.equal(struck(3, .14, .9), -1);
  assert.equal(struck(Math.PI / 2, 1.6, 1.5), 2); assert.equal(struck(-Math.PI / 2, 1.6, 1.5), -2); assert.equal(struck(0, 1.6, 1.5), 1);
});
