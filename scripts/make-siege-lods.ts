// Makes the lighter lists of the siege machines in public/siege/: other triangles over the corners a model already has, one file each in public/lod/siege/.
// The models are only read. Run it again after any of them is packed anew, or the game draws that one whole at every distance (tests/siege-lod.test.ts says so):
//   npm i --no-save meshoptimizer && node --experimental-strip-types --no-warnings scripts/make-siege-lods.ts [name …]
// A machine comes apart, so every part is made lighter alone. Hides lie so close on their boards that a hide a finger lighter would let the boards through:
// each triangle of the model is looked at from outside, and where a lighter list shows something else there, its corners stay and the list is made again.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import * as T from 'three';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { print } from '../src/game/view/yardLod.ts';
import { packLists, type List } from '../src/game/view/lodPack.ts';
const { MeshoptEncoder } = await import('meshoptimizer' as string) as { MeshoptEncoder: { ready: Promise<void>; encodeGltfBuffer(b: Uint8Array, count: number, size: number, mode: string): Uint8Array; reorderMesh(i: Uint32Array, triangles: boolean, size: boolean): [Uint32Array, number] } };
await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready]);
/** How far a list may stray, in people's heights, and how often it is looked over. */
const STRAYS = [.008, .02, .045], ROUNDS = 8, CELL = .2, /** a spot this many strays wide is less than a pixel or so where the list is used, and nobody sees what is there */ SPECK = 1.6;
const root = new URL('../public/', import.meta.url), g = globalThis as Record<string, unknown>; g.self = globalThis; g.createImageBitmap = async () => ({ width: 1, height: 1 });

