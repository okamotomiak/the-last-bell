// The levels of detail of people and beasts: src/game/view/lod.ts, the files in public/lod/ and scripts/make-lods.ts, which makes them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import * as T from 'three';
import { graphics, MODEL_BUDGET } from '../src/game/graphics.ts';
import { ActorBatch } from '../src/game/view/actors.ts';
import { Batch } from '../src/game/view/batch.ts';
import { DETAILED, DETAILED_KIT } from '../src/game/view/closeup.ts';
import { prepareKit } from '../src/game/view/field-kit.ts';
import { loader } from '../src/game/view/gltf.ts';
import { aim, CAST, Crowd, finery, fits, Kin, mirrored, sight, solid, type Fine } from '../src/game/view/lod.ts';
import { letGo, onLoan } from '../src/game/view/letGo.ts';
import { uniforms } from '../src/game/view/material.ts';
import { packLists, unpackLists } from '../src/game/view/lodPack.ts';
import { DRAWN } from '../src/game/view/marks.ts';

const root = new URL('../public', import.meta.url), file = (u: string) => Uint8Array.from(readFileSync(new URL(root + u)));
Object.assign(globalThis, { self: globalThis, createImageBitmap: async () => ({ width: 1, height: 1, close() {} }) });
loader.loadAsync = (async (u: string) => loader.parseAsync(file(u).buffer, '')) as typeof loader.loadAsync;
const listsOf = async (n: string) => unpackLists(file('/lod/' + n + '.bin'));

const camera = (z: number, x = 0) => { const c = new T.PerspectiveCamera(40, 16 / 9, .1, 400); c.position.set(x, 1.5, z); c.lookAt(x, 1, z - 10); return c; };
const sun = () => { const s = new T.DirectionalLight(); s.position.set(30, 40, 20); s.castShadow = true; return s; };
/** A ball of many triangles with two lighter lists, stamped at some places. */
function yard(at: [number, number, number][]) {
  const g = new T.IcosahedronGeometry(1, 20), n = g.attributes.position.count; g.setIndex(Array.from({ length: n }, (_, i) => i)); for (const [k, s] of [['aCol', 3], ['aS', 4], ['aOff', 3]] as const) g.setAttribute(k, new T.BufferAttribute(new Float32Array(n * s), s)); g.addGroup(0, n, 0);
  const b = new Batch(g, { cap: 64 }), crowd = b.crowd = new Crowd(b.mesh, solid(b.mesh)), list = (share: number) => Uint32Array.from({ length: Math.floor(n / 3 * share) * 3 }, (_, i) => i);
  b.mesh.castShadow = true; crowd.give({ corners: n, whole: n, lists: [{ error: .005, tris: list(.5) }, { error: .02, tris: list(.1) }] });
  const picture = () => { b.begin(); for (const p of at) b.put(new T.Matrix4().makeTranslation(...p)); b.end(); return (b.mesh.children as T.InstancedMesh[]).filter(m => m.visible).map(m => ({ casts: m.layers.isEnabled(CAST), drawn: m.layers.isEnabled(DRAWN), tris: m.geometry.index!.count / 3, n: m.count, at: Array.from(m.instanceMatrix.array.slice(0, m.count * 16)) })).sort((a, b) => +a.casts - +b.casts || b.tris - a.tris); }; // in whatever order they were first needed
  return { b, picture, whole: n / 3 };
}
const off = () => { sight.on = false; };

test('a file of levels comes back as it was packed', async () => {
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js'); await MeshoptDecoder.ready; const real = (await listsOf('knight')).get('')!, raw = file('/lod/knight.bin');
  const head = new DataView(raw.buffer).getUint32(4, true), sizes = (JSON.parse(new TextDecoder().decode(raw.subarray(8, 8 + head))) as Record<string, { lists: number[][] }>)[''].lists; let at = 8 + head, k = 0;
  const again = packLists({ '': real }, () => raw.slice(at, at += sizes[k++][2])); assert.deepEqual(again, raw); assert.deepEqual((await unpackLists(again)).get(''), real);
  await assert.rejects(unpackLists(new Uint8Array(20)), /Not a file/);
});

