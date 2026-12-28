import assert from 'node:assert/strict';
import test from 'node:test';
import { RAPIER } from './lab.ts';
import { blank, designPlan, stock } from '../src/game/designer.ts';
import { trialRun } from '../src/game/designerTest.ts';
import { newRecording, isFailure } from '../src/game/recording.ts';
import { stressFailure } from '../src/game/stressRead.ts';
import { previewTrap } from '../src/game/trapPlans.ts';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { Simulation } from '../src/sim/sim.ts';
import { withGear } from '../src/sim/fittings.ts';
import type { Blueprint, Scenario } from '../src/sim/model.ts';

// A braced post, a short cap and an overhanging arm. The pressure plate
// opens the upper chain, dropping the spiked bar and its two lower chains.
function crane(width: number) {
  const bp = blank();
  const ring = withGear(stock(bp, 'plank'), 'ring');
  bp.pieces.push(
    { ...stock(bp, 'post', 0, 4.8), y: 2.4 },
    { ...stock(bp, 'brace', 90), y: .975807, z: 1.175808 },
    { id: 'post-2', kind: 'post', x: 0, y: 5.2, z: 0, yaw: 0, cut: [.4, .8, .4] },
    { ...stock(bp, 'merlon', 270), y: 5.2, z: 1.2, cut: [2, .4, .3] },
    { ...ring, y: 2.8, z: 2.07 },
    { ...stock(bp, 'sawn'), y: 2, z: 2.07, cut: [4, width, width], spikes: 4 },
  );
  const plate = stock(bp, 'plate');
  plate.gear!.cords = [{ to: 'upper', line: true }];
  bp.pieces.push({ ...plate, y: .045, z: 3 });
  for (const [a, b] of [['post-1', 'ground'], ['brace-1', 'ground'], ['brace-1', 'post-1'],
    ['post-2', 'post-1'], ['merlon-1', 'post-2']])
    bp.fastenings.push({ id: 'tie-' + bp.fastenings.length, a, b, kind: 'iron' });
  bp.fastenings.push({ id: 'upper', a: 'merlon-1', b: ring.id, kind: 'rope',
    cable: { material: 'chain', a: [.87, -.2, 0], b: [0, 0, 0] } });
  for (const x of [-1.65, 1.65]) bp.fastenings.push({ id: x < 0 ? 'left' : 'right', a: 'beam-1', b: ring.id, kind: 'rope',
    cable: { material: 'chain', a: [x, width / 2, 0], b: [0, 0, 0] } });
  return bp;
}

function placed(draft: Blueprint, yaw: number) {
  const state = { ...newSurvival('normal', 5), wave: 4, credits: 10000 };
  const sc = survivalScenario(state);
  const plan = JSON.parse(JSON.stringify(designPlan(draft, 'Spike bar')));
  const result = previewTrap(plan, { x: 2, z: -2, yaw }, state.blueprint, sc);
  assert.equal(result.error, null);
  return { bp: result.next, sc: { ...sc, groups: [], engines: [], repel: false } };
}

function observe({ bp, sc }: { bp: Blueprint; sc: Scenario }) {
  const sim = new Simulation(RAPIER, bp, sc);
  const rec = newRecording(1, bp, sc);
  let peak = 0;
  try {
    const arm = sim.body('merlon-1')!;
    for (let i = 0; i < 180; i++) {
      sim.step();
      peak = Math.max(peak, arm.load);
      rec.events.push(...sim.drain().events);
      if (rec.events.some(e => isFailure(e) && e.type !== 'shift')) break;
    }
    return { peak, failure: stressFailure(rec, 'beam-1').event };
  } finally { sim.free(); }
}

test('turning a chained trap in Survival preserves the bench load and the actual breaking point', () => {
  for (const width of [.24, .44]) {
    const draft = crane(width);
    const control = observe(trialRun(draft, [0, 0]));
    assert.equal(control.failure?.id, width === .44 ? 'merlon-1' : undefined);
    for (const yaw of [0, 45, 90, 135]) {
      const { peak, failure } = observe(placed(draft, yaw));
      assert.ok(Math.abs(peak - control.peak) < .005, `${yaw}° load ${peak} vs ${control.peak}`);
      assert.equal(failure?.tick, control.failure?.tick);
      assert.equal(failure?.inferred, control.failure?.inferred);
    }
  }
});

test('the stress panel distinguishes normal plate operation, unrelated damage and a broken trap', () => {
  const { bp, sc } = placed(crane(.24), 45);
  const sim = new Simulation(RAPIER, bp, sc);
  try {
    const rec = newRecording(1, bp, sc);
    sim.machines.tryPart(bp.pieces.find(p => p.gear?.kind === 'plate')!.id);
    rec.events.push(...sim.drain().events);
    const opened = rec.events.find(e => e.type === 'release');
    assert.ok(opened?.triggeredRelease);
    assert.ok(!isFailure(opened));
    assert.ok(!isFailure({ ...opened, triggeredRelease: undefined }));
    assert.equal(stressFailure(rec, null).event, undefined);
    rec.blueprint.pieces.push({ id: 'post-9', kind: 'post', x: 8, y: 1.2, z: 0, yaw: 0 });
    rec.events.push({ type: 'split', id: 'post-9', tick: 10, pos: [8, 1, 0], observed: 'Wall hit', contacts: [] });
    assert.equal(stressFailure(rec, null).event?.id, 'post-9');
    assert.equal(stressFailure(rec, 'beam-1').event, undefined);
    rec.events.push({ type: 'split', id: 'post-1', tick: 20, pos: [2, 1, -2], observed: 'Post hit', contacts: [] });
    assert.equal(stressFailure(rec, 'beam-1').event?.id, 'post-1');
  } finally { sim.free(); }
});
