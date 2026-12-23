// Draws a recorded battle with the shipped models and tells where the limbs of one person came out.
import { readFileSync } from 'node:fs';
import { Matrix4, Vector3 } from 'three';
import { Painter } from '../src/game/view/painter.ts';
import { actorName } from '../src/game/view/cast.ts';
import type { Recording } from '../src/game/recording.ts';

const web = globalThis.fetch;
Object.assign(globalThis, {
  self: globalThis, ProgressEvent: globalThis.ProgressEvent ?? class {}, createImageBitmap: async () => ({ width: 1, height: 1, close() {} }), window: globalThis,
  fetch: (r: Request | string, o?: RequestInit) => {
    const url = typeof r === 'string' ? r : r.url, name = /actors\/(\w+)\.glb/.exec(url)?.[1];
    return name ? Promise.resolve(new Response(readFileSync(new URL(`../public/actors/${name}.glb`, import.meta.url)))) : web(r, o);
  },
  Request: class extends Request { constructor(u: string | URL | Request, o?: RequestInit) { super(typeof u === 'string' && u[0] === '/' ? 'http://game' + u : u, o); } },
});
export interface Drawn { /** hips, head, shoulders, hands, boots: right before left */ hips: Vector3; head: Vector3; arms: Vector3[]; hands: Vector3[]; boots: Vector3[]; knees: Vector3[]; chest: Matrix4; code: number; kind: string; at: number }
export async function watch(r: Recording, id: string) {
  const p = new Painter(), people = p.people, actors = people['actors'] as unknown as Record<string, { load(n: string): Promise<void>; n: number; binds: Matrix4[]; poses: { value: { image: { data: Float32Array; width: number } } }; mesh: { geometry: { attributes: Record<string, { count: number; getX(i: number): number; getComponent(i: number, k: number): number }> } } }>;
  const loaded = new Set<string>();
  for (const b of r.bodies) if (b?.kind === 'unit' && b.type) for (const s of [.1, .3, .5, .7, .9]) { const n = actorName(b.type as never, s); if (n && actors[n] && !loaded.has(n)) { loaded.add(n); await actors[n].load(n); } }
  let last: Drawn | undefined; const draw = people.draw;
  people.draw = function (this: typeof people, ...a: Parameters<typeof draw>) {
    // A severed part is drawn after him as one more of his kind.
    const kind = actorName(a[0] as never, a[8])!, actor = actors[kind], i = actor?.n; draw.apply(this, a); if (a[25] !== id || people.rehearsing) return;
    const { data, width } = actor.poses.value.image;
    const bone = (k: number) => new Matrix4().fromArray(data, (i * width + k * 4) * 4).multiply(BIND.copy(actor.binds[k]).invert());
    const at = (k: number) => new Vector3().setFromMatrixPosition(bone(k)), chest = bone(0);
    last = { chest, hips: new Vector3().setFromMatrixPosition(chest), head: at(1), arms: [at(2), at(6)], hands: [at(10), at(11)], knees: [at(5), at(9)], boots: [5, 9].map(k => new Vector3(0, -.333, 0).applyMatrix4(bone(k))), code: a[2], kind, at: i };
  } as typeof draw;
  const see = (tick: number): Drawn | undefined => {
    last = undefined;
    p.paint({ tick, time: tick / 60, dt: 1 / 60, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null });
    return last;
  };
  /** Every point of the skin of whoever was seen last. */
  const skin = (d: Drawn, each: (v: Vector3, bone: number) => void) => {
    const actor = actors[d.kind], { position, _bones: b, _blend: w } = actor.mesh.geometry.attributes, { data, width } = actor.poses.value.image;
    const poses = Array.from({ length: 28 }, (_, k) => new Matrix4().fromArray(data, (d.at * width + k * 4) * 4)), v = new Vector3(), q = new Vector3();
    for (let i = 0; i < position.count; i++) {
      v.set(0, 0, 0);
      for (let k = 0; k < 4; k++) { const by = w.getComponent(i, k); if (by) v.addScaledVector(q.fromBufferAttribute(position as never, i).applyMatrix4(poses[b.getComponent(i, k)]), by); }
      each(v, b.getX(i));
    }
  };
  return { see, skin, painter: p };
}
const BIND = new Matrix4();
