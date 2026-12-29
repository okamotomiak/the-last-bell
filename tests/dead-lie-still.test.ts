// To the engine the dead are round. They used to roll on over level ground for seconds after they had fallen, some of them for metres.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { frameAt, indexOf, newRecording, pose, POSE } from '../src/game/recording.ts';
import { Simulation } from '../src/sim/sim.ts';
import { RAPIER } from './lab.ts';

test('whoever lies dead on level ground stays where he is', () => {
  const { bp, scenario } = JSON.parse(readFileSync(new URL('./duel-yard.json', import.meta.url), 'utf8')), seed = 4242, units = [-1, 0, 1, 2].map(i => ({ id: `guard-${i + 2}`, kind: 'guard', x: i * 1.5, y: 0, z: -3, yaw: 0 }));
  const b = { ...bp, seed, units }, sc = { ...scenario, seed, groups: [{ t: 0, count: 6, type: 'footman' }, { t: 4, count: 3, type: 'warg' }, { t: 6, count: 4, type: 'orc' }] }, sim = new Simulation(RAPIER, b, sc, {});
  for (let i = 0; i < 2600 && !sim.ended; i++) sim.step(); const r = Object.assign(newRecording(1, b, sc), sim.drain()); sim.free();
  const ix = indexOf(r), P = new Float32Array(POSE), end = r.frames[r.frames.length - 1].tick; let seen = 0;
  for (const m of r.bodies) { const down = m && m.kind === 'unit' ? ix.down.get(m.id) : undefined; if (down === undefined || down === null || end - down < 280) continue;
    const at = (n: number) => { pose(r, m.slot, down + n, frameAt(r, down + n), P); return { x: P[0], y: P[1], z: P[2], up: Math.abs(1 - 2 * (P[3] ** 2 + P[5] ** 2)) }; }; let n = 12; while (n < 200 && at(n).up > .1) n += 3; if (n >= 200) continue;
    const a = at(n + 20), e = at(280); if (Math.abs(a.y - e.y) > .1) continue; seen++; const by = Math.hypot(a.x - e.x, a.z - e.z); assert.ok(by < .35, `${m.id} lies from ${n} ticks on and still goes ${by.toFixed(2)} m`); }
  assert.ok(seen >= 5, `only ${seen} dead to look at`);
});
