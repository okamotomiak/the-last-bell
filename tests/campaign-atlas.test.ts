import assert from 'node:assert/strict';
import test from 'node:test';
import { Float32BufferAttribute, Matrix4, PlaneGeometry, Scene, Texture } from 'three';
import { atlasGrove, atlasPaint, coppices, flyway } from '../src/game/campaign/atlas.ts';
import { heights, road } from '../src/game/campaign/land.js';
import { placeRibbon } from '../src/game/campaign/ribbon.ts';

const { h } = heights();

function ground() {
  const g = new PlaneGeometry(208, 208, 512, 512).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, h(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  g.setAttribute('layer', new Float32BufferAttribute(new Float32Array(p.count * 3), 3));
  return g;
}

test('map crops change with the story without deforming the valley or river', () => {
  const g = ground();
  const p = g.attributes.position;
  const source = p.array.slice();
  atlasPaint(g, 2);
  const before = g.attributes.countryside;
  atlasPaint(g, 3);
  const after = g.attributes.countryside;
  let changed = 0;
  for (let i = 0; i < p.count; i++) {
    if (after.getW(i) === before.getW(i)) continue;
    assert.equal(after.getW(i), -1);
    assert.ok(p.getX(i) < -25 && p.getZ(i) > 0 && p.getY(i) > 0.2);
    changed++;
  }
  assert.ok(changed > 150);
  assert.ok(after.array.every(Number.isFinite));
  assert.deepEqual(p.array, source);
  g.dispose();
});

test('groves are seeded, respect roads, coastlines and Kingsbell, and thin out at low quality', () => {
  const trees = coppices(h, false, []);
  assert.deepEqual(trees, coppices(h, false, []));
  const light = coppices(h, true, []);
  assert.ok(light.length > 0 && light.length < trees.length * 0.75);
  for (const { elements: e } of [...trees, ...light]) {
    const x = e[12],
      z = e[14];
    assert.ok(h(x, z) > 0.25 && road(x, z) >= 1.16);
    assert.ok(Math.abs(x) >= 10 || z <= 6 || z >= 23);
  }
});

test('only three extra canopy batches, hidden close up and safe without the atlas', () => {
  const root = new Scene(),
    g = ground(),
    altitude = { value: 1 };
  assert.equal(atlasGrove(root, g, h, [], null, false, 0, altitude), undefined);
  assert.ok(g.attributes.countryside);
  const texture = new Texture();
  const trees = atlasGrove(root, g, h, [], texture, false, 2, altitude)!;
  trees.tick(1);
  assert.equal(root.children.length, 3);
  assert.ok(root.children.every((t) => t.visible && !t.castShadow));
  altitude.value = 0;
  trees.tick(2);
  assert.ok(root.children.every((t) => !t.visible));
  trees.dispose();
  assert.equal(root.children.length, 0);
  texture.dispose();
  g.dispose();
});

test('geese clear the hills and castle turrets, freeze with the clock, and disappear for close-ups', () => {
  const flight = flyway();
  const m = new Matrix4();
  for (let i = 0; i < 420; i++) {
    flight.tick(i / 10, 1);
    for (let j = 0; j < flight.flock.count; j++) {
      flight.flock.getMatrixAt(j, m);
      const [x, y, z] = m.elements.slice(12);
      assert.ok(y > h(x, z) + 0.6);
      if (x > -10 && z > 8 && z < 23) assert.ok(y > 10);
    }
  }
  const last = flight.flock.instanceMatrix.array.slice();
  flight.tick(41.9, 1);
  assert.deepEqual(last, flight.flock.instanceMatrix.array);
  flight.tick(42, 0);
  assert.equal(flight.flock.visible, false);
  flight.dispose();
});

test('narrow Greywater route keeps the current ribbon off the ford, bridge and abbey', () => {
  const pin = (x: number, y: number) => ({ x, y, width: 19, height: 22 });
  const fields = pin(115, 291);
  const pins = [fields, pin(100, 245), pin(55, 337), pin(165, 335), pin(280, 337)];
  const label = placeRibbon(fields, 86, 390, 614, pins);
  assert.ok(label);
  for (const p of pins)
    assert.ok(Math.abs(p.x - label.x) >= label.width + p.width || Math.abs(p.y - label.y) >= label.height + p.height);
  assert.equal(placeRibbon(fields, 86, 150, 614, pins), null);
});