test('every list is of the model that is shipped now, lighter than the one before, and only of corners it has', async () => {
  const check = (n: string, l: Awaited<ReturnType<typeof listsOf>> extends Map<string, infer L> ? L : never, g: T.BufferGeometry) => {
    assert.ok(fits(l, g), `${n}: the model has changed, run scripts/make-lods.ts`); let last = l.whole, error = 0;
    for (const x of l.lists) { assert.ok(x.tris.length < last * .8 && x.tris.length % 3 === 0, `${n}: ${x.tris.length} after ${last}`); assert.ok(x.error > error, `${n}: errors rise`); assert.ok(x.tris.every(i => i < l.corners), `${n}: a corner it does not have`); last = x.tris.length; error = x.error; }
  };
  const has = new Set(readdirSync(new URL(root + '/lod/')).map(f => f.replace('.bin', '')));
  // People go through the game's own preparation, which adds nothing to the corners. The Dornak and the wyvern are cut up by theirs, and are held to it in the browser.
  for (const n of ['knight', 'archer', 'footman', 'orc', 'troll', 'warg', 'siegeGiant', 'warhorse', 'dog']) {
    assert.ok(has.has(n)); check(n, (await listsOf(n)).get('')!, ((await loader.loadAsync('/actors/' + n + '.glb')).scene.children[0] as T.Mesh).geometry);
    if (DETAILED.has(n)) check('detail/' + n, (await listsOf('detail/' + n)).get('')!, ((await loader.loadAsync('/campaign/detail/' + n + '.glb')).scene.children[0] as T.Mesh).geometry);
  }
  for (const n of DETAILED) assert.ok(has.has(n), n + ' has levels'); const kit = await listsOf('kit'); assert.ok(kit.size > 20); assert.equal([...(await listsOf('detail/kit')).keys()].filter(k => !DETAILED_KIT.has(k)).length, 0);
});

test('without a camera everybody is drawn whole by one mesh, and so in the field guide', () => {
  const { b, picture } = yard([[0, 0, 0], [0, 0, -50]]); off(); assert.equal(picture().length, 0); assert.equal(b.mesh.layers.mask, 1); assert.equal(b.mesh.count, 2);
  aim(camera(10), 1080); assert.ok(picture().length); assert.equal(b.mesh.layers.mask, 0, 'and with one it is not drawn as well'); off(); assert.equal(picture().length, 0); assert.equal(b.mesh.layers.mask, 1); b.dispose();
});

test('whoever is far away has fewer triangles, and each is drawn once', () => {
  const { b, picture, whole } = yard([[0, 1, 0], [0, 1, -26], [0, 1, -230]]); aim(camera(4), 1080); const all = picture(); off();
  const of = (z: number) => all.filter(h => h.drawn && h.at.some((v, i) => i % 16 === 14 && v === z)).map(h => h.tris); assert.deepEqual(of(0), [whole]); assert.equal(of(-230).length, 1); assert.ok(of(-230)[0] <= whole * .5, `${of(-230)}`); b.dispose();
});

test('on Low a few people far off do not cost a call of their own, and nobody is drawn coarser for it', () => {
  const was = graphics.now.detail, at: [number, number, number][] = [[0, 1, 0], [0, 1, -230]], look = (detail: 0 | 1 | 2 | 3) => { graphics.now.detail = detail; const { b, picture } = yard(at); aim(camera(4), 1080); const all = picture().filter(h => h.drawn); off(); b.dispose(); return all; };
  try { const low = look(0), high = look(2); assert.equal(low.length, 1); assert.equal(low[0].n, 2, 'both are there'); assert.equal(high.length, 2); assert.equal(low[0].tris, Math.max(...high.map(h => h.tris)), 'by the better of the two'); } finally { graphics.now.detail = was; }
});

