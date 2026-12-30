// How well the levels of everybody (public/lod/) keep to the outline, on poses out of real battles and not on the model at rest.
//   node --experimental-strip-types tools/graphics-bench/battles.ts men100 beasts giants     (once)
//   node --experimental-strip-types --no-warnings scripts/check-lods.ts [name …]
// Every level is drawn as a black shape as large as it can ever be on the screen (at `high`), from six sides, next to the model it stands in for.
// overlap: pixels in both over pixels in either. off: how far the outlines lie apart on average, in pixels.
import { readFileSync, readdirSync } from 'node:fs';
import * as T from 'three';
import { closeup, DETAILED } from '../src/game/view/closeup.ts';
import { loader } from '../src/game/view/gltf.ts';
import { sizes } from '../src/game/view/lod.ts';
import { unpackLists } from '../src/game/view/lodPack.ts';
import { Painter } from '../src/game/view/painter.ts';
import type { Recording } from '../src/game/recording.ts';

const root = new URL('../public', import.meta.url), g = globalThis as Record<string, unknown>, file = (u: string) => Uint8Array.from(readFileSync(new URL(root + u)));
g.self = globalThis; g.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
loader.loadAsync = (async (u: string) => loader.parseAsync(file(u).buffer, '')) as typeof loader.loadAsync;
g.fetch = async (u: string) => { try { return new Response(file(u)); } catch { return new Response(null, { status: 404 }); } };
const revive = (_: string, v: unknown) => { const a = v as { '@a'?: string; v: number[] } | null; return v === '@inf' ? Infinity : a && typeof a === 'object' && a['@a'] ? new (g[a['@a']] as Float32ArrayConstructor)(a.v) : v; };
const battle = (n: string) => JSON.parse(readFileSync(new URL('../tools/graphics-bench/cache/' + n + '.json', import.meta.url), 'utf8'), revive) as Recording;

type Points = Float32Array; type Skin = { posed: Points[]; whole: ArrayLike<number>; lists: { error: number; tris: ArrayLike<number> }[] };
interface Who { light: Skin; fine?: Skin; tall: number }
const only = process.argv.slice(2), who = new Map<string, Who>(), MANY = 8;
const listsOf = async (n: string) => { try { return (await unpackLists(file('/lod/' + n + '.bin'))).get('')?.lists ?? []; } catch { return []; } };
/** The corners of a mesh, bent by four joints each. */
function bend(geo: T.BufferGeometry, bones: T.Matrix4[]): Points {
  const p = geo.attributes.position, b = geo.attributes._bones ?? geo.attributes.skinIndex, w = geo.attributes._blend ?? geo.attributes.skinWeight, out = new Float32Array(p.count * 3), v = new T.Vector3(), sum = new T.Vector3();
  for (let i = 0; i < p.count; i++) { sum.set(0, 0, 0); for (let k = 0; k < 4; k++) { const f = w.getComponent(i, k); if (f) sum.addScaledVector(v.fromBufferAttribute(p, i).applyMatrix4(bones[b.getComponent(i, k)]), f); } sum.toArray(out, i * 3); } return out;
}
type Inner = { mesh: T.Mesh; n: number; joints: number; poses: { value: T.DataTexture }; turns: T.Matrix4[]; binds: T.Matrix4[]; hinges: T.Matrix4[]; load(n: string): Promise<void>; ready(n: string, u: string, g: number): Promise<{ geometry: T.BufferGeometry; binds: T.Matrix4[]; hinges: T.Matrix4[] }> };
const FINE = (i: number) => i < 14 ? i : i < 16 ? (i === 14 ? 5 : 9) : i < 18 ? (i === 16 ? 3 : 7) : i < 24 ? 0 : [3, 7, 5, 9][i - 24];
const people = readdirSync(new URL(root + '/actors/')).filter(f => f.endsWith('.glb')).map(f => f.slice(0, -4)).filter(n => !only.length || only.includes(n));

