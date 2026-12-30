import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Batch, pen } from '../src/game/view/batch.ts';
import { Reach } from '../src/game/view/cull.ts';
import { blockGeo } from '../src/game/view/cutStone.ts';
import { stoneModel } from '../src/game/view/stonewatch.ts';
import { coarser, pickLevel, pixel, simplifier } from '../src/game/view/yardLod.ts';
import { graphics } from '../src/game/graphics.ts';

await simplifier();
const ball = (two = false) => { const g = new THREE.SphereGeometry(1, 40, 30); if (two) { g.clearGroups(); const n = g.index!.count, h = Math.floor(n / 6) * 3; g.addGroup(0, h, 0); g.addGroup(h, n - h, 1); } return g; };
const cam = (z: number) => { const c = new THREE.PerspectiveCamera(40, 1, .1, 1000); c.position.z = z; c.updateMatrixWorld(); return c; };
const gl = { getRenderTarget: () => ({ height: 1000, viewport: { w: 1000 } }) } as unknown as THREE.WebGLRenderer;

test('shorter lists follow the full one, stray further each time, and come out the same twice', () => {
  for (const two of [false, true]) {
    const g = ball(two), was = Array.from(g.index!.array), l = coarser(g)!; assert.ok(l.length >= 3); assert.deepEqual(Array.from(g.index!.array.slice(0, was.length)), was); assert.equal(g.drawRange.count, was.length);
    l.forEach((o, i) => { assert.equal(o.groups.reduce((n, [, c]) => n + c, 0), o.count); assert.equal(o.groups[0][0], o.start); if (i) { assert.ok(o.count < l[i - 1].count * .81 && o.off >= l[i - 1].off); assert.equal(o.start, l[i - 1].start + l[i - 1].count); } });
    assert.ok(l[1].off > 0 && l[1].off < .1); const again = ball(two); coarser(again); assert.deepEqual(again.index!.array, g.index!.array); assert.equal(coarser(g), l);
  }
});
/** What the renderer makes of a draw range and a material's group. */
const drawn = (g: THREE.BufferGeometry, o: { start: number; count: number }) => Math.min(g.index!.count, g.drawRange.start + g.drawRange.count, o.start + o.count) - Math.max(g.drawRange.start, o.start);

