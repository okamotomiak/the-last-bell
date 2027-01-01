// The Trap designer keeps the score of each test, so that builds can be compared.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { openDesign } from '../src/game/designer.ts';
import { applyTest, DesignTest, trialRun } from '../src/game/designerTest.ts';
import { newRecording } from '../src/game/recording.ts';
import { raiderFor, swivelPlan } from '../src/game/swivels.ts';
import { better, bestOf, changes, comparable, counts, finished, runKey, scoreOf, verdict, type RunScore, type TestRun } from '../src/game/testRuns.ts';
import type { Blueprint } from '../src/sim/model.ts';

const sweep = openDesign(swivelPlan('sweep')) as Blueprint;
const blunt: Blueprint = { ...sweep, fastenings: sweep.fastenings.map((f) => (f.rig ? { ...f, rig: undefined } : f)) }; // no trip line, so it never goes off
function run(draft: Blueprint, opponent: 'scout' | 'squad') {
  const { start, path } = raiderFor('sweep'), { bp, sc } = trialRun(draft, [0, 0]);
  const sim = new DesignTest(RAPIER, bp, start, opponent, sc, true, path), rec = newRecording(1, bp, sc);
  try {
    for (let i = 0; i < 480; i += 6) applyTest(rec, sim.advance(6));
    return { rec, down: sim.sim.units.list.filter((u) => u.side === 'raid' && u.state === 'down').length, all: sim.sim.units.list.length };
  } finally { sim.free(); }
}
const score = (more: Partial<RunScore> = {}): RunScore => ({ raiders: 8, out: 0, hurt: 0, knocked: 0, wounds: 0, ran: 30, ...more });
const entry = (n: number, more: Partial<RunScore> = {}, key = 'a'): TestRun => ({ n, opponent: 'squad', key, bp: sweep, score: score(more) });

test('the score agrees with what the test did to a squad, and a trap that never goes off scores nothing', () => {
  const { rec, down, all } = run(sweep, 'squad'), s = scoreOf(rec, 480);
  assert.equal(s.raiders, all);
  assert.equal(s.out, down);
  assert.ok(s.out > 0 && s.first! > 1 && s.first! < 8, JSON.stringify(s));
  assert.ok(s.out + s.hurt + s.knocked <= s.raiders, 'nobody counts twice');
  const early = scoreOf(rec, 90);
  assert.equal(early.out + early.hurt + early.wounds, 0);
  const none = scoreOf(run(blunt, 'squad').rec, 480);
  assert.equal(none.out, 0);
  assert.ok(better(s, none) > 0);
});

test('defeats count first, then the wounded, the knocked down and single wounds', () => {
  assert.ok(better(score({ out: 1 }), score({ hurt: 5, wounds: 9 })) > 0);
  assert.ok(better(score({ hurt: 1 }), score({ knocked: 6 })) > 0);
  assert.ok(better(score({ hurt: 1, wounds: 4 }), score({ hurt: 1, wounds: 3 })) > 0);
  assert.equal(better(score(), score()), 0);
  assert.equal(bestOf([entry(1, { out: 1 }), entry(2, { out: 3 }), entry(3, { out: 3 })])!.n, 2);
  assert.equal(bestOf([]), undefined);
});

test('the verdict says what changed, and a running test is never called worse', () => {
  assert.deepEqual(verdict(score({ out: 4 }), entry(1, { out: 2 })), { mood: 'better', text: 'Better than run 1: 2 more out of the fight.' });
  assert.deepEqual(verdict(score({ hurt: 1 }), entry(2, { hurt: 2 })), { mood: 'worse', text: 'Worse than run 2: 1 fewer hurt.' });
  assert.equal(verdict(score(), entry(2, { hurt: 2 }), true).mood, 'same');
  assert.equal(verdict(score({ out: 1 }), entry(2, { hurt: 2 }), true).mood, 'better');
});

test('only runs with the same enemy, start, path and wind are compared', () => {
  const key = runKey('squad', [0, 0, 4.5], [[0, 0, -6]], [0, 0]);
  for (const other of [runKey('troll', [0, 0, 4.5], [[0, 0, -6]], [0, 0]), runKey('squad', [1, 0, 4.5], [[0, 0, -6]], [0, 0]), runKey('squad', [0, 0, 4.5], [], [0, 0]), runKey('squad', [0, 0, 4.5], [[0, 0, -6]], [6, 0])]) assert.notEqual(key, other);
  assert.deepEqual(comparable([entry(1), entry(2, {}, 'b'), entry(3)], 'a').map((r) => r.n), [1, 3]);
});

test('a test stopped at once is not kept, and the changes in a build are counted', () => {
  assert.ok(!counts(score({ ran: 1 })) && !counts(score({ raiders: 0 })) && counts(score({ ran: 1, hurt: 1 })) && counts(score({ ran: 5 })));
  assert.ok(finished(score()) && !finished(score({ ran: 8 })));
  assert.equal(changes(sweep, sweep), 'Same build');
  assert.equal(changes(sweep, structuredClone(sweep)), 'Same build');
  assert.equal(changes(sweep, blunt), '1 rope changed');
  const moved = { ...sweep, pieces: sweep.pieces.slice(1).map((p, i) => (i ? p : { ...p, x: p.x + 1 })) };
  assert.equal(changes(sweep, moved), '1 part removed, 1 part changed');
});
