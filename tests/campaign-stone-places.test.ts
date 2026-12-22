import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { InstancedMesh, PerspectiveCamera, Texture, Scene, Object3D, Matrix4 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GroundContacts } from '../src/game/campaign/outcrops.ts';
import { millContact, valleyStones } from '../src/game/campaign/stonePlaces.js';
import { creek } from '../src/game/campaign/land.js';
import { sequence } from '../src/game/campaign/reel.ts';
import { roadCompany } from '../src/game/campaign/roadCompany.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(() => ({ name: 'TestMaps', loadTexture: async () => new Texture() }));
const bytes = readFileSync(new URL('../public/actors/villager.glb', import.meta.url));
const villager = (await loader.parseAsync(Uint8Array.from(bytes).buffer, '')).scene.children[0];

function render(low: boolean, atlas = true) {
  const kit = atlas ? { outcrops: new Texture() } : {};
  const set = roadCompany({ kit, props: {}, low }, { villager }, {});
  const camera = new PerspectiveCamera(40, 16 / 9, 0.1, 100);
  return {
    shot(id: string, progress = 0.38): Scene {
      const cue = sequence(parseInt(id), id.includes('e')).find((c) => c.id === id)!;
      const t = progress * 5;
      return set.film(camera, { cue, progress, time: t, mouth: 0 }, false, t).scene;
    },
    dispose: set.dispose,
  };
}

function meshes(root: Object3D) {
  const batches: InstancedMesh[] = [];
  root.traverse((obj) => {
    if (!(obj instanceof InstancedMesh)) return;
    assert.ok(obj.instanceMatrix.array.every(Number.isFinite));
    batches.push(obj);
  });
  return batches;
}

test('Millford wakes stay on the exposed stones and the abbey cart path is clear', () => {
  const scene = new Scene(),
    ground = new GroundContacts(128, 512);
  const sets = valleyStones({ outcrops: new Texture() }, scene, ground, () => 1.6, false)!;
  assert.ok(millContact(creek(16.44) + 0.56, 16.44, 1) < 1e-8);
  assert.equal(millContact(-35, 0, 0.48), 0.48);
  assert.equal(millContact(-21.5, 16.44, 0), 0);
  const batches = meshes(scene);
  assert.ok(batches.length > 3);
  for (const m of batches)
    for (let i = 0; i < m.count; i++) {
      const transform = new Matrix4();
      m.getMatrixAt(i, transform);
      const box = m.geometry.boundingBox!.clone().applyMatrix4(transform);
      if (box.min.x < -35) assert.ok(box.max.z < 21.36 || box.min.z > 22.44);
    }
  sets.dispose();
  assert.equal(scene.children.length, 0);
  assert.equal(
    valleyStones({}, scene, ground, () => 0, true),
    undefined,
  );
});

test('cut and rewind preserve the three marks, attached shadow and village reveal', () => {
  const set = render(false);
  const marks = ['Thorn', 'Split tip', 'Double cut'];
  for (const id of ['6b1-0', '14e0-1', '13e2-0']) {
    const scene = set.shot(id);
    const keys = marks.map((name) => {
      const marker = scene.getObjectByName(name)!;
      assert.ok(marker.userData.foot.parent === marker);
      const mat = meshes(marker)[0].material;
      assert.ok(!Array.isArray(mat));
      return mat.customProgramCacheKey();
    });
    assert.equal(new Set(keys).size, 3);
  }
  const marker = set.shot('13e2-0').getObjectByName('Thorn')!;
  assert.equal(marker.parent?.visible, true);
  set.shot('13e2-1');
  assert.equal(marker.parent?.visible, false);
  set.shot('13e2-0');
  assert.equal(marker.parent?.visible, true);
  set.dispose();
});

test('rock dressing follows both tomb visits and both sides of the gorge on live tiers', () => {
  for (const low of [false, true]) {
    const set = render(low);
    for (const id of ['14b0-0', '8b1-0', '9b1-0', '9e1-0', '10b1-0', '11b1-0', '12b1-0', '7e1-0', '11e1-0']) {
      const scene = set.shot(id);
      const group = scene.children.find((o) => o.name.startsWith('Stonework:'));
      assert.ok(group, id);
      assert.ok(meshes(group).length >= 1, id);
    }
    set.dispose();
  }
  const fallback = render(true, false);
  const winter = fallback.shot('14e0-1');
  for (const name of ['Thorn', 'Split tip', 'Double cut']) {
    const material = meshes(winter.getObjectByName(name)!)[0].material;
    assert.ok(!Array.isArray(material));
    const shader = { vertexShader: '', fragmentShader: '#include <map_fragment>' };
    Reflect.apply(material.onBeforeCompile, material, [shader]);
    assert.match(shader.fragmentShader, /float d=min\(lineCut/);
    assert.ok(!shader.fragmentShader.includes('d=1.;'));
  }
  fallback.dispose();
});
