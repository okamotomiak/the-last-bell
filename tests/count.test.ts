import test from 'node:test';
import assert from 'node:assert/strict';
import { stepped, typed } from '../src/game/count.ts';

test('− and + take one or five, and stop at none and at the most', () => {
  assert.deepEqual([stepped(8, -1, 40), stepped(8, 1, 40), stepped(8, -1, 40, 5), stepped(8, 1, 40, 5)], [7, 9, 3, 13]);
  assert.deepEqual([stepped(3, -1, 40, 5), stepped(38, 1, 40, 5)], [0, 40]);
});
test('a typed number is kept within what there can be, and nonsense changes nothing', () => {
  assert.deepEqual(['12', ' 7 ', '0', '999', '', 'abc', '-3', '2.5'].map(t => typed(t, 8, 40)), [12, 7, 0, 40, 8, 8, 8, 8]);
});
