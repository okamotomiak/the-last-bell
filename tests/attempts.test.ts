// What the Runs tab says about two runs of the same yard. Run: npm test
import assert from 'node:assert/strict';
import test from 'node:test';
import { bestOf, builtOf, changes, compare, entries, lineOf, part, sameSiege, stoppedBy, type Line, type Tally } from '../src/game/attempts.ts';
import { debrief, stopper } from '../src/game/debrief.ts';
import { newRecording, type Recording } from '../src/game/recording.ts';
import { readSiege, siegeScenario } from '../src/game/siege.ts';
import { plan } from '../src/sim/layout.ts';
import { UNIT_SPEC, cost, type Blueprint, type Scenario } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { EARLY_ANSWERS } from './early.answers.ts';
import { RAPIER } from './lab.ts';

function record(bp: Blueprint, s: Scenario, n: number): Recording {
  const sim = new Simulation(RAPIER, bp, s, {}), r = newRecording(n, bp, s);
  while (!sim.ended) { sim.step(); const d = sim.drain(); for (const b of d.bodies) r.bodies[b.slot] = b; r.frames.push(...d.frames); r.events.push(...d.events); r.notes.push(...d.notes); r.shots.push(...d.shots); }
  r.result = sim.result; r.ended = true; r.n = n; return r;
}
const wave = { ...survivalScenario(newSurvival('normal', 1)), groups: [{ t: 0, count: 8, type: 'footman' as const }] };
const few = record(plan(wave, [], 'rope', [['archer', -1, -2]]), wave, 1), more = record(plan(wave, [], 'rope', [['archer', -1.5, -2], ['archer', 0, -2], ['archer', 1, -2], ['guard', 0, 1]]), wave, 2);
const line = (n: number, t: Partial<Tally> = {}, l: Partial<Line> = {}): Line => ({ n, won: true, reason: 'The bell still stands', stars: 1, cost: 100, seconds: 60, tally: { raid: [10, 20], home: [2, 6], castle: [1, 30], by: [['archer', 10]], built: { post: 4 }, foe: 200, siege: 'a', ...t }, ...l });

test('a run keeps its kills, losses, credits and what stopped the raiders, in a few hundred bytes', () => {
  for (const r of [few, more]) {
    const l = lineOf(r), t = debrief(r).totals; assert(l.tally); assert.equal(l.n, r.n); assert.equal(l.cost, cost(r.blueprint)); assert.equal(l.won, r.result!.won);
    assert.deepEqual(l.tally.raid, [t.raid.down + t.raid.fled, 8]); assert.deepEqual(l.tally.home, [t.home.down, r.blueprint.units.length]); assert(l.tally.foe > 0);
    assert.equal(l.tally.by.reduce((n, x) => n + x[1], 0), l.tally.raid[0], 'everybody stopped was stopped by something'); assert(JSON.stringify(l).length < 1500);
    assert.deepEqual(JSON.parse(JSON.stringify(l)), l, 'it can be saved');
  }
});

test('two runs say how many more, and whether that is good', () => {
  const rows = compare(line(1), line(2, { raid: [14, 20], home: [5, 6], castle: [1, 30] }, { cost: 130 })), of = (k: string) => rows.find(x => x.key === k);
  assert.deepEqual([of('raid')!.say, of('raid')!.better], ['4 more', true]); assert.deepEqual([of('home')!.say, of('home')!.better], ['3 more', false]); assert.deepEqual([of('castle')!.say, of('castle')!.better], ['Same', null]);
  assert.deepEqual([of('cost')!.say, of('cost')!.better], ['30 more', null], 'spending more is neither good nor bad'); assert(!of('foe'), 'only the sandbox sells raiders'); assert(!of('seconds'), 'both were held to the end');
  assert.equal(compare(line(1), line(2), true).find(x => x.key === 'foe')!.say, 'Same'); assert(!compare(line(1, { castle: [0, 30] }), line(2, { castle: [0, 30] })).some(x => x.key === 'castle'), 'nothing to say about nothing');
  const time = compare(line(1, {}, { won: false, seconds: 20 }), line(2)).find(x => x.key === 'seconds')!; assert.deepEqual([time.say, time.better], ['40 s longer', true]);
});

