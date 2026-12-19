import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, type InstancedMesh } from 'three';
import { readFileSync, existsSync } from 'node:fs';
import { sequence } from '../src/game/campaign/reel.ts';
import { layers, sounds, lightning } from '../src/game/campaign/living/cues.js';
import { approach } from '../src/game/campaign/living/reaction.js';
import { contacts } from '../src/game/campaign/living/contacts.js';

const base = (file: string) => new URL('../public/campaign/living/' + file, import.meta.url);
const all = Array.from({ length: 15 }, (_, i) => [...sequence(i + 1, false), ...sequence(i + 1, true)]).flat();

test('all wildlife, all six storm timings and the mounted exit have real story cues', () => {
  const seen = new Set<string>(),
    flashes = new Set<string>();
  for (const { id, shot } of all) {
    const { animals, weather } = layers(id);
    for (const a of animals) seen.add(a);
    if (shot === 'ash') assert.deepEqual(animals, []);
    if (weather) assert.ok(['moor', 'tower', 'ash', 'camp', 'gates'].includes(shot));
    for (const [name, delay] of sounds(id)) {
      if (name !== 'rain') assert.ok(existsSync(base(name + '.mp3')));
      if (name === 'thunder') {
        const strike = lightning[weather as keyof typeof lightning];
        assert.ok(Number(delay) > strike[0]);
        assert.ok(Math.abs((Number(delay) - strike[0]) * 343 - strike[3]) < 0.001);
        flashes.add(String(weather));
      }
    }
  }
  assert.deepEqual(
    [...seen].sort(),
    'abbeyBee bridge candle cart flock honey lantern lights millFish pageBlue shade shelter snowHare stair toll water wings winter woodland'.split(
      ' ',
    ),
  );
  assert.deepEqual(flashes, new Set(Object.keys(lightning)));
  assert.equal(layers('11e0-12').weather, 'track');
  for (const id of ['1b4-0', '6b1-1', '11b2-0', '7e1-2', '13e1-0'])
    assert.deepEqual(layers(id), { animals: [], weather: null });
});

test('hoof and boot impacts latch until a lift, freeze with the frame and clear on rewind', () => {
  const hoof = new Vector3(1, 0.27, 2),
    boot = new Vector3(3, 0.15, 4);
  const track = contacts({
    steed: { root: { visible: true }, hooves: [{ getWorldPosition: (v: Vector3) => v.copy(hoof) }] },
    cast: { walker: { visible: true, performanceRig: { b: { 5: { localToWorld: (v: Vector3) => v.copy(boot) } } } } },
  });
  assert.deepEqual(track(0), []);
  hoof.y = 0.18;
  boot.y = 0.07;
  const two = track(1);
  assert.equal(two.length, 2);
  hoof.x = 4;
  assert.deepEqual(track(1), two);
  assert.equal(track(2).length, 2);
  assert.equal(track(2)[1][1], 0.957);
  assert.deepEqual(track(0), []);
  assert.deepEqual(track(52), []);
});

test('all external crow textures and the hare decoder ship with the campaign', () => {
  const data = readFileSync(base('crow-local.glb'));
  const gltf = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)));
  for (const img of gltf.images) assert.ok(existsSync(base(img.uri)));
  for (const file of ['basis/basis_transcoder.js', 'basis/basis_transcoder.wasm', 'mountain-hare.glb'])
    assert.ok(existsSync(base(file)));
  const credits = readFileSync(base('Credits.txt'), 'utf8');
  assert.equal(credits.split('Source assets and adaptations')[1].match(/asset-gallery-detail/g)?.length, 7);
});

test('compacted bee indices never cross a wing or body part', () => {
  const model = JSON.parse(readFileSync(base('beeModel.json'), 'utf8'));
  const bytes = readFileSync(base('bee.bin'));
  const end = model.at(-1),
    offset = (end.offset + end.count) * 40;
  assert.equal(offset + (end.first + end.indices) * 4, bytes.byteLength);
  for (const part of model)
    for (let i = 0; i < part.indices; i++) assert.ok(bytes.readUInt32LE(offset + (part.first + i) * 4) < part.count);
});

