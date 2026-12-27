// A dwarf who loses his head or a limb to the blow that kills him: cut from his own model, thrown the way of the blow, lying on the ground in the end, and the same after a jump. And that no fight on foot makes him jump about.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import * as T from 'three';
import { D, yard } from './people.lab.ts'; import { battle } from './wings.lab.ts';
import type { Blueprint } from '../src/sim/model.ts'; import type { BodyMeta } from '../src/sim/tune.ts'; import type { Body } from '../src/game/view/beastRig.ts';
import { frameAt, indexOf, pose, POSE, type Recording } from '../src/game/recording.ts'; import { loader } from '../src/game/view/gltf.ts'; import { Mounts } from '../src/game/view/mounts.ts'; import { Duels } from '../src/game/view/duels.ts'; import { cleft, fateAt, fateOf, STUMPS } from '../src/game/view/gore.ts';

const models = new Map<string, Body>();
async function model(k: string) {
  if (models.has(k)) return models.get(k)!; const bytes = readFileSync(`public/actors/${k}.glb`), end = 20 + bytes.readUInt32LE(12), gltf = JSON.parse(bytes.toString('utf8', 20, end)); gltf.materials = [{}]; bytes.write(JSON.stringify(gltf).padEnd(end - 20), 20, end - 20);
  const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, ''); models.set(k, scene.children[0] as Body); return models.get(k)!;
}
function fight(dwarf: string, seed: number): Recording {
  const bp = { ...D('timber', []), seed, units: [-1.2, 1.2].map((x, i) => ({ id: `${dwarf}-${i + 1}`, kind: dwarf, x, y: 0, z: -2, yaw: 0 })) } as unknown as Blueprint;
  return battle(bp, { ...yard([], { duration: 60, units: ['guard'], groups: [{ type: 'axeman', count: 6, t: 0 }] as never }), seed } as never, 1300, { seed } as never);
}
/** The real drawing of one of them, without a screen. */
async function drawn(r: Recording, b: BodyMeta) {
  const group = new T.Group(), m = new Mounts(group), duels = new Duels(), a = new Float32Array(POSE), blood = { select() { }, stamp: new T.Vector4() }; m.install(b.type as never, await model(b.type!));
  return (tick: number, gore = true) => {
    m.begin(); const fi = frameAt(r, tick); duels.prepare(r, indexOf(r), tick, fi); assert.ok(pose(r, b.slot, tick, fi, a)); m.draw(b, a, tick, .32, 0, 0, false, r, blood as never, gore, duels.get(b.slot));
    const shown = group.children.filter(o => o.visible) as T.Mesh[], him = shown.find(o => o instanceof T.SkinnedMesh) as T.SkinnedMesh, part = shown.find(o => !(o instanceof T.SkinnedMesh) && !(o instanceof T.InstancedMesh)); him.updateMatrix(); part?.updateMatrix();
    return { faces: him.geometry.index!.count, joints: him.skeleton.bones.map(j => new T.Vector3().setFromMatrixPosition(j.matrixWorld).applyMatrix4(him.matrix)), part: part && { at: part.position.clone(), turn: part.quaternion.clone(), box: new T.Box3().setFromBufferAttribute(part.geometry.clone().applyMatrix4(part.matrix).attributes.position as T.BufferAttribute) } };
  };
}
for (const dwarf of ['vanguard', 'demolitionist']) test(`a ${dwarf} loses his head in a fight, and it lies on the ground; the same from cold, and not with gore off`, async () => {
  let r!: Recording, b: BodyMeta | undefined, f: ReturnType<typeof fateAt>; for (let seed = 1; !b && seed < 9; seed++) { r = fight(dwarf, seed); const last = r.frames.at(-1)!.tick; b = r.bodies.find(x => x?.type === dwarf && (f = fateAt(r, x.id, last))?.off === 'head' && f!.tick < last - 150); } assert.ok(b && f?.at, 'no head came off in eight fights'); const f1 = fateAt(r, b.id, r.frames.at(-1)!.tick)!; f = f1;
  const at = await drawn(r, b), end = Math.min(f.tick + 300, r.frames.at(-1)!.tick, b.died - 1), before = at(f.tick - 1), now = at(f.tick); assert.ok(!before.part); assert.ok(now.part); assert.ok(now.faces < before.faces); assert.ok(STUMPS.has(b.id)); const whole = at(f.tick, false); assert.equal(whole.faces, before.faces); assert.ok(!whole.part);
  const { joints } = (await model(dwarf)).userData, head = now.joints[joints.indexOf('head')]; assert.ok(now.part.at.distanceTo(head) < .25, `it starts ${now.part.at.distanceTo(head)} m from his neck`);
  let was = now.part, leap = 0; for (let t = f.tick + 1; t <= end; t++) { const p = at(t).part!; leap = Math.max(leap, p.at.distanceTo(was.at)); was = p; } assert.ok(leap < .2, `it leaps ${leap} m in a tick`);
  assert.ok(Math.abs(was.box.min.y - f1.at![1]) < .1, `it lies ${was.box.min.y - f1.at![1]} m over the ground`); assert.ok(Math.hypot(was.at.x - f.at![0], was.at.z - f.at![2]) > .4, 'it lies under him');
  for (const t of [f.tick, f.tick + 9, end]) { const x = at(t).part!, y = (await drawn(r, b))(t).part!; assert.ok(x.at.distanceTo(y.at) < 1e-3, `tick ${t}: ${x.at.distanceTo(y.at)} m off`); assert.ok(x.turn.angleTo(y.turn) < .01); }
});
test('his joints never jump in a fight on foot', async () => {
  const r = fight('vanguard', 2), b = r.bodies.find(x => x?.type === 'vanguard')!, at = await drawn(r, b), end = Math.min(indexOf(r).down.get(b.id) ?? Infinity, r.frames.at(-1)!.tick), { joints } = (await model('vanguard')).userData; let was = at(b.born + 2).joints; const worst = { axe: 0, body: 0 }, where = { axe: '', body: '' };
  for (let t = b.born + 3; t < end; t++) { const now = at(t).joints; now.forEach((p, i) => { const d = p.distanceTo(was[i]), k = /^(pelvis|spine|chest|neck|head)$/.test(joints[i]) ? 'body' : 'axe'; if (d > worst[k]) { worst[k] = d; where[k] = `${joints[i]} at ${t}`; } }); was = now; }
  assert.ok(worst.axe < .34 /* an axe in full swing goes at some fifteen metres a second */, `${where.axe}: ${worst.axe} m in a tick`); assert.ok(worst.body < .13, `${where.body}: ${worst.body} m in a tick`);
});
test('only the head, the forearms and the shins come off a dwarf, only a stone presses him flat, and the blade that does it comes low', () => {
  const seen = new Set<string>(); for (const part of ['head', 'body', 'armL', 'legR'] as const) for (const [type, kind, how] of [['axeman', 'unit', 'cut'], ['troll', 'unit', 'blow'], ['warg', 'unit', 'cut'], [undefined, 'boulder', 'blow'], [undefined, 'log', 'blow'], ['ballista', 'engine', 'bolt']] as const) for (let k = 0; k < 40; k++) {
    const f = fateOf({ tick: 100 + k, part, how, yaw: 0 }, { kind, type } as never, 'Struck', 'vanguard', k * 31); assert.ok(!f.half && !f.burst && !(f.flat && kind !== 'boulder') && !f.maul && !f.flung); if (f.off) seen.add(f.off); }
  assert.deepEqual([...seen].sort(), ['armL', 'armR', 'head', 'legR']); assert.equal(fateOf({ tick: 9, part: 'head', how: 'cut', yaw: 0 }, { kind: 'unit', type: 'vanguard' } as never, 'Beheaded by a vanguard', 'demolitionist', 3).off, 'head');
  assert.ok(cleft({ tick: 9, yaw: 0, flat: 0, broken: {}, cues: [], off: 'head', short: true }, 9)! < 1.2);
});
