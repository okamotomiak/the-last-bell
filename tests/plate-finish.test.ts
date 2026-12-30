// How somebody in plate goes down, and the one who throws him over and kneels to finish it: plateFell.ts and plateFinish.ts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { D, yard } from './people.lab.ts';
import { battle } from './wings.lab.ts';
import { POSE, frameAt, indexOf, pose, type Recording } from '../src/game/recording.ts';
import { LAST, LETS, SLOW, STABS, STRIKES, felledOf, landsAt, leavesAt, type Fell } from '../src/game/view/plateFell.ts';
import { PlateFall, PlateWin } from '../src/game/view/plateFinish.ts';
import { HY } from '../src/game/view/people.ts';

const fight = (seed: number) => battle({ ...D('timber', []), seed, units: [{ id: 'knight-1', kind: 'knight', x: 0, y: 0, z: -2, yaw: 0 }] }, { ...yard([], { duration: 60, units: ['guard', 'knight'], groups: [{ type: 'blackKnight', count: 1, t: 0 }] }), seed }, 2600) as Recording;
const r = fight(10), ix = indexOf(r), a = new Float32Array(POSE);
const [id, k] = [...ix.down.keys()].map(id => [id, felledOf(r, r.bodies[ix.slot.get(id)!])] as const).find(([, k]) => k?.throws) as [string, Fell], dead = r.bodies[ix.slot.get(id)!], winner = r.bodies[k.by];
/** Where the winner is seen at a tick, and what he does. */
const seen = (win: PlateWin, t: number, rec = r) => { pose(rec, k.by, t, frameAt(rec, t), a); const at = new THREE.Vector3(a[0], 0, a[2]), turn = new THREE.Quaternion(a[3], a[4], a[5], a[6]), J = new Float32Array(64), on = win.ready(rec, winner, t); if (on) { win.moves(at, turn); win.apply(J); } return { on, by: win.by, at, J }; };

test('one knight throws the other over in a real fight', () => { assert.ok(k, 'nobody was thrown'); assert.equal(k.down, ix.down.get(id)); assert.equal(landsAt(r, k), k.down + STRIKES); });

test('the winner moves no faster than a man in plate, and is back where the battle has him in the end', () => {
  const win = new PlateWin(); let last: THREE.Vector3 | undefined, top = 0, over = 0;
  for (let t = k.down - 5; t < k.down + LAST; t++) { const { on, at } = seen(win, t); if (last) top = Math.max(top, at.distanceTo(last) * 60); last = at; if (on) over = t; }
  assert.ok(top < 4.8, `he goes at ${top.toFixed(1)} m/s`); assert.ok(over >= k.down + LETS && over < k.down + LAST - 1, `he is at it until ${over - k.down}`);
});

test('a tick looks the same however one gets to it', () => {
  const plays = new PlateWin(); for (let t = k.down; t <= k.down + 150; t++) { const p = seen(plays, t); if ((t - k.down) % 15) continue; const j = seen(new PlateWin(), t); assert.equal(j.on, p.on); assert.ok(j.at.distanceTo(p.at) < 1e-6); assert.deepEqual(j.J, p.J, `${t - k.down} ticks after the blow`); }
});

test('while it happens it looks as it does afterwards', () => {
  // Live nothing is known of what comes more than a little later.
  for (const t of [k.down + 20, k.down + STABS, k.down + LETS + 10]) {
    const n = r.frames.findIndex(f => f.tick > t + 18), live = { ...r, frames: r.frames.slice(0, n), events: r.events.filter(e => e.tick <= t + 18) } as Recording;
    const now = seen(new PlateWin(), t, live), then = seen(new PlateWin(), t); assert.equal(now.on, then.on); assert.ok(now.at.distanceTo(then.at) < 1e-6, `${t - k.down}: ${now.at.distanceTo(then.at)}`); assert.deepEqual(now.J, then.J);
  }
});

test('the one who falls goes over away from the other one, strikes the ground once and stays there', () => {
  const fall = new PlateFall(), at = new THREE.Vector3(), turn = new THREE.Quaternion(); let last: number | undefined, most = 0;
  for (let t = k.down; t < k.down + 200; t++) { const J = new Float32Array(64); fall.at(r, dead, k, t, at, turn, 0).apply(J); if (last !== undefined) most = Math.max(most, Math.abs(J[HY] - last)); last = J[HY]; }
  assert.ok(most < .08, `his hips drop ${most.toFixed(3)} m in a tick`); assert.ok((at.x - k.x) * Math.sin(k.way) + (at.z - k.z) * Math.cos(k.way) > .5); assert.ok(last! < -.6, 'he does not lie on the ground');
});

test('nobody kneels over him with another enemy about, and the fall alone takes longer', () => {
  const f = r.bodies.map(b => ({ ...b })), other = { ...f[dead.slot], id: 'another-1', slot: f.length }; // one more of them, right behind
  const frames = r.frames.map(q => { const xf = new (q.xf.constructor as Int16ArrayConstructor)(q.xf.length / q.n * (f.length + 1)), w = q.xf.length / q.n; xf.set(q.xf); if (q.n === f.length) xf.set(q.xf.subarray(k.by * w, (k.by + 1) * w), f.length * w); return { ...q, xf: q.n === f.length ? xf : q.xf, n: q.n === f.length ? q.n + 1 : q.n }; });
  const two = { ...r, bodies: [...f, other], frames } as Recording, alone = felledOf(two, two.bodies[dead.slot]); assert.ok(alone); assert.equal(alone.throws, false); assert.equal(landsAt(two, alone), alone.down + Math.round(STRIKES * SLOW));
  assert.equal(new PlateWin().ready(two, two.bodies[k.by], k.down + 40), false); assert.equal(leavesAt(r, k, k.down + 300), k.down + LETS);
});
