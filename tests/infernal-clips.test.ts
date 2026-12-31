import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loader} from '../src/game/view/gltf.ts';
import {ANIM} from '../src/sim/tune.ts';
import {INFERNAL, bodyShape, type InfernalKind} from '../src/sim/roster.ts';
import {animate, Look, skinned} from '../src/game/view/infernalPlay.ts';
import {UNITS} from '../src/game/view/infernal/units.ts';

const read = async (kind: InfernalKind) => loader.parseAsync(Uint8Array.from(await readFile(new URL('../public/actors/' + kind + '.glb', import.meta.url))).buffer,'');
/** Units that have a skeleton and clips by now. The others still move by poseHost. */
const done: InfernalKind[] = [];
for (const kind of INFERNAL) if ((await read(kind)).animations.length) done.push(kind);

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
