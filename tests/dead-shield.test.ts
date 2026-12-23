// The dead at a guard's shield in a real battle, drawn with the shipped models: where their claws stop and how they stand to push.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Matrix4 } from 'three';
import { newRecording } from '../src/game/recording.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { RAPIER } from './lab.ts';
import { watch } from './over-wall.lab.ts';

test('the dead keep their claws on the near side of a shield and stand to it with a foot set well back', async () => {
  const { id, bp, scenario } = JSON.parse(readFileSync(new URL('./horde-yard.json', import.meta.url), 'utf8')), sc = scenario ?? { ...SCENARIOS[id], weather: { sky: 'day', rain: 0, wind: [2, 1] } }, sim = new Simulation(RAPIER, bp, sc, {});
  for (let i = 0; i < 460; i++) sim.step();
  const r = Object.assign(newRecording(1, bp, sc), sim.drain()); sim.free();
  let through = 0, near = 0, wide = 0, stood = 0;
  for (const who of ['zombie-1', 'zombie-8']) {
    const w = await watch(r, who), people = w.painter.people as unknown as { put(s: string, m: Matrix4, ...x: unknown[]): unknown; draw(...x: unknown[]): void; rehearsing: boolean };
    let drawn: unknown, board: Matrix4 | undefined; const { put, draw } = people;
    people.draw = function (...a) { drawn = a[25]; draw.apply(this, a); };
    people.put = function (s, m, ...x) { if (!this.rehearsing && drawn === 'guard-01' && s === 'heater') board = m.clone().invert(); return put.call(this, s, m, ...x); };
    for (let t = 250; t < 415; t++) {
      board = undefined; const d = w.see(t); if (t < 312 || !d || !board) continue;
      // Seen from the board: across it, up it, and out toward whoever stands before it.
      const local = [...d.hands, ...d.boots].map(v => v.clone().applyMatrix4(board!));
      for (const h of local.slice(0, 2)) if (Math.abs(h.x) < .22 && Math.abs(h.y) < .34 && h.z < -.03 && h.z > -.35) through++;
      near++; if (t >= 380) { stood++; wide += Math.hypot(d.boots[0].x - d.boots[1].x, d.boots[0].z - d.boots[1].z); } // by now nobody shoves them about any more
    }
  }
  if (process.env.SHOW) console.log('claws', through, 'boots apart', wide / stood, 'of', near, stood);
  assert.ok(near > 150 && through < 45, `claws are through the board ${through} times`);
  assert.ok(stood > 40 && wide / stood > .48, `their boots are ${(wide / stood).toFixed(2)} apart`);
});
