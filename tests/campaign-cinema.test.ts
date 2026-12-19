import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { decodeLocks } from '../src/game/campaign/flow.js';
import { fieldWeather } from '../src/game/campaign/weather.js';

const file = (name: string) =>
  Uint8Array.from(readFileSync(new URL('../public/campaign/cinema/' + name, import.meta.url))).buffer;
test('approved mane and cast locks have valid binding triangles and reject foreign or truncated data', () => {
  const data = file('locks.bin');
  const curves = decodeLocks(data);
  assert.equal(curves.filter((c) => c[0] === 0).length, 82);
  assert.equal(curves.filter((c) => c[0] === 1).length, 88);
  for (const name of ['aldwyn', 'brannoc', 'varen', 'ilse', 'mardek'])
    assert.ok(decodeLocks(file(name + '.bin'), true).length >= 40);
  assert.throws(() => decodeLocks(data.slice(4)));
  new Float32Array(data)[6] = -1;
  assert.throws(() => decodeLocks(data));
  for (const tex of ['fire', 'smoke', 'wool', 'ruts', 'verge'])
    assert.equal(Buffer.from(file(tex + '.webp')).toString('ascii', 8, 12), 'WEBP');
});
test('field effects sample a fixed clock, restore fog and lighting on skip and tolerate unloaded textures', () => {
  const scene = new T.Scene(),
    sun = new T.DirectionalLight(),
    sky = new T.HemisphereLight(),
    cam = new T.PerspectiveCamera();
  scene.fog = new T.FogExp2(0x313438, 0.012);
  scene.add(sun, sky);
  const map = { scene, sun, low: false, hm: { h: () => 0 }, cropRows: [[-31, 0, 9, 0]] };
  const lights = () => [
    sky.color.getHex(),
    sky.intensity,
    sun.intensity,
    sun.color.getHex(),
    scene.fog!.color.getHex(),
    (scene.fog as T.FogExp2).density,
  ];
  const old = lights();
  const assets: Record<string, T.Texture> = {};
  const weather = fieldWeather(map, assets);
  weather.cue('3b0-0', 0);
  weather.update(cam);
  assert.deepEqual(lights(), old);
  assets.fire = new T.Texture();
  assets.smoke = new T.Texture();
  function at(t: number) {
    weather.cue('3b0-0', t);
    weather.update(cam);
    const fire = scene.getObjectByName('Burning barley')!;
    assert.ok(fire);
    return fire.children
      .filter((m) => m instanceof T.Mesh)
      .map((m) => [m.position.x, m.position.y, m.material.uniforms.a.value]);
  }
  const first = at(7.55);
  assert.ok(first.length > 10);
  assert.notDeepEqual(at(12), first);
  assert.deepEqual(at(7.55), first);
  weather.cue('', 0);
  assert.deepEqual(lights(), old);
  assert.equal(scene.children.length, 2);
  at(14);
  weather.dispose();
  assert.deepEqual(lights(), old);
  assert.equal(scene.children.length, 2);
});