test('the same place gives the same picture, whatever was looked at before', () => {
  const at = Array.from({ length: 40 }, (_, i) => [(i % 8 - 4) * 3, 1, -i * 5] as [number, number, number]), a = yard(at), b = yard(at), s = sun(); aim(camera(6), 1080, { sun: s }); const now = a.picture();
  for (const z of [60, -40, 2, 200]) { aim(camera(z, z / 9), 720, { sun: s }); b.picture(); } aim(camera(6), 1080, { sun: s }); assert.deepEqual(b.picture(), now); off(); a.b.dispose(); b.b.dispose();
});

test('those who stand still are not handed to the graphics card again, so their shadows can be kept', () => {
  const at: [number, number, number][] = [[0, 1, 0], [2, 1, -26], [0, 1, -60]], { b, picture } = yard(at); aim(camera(6), 1080, { sun: sun() }); picture(); picture();
  const versions = () => (b.mesh.children as T.InstancedMesh[]).filter(m => m.visible).map(m => [m.instanceMatrix.version, (m.geometry.attributes.iA as T.BufferAttribute).version]), before = versions(); picture(); assert.deepEqual(versions(), before);
  at[0] = [.5, 1, 0]; picture(); assert.notDeepEqual(versions(), before); off(); b.dispose();
});

test('who is out of sight is left out, but not while their shadow falls into the picture or water mirrors them', () => {
  // the camera looks down -z; the sun stands behind it on the right
  const s = sun(); s.position.set(0, 20, 40); const behind = yard([[0, 3, 9]]), far = yard([[90, 1, 9]]); aim(camera(6), 1080, { sun: s, low: 0 });
  const a = behind.picture(); assert.ok(a.length === 1 && a[0].casts && !a[0].drawn, 'only for the shadow'); assert.equal(far.picture().length, 0);
  aim(camera(6), 1080, { low: 0 }); assert.equal(behind.picture().length, 0, 'no sun, no shadow'); const over = yard([[0, 9, -6]]); assert.equal(over.picture().length, 0); aim(camera(6), 1080, { mirror: 4 }); const m = over.picture(); assert.ok(m.length === 1 && m[0].casts);
  const c = camera(6); mirrored(c); assert.ok(c.layers.isEnabled(CAST) && !c.layers.isEnabled(DRAWN)); off(); for (const y of [behind, far, over]) y.b.dispose();
});

test('the joints of the detailed model are those of the light one, turned from its rest into the other', async () => {
  type Inner = { load(n: string): Promise<void>; ready(n: string, u: string, g: number): Promise<{ binds: T.Matrix4[]; geometry: T.BufferGeometry }>; turns: T.Matrix4[]; binds: T.Matrix4[]; joints: number; nearRow(i: number): number; poses: { value: T.DataTexture }; crowd: { fine: Fine } };
  Object.assign(globalThis, { fetch: async (u: string) => { try { return new Response(file(u)); } catch { return new Response(null, { status: 404 }); } } });
  for (const n of ['knight', 'warg']) {
    const actor = new ActorBatch(), a = actor as unknown as Inner; await a.load(n); await new Promise(r => setTimeout(r, 20)); assert.ok(await a.crowd.fine.fetch() > 1e6); const fine = await a.ready(n, '/campaign/detail/' + n + '.glb', 0);
    actor.begin(); actor.start(n); const world = new T.Matrix4().makeRotationY(.7).setPosition(3, 1, -2); for (const j of [0, 1, 2, 5]) actor.set(j, world, j); actor.end(); const row = a.nearRow(0); assert.equal(row, 1); assert.equal(a.nearRow(0), 1, 'made once');
    const data = a.poses.value.image.data as Float32Array; for (const j of [0, 1, 2, 5]) { const got = new T.Matrix4().fromArray(data, (row * a.joints + j) * 16).elements, want = world.clone().multiply(fine.binds[j]).elements; got.forEach((v, i) => assert.ok(Math.abs(v - want[i]) < 2e-4, `${n} joint ${j}: ${v} for ${want[i]}`)); }
    const w = a.joints * 16; assert.deepEqual(data.slice(row * w + w - 16, row * w + w), data.slice(w - 16, w), 'the same looks'); actor.dispose();
  }
});

