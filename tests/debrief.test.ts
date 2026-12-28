// The advice and the numbers of the review after a siege. Run: npm test
import assert from 'node:assert/strict';
import test from 'node:test';
import { debrief, knockedDown, totals } from '../src/game/debrief.ts';
import { PAGES } from '../src/game/guide/find.ts';
import { newRecording, type Recording } from '../src/game/recording.ts';
import { isDown, whyFell } from '../src/game/story.ts';
import { plan } from '../src/sim/layout.ts';
import type { Blueprint, Scenario } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { HZ, SETTLE } from '../src/sim/tune.ts';
import { EARLY_ANSWERS } from './early.answers.ts';
import { RAPIER } from './lab.ts';

function record(bp: Blueprint, s: Scenario): Recording {
  const sim = new Simulation(RAPIER, bp, s, {}), r = newRecording(1, bp, s);
  while (!sim.ended) { sim.step(); const d = sim.drain(); for (const b of d.bodies) r.bodies[b.slot] = b; r.frames.push(...d.frames); r.events.push(...d.events); r.notes.push(...d.notes); r.aims.push(...d.aims); r.shots.push(...d.shots); r.wounds!.push(...d.wounds); r.moods!.push(...d.moods); }
  r.result = sim.result; r.ended = true; return r;
}
const s = SCENARIOS.timber, lost = record(s.starter!, s), held = record(EARLY_ANSWERS.timber.best, s);
const wave = { ...survivalScenario(newSurvival('normal', 1)), groups: [{ t: 0, count: 8, type: 'footman' as const }] };
const fought = record(plan(wave, [], 'rope', [['archer', -1, -2], ['archer', 0, -2], ['archer', 1, -2], ['guard', 0, 1]]), wave);

test('a lost siege gives a few things to change, and the first has a moment to go back to', () => {
  assert.equal(lost.result!.won, false);
  const { lessons } = debrief(lost), first = lessons[0];
  assert(lessons.length >= 1 && lessons.length <= 3, `${lessons.length} lessons`);
  assert.equal(new Set(lessons.map(l => l.key)).size, lessons.length, 'no lesson twice');
  assert(first.at && first.at.tick >= 0 && first.at.tick <= lost.result!.tick, 'the first can be shown');
  assert.deepEqual(lessons.map(l => l.weight), lessons.map(l => l.weight).sort((a, b) => b - a), 'what mattered most is first');
});

test('advice is short and never shows the names the simulation uses', () => {
  for (const r of [lost, held, fought]) for (const l of debrief(r).lessons) {
    assert(l.head.length <= 48, l.head); assert(l.text.length <= 130, l.text);
    assert.doesNotMatch(`${l.head} ${l.text}`, /undefined|NaN|\b[a-z]+-\d+\b|\b\d\d[a-z]?\b from\b/, `${l.head} ${l.text}`);
    if (l.page) assert(PAGES.some(p => p.id === l.page), `${l.page} is a page of the guide`);
  }
});

test('a clean win has nothing to change', () => {
  assert.equal(held.result!.won, true); assert.equal(held.result!.stars, 3);
  assert.deepEqual(debrief(held).lessons.filter(l => l.key === 'in' || l.key === 'bell'), []);
  assert.equal(knockedDown(held).size, 0);
});

test('credits left over after a loss are named, and none are after a siege that spent them all', () => {
  assert(debrief(lost).lessons.some(l => l.key === 'purse'), 'the starter leaves credits unspent');
  const broke = { ...lost, scenario: { ...s, budget: 0 } }; assert(!debrief(broke).lessons.some(l => l.key === 'purse'));
});

test('the charts agree with each other and with what was recorded', () => {
  for (const r of [lost, held, fought]) {
    const d = debrief(r), end = r.result!.tick, sum = (rows: { n: number }[]) => rows.reduce((a, b) => a + b.n, 0), t = totals(r);
    assert.equal(t.raid.down, r.bodies.filter(b => b?.kind === 'unit' && b.side === 'raid' && !b.animal && isDown(r, b.id, end)).length);
    assert.equal(sum(d.stoppers), t.raid.down + t.raid.fled, 'every raider stopped is on one bar');
    assert(t.raid.down + t.raid.fled <= t.raid.all && t.home.down <= t.home.all && t.castle.gone <= t.castle.all);
    assert.equal(d.battle.ticks.length, d.battle.raid.length); assert.equal(d.battle.ticks.length, d.battle.home.length);
    assert.equal(d.battle.ticks.at(-1), end); assert(d.battle.ticks[0] >= SETTLE && end - d.battle.ticks[0] > HZ);
    assert.equal(d.battle.home.at(-1), t.home.all - t.home.down, 'the line ends at the people still standing');
    assert.deepEqual(d.battle.marks.map(m => m.tick), whyFell(r).map(x => x.tick)); assert.deepEqual(d.battle.marks.map(m => m.no), d.battle.marks.map((_, i) => i + 1));
  }
});

test('the map shows the way of whoever took the bell, and everyone who fell', () => {
  const { plan: map, totals: t } = debrief(lost), [bx, , bz] = lost.scenario.bell, last = map.taker.at(-1)!;
  assert(Math.hypot(last[0] - bx, last[1] - bz) < 4, 'the way ends at the bell'); assert.deepEqual(debrief(held).plan.taker, []);
  assert.equal(map.pieces.filter(p => p.gone).length, t.castle.gone);
  const f = debrief(fought); assert.equal(f.plan.fallen.filter(x => x.raid).length, f.totals.raid.down); assert.equal(f.plan.fallen.filter(x => !x.raid).length, f.totals.home.down);
});
