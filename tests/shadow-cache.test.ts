import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { Batch, pen } from '../src/game/view/batch.ts';
import { depth } from '../src/game/view/material.ts';
import { LONGEST, Settled, sign, texels, WAIT } from '../src/game/view/shadowCache.ts';

const box = () => { const g = new THREE.BoxGeometry(); g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4)); return g; };
const stamp = (b: Batch, ...xs: number[]) => { b.begin(); pen.reset(); for (const x of xs) b.put(new THREE.Matrix4().makeTranslation(x, 0, 0)); b.end(); };

test('a stamp that did not change is not handed over again', () => {
  const b = new Batch(box()), v = () => [b.mesh.instanceMatrix, ...['iCol', 'iA', 'iB'].map(k => b.mesh.geometry.getAttribute(k) as THREE.InstancedBufferAttribute)].map(a => a.version);
  stamp(b, 1, 2, 3); const first = v(); stamp(b, 1, 2, 3); assert.deepEqual(v(), first);
  stamp(b, 1, 2, 4); assert.deepEqual(v(), [first[0] + 1, ...first.slice(1)], 'only the places changed');
  const r = b.mesh.instanceMatrix.updateRanges; assert.ok(r.length === 1 && r[0].start <= 44 && r[0].start + r[0].count >= 45, 'what waits to be taken covers the change');
});
test('changes add up while a batch is out of sight, and one written past the pen is noticed', () => {
  const b = new Batch(box()); stamp(b, 1, 2, 3); const m = b.mesh.instanceMatrix; m.clearUpdateRanges();
  stamp(b, 9, 2, 3); stamp(b, 9, 2, 8); let [r] = m.updateRanges; assert.ok(r.start <= 12 && r.start + r.count >= 45);
  m.clearUpdateRanges(); const was = m.version; b.begin(); b.put(new THREE.Matrix4().makeTranslation(9, 0, 0)); (m.array as Float32Array)[13] = 5; b.end(); assert.equal(m.version, was + 1); [r] = m.updateRanges; assert.equal(r.start, 13);
  stamp(b, ...Array.from({ length: 70 }, (_, i) => i)); assert.notEqual(b.mesh.instanceMatrix, m, 'a grown batch has new buffers'); assert.ok(b.mesh.instanceMatrix.version > 0);
});
test('a shadow is kept once its owner has stood still, and let go the moment it moves', () => {
  const s = new Settled<object>(), a = {}, b = {}, look = (x: number, y: number | null) => s.look([[a, [x]], [b, y === null ? null : [y]]]);
  for (let i = 0; i < WAIT; i++) assert.equal(look(1, i), false); assert.equal(look(1, 99), true); assert.deepEqual([...s.kept], [a]);
  assert.equal(look(1, 100), false); assert.equal(look(2, 101), true); assert.equal(s.kept.size, 0);
  let n = 0; while (!look(2, null)) n++; assert.ok(n >= WAIT * 2 - 1, 'it waits longer the second time'); assert.ok(LONGEST > WAIT);
  assert.equal(s.look([]), true, 'taken away'); assert.equal(s.kept.size, 0);
});
test('what moves without changing its buffers is never kept', () => {
  const still = new Batch(box()), g = box(); (g.attributes.aS as THREE.BufferAttribute).setW(3, .5); const flag = new Batch(g); stamp(still, 1); stamp(flag, 1);
  assert.ok(sign(still.mesh)); assert.equal(sign(flag.mesh), null, 'cloth in the wind'); assert.equal(still.mesh.customDepthMaterial, depth);
  const own = new THREE.Mesh(box()); assert.ok(sign(own)); own.customDepthMaterial = new THREE.MeshDepthMaterial(); assert.equal(sign(own), null, 'a depth shader nobody here knows');
  const s = sign(still.mesh)!; stamp(still, 2); assert.notDeepEqual(sign(still.mesh), s); const t = sign(still.mesh)!; still.mesh.geometry.setDrawRange(0, 6); assert.notDeepEqual(sign(still.mesh), t);
});
test('the shadow map is as fine as the setting asks, and only a wide yard gets the largest', () => {
  assert.deepEqual(([0, 1, 2, 3] as const).map(k => texels(k, 28)), [1024, 1536, 2048, 3072]); assert.equal(texels(3, 83), 4096); assert.equal(texels(2, 83), 2048);
  assert.equal(texels(3, 83, 1024), 1024, 'never more than the machine or the simple look allows');
});
