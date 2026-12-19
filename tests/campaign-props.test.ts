import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Box3, Group, PerspectiveCamera, InstancedMesh, Matrix4, Mesh, Object3D, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { approach, footfall, leadHorse } from '../src/game/campaign/horse.js';
import { countryside, palace } from '../src/game/campaign/props.js';
import { roadCompany } from '../src/game/campaign/roadCompany.js';
import { sequence } from '../src/game/campaign/reel.ts';
import { company } from '../src/game/campaign/company.js';
import { wildflowers } from '../src/game/campaign/wildflowers.js';
import { road } from '../src/game/campaign/land.js';
import { fitting, practiceBell, hearth } from '../src/game/campaign/crossing.js';

const files = new URL('../public/campaign/', import.meta.url);
const loader = new GLTFLoader()
  .setMeshoptDecoder(MeshoptDecoder)
  .register(() => ({ name: 'TestMaps', loadTexture: async () => new Texture() }));
function read(name: string) {
  const bytes = readFileSync(new URL(name + '.glb', files));
  return loader.parseAsync(Uint8Array.from(bytes).buffer, '');
}
const packs = await Promise.all(['road', 'court', 'mill', 'abbey', 'ford', 'flora'].map(read));
const roots = packs.flatMap(({ scene }) => scene.children);
const props: Record<string, Object3D> = Object.fromEntries(roots.map((node) => [node.userData.prop, node]));
const sources = JSON.parse(readFileSync(new URL('../art/campaign/sources.json', import.meta.url), 'utf8'));

test('all 27 scene assets and 6 plant models have self-contained geometry, credits and unique source IDs', () => {
  assert.equal(roots.length, 33);
  assert.equal(new Set(roots.map((n) => n.userData.source)).size, 33);
  assert.deepEqual(Object.keys(props).sort(), Object.keys(sources).sort());
  const credits = readFileSync(new URL('PROPS-CREDITS.txt', files), 'utf8');
  for (const [key, node] of Object.entries(props)) {
    const m = sources[key];
    assert.equal(m.uid, node.userData.source);
    assert.ok(credits.includes(m.url) && credits.includes(m.author) && credits.includes(m.license), key);
    const size = new Box3().setFromObject(node, true).getSize(new Vector3());
    assert.ok(
      size.toArray().every((v) => v > 0 && Number.isFinite(v)),
      key,
    );
    if (key === 'team') assert.ok(size.length() < 5);
  }
});

test('walk has planted contacts, clears the ground in swing and stops before Teodor offers the lead', () => {
  assert.equal(approach(0), 0);
  assert.equal(approach(0.9), approach(1));
  for (let i = 0; i < 100; i++) assert.ok(approach(i / 100) <= approach((i + 1) / 100));
  assert.ok(Math.abs(footfall(0.15, 0).forward - footfall(0.48, 0).forward - 0.33) < 1e-5);
  assert.ok(footfall(1.2, 0).swing > 0.9);
  for (let i = 0; i <= 100; i++) {
    const planted = [0, 0.25, 0.5, 0.75].filter((offset) => footfall(i / 65, offset).swing === 0);
    assert.ok(planted.length >= 2);
  }
});