async function gather(name: string) {
  const r = battle(name), p = new Painter(), art = p.people as unknown as { actors: Record<string, Inner>; };
  const see = (tick: number) => p.paint({ tick, time: tick / 60, dt: 1 / 60, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null });
  for (const n of people) if (art.actors[n]) await art.actors[n].load(n).catch(() => {});
  g.window = globalThis; see(200); await new Promise(f => setTimeout(f, 2500)); // the beasts ask for theirs
  const fines = new Map<string, { geometry: T.BufferGeometry; turns: T.Matrix4[] }>(), end = r.frames.at(-1)!.tick;
  for (let k = 0; k < MANY; k++) {
    see(Math.round(end * (.25 + .7 * k / MANY)));
    for (const n of people) { const a = art.actors[n]; if (!a?.n || !a.binds.length) continue;
      let w = who.get(n); if (!w) { const geo = a.mesh.geometry; geo.computeBoundingBox(); const s = geo.boundingBox!.getSize(new T.Vector3()); who.set(n, w = { light: { posed: [], whole: geo.index!.array, lists: await listsOf(n) }, tall: Math.max(s.x, s.y, s.z) }); }
      if (w.light.posed.length >= MANY) continue; const i = k * 7 % a.n, data = a.poses.value.image.data as Float32Array, bones = Array.from({ length: a.joints - 1 }, (_, j) => new T.Matrix4().fromArray(data, (i * a.joints + j) * 16));
      if (!w.light.posed.length) w.tall *= bones[0].getMaxScaleOnAxis(); w.light.posed.push(bend(a.mesh.geometry, bones));
      if (!DETAILED.has(n)) continue; let f = fines.get(n);
      if (!f) { const d = await a.ready(n, '/campaign/detail/' + n + '.glb', 0); fines.set(n, f = { geometry: d.geometry, turns: bones.map((_, j) => n === 'warg' ? a.binds[j].clone().invert().multiply(d.binds[j]) : a.hinges[j - 16] && d.hinges[j - 16] ? a.hinges[j - 16].clone().invert().multiply(d.hinges[j - 16]) : a.binds[FINE(j)].clone().invert().multiply(d.binds[FINE(j)])) }); w.fine = { posed: [], whole: d.geometry.index!.array, lists: await listsOf('detail/' + n) }; }
      w.fine!.posed.push(bend(f.geometry, bones.map((m, j) => m.multiply(f!.turns[j]))));
    }
    // beasts: whatever skinned mesh stands in the yard
    const beasts: [string, T.SkinnedMesh][] = []; for (const holder of Object.values(p as unknown as Record<string, unknown>)) { const packs = (holder as { packs?: Map<string, { pool?: { mesh: T.SkinnedMesh }[]; used?: number }> })?.packs; if (packs instanceof Map) for (const [n, k] of packs) for (let i = 0; i < (k.used ?? 0); i++) { const m = k.pool?.[i]?.mesh; if (m?.visible && m.isSkinnedMesh) { beasts.push([n, m]); break; } } }
    for (const [n, m] of beasts) { if (only.length && !only.includes(n)) continue; m.updateMatrixWorld(true); m.skeleton.update(); let w = who.get(n); const geo = m.geometry;
      if (!w) { geo.computeBoundingBox(); const s = geo.boundingBox!.getSize(new T.Vector3()); const lists = await listsOf(n); who.set(n, w = { light: { posed: [], whole: geo.index!.array, lists }, tall: Math.max(s.x, s.y, s.z) }); if (DETAILED.has(n) && n !== 'wyvern' && n !== 'dornak') { const part = (await loader.loadAsync('/campaign/detail/' + n + '.glb')).scene.children[0] as T.Mesh; fines.set(n, { geometry: part.geometry, turns: [] }); w.fine = { posed: [], whole: part.geometry.index!.array, lists: await listsOf('detail/' + n) }; } }
      if (w.light.posed.length >= MANY || geo.index!.array !== w.light.whole) continue; const { bones, boneInverses } = m.skeleton, at = bones.map((b, i) => b.matrixWorld.clone().multiply(boneInverses[i]).multiply(m.bindMatrix)); if (!w.light.posed.length) w.tall *= m.matrixWorld.getMaxScaleOnAxis(); w.light.posed.push(bend(geo, at)); const f = fines.get(n); if (f) w.fine!.posed.push(bend(f.geometry, at));
    }
  }
}
/** The black shape of it from one side, k pixels to a metre. */
const N = 700; const mask = () => new Uint8Array(N * N);
function draw(out: Uint8Array, p: Points, tris: ArrayLike<number>, side: T.Matrix4, k: number, mid: T.Vector3) {
  const e = side.elements, X = new Float32Array(p.length / 3), Y = new Float32Array(p.length / 3);
  for (let i = 0; i < X.length; i++) { const x = p[i * 3] - mid.x, y = p[i * 3 + 1] - mid.y, z = p[i * 3 + 2] - mid.z; X[i] = (e[0] * x + e[4] * y + e[8] * z) * k + N / 2; Y[i] = (e[1] * x + e[5] * y + e[9] * z) * k + N / 2; }
  out.fill(0);
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t], b = tris[t + 1], c = tris[t + 2], ax = X[a], ay = Y[a], bx = X[b], by = Y[b], cx = X[c], cy = Y[c], d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(d) < 1e-9) continue;
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - .5)), x1 = Math.min(N - 1, Math.floor(Math.max(ax, bx, cx) - .5)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - .5)), y1 = Math.min(N - 1, Math.floor(Math.max(ay, by, cy) - .5));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + .5, py = y + .5, u = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / d, v = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / d; if (u >= 0 && v >= 0 && u + v <= 1) out[y * N + x] = 1; }
  }
}
const A = mask(), B = mask(), sides = [0, 1, 2, 3, 4, 5].map(i => new T.Matrix4().makeRotationX(.15 + .12 * i).multiply(new T.Matrix4().makeRotationY(i * Math.PI / 3)));
function compare(a: Skin, ta: ArrayLike<number>, b: Skin, tb: ArrayLike<number>, px: number, tall: number) {
  let both = 0, either = 0, edge = 0, worst = 1;
  a.posed.forEach((p, n) => { const box = new T.Box3().setFromArray(p), mid = box.getCenter(new T.Vector3()), s = box.getSize(new T.Vector3()), k = Math.min(px / Math.max(tall, 1e-6), N / s.length() * .98);
    for (const side of [sides[n % 6], sides[(n + 2) % 6], sides[(n + 3) % 6]]) { draw(A, p, ta, side, k, mid); draw(B, b.posed[n], tb, side, k, mid); let i2 = 0, u = 0; for (let i = 0; i < A.length; i++) { const x = A[i], y = B[i]; if (x | y) { u++; if (x & y) i2++; if (x && !(A[i - 1] & A[i + 1] & A[i - N] & A[i + N])) edge++; } } both += i2; either += u; worst = Math.min(worst, i2 / u); } });
  return { overlap: 100 * both / either, worst: worst * 100, off: (either - both) / edge };
}
closeup.on = false; const t0 = performance.now(); for (const b of ['men100', 'beasts', 'giants']) await gather(b);
console.log('| who | level | triangles | up to px | overlap % | worst view % | off px |\n|---|---|---|---|---|---|---|'); let low = 100;
const row = (n: string, l: string, tris: number, px: number, c: ReturnType<typeof compare>) => { low = Math.min(low, c.overlap); console.log(`| ${n} | ${l} | ${tris} | ${px.toFixed(0)} | ${c.overlap.toFixed(1)} | ${c.worst.toFixed(1)} | ${c.off.toFixed(2)} |`); };
for (const [n, { light, fine, tall }] of [...who].sort()) {
  const at = sizes(light.lists.map(l => l.error), !!fine), scale = tall;
  if (fine?.lists[0]) row(n, 'L1 for L0', fine.lists[0].tris.length / 3, at.first, compare(fine, fine.whole, fine, fine.lists[0].tris, at.first, scale));
  if (fine) row(n, 'L2 for L0', light.whole.length / 3, at.plain, compare(fine, fine.whole, light, light.whole, at.plain, scale));
  light.lists.forEach((l, i) => row(n, `L${3 + i} for L2`, l.tris.length / 3, at.light[i], compare(light, light.whole, light, l.tris, at.light[i], scale)));
}
console.log(`\nlowest ${low.toFixed(1)} %, ${who.size} kinds, ${((performance.now() - t0) / 1000).toFixed(0)} s`); process.exit(0);
