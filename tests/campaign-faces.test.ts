import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Mesh, Texture } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { castAt } from '../src/game/campaign/detail.js';
import { company } from '../src/game/campaign/company.js';
import { sequence } from '../src/game/campaign/reel.ts';
import { perform } from '../src/game/campaign/facialActing.js';
import { decodeFace } from '../src/game/campaign/portrait.js';

const asset = (path: string) => readFileSync(new URL('../public/campaign/' + path, import.meta.url));
const cache = (name: string) => Uint8Array.from(gunzipSync(asset('faces/' + name + '.bin'))).buffer;
const aliases: Record<string, string> = { Guard: 'footman', Sentry: 'guard', Tam: 'villager', Hedda: 'goodwife' };

test('each speaking or listening cast member has 21 transferred shapes and two sculpt channels on the right mesh', () => {
  const names = new Set<string>(Array.from({ length: 15 }, (_, i) => castAt(i + 1)).flat());
  assert.equal(names.size, 17);
  for (const name of names) {
    const face = decodeFace(cache(name));
    const glb = asset('detail/' + (aliases[name] || name.toLowerCase()) + '.glb');
    const header = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
    assert.equal(face.count, header.accessors[header.meshes[0].primitives[0].attributes.POSITION].count, name);
    assert.ok(face.indices.length < face.count * 0.08);
    const span = face.indices.length * 5;
    for (let i = 0; i < 23; i++)
      assert.ok(
        face.fields.subarray(i * span, (i + 1) * span).some((x) => x !== 0),
        name + ' / ' + i,
      );
  }
});

test('bad face caches are rejected before reaching the shader', () => {
  const data = cache('Hedda');
  assert.throws(() => decodeFace(data.slice(0, -3)));
  new Float32Array(data, 16, 1)[0] = NaN;
  assert.throws(() => decodeFace(data));
});

test('Moor double blink and listener reactions can be scrubbed without moving the speech track', async () => {
  const parser = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(() => ({ name: 'dummyTexture', loadTexture: async () => new Texture() }));
  const detail: Record<string, Mesh> = {};
  const assets: Record<string, unknown> = { iris0: new Texture(), iris1: new Texture(), iris2: new Texture() };
  for (const name of ['Brannoc', 'Teodor']) {
    detail[name] = (
      await parser.parseAsync(Uint8Array.from(asset('detail/' + name.toLowerCase() + '.glb')).buffer, '')
    ).scene.children[0] as Mesh;
    assets['face' + name] = decodeFace(cache(name));
  }
  const troupe = company({}, detail);
  const cue = sequence(8, true).find((c) => c.id === '8e0-2')!;
  const sample = (time: number, loading = false) => {
    const Brannoc = troupe.place('Brannoc', 0.5, 0, 0, time, { talk: true, cue, elapsed: time });
    const Teodor = troupe.place('Teodor', -0.5, 1, 0, time);
    const rig = Brannoc.performanceRig;
    const jaw = rig.mesh.morphTargetInfluences[0];
    perform({ Brannoc, Teodor }, loading ? {} : assets, { time, cue }, time, false);
    assert.equal(rig.mesh.morphTargetInfluences[0], jaw);
    assert.equal(Teodor.performanceRig.mesh.morphTargetInfluences[0], 0);
    if (loading) {
      assert.ok(!rig.face);
      return;
    }
    return {
      blink: rig.face.surface.lidPose.value.x,
      listener: Teodor.performanceRig.face.surface.creases.value.x,
      gaze: rig.face.surface.trackEyes.value.toArray(),
      jaw,
      points: rig.mesh.geometry.attributes.position.array.slice(),
    };
  };
  try {
    sample(0, true);
    const first = sample(5.8)!;
    assert.ok(first.blink > 0.9 && sample(6)!.blink < 0.1 && sample(6.2)!.blink > 0.9);
    assert.ok(sample(7)!.listener > sample(1)!.listener);
    assert.notDeepEqual(first.points, sample(1)!.points);
    assert.deepEqual(first, sample(5.8));
  } finally {
    troupe.dispose();
  }
});
