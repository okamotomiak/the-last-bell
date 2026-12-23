// The Dornak's real model on a made-up recording: where it is and what it does, by tick.
import * as T from 'three';
import { beast } from './beasts.ts';
import { indexOf, newRecording, pose, POSE, frameAt } from '../src/game/recording.ts';
import { openDesign, bench } from '../src/game/designer.ts';
import { starterPlans } from '../src/game/starterPlans.ts';
import { Dornaks } from '../src/game/view/dornakMotion.ts';
import type { Body } from '../src/game/view/beastRig.ts';
import { QP, QQ, QS, SAMPLE, STRIDE, type BodyMeta } from '../src/sim/tune.ts';

export async function dornakStage(ticks: number, f: (tick: number) => [x: number, z: number, yaw: number, code?: number], down?: number) {
  const bp = openDesign(starterPlans()[0].plan); if (typeof bp === 'string') throw Error(bp);
  const r = newRecording(1, bp, bench), dims = [.72, .33, .72] as [number, number, number], b = { slot: 0, id: 'dornak-1', parent: null, kind: 'unit', type: 'dornak', side: 'raid', dims, born: 0, died: Infinity, frame: false, cut: [false, false] } as BodyMeta;
  r.bodies = [b]; r.frames = [];
  for (let tick = 0; tick <= ticks; tick += SAMPLE) {
    const [x, z, yaw, code = 0] = f(tick), xf = new Int16Array(STRIDE);
    [x, 1.05, z, 0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2), 0, code, 1].forEach((v, i) => { xf[i] = Math.round(v * (i < 3 ? QP : i < 7 ? QQ : i === 8 ? QS / 2 : QS)); });
    r.frames.push({ tick, n: 1, xf });
  }
  const idx = indexOf(r); if (down !== undefined) idx.down.set(b.id, down);
  const mesh = await beast('dornak'), view = new Dornaks(new T.Group()), a = new Float32Array(POSE), v = new T.Vector3(), group = view['group'];
  view.install(mesh as unknown as Body); view.request = () => {};
  const rig = () => view['rig']!, blood = { select() {}, stamp: new T.Vector4() } as never;
  return {
    r, idx, b, a, view, rig,
    /** Draws it and returns the drawn mesh, with its matrix up to date. */
    draw(tick: number) { view.begin(); pose(r, 0, tick, frameAt(r, tick), a); view.draw(b, a, 0, tick, .32, 0, 0, false, r, idx, [], blood, false); return group.children[0] as T.SkinnedMesh; },
    steps(tick: number) { return view['tracks'].get(0)!.at(r.frames, 0, frameAt(r, tick), tick); },
    joint(name: string) { const m = group.children[0] as T.SkinnedMesh; return v.setFromMatrixPosition(m.skeleton.bones[rig().id[name]].matrixWorld).applyMatrix4(m.matrix).clone(); },
  };
}
