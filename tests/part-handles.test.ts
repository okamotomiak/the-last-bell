// Blender's move, rotate and resize in the trap designer: the edits, the keys and the handles.
import assert from 'node:assert/strict';
import test from 'node:test';
import { blank, centre, designPlan, half, join, joints, openDesign } from '../src/game/designer.ts';
import { brushPart, mirror, scaleParts, spinParts } from '../src/game/workshopEdits.ts';
import { AXES, grab, handles, press, work, type Op } from '../src/game/ui/partHandles.ts';
import { drawingSpace, viewpoint, type Viewpoint, type XY } from '../src/game/ui/designerSpace.ts';
import { knotAt, railFrame, sizeOf, type Blueprint, type V3 } from '../src/sim/model.ts';
import { anglesOf, pieceQ, qmul, axisQ, rot } from '../src/sim/math.ts';
import R from '@dimforge/rapier3d-compat';
import { starterPlans } from '../src/game/starterPlans.ts';
import { DesignTest } from '../src/game/designerTest.ts';

await R.init();
const near = (a: number, b: number, e = 1e-4) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
const nearV = (a: V3, b: V3, e?: number) => a.forEach((n, i) => near(n, b[i], e));
/** 'tree' stands for the rooted anchor older plans can still hold. */
function bench(...parts: [Parameters<typeof brushPart>[1]['stock'] | 'tree', V3][]): Blueprint {
  const bp = blank();
  for (const [stock, at] of parts) {
    const p = brushPart(bp, { stock: stock === 'tree' ? 'post' : stock, yaw: 0, roll: 0, postHeight: 2.4, foot: false });
    if (stock === 'tree') { p.tree = true; delete p.postHeight; }
    [p.x, p.y, p.z] = at;
    bp.pieces.push(p);
  }
  return bp;
}
const key = (k: string, more = {}) => ({ key: k, code: /^[a-z]$/i.test(k) ? 'Key' + k.toUpperCase() : /^\d$/.test(k) ? 'Digit' + k : k, shiftKey: false, ctrlKey: false, metaKey: false, ...more });
function type(op: Op | undefined, ...keys: (string | [string, object])[]) {
  for (const k of keys) op = press(op, typeof k === 'string' ? key(k) : key(...k)) as Op;
  return op!;
}
const view = (v: Viewpoint) => ({ space: drawingSpace(800, 600, viewpoint(v)), view: v });

test('angles survive the trip through a quaternion, straight up and down too', () => {
  for (let yaw = 0; yaw < 360; yaw += 45) for (let pitch = -90; pitch <= 90; pitch += 30) for (let roll = -135; roll <= 180; roll += 45) {
    const q = pieceQ({ yaw, pitch, roll }), back = pieceQ(anglesOf(q));
    for (const v of AXES) nearV(rot(q, v), rot(back, v));
  }
  assert.deepEqual(anglesOf(pieceQ({ yaw: 270, roll: 60 })), { yaw: 270, pitch: 0, roll: 60 });
});

test('a part turns around each world axis by the right hand rule, and saves', () => {
  for (const [i, axis] of AXES.entries()) {
    const bp = bench(['sawn', [0, 3, 0]]), p = bp.pieces[0];
    const once = spinParts(bp, [p.id], axis, 30);
    assert.equal(once.reason, undefined);
    const q = qmul(axisQ(axis, Math.PI / 6), pieceQ(p));
    for (const v of AXES) nearV(rot(pieceQ(once.bp.pieces[0]), v), rot(q, v));
    nearV(centre(once.bp.pieces[0]), [0, 3, 0]);
    const then = spinParts(once.bp, [p.id], AXES[(i + 1) % 3], 50).bp;
    const saved = openDesign(designPlan(then, 'Turned'));
    if (typeof saved === 'string') assert.fail(saved);
    for (const v of AXES) nearV(rot(pieceQ(saved.pieces[0]), v), rot(pieceQ(then.pieces[0]), v));
  }
});

test('a part on the ground stays on it, and stops at the first thing in the way', () => {
  const bp = bench(['post', [0, 1.2, 0]]);
  const fell = spinParts(bp, ['post-1'], AXES[0], 90).bp.pieces[0];
  near(fell.y - half(fell)[1], 0);
  assert.ok(half(fell)[2] > 1.1, 'it lies along the depth of the bench');
  const wall = bench(['sawn', [0, 3, 0]], ['block', [0, 3, 1.1]]);
  const stopped = spinParts(wall, ['beam-1'], AXES[2], 90);
  assert.ok(stopped.reason);
  const turned = stopped.bp.pieces[0].yaw;
  assert.ok(turned > 5 && turned < 85, `${turned}`);
});

