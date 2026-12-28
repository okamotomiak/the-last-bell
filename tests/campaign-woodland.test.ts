import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, InstancedMesh, Matrix4, MeshLambertMaterial, Raycaster, Texture, Vector3 } from 'three';
import { shades, woodland } from '../src/game/campaign/woodland.ts';

const trees = Array.from({ length: 200 }, (_, i) =>
  new Matrix4().makeRotationY(i * 0.41).setPosition((i % 20) * 4 - 40, i % 6, Math.floor(i / 20) * 5 - 25),
);

function scene(high: boolean, map = new Texture()) {
  const parent = new Group();
  const forest = woodland(parent, trees, map, high);
  const batches = parent.children.slice() as InstancedMesh[];
  const models = new Set(batches.map((b) => b.geometry));
  const material = batches[0].material as MeshLambertMaterial;
  return { parent, forest, models, batches, material };
}

test('quality changes preserve tree locations, species, facing and clear picking', () => {
  const before = trees.map((t) => t.clone());
  const inventory = (high: boolean) => {
    const { forest, batches, models } = scene(high);
    const distribution = new Map<number, string>();
    let triangles = 0;
    assert.equal(models.size, 3);
    assert.ok(batches.length < trees.length);
    for (const mesh of batches) {
      assert.equal(mesh.castShadow, high);
      triangles += (mesh.geometry.index!.count / 3) * mesh.count;
      for (let j = 0; j < mesh.count; j++) {
        const m = new Matrix4();
        mesh.getMatrixAt(j, m);
        const i = trees.findIndex((t) => t.elements[12] === m.elements[12] && t.elements[14] === m.elements[14]);
        assert.ok(i >= 0);
        assert.deepEqual(m.elements, before[i].elements.map(Math.fround));
        distribution.set(i, mesh.name);
        const origin = new Vector3().setFromMatrixPosition(m);
        origin.y += 12;
        assert.deepEqual(new Raycaster(origin, new Vector3(0, -1, 0)).intersectObject(mesh), []);
      }
    }
    assert.equal(distribution.size, trees.length);
    assert.deepEqual(new Set(distribution.values()), new Set(['Edrun fir', 'Edrun spruce', 'Edrun broadleaf']));
    forest.dispose();
    return { distribution, triangles };
  };
  const full = inventory(true),
    light = inventory(false);
  assert.deepEqual(trees, before);
  assert.deepEqual(full.distribution, light.distribution);
  assert.ok(light.triangles < full.triangles * 0.5);
});

test('tree crowns bend while roots stay fixed and use only the four padded atlas tiles', () => {
  for (const high of [true, false]) {
    const { forest, models, material } = scene(high);
    for (const g of models) {
      g.computeBoundingBox();
      assert.ok(g.boundingBox!.min.y < 0 && g.boundingBox!.max.y > 6.5);
      const { position, uv, flex } = g.attributes;
      assert.equal(uv.count, position.count);
      assert.equal(flex.count, position.count);
      const tiles = new Set<number>();
      let tips = 0;
      for (let i = 0; i < position.count; i++) {
        const u = uv.getX(i) * 2,
          v = uv.getY(i) * 2;
        for (const x of [u, v]) assert.ok(x > 0 && x < 2 && Math.abs(x - 1) > 0.01);
        tiles.add(Math.floor(u) + (1 - Math.floor(v)) * 2);
        if (position.getY(i) <= 0) assert.equal(flex.getX(i), 0);
        if (flex.getX(i) === 1) tips++;
      }
      assert.ok(tiles.has(3) && tiles.size >= 2 && tips > 20);
    }
    const shader = {
      uniforms: {},
      vertexShader: '#include <begin_vertex>',
      fragmentShader: '#include <normal_fragment_begin>',
    } as Parameters<typeof material.onBeforeCompile>[0];
    material.onBeforeCompile(shader, {} as Parameters<typeof material.onBeforeCompile>[1]);
    for (const time of [0, 3.4, 1, 0]) {
      forest.tick(time);
      assert.equal(shader.uniforms.windTime.value, time);
    }
    forest.dispose();
  }
});

test('unloading frees each forest resource once and keeps the shared texture alive', () => {
  const texture = new Texture();
  const { parent, forest, batches, models, material } = scene(true, texture);
  const track = (resource: { addEventListener(type: 'dispose', listener: () => void): void }) => {
    let count = 0;
    resource.addEventListener('dispose', () => count++);
    return () => count;
  };
  const releases = [...batches, ...models, material].map(track);
  const freedTexture = track(texture);
  forest.dispose();
  assert.equal(parent.children.length, 0);
  assert.equal(freedTexture(), 0);
  for (const times of releases) assert.equal(times(), 1);
  texture.dispose();
});

test('a tree goes see-through only where it hides something, one tree at a time', () => {
  const tree = { x: 0, y: 0, z: 0, wide: 1.3, tall: 0.8 }, eye = { x: 0, y: 12, z: -14 };
  assert.ok(shades(tree, eye, { x: 1, y: 0, z: 1 }), 'right under it');
  assert.ok(shades(tree, eye, { x: 0, y: 0, z: 5 }), 'behind it');
  assert.ok(!shades(tree, eye, { x: 0, y: 0, z: 22 }), 'far enough behind to see over it');
  assert.ok(!shades(tree, eye, { x: 0, y: 0, z: -6 }), 'in front of it');
  assert.ok(!shades(tree, eye, { x: 9, y: 0, z: 0 }), 'beside it');
  const parent = new Group(), at = [new Matrix4(), new Matrix4().setPosition(9, 0, 0), new Matrix4().setPosition(40, 0, 0)];
  const wood = woodland(parent, at, new Texture(), true, undefined, 'broadleaf', true);
  const gone = () => (parent.children as InstancedMesh[]).flatMap((m) => [...m.geometry.attributes.gone.array]);
  wood.part([{ x: 0, y: 0, z: 0 }], eye, 0.1);
  assert.deepEqual(gone().map((v) => v > 0), [true, false, false]);
  wood.part([], eye, 1);
  assert.deepEqual(gone(), [0, 0, 0]);
  wood.dispose();
});