test('road sequence keeps the lead in the active hand and supports jumping directly to the handoff', async () => {
  const stage = new Group();
  stage.position.set(-31, 1.15, 9.38);
  stage.scale.setScalar(0.505);
  const models = {
    Teodor: (await read('cast/teodor')).scene.children[0],
    Tam: (await read('detail/villager')).scene.children[0],
  };
  const troupe = company({}, models);
  const horse = leadHorse(props, stage);
  const add = (name: string, x: number, z: number, yaw: number, look: number, opts: object) => {
    const root = troupe.place(name, x, z, yaw, 1, { ...opts, look });
    if (!root.parent) stage.add(root);
  };
  function sample(line: number, progress: number, calm = false) {
    const pose = horse.pose({ cue: { line }, time: progress * 4.21, progress }, calm, add, troupe);
    const upper = horse.root.getObjectByName("DEF-lip_upperC_44")!.getWorldPosition(new Vector3());
    const lower = horse.root.getObjectByName("DEF-lip_lowerC_16")!.getWorldPosition(new Vector3());
    assert.ok(upper.distanceTo(lower) < 0.055, "resting muzzle gap " + upper.distanceTo(lower));
    const lead = horse.root.children.find((n: Object3D) => n instanceof Mesh) as Mesh;
    const attr = lead.geometry.attributes.position;
    const hand = new Vector3();
    for (let i = attr.count - 8; i < attr.count - 1; i++) hand.add(new Vector3().fromBufferAttribute(attr, i));
    const end = lead.localToWorld(hand.divideScalar(7));
    const gap = Math.min(end.distanceTo(troupe.palm('Teodor', -1)), end.distanceTo(troupe.palm('Tam', 1)));
    assert.ok(gap < 0.05, 'lead to nearest hand ' + gap);
    return { ...pose, end };
  }
  const held = sample(2, 0.5);
  assert.ok(held.end.distanceTo(troupe.palm('Tam', 1)) < 0.001);
  const start = sample(0, 0);
  assert.ok(start.end.distanceTo(troupe.palm('Teodor', -1)) < 0.001);
  for (let i = 0; i <= 32; i++) sample(0, i / 32);
  for (let i = 0; i <= 24; i++) sample(1, i / 24);
  assert.ok(start.tx - held.tx > 3);
  assert.ok(sample(2, 0.5).end.distanceTo(held.end) < 0.001);
  assert.equal(sample(0, 0.2, true).remaining, 0);
  horse.dispose();
  troupe.dispose();
  assert.equal(stage.children.length, 0);
});

test('the crown stays above Teodor’s brow throughout the placement and a rewind', async () => {
  const models = Object.fromEntries(
    await Promise.all(['Teodor', 'Ilse', 'Varen'].map(async n => [n, (await read('cast/' + n.toLowerCase())).scene.children[0]])),
  );
  const stage = roadCompany({ kit: {}, props, low: false }, {}, models);
  const camera = new PerspectiveCamera(40, 16 / 9, 0.1, 100);
  const cue = sequence(13, true).find(c => c.id === '13e1-0')!;
  const at = (progress: number) => {
    const t = progress * 9;
    const { scene } = stage.film(camera, { cue, progress, time: t, mouth: 0 }, false, t);
    const crown = scene.getObjectByName('coronation-circlet')!;
    const y = crown.position.y;
    assert.ok(y > 1.71 && y < 1.94, 'band centre ' + y + ' at ' + progress);
    if (progress > 0.22) assert.ok(y < 1.81, 'crown should sit on the head');
    return y;
  };
  try {
    const middle = at(0.12);
    for (let frame = 0; frame <= 100; frame++) at(frame / 100);
    assert.ok(Math.abs(at(0.12) - middle) < 1e-5);
  } finally {
    stage.dispose();
  }
});

test('Varen travels on the animated stallion and both reins stay in his hands through a seek', async () => {
  const stage = new Group();
  const actors = company({}, { Varen: (await read('cast/varen')).scene.children[0] });
  const horse = leadHorse(props, stage);
  const stallion = horse.root.getObjectByName('stallion')!;
  const frame = (distance: number) => {
    const rider = actors.place('Varen', 0, 0, Math.PI / 2, 1, { sit: 0.66 });
    if (!rider.parent) stage.add(rider);
    horse.ride(rider, actors, distance, distance * 0.85, 0.01);
    assert.ok(Math.abs(stallion.position.x - rider.position.x - 0.08) < 1e-6);
    const reins = horse.root.children.filter((o: Object3D) => o instanceof Mesh) as Mesh[];
    assert.equal(reins.length, 2);
    const hands = reins.map((rein, index) => {
      const points = rein.geometry.attributes.position;
      const end = new Vector3();
      for (let i = points.count - 8; i < points.count - 1; i++) end.add(new Vector3().fromBufferAttribute(points, i));
      const grip = rein.localToWorld(end.divideScalar(7));
      assert.ok(grip.distanceTo(actors.palm('Varen', index ? -1 : 1)) < 0.001);
      return grip;
    });
    return hands;
  };
  const midpoint = frame(2.71);
  frame(5.42);
  frame(0);
  frame(2.71).forEach((p, i) => assert.ok(p.distanceTo(midpoint[i]) < 1e-5));
  horse.dispose();
  actors.dispose();
});