test('nothing strays by more than its pixels, and the full shape is back after every picture', () => {
  const b = new Batch(ball(true)), mats = [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()]; b.bounded = true; b.install({ geometry: b.mesh.geometry, materials: mats as unknown as THREE.MeshStandardMaterial[] }); b.begin(); pen.reset(); b.put(new THREE.Matrix4().makeScale(2, 2, 2)); b.end();
  const g = b.mesh.geometry, l = coarser(g)!, full = g.groups.map(o => ({ ...o })); let last = Infinity; graphics.use('high');
  for (const z of [1, 6, 30, 90, 400, 3000]) {
    const c = cam(z), group = g.groups[0] as unknown as THREE.Group; b.mesh.onBeforeRender(gl, null!, c, g, mats[0], group); const n = g.groups[0].count; assert.equal(drawn(g, g.groups[0]), n, 'all of it is drawn'); assert.ok(n <= last); last = n; const took = l.find(o => o.groups[0][1] === n)!;
    assert.ok(took.off <= pixel(c, 1000, b.mesh.boundingSphere as Reach) || took === l[0], `at ${z}`); if (z < 3) assert.equal(took, l[0]); b.mesh.onAfterRender(gl, null!, c, g, mats[0], group); assert.deepEqual(g.groups, full);
  }
  assert.equal(last, l[l.length - 1].groups[0][1]);
});
test('a shape without materials of its own moves its draw range instead', () => {
  const b = Batch.still(ball()), g = b.mesh.geometry, l = coarser(g)!, c = cam(2000); b.mesh.onBeforeRender(gl, null!, c, g, b.mesh.material as THREE.Material, null!); assert.deepEqual([g.drawRange.start, g.drawRange.count], [l.at(-1)!.start, l.at(-1)!.count]); b.mesh.onAfterRender(gl, null!, c, g, b.mesh.material as THREE.Material, null!); assert.deepEqual([g.drawRange.start, g.drawRange.count], [0, l[0].count]);
  assert.equal(pickLevel(l, 0), l[0]); const few = new THREE.BoxGeometry(); assert.equal(coarser(few), undefined); assert.equal(few.index!.count, 36);
});
test('a list never runs from one piece of the texture into another, and what the game builds itself keeps its one list', () => {
  // two halves of a ball side by side in the texture, with a gap between them
  const g = ball().toNonIndexed(), uv = g.attributes.uv as THREE.BufferAttribute, p = g.attributes.position; for (let t = 0; t < p.count; t += 3) { const up = p.getY(t) + p.getY(t + 1) + p.getY(t + 2) > 0; for (let i = t; i < t + 3; i++) uv.setY(i, uv.getY(i) * .4 + (up ? .6 : 0)); }
  const one = mergeVertices(g), l = coarser(one)!, x = one.index!, side = (i: number) => one.attributes.uv.getY(x.getX(i)) > .5; assert.ok(l.length > 1); for (let i = 0; i < x.count; i += 3) assert.ok(side(i) === side(i + 1) && side(i) === side(i + 2));
  const own = Batch.still(ball()); assert.equal(own.mesh.geometry.index!.count, ball().index!.count);
});
test('a cut stone keeps its rounded edges from any distance and on the weakest machine, and casts the shadow of a closed box', () => {
  const b = new Batch(new THREE.BufferGeometry()); b.bounded = true; b.install(stoneModel(blockGeo(), new THREE.MeshStandardMaterial(), 1)); b.begin(); pen.reset(); b.put(new THREE.Matrix4()); b.end();
  const g = b.mesh.geometry, all = blockGeo().index!.count, group = g.groups[0] as unknown as THREE.Group, mat = b.mesh.material as THREE.Material; graphics.use('low'); graphics.ease = .4;
  for (const z of [3, 30, 300]) { b.mesh.onBeforeRender(gl, null!, cam(z), g, mat, group); assert.equal(drawn(g, g.groups[0]), all, `at ${z}`); b.mesh.onAfterRender(gl, null!, cam(z), g, mat, group); }
  graphics.use('high'); graphics.ease = 1; const sun = cam(300), look = { ...gl, getRenderTarget: () => ({ height: 1000, viewport: { w: 1000 } }) } as unknown as THREE.WebGLRenderer;
  b.mesh.onBeforeShadow(look, null!, null!, sun, g, mat, group); const { start, count } = g.groups[0]; assert.equal(count, 36); assert.equal(drawn(g, g.groups[0]), 36);
  // with the rounding on: closed, facing outwards, and no larger than the block
  const P = g.attributes.position, O = g.attributes.aOff, at = (i: number) => new THREE.Vector3().fromBufferAttribute(P, i).add(new THREE.Vector3().fromBufferAttribute(O, i)), key = (v: THREE.Vector3) => v.toArray().map(x => x.toFixed(4)).join(), edges = new Map<string, number>(); let volume = 0;
  for (let t = start; t < start + count; t += 3) { const [p, q, r] = [0, 1, 2].map(k => at(g.index!.getX(t + k))); volume += p.dot(q.clone().cross(r)) / 6; for (const [x, y] of [[p, q], [q, r], [r, p]]) { const e = [key(x), key(y)]; edges.set(e.join('|'), (edges.get(e.join('|')) ?? 0) + 1); } }
  for (const e of edges.keys()) assert.equal(edges.get(e.split('|').reverse().join('|')), 1); assert.ok(volume > .85 && volume <= 1, `${volume}`);
  b.mesh.onAfterShadow(look, null!, null!, sun, g, mat, group); assert.deepEqual([g.groups[0].start, g.groups[0].count], [0, all]);
});