test('detailed models come one at a time, stay within the budget, and the one longest out of use goes first', async () => {
  const MB = 1048576, room = MODEL_BUDGET[graphics.now.detail], each = Math.floor(room / 3), log: string[] = [], make = (name: string): Fine => ({ name, px: 0, last: 0, state: 'none', bytes: 0, guess: each * MB, fetch: async () => { log.push('+' + name); return each * MB; }, drop: () => { log.push('-' + name); } });
  const [a, b, c, d] = ['a', 'b', 'c', 'd'].map(make), look = async (...f: [Fine, number][]) => { aim(camera(5), 1080); for (const [x, px] of f) finery.want(x, px); await new Promise(r => setImmediate(r)); };
  await look([a, 300], [b, 900], [c, 500]); for (let i = 0; i < 6; i++) await look([a, 300], [b, 900], [c, 500]); assert.deepEqual(log, ['+b', '+c', '+a']); assert.equal(finery.bytes, each * MB * 3);
  await look([b, 900], [c, 500], [d, 310]); await look([b, 900], [c, 500], [d, 310]); assert.equal(log.length, 3, 'a was here a moment ago, and d is hardly larger'); for (let i = 0; i < 100; i++) await look([b, 900], [c, 500], [d, 310]); assert.deepEqual(log.slice(3), ['-a', '+d']); assert.ok(finery.bytes <= room * MB);
  for (const f of [a, b, c, d]) finery.forget(f); assert.equal(finery.bytes, 0); assert.equal(finery.all.size, 0); off();
});

