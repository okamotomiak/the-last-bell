import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER as R } from './lab.ts';
import { blank, bench, stock, setPart } from '../src/game/designer.ts';
import { DesignTest, applyTest } from '../src/game/designerTest.ts';
import { connect } from '../src/game/ropeEditor.ts';
import { frameAt, newRecording, timberAt, anchorShift } from '../src/game/recording.ts';
import { type Blueprint, type Piece, parseBlueprint, runError } from '../src/sim/model.ts';
import { bowAt } from '../src/sim/timber.ts';

function place(bp: Blueprint, p: Piece) {
  const result = setPart(bp, p);
  if (typeof result === 'string') assert.fail(result);
  return result;
}
function load(w: number) {
  let bp = blank();
  for (const x of [-2.25, 2.25])
    bp = place(bp, { ...stock(bp, 'post'), x, y: 1.75, postHeight: undefined, cut: [0.42, 3.5, 0.42] });
  const beam: Piece = { ...stock(bp, 'sawn'), y: 3.625, cut: [5, 0.25, 0.3] };
  bp = place(bp, beam);
  const stone: Piece = { ...stock(bp, 'stone'), y: 1.6, cut: [w, w, w] };
  bp = place(bp, stone);
  const line = connect(bp, { id: beam.id, point: [0, 0, 0] }, { id: stone.id, point: [0, 0, 0] });
  line.cable!.material = 'chain';
  bp.fastenings.push(line);
  assert.equal(runError(bp, bench), null);
  return bp;
}
test('a light stone follows the live chain joint and the beam springs past straight after release', (t) => {
  const bp = load(0.5),
    d = new DesignTest(R, bp),
    r = newRecording(1, bp, bench);
  t.after(() => d.free());
  applyTest(r, d.advance(96));
  const beam = d.sim.body('beam-1')!,
    stone = d.sim.body('stone-1')!;
  const at = (tick: number) => timberAt(r, beam.slot, tick, frameAt(r, tick))?.[1] ?? 0;
  const sag = at(96);
  assert.ok(sag < -0.09 && sag > -0.15);
  assert.ok(Math.abs(d.sim.pos(stone)[1] - 1.6 - sag) < 0.01);
  assert.equal(at(0), 0);
  assert.equal(anchorShift(r, beam.slot, 96, frameAt(r, 96), [0, 0, 0])![1], sag);
  assert.equal(bowAt(0.45), 0);
  applyTest(r, d.advance(110, { kind: 'rope', id: 'line-3' }));
  assert.ok(at(119) > 0);
  assert.ok(Math.abs(at(205)) < 0.001);
  assert.equal(at(96), sag);
  assert.equal(beam.timber?.crack ?? 0, 0);
  assert.equal(bp.pieces.find((p) => p.id === beam.id)?.warp, undefined);
});
test('a heavier load checks the grain and leaves a permanent set on the survivor, including save and reload', (t) => {
  const bp = load(0.61),
    d = new DesignTest(R, bp);
  t.after(() => d.free());
  const out = d.advance(96);
  const b = d.sim.body('beam-1')!;
  const checks = out.data.frames.map((f) => f.bends?.[b.slot]?.[3] ?? 0);
  assert.ok(checks.some((c) => c > 0.2));
  assert.ok(checks.every((v, i) => !i || v >= checks[i - 1]));
  d.advance(100, { kind: 'rope', id: 'line-3' });
  const residual = b.timber!.bend[1];
  assert.ok(residual < -0.045 && residual > -0.11);
  const saved = { ...blank(), ...d.sim.survey() };
  const copy = parseBlueprint(JSON.parse(JSON.stringify(saved)), { [bench.id]: bench });
  const next = new DesignTest(R, copy);
  t.after(() => next.free());
  assert.ok(Math.abs(next.sim.body('beam-1')!.timber!.bend[1] - residual) < 0.001);
});
test('overload splits at the cracked centre, releases the line and separates deterministically', () => {
  function trial() {
    const d = new DesignTest(R, load(1)),
      s = d.sim;
    try {
      const slot = s.body('beam-1')!.slot;
      const { data } = d.advance(135);
      const e = data.events.find((e) => e.type === 'split' && e.id === 'beam-1');
      assert.ok(e && e.tick > 20);
      assert.ok(data.frames.some((f) => f.tick < e.tick && (f.bends?.[slot]?.[3] ?? 0) > 0.3));
      assert.equal(data.events.filter((e) => e.tie === 'line-3' && e.type === 'release').length, 1);
      assert.equal(data.bodies.find((b) => b.id === 'beam-1a')!.dims[0], 2.5);
      assert.ok(data.bodies.some((b) => b.id === 'beam-1b' && b.cut[0]));
      return data.frames.map((f) => [f.tick, f.xf, f.bends]);
    } finally {
      d.free();
    }
  }
  assert.deepEqual(trial(), trial());
});
test('narrow post bows before buckling and a solid control stays straight', (t) => {
  for (const width of [0.15, 0.65]) {
    const bp = place(blank(), { ...stock(blank(), 'post'), postHeight: undefined, cut: [width, 7.2, width], y: 3.6 });
    const d = new DesignTest(R, bp);
    t.after(() => d.free());
    const slot = d.sim.body('post-1')!.slot;
    const { data } = d.advance(100);
    const event = data.events.find((e) => e.type === 'split' && e.id === 'post-1');
    assert.equal(!!event, width === 0.15);
    assert.equal(
      data.frames.some((f) => f.tick < (event?.tick ?? 100) && Math.abs(f.bends?.[slot]?.[0] ?? 0) > 0.04),
      width === 0.15,
    );
  }
});
