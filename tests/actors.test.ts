import assert from 'node:assert/strict';
import test from 'node:test';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { readFileSync } from 'node:fs';
import { DataTexture, FloatType, Matrix4, RGBAFormat, Vector3 } from 'three';
import { WargRig } from '../src/game/view/wargRig.ts';
import { HAFT, PeopleArt, newWalk } from '../src/game/view/people.ts';
import { ANIM } from '../src/sim/tune.ts';
import { pen } from '../src/game/view/batch.ts';
import type { Duel } from '../src/game/view/duels.ts';

const art = new PeopleArt(), batches = art.all;
const actors = art['actors'];
await MeshoptDecoder.ready;
const root = new Matrix4();
const palette = (joints: number) => new DataTexture(new Float32Array(16 * joints * 16), joints * 4, 16, RGBAFormat, FloatType);
const body = (() => { const b = readFileSync(new URL('../public/actors/warg.glb', import.meta.url)); return new WargRig(JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))).nodes[0].extras); })();
const names = Object.keys(actors) as (Parameters<typeof art.draw>[0] | 'goodwife')[];

test('each unit has a single mesh with normalized joint weights and a complete bind pose', () => {
  for (const name of names) {
    const file = readFileSync(new URL('../public/actors/' + name + '.glb', import.meta.url));
    const end = file.readUInt32LE(12) + 20;
    const doc = JSON.parse(file.toString('utf8', 20, end));
    assert.equal(doc.nodes[0].name, name);
    const binds: number[][] = doc.nodes[0].extras.inverseBind;
    assert.equal(binds.length, name === 'warg' ? 44 : name === 'zombie' ? 12 : 14, name);
    for (const m of binds) assert.ok(Math.abs(new Matrix4().fromArray(m).determinant()) > .001, name);
    assert.equal(doc.meshes[0].primitives.length, 1);
    const attrs = doc.meshes[0].primitives[0].attributes;
    const bytes = (key: string) => {
      const a = doc.accessors[attrs[key]], view = doc.bufferViews[a.bufferView];
      assert.equal(a.count, doc.accessors[attrs.POSITION].count);
      const packed = view.extensions.EXT_meshopt_compression, out = new Uint8Array(view.byteLength), at = end + 8 + packed.byteOffset;
      MeshoptDecoder.decodeGltfBuffer(out, packed.count, packed.byteStride, file.subarray(at, at + packed.byteLength), packed.mode, packed.filter);
      return out;
    };
    const weights = bytes('_BLEND'), bones = bytes('_BONES');
    assert.ok(bones.every(b => b < binds.length), name);
    if (binds.length === 14) {
      for (const j of [10, 11, 12, 13]) {
        assert.ok(bones.some((b, i) => b === j && weights[i] > 100), name + ' unused finger joint ' + j);
      }
    }
    for (let i = 0; i < weights.length; i += 4) {
      assert.equal(weights[i] + weights[i+1] + weights[i+2] + weights[i+3], 255, name);
    }
  }
});

test('poses stay independent across palette growth, including a turned warg and a climbing horde', () => {
  try {
    for (const b of batches) b.begin();
    for (const name of names) {
      const actor = actors[name], count = name === 'warg' ? 44 : name === 'zombie' ? 12 : 14;
      if (name === 'warg') { actor.beast = body; actor['joints'] = count + 1; actor['poses'].value.dispose(); actor['poses'].value = palette(count + 1); }
      // Use identity inverse binds to inspect the world-space sockets without a GPU.
      actor['binds'] = Array.from({ length: count }, () => new Matrix4());
      const n = name === 'zombie' ? 67 : 2;
      for (let i = 0; i < n; i++) {
        pen.reset();
        const code = name === 'warg' ? ANIM.leap : name === 'zombie' ? ANIM.climb : ANIM.move;
        const seed = name === 'goodwife' ? 1.2 / 997 : 0;
        art.draw(name === 'goodwife' ? 'villager' : name, root.makeRotationY(1.7).setPosition(3*i,0,0),
          code, .4, 1.5, newWalk(), .25, .016, seed, 1, 0, 0, 1);
      }
      actor.end();
      assert.equal(actor.mesh.count, n, name);
      const data = actor['poses'].value.image.data as Float32Array;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < count; j++) {
          const m = new Matrix4().fromArray(data, actor['poses'].value.image.width * 4*i + j*16);
          assert.ok(m.elements.every(Number.isFinite) && m.determinant() > .001, name);
          assert.ok(Math.abs(m.elements[12] - i*3) < 2, name);
        }
      }
    }
  } finally { for (const b of batches) b.dispose(); }
});

test('the fitted villager keeps her arms at the sleeves and both hands on the mattock', () => {
  const people = new PeopleArt(), draws = people.all, worker = people['actors'].goodwife;
  worker['binds'] = Array.from({ length: 14 }, () => new Matrix4());
  const socket = (j: number) => new Matrix4().fromArray(worker['poses'].value.image.data as Float32Array, j * 16);
  const tool = new Matrix4();
  try {
    for (let i = 0; i < 60; i++) {
      for (const b of draws) b.begin();
      pen.reset();
      people.draw('villager', new Matrix4(), ANIM.work, i / 60, 0, newWalk(), 1, .016, 1.2 / 997, 1, 0, 0, 1);
      const chest = socket(0).invert();
      people['b'].mattock.mesh.getMatrixAt(0, tool);
      assert.ok(new Vector3(0, 0, -.42).applyMatrix4(tool).applyMatrix4(chest).z > .155, 'handle enters smock');
      for (const j of [2, 6]) {
        const shoulder = new Vector3().setFromMatrixPosition(socket(j)).applyMatrix4(chest);
        assert.ok(Math.abs(shoulder.x - (j === 2 ? -.178 : .178)) < .002);
        const grip = new Vector3(0, -.255, 0).applyMatrix4(socket(j+1)).applyMatrix4(tool.clone().invert());
        assert.ok(Math.hypot(grip.x, grip.y) < .025 && grip.z > -.42 && grip.z < .16, 'lost grip at ' + i);
      }
    }
  } finally { for (const b of draws) b.dispose(); }
});