test('a beast draws less of its model from afar, all of it when it has lost a part, and leaves the model itself alone', async () => {
  const lists = file('/lod/warhorse.bin'); Object.assign(globalThis, { window: globalThis, fetch: async () => new Response(lists) }); const base = (await loader.loadAsync('/actors/warhorse.glb')).scene.children[0] as T.SkinnedMesh<T.BufferGeometry, T.MeshStandardMaterial>, own = base.geometry.index!, kin = new Kin('warhorse', base); await new Promise(r => setTimeout(r, 60));
  const mesh = new T.Mesh(base.geometry, new T.MeshStandardMaterial()); mesh.castShadow = true; const drawn = (z: number) => { mesh.geometry = base.geometry; mesh.visible = true; mesh.position.set(0, 0, z); aim(camera(6), 1080, { sun: sun() }); kin.fit(mesh); off(); if (!mesh.visible) return 0; mesh.onBeforeRender(null!, null!, camera(6), null!, null!, null!); return Math.min(mesh.geometry.drawRange.count, mesh.geometry.index!.count); };
  assert.equal(drawn(2), own.count); assert.ok(drawn(-150) < own.count * .4); assert.equal(drawn(400), 0, 'far behind the camera'); assert.equal(base.geometry.index, own); assert.equal(base.geometry.drawRange.count, Infinity);
  const cut = new T.BufferGeometry(); mesh.geometry = cut; mesh.position.set(0, 0, -150); aim(camera(6), 1080); kin.fit(mesh); assert.equal(mesh.geometry, cut); off(); mesh.geometry = base.geometry; kin.fit(mesh); assert.equal(mesh.geometry, base.geometry, 'no camera');
  const other = new T.Texture(); mesh.geometry = new T.BufferGeometry(); mesh.material.map = other; kin.fit(mesh); assert.equal(mesh.material.map, other, 'the picture the field guide put on it stays'); kin.dispose(); assert.ok(base.geometry.attributes.position);
  delete (globalThis as { window?: unknown }).window;
});
test('a detailed model that has just come is mixed in on a grid that moves on with every picture, and both halves make up one body', async () => {
  const g = new T.IcosahedronGeometry(1, 20), n = g.attributes.position.count; g.setIndex(Array.from({ length: n }, (_, i) => i)); for (const [k, s] of [['aCol', 3], ['aS', 4], ['aOff', 3]] as const) g.setAttribute(k, new T.BufferAttribute(new Float32Array(n * s), s)); g.addGroup(0, n, 0);
  const b = new Batch(g, { cap: 8 }), crowd = b.crowd = new Crowd(b.mesh, solid(b.mesh), { name: 'new', fetch: async () => ({ geometry: g.clone(), map: null }), free: () => {} }), seen = new Set<string>(), parts: number[] = []; aim(camera(4), 1080); b.begin(); b.put(new T.Matrix4()); b.end(); aim(camera(4), 1080); await new Promise(r => setTimeout(r, 20));
  for (let i = 0; i < 14; i++) {
    b.begin(); b.put(new T.Matrix4()); b.end(); const f = (b.mesh.children as T.InstancedMesh[]).filter(m => m.visible && m.layers.isEnabled(DRAWN)).map(m => m.geometry.attributes.iB.array[0]);
    if (i < 11) { assert.equal(f.length, 2, 'both are drawn'); assert.equal(f[0], -f[1], 'one has the pixels the other leaves out'); assert.ok(f[0] > 2 && f[0] < 3, 'marked as new'); parts.push(f[0] - 2); seen.add(uniforms.uMix.value.toArray().join()); } else assert.deepEqual(f, [0], 'then it stands alone');
  }
  assert.equal(seen.size, 4, 'every pixel has its turn'); parts.slice(1).forEach((x, i) => assert.ok(x < parts[i], 'less and less is left out')); off(); crowd.dispose();
});
test('a canvas that is given up is no longer held by what the yard draws too', () => {
  const m = new T.Material(), own = new T.Material(), yards = () => {}, dead = () => {}, add = T.EventDispatcher.prototype.addEventListener, heard: string[] = []; m.addEventListener('dispose', yards);
  const gl = onLoan({ render: () => { m.addEventListener('dispose', dead); own.addEventListener('dispose', dead); }, compile: () => { throw new Error('no'); }, dispose: () => heard.push('dispose'), forceContextLoss: () => heard.push('lost'), domElement: { isConnected: false } } as unknown as T.WebGLRenderer);
  gl.render(new T.Scene(), camera(4)); assert.throws(() => gl.compile(new T.Scene(), camera(4))); assert.equal(T.EventDispatcher.prototype.addEventListener, add, 'nothing is left behind, not even after a fault'); assert.ok(m.hasEventListener('dispose', dead));
  letGo(gl); assert.ok(!m.hasEventListener('dispose', dead) && !own.hasEventListener('dispose', dead)); assert.ok(m.hasEventListener('dispose', yards), 'the yard still listens'); assert.deepEqual(heard, ['dispose']);
});
test('lighter lists keep the picture where it was: no cross on a shield falls apart', async () => {
  /** Places spread evenly over a mesh: where, which way it faces, and which spot of the picture is there. */
  const spots = (g: T.BufferGeometry, tris: ArrayLike<number>, n: number) => {
    const { position: p, normal, uv } = g.attributes, v = [0, 1, 2].map(() => new T.Vector3()), sums: number[] = [], out: number[][] = []; let sum = 0, t = 0;
    for (let i = 0; i < tris.length; i += 3) { v.forEach((q, j) => q.fromBufferAttribute(p, tris[i + j])); sums.push(sum += v[1].sub(v[0]).cross(v[2].sub(v[0])).length()); }
    for (let k = 0; k < n; k++) { while (sums[t] < (k + .5) / n * sum) t++; let a = k * .754877 % 1, b = k * .56984 % 1; if (a + b > 1) { a = 1 - a; b = 1 - b; } const w = [1 - a - b, a, b], o = Array<number>(8).fill(0); w.forEach((x, j) => { const c = tris[t * 3 + j]; for (let q = 0; q < 3; q++) { o[q] += x * p.getComponent(c, q); o[3 + q] += x * normal.getComponent(c, q); } o[6] += x * uv.getX(c); o[7] += x * uv.getY(c); }); out.push(o); }
    return out;
  };
  /** The share of a lighter list where the picture is off by more than a twenty-fifth of its width. */
  const off = (g: T.BufferGeometry, tris: ArrayLike<number>) => {
    g.computeBoundingBox(); const cell = Math.max(...g.boundingBox!.getSize(new T.Vector3()).toArray()) / 30, at = (o: number[], d = [0, 0, 0]) => d.map((x, q) => Math.floor(o[q] / cell) + x).join(), near = new Map<string, number[][]>(); for (const o of spots(g, g.index!.array, 24000)) { const k = at(o); (near.get(k) ?? near.set(k, []).get(k)!).push(o); }
    let bad = 0, all = 0; for (const o of spots(g, tris, 1200)) { let best = Infinity; for (let i = 0; i < 27; i++) for (const w of near.get(at(o, [i % 3 - 1, Math.floor(i / 3) % 3 - 1, Math.floor(i / 9) - 1])) ?? []) if (o[3] * w[3] + o[4] * w[4] + o[5] * w[5] > .3 && Math.hypot(o[0] - w[0], o[1] - w[1], o[2] - w[2]) < cell * .9) best = Math.min(best, Math.hypot(o[6] - w[6], o[7] - w[7])); if (best < Infinity) { all++; if (best > .04) bad++; } } return bad / all;
  };
  const lists = await listsOf('kit'), kit = prepareKit((await loader.loadAsync('/kit/people.glb')).scene);
  for (const n of ['person_heater', 'person_round', 'person_tower']) for (const l of lists.get(n)!.lists) { const x = off(kit.get(n)!.geometry, l.tris); assert.ok(x < .06, `${n} ${l.tris.length / 3}: ${x}`); }
  for (const n of ['guard', 'knight', 'orc']) { const { geometry } = await (new ActorBatch() as unknown as { ready(n: string, u: string, g: number): Promise<{ geometry: T.BufferGeometry }> }).ready(n, `/actors/${n}.glb`, 0); for (const l of (await listsOf(n)).get('')!.lists) { const x = off(geometry, l.tris); assert.ok(x < .06, `${n} ${l.tris.length / 3}: ${x}`); } }
});

