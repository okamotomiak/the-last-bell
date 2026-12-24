// The flyers as the painter draws them, from real battles: the shipped models moved by mounts.ts, vertex by vertex.
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { frameAt, newRecording, pose, POSE, type Recording } from '../src/game/recording.ts';
import { seedOf } from '../src/game/view/cast.ts';
import { loader } from '../src/game/view/gltf.ts';
import { Mounts } from '../src/game/view/mounts.ts';
import type { AnimalModel, Body } from '../src/game/view/beastRig.ts';
import type { Creature } from '../src/game/view/mountRig.ts';
import type { Blueprint, Scenario } from '../src/sim/model.ts';
import type { SimOptions } from '../src/sim/tune.ts';
import { D, RAPIER, Simulation, yard } from './people.lab.ts';
import { QP, QQ, QS, SAMPLE, STRIDE, type BodyMeta } from '../src/sim/tune.ts';

/** The shipped model, without its pictures, which Node cannot read. */
export async function model(k: Creature) {
  const bytes = readFileSync(new URL(`../public/actors/${k}.glb`, import.meta.url)), end = 20 + bytes.readUInt32LE(12), gltf = JSON.parse(bytes.toString('utf8', 20, end)); gltf.materials = [{}]; bytes.write(JSON.stringify(gltf).padEnd(end - 20), 20, end - 20);
  return (await loader.parseAsync(Uint8Array.from(bytes).buffer, '')).scene.children[0] as Body;
}
/** Fights a battle and keeps it as the game does. each: what else happens, tick by tick. */
export function battle(bp: Blueprint, s: Scenario, ticks: number, o: SimOptions = {}, each?: (sim: Simulation) => void): Recording {
  const sim = new Simulation(RAPIER, bp, s, o), r = newRecording(1, bp, s); while (sim.tick < ticks && !sim.ended) { sim.step(); each?.(sim); const d = sim.drain(); for (const b of d.bodies) r.bodies[b.slot] = b; r.frames.push(...d.frames); r.events.push(...d.events); r.notes.push(...d.notes); r.shots.push(...d.shots); r.wounds!.push(...d.wounds); } sim.free(); return r;
}
const SIZE: Record<string, [number, number]> = { wyvern: [.42, .5], griffin: [.42, .5], giantEagle: [.25, .34], harpy: [.22, .3], batSwarm: [.2, .1] };
/** A recording of one flyer on a path: where its feet are, how far its body has tipped over, and what it does, by tick. */
export function flown(type: string, ticks: number, f: (tick: number) => { x?: number; y?: number; z?: number; tip?: number; yaw?: number; code?: number }): Recording {
  const r = newRecording(1, D('timber', []), yard([])), [wide, half] = SIZE[type]; r.bodies = [{ slot: 0, id: type + '-1', parent: null, kind: 'unit', type, side: 'raid', dims: [wide, half, wide], born: 0, died: Infinity, frame: false, cut: [false, false] } as unknown as BodyMeta];
  for (let tick = 0; tick <= ticks; tick += SAMPLE) { const { x = 0, y = 0, z = 0, tip = 0, yaw = 0, code = 0 } = f(tick), xf = new Int16Array(STRIDE), lean = tip * Math.PI / 4; [x, y + wide + half * Math.cos(lean * 2), z, 0, Math.sin(yaw / 2) * Math.cos(lean), Math.cos(yaw / 2) * Math.sin(lean), Math.cos(yaw / 2) * Math.cos(lean), 0, code, 1].forEach((v, i) => { xf[i] = Math.round(v * (i < 3 ? QP : i < 7 ? QQ : i === 8 ? QS / 2 : QS)); }); r.frames.push({ tick, n: 1, xf }); } return r;
}
/** Dies at tick 60, standing or `y` up in the air. */
export const killed = (type: string, y = 0, ticks = 300, code = y ? 19 : 0) => { const hit = 60 + Math.sqrt(y / 4.9) * 60; return flown(type, ticks, t => t < 60 ? { y, code } : { y: Math.max(0, y - 4.9 * ((t - 60) / 60) ** 2), code: 9, tip: Math.min(1, Math.max(0, (t - hit) / 30)) }); };
const NOBLOOD = { select() {}, stamp: new T.Vector4() } as never;
/** One of the flyers of a recording, drawn at any tick. */
export async function drawn(r: Recording, id: string) {
  const b = r.bodies.find(x => x?.id === id)!, k = b.type as Creature, base = await model(k), group = new T.Group(), mounts = new Mounts(group), a = new Float32Array(POSE), v = new T.Vector3(); mounts.install(k, base); const joints = base.userData.joints;
  return { b, a, mounts, joints, draw(tick: number) { pose(r, b.slot, tick, frameAt(r, tick), a); mounts.begin(); mounts.draw(b, a, tick, seedOf(b.id), 0, 0, false, r, NOBLOOD, false); return group.children[0] as AnimalModel; },
    joint(j: string) { const m = group.children[0] as AnimalModel; return new T.Vector3().setFromMatrixPosition(m.skeleton.bones[joints.indexOf(j)].matrixWorld).applyMatrix4(m.matrix); },
    /** Every vertex in the yard, with the joint that moves it most. */
    skin(each: (v: T.Vector3, joint: string, i: number) => void, step = 1) { const m = group.children[0] as AnimalModel, J = m.geometry.getAttribute('skinIndex'), W = m.geometry.getAttribute('skinWeight'), n = m.geometry.getAttribute('position').count; m.skeleton.update(); for (let i = 0; i < n; i += step) { m.getVertexPosition(i, v).applyMatrix4(m.matrix); let best = 0; for (let k = 1; k < 4; k++) if (W.getComponent(i, k) > W.getComponent(i, best)) best = k; each(v, joints[J.getComponent(i, best)], i); } },
  };
}
/** Several of them in one battle. */
export function together(...all: Recording[]): Recording {
  const r = all[0]; r.bodies = all.map((o, slot) => ({ ...o.bodies[0], slot, id: `${o.bodies[0].type}-${slot + 1}` })); r.frames.forEach((f, i) => { const xf = new Int16Array(STRIDE * all.length); all.forEach((o, n) => xf.set(o === r ? f.xf.slice(0, STRIDE) : o.frames[i].xf, n * STRIDE)); f.xf = xf; f.n = all.length; }); return r;
}
