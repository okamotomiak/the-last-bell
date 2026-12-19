import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Box3, Mesh, Object3D, PerspectiveCamera, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { objectList, readObject } from '../src/game/campaign/objectKit.js';
import { roadCompany } from '../src/game/campaign/roadCompany.js';
import { sequence } from '../src/game/campaign/reel.ts';

const loader = new GLTFLoader()
  .setMeshoptDecoder(MeshoptDecoder)
  .register(() => ({ name: 'TestMaps', loadTexture: async () => new Texture() }));
const file = (name: string) => readFileSync(new URL('../public/campaign/' + name, import.meta.url));
const parse = async (name: string) =>
  (await loader.parseAsync(Uint8Array.from(file(name + '.glb')).buffer, '')).scene;
const kit = { tableware: await parse('tableware') };
const props = Object.fromEntries((await parse('crossing')).children.map((o) => [o.userData.prop, o]));
const players = ['Wenna', 'Hedda', 'Varen', 'Ilse', 'Brannoc', 'Mary', 'Teodor'];
const models = Object.fromEntries(
  await Promise.all(
    players.map(async (name) => [
      name,
      (await parse('detail/' + (name === 'Hedda' ? 'goodwife' : name.toLowerCase()))).children[0],
    ]),
  ),
);
const assets: Record<string, unknown> = {};
for (const name of new Set([1, 7, 11, 13, 14].flatMap(objectList))) {
  if (/[DN]$/.test(name)) {
    assert.ok(file('objects/' + name + (name === 'spearD' ? '.jpg' : '.webp')).length > 1024);
    assets['prop_' + name] = new Texture();
  } else assets['prop_' + name] = readObject(Uint8Array.from(gunzipSync(file('objects/' + name + '.bin'))).buffer);
}

function sceneWithProps() {
  const director = roadCompany({ kit, props, low: false, weather: { assets } }, {}, models);
  const camera = new PerspectiveCamera(40, 16 / 9, 0.1, 100);
  return {
    take: (id: string, u: number) => {
      const cue = sequence(parseInt(id), id.includes('e')).find((c) => c.id === id)!;
      const take = director.film(camera, { cue, progress: u, time: 4 * u, mouth: 0 }, false, 4 * u);
      take.scene.updateMatrixWorld(true);
      return take;
    },
    dispose: director.dispose,
  };
}
test('the fitted spear passes through Wenna’s palm and its heel stays planted', () => {
  const { take, dispose } = sceneWithProps();
  try {
    for (const u of [0, 0.51, 0.96, 0.23]) {
      const { scene, ensemble } = take('14b0-1', u);
      const staff = scene.getObjectByName('wenna-spear')!;
      const hand = staff.worldToLocal(ensemble.actors.palm('Wenna', 1));
      assert.ok(Math.hypot(hand.x, hand.z) < 0.001);
      assert.ok(Math.abs(staff.position.y) < 0.01);
      const shovel = scene.getObjectByName('hedda-spade')!;
      for (const s of [-1, 1]) {
        const p = shovel.worldToLocal(ensemble.actors.palm('Hedda', s));
        assert.ok(Math.hypot(p.x, p.z) < 0.001);
      }
    }
  } finally {
    dispose();
  }
});
test('the tomb chalice stays supported through release, the next line and a rewind', () => {
  const { take, dispose } = sceneWithProps();
  try {
    const resting = take('11e1-6', 0.95).scene.getObjectByName('tomb-chalice')!;
    const pos = resting.position.clone();
    const later = take('11e1-7', 0.93).scene;
    const lid = later.children.find(
      (o: Object3D) => o.userData.model === 'body_ashlar' && Math.abs(o.position.y - 0.98) < 0.001,
    )!;
    assert.ok(Math.abs(pos.y - new Box3().setFromObject(lid, true).max.y) < 0.001);
    assert.ok(pos.distanceTo(resting.position) < 0.001);
    take('11e1-6', 0);
    assert.ok(pos.distanceTo(resting.position) > 0.3);
    take('11e1-6', 0.95);
    assert.ok(pos.distanceTo(resting.position) < 0.001);
  } finally {
    dispose();
  }
});
test('a full pull and rewind keep both braided lines at hand height and deterministic', () => {
  const { take, dispose } = sceneWithProps();
  try {
    function pull(u: number) {
      const { scene, ensemble } = take('13e0-7', u);
      const lines = scene.children.filter((o: Object3D) => o.name === 'braided-bell-rope') as Mesh[];
      assert.equal(lines.length, 2);
      return lines.map((line, i) => {
        const p = line.geometry.attributes.position;
        for (const side of [-1, 1]) {
          const palm = ensemble.actors.palm(i ? 'Teodor' : 'Varen', side);
          let gap = Infinity;
          for (let j = 0; j < p.count; j++)
            gap = Math.min(gap, new Vector3().fromBufferAttribute(p, j).distanceTo(palm));
          assert.ok(gap < 0.025, 'palm clearance ' + gap);
        }
        return p.array.slice();
      });
    }
    const start = pull(0);
    assert.notDeepEqual(start, pull(1));
    assert.deepEqual(start, pull(0));
  } finally {
    dispose();
  }
});
test('Mary receives the first bowl with both hands and it disappears on the cut', () => {
  const { take, dispose } = sceneWithProps();
  try {
    const { scene, ensemble } = take('13e2-2', 1);
    const bowl = scene.getObjectByName('first-bowl')!;
    for (const side of [-1, 1]) assert.ok(ensemble.actors.palm('Mary', side).distanceTo(bowl.position) < 0.15);
    take('13e2-3', 0);
    assert.equal(bowl.visible, false);
  } finally {
    dispose();
  }
});