/** How many units of the shape one whole width of its picture covers, for most of its triangles. With this as its weight a slide of the picture counts as much as a slide of the shape. */
function density(g: T.BufferGeometry) {
  const { position: p, uv } = g.attributes, x = g.index!, A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), all: number[] = [];
  for (let i = 0; i < x.count; i += 3) {
    const a = x.getX(i), b = x.getX(i + 1), c = x.getX(i + 2), flat = Math.abs((uv.getX(b) - uv.getX(a)) * (uv.getY(c) - uv.getY(a)) - (uv.getX(c) - uv.getX(a)) * (uv.getY(b) - uv.getY(a))); if (flat < 1e-9) continue;
    A.fromBufferAttribute(p as T.BufferAttribute, a); all.push(Math.sqrt(B.fromBufferAttribute(p as T.BufferAttribute, b).sub(A).cross(C.fromBufferAttribute(p as T.BufferAttribute, c).sub(A)).length() / flat));
  }
  return all.sort((a, b) => a - b)[all.length >> 1] ?? 1;
}
/** Finds what a short line meets first in a list of triangles. */
class Look {
  private bins = new Map<number, number[]>(); private P: Float32Array; private l: Uint32Array;
  constructor(P: Float32Array, l: Uint32Array) {
    this.P = P; this.l = l; const lo = [0, 0, 0], hi = [0, 0, 0];
    for (let t = 0; t < l.length; t += 3) { for (let k = 0; k < 3; k++) { const a = P[l[t] * 3 + k], b = P[l[t + 1] * 3 + k], c = P[l[t + 2] * 3 + k]; lo[k] = Math.floor(Math.min(a, b, c) / CELL); hi[k] = Math.floor(Math.max(a, b, c) / CELL); } for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = this.key(x, y, z); let b = this.bins.get(k); if (!b) this.bins.set(k, b = []); b.push(t); } }
  }
  private key(x: number, y: number, z: number) { return ((x + 512) * 1024 + y + 512) * 1024 + z + 512; }
  /** The first triangle from o along d, with where on it. */
  first(o: number[], d: number[], far: number) {
    const { P, l } = this, lo = [0, 1, 2].map(k => Math.floor(Math.min(o[k], o[k] + d[k] * far) / CELL)), hi = [0, 1, 2].map(k => Math.floor(Math.max(o[k], o[k] + d[k] * far) / CELL)); let best = far, at = -1, U = 0, V = 0;
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) for (const t of this.bins.get(this.key(x, y, z)) ?? []) {
      const a = l[t] * 3, b = l[t + 1] * 3, c = l[t + 2] * 3, e0 = P[b] - P[a], e1 = P[b + 1] - P[a + 1], e2 = P[b + 2] - P[a + 2], f0 = P[c] - P[a], f1 = P[c + 1] - P[a + 1], f2 = P[c + 2] - P[a + 2];
      const h0 = d[1] * f2 - d[2] * f1, h1 = d[2] * f0 - d[0] * f2, h2 = d[0] * f1 - d[1] * f0, det = e0 * h0 + e1 * h1 + e2 * h2; if (Math.abs(det) < 1e-12) continue;
      const s0 = o[0] - P[a], s1 = o[1] - P[a + 1], s2 = o[2] - P[a + 2], u = (s0 * h0 + s1 * h1 + s2 * h2) / det; if (u < -1e-5 || u > 1.00001) continue;
      const q0 = s1 * e2 - s2 * e1, q1 = s2 * e0 - s0 * e2, q2 = s0 * e1 - s1 * e0, v = (d[0] * q0 + d[1] * q1 + d[2] * q2) / det; if (v < -1e-5 || u + v > 1.00001) continue;
      const s = (f0 * q0 + f1 * q1 + f2 * q2) / det; if (s > 0 && s < best) { best = s; at = t; U = u; V = v; }
    }
    return at < 0 ? undefined : { t: at, u: U, v: V, s: best };
  }
}
const SPOTS = [[1 / 3, 1 / 3], [.12, .12], [.76, .12], [.12, .76]];
function lists(geo: T.BufferGeometry): { view: List[]; cast: List[] } {
  const { position: p, normal, uv, _bones: bones, _sky: sky } = geo.attributes, n = p.count, P = new Float32Array(n * 3), W = 6, L = new Float32Array(n * W), w = density(geo), parts = new Map<number, number[]>(), x = geo.index!;
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = p.getComponent(i, k); L[i * W + k] = normal.getComponent(i, k); } L[i * W + 3] = uv.getX(i); L[i * W + 4] = uv.getY(i); L[i * W + 5] = sky ? sky.getX(i) : 1; }
  // Corners at one place in one part are one corner.
  const places = new Map<string, number>(), place = new Int32Array(n), at: number[][] = []; for (let i = 0; i < n; i++) { const k = [0, 1, 2].map(k => P[i * 3 + k].toFixed(5)).join() + ',' + bones.getX(i); let j = places.get(k); if (j === undefined) { places.set(k, j = at.length); at.push([]); } place[i] = j; at[j].push(i); }
  for (let i = 0; i < x.count; i++) { const v = x.getX(i), b = bones.getX(v); let l = parts.get(b); if (!l) parts.set(b, l = []); l.push(v); }
  const make = (dark: boolean) => {
    const out: List[] = [];
    for (const most of STRAYS) {
      const all: number[] = []; let error = 0, bad = 0;
      for (const part of parts.values()) {
        const own = Uint32Array.from(part), keep = new Uint8Array(n), cut = () => MeshoptSimplifier.simplifyWithAttributes(own, P, 3, L, W, dark ? [0, 0, 0, 0, 0, 0] : [.03, .03, .03, w, w, .05], keep, 3, most, ['Permissive', 'Prune', 'ErrorAbsolute']); let [l, e] = cut();
        if (!dark) {
          const was = new Look(P, own), seen: { t: number; o: number[]; d: number[]; uv: number[] }[] = [], up = 2 * most + .01;
          for (let t = 0; t < own.length; t += 3) {
            const [a, b, c] = [0, 1, 2].map(k => own[t + k] * 3), E = [0, 1, 2].map(k => P[b + k] - P[a + k]), F = [0, 1, 2].map(k => P[c + k] - P[a + k]), N = [E[1] * F[2] - E[2] * F[1], E[2] * F[0] - E[0] * F[2], E[0] * F[1] - E[1] * F[0]], len = Math.hypot(...N); if (Math.sqrt(len / 2) < SPECK * most) continue;
            for (const side of [1, -1]) for (const [u, v] of SPOTS) { const d = N.map(o => -o / len * side), o = [0, 1, 2].map(k => P[a + k] + E[k] * u + F[k] * v - d[k] * up), hit = was.first(o, d, up + 1e-4); if (hit?.t === t) seen.push({ t, o, d, uv: [0, 1].map(k => { const c = k ? uv.getY.bind(uv) : uv.getX.bind(uv), z = c(own[t]); return z + (c(own[t + 1]) - z) * u + (c(own[t + 2]) - z) * v; }) }); }
          }
          for (let round = 0; round < ROUNDS; round++) {
            const now = new Look(P, l), pin = new Set<number>(); bad = 0;
            for (const s of seen) { const hit = now.first(s.o, s.d, up * 2); let slid = Infinity; if (hit) { const [a, b, c] = [0, 1, 2].map(k => l[hit.t + k]); slid = Math.hypot(uv.getX(a) + (uv.getX(b) - uv.getX(a)) * hit.u + (uv.getX(c) - uv.getX(a)) * hit.v - s.uv[0], uv.getY(a) + (uv.getY(b) - uv.getY(a)) * hit.u + (uv.getY(c) - uv.getY(a)) * hit.v - s.uv[1]) * w; } if (slid > 3 * most + .03) { bad++; for (let k = 0; k < 3; k++) pin.add(place[own[s.t + k]]); } }
            if (!pin.size || round === ROUNDS - 1) break; for (const j of pin) for (const i of at[j]) keep[i] = 1; [l, e] = cut();
          }
        }
        for (const v of l) all.push(v); error = Math.max(error, e);
      }
      if (!all.length || all.length > .85 * (out.at(-1)?.tris.length ?? x.count)) continue;
      // In the order a graphics card likes best. That numbers the corners anew, so number them back.
      const tris = Uint32Array.from(all), [map] = MeshoptEncoder.reorderMesh(tris, true, false), back = new Uint32Array(n); map.forEach((to, from) => { if (to !== 0xffffffff) back[to] = from; });
      out.push({ error: Math.max(error, most * .5, out.at(-1)?.error ?? 0), tris: tris.map(i => back[i]) });
    }
    return out;
  };
  return { view: make(false), cast: make(true) };
}
const encode = (tris: Uint32Array) => MeshoptEncoder.encodeGltfBuffer(new Uint8Array(tris.buffer, tris.byteOffset, tris.byteLength), tris.length, 4, 'TRIANGLES');
await mkdir(new URL('lod/siege/', root), { recursive: true }); const only = process.argv.slice(2); let bytes = 0;
for (const f of (await readdir(new URL('siege/', root))).filter(f => f.endsWith('.glb')).sort()) {
  const name = f.slice(0, -4); if (only.length && !only.includes(name)) continue;
  const geo = ((await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(await readFile(new URL('siege/' + f, root))).buffer, '')).scene.children[0] as T.Mesh).geometry, { view, cast } = lists(geo), of = { corners: geo.attributes.position.count, whole: geo.index!.count }, id = print(geo);
  const data = packLists({ ['view ' + id]: { ...of, lists: view }, ['cast ' + id]: { ...of, lists: cast } }, encode); await writeFile(new URL('lod/siege/' + name + '.bin', root), data); bytes += data.length;
  const say = (l: List[]) => l.map(o => `${o.tris.length / 3} @${o.error.toFixed(3)}`).join('  '); console.log(name.padEnd(11), of.whole / 3, '| view', say(view), '| cast', say(cast), '|', data.length >> 10, 'KB');
}
console.log(bytes >> 10, 'KB');
