import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { Painter } from '../src/game/view/painter.ts';
import { EngineArt, WheelTrack } from '../src/game/view/engines.ts';
import { newRecording } from '../src/game/recording.ts';
import { ANIM, QP, QQ, QS, STRIDE } from '../src/sim/tune.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { D } from './designs.ts';

test('wheels follow forward motion, steering, reverse and replay seeks', () => {
  const r = newRecording(1, D('sandbox', []), SCENARIOS.sandbox);
  r.bodies.push({ id: 'ram', kind: 'engine', type: 'ram', slot: 0, born: 0, died: Infinity,
    parent: null, dims: [2, 2, 4], cut: [false, false], frame: false });
  for (const [x, z, angle] of [[0, 0, 0], [0, 2, 0], [0, 2, Math.PI / 2], [-1, 2, Math.PI / 2]]) {
    const xf = new Int16Array(STRIDE);
    xf.set([x * QP, 0, z * QP, 0, QQ * Math.sin(angle / 2), 0, QQ * Math.cos(angle / 2)]);
    r.frames.push({ tick: 3 * r.frames.length, n: 1, xf });
  }
  const path = new WheelTrack(), art = new EngineArt(), m = new Matrix4();
  for (const [tick, distance, yaw] of [[9, 1, Math.PI / 2], [6, 2, Math.PI / 2], [1.5, 1, 0], [0, 0, 0], [9, 1, Math.PI / 2]]) {
    path.at(r, 0, tick);
    assert.ok(Math.abs(path.distance - distance) < .001 && Math.abs(path.yaw - yaw) < .001);
    for (const type of ['ram', 'catapult', 'tower'] as const) {
      for (const b of art.all) b.begin();
      art.draw(type, false, new Matrix4(), 0, 0, 0, 0, 0, undefined, path);
      const wheels = art['f'][type + 'Wheels'];
      assert.equal(wheels.n, 4);
      for (let i = 0; i < 4; i++) {
        wheels.mesh.getMatrixAt(i, m);
        const center = new Vector3().setFromMatrixPosition(m);
        const roll = (distance - center.x * yaw) / center.y;
        assert.ok(Math.abs(m.elements[6] - Math.sin(roll)) < .001);
      }
    }
  }
});

test('the beam swings on fixed-length ropes, returns to impact without snapping, and respects lost parts', () => {
  const art = new EngineArt(), m = new Matrix4(), v = new Vector3();
  let previous = .28;
  for (let i = 0; i <= 120; i++) {
    for (const b of art.all) b.begin();
    art.draw('ram', false, new Matrix4(), i / 120, 0, 0);
    art['p'].ramLog.mesh.getMatrixAt(0, m);
    v.setFromMatrixPosition(m);
    assert.ok(Math.abs(Math.hypot(v.y - 1.8, v.z) - .98) < .001);
    assert.ok(Math.abs(previous - v.z) < .05);
    previous = v.z;
  }
  assert.ok(Math.abs(previous - .28) < .001);
  for (const b of art.all) b.begin();
  art.draw('ram', false, new Matrix4(), .5, 0, 0, 0, 6);
  assert.equal(art['p'].ramLog.n, 0);
  assert.equal(art['f'].ramWheels.n, 0);
});

