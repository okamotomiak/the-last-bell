import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Box3, Group, Mesh, Raycaster, Scene, Texture, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import sharp from 'sharp';
import { lip, wineRadius } from '../src/game/campaign/regalia.js';
import { highTable } from '../src/game/campaign/table.js';

const bytes = readFileSync(new URL('../public/campaign/tableware.glb', import.meta.url));
const length = bytes.readUInt32LE(12);
const doc = JSON.parse(bytes.toString('utf8', 20, 20 + length));
const models = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .register(() => ({ name: 'OfflineMaps', loadTexture: async () => new Texture() }))
  .parseAsync(Uint8Array.from(bytes).buffer, '');

test('the complete table loads offline with artist credits and embedded textures', async () => {
  const { scene } = await models;
  assert.deepEqual(scene.children.map((c) => c.name).sort(), [
    'cup',
    'fruit',
    'jug',
    'knife',
    'loaf',
    'platter',
    'wax',
  ]);
  const credits = readFileSync(new URL('../public/campaign/TABLEWARE-CREDITS.txt', import.meta.url), 'utf8');
  for (const name of ['Aparicio Silva 3D', 'GetDeadEntertainment', 'GameWorldStudio'])
    assert.ok(credits.includes(name));
  assert.equal(credits.match(/https:\/\/sketchfab\.com\/3d-models\//g)?.length, 4);
  // The second one only names the unpacked size.
  assert.equal(doc.buffers.filter((b: { extensions?: object }) => !b.extensions).length, 1);
  assert.ok(doc.buffers.every((b: { uri?: string }) => b.uri === undefined));
  assert.ok(doc.images.length > 0);
  for (const image of doc.images) {
    const view = doc.bufferViews[image.bufferView],
      offset = 28 + length + view.byteOffset;
    const { width, height } = await sharp(bytes.subarray(offset, offset + view.byteLength)).metadata();
    assert.ok(width && height && Math.max(width, height) <= 1536);
  }
});

test('Varen’s grip clears the stem and the wine reaches the inside of the gold bowl without crossing its outer wall', async () => {
  const { scene } = await models;
  const cup = scene.getObjectByName('cup') as Mesh;
  const b = new Box3().setFromObject(cup);
  assert.ok(Math.abs(b.min.y) < 1e-6 && Math.abs(b.max.y - 0.25) < 1e-6);
  assert.equal(cup.geometry.index!.count / 3, 8284);
  const ray = new Raycaster(),
    profile = cup.userData.profile;
  for (const y of [0.05, 0.066, 0.082, 0.098]) {
    ray.set(new Vector3(0, y, 0), new Vector3(1, 0, 0));
    const r = ray.intersectObject(cup)[0].distance;
    assert.ok(r > 0.008 && r < 0.018);
  }
  for (let i = 0; i <= 59; i++) {
    const y = 0.159 + i / 1000;
    const wine = wineRadius(y, profile) + 0.0006;
    for (let k = 0; k < 8; k++) {
      const a = ((k + 0.25) * Math.PI) / 4;
      ray.set(new Vector3(0, y, 0), new Vector3(Math.cos(a), 0, Math.sin(a)));
      const hits = ray.intersectObject(cup);
      assert.ok(hits.length >= 2 && hits[0].distance <= wine && hits.at(-1)!.distance > wine, 'bowl section at ' + y);
    }
  }
});

test('both story pours use the packed pitcher and chalice, keep the spout connected and clear the table on landing', async () => {
  const { scene: kit } = await models;
  const asset = kit.getObjectByName('cup') as Mesh;
  for (const quality of [true, false]) {
    const scene = new Scene(),
      table = highTable(scene, quality, kit);
    const pot = scene.getObjectByName('jug')!,
      grip = new Vector3(),
      hand = new Vector3();
    const king = scene.children.find((c) => c.name === 'cup' && c.position.x < 0 && c.position.x > -1)!;
    const cup = king.children[0] as Mesh,
      wine = king.children[1];
    assert.equal(cup.geometry, asset.geometry);
    assert.notEqual(cup.material, asset.material);
    assert.equal(table.candle(0, 0, 0.4), true);
    for (const [id, shot] of [
      ['1b2-0', 'wine'],
      ['3e2-2', 'throne'],
    ]) {
      for (const t of [0, 0.5, 1.25, 2, 2.38, 2.8, 3, 3.23, 3.4, 4]) {
        table.stage({ id, shot }, t, grip, hand);
        const b = new Box3().setFromObject(pot, true);
        assert.ok(b.min.y >= -1e-6);
        if (t >= 3.4) assert.ok(b.min.y < 1e-6);
        assert.ok(Math.abs(wine.scale.x - wineRadius(wine.position.y, asset.userData.profile) - 0.0006) < 1e-6);
        if (t >= 0.5 && t <= 2.38) {
          const stream = scene.children.find((c) => (c as Mesh).geometry?.type === 'CylinderGeometry') as Mesh;
          const tip = pot.localToWorld(lip.clone());
          const top = new Vector3().fromBufferAttribute(stream.geometry.attributes.position, 0);
          assert.ok(stream.visible && top.distanceTo(tip) < 0.01);
        }
      }
    }
    table.dispose();
  }
});

test('a missing or incomplete table keeps the original working service', async () => {
  const { scene: kit } = await models;
  const broken = kit.clone();
  broken.getObjectByName('cup')!.userData.profile[1] = null;
  for (const source of [undefined, new Group(), broken]) {
    const scene = new Scene(),
      table = highTable(scene, true, source);
    table.stage({ id: '1b2-0', shot: 'wine' }, 1, new Vector3(), new Vector3());
    assert.ok(scene.getObjectByName('jug')!.visible);
    assert.equal(table.candle(1, 0, 0.27), false);
    table.dispose();
  }
});
