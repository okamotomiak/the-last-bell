import test from 'node:test';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Mesh, SkinnedMesh, Texture, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import sharp from 'sharp';
import { loadLeads } from '../src/game/campaign/leads.js';
import { company } from '../src/game/campaign/company.js';

const cast = ['Aldwyn', 'Brannoc', 'Ilse', 'Mardek', 'Teodor', 'Varen'];
// Node has no ImageBitmap. Decode the embedded image separately, leaving
// Three's parsing of every mesh attribute and bind transform intact.
const parser = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(() => ({
  name: 'localTexture',
  loadTexture: async () => new Texture(),
}));

async function read(url: string) {
  const bytes = readFileSync(new URL('../public' + url, import.meta.url));
  return parser.parseAsync(Uint8Array.from(bytes).buffer, '');
}

test('six distinct campaign leads carry their own texture, dialogue skeleton and measured face', async () => {
  const models = (await loadLeads({ loadAsync: read })) as Record<string, Mesh>;
  assert.deepEqual(Object.keys(models).sort(), cast);
  const faces = JSON.parse(readFileSync(new URL('../art/feast/landmarks.json', import.meta.url), 'utf8'));
  const textures = new Set<string>();
  const troupe = company(models);
  for (const name of cast) {
    const id = name.toLowerCase();
    const model = models[name];
    const raw = readFileSync(new URL('../public/campaign/cast/' + id + '.glb', import.meta.url));
    const end = 20 + raw.readUInt32LE(12);
    const meta = JSON.parse(raw.subarray(20, end).toString());
    const image = meta.bufferViews[meta.images[0].bufferView];
    const start = end + 8 + image.byteOffset;
    const jpg = raw.subarray(start, start + image.byteLength);
    const info = await sharp(jpg).metadata();
    assert.equal(info.width, 1536);
    assert.equal(info.height, 1536);
    textures.add(createHash('sha256').update(jpg).digest('hex'));
    assert.equal(model.userData.role, id);
    for (const part of ['lip', 'eyes', 'mouthX', 'halfMouth', 'left', 'right'])
      assert.equal(model.userData[part], faces[id][part]);
    const { position, _bones, _blend } = model.geometry.attributes;
    assert.ok(model.geometry.index!.count / 3 <= 31000);
    for (let i = 0; i < position.count; i++) {
      let w = 0;
      for (let j = 0; j < 4; j++) {
        assert.ok(_bones.getComponent(i, j) < 14);
        w += _blend.getComponent(i, j);
      }
      assert.ok(Math.abs(1 - w) < 1e-6);
    }
    const root = troupe.place(name, 0, 0, 0, 2, { talk: true, mouth: 0.65, gesture: 0.72, look: 0.4 });
    if (name === 'Varen') troupe.grasp(name, new Vector3(0.37, 1.14, 0.37), 1);
    root.updateMatrixWorld(true);
    const actor = root.children[0] as SkinnedMesh;
    assert.equal(root.userData.eyeHeight, faces[id].eyes);
    assert.equal(actor.skeleton.bones.length, 14);
    assert.equal(actor.morphTargetInfluences![0], 0.65);
    actor.skeleton.update();
    actor.computeBoundingBox();
    assert.ok(Math.abs(actor.boundingBox!.min.y) < 0.01 && Math.abs(actor.boundingBox!.max.y - 1) < 0.03, name);
    assert.equal(troupe.place(name, 0, 0, 0, 3), root);
    assert.equal(actor.morphTargetInfluences![0], 0);
  }
  troupe.dispose();
  assert.equal(textures.size, cast.length);
});

test('missing, swapped and malformed leads fall back individually without blocking the rest of the scene', async () => {
  const models = await loadLeads({
    loadAsync: async (url: string) => {
      if (url.endsWith('ilse.glb')) throw Error('Unavailable');
      const gltf = await read(url.replace('teodor.glb', 'varen.glb'));
      if (url.endsWith('aldwyn.glb')) gltf.scene.children[0].userData.inverseBind.pop();
      return gltf;
    },
  });
  assert.deepEqual(Object.keys(models).sort(), ['Brannoc', 'Mardek', 'Varen']);
  const troupe = company({ ...models, goodwife: (await read('/actors/goodwife.glb')).scene.children[0] });
  const actor = troupe.place('Ilse', 0, 0, 0, 0);
  assert.equal(actor.userData.eyeHeight, undefined);
  assert.equal((actor.children[0] as SkinnedMesh).skeleton.bones.length, 14);
  troupe.dispose();
});
