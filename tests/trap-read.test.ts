// What a trap drops on purpose is not damage, and one that falls too soon is. Run: npm test
import assert from 'node:assert/strict';
import test from 'node:test';
import { debrief, knockedDown } from '../src/game/debrief.ts';
import { isFailure, newRecording, type Recording } from '../src/game/recording.ts';
import { firsts, marksOf, starsOf, trapEvents } from '../src/game/story.ts';
import { realBreak, trapRead } from '../src/game/trapRead.ts';
import type { Blueprint, Scenario } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { RAPIER } from './lab.ts';
import { ANSWERS, Rig } from './trial-machines.ts';

function record(bp: Blueprint, s: Scenario): Recording {
  const sim = new Simulation(RAPIER, bp, s, {}), r = newRecording(1, bp, s);
  while (!sim.ended) { sim.step(); const d = sim.drain(); for (const b of d.bodies) r.bodies[b.slot] = b; r.frames.push(...d.frames); r.events.push(...d.events); r.notes.push(...d.notes); r.shots.push(...d.shots); }
  r.result = sim.result; r.ended = true; return r;
}
/** As if every part had been placed in the yard by hand, with no workshop plan to say what belongs together. */
const byHand = (bp: Blueprint): Blueprint => ({ ...bp, pieces: bp.pieces.map(({ assembly: _, ...p }) => p) });
const s = SCENARIOS.shields, road: [number, number, number, number] = [-1.9, 2.4, 1.9, 2.4];
/** Stones on a deck over the road, as heavy as asked. */
const deck = (wire: typeof road, tall = 0.5) => {
  const r = new Rig().drop(0, 2.5, wire, 'grate', { h: 4.8, stones: 3, deck: [3.15, 0.14, 1.8], span: 1.9 }).man('guard', -1, -5).man('guard', 1, -5);
  if (tall > 0.5) for (const p of r.pieces) if (p.kind === 'stone') { p.cut = [0.9, tall, 1.2]; p.y += tall / 2 - 0.25; } return record(byHand(r.bp(s)), s);
};
const worked = deck(road), fell = deck(road, 2.2), ram = SCENARIOS.ramway, broke = record(ANSWERS.ramway().bp(ram), ram);

test('a deck that comes down on purpose is a trap at work, and so is what becomes of it', () => {
  const { runs, cause, spent } = trapRead(worked), split = worked.events.filter(e => isFailure(e) && e.type !== 'shift');
  assert(split.some(e => e.type === 'fracture'), 'the stones do break on the road');
  assert(split.every(e => cause(e) === 'spent'), 'after the wire was tripped');
  assert(worked.events.some(e => cause(e) === 'meant'));
  assert.deepEqual(runs.map(t => [t.state, t.name]), [['off', 'Deck 01']]); assert(runs[0].downed >= 3, `${runs[0].downed} stopped`);
  assert(['plank-1', 'stone-1', 'stone-2', 'stone-3'].every(id => spent.has(id)) && !spent.has('post-1'), 'the load is used up, the posts still stand for something');
  assert.equal(firsts(worked).broke, null); assert.equal(knockedDown(worked).size, 0); assert(!debrief(worked).lessons.some(l => l.key === 'early'));
  assert(trapEvents(worked).some(e => e.type === 'fracture'), 'the log keeps it, under traps'); assert(marksOf(worked).some(e => cause(e) === 'meant'));
});

test('the trap behind a blow is the one the review credits', () => {
  const { runs, whose } = trapRead(worked), raid = new Set(worked.bodies.filter(b => b?.side === 'raid').map(b => b.id)), n = new Set(worked.events.filter(e => e.type === 'down' && raid.has(e.id) && whose(e.other ?? '') === runs[0].key).map(e => e.id));
  assert.equal(n.size, runs[0].downed); assert.equal(whose('guard-1'), undefined);
});

test('a deck too heavy for itself came down too soon, and the review says so', () => {
  const { runs, cause } = trapRead(fell), d = debrief(fell), l = d.lessons.find(x => x.key === 'early');
  assert.equal(runs[0].state, 'early'); assert.equal(cause(runs[0].at!), 'early'); assert(knockedDown(fell).size > 0);
  assert(firsts(fell).broke, 'it is a real break'); assert(l, 'with a lesson of its own'); assert(l.text.length <= 130 && !/undefined|NaN/.test(l.text), l.text);
  assert(!d.lessons.some(x => /second wall/.test(x.head)), 'and no advice about a wall that was never there');
});

test('the star for losing nothing leaves out what a trap used up, and nothing else', () => {
  const whole = { ...s, goal: { type: 'whole' as const, n: 0 }, thrift: 999 }, again = (r: Recording) => record(r.blueprint, whole), third = (r: Recording) => starsOf(r).at(-1)!;
  const good = again(worked); assert.equal(third(good).got, true, third(good).text); assert.equal(good.result!.stars, 3, 'the siege and its review agree');
  const at = good.events.find(e => trapRead(good).cause(e) === 'meant')!, hit = (tick: number, id: string) => ({ ...good, events: [...good.events, { ...at, tick, id, type: 'split' as const, rope: undefined, tie: undefined }] });
  assert.equal(third(hit(at.tick - 60, 'plank-1')).got, false, 'a deck that broke before anybody tripped the wire is lost'); assert.equal(third(hit(at.tick + 60, 'post-1')).got, false, 'so is a post of the yard');
});

test('a wall drawn into the same plan as a trap stays a wall', () => {
  const { spent } = trapRead(broke), wall = [1, 2, 3, 4, 5, 6].map(n => `post-${n}`); assert.equal(new Set(broke.blueprint.pieces.map(p => p.assembly)).size, 1);
  assert(wall.every(id => !spent.has(id)), 'its posts still count'); assert(['plank-1', 'post-7', 'post-8'].every(id => spent.has(id)), 'the deck and the two posts it hung from do not');
});

test('a trap nobody walked into is neither', () => {
  const quiet = { ...worked, events: worked.events.filter(e => e.type === 'spawn') }; assert.deepEqual(trapRead(quiet).runs.map(t => [t.state, t.at]), [['idle', undefined]]);
});

test('a trap that stops a ram gets the credit, and the wreck is not damage to the castle', () => {
  const [t] = trapRead(broke).runs, mine = realBreak(broke); assert.equal(t.state, 'off'); assert.equal(t.wrecked, 1);
  assert(!broke.events.some(e => e.id.startsWith('ram-') && mine(e))); assert.equal(firsts(broke).broke, null);
});

test('without a trap nothing changes: every break counts', () => {
  const t = SCENARIOS.timber, lost = record(t.starter!, t), { runs, cause } = trapRead(lost), breaks = lost.events.filter(e => isFailure(e) && e.type !== 'shift');
  assert.deepEqual(runs, []); assert(breaks.length > 0); assert(breaks.filter(e => !/^(ram|tower|ladder|catapult)/.test(e.id)).every(e => cause(e) === 'broke'));
});