test('unloaded scene, map return, calm mode and repeated clears use base rendering', async () => {
  const { living } = await import('../src/game/campaign/living/index.js');
  const rise = { value: -10 };
  const life = living(null, { rivers: { mesh: { material: { uniforms: { rise } } } } }, 'low', () => {});
  for (const id of [undefined, '6b1-1', undefined, '13b1-0', undefined]) {
    const frame = { cue: id ? { id } : undefined, time: 1, paused: true };
    assert.equal(
      life.draw(frame, null, null, null, 1, id === '13b1-0', (storm: boolean) => storm),
      false,
    );
    assert.equal(rise.value, -10);
  }
  life.dispose();
  life.dispose();
});

test('the wind bake has 144 complete frames and rejects truncated data', async () => {
  const { rainFrames } = await import('../src/game/campaign/living/shower.js');
  const bake = readFileSync(base('rain.bin'));
  assert.equal(rainFrames(bake.buffer).length, 144);
  assert.throws(() => rainFrames(new ArrayBuffer(0)));
  assert.throws(() => rainFrames(bake.buffer.slice(0, 20)));
});

test('the bridge cutaway yields to dialogue and requires a loaded flock', async () => {
  const { PerspectiveCamera } = await import('three');
  const { insert } = await import('../src/game/campaign/living/inserts.js');
  const camera = new PerspectiveCamera();
  assert.equal(
    insert('9e0-10', 1, () => true, camera),
    undefined,
  );
  assert.equal(
    insert('9e0-10', 4, () => false, camera),
    undefined,
  );
  assert.ok(insert('9e0-10', 4, () => true, camera));
  assert.equal(
    insert('9e0-10', 7, () => true, camera),
    undefined,
  );
});

test('a visitor triggers flight by distance, including slow frames, pauses and rewinds', () => {
  const flight = approach(2);
  assert.equal(flight(0, Infinity), -Infinity);
  assert.equal(flight(9, 3), -Infinity);
  assert.equal(flight(11, 1), 1);
  assert.equal(flight(11, 1), 1);
  assert.equal(flight(14, 5), 4);
  assert.equal(flight(12, 3), 2);
  assert.equal(flight(1, 4), -Infinity);
  assert.equal(flight(2, 2), 0);
  const other = approach(2);
  assert.equal(other(30, 2.01), -Infinity);
});

test('a storm can clear without losing the wet road, and the moor stays rainy at night', () => {
  for (const id of ['11b1-0', '11e0-0', '11e0-3', '11e0-12', '10e0-0', '12e0-0']) {
    assert.ok(layers(id).weather);
    assert.deepEqual(sounds(id), []);
  }
  assert.equal(layers('8e0-0').weather, 'nightMoor');
  assert.deepEqual(
    sounds('8e0-0').map((e) => e[0]),
    ['rain'],
  );
  assert.deepEqual(layers('11e1-1').animals, []);
  assert.deepEqual(layers('11e1-2').animals, ['lantern']);
  assert.deepEqual(layers('7e1-6').animals, ['lantern']);
  assert.deepEqual(layers('14b0-0').animals, layers('14e0-0').animals);
});

test('macro cameras need the matching wildlife and yield back to the road', async () => {
  const { PerspectiveCamera } = await import('three');
  const { insert } = await import('../src/game/campaign/living/inserts.js');
  for (const [id, key] of [
    ['2b0-0', 'millFish'],
    ['5b0-1', 'abbeyBee'],
    ['14b0-0', 'shelter'],
    ['11e1-2', 'lantern'],
  ]) {
    const c = new PerspectiveCamera();
    assert.equal(
      insert(id, 2, () => false, c),
      undefined,
    );
    assert.ok(insert(id, 2, (name: string) => name === key, c));
    assert.equal(
      insert(id, 5.5, () => true, c),
      undefined,
    );
  }
});

test('wet footprints stay on the camp set across cuts and rebuild after a seek', async () => {
  const { Group } = await import('three');
  const { campTracks } = await import('../src/game/campaign/living/tracks.js');
  const root = new Group();
  assert.equal(campTracks(root, '11e0-2'), undefined);
  const render = campTracks(root, '11e0-3')!;
  const track = root.children[0] as InstancedMesh;
  for (const [frame, count] of [
    [0, 0],
    [46, 1],
    [118, 4],
    [118, 4],
    [190, 6],
    [96, 3],
  ]) {
    render(frame);
    assert.equal(track.count, count);
  }
  campTracks(root, '11e0-12')!(0);
  const later = root.children[1] as InstancedMesh;
  assert.equal(later.count, 6);
  assert.deepEqual(track.instanceMatrix.array, later.instanceMatrix.array);
});
