import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { Painter } from '../src/game/view/painter.ts';
import { newRecording, pose, POSE, frameAt } from '../src/game/recording.ts';
import { Simulation } from '../src/sim/sim.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import type { Scenario } from '../src/sim/model.ts';
import { D } from './designs.ts';
import { RAPIER } from './lab.ts';

function wall(kind: 'guard' | 'knight') {
  const bp = D('sandbox', []);
  const scenario: Scenario = { ...SCENARIOS.sandbox, terrain: [{ c: [0, 1.55, -1.25], h: [3.5, 1.55, 1.25], as: 'wall' }], groups: [], engines: [], impacts: [] };
  bp.pieces = [{ id: 'rocks-1', kind: 'rocks', x: 0, y: 3.325, z: -0.48, yaw: 0 }];
  bp.units = [{ id: kind + '-1', kind, x: -0.76, y: 3.1, z: -0.68, yaw: 0 }];
  const sim = new Simulation(RAPIER, bp, scenario, {});
  try {
    for (let i = 0; i < 235; i++) {
      if (i === 92) sim.units.recruit('footman', 0.2, 1.35).hold = 999;
      sim.step();
    }
    const r = newRecording(1, bp, scenario);
    const { bodies, frames, events, wounds } = sim.drain();
    return Object.assign(r, { bodies, frames, events, wounds });
  } finally { sim.free(); }
}

for (const kind of ['guard', 'knight'] as const) test(kind + ' lifts one real tray stone and releases it onto the recorded trajectory', () => {
  const r = wall(kind), painter = new Painter(), m = new Matrix4();
  const drop = r.events.find(e => e.type === 'drop');
  assert.ok(drop);
  const rock = r.bodies.find(b => b.id === drop.other)!;
  const moving = painter['b'].boulder, tray = painter.engines['p'].rock;
  function render(tick: number, dt = 1 / 60) {
    painter.paint({ tick, time: tick / 60, dt, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null });
    assert.equal(tray.n + moving.n, 8, 'stone count at tick ' + tick);
    if (!moving.n) return null;
    moving.mesh.getMatrixAt(0, m);
    return new Vector3().setFromMatrixPosition(m);
  }
  let previous = null;
  for (let tick = drop.tick - 68; tick <= drop.tick + 18; tick++) {
    const pos = render(tick);
    if (tick < drop.tick - 55) assert.equal(pos, null);
    if (tick >= drop.tick - 33) assert.ok(pos);
    if (pos && previous) assert.ok(pos.distanceTo(previous) < .15, 'stone jumped ' + pos.distanceTo(previous) + ' at ' + tick);
    if (pos && tick >= drop.tick - 33 && tick < drop.tick) {
      for (const i of [0, 1]) {
        painter.people['b'][kind === 'guard' ? 'fore' : 'gauntlet'].mesh.getMatrixAt(i, m);
        const palm = new Vector3(0, -.255, 0).applyMatrix4(m);
        assert.ok(palm.distanceTo(pos) < .23, 'hand lost contact at ' + tick);
      }
    }
    if (pos && tick >= drop.tick + 12) {
      const xf = new Float32Array(POSE);
      pose(r, rock.slot, tick, frameAt(r, tick), xf);
      assert.ok(pos.distanceTo(new Vector3().fromArray(xf)) < .001);
    }
    previous = pos;
  }
  assert.equal(render(90, 1), null);
  assert.ok(render(drop.tick - 12, 1));
  assert.equal(tray.n, 7);
});