test('crew hands stay on the moving ram during walking frames and let go to dodge', () => {
  const r = newRecording(1, D('sandbox', []), SCENARIOS.sandbox), painter = new Painter();
  const base = { born: 0, died: Infinity, frame: false, parent: null, cut: [false, false] as [boolean, boolean] };
  r.bodies.push({ ...base, id: 'ram', kind: 'engine', type: 'ram', slot: 0, dims: [1.4, 1.9, 3.4] },
    { ...base, id: 'crew', kind: 'unit', type: 'crew', slot: 1, dims: [.34, .62, .34] });
  r.notes.push({ id: 'crew', tick: 0, state: 'push', route: null, reason: 'Pushing' },
    { id: 'crew', tick: 6, state: 'dodge', route: null, reason: 'Getting clear' });
  for (const tick of [0, 3, 6]) {
    const xf = new Int16Array(STRIDE * 2);
    xf.set([0, .95 * QP, tick * 7, 0, 0, 0, QQ]);
    xf.set([1.12 * QP, .96 * QP, tick * 7 - .2 * QP, 0, 0, 0, QQ], STRIDE);
    r.frames.push({ tick, n: 2, xf });
  }
  for (const tick of [0, 1.5, 3, 6, 0]) {
    painter.paint({ tick, time: tick / 60, dt: 1, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null });
    assert.equal(painter.people['b'].hammer.n, tick === 6 ? 1 : 0);
    if (tick === 6) continue;
    for (const hand of [0, 1]) {
      const m = new Matrix4();
      painter.people['b'].fore.mesh.getMatrixAt(hand, m);
      const grip = new Vector3(0, -.255, 0).applyMatrix4(m);
      assert.ok(Math.abs(grip.z - .32 - tick * 7 / QP) < .01);
      assert.ok(Math.abs(grip.y - 1.08) < .01);
    }
  }
});

test('unequal ladder bearers share the upper rail of a ladder on one shoulder and let go when the ladder drops', () => {
  const r = newRecording(1, D('sandbox', []), SCENARIOS.sandbox), painter = new Painter();
  const base = { born: 0, died: Infinity, frame: false, parent: null, side: 'raid' as const, cut: [false, false] as [boolean, boolean] };
  r.bodies.push({ ...base, id: 'lead', kind: 'unit', type: 'ladder', slot: 0, dims: [.25, .6, .25] },
    { ...base, id: 'ladder', kind: 'ladder', type: 'ladder', slot: 1, dims: [.55, 4.8, .1] },
    { ...base, id: 'rear', kind: 'unit', type: 'ladder', slot: 2, dims: [.34, .62, .34] });
  for (const tick of [0, 3, 6]) {
    const xf = new Int16Array(STRIDE * 3), state = tick === 6 ? 0 : ANIM.carry * QS / 2;
    xf.set([0, .87 * QP, QP, 0, 0, 0, QQ, 0, state, QS]);
    xf.set([0, (state ? 1.3 : .1) * QP, 0, QQ * Math.SQRT1_2, 0, 0, QQ * Math.SQRT1_2], STRIDE);
    xf.set([0, .98 * QP, -QP, 0, 0, 0, QQ, 0, state, QS], STRIDE * 2);
    r.frames.push({ tick, n: 3, xf });
  }
  try {
    for (const tick of [0, 1.5, 3, 6, 0]) {
      painter.paint({ tick, time: tick / 60, dt: 1, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null });
      const ladder = new Matrix4(), arm = new Matrix4();
      painter['b'].ladder.mesh.getMatrixAt(0, ladder);
      const e = ladder.elements.slice(), top = e[13] + .24 * Math.abs(e[1]), down = tick === 6;
      if (down) assert.ok(e[13] < .12);
      // On edge beside their heads, the upper rail on the shoulder.
      else assert.ok(Math.abs(e[1]) > .95 && top > 1.2 && top < 1.65, `on edge ${e[1]}, upper rail at ${top}`);
      ladder.invert();
      for (let i = 0; i < 4; i++) {
        painter.people['b'].fore.mesh.getMatrixAt(i, arm);
        const hand = new Vector3(0, -.255, 0).applyMatrix4(arm).applyMatrix4(ladder);
        // The arm under it has the upper rail, whoever is the taller. The other swings free, and both do once it is down.
        const off = Math.hypot(hand.x - .24 * Math.sign(e[1]), hand.z);
        assert.ok(down || i % 2 ? off > .15 : off < .02 && Math.abs(hand.y) < 2.4, `tick ${tick}, hand ${i}: ${hand.toArray().join()}`);
      }
    }
  } finally { for (const b of painter.batches) b.dispose(); }
});
