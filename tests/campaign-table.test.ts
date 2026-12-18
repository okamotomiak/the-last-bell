import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Mesh, Scene, Vector3 } from 'three';
import { finishes, handle, lip, regalia, wineRadius } from '../src/game/campaign/regalia.js';
import { highTable, posePitcher } from '../src/game/campaign/table.js';

test('Richer and Faster keep the same table, open spout and usable grip', () => {
  const sizes = [true, false].map((high) => {
    const props = regalia(high);
    let triangles = 0;
    assert.equal(Object.keys(props).length, 8);
    for (const parts of Object.values(props)) {
      for (const [finish, geo] of Object.entries(parts)) {
        assert.ok(finish in finishes);
        const { position, normal } = geo.attributes;
        assert.ok(position.array.every(Number.isFinite));
        assert.ok(normal.array.every(Number.isFinite));
        assert.ok(geo.index!.array.every((i: number) => i < position.count));
        triangles += geo.index!.count / 3;
      }
    }
    const body = props.jug.bronze.attributes.position;
    const v = new Vector3();
    let closest = Infinity;
    for (let i = 0; i < body.count; i++) closest = Math.min(closest, v.fromBufferAttribute(body, i).distanceTo(lip));
    assert.ok(closest < 0.00001);
    const jug = new Group(),
      hand = new Vector3(),
      tip = new Vector3();
    for (let i = 0; i <= 100; i++) {
      posePitcher(jug, hand, tip, i / 24);
      assert.ok(jug.localToWorld(handle.clone()).distanceTo(hand) < 1e-6);
      assert.ok(jug.localToWorld(lip.clone()).distanceTo(tip) < 1e-6);
      // No part of the foot may sink through the boards while setting it down.
      for (let j = 0; j < body.count; j++) {
        const y = v.fromBufferAttribute(body, j).applyMatrix4(jug.matrixWorld).y;
        assert.ok(y >= -1e-6);
      }
    }
    assert.equal(jug.position.y, 0);
    return triangles;
  });
  assert.ok(sizes[1] < sizes[0]);
});

test('both pours fill the cup, keep the wine inside the bowl and seek back consistently', () => {
  for (const high of [true, false]) {
    const scene = new Scene(),
      table = highTable(scene, high);
    const grip = new Vector3(),
      hand = new Vector3();
    const jug = scene.getObjectByName('jug')!;
    const cup = scene.children.find((c) => c.name === 'cup' && c.position.x === -0.45)!;
    const wine = cup.children.at(-1)!;
    const stream = scene.children.find((c) => (c as Mesh).geometry?.type === 'CylinderGeometry') as Mesh;
    for (const [id, shot] of [
      ['1b2-0', 'wine'],
      ['3e2-2', 'throne'],
    ]) {
      const at = (seconds: number) => table.stage({ id, shot }, seconds, grip, hand);
      at(0);
      assert.ok(jug.visible && cup.visible && !stream.visible);
      let last = wine.position.y;
      for (let i = 1; i <= 82; i++) {
        at(i / 24);
        const y = wine.position.y;
        assert.ok(y >= last && y < 0.248);
        assert.ok(Math.abs(wine.scale.x - wineRadius(y)) < 0.001);
        if (i >= 10 && i <= 58) {
          assert.ok(stream.visible);
          const p = stream.geometry.attributes.position;
          const tail = new Vector3().fromBufferAttribute(p, p.count - 1);
          assert.ok(Math.hypot(tail.x - cup.position.x, tail.z - cup.position.z) < wine.scale.x);
          assert.ok(Math.abs(tail.y - y) < 0.005);
        }
        last = y;
      }
      assert.ok(!stream.visible && last === 0.218);
      const landed = jug.position.clone();
      table.stage({ id: 'next', shot }, 0, grip, hand);
      assert.ok(jug.position.equals(landed));
      at(1.24);
      const pose = [...hand, ...jug.position, ...jug.quaternion, wine.position.y];
      at(3.5);
      at(1.24);
      assert.deepEqual([...hand, ...jug.position, ...jug.quaternion, wine.position.y], pose);
    }
    table.stage({ id: '1b1-1', shot: 'brothers' }, 0.91, grip, hand);
    assert.ok(!stream.visible);
    assert.equal(scene.getObjectByName('cup')?.position.y, 0);
    let disposed = false;
    stream.geometry.addEventListener('dispose', () => {
      disposed = true;
    });
    table.dispose();
    assert.ok(disposed);
  }
});
