import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { unpackLists } from '../src/game/view/lodPack.ts';
import { lend, print } from '../src/game/view/yardLod.ts';

test('every siege machine has lighter lists made for the very model that is there, and no triangle is tied to two of its parts', async () => {
  const w = globalThis as Record<string, unknown>, { self, createImageBitmap } = w; w.self = w; w.createImageBitmap = async () => ({ width: 8, height: 8 });
  try {
    const dir = new URL('../public/siege/', import.meta.url), files = (await readdir(dir)).filter(f => f.endsWith('.glb')); assert.ok(files.length >= 11);
    for (const f of files) {
      const g = ((await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(await readFile(new URL(f, dir))).buffer, '')).scene.children[0] as THREE.Mesh).geometry, was = Array.from(g.index!.array), bones = g.attributes._bones;
      const all = await unpackLists(new Uint8Array(await readFile(new URL('../lod/siege/' + f.slice(0, -4) + '.bin', dir)))), of = print(g), view = all.get('view ' + of), cast = all.get('cast ' + of);
      assert.ok(view && cast, f + ' was packed anew: run scripts/make-siege-lods.ts ' + f.slice(0, -4)); assert.equal(view.corners, g.attributes.position.count); assert.equal(view.whole, was.length);
      const made = lend(g, view.lists, cast.lists), x = g.index!; assert.deepEqual(Array.from(x.array.slice(0, was.length)), was, f + ' whole first');
      for (const levels of [made.levels, made.cast]) for (const [i, l] of levels.entries()) {
        if (i) assert.ok(l.off >= levels[i - 1].off && l.off <= .046 && l.count < levels[i - 1].count, f);
        for (let t = l.start; t < l.start + l.count; t += 3) { const [a, b, c] = [0, 1, 2].map(k => x.getX(t + k)); assert.ok(a < view.corners && b < view.corners && c < view.corners); if (bones.getX(a) !== bones.getX(b) || bones.getX(a) !== bones.getX(c)) assert.fail(f + ' ties parts together'); }
      }
      assert.ok(made.levels.length > 1 && made.cast.at(-1)!.count < was.length * .5, f + ' far away');
    }
  } finally { w.self = self; w.createImageBitmap = createImageBitmap; }
});
test('one model packed twice in different order is told apart', () => {
  const a = new THREE.BoxGeometry(), b = new THREE.BoxGeometry(); assert.equal(print(a), print(b)); b.setIndex([...Array.from(b.index!.array).slice(3), ...Array.from(b.index!.array).slice(0, 3)]); assert.notEqual(print(a), print(b));
  const c = new THREE.BoxGeometry(1, 1, 1.01); assert.notEqual(print(a), print(c));
});