test('the fitted ladder bearer never wears the modular rope over his harness', () => {
  const people = new PeopleArt(), draws = people.all, bearer = people['actors'].ladder;
  try {
    for (const fitted of [false, true]) {
      if (fitted) bearer['binds'] = Array.from({ length: 14 }, () => new Matrix4());
      for (const b of draws) b.begin();
      pen.reset();
      people.draw('ladder', new Matrix4(), ANIM.climb, .4, 1, newWalk(), 1, .016, .3, 1, 0, 0, 1);
      const coil = people['b'].rope;
      assert.equal(coil.n, fitted ? 0 : 1);
      assert.equal(bearer.n, fitted ? 1 : 0);
      assert.ok(coil.mesh.geometry.attributes.position.array.every((v, i) => i % 3 !== 2 || v < -.1));
    }
  } finally { for (const b of draws) b.dispose(); }
});

test('textured hands follow the centre of the bow, stock and two-handed weapons throughout each cycle', () => {
  const people = new PeopleArt(), draws = people.all, tool = new Matrix4();
  const cases = [
    ['archer', 'bow', ANIM.move], ['archer', 'bow', ANIM.shoot],
    ['bowman', 'bow', ANIM.move], ['bowman', 'bow', ANIM.shoot],
    ['crossbow', 'crossbow', ANIM.move], ['crossbow', 'crossbow', ANIM.shoot],
    ['axeman', 'axe', ANIM.strike], ['orc', 'axe', ANIM.strike],
    ['troll', 'club', ANIM.sweep], ['knight', 'longsword', ANIM.strike],
    ['knight', 'longsword', ANIM.shield], ['villager', 'mattock', ANIM.work],
    ['mason', 'hammer', ANIM.repair], ['crew', 'hammer', ANIM.move],
    ['guard', 'spear', ANIM.strike], ['torch', 'brand', ANIM.strike],
    ['footman', 'sword', ANIM.strike], ['captain', 'sword', ANIM.strike],
    ['shield', 'sword', ANIM.shield],
  ] as const;
  // a cut that takes a head off swings on through, at the reach it was fought at
  const through = [.9, 1.08, 1.3].map(gap => ['knight', 'longsword', ANIM.strike, { swing: { tick: 0, from: 0, to: 1, result: 'hit', bash: false, pos: [0, 0, 0] }, cleave: 1.54, guard: 0, reaction: 0, facing: 0, gap, height: 0, weight: 1, focus: 1, ready: 1, turn: 0, back: 0, aside: 0, blow: 0, theirs: 0, foe: '', own: 1, sin: 0, cos: 1, sum: 1 } as Duel] as const);
  try {
    for (const [id, item, code, duel] of [...cases.map(c => [...c, undefined] as const), ...through]) {
      const actor = people['actors'][id];
      actor['binds'] = Array.from({ length: 14 }, () => new Matrix4());
      const walk = newWalk();
      for (let i = 0; i < 100; i++) {
        for (const b of draws) b.begin();
        pen.reset();
        walk.d = i * .025;
        const t = i / 100;
        people.draw(id, new Matrix4(), code, t, code === ANIM.move ? 1.5 : 0, walk, t, .016, 0, 1, 0, 0, 1, undefined, 0, undefined, undefined, undefined, duel);
        const batch = people['b'][item], where = id + ' at ' + i;
        assert.equal(batch.n, 1, where);
        batch.mesh.getMatrixAt(0, tool);
        if (item === 'longsword') assert.ok(new Vector3(0, 0, 1.17).applyMatrix4(tool).y >= 0, where);
        tool.invert();
        const bone = (j: number) => new Matrix4().fromArray(actor['poses'].value.image.data as Float32Array, j * 16);
        const palm = (j: number) => new Vector3(0, -.255, 0).applyMatrix4(bone(j)).applyMatrix4(tool);
        const right = palm(3), left = palm(7);
        if (item === 'bow') assert.ok(left.distanceTo(new Vector3(0, -.07, 0)) < .015, where);
        else if (item === 'crossbow') {
          if (code === ANIM.move || i < 62) assert.ok(left.distanceTo(new Vector3(0, -.045, .25)) < .015, where);
          if (code === ANIM.move || (i > 26 && i < 62)) assert.ok(right.distanceTo(new Vector3(0, -.045, -.02)) < .015, where);
        } else if (item === 'axe' || item === 'club' || item === 'longsword') {
          assert.ok(right.distanceTo(new Vector3(0, 0, item === 'longsword' ? 0 : HAFT[0])) < .012, where);
          assert.ok(left.distanceTo(new Vector3(0, 0, item === 'longsword' ? -.14 : HAFT[1])) < .012, where);
        } else if (item === 'mattock') {
          for (const hand of [left, right]) assert.ok(Math.hypot(hand.x, hand.y) < .02, where);
          const butt = new Vector3(0, 0, -.42).applyMatrix4(tool.invert()).applyMatrix4(bone(0).invert());
          assert.ok(butt.z > .15, where);
        } else assert.ok(right.length() < .001, where);
      }
    }
  } finally { for (const b of draws) b.dispose(); }
});
