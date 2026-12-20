import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { LESSONS, lessonCue, type Lesson } from '../src/game/trapLessons.ts';
import { bench, blank, locate, setPart, stock, linkWire, scoutError, type Stock } from '../src/game/designer.ts';
import { applyTest, DesignTest } from '../src/game/designerTest.ts';
import { newRecording } from '../src/game/recording.ts';
import { connect, rehang, setLine } from '../src/game/ropeEditor.ts';
import { drawingSpace, viewpoint, type Viewpoint } from '../src/game/ui/designerSpace.ts';
import type { Blueprint, Piece, V3 } from '../src/sim/model.ts';

function ok(v: Blueprint | string) {
  if (typeof v === 'string') assert.fail(v);
  return v;
}
const state = {
  view: 'Front',
  tool: 'select',
  plane: 0,
  snap: true,
  brush: { postHeight: 3.6, yaw: 0, foot: true },
  scout: [0, 0, 4.5] as V3,
  withScout: true,
};

// Expected inputs are independent of the guide. Pick the same knots on
// screen that the pointer uses; never use a lesson target as test data.
for (const kind of Object.keys(LESSONS) as Lesson[])
  test('actual recording completes ' + kind + ' and rewinding removes credit', (t) => {
    let bp = blank();
    const steps = new Set<number>();
    const watch = () => {
      const before = structuredClone(bp),
        cue = lessonCue(kind, bp, state);
      steps.add(cue.step);
      assert.deepEqual(bp, before, 'the guide may not build for the player');
      return cue;
    };
    const lift = kind === 'pulley',
      swing = kind === 'swing',
      width = lift ? 1.75 : 1.5;
    const part = (k: Stock, x: number, y: number, z = 0) => {
      assert.equal(watch().focus, k);
      const p = locate(bp, stock(bp, k, 0, lift ? 4.8 : 3.6), [x, y, z], true, k === 'post');
      bp = ok(setPart(bp, p));
      return p;
    };
    const eye = (view: Viewpoint, where: V3) => {
      const space = drawingSpace(1060, 665, viewpoint(view));
      const q = space.knot(space.screen(where), bp.pieces, true);
      assert.ok(q);
      return q;
    };
    function tie(view: Viewpoint, a: V3, b: V3) {
      watch();
      const f = connect(bp, eye(view, a), eye(view, b));
      bp = ok(setLine(bp, bench, f));
      return f;
    }
    for (const x of [-width, width]) part('post', x, 1);
    if (lift || swing) part('post', 0, 1, lift ? -1.5 : -3);
    const load = part(lift || swing ? 'beam' : 'plank', 0, lift ? 0.5 : 2.25, swing ? -1.5 : 0);
    if (lift) part('stone', 0, 3.25, -1);
    else if (!swing) for (const x of [-0.5, 0.5]) part('stone', x, 2.7);
    const lines = [];
    for (const sign of [-1, 1]) {
      const a: V3 = [sign * width, lift ? 4.608 : 3.456, 0];
      const f = tie('Front', lift ? [sign * 0.414, 3.25, -1] : a, [sign * 1.15, load.y, load.z]);
      if (lift) {
        assert.equal(lessonCue(kind, bp, { ...state, selected: f.id }).focus, 'pulley');
        watch();
        bp = ok(setLine(bp, bench, rehang(bp, f, 'via', eye('Front', a))));
      }
      lines.push(f);
    }
    if (lift || swing)
      lines.push(tie('Side', lift ? [0, 4.608, -1.5] : [0, 1.8, -3], lift ? [0, 3.25, -1] : [0, 2.25, -1.5]));
    const line = lines.at(-1)!;
    assert.equal(lessonCue(kind, bp, { ...state, selected: line.id }).focus, 'wire');
    watch();
    const a: V3 = lift ? [-3, 0, 2] : [-1, 0, 1],
      b: V3 = lift ? [3, 0, 2] : [1, 0, 1];
    bp = ok(linkWire(bp, [line], a, b));
    if (kind === 'grate') {
      watch();
      assert.equal(lessonCue(kind, bp, { ...state, selected: line.id }).focus, 'link');
      bp = ok(linkWire(bp, [lines[0]], a, b));
    }
    const last = watch();
    assert.equal(last.focus, 'test', last.message);
    assert.equal(last.step, last.total);
    assert.equal(steps.size, last.total);
    const d = new DesignTest(RAPIER, bp, state.scout);
    t.after(() => d.free());
    const rec = newRecording(1, bp, bench);
    applyTest(rec, d.advance(0));
    applyTest(rec, d.advance(360));
    const cue = (tick: number) => lessonCue(kind, bp, { ...state, film: { rec, tick } });
    const tripped = rec.events.filter((e) => e.rope === 'paid');
    assert.equal(tripped.length, kind === 'grate' ? 2 : 1);
    assert.ok(!cue(tripped[0].tick).done);
    assert.ok(cue(360).done, JSON.stringify([cue(360), rec.events.map((e) => e.observed)]));
    assert.ok(!cue(0).done);
    const frames = rec.frames;
    rec.frames = frames.filter((f) => f.tick <= tripped[0].tick);
    assert.ok(!cue(360).done, 'a trigger event alone cannot pass the lesson');
  });

test('a blocked raider start is caught both on the grid and if a loose piece falls there during settling', (t) => {
  const bp = blank();
  for (const y of [0.35, 2.5]) {
    const p: Piece = { ...stock(bp, 'block'), z: 4.5, y };
    const next = ok(setPart(bp, p));
    assert.equal(!!scoutError(next, state.scout), y === 0.35);
    const d = new DesignTest(RAPIER, next, state.scout);
    t.after(() => d.free());
    const step = d.advance(130);
    assert.equal(step.blocked, true);
    assert.match(step.message ?? '', /clear ground/);
    assert.ok(!step.data.events.some((e) => e.type === 'spawn'));
  }
});
