import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Box3, Matrix4, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CastleView } from '../src/game/view/castle.ts';
import { Painter, stillThings, type PaintState } from '../src/game/view/painter.ts';
import { BLOCK } from '../src/game/view/cutStone.ts';
import { prepareModels } from '../src/game/view/stonewatch.ts';
import { CASTLES } from '../src/sim/challenges/castles.ts';

// Node can parse the real GLB and its transforms. Image decoding and shader
// compilation belong to the browser test, so stub only the bitmap boundary.
async function readPack() {
  const bytes = await readFile(new URL('../public/stonewatch.glb', import.meta.url));
  const globals = globalThis as Record<string, unknown>;
  const { self, createImageBitmap } = globals;
  try {
    globals.self = globalThis;
    globals.createImageBitmap = async (blob: Blob) => {
      assert.ok(blob.size > 0);
      return { width: 512, height: 512 };
    };
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(bytes).buffer, '');
    return prepareModels(gltf.scene);
  } finally {
    if (self === undefined) delete globals.self;
    else globals.self = self;
    if (createImageBitmap === undefined) delete globals.createImageBitmap;
    else globals.createImageBitmap = createImageBitmap;
  }
}

const models = await readPack();
const scenario = CASTLES.narrows;
const blueprint = scenario.starter;
const state = (): PaintState => ({
  blueprint, still: stillThings(blueprint, scenario), rec: null, time: 0, tick: 0, dt: 1 / 60,
  ghosts: [], ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null,
});

test('Stonewatch pack fits the original gate, unit stone and tower transforms', () => {
  const bounds = (part: keyof typeof models) => new Box3().setFromBufferAttribute(models[part].geometry.getAttribute('position') as import('three').BufferAttribute);
  const gate = bounds('Gate').getSize(new Vector3());
  assert.ok(gate.x > 2.2 && gate.x < 2.4 && Math.abs(gate.y - 2.2) < .01 && gate.z <= .24);
  for (const model of [models.Ashlar, models.Wedge]) {
    assert.ok(model.geometry.index!.count / 3 <= 120);
    assert.equal(model.materials[0].name, 'Weathered limestone');
  }
  const v = models.Wedge.geometry.attributes.position;
  const halfWidth = (sign: number) => Math.max(...Array.from({ length: v.count }, (_, i) => sign * v.getZ(i) > .39 ? Math.abs(v.getX(i)) : 0));
  assert.ok(halfWidth(1) > .46 && halfWidth(-1) < .34);
});

test('a cut stone keeps the size of its edges, and stays inside its box, however it is scaled', () => {
  const { position, aOff, normal, aS } = models.Ashlar.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    assert.equal(aS.getY(i), BLOCK);
    for (let k = 0; k < 3; k++) {
      assert.equal(Math.abs(position.getComponent(i, k)), .5); // all that scales is the box itself
      assert.ok(aOff.getComponent(i, k) * position.getComponent(i, k) <= 0 && Math.abs(aOff.getComponent(i, k)) < .05);
    }
    assert.ok(Math.abs(new Vector3().fromBufferAttribute(normal as import('three').BufferAttribute, i).length() - 1) < 1e-6);
  }
  const index = models.Ashlar.geometry.index!, at = (i: number) => new Vector3().fromBufferAttribute(position as import('three').BufferAttribute, index.getX(i)).add(new Vector3().fromBufferAttribute(aOff as import('three').BufferAttribute, index.getX(i)));
  for (let i = 0; i < index.count; i += 3) { const a = at(i), b = at(i + 1), c = at(i + 2), n = b.clone().sub(a).cross(c.clone().sub(a)); assert.ok(n.dot(a.add(b).add(c)) > 0, 'faces outwards'); }
});

test('late mesh installation preserves every stamped stone and independent instance buffers', () => {
  const view = new CastleView(scenario, true);
  const painter = new Painter();
  try {
    const wall = view['rectangular'].mesh, tower = view['radial'].mesh;
    const before = [wall, tower].map(m => m.instanceMatrix.array.slice());
    view.install(models);
    painter.install(models);
    assert.deepEqual(wall.instanceMatrix.array, before[0]);
    assert.deepEqual(tower.instanceMatrix.array, before[1]);
    assert.notEqual(wall.geometry.attributes.iA, painter['b'].stone.mesh.geometry.attributes.iA);
    assert.equal(wall.material, models.Ashlar.materials);
    assert.equal(tower.material, models.Wedge.materials);
  } finally {
    painter.dispose();
    view.dispose();
  }
});

test('bell supports move independently, cut wood falls back to fragments and gate ghosts keep their feedback', () => {
  const painter = new Painter(), s = state(), b = painter['b'];
  try {
    painter.paint(s);
    const gate = new Matrix4();
    b.gate.mesh.getMatrixAt(0, gate);
    painter.install(models);
    painter.paint(s);
    assert.deepEqual([b.west.n, b.east.n, b.lintel.n, b.bell.n, b.clapper.n, b.frame.n], [1, 1, 1, 1, 1, 0]);
    const installed = new Matrix4();
    b.gate.mesh.getMatrixAt(0, installed);
    assert.deepEqual(installed, gate);
    const post = s.still.find(t => t.meta.id === 'frame-post-1')!;
    post.meta.id += 'a';
    post.meta.cut = [true, false];
    const ghost = s.still.find(t => t.meta.kind === 'gate')!;
    s.ghosts = [{ ...ghost, tone: 2 }];
    painter.paint(s);
    assert.deepEqual([b.west.n, b.east.n, b.lintel.n, b.frame.n], [0, 1, 1, 1]);
    const feedback = b.gate.mesh.geometry.attributes.iB;
    assert.ok(feedback.getX(b.gate.n - 1) > 0 && feedback.getW(b.gate.n - 1) > 0);
  } finally { painter.dispose(); }
});
