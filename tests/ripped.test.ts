// A wing torn off in a fight in the air, as it is drawn: from which tick, where it hangs, where it lies in the end, and that a jump there shows the same.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import * as T from 'three';
import { D, RAPIER, Simulation } from './people.lab.ts'; import { SCENARIOS } from '../src/sim/scenarios.ts';
import type { Blueprint } from '../src/sim/model.ts'; import type { BodyMeta } from '../src/sim/tune.ts'; import type { Body } from '../src/game/view/beastRig.ts';
import { frameAt, newRecording, pose, POSE, type Recording } from '../src/game/recording.ts'; import { loader } from '../src/game/view/gltf.ts'; import { Mounts } from '../src/game/view/mounts.ts'; import { loadPair, loadSky } from '../src/game/view/skyDuel.ts'; import { floorUnder, tornOff } from '../src/game/view/creatureLimbs.ts'; import { STUMPS } from '../src/game/view/gore.ts';

function battle(seed: number): Recording {
  const bp = D('sandbox', []) as Blueprint; bp.seed = seed; bp.units = [['guard', -7], ['guard', 7]].map(([kind, x], i) => ({ id: `guard-${i + 1}`, kind, x, y: 0, z: -9, yaw: 0 })) as Blueprint['units'];
  const sc = { ...SCENARIOS.sandbox, groups: [{ t: 0, count: 1, type: 'wyvern' }], engines: [], impacts: [], duration: 50, calls: { eagle: 1 } } as unknown as ConstructorParameters<typeof Simulation>[2], s = new Simulation(RAPIER, bp, sc, {});
  let end = Infinity; for (let i = 0; i < 3000 && s.tick < end; i++) { if (i === 200) s.command({ type: 'summon', who: 'eagle' }); s.step(); if (end === Infinity && s.units.list.some(u => (u.type === 'wyvern' || u.type === 'giantEagle') && u.hp <= 0)) end = s.tick + 400; }
  const r = Object.assign(newRecording(1, bp, sc), s.drain()) as Recording; s.free(); return r;
}
const models = new Map<string, Body>();
async function model(k: string) {
  if (models.has(k)) return models.get(k)!; const bytes = readFileSync(`public/actors/${k}.glb`), end = 20 + bytes.readUInt32LE(12), gltf = JSON.parse(bytes.toString('utf8', 20, end)); gltf.materials = [{}]; bytes.write(JSON.stringify(gltf).padEnd(end - 20), 20, end - 20);
  const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, ''); models.set(k, scene.children[0] as Body); return models.get(k)!;
}
/** The real drawing of the two, without a screen. */
async function sky(r: Recording) {
  await loadSky(); await loadPair(); const group = new T.Group(), m = new Mounts(group), a = new Float32Array(POSE), blood = { select() { }, stamp: new T.Vector4() }, two = r.bodies.filter((b, i, all) => (b.type === 'wyvern' || b.type === 'giantEagle') && all.findIndex(o => o.slot === b.slot) === i) as BodyMeta[]; for (const b of two) m.install(b.type as never, await model(b.type!));
  return (tick: number, gore = true) => {
    m.begin(); for (const b of two) if (pose(r, b.slot, tick, frameAt(r, tick), a)) m.draw(b, a, tick, .32, 0, 0, false, r, blood as never, gore);
    const shown = group.children.filter(o => o.visible) as T.Mesh[]; return { faces: shown.filter(o => o instanceof T.SkinnedMesh).map(o => o.geometry.index!.count), parts: shown.filter(o => !(o instanceof T.SkinnedMesh)).map(o => { o.updateMatrix(); return { at: o.position.clone(), turn: o.quaternion.clone(), box: new T.Box3().setFromBufferAttribute(o.geometry.clone().applyMatrix4(o.matrix).attributes.position as T.BufferAttribute) }; }) };
  };
}
test('a wing hangs from whoever tore it off, falls, and lies on the ground; the same from cold, and not with gore off', async () => {
  let r!: Recording, w; for (let seed = 1; !w && seed < 6; seed++) { r = battle(seed); w = r.wounds?.find(x => x.off && x.part.startsWith('arm')); } assert.ok(w, 'no wing came off in five battles');
  const at = await sky(r), last = r.frames.at(-1)!.tick, before = at(w.tick - 1), now = at(w.tick), whole = at(w.tick, false); assert.equal(before.parts.length, 0); assert.equal(now.parts.length, 1); assert.ok(now.faces.reduce((a, b) => a + b) < before.faces.reduce((a, b) => a + b)); assert.ok(STUMPS.has(w.id + w.part)); assert.deepEqual(whole.faces, before.faces); assert.equal(whole.parts.length, 0);
  let was = at(w.tick).parts[0], leap = 0, played; for (let t = w.tick + 1; t <= last; t++) { played = at(t); const p = played.parts[0]; leap = Math.max(leap, p.at.distanceTo(was.at)); was = p; } assert.ok(leap < .45, `it leaps ${leap} m in a tick`);
  const l = tornOff(r, w.id, last).find(x => x.off === w.part)!, floor = floorUnder(r, last, was.at.x, was.at.z, was.at.y + 1); assert.ok(l.drop && l.drop.tick > w.tick); assert.ok(was.box.min.y > floor - .25 && was.box.min.y < floor + .15, `it lies ${was.box.min.y - floor} m over the ground`); const wide = was.box.getSize(new T.Vector3()); assert.ok(wide.y < .45 * Math.max(wide.x, wide.z), `it stands on edge: ${wide.toArray()}`);
  for (const t of [w.tick + 6, l.drop.tick - 1, l.drop.tick + 12, last]) { const a = at(t).parts[0], c = (await sky(r))(t).parts[0]; assert.ok(a.at.distanceTo(c.at) < 1e-3, `tick ${t}: ${a.at.distanceTo(c.at)} m off`); assert.ok(a.turn.angleTo(c.turn) < .01); }
});
