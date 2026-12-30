// Makes the lighter levels of everybody: other lists of triangles over the corners a model already has, in public/lod/.
// The models themselves are only read. Run it again after any of them is packed anew, or the game goes back to the whole model:
//   npm i --no-save meshoptimizer && node --experimental-strip-types --no-warnings scripts/make-lods.ts [name …]
// See src/game/view/lodPack.ts for what is in a file, and src/game/view/lod.ts for who is drawn with which.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import * as T from 'three';
import { loader } from '../src/game/view/gltf.ts';
import { ActorBatch } from '../src/game/view/actors.ts';
import { inOrder, prepareKit } from '../src/game/view/field-kit.ts';
import { DETAILED, DETAILED_KIT } from '../src/game/view/closeup.ts';
import type { Body } from '../src/game/view/beastRig.ts';
import { breakable } from '../src/game/view/dornakDeck.ts';
import { gapes } from '../src/game/view/jaws.ts';
import { paviseShape } from '../src/game/view/pavise.ts';
import { guardGear } from '../src/game/view/variety.ts';
import { Kit } from '../src/game/view/shapes.ts';
import { packLists, type List } from '../src/game/view/lodPack.ts';
const { MeshoptEncoder } = await import('meshoptimizer' as string) as { MeshoptEncoder: { ready: Promise<void>; encodeGltfBuffer(b: Uint8Array, count: number, size: number, mode: string): Uint8Array; reorderMesh(i: Uint32Array, triangles: boolean, size: boolean): [Uint32Array, number] } };
// The one three.js ships, which has no types.
const { MeshoptSimplifier } = await import('three/addons/libs/meshopt_simplifier.module.js' as string) as { MeshoptSimplifier: { ready: Promise<void>; simplifyWithAttributes(i: Uint32Array, p: Float32Array, ps: number, a: Float32Array, as: number, w: number[], lock: null, count: number, error: number, flags: string[]): [Uint32Array, number] } };
await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready]);

/** How far a level may lie off the model, as a share of its largest measure. A level is used once that is less than a pixel or so. */
const LIGHT = [.0055, .0115, .028], /** the second is for the shadows of beasts */ FINE = [.0019, .009], KIT = [.008, .022, .05], TRIM = [.015, .05, .12];
const MOST = 26000;
const root = new URL('../public', import.meta.url), g = globalThis as Record<string, unknown>;
g.self = globalThis; g.createImageBitmap = async () => ({ width: 1, height: 1 });
const open = async (url: string) => loader.parseAsync(Uint8Array.from(await readFile(new URL(root + url))).buffer, '');
loader.loadAsync = open as typeof loader.loadAsync;

/** All that must not smear when corners are merged: which way a corner faces, its place in the picture, its joints and what it is made of. */
function lists(geo: T.BufferGeometry, errors: number[], joints: number): List[] {
  const { position: p, normal: n, uv, aS } = geo.attributes, ids = geo.attributes._bones ?? geo.attributes.skinIndex, by = geo.attributes._blend ?? geo.attributes.skinWeight;
  const count = p.count, own = Math.min(joints, 26), k = 6 + own, at = new Float32Array(count * k), pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < 3; j++) { pos[i * 3 + j] = p.getComponent(i, j); at[i * k + j] = n.getComponent(i, j); }
    if (uv) { at[i * k + 3] = uv.getX(i); at[i * k + 4] = uv.getY(i); } if (aS) at[i * k + 5] = aS.getY(i);
    // Joints beyond the twenty-sixth share a column with one far from them in the list.
    if (ids && by) for (let j = 0; j < 4; j++) at[i * k + 6 + ids.getComponent(i, j) % own] += by.getComponent(i, j);
  }
  // Without a heavy hand on the picture, corners are merged across its seams, and a cross on a shield falls apart. Things carried are painted more boldly than people.
  const paint = own ? 5 : 8, weights = [.4, .4, .4, paint, paint, .1, ...Array<number>(own).fill(.3)], whole = Uint32Array.from(geo.index!.array), out: List[] = [];
  for (const error of errors) {
    let [tris, e] = MeshoptSimplifier.simplifyWithAttributes(whole, pos, 3, at, k, weights, null, 0, error, ['Permissive', 'Prune']);
    // A detailed model that is rough all over gives up a little more, or its second level would be as heavy as itself.
    if (error < .003) for (let more = error * 1.25; tris.length > MOST * 3 && more < .006; more *= 1.25) [tris, e] = MeshoptSimplifier.simplifyWithAttributes(whole, pos, 3, at, k, weights, null, 0, more, ['Permissive', 'Prune']);
    if (tris.length < 24 || tris.length > .75 * (out.at(-1)?.tris.length ?? whole.length)) continue; // hardly lighter than the one before
    // In the order a graphics card likes best. That numbers the corners anew, so number them back.
    const [map] = MeshoptEncoder.reorderMesh(tris, true, false), back = new Uint32Array(count); map.forEach((to, from) => { if (to !== 0xffffffff) back[to] = from; });
    out.push({ error: Math.max(e, error * .5), tris: tris.map(i => back[i]) });
  }
  return out;
}
const encode = (tris: Uint32Array) => MeshoptEncoder.encodeGltfBuffer(new Uint8Array(tris.buffer, tris.byteOffset, tris.byteLength), tris.length, 4, 'TRIANGLES');
const only = process.argv.slice(2), wanted = (n: string) => !only.length || only.includes(n);
let bytes = 0;
async function save(file: string, models: Record<string, { corners: number; whole: number; lists: List[] }>) {
  const data = packLists(models, encode), to = new URL(root + '/lod/' + file + '.bin'); await mkdir(new URL('.', to), { recursive: true }); await writeFile(to, data); bytes += data.length;
  for (const [n, m] of Object.entries(models)) console.log(`${file}${n === '' ? '' : ':' + n}`.padEnd(34), String(m.whole / 3).padStart(6), m.lists.map(l => `${l.tris.length / 3} @${l.error.toFixed(4)}`).join('   '));
}
const model = (geo: T.BufferGeometry, errors: number[], joints = 0) => ({ corners: geo.attributes.position.count, whole: geo.index!.count, lists: lists(geo, errors, joints) });

