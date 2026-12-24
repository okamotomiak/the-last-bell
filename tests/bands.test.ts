// Groups of soldiers: numbers, moving between groups, saved files and laying out a front. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { MOST_BANDS, dragged, footing, joined, readBands, type Band } from '../src/game/bands.ts';

test('a soldier is in one group at a time, and a group that grows keeps its number and formation', () => {
  const drill = { shape: 'wall' as const, at: [0, 0, 0] as [number, number, number], yaw: 0 };
  const list: Band[] = [{ n: 1, ids: ['a', 'b'], drill }, { n: 2, ids: ['c', 'd'] }];
  assert.deepEqual(joined(list, ['a', 'b', 'c']), [{ n: 1, ids: ['a', 'b', 'c'], drill }, { n: 2, ids: ['d'] }]);
  assert.deepEqual(joined(list, ['b', 'd'])!.map(b => [b.n, b.ids.join('')]), [[1, 'a'], [2, 'c'], [3, 'bd']]);
  const full = Array.from({ length: MOST_BANDS }, (_, i) => ({ n: i + 1, ids: [`${i}x`, `${i}y`] })); assert.equal(joined(full, ['0x', '1x']), null);
});
test('a damaged save loses what makes no sense and keeps the rest', () => {
  assert.deepEqual(readBands('nonsense'), []); assert.deepEqual(readBands([null, { n: 0, ids: [] }, { n: 2, ids: [3] }]), []);
  assert.deepEqual(readBands([{ n: 2, ids: ['a'], drill: { shape: 'blob', at: [0, 0, 0], yaw: 0 } }, { n: 3, ids: ['b'], drill: { shape: 'line', at: [0, 0, NaN], yaw: 0 } }]), [{ n: 2, ids: ['a'] }, { n: 3, ids: ['b'] }]);
});
test('a front dragged from their left to their right looks away from them and is as long as the line', () => {
  const ids = Array.from({ length: 8 }, (_, i) => `guard-${i}`), d = dragged(ids, [4, 0, 5], [-4, 0, 5]); assert.ok(Math.abs(d.yaw) < 1e-9);
  assert.deepEqual(d.at, [0, 0, 5]); const x = footing(8, d).map(p => p[0]); assert.ok(Math.abs(Math.max(...x) - Math.min(...x) - 8) < 1.2, `${x}`);
  assert.ok(Math.abs(Math.abs(dragged(ids, [-4, 0, 5], [4, 0, 5]).yaw) - Math.PI) < 1e-9);
});
