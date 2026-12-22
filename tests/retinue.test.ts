import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Matrix4 } from 'three';
import { newWalk } from '../src/game/view/people.ts';
import { pen } from '../src/game/view/batch.ts';
import { ANIM } from '../src/sim/tune.ts';
import { Painter } from '../src/game/view/painter.ts';
import { prepareRetinue } from '../src/game/view/retinue.ts';

const bytes = await readFile(new URL('../public/retinue.glb', import.meta.url));
const pack = prepareRetinue((await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(bytes).buffer, '')).scene);

test('each retinue part installs on one socket with a single draw group', () => {
  const painter = new Painter();
  try {
    painter.people.install(pack);
    painter.engines.install(pack);
    for (const [name, model] of pack) {
      const matches = painter.batches.filter(b => b.mesh.material === model.materials);
      assert.equal(matches.length, 1, name);
      const { geometry } = matches[0].mesh;
      assert.equal(geometry.groups.length, 1);
      assert.equal(geometry.groups[0].count, geometry.index!.count);
      for (const key of ['position', 'normal', 'aCol', 'aS', 'aOff']) {
        const attr = geometry.attributes[key];
        assert.equal(attr.count, geometry.attributes.position.count);
        assert.ok(attr.array.every(Number.isFinite), name + ' ' + key);
      }
    }
  } finally {
    painter.dispose();
  }
});

test('painted shields use team dye, with the grip behind the decorated face', () => {
  for (const [part, depth] of [['round', .115], ['tower', .155], ['heater', .115]] as const) {
    const { position, aS } = pack.get(part)!.geometry.attributes;
    let grip = 0, paint = 0;
    for (let i=0; i<position.count; i++) {
      if (aS.getZ(i)) {
        assert.ok(position.getZ(i) > -depth);
        paint++;
      } else if (Math.abs(position.getZ(i) + depth) < .022 && Math.abs(position.getX(i)) < .022) grip++;
    }
    assert.ok(grip && paint, part);
  }
  const color = pack.get('head')!.geometry.attributes.aCol;
  assert.ok(Array.from({length:color.count}, (_,i) => color.getX(i)-color.getZ(i)).some(t => t>.18));
});

test('installing a wheel after spawning keeps the current axle pose and the tower frame', () => {
  const painter = new Painter();
  try {
    const art = painter.engines;
    art.draw('tower', false, new Matrix4(), 0, 0, 0, 0, 0);
    const wheel = art['f'].towerWheels.mesh;
    const pose = wheel.instanceMatrix.array.slice(), frame = art['f'].tower.mesh.geometry;
    art.install(pack);
    assert.deepEqual(wheel.instanceMatrix.array, pose);
    assert.equal(art['f'].tower.mesh.geometry, frame);
    assert.equal(wheel.material, pack.get('towerWheels')!.materials);
  } finally {
    painter.dispose();
  }
});

test('the coat follows the stride without moving equipment or leaking into the next stamp', () => {
  const painter = new Painter(), art = painter.people;
  const parts = art['b'], feet = new Matrix4();
  const bends = new Set<number>();
  try {
    art.install(pack);
    pen.reset();
    for (let frame = 0; frame < 40; frame++) {
      for (const batch of art.all) batch.begin();
      const walk = newWalk();
      walk.d = frame / 20;
      art.draw('guard', feet, ANIM.move, frame / 40, 1.5, walk, frame / 60, 1 / 60, .5, 1, 0, 0, 1);
      const hem = parts.torso.mesh.geometry.attributes.iB.getZ(0);
      assert.equal(parts.tabard.mesh.geometry.attributes.iB.getZ(0), hem);
      assert.equal(parts.spear.mesh.geometry.attributes.iB.getZ(0), -99);
      assert.equal(pen.bite, -99);
      bends.add(hem);
    }
    assert.ok(bends.size > 5);
    assert.equal(parts.surcoat.mesh.geometry.attributes.aS.getY(0), 3);
  } finally {
    pen.reset();
    painter.dispose();
  }
});