test('mechanisms only turn around the vertical and trees not at all', () => {
  const bp = bench(['bow', [0, 0.53, 0]], ['tree', [4, 2.4, 0]]);
  const [bow, tree] = bp.pieces;
  assert.match(spinParts(bp, [bow.id], AXES[0], 20).reason!, /level/);
  assert.equal(spinParts(bp, [bow.id], AXES[2], 20).bp.pieces[0].yaw, 20);
  assert.match(spinParts(bp, [tree.id], AXES[2], 20).reason!, /rooted/);
  const { space } = view('Angle');
  assert.deepEqual(handles(space, [bow], centre(bow), ['turn']).map((h) => h.axis), [2]);
  assert.deepEqual(handles(space, [tree], centre(tree), ['move', 'turn', 'size']).map((h) => h.kind + h.axis), ['move0', 'move1']);
});

test('several parts turn about their middle and keep their joints', () => {
  let bp = bench(['post', [-1, 1.2, 0]], ['post', [1, 1.2, 0]], ['sawn', [0, 2.55, 0]]);
  for (const j of joints(bp).filter((j) => j.b !== 'ground')) { const next = join(bp, j, 'iron'); if (typeof next === 'string') assert.fail(next); bp = next; }
  const ids = bp.pieces.map((p) => p.id), before = bp.fastenings.length;
  assert.equal(before, 2);
  const r = spinParts(bp, ids, AXES[2], 90);
  assert.equal(r.reason, undefined);
  assert.equal(r.bp.fastenings.length, before);
  nearV(centre(r.bp.pieces[0]), [0, 1.2, 1]);
  const back = spinParts(r.bp, ids, AXES[2], -90).bp;
  back.pieces.forEach((p, i) => nearV(centre(p), centre(bp.pieces[i])));
});

test('mirroring a part turned on every axis mirrors its corners', () => {
  const bp = bench(['sawn', [2, 3, 0]]);
  const p = spinParts(spinParts(bp, ['beam-1'], AXES[0], 35).bp, ['beam-1'], AXES[1], 25).bp;
  const m = mirror(p, ['beam-1'], 0).copy[0], a = p.pieces[0];
  const s = sizeOf(a).map((n) => n / 2) as V3;
  const there = knotAt(a, s), here = knotAt(m, [-s[0], s[1], s[2]]);
  nearV(here, [-there[0], there[1], there[2]]);
});

test('resize follows the nearest side, stays round and reports fixed parts', () => {
  const bp = bench(['post', [0, 1.2, 0]], ['tree', [4, 2.4, 0]]);
  const tall = scaleParts(bp, ['post-1'], [AXES[2]], 1.5, true).bp.pieces[0];
  near(sizeOf(tall)[1], 3.6); near(tall.y, 1.8);
  const [x, , z] = sizeOf(scaleParts(bp, ['post-1'], [AXES[1]], 2, false).bp.pieces[0]);
  assert.equal(x, z); near(x, sizeOf(bp.pieces[0])[0] * 2, 0.006);
  assert.match(scaleParts(bp, ['post-2'], undefined, 2, true).reason!, /fixed size/);
});

test('G, R and S take an axis, a second press for its own axis, and typed numbers', () => {
  assert.equal(press(undefined, key('x')), null);
  assert.equal(press(undefined, key('g', { ctrlKey: true })), null);
  const op = type(undefined, 'r', 'x', '4', '5');
  assert.deepEqual([op.kind, op.axis, op.local, op.typed], ['turn', [0], false, '45']);
  assert.equal(type(op, 'x').local, true);
  assert.equal(type(op, 'x', 'x').axis, undefined);
  assert.equal(type(op, '-').typed, '-45');
  assert.equal(type(op, '-', '-', 'Backspace').typed, '4');
  assert.deepEqual(type(undefined, 'g', ['z', { shiftKey: true }]).axis, [0, 1]);
  assert.equal(type(op, 's').kind, 'size');
  assert.equal(press(op, key('Enter')), 'set');
  assert.equal(press(op, key('Escape')), 'drop');
  assert.equal(press(op, key('z', { ctrlKey: true })), 'drop');
  assert.equal(press(op, key('Delete')), op, 'other shortcuts wait until the move is over');
});

