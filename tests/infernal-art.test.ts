import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loader} from '../src/game/view/gltf.ts';
import type {Mesh} from 'three';
import {ANIM} from '../src/sim/tune.ts';
import {INFERNAL, type InfernalKind} from '../src/sim/roster.ts';
import {HostRig, poseHost} from '../src/game/view/infernal.ts';
import {animate, Look, skinned} from '../src/game/view/infernalPlay.ts';
import {UNITS} from '../src/game/view/infernal/units.ts';
import {bodyShape} from '../src/sim/roster.ts';

const read = async (kind: InfernalKind) => loader.parseAsync(Uint8Array.from(await readFile(new URL('../public/actors/' + kind + '.glb', import.meta.url))).buffer,'');
/** Units that have a skeleton and clips by now. The others still move by poseHost. */
const done: InfernalKind[] = [];
for (const kind of INFERNAL) if ((await read(kind)).animations.length) done.push(kind);
const old = (kind: InfernalKind) => !done.includes(kind);

async function load(kind: InfernalKind) {
  const file = await readFile(new URL('../public/actors/' + kind + '.glb', import.meta.url));
  const gltf = await loader.parseAsync(Uint8Array.from(file).buffer,'');
  const actor = gltf.scene.children[0] as Mesh;
  const rig = new HostRig(JSON.parse(actor.userData.pivots));
  return {rig, attributes: actor.geometry.attributes};
}

test('each Host mesh uses a valid palette for its equipment and all animated poses', async () => {
  for (const kind of INFERNAL.filter(old)) {
    const {rig, attributes: {position, uv, _joint, _second, _mix}} = await load(kind);
    for (const a of [uv, _joint, _second, _mix]) assert.equal(a.count, position.count, kind);
    for (let i = 0; i < position.count; i++) {
      assert.ok(rig.order[_joint.getX(i)] && rig.order[_second.getX(i)], kind);
      assert.ok(_mix.getX(i) >= 0 && _mix.getX(i) <= .5, kind);
      assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 1 && uv.getY(i) >= 0 && uv.getY(i) <= 1, kind);
    }
    const palette = new Float32Array(rig.order.length * 16);
    for (const code of Object.values(ANIM)) {
      poseHost(rig, kind, code, .71, 3.2, 1.1, 2, 2, 3, false);
      rig.write(palette, 0);
      assert.ok(palette.every(Number.isFinite), kind + ' pose ' + code);
    }
  }
});

test('a throw, a broken basket and a rewind restore the right passengers', {skip: !old('infernalGolem')}, async () => {
  const {rig} = await load('infernalGolem');
  const palette = new Float32Array(rig.order.length * 16);
  const crew = (n: number, broken: boolean) => {
    poseHost(rig, 'infernalGolem', ANIM.throw, .48, 1, 1, 0, n, 0, broken);
    rig.write(palette, 0);
    return [0,1,2].map(i => rig.joints['rider'+i].matrix.determinant() > .1);
  };
  assert.deepEqual(crew(3, false), [true,true,true]);
  assert.deepEqual(crew(2, false), [true,true,false]);
  assert.deepEqual(crew(2, true), [false,false,false]);
  assert.deepEqual(crew(1, false), [true,false,false]);
  assert.deepEqual(crew(3, false), [true,true,true]);
});

test('each soul adds one light and name, rewind removes both', {skip: !old('soulReaper')}, async () => {
  const {rig} = await load('soulReaper');
  for (const souls of [0,1,4,6,2,0]) {
    poseHost(rig, 'soulReaper', ANIM.move, 0, 1, 0, 0, 0, souls, false);
    for (let i = 0; i < 6; i++) for (const part of ['light','strip'])
      assert.equal(rig.joints[part+i].scale === 1, i < souls);
  }
});

for (const kind of done) test(`the clips of ${kind} fit its skeleton, and every act gives a whole pose`, async () => {
  const gltf = await read(kind), {mesh, rig} = skinned(gltf.scene, gltf.animations)!, unit = UNITS[kind];
  for (const need of ['Idle', 'Strike', 'Hit', 'Fall', 'Rise', 'Death']) assert.ok(rig.has(need), 'no clip ' + need);
  for (const g of unit.gaits ?? [{clip: 'Walk'}]) assert.ok(rig.has(g.clip), 'no clip ' + g.clip);
  for (const a of Object.values(unit.acts ?? {})) assert.ok(rig.has(typeof a === 'string' ? a : a!.clip), 'no clip ' + JSON.stringify(a));
  for (const a of gltf.animations) for (const t of a.tracks) assert.ok(rig.joints[t.name.slice(0, t.name.lastIndexOf('.'))], a.name + ' moves nothing with ' + t.name);
  const { _bones, _blend, position } = mesh.geometry.attributes;
  for (let i = 0; i < position.count; i++) { let sum = 0; for (let k = 0; k < 4; k++) { sum += _blend.getComponent(i, k); assert.ok(rig.order[_bones.getComponent(i, k)]); } assert.ok(Math.abs(sum - 1) < .01); }
  // a loop ends as it began
  for (const loop of ['Idle', ...(unit.gaits ?? [{clip: 'Walk'}]).map(g => g.clip)]) {
    rig.reset(); rig.play(loop, 0); const a = rig.keep(); rig.reset(); rig.play(loop, rig.seconds(loop)); rig.keep().forEach((j, i) => assert.ok(j.q.angleTo(a[i].q) < .05 && j.p.distanceTo(a[i].p) < .02, `${loop} jumps at ${rig.order[i].name}`));
  }
  const {r, hh} = bodyShape(kind), palette = new Float32Array(rig.order.length * 16), body = {id: kind + '-1', slot: 0, kind: 'unit', type: kind, dims: [r, hh, r], born: 0, died: Infinity} as never;
  for (const code of Object.values(ANIM)) for (const phase of [0, .55, .99]) {
    animate(rig, new Look({kind, body, rec: null, tick: 90, time: 1.5, speed: 1, walked: 3, seats: 2, souls: 2, broken: false}, [], [0, r + hh, 0, 0, 0, 0, 1, 0, code + phase]), unit);
    rig.write(palette, 0); assert.ok(palette.every(Number.isFinite), 'act ' + code);
  }
});