test('against another raid nothing is called better or worse', () => {
  const a = line(1), b = line(2, { raid: [19, 40], siege: 'b' }); assert(!sameSiege(a, b)); assert(compare(a, b, true).every(x => x.better === null));
  const siege = (footman: number, ram = false) => siegeScenario(readSiege({ people: { footman }, engines: ram ? [{ type: 'ram', at: 0 }] : [] })), id = (s: Scenario) => lineOf({ ...few, scenario: s }).tally!;
  assert.equal(id(siege(12)).siege, id(siege(12)).siege); assert.notEqual(id(siege(12)).siege, id(siege(13)).siege); assert(id(siege(12, true)).foe > id(siege(12)).foe);
});

test('what stopped the raiders is set side by side, also what only one run had', () => {
  assert.deepEqual(stoppedBy(line(1, { by: [['archer', 6], ['oil', 4]] }), line(2, { by: [['guard', 9], ['archer', 2]] })), [{ key: 'guard', a: 0, b: 9 }, { key: 'archer', a: 6, b: 2 }, { key: 'oil', a: 4, b: 0 }]);
});

test('changes to the castle count pieces, ropes and people, and see what only moved', () => {
  const [a, b] = entries([lineOf(few), lineOf(more)], [few, more], more), c = changes(a, b)!; assert.deepEqual(c.parts, [{ key: 'archer', by: 2 }, { key: 'guard', by: 1 }]); assert.equal(c.moved, 1, 'the first archer stood somewhere else');
  const s = SCENARIOS.timber, bp = EARLY_ANSWERS.timber.best, r = (x: Blueprint, n: number): Recording => ({ ...few, blueprint: x, scenario: s, n }), other = { ...bp, pieces: bp.pieces.map((p, i) => i === 0 ? { ...p, x: p.x + .5 } : i === 1 ? { ...p, spikes: 4 } : p) };
  const two = entries([], [r(bp, 1), r(other, 2)], r(other, 3)), d = changes(two[0], two[1])!; assert.deepEqual(d, { parts: [], moved: 1, altered: 1 }); assert.deepEqual(changes(two[1], two[2]), { parts: [], moved: 0, altered: 0 });
  assert.equal(changes({ line: line(1) }, { line: line(2, { built: { post: 6 } }) })!.moved, null, 'without the castles nobody knows what moved'); assert.equal(Object.values(builtOf(bp)).reduce((n, x) => n + x), bp.pieces.length + bp.fastenings.length + bp.units.length);
  assert.deepEqual(['guard', 'pikeman', 'longbow', 'post', 'caltrops', 'tie:iron', 'gear:pitch'].map(k => part(k, 2).name), ['Guards', 'Pikemen', 'Longbowmen', 'Posts', 'Caltrops', 'Iron fastenings', 'Oil casks']);
  for (const k of Object.keys(UNIT_SPEC)) assert.doesNotMatch(`${part(k, 2).name} ${stopper(k).name}`, /mans\b/, k);
});

test('runs saved before any of this still open, and get their numbers while the recording is there', () => {
  const old = ({ tally: _, ...l }: Line): Line => l, log = [old(line(0, {}, { n: 7, cost: 80 })), old(lineOf(few, 8)), old(lineOf(more, 9))], recs = [{ ...few, n: 8 }, { ...more, n: 9 }], all = entries(log, recs, recs[1]);
  assert.deepEqual(all.map(x => [x.line.n, !!x.line.tally, !!x.rec]), [[7, false, false], [8, true, true], [9, true, true]]); assert.deepEqual(compare(all[0].line, all[2].line).map(x => x.key).filter(k => k !== 'seconds'), ['cost'], 'only what is known for both'); assert.equal(changes(all[0], all[2]), null); assert.deepEqual(stoppedBy(all[0].line, all[2].line), []);
  assert.equal(bestOf([{ line: line(1, {}, { stars: 2, cost: 90 }) }, { line: line(2, {}, { stars: 3, cost: 99 }) }, { line: line(3, {}, { stars: 3, cost: 95 }) }, { line: line(4, {}, { won: false, stars: 0, cost: 5 }) }])!.line.n, 3);
});
