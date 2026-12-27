// The pulley systems taught in the Trap designer. The simulation has to do what the lesson says.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { blank, designPlan, openDesign, room } from '../src/game/designer.ts';
import { applyTest, DesignTest } from '../src/game/designerTest.ts';
import { newRecording } from '../src/game/recording.ts';
import { addPulley, connect, removePulley, setLine } from '../src/game/ropeEditor.ts';
import { heavier, purchaseOf, TACKLES, tackleCue, tackleIds, tacklePlan, tackleStart, tackleSteps, type Tackle } from '../src/game/tackles.ts';
import { validTrapPlan } from '../src/game/trapPlans.ts';
import type { Blueprint } from '../src/sim/model.ts';

function ok<T>(v: T | string): T { if (typeof v === 'string') assert.fail(v); return v; }
const open = (id: Tackle) => ok(openDesign(tacklePlan(id)));
const ropes = (bp: Blueprint) => bp.fastenings.filter((f) => f.cable?.via);
/** Runs a build against a raider, as the Test button does. Returns the recording and how far each stone moved after the catch let go. */
function trial(bp: Blueprint, x = 0) {
  const run = new DesignTest(RAPIER, bp, [x, 0, 4.5]), rec = newRecording(1, bp, run.sc);
  const y = (id: string) => run.sim.pos(run.sim.body(id)!)[1];
  try {
    let from: number[] | undefined;
    for (let i = 0; i < 600; i += 6) {
      const step = run.advance(6);
      applyTest(rec, step);
      if (!from && step.data.events.some((e) => e.type === 'release')) from = [y('block-1'), y('block-2')];
    }
    assert.ok(from, 'the catch never let go');
    return { rec, up: y('block-1') - from[0], down: from[1] - y('block-2'), broke: rec.events.filter((e) => ['fracture', 'shatter', 'split'].includes(e.type) || (e.type === 'release' && e.other !== 'block-2')) };
  } finally {
    run.free();
  }
}

for (const id of tackleIds) {
  const t = TACKLES[id];
  test(`${t.name}: the steps build the rig, and the designer reads it as what it is`, () => {
    assert.ok(validTrapPlan(tacklePlan(id)) && validTrapPlan(designPlan(open(id), 'Mine')));
    let bp = tackleStart(id);
    const all = tackleSteps(id), seen: number[] = [];
    for (const step of all) {
      const before = structuredClone(bp), cue = tackleCue(id, bp, {});
      assert.equal(cue.focus, step.tool, cue.message);
      assert.deepEqual(bp, before);
      seen.push(cue.step);
      bp = ok(step.build(bp));
    }
    const last = tackleCue(id, bp, {});
    assert.deepEqual([...seen, last.step], [...all.map((_, i) => i + 1), last.total]);
    assert.equal(last.focus, 'test');
    assert.deepEqual(ropes(bp).map((f) => [f.a, f.b, f.cable]), ropes(open(id)).map((f) => [f.a, f.b, f.cable]));
    const read = ropes(bp).map((f) => purchaseOf(bp, f)!);
    assert.equal(read.reduce((n, r) => n * r.ratio, 1), t.ratio);
    if (read.length === 1) assert.equal(read[0].name, t.name);
  });
  test(`${t.name}: lifts ${t.ratio} to 1, wherever the raider starts, and nothing breaks`, () => {
    assert.ok(heavier(id) < t.ratio && heavier(id) > (t.ratio - 1) * 0.8);
    for (const x of [-0.8, 0, 0.6]) {
      const { rec, up, down, broke } = trial(open(id), x);
      assert.deepEqual(broke, []);
      // the small stone first takes up the 0.19 m that it sagged on its catch
      assert.ok(Math.abs((down - 0.19) / up - t.ratio) < t.ratio * 0.12, `${down} down, ${up} up`);
      const film = (tick: number) => tackleCue(id, open(id), { film: { rec, tick } });
      assert.ok(film(600).done, film(600).message);
      assert.ok(!film(120).done, 'no credit before the stone falls');
    }
  });
}

test('without the extra wheels the same stone cannot lift the load', () => {
  for (const id of ['gun', 'luff', 'twofold', 'gyn'] as const) {
    const bp = open(id), f = ropes(bp)[0], bare = connect(bp, { id: 'block-1', point: [0, 0.3, 0] }, { id: 'block-2', point: f.cable!.b });
    const whip = addPulley(addPulley({ ...bare, id: f.id }, ropes(open('whip'))[0].cable!.via!), ropes(open('whip'))[0].cable!.more![0]);
    const { up } = trial(ok(setLine(bp, room, whip)));
    assert.ok(up < 0.05, `${id} rose ${up}`);
  }
});

test('alone: any order of drawing counts, and the coach says which wheel is wrong', () => {
  const start = tackleStart('luff'), f = ropes(open('luff'))[0], [w1, w2, w3] = [f.cable!.via!, ...f.cable!.more!];
  // drawn from the small stone, so the wheels go on the other way round
  let mine = connect(start, { id: f.b, point: f.cable!.b }, { id: f.a, point: f.cable!.a });
  const say = () => tackleCue('luff', ok(setLine(start, room, mine)), {});
  assert.match(say().message, /wheel 1 on the beam/);
  for (const w of [w3, w2]) mine = addPulley(mine, w);
  assert.match(say().message, /wheel 3 on the beam/);
  assert.equal(tackleCue('luff', ok(setLine(start, room, addPulley(mine, w1))), {}).focus, 'test');
  // the second wheel on the beam as well
  const wrong = addPulley(removePulley(mine, 1), w1);
  assert.match(tackleCue('luff', ok(setLine(start, room, wrong)), {}).message, /Wheel 2 should be on the great stone/);
  assert.match(tackleCue('luff', blank(), {}).message, /Undo/);
});

test('a plain rope, a sideways rope and a rope between posts are no pulley system', () => {
  const start = tackleStart('luff'), plain = connect(start, { id: 'block-1', point: [0, 0.3, 0] }, { id: 'block-2', point: [0, 0.25, 0] });
  assert.equal(purchaseOf(start, plain), null);
  assert.equal(purchaseOf(start, addPulley(plain, { id: 'post-2', point: [0, -1.6, 0] })), null);
  assert.equal(purchaseOf(start, addPulley(connect(start, { id: 'post-1', point: [0, 0, 0] }, { id: 'post-2', point: [0, 0, 0] }), { id: 'beam-1', point: [0, -0.25, 0] })), null);
});
