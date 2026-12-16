import assert from 'node:assert/strict';
import test from 'node:test';
import { cost, type Blueprint, type FastenKind } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { place, type Ghost } from '../src/game/editing.ts';
import { preview } from '../src/game/preview.ts';
import { priceOf, priceText } from '../src/sim/village.ts';

const yard = SCENARIOS.timber;
const empty: Blueprint = { ...yard.starter, pieces: [], fastenings: [], units: [] };
const post = (i: number): Ghost => ({ piece: { ...yard.starter.pieces[i] }, error: null });

test('the placement preview includes the same joints and remaining credits as a real placement', () => {
  for (const kind of ['rope', 'iron'] as FastenKind[]) {
    const items = [post(0), post(1), post(2)];
    for (const row of [items.slice(0, 1), items, [...items, { error: 'Blocked' }]]) {
      const tag = preview(row, empty, yard, kind, false)!;
      const actual = place(row, yard, kind)(empty);
      assert.ok(actual.fastenings.length);
      assert.ok(tag.price.endsWith(cost(actual) + ' credits · ' + (yard.budget! - cost(actual)) + ' left'));
      assert.equal(tag.n, actual.pieces.length);
      assert.match(tag.detail, /for joints/);
    }
  }
});
test('cost of the same post changes with the fastening, including village resources', () => {
  const row = [post(0)];
  assert.match(preview(row, empty, yard, 'rope', false)!.price, /^5 credits/);
  assert.match(preview(row, empty, yard, 'iron', false)!.price, /^6 credits/);
  const village = { ...yard, village: {} as NonNullable<typeof yard.village> };
  assert.equal(preview(row, empty, village, 'iron', false)!.price, priceText(priceOf(place(row, village, 'iron')(empty))));
});
test('invalid and cancelled previews never offer a purchase', () => {
  assert.equal(preview([], empty, yard, 'rope', false), null);
  assert.deepEqual(preview([{ error: 'Blocked' }], empty, yard, 'rope', false), { n: 0, error: 'Blocked', price: '', detail: '' });
});
