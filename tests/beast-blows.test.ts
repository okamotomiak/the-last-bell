// A bear and a dog out of their pens, drawn with the shipped models: what they strike and bite is where they are drawn to reach.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Vector3 } from 'three';
import { newRecording, type Recording } from '../src/game/recording.ts';
import type { AnimalModel } from '../src/game/view/beastRig.ts';
import type { AnimalMotion } from '../src/game/view/animalMotion.ts';
import type { Painter } from '../src/game/view/painter.ts';
import type { Blueprint, Scenario } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { RAPIER } from './lab.ts';
import { watch } from './over-wall.lab.ts';

function loose(kind: 'bear' | 'dog', ticks: number): Recording {
  const bp = JSON.parse(readFileSync(new URL('./beast-pen.json', import.meta.url), 'utf8')) as Blueprint;
  if (kind === 'dog') Object.assign(bp.pieces.find(p => p.id === 'plank-1')!, { y: .5, cut: [.52, 1, 1.35], gear: { kind } });
  const sc = { ...SCENARIOS['edrun-wolf'], duration: 45, terrain: [], impacts: [], groups: [{ t: 0, count: 5, type: 'footman' }, { t: 3, count: 2, type: 'axeman' }] } as Scenario, sim = new Simulation(RAPIER, bp, sc, {});
  try { for (let i = 0; i < ticks; i++) sim.step(); return Object.assign(newRecording(1, bp, sc), sim.drain()); } finally { sim.free(); }
}
/** Where the paws and the muzzle of the beast in a slot are drawn. */
async function paws(painter: Painter, slot: number) {
  const pack = painter['wildlife'], out = { paws: [] as Vector3[], nose: new Vector3() }, motion = pack.motion as AnimalMotion, apply = motion.apply;
  for (const k of ['bear', 'dog'] as const) pack.preload(k);
  for (let i = 0; i < 200 && ![...pack['packs'].values()].every(p => p.base); i++) await new Promise(q => setTimeout(q, 20));
  motion.apply = function (this: AnimalMotion, ...a: Parameters<typeof apply>) {
    const stamp = apply.apply(this, a), mesh = a[0] as AnimalModel;
    if (a[2].slot === slot) { mesh.updateMatrix(); const rig = this['rig'](a[1], mesh); out.paws = rig.limbs.map(l => rig.at[l.ids[l.ids.length - 1]].clone().applyMatrix4(mesh.matrix)); mesh.getVertexPosition(mesh.userData.muzzle, out.nose).applyMatrix4(mesh.matrix); }
    return stamp;
  };
  return out;
}

test('a bear knocks a man down with its paw on his chest, not with its nose', async () => {
  const r = loose('bear', 1500), blows = r.frames.flatMap(f => f.exchanges ?? []).filter(e => e.bear === 'rush' && e.start === e.tick);
  const e = blows[0], seen = await watch(r, r.bodies[e.to]!.id), beast = await paws(seen.painter, e.from);
  for (let t = e.tick - 60; t <= e.tick; t++) seen.see(t);
  const d = seen.see(e.tick)!, chest = new Vector3(0, .3, 0).applyMatrix4(d.chest), paw = Math.min(...beast.paws.slice(0, 2).map(p => p.distanceTo(chest)));
  assert.ok(paw < .3, `the paw is ${paw} m from his chest`); assert.ok(beast.nose.distanceTo(chest) > .4);
});

test('a dog lets go with all four paws off the ground, and the man it bites bends down with his hands low', async () => {
  const r = loose('dog', 760), hits = r.frames.flatMap(f => f.exchanges ?? []).filter(e => r.bodies[e.from]?.animal === 'dog' && e.result === 'hit');
  const e = hits[0], seen = await watch(r, r.bodies[e.to]!.id), beast = await paws(seen.painter, e.from);
  for (let t = e.tick - 60; t < e.tick; t++) seen.see(t);
  let off = 0;
  for (let t = e.tick; t < e.tick + 30; t++) {
    const d = seen.see(t)!, age = t - e.tick; off = Math.max(off, Math.min(...beast.paws.map(p => p.y)));
    if (age < 12) assert.ok(Math.max(...d.hands.map(h => h.y)) < d.head.y - .1, `his hands are at ${d.hands.map(h => h.y.toFixed(2))}, his head at ${d.head.y.toFixed(2)}, ${age} ticks into the bite`);
  }
  assert.ok(off > .12, `all four paws are never more than ${off.toFixed(2)} m up`);
});
