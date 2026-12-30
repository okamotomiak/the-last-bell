import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Mesh, SkinnedMesh, Texture, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { gait, notes, perform, prosody } from '../src/game/campaign/acting.js';
import { company } from '../src/game/campaign/company.js';
import { loadLeads } from '../src/game/campaign/leads.js';
import { sequence } from '../src/game/campaign/reel.ts';

const reel = [1, 2, 3, 4, 5].flatMap((stop) => [...sequence(stop, false), ...sequence(stop, true)]);
const cue = (id: string) => reel.find((c) => c.id === id)!;
const directed = Object.entries(notes as Record<string, Record<string, unknown>>);
const numbers = (pose: Record<string, unknown>) => Object.entries(pose).filter(([, v]) => typeof v === 'number') as [string, number][];

test('a directed line gives the same bounded performance whenever it is sought', () => {
  assert.equal(perform('Aldwyn', { cue: cue('1b0-1'), elapsed: 1, talk: true }, 3), null, 'undirected lines keep the stock pose');
  assert.ok(directed.length >= 48);
  for (const [id, scene] of directed) {
    // A rewritten line has a new recording, so its gestures must be timed again.
    assert.equal(scene.take ?? '', cue(id)?.voice, id + ' is timed against the current take');
    for (const name of Object.keys(scene).filter((key) => key !== 'take')) {
      if (scene.take) assert.equal(perform(name, { cue: { ...cue(id), voice: 'revised' }, elapsed: 1 }, 3), null);
      for (let e = 0; e < 10; e += 0.11) {
        const action = { cue: cue(id), elapsed: e, talk: cue(id).speaker === name, look: name === 'Varen' ? -0.41 : 0.42, travel: 0.4 * e, turn: Math.min(1, e) };
        const pose = perform(name, action, e + 20)!;
        assert.deepEqual(perform(name, action, e + 20), pose);
        for (const [key, v] of numbers(pose)) assert.ok(Number.isFinite(v) && Math.abs(v) < 3.2, `${id} ${name} ${key} ${v}`);
        assert.ok(pose.lid >= 0 && pose.lid <= 1);
        for (const arm of pose.arms) assert.ok(arm.weight > 0 && arm.weight <= 1 && arm.at.every(Number.isFinite));
        // Reduced motion holds one pose: no beats, no tremor, no wandering eyes.
        const held = (elapsed: number, t: number) => JSON.stringify(perform(name, { ...action, calm: true, elapsed }, t));
        assert.equal(held(e, 1), held(e + 2, 9));
      }
    }
  }
});

test('gestures strike on the stressed syllables of the recorded line', () => {
  const voice = prosody(cue('1b4-0').voice)!;
  assert.ok(voice.beats.length >= 5);
  for (const a of voice.beats) for (const b of voice.beats) assert.ok(a === b || Math.abs(a.at - b.at) > 0.36);
  const loudest = voice.beats[0].at;
  assert.ok(voice.stress(loudest - 0.07) > 0.95);
  assert.equal(voice.stress(-1), 0);
  assert.equal(voice.speaking(30), 0);
  assert.equal(prosody('revised'), null);
});

test('the walk is measured from the ground covered, and a stand has both feet down', () => {
  const still = gait(0, 0, 1.88);
  for (const v of [still.drop, still.legs[0].thigh, still.legs[1].thigh, still.legs[0].knee, still.legs[1].knee]) assert.ok(Math.abs(v) < 1e-9);
  const step = 0.3 * 1.88;
  const a = gait(2 * step, 1, 1.88),
    b = gait(4 * step, 1, 1.88);
  // Two steps later the same foot is forward again.
  assert.ok(Math.abs(a.legs[0].thigh - b.legs[0].thigh) < 1e-6);
  const mid = gait(2.5 * step, 1, 1.88);
  assert.ok(mid.drop < -0.01 && mid.legs[0].thigh * mid.legs[1].thigh < 0, 'legs split and the hips fall');
});

test('a hand laid on the heart arrives on the chest and the feet stay on the floor', async () => {
  const parser = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(() => ({ name: 'localTexture', loadTexture: async () => new Texture() }));
  const read = (url: string) => parser.parseAsync(Uint8Array.from(readFileSync(new URL('../public' + url, import.meta.url))).buffer, '');
  const troupe = company((await loadLeads({ loadAsync: read })) as Record<string, Mesh>);
  const action = { cue: cue('1b4-0'), elapsed: 2, talk: true, look: -0.41 };
  const root = troupe.place('Varen', 0, 0, 0, 5, action);
  root.updateMatrixWorld(true);
  const pose = perform('Varen', action, 5)!;
  const heart = pose.arms.find((arm) => arm.side < 0)!;
  assert.ok(heart.weight > 0.95);
  const palm = root.worldToLocal(troupe.palm('Varen', -1));
  assert.ok(palm.distanceTo(new Vector3(...heart.at)) < 0.03, 'palm ' + palm.toArray().map((v: number) => v.toFixed(3)));
  const actor = root.children[0] as SkinnedMesh;
  actor.skeleton.update();
  actor.computeBoundingBox();
  assert.ok(Math.abs(actor.boundingBox!.min.y) < 0.012);
  troupe.dispose();
});
