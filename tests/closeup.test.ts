// The detailed models of people: only for somebody looked at closely, and gone again afterwards.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as T from 'three';
import { ActorBatch } from '../src/game/view/actors.ts';
import { Closeup, closeup, DETAILED, DETAILED_KIT } from '../src/game/view/closeup.ts';
import { loader } from '../src/game/view/gltf.ts';

const settled = () => new Promise(r => setImmediate(r));
const head = (path: string) => { const b = readFileSync(new URL('../public/' + path + '.glb', import.meta.url)); return JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))); };

const triangles = (j: ReturnType<typeof head>, mesh = 0) => j.accessors[j.meshes[mesh].primitives[0].indices].count / 3;

for (const name of DETAILED) test(`the detailed ${name} moves on the same joints as the light one`, () => {
  const [light, fine] = ['actors/', 'campaign/detail/'].map(d => head(d + name));
  assert.ok(triangles(fine) > 1.3 * triangles(light));
  const [a, b] = [light, fine].map(j => j.nodes[0].extras ?? j.meshes[0].extras);
  assert.deepEqual(a.joints, b.joints); assert.deepEqual(a.parents, b.parents);
  const [p, q] = [a, b].map(x => [...(x.rest ?? []), ...(x.inverseBind ?? []).flat()] as number[]);
  assert.ok(p.length > 30); assert.equal(p.length, q.length);
  p.forEach((v, i) => assert.ok(Math.abs(v - q[i]) < .06, `number ${i}`));
});

test('every detailed weapon and engine part fills the room of the light one', () => {
  const kit = head('field-kit');
  for (const name of DETAILED_KIT) {
    const fine = head('campaign/detail/kit/' + name), at = kit.nodes.findIndex((n: { name: string }) => n.name === name), mesh = kit.nodes[at].mesh;
    assert.equal(fine.nodes[0].name, name); assert.ok(triangles(fine) > 2 * triangles(kit, mesh), name);
    const [a, b] = [[kit, mesh], [fine, 0]].map(([j, m]) => { const { min, max } = j.accessors[j.meshes[m].primitives[0].attributes.POSITION]; return [...min, ...max] as number[]; });
    a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < .1, `${name}: ${a} and ${b}`));
  }
});

test('a detailed animal takes the place of the light one and gives it back', async t => {
  const good = loader.loadAsync, warn = console.warn;
  t.after(() => { loader.loadAsync = good; closeup.on = false; console.warn = warn; });
  const model = () => new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial({ map: new T.Texture() }));
  let come: (v: unknown) => void = () => {}; loader.loadAsync = () => new Promise(r => { come = r as typeof come; });
  const light = model(), fine = model(), freed: unknown[] = []; let worn = light;
  const c = new Closeup('dog', { now: () => worn, make: scene => scene.children[0] as typeof light, wear: m => { worn = m; }, free: m => { freed.push(m); } });
  const arrive = async (m: T.Mesh) => { come({ scene: new T.Group().add(m) }); await settled(); };
  closeup.on = true; c.tick(true); await arrive(fine); assert.equal(worn, fine);
  c.tick(false); assert.equal(worn, fine, 'it has not had a picture yet'); c.tick(true); assert.equal(worn, fine);
  c.tick(false); assert.equal(worn, light); assert.deepEqual(freed, [fine]);
  // left, and looked at again, before the first file arrived: only the second one counts
  c.tick(true); const first = come; c.tick(false); c.tick(true); const [late, last] = [model(), model()];
  first({ scene: new T.Group().add(late) }); await settled(); assert.equal(worn, light); assert.equal(freed.at(-1), late);
  await arrive(last); assert.equal(worn, last); c.tick(true); closeup.on = false; c.tick(true); assert.equal(worn, light);
});

test('the detailed model is worn while the guide looks closely, and handed back when it does not', async t => {
  const good = loader.loadAsync, win = globalThis as { window?: unknown }, had = win.window, asked: string[] = [];
  win.window ??= {};
  t.after(() => { loader.loadAsync = good; closeup.on = false; if (had === undefined) delete win.window; });
  loader.loadAsync = async url => {
    asked.push(url);
    const g = new T.BoxGeometry(), n = g.attributes.position.count, scene = new T.Group();
    g.setAttribute('_bones', new T.BufferAttribute(new Uint8Array(4 * n), 4));
    g.setAttribute('_blend', new T.BufferAttribute(new Uint8Array(4 * n).fill(255).map((v, i) => i % 4 ? 0 : v), 4, true));
    const mesh = new T.Mesh(g, new T.MeshStandardMaterial({ map: new T.Texture() }));
    mesh.userData.inverseBind = head('actors/footman').nodes[0].extras.inverseBind; scene.add(mesh);
    return { scene } as unknown as Awaited<ReturnType<typeof good>>;
  };
  const b = new ActorBatch(), draw = async (times = 1) => { for (let i = 0; i < times; i++) { b.begin(); b.start('footman'); b.end(); await settled(); } };
  await draw(3);
  const light = b.mesh.geometry;
  assert.deepEqual(asked, ['/actors/footman.glb'], 'a battle asks for the light one only');
  closeup.on = true; await draw(3);
  assert.deepEqual(asked.slice(1), ['/campaign/detail/footman.glb'], 'once');
  const fine = b.mesh.geometry; assert.notEqual(fine, light);
  let gone = 0; fine.addEventListener('dispose', () => gone++); b.hide!.addEventListener('dispose', () => gone++);
  closeup.on = false; await draw();
  assert.equal(b.mesh.geometry, light); assert.equal(gone, 2, 'mesh and picture are let go');
  // gone from the picture, while the guide shows somebody else
  closeup.on = true; await draw(2); assert.notEqual(b.mesh.geometry, light);
  b.begin(); b.end(); b.begin(); assert.equal(b.mesh.geometry, light);
  // left before the file arrived
  closeup.on = true; b.start('footman'); b.end(); closeup.on = false; b.begin(); await settled(); assert.equal(b.mesh.geometry, light);
  b.dispose();
});
