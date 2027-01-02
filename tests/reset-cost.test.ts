// The Trap designer prices the reset of a trap from what broke in its tests, as a siege would after a wave.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { openDesign } from '../src/game/designer.ts';
import { DesignTest, testLimit, trialRun } from '../src/game/designerTest.ts';
import { starterPlans } from '../src/game/starterPlans.ts';
import { raiderFor, swivelPlan } from '../src/game/swivels.ts';
import { likelyReset, losses, resetChange, resetText } from '../src/game/resetCost.ts';
import type { TestRun } from '../src/game/testRuns.ts';
import type { ResetBill } from '../src/sim/trapRestoration.ts';
import { pieceCost, type Blueprint, type V3 } from '../src/sim/model.ts';

const plan = (name: string) => openDesign(starterPlans().find((s) => s.plan.name === name)!.plan) as Blueprint;
function use(draft: Blueprint, start: V3 | undefined, path: V3[] = [], steps = 9, yard?: Parameters<typeof trialRun>[2]) {
  const { bp, sc } = trialRun(draft, [0, 0], yard), t = new DesignTest(RAPIER, bp, start, 'squad', sc, !yard, path);
  try { let reset: ResetBill | undefined, sent = 0; while (t.sim.tick < testLimit) { const r = t.advance(steps); if (r.reset) { reset = r.reset; sent++; } } const last = t.advance(0); return { reset: reset!, sent, end: last.data.frames.at(-1)! }; } finally { t.free(); }
}
const boulders = plan('Boulder deadfall'), fell = use(boulders, [0, 0, 4.5], [[0, 0, -6]]);
const entry = (n: number, bp: Blueprint, reset?: ResetBill, more: Partial<TestRun> = {}): TestRun => ({ n, opponent: 'squad', key: 'a', bp, reset, score: { raiders: 8, out: 1, hurt: 0, knocked: 0, wounds: 1, ran: 30 }, ...more });
const nothing: ResetBill = { id: 'rig-0', name: 'Trap', rigs: ['rig-0'], lost: [], ties: [], refill: [], cuts: 0, credits: 0, stock: {} };

test('boulders that break in use are on the bill, a swinging log that only swings is free', () => {
  assert.ok(fell.reset.lost.length > 0 && fell.reset.credits > 0, JSON.stringify(fell.reset));
  assert.equal(fell.reset.credits, fell.reset.lost.reduce((n, id) => n + pieceCost(boulders.pieces.find((p) => p.id === id)!), 0));
  const swing = raiderFor('sweep'), log = use(openDesign(swivelPlan('sweep')) as Blueprint, swing.start, swing.path);
  assert.equal(log.reset.credits, 0);
  assert.equal(resetText(log.reset, false), 'Free');
});

test('billing twice a second does not change what happens in the test', () => {
  assert.ok(fell.sent >= 50 && fell.sent <= 75, fell.sent + ' bills');
  const once = use(boulders, [0, 0, 4.5], [[0, 0, -6]], testLimit);
  assert.equal(once.sent, 1);
  assert.deepEqual(once.reset, fell.reset);
  assert.deepEqual(once.end.xf, fell.end.xf);
});

test('the yard around a design is never on its bill', () => {
  const { sc } = trialRun(boulders, [0, 0]), house = { ...boulders.pieces[0], id: 'post-90', x: 8, z: 5, assembly: 'rig-1' };
  const yard = use(boulders, undefined, [], 30, { bp: { ...boulders, pieces: [...boulders.pieces, house] }, sc });
  assert.deepEqual(yard.reset.rigs, ['rig-0']);
  assert.ok(!yard.reset.lost.includes('post-90'));
});

test('the lines add up to the bill, for parts, ropes, refills and cut cords alike', () => {
  const pen = plan('War dog pen'), rope = boulders.fastenings[0], all = losses({ ...fell.reset, ties: [rope.id], cuts: 2 }, boulders);
  assert.equal(all.length, fell.reset.lost.length + 2);
  assert.ok(all.every((l) => l.credits > 0 && !/\d/.test(l.name)), all.map((l) => l.name).join());
  const dog = pen.pieces.find((p) => p.gear?.kind === 'dog')!;
  assert.match(losses({ ...nothing, lost: [dog.id] }, pen)[0].name, /dog/i);
  const [feed] = losses({ ...nothing, refill: [dog.id] }, pen);
  assert.match(feed.name, /^Feed .*dog/i);
  assert.equal(feed.credits, 3);
  assert.deepEqual(feed.stock, { food: 3 });
  const sum = losses(fell.reset, boulders).reduce((n, l) => n + l.credits, 0);
  assert.equal(sum, fell.reset.credits);
});

test('the likely cost is the average of the tests of this build, and says what breaks every time', () => {
  const [a, b] = fell.reset.lost, half = { ...fell.reset, lost: [a], credits: pieceCost(boulders.pieces.find((p) => p.id === a)!), stock: { stone: 3 } };
  const q = likelyReset([entry(1, boulders, fell.reset), entry(2, boulders, half, { opponent: 'troll', key: 'b' })], structuredClone(boulders))!;
  assert.ok(b && q.runs === 2 && !q.soFar);
  assert.equal(q.credits, Math.round((fell.reset.credits + half.credits) / 2));
  assert.deepEqual(q.lines.map((l) => [l.n, l.hits]), [[1, 2], [1, 1]]);
  assert.match(resetText(q, true), /stone/);
  const other = { ...boulders, pieces: boulders.pieces.slice(1) };
  assert.equal(likelyReset([entry(1, boulders, fell.reset)], other), undefined, 'another build says nothing');
  assert.equal(likelyReset([entry(1, boulders, fell.reset, { helped: true })], boulders), undefined, 'nor does one worked by hand');
});

test('a test in which nothing has happened yet only counts while there is no other', () => {
  const short = entry(2, boulders, nothing, { score: { raiders: 8, out: 0, hurt: 0, knocked: 0, wounds: 0, ran: 5 } });
  assert.deepEqual([likelyReset([short], boulders)!.soFar, likelyReset([short], boulders)!.credits], [true, 0]);
  const q = likelyReset([entry(1, boulders, fell.reset), short], boulders)!;
  assert.deepEqual([q.soFar, q.runs, q.credits], [false, 1, fell.reset.credits]);
  const stopped = entry(3, boulders, fell.reset, { score: { ...short.score, out: 1 } });
  assert.deepEqual([likelyReset([stopped], boulders)!.soFar, likelyReset([stopped, short], boulders)!.credits, likelyReset([stopped, entry(4, boulders, nothing)], boulders)!.credits], [true, fell.reset.credits, fell.reset.credits / 2], 'a hit that cost nothing counts');
});

test('runs are compared on the price of a reset', () => {
  assert.equal(resetChange(nothing, { ...nothing, credits: 6 }), 'Costs 6 less to reset.');
  assert.equal(resetChange({ ...nothing, credits: 7.5 }, { ...nothing, credits: 6 }), 'Costs 1.5 more to reset.');
  assert.equal(resetChange(nothing, nothing), undefined);
  assert.equal(resetChange(nothing, undefined), undefined);
});