test('mill axle, convoy, chamber and plants work independently with missing packs', () => {
  for (const set of [{ ...props, walk: packs[0].animations[0] }, {}]) {
    const scene = new Group(),
      wheels: Group[] = [];
    const chamber = new Group();
    const dress = palace(chamber, set);
    const land = countryside(scene, set, () => 1, false, 2, wheels);
    land.cue('2b0-0', 1);
    dress(true, false);
    if ('walk' in set) {
      assert.ok(wheels[0].getObjectByName('WheelPart'));
      assert.equal(chamber.getObjectByName('throne')?.visible, true);
      assert.ok(scene.getObjectByName('foxglove'));
      const hull = new Box3().setFromObject(scene.getObjectByName('boat')!, true);
      assert.ok(hull.min.y < 0 && hull.max.y > 0, 'waterline must intersect the hull even by a steep bank');
      const team = scene.getObjectByName('team')!;
      const x = team.getWorldPosition(new Vector3()).x;
      land.cue('2b0-0', 3);
      assert.ok(team.getWorldPosition(new Vector3()).x < x);
      dress(false, true);
      assert.equal(chamber.getObjectByName('throne')?.visible, false);
    } else assert.equal(wheels.length, 0);
    land.dispose();
  }
});

test('all six plants leave paths clear, thin out at low quality and disappear at atlas height', () => {
  function meadow(low: boolean, wins = 0) {
    const field = new Group();
    const batch = wildflowers(field, props, () => 0.215, low, wins);
    const growth = field.children[0];
    const seen = new Set<string>();
    const matrix = new Matrix4();
    const counts: Record<string, number> = {};
    for (const mesh of growth.children) {
      assert.ok(mesh instanceof InstancedMesh);
      seen.add(mesh.name);
      counts[mesh.name] = (counts[mesh.name] ?? 0) + mesh.count;
      const source = props[mesh.name];
      const part = source.getObjectByProperty('geometry', mesh.geometry);
      assert.ok(part);
      const origin = new Vector3().applyMatrix4(part.matrixWorld.clone().invert());
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        const { x, y, z } = origin.clone().applyMatrix4(matrix);
        assert.ok(road(x, z) >= 0.60999);
        assert.ok(Math.abs(y - (0.215 - 0.026)) < 0.0001);
      }
    }
    assert.deepEqual([...seen].sort(), ['cattail', 'daisy', 'fern', 'foxglove', 'grasses', 'thistle']);
    batch.tick(1, { position: { y: 32 } });
    assert.equal(growth.visible, false);
    batch.tick(1, { position: { y: 4 } });
    assert.equal(growth.visible, true);
    batch.dispose();
    return counts;
  }
  const original = meadow(false),
    sparse = meadow(true),
    burned = meadow(false, 3);
  for (const name of Object.keys(original)) assert.ok(sparse[name] < original[name]);
  assert.ok(burned.daisy < original.daisy);
  assert.deepEqual(meadow(false), original);
});

