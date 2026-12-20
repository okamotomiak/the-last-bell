import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import {
  LESSONS,
  lessonStart,
  lessonCue,
  practiceYard,
  worked,
  type WorkshopState,
  type Lesson,
} from '../src/game/trapLessons.ts';
import { extractTrap, previewTrap } from '../src/game/trapPlans.ts';
import { ropeTrial } from '../src/game/ropeTrial.ts';
import { plan } from '../src/sim/layout.ts';
import { parseBlueprint } from '../src/sim/model.ts';
import { ghosts, place, movePiece, WALL } from '../src/game/editing.ts';
import { connect, drawWire, setLine, rehang } from '../src/game/ropeEditor.ts';
import { deadfallRig } from '../src/game/deadfalls.ts';
import type { Fastening } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';

for (const type of Object.keys(LESSONS) as Lesson[]) {
  test('Trap lesson · ' + type + ' makes a playable, reusable trap with the expected motion', () => {
    const site = practiceYard();
    let bp = lessonStart(type, site);
    const lift = type === 'pulley',
      swing = type === 'swing';
    const wall = { ...WALL, postHeight: 4.8 };
    const state = { tool: 'post' as const, fastenWith: 'iron', wall, sel: null, pending: false };
    const bench: WorkshopState = { view: 'front', mode: 'line', testing: false, complete: false };
    const check = (w?: Partial<WorkshopState>) => lessonCue(type, site, { ...state, bp }, w && { ...bench, ...w });
    const put = (tool: 'post' | 'beam', x: number, z: number) => {
      const at = { x, z, yaw: 0, roll: 0 };
      const g = ghosts({ tool, wall, fastenWith: 'iron', yaw: 0, roll: null, lift: 0 }, at, at, bp, site);
      assert.ok(g[0].piece && !g[0].error, JSON.stringify(g));
      bp = place(g, site, 'iron')(bp);
    };
    const line = (f: Fastening) => {
      const next = setLine(bp, site, f);
      if (typeof next === 'string') throw Error(next);
      bp = next;
      return f;
    };
    if (!lift) {
      assert.equal(bp.pieces.length, 0);
      const start = bp;
      put('post', 4, 1.5);
      assert.equal(check().target, '[data-school-undo]');
      bp = start;
      assert.ok(check().zone);
      if (swing) put('post', 0, -3.25);
      put('post', -2, 1.5);
      put('post', 2, 1.5);
      assert.equal(check().target, swing ? '[data-tool="beam"]' : '[data-tool="select"]');
      if (swing) {
        put('beam', 0, -1.75);
        assert.equal(check().target, '.rope-tile');
        assert.equal(check({}).target, '[data-rig="move"]');
        const beam = bp.pieces.at(-1)!;
        bp = movePiece({ ...beam, y: beam.y + 2.75 }, site, 'iron')(bp);
      } else bp = place(deadfallRig(type, bp.pieces[0], bp.pieces[1], bp, site), site, 'iron')(bp);
    }
    const knot = (id: string, x = 0, y = 0) => ({ id, point: [x, y, 0] as [number, number, number] });
    if (lift || swing) {
      for (const sign of [-1, 1]) {
        const top = knot('post-' + ((sign < 0 ? 1 : 2) + (swing ? 1 : 0)), 0, 2.28);
        const rope = line(connect(bp, knot('beam-1', sign * 1.14), lift ? knot('stone-1', sign * 0.42) : top));
        if (lift) {
          assert.equal(check({ selected: rope.id, mode: 'edit' }).target, '[data-rig="pulley"]');
          line(rehang(bp, rope, 'via', top));
        }
      }
      line(connect(bp, knot(lift ? 'post-3' : 'post-1', 0, 2.28), knot(lift ? 'stone-1' : 'beam-1')));
    }
    const release = bp.fastenings.filter((f) => f.cable || f.rig).at(-1)!;
    const host = bp.pieces.find((p) => p.id === release.a)!;
    const f = line(drawWire(host, release, [-1.5, 0, 3], [1.5, 0, 3]));
    const selected = { selected: f.id, mode: 'edit' as const };
    assert.equal(check(selected).release, f.id, JSON.stringify(check(selected)));
    assert.ok(!check(selected).success);
    assert.ok(f.rig?.wire);
    const saved = extractTrap(bp, swing || lift ? 'beam-1' : f.a, 'My trap')!;
    assert.ok(saved);
    assert.equal(saved.pieces.length, bp.pieces.length);
    assert.equal(saved.fastenings.length, bp.fastenings.length);
    const copy = previewTrap(saved, { x: 0, z: 0, yaw: 0 }, plan(site, []), site);
    assert.equal(copy.error, null);
    assert.doesNotThrow(() => parseBlueprint(JSON.parse(JSON.stringify(copy.next)), SCENARIOS));
    const trial = ropeTrial(RAPIER, { bp, site, id: f.id });
    const { frames, releaseFrame } = trial;
    const watching = { ...selected, trial, trialId: f.id, testedBuild: bp };
    const correct = bp;
    // The test cuts a chosen line even if the player's wire misses the lane.
    // This should not count as solving the lesson.
    line(drawWire(host, f, [-2, 0, 3], [-0.7, 0, 3]));
    assert.ok(!check({ ...watching, testedBuild: bp, complete: true }).success);
    bp = correct;
    assert.ok(!check({ ...watching, testedBuild: structuredClone(bp), complete: true }).success);
    assert.ok(!check(watching).success);
    assert.ok(!check({ ...watching, complete: true, trialId: 'other' }).success);
    assert.ok(check({ ...watching, complete: true }).success, JSON.stringify(check({ ...watching, complete: true })));
    assert.ok(!worked(type, bp, f.id, { ...trial, releaseFrame: 1 }));
    assert.ok(!worked(type, bp, f.id, { ...trial, frames: frames.slice(0, releaseFrame + 1) }));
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

test('A wide grate that fails before the cut suggests less weight, then passes with a lighter load', () => {
  const site = practiceYard();
  const wall = { ...WALL, postHeight: 4.8 };
  const state = { tool: 'select' as const, fastenWith: 'iron', wall, sel: null, pending: false };
  let frame = lessonStart('grate', site);
  for (const x of [-2.25, 2.25]) {
    const at = { x, z: 1.5, yaw: 0, roll: 0 };
    frame = place(
      ghosts({ tool: 'post', wall, fastenWith: 'iron', yaw: 0, roll: null, lift: 0 }, at, at, frame, site),
      site,
      'iron',
    )(frame);
  }
  for (const count of [4, 2]) {
    const loaded = place(deadfallRig('grate', frame.pieces[0], frame.pieces[1], frame, site, count), site, 'iron')(frame);
    const line = loaded.fastenings.find((f) => f.rig)!;
    const deck = loaded.pieces.find((p) => p.id === line.a)!;
    const bp = setLine(loaded, site, drawWire(deck, line, [-1.5, 0, 3], [1.5, 0, 3]));
    if (typeof bp === 'string') throw Error(bp);
    const trial = ropeTrial(RAPIER, { bp, site, id: line.id });
    const cue = lessonCue(
      'grate',
      site,
      { ...state, bp },
      {
        mode: 'edit',
        view: 'front',
        complete: true,
        testing: false,
        selected: line.id,
        trialId: line.id,
        trial,
        testedBuild: bp,
      },
    );
    assert.equal(!!cue.success, count === 2);
    if (count === 4) assert.match(cue.text, /before the cut.*2 stones/);
  }
});
