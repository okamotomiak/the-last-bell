import assert from 'node:assert/strict';
import test from 'node:test';
import { cost, type Blueprint, type FastenKind } from '../src/sim/model.ts';
import { plan, row } from '../src/sim/layout.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { place, type Ghost } from '../src/game/editing.ts';
import { preview, purse } from '../src/game/preview.ts';
import { buy, newSurvival, survivalScenario } from '../src/sim/survival.ts';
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
      const base = cost({ ...actual, fastenings: [] });
      const count = tag.n > 1 ? `${tag.n} pieces · ` : '';
      assert.equal(tag.breakdown, `${count}${base} + ${cost(actual) - base} for ties = `);
      assert.match(tag.detail, new RegExp(`${actual.fastenings.length} ${kind} tie`));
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
test('one beam on three posts quotes all three new joints without billing the posts again', () => {
  const posts = row('post', 3, -.8, .8, -2.4);
  const bp = plan(yard, posts);
  const beam = plan(yard, [...posts, ['beam', 0, -2.4]]).pieces.at(-1)!;
  const tag = preview([{ piece: beam, error: null }], bp, yard, 'rope', false)!;
  assert.equal(tag.breakdown, '3 + 3 for ties = ');
  assert.equal(tag.price, '6 credits · 89 left');
  assert.match(tag.detail, /3 rope ties/);
});
test('invalid and cancelled previews never offer a purchase', () => {
  assert.equal(preview([], empty, yard, 'rope', false), null);
  assert.deepEqual(preview([{ error: 'Blocked' }], empty, yard, 'rope', false), { n: 0, error: 'Blocked', price: '', detail: '' });
});

test('the designer knows what is left to spend in each kind of yard', () => {
  const built = place([post(0)], yard, 'rope')(empty);
  assert.equal(purse(empty, yard), yard.budget);
  assert.equal(purse(built, yard), yard.budget! - cost(built));
  assert.equal(purse(built, { ...yard, budget: 1 }), 0, 'never below nothing');
  assert.equal(purse(built, { ...yard, budget: null }), null);
  const sv = newSurvival('normal', 1);
  assert.equal(purse(built, yard, sv), Math.floor(sv.credits));
});

test('Survival previews show whole spendable credits while purchases retain the fraction', () => {
  const sv = { ...newSurvival('normal', 1), wave: 5, credits: 109.525 };
  const site = survivalScenario(sv);
  const mason: Ghost = { unit: { id: 'mason-1', kind: 'mason', x: 2, y: 0, z: 1, yaw: 0 }, error: null };
  const tag = preview([mason], sv.blueprint, site, 'rope', false, sv)!;
  assert.equal(tag.left, 97);
  assert.equal(tag.price, '12 credits · 97 left');
  const bought = buy(sv, place([mason], site)(sv.blueprint));
  if (typeof bought === 'string') assert.fail(bought);
  assert.equal(bought.credits, 97.525);
  assert.equal(tag.left, purse(bought.blueprint, site, bought));
});