test('a detailed person bends over as wide a stretch as the plain one, so no strap or cloak is pulled out of a narrow strip', async () => {
  // How fast the joints change on the way from corner to corner: the steepest thousandth of all edges, for a body one high.
  const steep = async (url: string) => {
    const g = ((await loader.loadAsync(url)).scene.children[0] as T.Mesh).geometry, p = g.attributes.position, b = g.attributes._bones, w = g.attributes._blend, idx = g.index!, all: number[] = [];
    const row = (i: number) => { const r = new Float32Array(48); for (let k = 0; k < 4; k++) r[b.getComponent(i, k)] += w.getComponent(i, k); return r; };
    for (let t = 0; t < idx.count; t++) { const i = idx.getX(t), j = idx.getX(t % 3 === 2 ? t - 2 : t + 1), A = row(i), B = row(j); let d = 0; for (let k = 0; k < 48; k++) d += Math.abs(A[k] - B[k]) / 2; all.push(d / Math.max(.004, Math.hypot(p.getX(i) - p.getX(j), p.getY(i) - p.getY(j), p.getZ(i) - p.getZ(j)))); }
    all.sort((x, y) => x - y); return all[Math.floor(all.length * .999)];
  };
  for (const n of ['siegeGiant', 'stealthGrappler', 'troll', 'pikeman', 'griffinKnight', 'axeman', 'orc', 'shield']) { const plain = await steep(`/actors/${n}.glb`), fine = await steep(`/campaign/detail/${n}.glb`); assert.ok(fine < plain, `${n}: ${fine.toFixed(1)} against ${plain.toFixed(1)}`); }
});
