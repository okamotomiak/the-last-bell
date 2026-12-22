import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Mesh, MeshStandardMaterial, SkinnedMesh, Texture } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import sharp from 'sharp';
import { capable, detailLibrary } from '../src/game/campaign/detail.js';
import { validRig, roadCast } from '../src/game/campaign/leads.js';
import { company } from '../src/game/campaign/company.js';
import { speechPose } from '../src/game/campaign/speech.js';
import { sequence } from '../src/game/campaign/reel.ts';

const counts = {
  aldwyn: 147930,
  brannoc: 149832,
  ilse: 147680,
  mardek: 148044,
  teodor: 146734,
  varen: 145866,
  mary: 147222, fenn: 148914, wenna: 147310, ungar: 148074, kael: 149630, osk: 147372, lene: 148804,
  footman: 78460,
  goodwife: 78826,
  guard: 17286,
  villager: 79640,
};
const parser = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(() => ({
  name: 'inMemoryTexture',
  loadTexture: async () => new Texture({ width: 2048, height: 2048 } as HTMLImageElement),
}));
const bytes = (name: string) => readFileSync(new URL('../public/campaign/detail/' + name + '.glb', import.meta.url));
const parse = async (name: string) =>
  (await parser.parseAsync(Uint8Array.from(bytes(name)).buffer, '')).scene.children[0] as Mesh;

test('cinematic meshes keep source topology, 2K paint, finite normals, valid indices and four normalized weights', async () => {
  for (const [name, count] of Object.entries(counts)) {
    const raw = bytes(name),
      end = 20 + raw.readUInt32LE(12);
    const json = JSON.parse(raw.subarray(20, end).toString());
    const image = json.bufferViews[json.images[0].bufferView],
      start = end + 8 + image.byteOffset;
    const info = await sharp(raw.subarray(start, start + image.byteLength)).metadata();
    assert.deepEqual([info.width, info.height, info.format], [2048, 2048, 'jpeg']);
    const m = await parse(name);
    assert.ok(validRig(m, name, count < 100000), name);
    const { position, normal, _bones, _blend } = m.geometry.attributes,
      idx = m.geometry.index!;
    assert.equal(idx.count, count * 3);
    assert.equal(idx.array.BYTES_PER_ELEMENT, position.count > 65535 ? 4 : 2);
    assert.ok(idx.array.every((i) => i < position.count));
    assert.ok(normal.array.every(Number.isFinite));
    for (let i = 0; i < position.count; i++) {
      let sum = 0;
      for (let j = 0; j < 4; j++) {
        assert.ok(_bones.getComponent(i, j) < 14);
        sum += _blend.getComponent(i, j);
      }
      assert.ok(Math.abs(sum - 1) < 1e-6);
    }
  }
});

test('one performance per spoken campaign line, with deterministic interpolation and resting endpoints', () => {
  const cues = Array.from({length: 15}, (_, i) => i + 1).flatMap((n) => [...sequence(n, false), ...sequence(n, true)]).filter((c) => c.voice);
  const recordings = JSON.parse(readFileSync(new URL('../art/feast/voices.json', import.meta.url), 'utf8'));
  assert.equal(cues.length, 197);
  const later = JSON.parse(readFileSync(new URL('../art/feast/voices-later.json', import.meta.url), 'utf8'));
  assert.equal(new Set(later.map((x: { generation_id: string }) => x.generation_id)).size, 170);
  assert.equal(new Set(recordings.map((x: { generation_id: string }) => x.generation_id)).size, 52);
  for (const cue of cues) {
    assert.ok([...recordings, ...later].some((x: { voice: string; role: string }) => x.voice === cue.voice && x.role === cue.speaker));
    const rest = [0, 0, 0, 0, 0];
    assert.deepEqual(speechPose(cue, 0), rest);
    assert.deepEqual(speechPose(cue, 60), rest);
    let max = 0;
    for (let f = 0; f < 24 * 16; f++) {
      const pose = speechPose(cue, f / 24);
      assert.equal(pose.length, 5);
      assert.ok(pose.every((a: number) => a >= -0.16 && a <= 1));
      max = Math.max(max, pose[0]);
      assert.ok(Math.abs(speechPose(cue, (f + 0.5) / 24)[0] - (pose[0] + speechPose(cue, (f + 1) / 24)[0]) / 2) < 1e-6);
    }
    assert.ok(max > 0.15, cue.id);
  }
  assert.equal(speechPose({ voice: 'revised' }, 1), null);
});

