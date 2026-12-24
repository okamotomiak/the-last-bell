// Where the great beasts meet what they strike, and what that does to whoever stands there. Run through the real painter.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { D, RAPIER, Simulation, man, yard } from './people.lab.ts';
import { beast } from './beasts.ts';
import { studio as figures } from './gore.lab.ts';
import { applyTest } from '../src/game/designerTest.ts';
import { frameAt, indexOf, newRecording, pose, POSE, type Recording } from '../src/game/recording.ts';
import { AnimalMotion } from '../src/game/view/animalMotion.ts';
import { sole } from '../src/game/view/contact.ts';
import { Painter } from '../src/game/view/painter.ts';

/** The painter, and where it puts every part of the person called `who`. */
function studio(r: Recording, who: string) {
  const p = new Painter(), people = p.people as never as { rehearsing: boolean; draw(...a: unknown[]): unknown; put(s: string, m: T.Matrix4, ...x: unknown[]): unknown }, { draw, put } = people, seen = new Map<string, T.Matrix4>(); let on = false;
  people.draw = function (...a) { on = a[25] === who; return draw.apply(this, a); };
  people.put = function (s, m, ...x) { if (on && !people.rehearsing && !seen.has(s)) seen.set(s, m.clone()); return put.call(this, s, m, ...x); };
  return (tick: number) => { seen.clear(); p.paint({ tick, time: tick / 60, dt: 1 / 60, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null } as never); return seen; };
}

test('the paw of the zombie bear meets the shield at the height of the chest, goes on across it, and the man behind it gives', async () => {
  const bp = D('timber', []); man(bp, 'guard', 0, -6); const s = new Simulation(RAPIER, bp, yard([], { duration: 200 })), r = newRecording(1, bp, s.s);
  for (let i = 1; i <= 875; i++) { if (i === 96) s.units.recruit('zombear', .4, 5); s.step(); if (i % 60 === 0) applyTest(r, { data: s.drain() } as Parameters<typeof applyTest>[1], true); } s.free();
  const ix = indexOf(r), bear = r.bodies.find(b => b?.type === 'zombear')!, mesh = await beast('zombear'), motion = new AnimalMotion(), a = new Float32Array(POSE), v = new T.Vector3(), at = mesh.geometry.attributes.position;
  const toes = (t: number) => { pose(r, bear.slot, t, frameAt(r, t), a); motion.apply(mesh, 'zombear', bear, a, sole(a, bear.dims), t, .32, r, ix, [], true); mesh.updateMatrix(); return ['toesL', 'toesR'].map(n => v.clone().setFromMatrixPosition(mesh.skeleton.bones.find(b => b.name === n)!.matrixWorld).applyMatrix4(mesh.matrix)); };
  let blows = 0; const real = await figures(r);
  for (const e of ix.exchanges.filter(e => e.from === bear.slot && e.result === 'hit')) {
    const id = r.bodies[e.to]!.id, see = studio(r, id); for (let t = e.tick - 60; t < e.tick - 2; t++) see(t); if ((ix.down.get(id) ?? Infinity) < e.tick + 9) continue;
    see(e.tick - 2); const board = see(e.tick).get('heater'); if (!board) continue; blows++;
    const inv = board.clone().invert(), paws = toes(e.tick); let near = 9, high = 0;
    for (let i = 0; i < at.count; i++) { mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrix); const y = v.y; if (paws.every(p => p.distanceTo(v) > .28)) continue; v.applyMatrix4(inv); const d = Math.hypot(Math.max(0, Math.abs(v.x) - .24), Math.max(0, Math.abs(v.y) - .36), Math.max(0, Math.abs(v.z) - .04)); if (d < near) { near = d; high = y; } }
    assert.ok(near < .1, `the claws are ${near.toFixed(2)} m from the shield at tick ${e.tick}`); assert.ok(high > .85, `they meet it ${high.toFixed(2)} m up`);
    const past = Math.max(...toes(e.tick + 4).map(p => p.y)); assert.ok(past > .8, `4 ticks on they are only ${past.toFixed(2)} m up`);
    // The legs only follow their ankles in the shipped model, so that is the one whose chest has to come down.
    for (let t = e.tick - 60; t < e.tick - 2; t++) real.at(t); const chest = (t: number) => real.at(t).get(`${id} #1`)!.elements[13], stood = chest(e.tick - 2); let sunk = stood; for (let t = e.tick; t <= e.tick + 14; t++) sunk = Math.min(sunk, chest(t));
    assert.ok(stood - sunk > .15, `his knees give ${(stood - sunk).toFixed(3)} m`);
  }
  assert.ok(blows > 1, `${blows} blows on a shield`);
});
