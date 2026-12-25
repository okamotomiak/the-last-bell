// The detailed models of people: only for somebody looked at closely, and gone again afterwards.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as T from 'three';
import { ActorBatch } from '../src/game/view/actors.ts';
import { closeup, DETAILED } from '../src/game/view/closeup.ts';
import { loader } from '../src/game/view/gltf.ts';

const settled = () => new Promise(r => setImmediate(r));
const head = (path: string) => { const b = readFileSync(new URL('../public/' + path + '.glb', import.meta.url)); return JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))); };

for (const name of DETAILED) test(`the detailed ${name} moves on the same joints as the light one`, () => {
  const light = head('actors/' + name), fine = head('campaign/detail/' + name);
  const triangles = (j: typeof light) => j.accessors[j.meshes[0].primitives[0].indices].count / 3;
  assert.ok(triangles(fine) > 2 * triangles(light));
  const [a, b] = [light, fine].map(j => (j.nodes[0].extras.inverseBind as number[][]).flat());
  assert.equal(a.length, b.length);
  a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < .06, `joint ${i >> 4}`));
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
