import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Mesh, MeshStandardMaterial, Raycaster, Texture, Vector3 } from 'three';
import { CAMPAIGN, routes } from '../src/sim/campaign.ts';
import { GroundContacts, reliefMesh, stoneFinish } from '../src/game/campaign/outcrops.ts';

test('all six baked surfaces are closed at UV cuts and have finite unit normals at both detail levels', () => {
  const webp = readFileSync(new URL('../public/campaign/outcrop.webp', import.meta.url));
  assert.equal(webp.toString('ascii', 8, 12), 'WEBP');
  for (const name of ['moss', 'shale', 'ridge', 'slab', 'boulder', 'rune'] as const)
    for (const low of [false, true]) {
      const geo = reliefMesh(name, low);
      const { position, normal, uv } = geo.attributes;
      const points = new Set<string>();
      const v = new Vector3();
      for (let i = 0; i < position.count; i++) {
        points.add(v.fromBufferAttribute(position, i).toArray().join());
        assert.ok(Math.abs(v.fromBufferAttribute(normal, i).length() - 1) < 0.001, name);
        for (const t of [uv.getX(i), uv.getY(i)]) assert.ok(t > 0 && t < 1);
      }
      assert.equal(points.size, 6 * (low ? 4 : 16) ** 2 + 2, name);
      geo.dispose();
    }
});

test('shelf interior matches the playable height on every campaign terrain box', () => {
  const shelf = new Mesh(reliefMesh('slab', false, true), stoneFinish(new Texture()));
  const ray = new Raycaster();
  ray.ray.direction.set(0, -1, 0);
  for (const id of routes) {
    const scenario = CAMPAIGN[id];
    for (const { c, h, as } of scenario.terrain) {
      if (as) continue;
      shelf.scale.set(h[0] * 2, h[1] * 2, h[2] * 2);
      shelf.position.set(...c);
      shelf.updateMatrixWorld();
      for (const u of [-0.86, 0, 0.86])
        for (const v of [-0.86, 0, 0.86]) {
          ray.ray.origin.set(c[0] + h[0] * u, 30, c[2] + h[2] * v);
          const hit = ray.intersectObject(shelf, false)[0];
          assert.ok(hit && Math.abs(hit.point.y - c[1] - h[1]) < 0.0001, id);
        }
    }
  }
  shelf.geometry.dispose();
  shelf.material.dispose();
});

test('a campaign shelf is never drawn wider than the box it stands for', () => {
  const geo = reliefMesh('slab', false, true), { position: p } = geo.attributes;
  for (let i = 0; i < p.count; i++) assert.ok(Math.max(Math.abs(p.getX(i)), Math.abs(p.getZ(i))) < 0.5001);
  geo.dispose();
});

test('occlusion rotates with a prop, stays local and cannot darken twice on rebuild', () => {
  const field = new GroundContacts(16, 128);
  field.stamp(0, 0, 4, 1, Math.PI / 2);
  const at = (x: number, z: number) => field.pixels[128 * (64 + z * 8) + 64 + x * 8];
  assert.ok(at(0, 1) > 100);
  assert.equal(at(1, 0), 0);
  const saved = field.pixels.slice();
  field.stamp(0, 0, 4, 1, Math.PI / 2);
  field.stamp(-50, 55, 1, 1);
  assert.deepEqual(field.pixels, saved);
  const material = new MeshStandardMaterial();
  const map = field.bind(material);
  assert.equal(map.image.data, field.pixels);
  map.dispose();
  material.dispose();
});
