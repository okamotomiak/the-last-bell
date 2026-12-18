import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { D, RAPIER, Simulation, man, stones, yard } from './people.lab.ts';
import { plan, row } from '../src/sim/layout.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import type { Scenario, Blueprint } from '../src/sim/model.ts';
import { frameAt, indexOf, newRecording, pose, POSE, type Recording } from '../src/game/recording.ts';
import { Painter } from '../src/game/view/painter.ts';
import { TowerCrossing } from '../src/game/view/engines.ts';
import type { Batch } from '../src/game/view/batch.ts';

function record(bp: Blueprint, sc: Scenario, ticks: number) {
  const sim = new Simulation(RAPIER, bp, sc, {});
  try {
    for (let i = 0; i < ticks && !sim.ended; i++) sim.step();
    const r = newRecording(1, bp, sc), out = sim.drain();
    for (const b of out.bodies) r.bodies[b.slot] = b;
    const { frames, events, notes, aims, shots, wounds } = out;
    Object.assign(r, { frames, events, notes, aims, shots, wounds });
    return r;
  } finally { sim.free(); }
}

function draw(p: Painter, r: Recording, tick: number) {
  p.paint({ tick, time: tick / 60, dt: 1 / 60, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [],
    sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null });
}
function matrix(batch: Batch) {
  assert.equal(batch.n, 1);
  const m = new Matrix4();
  batch.mesh.getMatrixAt(0, m);
  return m;
}

for (const type of ['catapult', 'trebuchet', 'ballista'] as const) {
  test(type + ' hands one projectile to the recording, also on replay seek', () => {
    const bolt = type === 'ballista';
    const sc: Scenario = { ...SCENARIOS.sandbox, groups: [], impacts: [], repel: false, objective: false,
      engines: [{ id: type + '-1', type, x: 0, z: 7, shots: [{ t: 5, flight: bolt ? .38 : 1.65,
        target: [0, 1, -3.7], mass: bolt ? 18 : 170 }] }] };
    const r = record(plan(sc, row('post', 6, -1.875, .75, -3.7), 'rope'), sc, 405);
    const shot = r.bodies.find(b => b.kind === (bolt ? 'bolt' : 'boulder'))!;
    assert.ok(shot);
    const p = new Painter();
    try {
      const at = (tick: number) => {
        draw(p, r, tick);
        const mounted = p.engines['p'].rock, flying = bolt ? p['b'].bolt : p['b'].boulder;
        assert.equal(mounted.n + flying.n, 1);
        return new Vector3().setFromMatrixPosition(matrix(mounted.n ? mounted : flying));
      };
      const t = shot.born, cocked = at(t - 6), end = at(t - .01), released = at(t);
      assert.ok(cocked.distanceTo(end) > .1);
      assert.ok(end.distanceTo(released) < .04, String(end.distanceTo(released)));
      const a = new Float32Array(POSE);
      assert.ok(pose(r, shot.slot, t + 8, frameAt(r, t + 8), a));
      assert.ok(at(t + 8).distanceTo(new Vector3().fromArray(a)) < .001);
      assert.ok(at(t - .01).equals(end));
      assert.ok(at(t).equals(released));
    } finally { p.dispose(); }
  });
}

test('walking ladder bearers hold the rails overhead and plant the ladder without a teleport', () => {
  const r = record(man(D('timber', stones(3), 'mortar'), 'guard', 0, -3.2),
    yard([{ t: 0, type: 'ladder', count: 2 }, { t: 0, count: 4 }]), 590);
  const p = new Painter();
  try {
    const rail = (t: number) => { draw(p, r, t); return matrix(p['b'].ladder); };
    const carry = rail(240);
    assert.ok(carry.elements[13] > 1.75);
    let prev = rail(410);
    for (let t = 411; t <= 578; t++) {
      const now = rail(t);
      const gap = new Vector3().setFromMatrixPosition(now).distanceTo(new Vector3().setFromMatrixPosition(prev));
      assert.ok(gap < .22, 'tick ' + t + ' gap ' + gap);
      prev = now;
    }
    assert.ok(rail(240).equals(carry));
  } finally { p.dispose(); }
});

test('docked ramp meets the recorded parapet and crossing feet follow its gradient', () => {
  const r = record(D('timber', stones(5)), yard([], { engines: [{ type: 'tower', id: 'tower-1', x: .5, z: 8 }] }), 1150);
  const dock = r.events.find(e => e.type === 'docked')!;
  assert.ok(dock);
  const idx = indexOf(r), crossing = new TowerCrossing(), p = new Painter(), t = dock.tick + 45;
  try {
    let previous: Vector3 | undefined;
    for (let tick = dock.tick - 24; tick <= dock.tick; tick++) {
      draw(p, r, tick);
      const end = new Vector3(0, 2.05, 0).applyMatrix4(matrix(p.engines['p'].ramp));
      if (previous) assert.ok(previous.distanceTo(end) < .16);
      previous = end;
    }
    draw(p, r, t);
    const m = matrix(p.engines['p'].ramp);
    const axis = new Vector3(0, 1, 0).applyQuaternion(new Quaternion().setFromRotationMatrix(m));
    assert.ok(axis.y < -.3);
    assert.ok(Math.abs(new Vector3(0, 2.05, 0).applyMatrix4(m).y - dock.pos[1]) < .02);
    for (const station of [0, .55, 1.4, 2.04, .55]) {
      const target = new Vector3(0, station, 0).applyMatrix4(m);
      const feet = target.clone().setY(dock.pos[1] + .04);
      assert.ok(crossing.step(r, idx, feet, t));
      assert.ok(Math.abs(feet.y - target.y - .04) < .02);
    }
  } finally { p.dispose(); }
});
