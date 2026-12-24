// The horsemen as they are drawn: how one comes off, where the lance points, how the horse goes.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { RAPIER } from './lab.ts';
import { D, yard, Simulation } from './people.lab.ts';
import { frameAt, newRecording, pose, type Recording } from '../src/game/recording.ts';
import type { Rider } from '../src/sim/saddle.ts';

const { watch } = await import('./over-wall.lab.ts');
/** One rider against a guard who does not die, killed in the saddle at tick 330. */
function shot(kind: Rider, at: number) {
  const plan = D('timber', []); plan.units = [{ id: 'guard-1', kind: 'guard', x: 0, y: 0, z: -5, yaw: 0 }]; const sc = yard([], { duration: 400, units: ['guard'] }), s = new Simulation(RAPIER, plan, sc), us = s.units;
  for (let i = 0; i < 100; i++) s.step(); us.home[0].hp = us.home[0].maxHp = 90; const u = us.recruit(kind, 0, 11); for (let i = 100; i < at; i++) s.step(); const m = us.find(u.mem.ride as string)!; us.hurt(u, 99, us.home[0].id, 'Test', 'arrow'); for (let i = 0; i < 260; i++) s.step();
  return { r: Object.assign(newRecording(1, plan, sc), s.drain()) as Recording, id: u.id, slot: u.b.slot, horse: m.b.slot };
}
test('a rider shot in the saddle goes over a flank and lies beside the horse, never through it', async () => {
  for (const at of [200, 330]) {
    const { r, id, horse } = shot('mountedArcher', at), { see } = await watch(r, id), a = new Float32Array(16); for (let t = at - 40; t < at; t++) see(t);
    for (let t = at; t < at + 100; t++) { const d = see(t)!; pose(r, horse, t, frameAt(r, t), a); const yaw = 2 * Math.atan2(a[4], a[6]), c = Math.cos(yaw), s = Math.sin(yaw);
      if (t < at + 22 || t > at + 60) continue;
      // the chest and the head are clear of the barrel by the time they are lower than its back
      for (const [what, v] of [['head', d.head], ['hips', d.hips]] as const) { const x = v.x - a[0], z = v.z - a[2], side = Math.abs(x * c - z * s), along = Math.abs(x * s + z * c); assert.ok(along > 1 || v.y > 1.3 || side > .5, `${what} ${side.toFixed(2)} m from the middle of the horse, ${v.y.toFixed(2)} up, ${t - at} ticks after the shot`); }
      if (t > at + 46) assert.ok(d.hips.y < .6 && d.head.y < .7, `still ${d.hips.y.toFixed(2)} and ${d.head.y.toFixed(2)} up at ${t - at}`);
    }
    const jump = (await watch(r, id)).see(at + 30)!, went = see(at + 30)!; assert.ok(new Vector3().subVectors(jump.head, went.head).length() < .12, 'the same from cold');
  }
});
