import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { LESSONS, lessonFor, practiceYard, releaseLine, type Lesson } from '../src/game/trapLessons.ts';
import { extractTrap, previewTrap } from '../src/game/trapPlans.ts';
import { ropeTrial } from '../src/game/ropeTrial.ts';
import { plan } from '../src/sim/layout.ts';
import { parseBlueprint } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';

for (const type of Object.keys(LESSONS) as Lesson[]) {
  test('Trap lesson · ' + type + ' makes a playable, reusable trap with the expected motion', () => {
    const site = practiceYard();
    const { start, steps, stages } = lessonFor(type, site);
    assert.ok(stages.length <= 8);
    let bp = start;
    for (const step of steps) {
      if (!step.change) continue;
      const old = structuredClone(bp),
        next = step.change(bp);
      assert.notEqual(next, bp, step.label);
      assert.deepEqual(bp, old, 'Back retains the previous step');
      bp = next;
    }
    assert.equal(steps.at(-1)?.test, true);
    const f = releaseLine(bp)!;
    assert.ok(f.rig?.wire);
    const saved = extractTrap(bp, f.a, 'My trap')!;
    assert.ok(saved);
    assert.equal(saved.pieces.length, bp.pieces.length);
    assert.equal(saved.fastenings.length, bp.fastenings.length);
    const copy = previewTrap(saved, { x: 0, z: 0, yaw: 0 }, plan(site, []), site);
    assert.equal(copy.error, null);
    assert.doesNotThrow(() => parseBlueprint(JSON.parse(JSON.stringify(copy.next)), SCENARIOS));
    const { frames, releaseFrame } = ropeTrial(RAPIER, { bp, site, id: f.id });
    assert.ok(releaseFrame > 0);
    assert.ok(!frames[releaseFrame - 1].gone.includes(f.id));
    assert.ok(frames[releaseFrame].gone.includes(f.id));
    const pos = (n: number, id: string) => frames[n].pieces.find((p) => p.id === id)!.centre;
    if (type === 'swing') assert.ok(pos(52, 'beam-1')[2] > pos(30, 'beam-1')[2] + 2);
    if (type === 'grate') {
      assert.ok(pos(42, 'plank-1')[1] < pos(30, 'plank-1')[1] - 1);
      const rubble = frames.at(-1)!.pieces.filter((p) => p.fragment);
      for (const part of ['plank-1', 'stone-1', 'stone-2', 'stone-3']) {
        assert.ok(
          rubble.some((p) => p.fragment!.source === part && p.centre[1] < 1),
          part + ' remains visible after impact',
        );
      }
      assert.ok(!frames[releaseFrame].pieces.some((p) => p.fragment));
    }
    if (type === 'chute') {
      assert.ok(pos(52, 'stone-1')[2] > pos(30, 'stone-1')[2] + 0.8);
      assert.ok(pos(52, 'plank-1')[1] > 3);
    }
    if (type === 'pulley') {
      assert.ok(pos(52, 'stone-1')[1] < pos(30, 'stone-1')[1] - 1);
      assert.ok(pos(52, 'beam-1')[1] > pos(30, 'beam-1')[1] + 1);
    }
  });
}
