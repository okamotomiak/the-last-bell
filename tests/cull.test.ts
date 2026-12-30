import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { Batch, pen } from '../src/game/view/batch.ts';
import { around, Cells, Reach, tiles } from '../src/game/view/cull.ts';
import { coarser, simplifier } from '../src/game/view/yardLod.ts';
import { hash } from '../src/sim/math.ts';

const box = () => { const g = new THREE.BoxGeometry(1, 2, .5); g.translate(.7, 0, 0); g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4)); g.setAttribute('aOff', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(.1), 3)); return g; };
const some = (n: number, seed: number) => Array.from({ length: n }, (_, i) => new THREE.Matrix4().compose(new THREE.Vector3((hash(i, seed) - .5) * 60, hash(i, seed + 1) * 9, (hash(i, seed + 2) - .5) * 60), new THREE.Quaternion().setFromEuler(new THREE.Euler(hash(i, 4) * 6, hash(i, 5) * 6, hash(i, 6) * 6)), new THREE.Vector3(.2 + hash(i, 7) * 3, .2 + hash(i, 8), 1)));

test('the sphere holds every corner of every stamp', () => {
  const at = some(60, 1), b = Batch.still(box(), {}, at), s = b.mesh.boundingSphere!, p = b.mesh.geometry.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3(); assert.ok(b.mesh.frustumCulled && s.radius < 70);
  for (const m of at) for (let i = 0; i < p.count; i++) assert.ok(v.fromBufferAttribute(p, i).applyMatrix4(m).distanceTo(s.center) + .17 <= s.radius + .02);
});
test('it follows what moves, and one stamp has a tight one', () => {
  const b = new Batch(box()); b.bounded = true; const go = (x: number) => { b.begin(); pen.reset(); b.put(new THREE.Matrix4().makeTranslation(x, 0, 0)); b.end(); };
  go(0); assert.ok(Math.abs(b.mesh.boundingSphere!.center.x - .7) < 1e-6 && b.mesh.boundingSphere!.radius < 1.5); go(40); assert.ok(Math.abs(b.mesh.boundingSphere!.center.x - 40.7) < 1e-5);
  const free = new Batch(box()); free.begin(); free.put(new THREE.Matrix4()); free.end(); assert.equal(free.mesh.frustumCulled, false, 'nobody asked for it');
  assert.ok(around(b.mesh, 1, new Reach()).radius > 0);
});
test('cells hold the same stamps as one batch, each where it belongs, through changes of shape', () => {
  const at = some(300, 9), c = new Cells(box(), 12); const stamp = (list: THREE.Matrix4[]) => { c.begin(); pen.reset(); for (const m of list) c.put(m); c.end(); }, held = () => [...c.all].reduce((n, b) => n + (b.mesh.visible ? b.mesh.count : 0), 0);
  stamp(at); assert.equal(held(), 300); const n = [...c.all].length; assert.ok(n > 9 && n <= 36);
  for (const b of c.all) { const m = new THREE.Matrix4(), k = new Set<string>(); for (let i = 0; i < b.n; i++) { b.mesh.getMatrixAt(i, m); k.add([m.elements[12], m.elements[14]].map(v => Math.floor(v / 12)).join()); } assert.equal(k.size, 1); assert.ok(b.mesh.boundingSphere!.radius < 16); }
  const geos = [...c.all].map(b => b.mesh.geometry); assert.equal(new Set(geos).size, n); assert.equal(new Set(geos.map(g => g.attributes.position)).size, 1, 'one copy of the vertices');
  const model = { geometry: box().scale(3, 3, 3), materials: [new THREE.MeshStandardMaterial()] }, was = [...c.all][0].mesh.boundingSphere!.radius; c.install(model); assert.ok([...c.all][0].mesh.boundingSphere!.radius > was);
  stamp(at.slice(0, 5)); assert.equal(held(), 5); stamp(at); assert.equal(held(), 300); assert.equal([...c.all].length, n);
});
test('a square without end holds everything in one mesh, on both sides of the middle', () => {
  const at = some(300, 9), c = new Cells(box(), Infinity); c.begin(); for (const m of at) c.put(m); c.end(); assert.ok(at.some(m => m.elements[12] < 0) && at.some(m => m.elements[12] > 0)); assert.equal([...c.all].length, 1); assert.equal([...c.all][0].mesh.count, 300);
});
test('ground cut into parts keeps every triangle, joins at the edges at every distance, and knows where each part is', async () => {
  await simplifier(); const n = 48, g = new THREE.PlaneGeometry(60, 60, n, n).rotateX(-Math.PI / 2), p = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(p.getX(i) * .3) * 2 + Math.cos(p.getZ(i) * .21)); g.computeVertexNormals();
  const side = (v: number) => Math.min(3, Math.floor(v * 4 / n)), land = tiles(g, v => side(v % (n + 1)) * 4 + side(Math.floor(v / (n + 1))), new THREE.MeshBasicMaterial()).children as THREE.Mesh[]; assert.equal(land.length, 16);
  assert.equal(land.reduce((t, m) => t + coarser(m.geometry)![0].count, 0), g.index!.count);
  for (const m of land) {
    const x = m.geometry.index!, q = m.geometry.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3(), s = m.geometry.boundingSphere!; for (let i = 0; i < q.count; i++) assert.ok(v.fromBufferAttribute(q, i).distanceTo(s.center) <= s.radius + 1e-4);
    /** the edges that only one triangle has */
    const rim = (start: number, count: number) => { const e = new Set<string>(); for (let i = start; i < start + count; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const u = x.getX(i + a), w = x.getX(i + b); if (!e.delete(w + '-' + u)) e.add(u + '-' + w); } return [...e].sort(); };
    const l = coarser(m.geometry)!; for (const o of l) assert.deepEqual(rim(o.start, o.count), rim(0, l[0].count)); assert.ok(l.length > 1 && l.at(-1)!.count < l[0].count / 2);
  }
});