test('typed amounts are exact and use Blender’s axes', () => {
  const bp = bench(['sawn', [0, 3, 0]]), ctx = { bp, ids: ['beam-1'], hub: [0, 3, 0] as V3, snap: true, ...view('Front') };
  const run = (...k: string[]) => work(type(undefined, ...k), undefined, ctx)!;
  nearV(centre(run('g', 'x', '1', '.', '3', '7').change.bp.pieces[0]), [1.37, 3, 0]);
  nearV(centre(run('g', 'y', '2').change.bp.pieces[0]), [0, 3, -2]);
  nearV(centre(run('g', 'z', '1', '-').change.bp.pieces[0]), [0, 2, 0]);
  assert.equal(run('r', 'z', '3', '7').change.bp.pieces[0].yaw, 37);
  assert.equal(run('s', 'x', '2').change.bp.pieces[0].cut![0], 5);
  assert.equal(run('g').change.bp, bp, 'nothing moves before the pointer does');
  assert.match(run('r', 'x', '9', '0').text, /Rotate X · 90°/);
});

test('every handle in every view follows the pointer the way it points', () => {
  for (const v of ['Front', 'Side', 'Top', 'Angle'] as const) {
    const { space } = view(v), bp = bench(['sawn', [0, 3, 0]]), p = bp.pieces[0], hub = centre(p);
    const list = handles(space, [p], hub, ['move', 'turn', 'size']);
    assert.equal(list.filter((h) => h.kind === 'move').length, v === 'Angle' ? 3 : 2, v);
    assert.equal(list.filter((h) => h.kind === 'turn').length, v === 'Angle' ? 3 : 1, v);
    for (const h of list) {
      // Rings cross each other and the arrows, so most of a ring has to answer rather than all of it.
      const spots = h.kind === 'turn' ? h.line : [h.at], got = spots.filter((pt) => grab(list, pt, 10) === h).length / spots.length;
      assert.ok(got > 0.5, `${v} ${h.kind} ${h.axis} can be picked up on ${got} of it`);
      const pull = (to: XY, snap = false) => work({ kind: h.kind, axis: [h.axis], local: h.kind === 'size', typed: '', start: h.at, handle: true }, to, { bp, ids: [p.id], hub, snap, space, view: v })!;
      const o = space.screen(hub), out = { x: h.at.x + (h.at.x - o.x) * 0.5, y: h.at.y + (h.at.y - o.y) * 0.5 };
      if (h.kind === 'move') {
        const d = centre(pull(out).change.bp.pieces[0]).map((n, i) => n - hub[i]) as V3;
        const at = space.screen([hub[0] + d[0], hub[1] + d[1], hub[2] + d[2]]);
        near(at.x - o.x, out.x - h.at.x, 1.5); near(at.y - o.y, out.y - h.at.y, 1.5);
        assert.equal(d.filter((n) => Math.abs(n) > 1e-6).length, 1, 'one axis only');
      } else if (h.kind === 'size') {
        assert.ok(sizeOf(pull(out).change.bp.pieces[0]).some((n, i) => n > sizeOf(p)[i] * 1.4), `${v} size ${h.axis}`);
      } else {
        // Drag along the ring. The point that was picked up ends under the pointer.
        const to = h.line[(h.line.length >> 1) + 3], q = pieceQ(pull(to).change.bp.pieces[0]);
        const u = AXES[(h.axis + 1) % 3], turned = rot(q, u), angle = Math.acos(turned[0] * u[0] + turned[1] * u[1] + turned[2] * u[2]) * 180 / Math.PI;
        near(angle, 22.5, 1.2);
      }
    }
  }
});

test('a part leaning on every axis stands, falls and rests in the real test yard', () => {
  let bp = bench(['stone', [0, 0.7, 0]]);
  bp = spinParts(spinParts(bp, ['stone-1'], AXES[0], 30).bp, ['stone-1'], AXES[1], 40).bp;
  assert.ok(bp.pieces[0].pitch);
  const run = new DesignTest(R, bp);
  run.advance(1);
  const q = run.sim.body('stone-1')!.rb.rotation(), want = pieceQ(bp.pieces[0]);
  near(Math.abs(q.x * want[0] + q.y * want[1] + q.z * want[2] + q.w * want[3]), 1, 0.01);
  run.advance(240);
  const at = run.sim.body('stone-1')!.rb.translation();
  assert.ok(at.y > 0.1 && at.y < 0.9, `rests at ${at.y}`);
});

test('a gate frame needs upright posts, leaning or tilting', () => {
  const plan = starterPlans().map((s) => s.plan).find((p) => p.pieces.some((q) => q.gear?.framed))!, gate = plan.pieces.find((q) => q.gear?.framed)!;
  const [post, , header] = railFrame(gate, plan.pieces);
  assert.ok(header);
  for (const bent of [post, header]) for (const turn of [{ pitch: 10 }, { roll: 10 }])
    assert.deepEqual(railFrame(gate, plan.pieces.map((q) => (q === bent ? { ...q, ...turn } : q))), []);
});