test('the live feast dresses the high table without carrying the decorations into either wine scene', () => {
  const scene = new Group();
  const vase = new Mesh();
  vase.name = 'vase';
  const dress = palace(scene, props, vase);
  const feast = scene.getObjectByName('coronation')!;
  const visible = (name: string) => {
    const found: Object3D[] = [];
    scene.traverseVisible((obj) => {
      if (obj.name === name && (obj.parent === scene || obj.parent === feast)) found.push(obj);
    });
    return found;
  };
  for (let replay = 0; replay < 2; replay++) {
    dress(false, true);
    assert.ok(feast.visible);
    for (const name of ['daisy', 'fern']) assert.ok(visible(name).length, name);
    const locations = (name: string) => visible(name).map((obj) => [obj.position.x, obj.position.z]);
    assert.equal(visible('vase').length, 2);
    assert.deepEqual(locations('foxglove'), locations('vase'));
    assert.equal(visible('oak').length, 1);
    assert.equal(visible('throne').length, 2);
    assert.equal(visible('instrument').length, 1);
    const order = visible('order')[0];
    assert.ok(new Box3().setFromObject(order, true).max.x < 1.4, 'keep the scroll clear of Varen’s cup');
    dress(false, false);
    assert.ok(!feast.visible);
    assert.equal(visible('order').length, 0);
    assert.equal(visible('throne').length, 0);
    assert.equal(visible('instrument').length, 1);
    dress(true, false);
    assert.equal(visible('throne').length, 1);
    assert.equal(visible('order').length, 1);
    assert.equal(visible('fern').length, 0);
  }
  const missing = new Group();
  palace(missing, { oak: props.oak }, vase)(false, true);
  assert.ok(missing.getObjectByName('oak'));
  assert.equal(missing.getObjectByName('vase'), undefined);
});

test('later sets fit nine credited props to their supports without moving the shared models', async () => {
  const manifest = JSON.parse(readFileSync(new URL('../art/campaign/crossing.json', import.meta.url), 'utf8'));
  const credits = readFileSync(new URL('CROSSING-CREDITS.txt', files), 'utf8');
  const { scene } = await read('crossing');
  assert.deepEqual(scene.children.map((n) => n.userData.prop).sort(), Object.keys(manifest).sort());
  assert.equal(new Set(scene.children.map((n) => n.userData.source)).size, 9);
  const pivot = new Group();
  for (const model of scene.children) {
    const meta = manifest[model.userData.prop];
    assert.equal(model.userData.source, meta.uid);
    assert.ok([meta.author, meta.url, meta.license].every((s) => credits.includes(s)));
    const original = new Box3().setFromObject(model, true);
    const piece = fitting(pivot, model, 1, 2, 3, 0.8, 2.2, 0.32);
    assert.ok(piece);
    const box = new Box3().setFromObject(piece, true);
    assert.ok(Math.abs(box.min.y - 2) < 1e-5);
    assert.ok(box.getSize(new Vector3()).distanceTo(new Vector3(0.8, 2.2, 0.32)) < 1e-5);
    assert.ok(original.equals(new Box3().setFromObject(model, true)));
    assert.equal(model.parent, scene);
  }
  assert.equal(fitting(pivot, null, 0, 0, 0, 1, 1, 1), null);
  pivot.rotation.y = 1.2;
  for (const name of ['door', 'latch']) {
    const position = pivot.getObjectByName(name)!.getWorldPosition(new Vector3());
    assert.ok(position.distanceTo(new Vector3(1, 2, 3).applyMatrix4(pivot.matrixWorld)) < 1e-5);
  }
});

test('the practice bell rests on its lip with a fracture that closes below the crown', () => {
  const resources = new Set<{ dispose(): void }>();
  const bell = practiceBell(<T extends { dispose(): void }>(r: T) => { resources.add(r); return r; });
  bell.position.y = 0.775;
  assert.ok(Math.abs(new Box3().setFromObject(bell, true).min.y - 0.775) < 1e-6);
  const pos = (bell.children[0] as Mesh).geometry.getAttribute('position');
  const at = (i: number) => new Vector3().fromBufferAttribute(pos, i);
  const gaps: number[] = [];
  for (let i = 0; i < pos.count;) {
    const start = at(i++);
    while (i < pos.count && pos.getY(i) === start.y) i++;
    gaps.push(start.distanceTo(at(i - 1)));
  }
  assert.ok(gaps[0] > 0.02 && gaps[gaps.length - 1] < 1e-6);
  assert.ok(gaps.every((g, i) => Number.isFinite(g) && (!i || g <= gaps[0] + 0.001)));
  resources.forEach((r) => r.dispose());
});

