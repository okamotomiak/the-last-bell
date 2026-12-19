import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Group, InstancedMesh, Matrix4, Raycaster, Vector3 } from 'three';
import { CAMPAIGN, roadZ, routes } from '../src/sim/campaign.ts';
import { inRect } from '../src/sim/model.ts';
import { yardGrass } from '../src/game/view/roadsides.ts';
import { heights, road } from '../src/game/campaign/land.js';
import { pasture } from '../src/game/campaign/pasture.js';
import { meadow, type Tuft } from '../src/game/campaign/meadow.ts';

test('tall grass in all five defenses keeps the tactical ground and carts clear', () => {
  const path = (z: number) => Math.sin(z * 0.28);
  for (const id of routes) {
    const s = CAMPAIGN[id];
    const full = yardGrass(s, true, path);
    const light = yardGrass(s, false, path);
    assert.ok(light.length > 0 && light.length < full.length, id);
    assert.deepEqual(yardGrass(s, true, path), full);
    for (const { x, z } of [...full, ...light]) {
      assert.ok(![s.build, s.entry, ...(s.moats ?? [])].some((rect) => inRect(rect, x, z, 0.37)), id);
      assert.ok(Math.abs(z - roadZ) >= 1.42 && Math.abs(x - path(z)) >= 1.63, id);
      assert.ok(Math.hypot(x - s.bell[0], z - s.bell[2]) > s.ring + 0.7, id);
      assert.ok(!s.engines?.some((e) => Math.hypot(x - e.x, z - e.z) < 2.42));
      assert.ok(!s.terrain.some((t) => Math.abs(x - t.c[0]) < t.h[0] + 0.3 && Math.abs(z - t.c[2]) < t.h[2] + 0.3));
    }
  }
});

test('meadows follow terrain and burn locally without reseeding the hills', () => {
  const { h } = heights();
  const farms = [[-29.88, 6.48]];
  const green = pasture(h, true, farms, []);
  const ash = pasture(h, true, farms, [[-29.88, 0, 6.48]]);
  assert.ok(ash.length < green.length);
  assert.deepEqual(
    ash,
    green.filter(({ x, z }) => (x + 29.88) ** 2 + (z - 6.48) ** 2 >= 5),
  );
  assert.deepEqual(new Set(green.map((g) => g.kind)), new Set(['dry', 'bank', 'meadow', 'lawn']));
  for (const { x, y, z, kind, height } of green) {
    assert.equal(y, h(x, z));
    assert.ok(y > 0);
    if (y >= 0.19 && height !== 1.65) assert.ok(road(x, z) >= 0.99);
    assert.ok(!(x > -33.5 && x < -26.5 && z > 8.34 && z < 10));
    if (x > -42 && x < -34 && Math.abs(z - 21.9) < 0.57) assert.ok(kind === 'lawn' && height <= 0.48);
  }
});

test('3D grass has fixed roots, bends at the tips, culls at distance and never catches clicks', () => {
  const tufts: Tuft[] = [{ x: 0, y: 2, z: 1, dx: 0.12, dz: 0.05, kind: 'bank', tint: 0x88cc55, height: 1 }];
  const scene = new Group();
  const blades = meadow(scene, tufts, true, 19);
  const mesh = scene.children[0] as InstancedMesh;
  const { position, flex } = mesh.geometry.attributes;
  assert.equal(position.count, flex.count);
  let tips = 0;
  const m = new Matrix4();
  mesh.getMatrixAt(0, m);
  for (let j = 0; j < position.count; j++) {
    const p = new Vector3().fromBufferAttribute(position, j);
    if (p.y < 0) {
      assert.equal(flex.getX(j), 0);
      p.applyMatrix4(m);
      assert.ok(p.y < 2 + 0.12 * p.x + 0.05 * (p.z - 1));
    } else if (flex.getX(j) > 0.5) tips++;
  }
  assert.ok(tips > 10);
  const near = new Vector3(0, 3, 1);
  assert.deepEqual(new Raycaster(near, new Vector3(0, -1, 0)).intersectObject(mesh), []);
  blades.tick(10, new Vector3(0, 72, 43));
  assert.equal(mesh.visible, false);
  blades.tick(0, near);
  assert.equal(mesh.visible, true);
  blades.dispose();
  assert.equal(scene.children.length, 0);
});

test('the turf texture is a small WebP included in the campaign', () => {
  const file = readFileSync('public/campaign/turf.webp');
  assert.equal(file.toString('ascii', 8, 12), 'WEBP');
  assert.ok(file.length < 300 * 1024);
});