test('preload is optional, cancels stale decodes, tolerates missing files and never swaps a speaking actor', async () => {
  assert.equal(capable('low', {}), false);
  assert.equal(capable('high', { connection: { saveData: true } }), false);
  assert.equal(capable('high', { deviceMemory: 2 }), false);
  assert.equal(capable('high', {}), true);
  let calls = 0;
  const request = async (input: RequestInfo | URL) => {
    calls++;
    return String(input).endsWith('teodor.glb')
      ? new Response(Uint8Array.from(bytes('teodor')))
      : new Response(null, { status: 404 });
  };
  const disabled = detailLibrary(false, parser, request);
  await disabled.preload(2);
  assert.equal(calls, 0);
  const lib = detailLibrary(true, parser, request);
  const stale = lib.preload(2);
  lib.dispose();
  await stale;
  assert.deepEqual(lib.ready, {});
  const base = await parse('teodor');
  const troupe = company({ Teodor: base }, lib.ready);
  const first = troupe.place('Teodor', 0, 0, 0, 0);
  await lib.preload(2);
  assert.deepEqual(Object.keys(lib.ready), ['Teodor']);
  assert.equal(troupe.place('Teodor', 0, 0, 0, 1), first);
  const high = (lib.ready as Record<string, Mesh>).Teodor;
  assert.notEqual(
    ((first.children[0] as SkinnedMesh).material as MeshStandardMaterial).map,
    (high.material as MeshStandardMaterial).map,
  );
  let disposed = false;
  high.geometry.addEventListener('dispose', () => {
    disposed = true;
  });
  await lib.preload(4);
  assert.equal(disposed, false);
  lib.dispose();
  assert.equal(disposed, true);
  troupe.dispose();
});

test('the road cast plays every spoken cue on both rigs and returns to rest on rewind', async () => {
  const names = new Set(Object.values(roadCast).flat());
  const lines = Array.from({ length: 15 }, (_, i) => i + 1)
    .flatMap((n) => [...sequence(n, false), ...sequence(n, true)].map((cue) => ({ n, cue })))
    .filter(({ cue }) => cue.voice && names.has(cue.speaker));
  assert.equal(names.size, 7);
  assert.equal(lines.length, 28);
  for (const name of names) {
    const id = name.toLowerCase();
    const base = readFileSync(new URL('../public/campaign/cast/' + id + '.glb', import.meta.url));
    const low = (await parser.parseAsync(Uint8Array.from(base).buffer, '')).scene.children[0] as Mesh;
    assert.ok(validRig(low, id));
    for (const model of [low, await parse(id)]) {
      const troupe = company({ [name]: low }, model === low ? {} : { [name]: model });
      const root = troupe.place(name, 0, 0, 0, 0);
      const actor = root.children[0] as SkinnedMesh;
      assert.ok(actor.isSkinnedMesh);
      assert.equal(actor.geometry.attributes.position.count, model.geometry.attributes.position.count);
      const jaw = actor.geometry.morphAttributes.position?.[0];
      assert.ok(jaw, name);
      let moved = 0;
      for (let i = 0; i < jaw.count; i++) {
        if (jaw.getY(i) >= -0.001) continue;
        moved++;
        const p = actor.geometry.attributes.position;
        assert.ok(Math.abs(p.getY(i) - model.userData.lip) < 0.07 && p.getZ(i) > 0, name);
      }
      assert.ok(moved > 5, name);
      const turns = lines.filter(({ cue }) => cue.speaker === name);
      assert.ok(turns.length > 0);
      for (const { n, cue } of turns) {
        assert.ok(roadCast[n as keyof typeof roadCast]?.includes(name), cue.id);
        const sample = (elapsed: number, talk = true) => {
          troupe.place(name, 0, 0, 0, elapsed, { cue, elapsed, talk });
          return actor.morphTargetInfluences![0];
        };
        let peak = 0;
        for (let f = 0; f < 24 * 16; f += 2) {
          const value = sample(f / 24);
          assert.equal(value, speechPose(cue, f / 24)![0], cue.id);
          peak = Math.max(peak, value);
        }
        assert.ok(peak > 0.15, cue.id);
        assert.equal(sample(1, false), 0);
        assert.equal(sample(0), 0);
      }
      troupe.dispose();
    }
  }
});
