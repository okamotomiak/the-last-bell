import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { atmosphere, drift, skyTier } from '../src/game/view/atmosphere.js';
import { waterMesh } from '../src/game/view/water.ts';
import { SKY } from '../src/game/view/world.ts';

test('sky budget respects the framebuffer and unsupported devices', () => {
  assert.equal(skyTier('high', 1920 * 1080, true), 2);
  assert.equal(skyTier('medium', 960 * 480, true), 1);
  assert.equal(skyTier('high', 2560 * 1440, true), 1);
  assert.equal(skyTier('high', 3840 * 2160, true), 0);
  assert.equal(skyTier('high', 1280 * 720, false), 0);
  assert.equal(skyTier('low', 960 * 480, true), 0);
});

test('wind phase is bounded and reproducible when seeking in either direction', () => {
  const samples = [0, 0.5, 2, 200, 25000].map(drift);
  for (const [x, y] of samples) assert.ok(Math.abs(x) <= 12 && y >= 0 && y <= 24);
  assert.deepEqual(samples[2], drift(2));
  assert.notDeepEqual(samples[0], samples[1]);
  assert.ok(Math.abs(drift(24 * Math.PI)[0]) < 1e-10);
});

test('atmosphere restores the director’s light, respects night, and drops passes only under sustained load', async (t) => {
  t.mock.method(T.TextureLoader.prototype, 'loadAsync', async () => new T.Texture());
  const camera = new T.PerspectiveCamera(),
    scene = new T.Scene();
  const sun = new T.DirectionalLight(),
    vault = new T.Mesh();
  scene.add(sun, vault);
  const original = sun.position.clone();
  const tiers: number[] = [];
  const world = {
    sun,
    vault,
    hm: {},
    w: { sky: 'day' },
    rivers: {
      reflectSky(...args: unknown[]) {
        tiers.push(Number(args[4]));
      },
    },
  };
  const renderer = {
    extensions: { has: () => true },
    capabilities: { maxSamples: 4 },
    domElement: { width: 1280, height: 720 },
    render() {},
    setRenderTarget() {},
  };
  const sky = atmosphere(renderer, 'high');
  t.after(() => sky.dispose());
  await sky.ready;
  const shot = {
    cut: true,
    shot: 'forest',
    glass: {
      shoot() {
        assert.equal(vault.visible, false);
        assert.equal(sun.intensity, 4.8);
      },
    },
  };
  sky.draw(scene, camera, world, 10, shot);
  assert.ok(sun.position.equals(original));
  assert.equal(sun.intensity, 1);
  assert.equal(vault.visible, true);
  assert.equal(scene.children.length, 2);
  const draw = () => sky.draw(scene, camera, world, 10);
  world.w.sky = 'night';
  draw();
  assert.deepEqual(tiers, [2]);
  world.w.sky = 'day';
  for (let i = 0; i < 200; i++) sky.observe(1);
  draw();
  for (let i = 0; i < 52; i++) sky.observe(0.05);
  draw();
  for (let i = 0; i < 52; i++) sky.observe(0.05);
  draw();
  assert.deepEqual(tiers, [2, 2, 1, 0]);
});

test('a failed reflection does not hide water or alter the impact buffer', () => {
  const water = waterMesh(new T.PlaneGeometry(1, 1), 'atlas', SKY.day, 'high');
  const camera = new T.PerspectiveCamera(),
    scene = new T.Scene();
  const material = water.mesh.material as T.ShaderMaterial;
  camera.position.y = 2;
  const ripples = material.uniforms.hits.value;
  const broken = {
    getRenderTarget() {
      throw Error('no target');
    },
  } as unknown as T.WebGLRenderer;
  try {
    assert.throws(() => water.reflectSky(broken, scene, camera, {}, 2));
    assert.equal(water.mesh.visible, true);
    water.reflectSky(broken, scene, camera, {}, 0);
    assert.equal(material.uniforms.mirror.value, 0);
    assert.equal(material.uniforms.hits.value, ripples);
  } finally {
    water.dispose();
  }
});

test('water follows the sky that draws it now, not the one that drew it first', () => {
  const water = waterMesh(new T.PlaneGeometry(1, 1), 'moat', SKY.day, 'high'), mat = water.mesh.material as T.ShaderMaterial;
  const before = { airDome: { value: new T.Texture() } }, now = { airDome: { value: new T.Texture() } };
  for (const sky of [before, now]) water.reflectSky({} as T.WebGLRenderer, new T.Scene(), new T.PerspectiveCamera(), sky, 2);
  assert.equal(mat.uniforms.airDome, now.airDome);
  water.dispose();
});
