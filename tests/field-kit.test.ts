import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Matrix4, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { pen } from '../src/game/view/batch.ts';
import { prepareKit } from '../src/game/view/field-kit.ts';
import { Painter } from '../src/game/view/painter.ts';

async function readKit() {
  const bytes = await readFile(new URL('../public/field-kit.glb', import.meta.url));
  const globals = globalThis as Record<string, unknown>;
  const { self, createImageBitmap } = globals;
  try {
    globals.self = globalThis;
    globals.createImageBitmap = async (blob: Blob) => {
      assert.ok(blob.size > 0);
      return { width: 512, height: 512 };
    };
    const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
    return prepareKit(gltf.scene);
  } finally {
    if (self === undefined) delete globals.self;
    else globals.self = self;
    if (createImageBitmap === undefined) delete globals.createImageBitmap;
    else globals.createImageBitmap = createImageBitmap;
  }
}
const kit = await readKit();

test('each imported piece fits one existing batch and preserves its pose and placement state', () => {
  const p = new Painter();
  try {
    pen.reset();
    pen.ghost = 0.44;
    pen.wear = 0.72;
    p.engines.draw('ram', false, new Matrix4().makeTranslation(4, 0, 3), 0.65, 2, 0);
    const beam = p.engines['p'].ramLog.mesh;
    const pose = beam.instanceMatrix.array.slice();
    const state = beam.geometry.getAttribute('iB');
    p.installKit(kit);
    assert.equal(beam.geometry.getAttribute('iB'), state);
    assert.deepEqual(beam.instanceMatrix.array, pose);
    assert.ok(kit.size >= 50);
    for (const [name, model] of kit) {
      const matched = p.batches.filter((b) => b.mesh.material === model.materials);
      assert.equal(matched.length, 1, name);
      const g = matched[0].mesh.geometry;
      assert.equal(g.groups.length, 1, name);
      assert.equal(g.groups[0].count, g.index!.count);
      for (const key of ['position', 'normal', 'uv', 'aS', 'aOff', 'aCol']) {
        const attr = g.attributes[key];
        assert.equal(attr.count, g.attributes.position.count, name);
        assert.ok(attr.array.every(Number.isFinite), name + ' ' + key);
      }
    }
  } finally {
    p.dispose();
    pen.reset();
  }
});

test('shield handles fit the existing grip depths and leave space behind each board', () => {
  for (const [name, depth] of [
    ['heater', 0.115],
    ['round', 0.115],
    ['tower', 0.155],
  ] as const) {
    const pos = kit.get('person_' + name)!.geometry.attributes.position;
    let grip = 0;
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getZ(i) + depth) < 0.022 && Math.abs(pos.getX(i)) < 0.025) grip++;
      if (Math.abs(pos.getX(i)) > 0.03) assert.ok(pos.getZ(i) > -depth + 0.065, name);
    }
    assert.ok(grip > 10, name);
  }
});

test('normalized kit preserves block joins, timber lengths and hinge extents', () => {
  for (const [name, bounds] of Object.entries({
    ashlar: [1, 1, 1],
    great: [1, 1, 1],
    post: [2, 1, 2],
    beam: [2, 1, 2],
    brace: [2, 1, 2],
    roller: [2, 1, 2],
    bridge: [2.42, 0.3, 3],
    gate: [2.26, 2.25, 0.26],
  })) {
    const geo = kit.get('body_' + name)!.geometry;
    geo.computeBoundingBox();
    const size = geo.boundingBox!.getSize(new Vector3());
    assert.ok(size.distanceTo(new Vector3(...bounds)) < 0.001, name);
  }
});

test('intact village skins give way to the existing staged building during construction or damage', () => {
  const p = new Painter();
  try {
    p.installKit(kit);
    for (const [built, wear, lit, expected] of [
      [0.4, 0, 0, false],
      [1, 0, 0, true],
      [1, 0.7, 0, false],
      [1, 0.1, 1, false],
    ] as const) {
      pen.reset();
      pen.wear = wear;
      const buildings = p.buildings;
      for (const b of buildings.all) b.begin();
      buildings.draw(
        'house',
        new Matrix4(),
        built,
        0,
        0,
        0.4,
        lit,
        false,
        () => {},
        () => {},
      );
      assert.equal(buildings['finished'].house.n, Number(expected));
      assert.equal(buildings['b'].house.n, Number(!expected));
    }
  } finally {
    p.dispose();
    pen.reset();
  }
});
