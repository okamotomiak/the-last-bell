// Shared by the tests of the dog and the bear: the real models, and recordings with a known path.
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { bench, openDesign } from '../src/game/designer.ts';
import { starterPlans } from '../src/game/starterPlans.ts';
import { indexOf, newRecording, pose, POSE, frameAt } from '../src/game/recording.ts';
import { AnimalMotion } from '../src/game/view/animalMotion.ts';
import { animalModel, LEGS, type Beast, type Body } from '../src/game/view/beastRig.ts';
import { loader } from '../src/game/view/gltf.ts';
import { QP, QQ, QS, SAMPLE, STRIDE, type BodyMeta } from '../src/sim/tune.ts';

/** The shipped model, without its pictures, which Node cannot read. */
export async function beast(k: Beast) {
  const bytes = readFileSync(new URL(`../public/actors/${k}.glb`, import.meta.url)), end = 20 + bytes.readUInt32LE(12), gltf = JSON.parse(bytes.toString('utf8', 20, end));
  gltf.materials = [{}];
  bytes.write(JSON.stringify(gltf).padEnd(end - 20), 20, end - 20);
  const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
  return animalModel(scene.children[0] as Body);
}
/** A recording of one animal on a path: x, z, yaw and what it does, by tick. */
export function path(k: Beast, ticks: number, f: (tick: number) => [number, number, number, number?]) {
  const bp = openDesign(starterPlans().find(p => p.icon === `shop-${k === 'zombear' ? 'bear' : k}`)!.plan);
  if (typeof bp === 'string') throw Error(bp);
  const r = newRecording(1, bp, bench), dims = k === 'dog' ? [.25, .25, .25] : [.34, .41, .34];
  r.bodies = [{ slot: 0, id: k, parent: null, kind: 'unit', type: 'warg', side: 'home', dims, born: 0, died: Infinity, frame: false, cut: [false, false], animal: k } as BodyMeta];
  r.frames = [];
  for (let tick = 0; tick <= ticks; tick += SAMPLE) {
    const [x, z, yaw, code = 0] = f(tick), xf = new Int16Array(STRIDE);
    [x, dims[0] + dims[1], z, 0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2), 0, code, 1].forEach((v, i) => { xf[i] = Math.round(v * (i < 3 ? QP : i < 7 ? QQ : i === 8 ? QS / 2 : QS)); });
    r.frames.push({ tick, n: 1, xf });
  }
  return r;
}
/** The same recording with the animal killed at a tick: its blows end there and its body slides to a stop. */
export async function killed(k: Beast, r: ReturnType<typeof path>, at: number) {
  const slot = r.bodies.findIndex(v => v?.animal === k), o = slot * STRIDE, a = new Float32Array(POSE), was = new Float32Array(POSE);
  pose(r, slot, at, frameAt(r, at), a); pose(r, slot, at - SAMPLE, frameAt(r, at - SAMPLE), was);
  const copy = { ...r, frames: r.frames.map(f => {
    if (f.tick <= at || slot >= f.n) return f;
    const xf = f.xf.slice(), far = 10 / SAMPLE * (1 - Math.exp((at - f.tick) / 10));
    for (const i of [0, 2]) xf[o + i] = Math.round((a[i] + (a[i] - was[i]) * far) * QP);
    for (let i = 3; i < 7; i++) xf[o + i] = Math.round(a[i] * QQ);
    xf[o + 8] = 0;
    return { ...f, xf };
  }) };
  const s = await stage(k, copy), { exchanges } = s.idx;
  exchanges.splice(0, exchanges.length, ...exchanges.filter(e => e.tick <= at || e.from !== slot && e.to !== slot));
  s.idx.down.set(s.b.id, at);
  return s;
}
export async function stage(k: Beast, r: ReturnType<typeof path>, id?: string) {
  const mesh = await beast(k), motion = new AnimalMotion(), idx = indexOf(r), b = r.bodies.find(v => id ? v.id === id : v.animal === k || v.type === k)!, a = new Float32Array(POSE);
  const balls = LEGS.map(l => mesh.skeleton.bones.findIndex(v => v.name === (l[0] === 'a' ? 'toes' : 'pad') + l[3]));
  return {
    mesh, motion, idx, b, a, balls,
    draw(tick: number, gore = false, seed = .32) { pose(r, b.slot, tick, frameAt(r, tick), a); const stamp = motion.apply(mesh, k, b, a, 0, tick, seed, r, idx, [], gore); mesh.updateMatrix(); return stamp; },
    /** Where a joint is in the yard. */
    joint(i: number, out = new T.Vector3()) { return out.setFromMatrixPosition(mesh.skeleton.bones[i].matrixWorld).applyMatrix4(mesh.matrix); },
    steps(tick: number) { return motion.track(k, motion.rig(k, mesh), b.slot, .32, r).at(r.frames, b.slot, frameAt(r, tick), tick); },
  };
}
