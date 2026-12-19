import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { unpack, weaveList } from '../src/game/campaign/weave.js';
import { layers, retained } from '../src/game/campaign/living/cues.js';
import { sequence } from '../src/game/campaign/reel.ts';
import { standards } from '../src/game/campaign/standards.js';
import { dressFigure } from '../src/game/campaign/costume.js';
import * as THREE from 'three';

function asset(key: string) {
  const file = readFileSync(new URL('../public/campaign/weave/' + key + '.bin', import.meta.url));
  return new Uint8Array(file).buffer;
}
function delta(a: Float32Array, b: Float32Array) {
  return Math.sqrt(a.reduce((v, x, i) => v + (x - b[i]) ** 2, 0) / a.length);
}
test('weave caches stay continuous on a loop, a seek and a reverse scrub', () => {
  for (const [key, n] of Object.entries({ dry: 759, wet: 759, hall: 1716, flag: 693, lite: 693 })) {
    const bytes = asset(key);
    const frames =
      key === 'lite'
        ? (bytes.byteLength / 4 - 7 * n) / 48
        : (bytes.byteLength / (n * 3) - 8) / (key === 'flag' ? 2 : 1);
    const period = (frames - 1) / (key === 'lite' ? 8 : 24) - 1;
    const read = unpack(key, bytes);
    const start = read(0).slice();
    assert.equal(start.length, n * 3);
    assert.ok(delta(start, read(period - 1e-6)) < 1e-5);
    assert.ok(delta(start, read(0.33)) > 0.0001);
    assert.ok(delta(start, read(-period)) < 1e-6);
    assert.deepEqual(start, read(0));
    assert.throws(() => unpack(key, bytes.slice(0, 48)));
  }
});
test('rain damps the free hem without detaching the collar', () => {
  function motion(key: string) {
    const read = unpack(key, asset(key));
    let total = 0;
    const prev = read(0).slice();
    for (let i = 1; i < 480; i++) {
      const p = read(i / 24);
      assert.equal(p[0], 0);
      total += delta(prev, p);
      prev.set(p);
    }
    return total;
  }
  assert.ok(motion('wet') < motion('dry') * 0.75);
});
test('the compact rig follows the simulated flag and leaves the pole fixed', () => {
  const flag = unpack('flag', asset('flag')),
    lite = unpack('lite', asset('lite'));
  assert.ok(asset('lite').byteLength < asset('flag').byteLength / 40);
  let difference = 0;
  for (let i = 0; i < 160; i++) difference += delta(flag(i / 8), lite(i / 8));
  assert.ok(difference / 160 < 0.025);
  const scene = new THREE.Scene(),
    pole = new THREE.Object3D(),
    camera = new THREE.PerspectiveCamera();
  assert.equal(
    standards(scene, [pole], {}, (o: unknown) => o),
    undefined,
  );
  assert.equal(pole.visible, true);
  const draw = standards(scene, [pole], { flag, lite, silk0: new THREE.Texture() }, (o: unknown) => o)!;
  const cloth = scene.children.at(-1) as THREE.Mesh;
  const positions = cloth.geometry.attributes.position;
  for (const z of [1, 9, 14, 7, 11, 6]) {
    camera.position.z = z;
    draw(z / 4, camera);
    for (let j = 0; j <= 20; j++) {
      assert.equal(positions.getX(j * 33), 0);
      assert.ok(Math.abs(positions.getY(j * 33) - 1.06 * (1 - j / 20)) < 1e-5);
    }
  }
});
test('every rain scene has the wet bake, reduced quality avoids full caches', () => {
  for (let stop = 1; stop <= 15; stop++) {
    for (const end of [false, true])
      for (const cue of sequence(stop, end)) {
        const { weather } = layers(cue.id);
        if (weather && !Object.hasOwn(retained, weather)) assert.ok(weaveList(stop, true).includes('wet'), cue.id);
      }
    assert.ok(weaveList(stop, false).every((k: string) => k === 'lite' || k === 'silk0'));
  }
  assert.ok(weaveList(11, true).includes('flag'));
  assert.ok(weaveList(1, true).includes('hall'));
});

test('cape inertia follows a turn, resets on a cut and shares the wet pose with the shadow pass', () => {
  const root = new THREE.Group(),
    material = new THREE.MeshStandardMaterial();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0.01, 0.38, -0.14], 3));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 0, 0, 0], 4));
  const mesh = new THREE.SkinnedMesh(geometry, material);
  const b = Array.from({ length: 12 }, () => new THREE.Bone());
  mesh.bind(new THREE.Skeleton(b));
  const textures = { wool: new THREE.Texture(), dry: unpack('dry', asset('dry')), wet: unpack('wet', asset('wet')) };
  const update = dressFigure('Teodor', { mesh, b }, textures, [[0, 0, 0.38, -0.06, 0, 1, 1]]);
  assert.ok(Math.abs(geometry.attributes.position.getZ(0) + 0.06) < 1e-6);
  function attach(mat: THREE.Material) {
    const shader = {
      uniforms: {} as Record<string, THREE.IUniform>,
      vertexShader: 'void main() {\n#include <begin_vertex>\n}',
      fragmentShader: '',
    };
    mat.onBeforeCompile(shader as Parameters<typeof mat.onBeforeCompile>[0], {} as THREE.WebGLRenderer);
    assert.match(shader.vertexShader, /transformed\+=foldOffset/);
    return shader.uniforms;
  }
  const hero = attach(material),
    shadow = attach(mesh.customDepthMaterial!);
  update(0, root, 1, false, 'camp', 0);
  root.rotation.y = 0.31;
  update(1 / 24, root, 1, false, 'camp', 0);
  const lag = hero.clothTurn.value.x;
  assert.ok(lag > 0.12 && lag < 0.31);
  update(1 / 24, root, 1, true, 'camp', 0);
  assert.equal(hero.clothTurn.value.x, lag);
  assert.equal(shadow.drapeField.value, hero.drapeField.value);
  assert.equal(hero.wetWool.value, 1);
  assert.ok(hero.clothAir.value.y < 0.5);
  update(0.08, root, 0.14, false, 'hall', 0);
  assert.equal(hero.clothTurn.value.x, 0);
  assert.ok(hero.clothAir.value.y < 0.1);
  update.dispose();
});
