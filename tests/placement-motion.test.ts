import assert from 'node:assert/strict';
import test from 'node:test';
import { headTick, newRecording } from '../src/game/recording.ts';
import { Painter, unitThing } from '../src/game/view/painter.ts';
import { Simulation } from '../src/sim/sim.ts';
import { longScenario, newVillage } from '../src/sim/village.ts';
import { RAPIER } from './lab.ts';

test('Long Siege draws valid and blocked soldier previews after movement history fills, including while paused', () => {
  const { village, blueprint } = newVillage('normal', 42, 'fantasy');
  const scenario = longScenario(village);
  const sim = new Simulation(RAPIER, blueprint, scenario);
  const painter = new Painter();
  try {
    for (let i = 0; i < 60; i++) sim.step();
    const { frames, bodies } = sim.drain();
    assert.ok(frames.length >= 5);
    const rec = Object.assign(newRecording(1, blueprint, scenario), { frames, bodies });
    const tick = headTick(rec);
    for (const kind of ['archer', 'guard', 'mason', 'crossbow', 'knight'] as const) {
      for (const [dt, tone, y] of [[1, 1, 0], [1 / 60, 2, 2]] as const) {
        const ghost = unitThing({ id: kind + '-2', kind, x: 2, y, z: -2, yaw: 90 }, tone);
        painter.paint({ tick, time: tick / 60, dt, rec, still: [], ghosts: [ghost], blueprint, ties: [],
          sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null });
        let parts = 0;
        for (const { mesh } of painter.people.all) {
          const flags = mesh.geometry.getAttribute('iB');
          for (let i = 0; i < mesh.count; i++) {
            if (!flags.getX(i)) continue;
            const matrix = mesh.instanceMatrix.array.subarray(i * 16, i * 16 + 16);
            assert.ok(matrix.every(Number.isFinite), kind + ' has an invisible preview part');
            assert.equal(Math.sign(flags.getW(i)), tone === 1 ? -1 : 1);
            parts++;
          }
        }
        assert.ok(parts > 0, kind + ' preview missing');
      }
    }
  } finally {
    painter.dispose();
    sim.free();
  }
});
