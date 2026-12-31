// The swivel traps taught in the Trap designer. The simulation has to do what the lesson says.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { cuttingList } from '../src/game/assembly.ts';
import { bench, blank, designPlan, join, joints, openDesign } from '../src/game/designer.ts';
import { applyTest, DesignTest, trialRun } from '../src/game/designerTest.ts';
import { newRecording } from '../src/game/recording.ts';
import { raiderFor, SWIVELS, swivelCue, swivelIds, swivelPlan, swivelStart, swivelSteps, type SwivelTrap } from '../src/game/swivels.ts';
import { validTrapPlan } from '../src/game/trapPlans.ts';
import type { Blueprint } from '../src/sim/model.ts';

function ok<T>(v: T | string): T { if (typeof v === 'string') assert.fail(v); return v; }
const open = (id: SwivelTrap) => ok(openDesign(swivelPlan(id)));
/** Runs a build against the lesson's raider, as the Test button does. */
function trial(id: SwivelTrap, draft: Blueprint, aside = 0) {
  const { start, path } = raiderFor(id), { bp, sc } = trialRun(draft, [0, 0]), x = start[0] + aside;
  const run = new DesignTest(RAPIER, bp, [x, start[1], start[2]], 'scout', sc, true, path.map(([, y, z]) => [x, y, z])), rec = newRecording(1, bp, sc);
  try {
    for (let i = 0; i < 480; i += 6) applyTest(rec, run.advance(6));
    return { rec, held: SWIVELS[id].swivels.length === run.sim.links.filter((l) => l.pivot).length, cue: (tick: number) => swivelCue(id, draft, { film: { rec, tick } }) };
  } finally { run.free(); }
}

for (const id of swivelIds) {
  test(`${SWIVELS[id].name}: the steps build the trap, and the coach asks for each one in turn`, () => {
    assert.ok(validTrapPlan(swivelPlan(id)) && validTrapPlan(designPlan(open(id), 'Mine')));
    let bp = swivelStart(id);
    const all = swivelSteps(id), seen: number[] = [];
    for (const step of all) {
      const before = structuredClone(bp), cue = swivelCue(id, bp, {});
      assert.equal(cue.focus, step.tool, cue.message);
      assert.deepEqual(bp, before);
      seen.push(cue.step);
      bp = ok(step.build(bp));
    }
    const last = swivelCue(id, bp, {});
    assert.deepEqual([...seen, last.step], [...all.map((_, i) => i + 1), last.total]);
    assert.equal(last.focus, 'test');
    const mine = trial(id, bp);
    assert.ok(mine.cue(480).done, mine.cue(480).message);
  });
  test(`${SWIVELS[id].name}: catches the raider also when he walks a little to one side, and the swivels hold`, () => {
    for (const aside of [-.1, 0, .1]) {
      const { rec, held, cue } = trial(id, open(id), aside);
      assert.ok(held, `a swivel broke, ${aside}`);
      assert.ok(cue(480).done, `${aside}: ${cue(480).message}`);
      assert.ok(!cue(120).done, 'no credit before the trap goes off');
      // stones may burst where they land, but the trap itself stays whole and keeps its feet
      assert.deepEqual(rec.events.filter((e) => ['split', 'fracture', 'release'].includes(e.type) && !e.id?.startsWith('stone')).map((e) => `${e.type} ${e.id} ${e.other ?? ''} ${aside}`), []);
    }
  });
}

test('alone: the coach tells a wrong joint, missing limits and a short rope apart', () => {
  const say = (id: SwivelTrap, bp: Blueprint) => swivelCue(id, bp, {}).message;
  const start = swivelStart('sweep'), spot = joints(start).find((j) => j.b !== 'ground')!;
  assert.match(say('sweep', ok(join(start, spot, 'iron'))), /again, until it says Swivel Joint/);
  assert.match(say('sweep', ok(join(start, spot, 'pin'))), /X and Y to 0° and Z to 180°/);
  const done = open('sweep'), short = { ...done, fastenings: done.fastenings.map((f) => (f.rig ? { ...f, rig: { ...f.rig, payout: .5 } } : f)) };
  assert.match(say('sweep', short), /Let out to 3 m/);
  const tray = open('tray'), stiff = { ...tray, fastenings: tray.fastenings.map((f) => (f.pivot ? { ...f, stops: { axes: [5, 5, 5] as [number, number, number] } } : f)) };
  assert.match(say('tray', stiff), /turn Free rotation on/);
  assert.match(say('tray', blank()), /Undo/);
});

test('building a saved plan step by step keeps its swivels and their limits', () => {
  for (const id of swivelIds) {
    const plan = swivelPlan(id);
    let bp = blank();
    for (const step of cuttingList(plan)) bp = ok(step.build(bp));
    const pins = (b: { fastenings: Blueprint['fastenings'] }) => b.fastenings.filter((f) => f.pivot).map((f) => [[f.a, f.b].sort().join(), f.stops]).sort();
    assert.deepEqual(pins(bp), pins(plan));
  }
});