test('torches stay lit with missing textures, accept late atlases and rewind on both settings', () => {
  for (const low of [true, false]) {
    const scene = new Group();
    const assets: Record<string, Texture> = {};
    const updates: ((t: number) => void)[] = [];
    const resources = new Set<{ dispose(): void }>();
    hearth(scene, assets, <T extends { dispose(): void }>(r: T) => { resources.add(r); return r; }, updates, 2, 1, 3, low);
    const step = (t: number) => updates.forEach((f) => f(t));
    step(0);
    assert.equal(scene.children.length, 2);
    assets.fire = new Texture();
    step(1);
    assert.ok(scene.getObjectByName('Torch fire'));
    assets.smoke = new Texture();
    const frame = (t: number) => {
      step(t);
      const flame = scene.getObjectByName('Torch fire') as Mesh;
      const smoke = scene.getObjectByName('Torch smoke');
      assert.equal(!!smoke, !low);
      assert.equal(scene.children.length, low ? 3 : 4);
      return [(flame.material as import('three').ShaderMaterial).uniforms.a.value, smoke?.position.x];
    };
    const first = frame(2);
    assert.notDeepEqual(frame(3), first);
    assert.deepEqual(frame(2), first);
    for (const tex of Object.values(assets)) assert.ok(!resources.has(tex));
    resources.forEach((r) => r.dispose());
  }
});

test('later furnishings retain credits, support heights and independent rigs', async () => {
  const manifest = JSON.parse(readFileSync(new URL('../art/campaign/furnishings.json', import.meta.url), 'utf8'));
  const credits = readFileSync(new URL('FURNISHINGS-CREDITS.txt', files), 'utf8');
  const { scene } = await read('furnishings');
  assert.equal(scene.children.length, 13);
  const group = new Group();
  for (const source of scene.children) {
    const key = source.userData.prop, entry = manifest[key];
    assert.equal(source.userData.source, entry.uid);
    if (entry.author) {
      assert.ok(credits.includes(entry.url) && credits.includes(entry.author) && credits.includes(entry.license), key);
    } else {
      assert.match(key, /^(older|younger)Child$/);
      assert.ok(credits.includes('Tripo'));
      let moving = 0, planted = 0;
      source.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        const pos = node.geometry.attributes.position, [turn] = node.geometry.morphAttributes.position;
        assert.equal(node.morphTargetInfluences?.length, 1);
        node.updateWorldMatrix(true, false);
        for (let i = 0; i < pos.count; i++) {
          const v = new Vector3().fromBufferAttribute(pos, i).applyMatrix4(node.matrixWorld);
          const delta = new Vector3().fromBufferAttribute(turn, i).multiply(node.scale);
          if (v.y < 0.35) {
            assert.ok(delta.length() < 0.0001);
            planted++;
          }
          if (v.y > 0.8 && delta.length() > 0.01) moving++;
        }
      });
      assert.ok(moving > 100 && planted > 100, key);
    }
    const item = fitting(group, source, 1.53, 0.2, -1.16, 1.38, 1.22, 0.57, -0.25)!;
    group.updateMatrixWorld(true);
    const bounds = new Box3().setFromObject(item, true);
    assert.ok(Math.abs(bounds.min.y - 0.2) < 0.001 && Math.abs(bounds.max.y - 1.42) < 0.001, key);
  }
  for (const key of ['mossy_cobblestone', 'castle_wall_slates']) {
    assert.ok(credits.includes('https://polyhaven.com/a/' + key));
    for (const channel of ['Diffuse', 'nor_gl']) {
      const bytes = readFileSync(new URL(key + '_' + channel + '.webp', files));
      assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    }
  }
});