for (const f of (await readdir(new URL(root + '/actors/'))).filter(f => f.endsWith('.glb')).sort()) {
  const name = f.slice(0, -4), actor = new ActorBatch(); if (!wanted(name)) continue;
  for (const [url, file, errors] of [['/actors/', name, LIGHT], ...(DETAILED.has(name) ? [['/campaign/detail/', 'detail/' + name, FINE]] : [])] as [string, string, number[]][]) {
    const part = (await open(url + name + '.glb')).scene.children[0] as T.Mesh, person = !!part?.geometry?.attributes._bones;
    if (!part?.geometry?.index) { console.log('left out', name); continue; }
    if (name === 'dornak') breakable(part as unknown as Body); if (name === 'wyvern') gapes(part as unknown as Body); // which the game does as well
    if (!person) { await save(file, { '': model(part.geometry, errors, part.geometry.attributes.skinIndex ? 60 : 0) }); continue; }
    // People as the game wears them, with the finer joints and the hinges in the elbows.
    const worn = await (actor as unknown as { ready(n: string, u: string, g: number): Promise<{ geometry: T.BufferGeometry }> }).ready(name, url + name + '.glb', 0);
    await save(file, { '': model(worn.geometry, errors === FINE ? FINE.slice(0, 1) : errors, 60) });
  }
}
if (wanted('kit')) {
  const kit: Parameters<typeof save>[1] = {};
  for (const url of [...['yard', 'people', 'engines', 'town', 'land'].map(p => `/kit/${p}.glb`) /* the packs the game itself loads, see scripts/pack-kit.mjs */, '/reinforce-kit.glb', '/lance.glb']) for (const [name, { geometry }] of prepareKit((await open(url)).scene)) if (geometry.index && geometry.index.count > 900 && /^(person|part|engine)_/.test(name)) { const m = model(geometry, KIT); if (m.lists.length) kit[name] = m; else console.log('nothing lighter:', name, geometry.index.count / 3); }
  // The beards and plumes of the guards are made in the game, and are far finer than anybody can see.
  for (let i = 0; i < 12; i++) { const g = guardGear(i); if (g) kit['trim_' + i] = model(g, TRIM); }
  { const k = new Kit(); paviseShape(k); const g = k.done(); g.setIndex(inOrder(g)); kit.made_pavise = model(g, KIT); }
  await save('kit', kit);
  const fine: typeof kit = {}; for (const name of DETAILED_KIT) { const m = prepareKit((await open('/campaign/detail/kit/' + name + '.glb')).scene).get(name); if (m) fine[name] = model(m.geometry, [.001, .003]); }
  await save('detail/kit', fine);
}
console.log((bytes / 1024).toFixed(0) + ' KB'); process.exit(0);
