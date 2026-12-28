// How a dwarf gives way to a blow, falls the way it sent him, is pressed flat by what lies on him and goes in two at the waist: drawn with his own models, tick by tick, and the same after a jump.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import * as T from 'three'; import { staged } from './gore.lab.ts';
import type { BodyMeta } from '../src/sim/tune.ts'; import type { Body } from '../src/game/view/beastRig.ts'; import { frameAt, indexOf, pose, POSE, type Recording } from '../src/game/recording.ts'; import { loader } from '../src/game/view/gltf.ts'; import { Mounts } from '../src/game/view/mounts.ts'; import { Duels } from '../src/game/view/duels.ts'; import { fateAt, fateOf } from '../src/game/view/gore.ts'; import { fallFrom } from '../src/game/view/dwarfHurt.ts'; import { Show } from '../src/game/view/show.ts'; import { tickOf } from '../src/game/view/types.ts';

const models = new Map<string, Promise<Body>>(), model = (k: string) => { if (!models.has(k)) { const bytes = readFileSync(`public/actors/${k}.glb`), end = 20 + bytes.readUInt32LE(12), gltf = JSON.parse(bytes.toString('utf8', 20, end)); gltf.materials = [{}]; bytes.write(JSON.stringify(gltf).padEnd(end - 20), 20, end - 20); models.set(k, loader.parseAsync(Uint8Array.from(bytes).buffer, '').then(g => g.scene.children[0] as Body)); } return models.get(k)!; };
const dwarfOf = (r: Recording) => r.bodies.find(b => b?.type === 'vanguard' || b?.type === 'demolitionist')!;
/** The real drawing of him, without a screen: every model of his that shows, with its joints in the yard and the box round it. */
async function drawn(r: Recording, b: BodyMeta = dwarfOf(r)) {
  const group = new T.Group(), m = new Mounts(group), duels = new Duels(), a = new Float32Array(POSE), blood = { select() { }, stamp: new T.Vector4() }, base = await model(b.type!), { joints } = base.userData; m.install(b.type as never, base);
  return (tick: number, gore = true) => {
    m.begin(); const fi = frameAt(r, tick); duels.prepare(r, indexOf(r), tick, fi); assert.ok(pose(r, b.slot, tick, fi, a)); m.draw(b, a, tick, .32, 0, 0, false, r, blood as never, gore, duels.get(b.slot));
    return (group.children.filter(o => o.visible && o instanceof T.SkinnedMesh) as T.SkinnedMesh[]).map(mesh => { mesh.updateMatrix(); const at = mesh.skeleton.bones.map(j => new T.Vector3().setFromMatrixPosition(j.matrixWorld).applyMatrix4(mesh.matrix)); return { wide: Math.min(mesh.scale.x, mesh.scale.z), faces: mesh.geometry.index!.count, joints: at, at: (j: string) => at[joints.indexOf(j)], box: () => { const box = new T.Box3(), v = new T.Vector3(), i = mesh.geometry.index!, none = joints.indexOf('barrel') /* it is drawn as a point when he has none */, of = mesh.geometry.attributes.skinIndex; for (let k = 0; k < i.count; k += 2) if (none < 0 || of.getX(i.getX(k)) !== none) box.expandByPoint((mesh as unknown as { getVertexPosition(i: number, v: T.Vector3): T.Vector3 }).getVertexPosition(i.getX(k), v).applyMatrix4(mesh.matrix)); return box; } }; });
  };
}
/** He stands on guard against somebody in front, and at a second and a half one blow lands on him that travels `yaw` as he sees it, or he stops one. */
function struck(yaw: number, { who = 'vanguard', by = 'orc', part = 'body', stops = false } = {}): Recording {
  const g = new Show({}), first = g.make().bodies.length, id = g.man(who as never, 'raid', 0, 0, 0, (_t, a) => { a[8] = 0; }), foe = g.body('unit', 'footman', 'home', [.25, .6, .25], [0, .87, 1.15], 180), from = stops ? foe : g.body('unit', by as never, 'home', [.25, .6, .25], [-Math.sin(yaw) * 1.15, .87, -Math.cos(yaw) * 1.15], yaw * 180 / Math.PI);
  if (stops) g.blows.push({ tick: tickOf(1.1), from: first + 1, to: first, bash: false, result: 'windup', pos: [0, 1, .5] }, { tick: tickOf(1.5), from: first + 1, to: first, bash: false, result: 'evade', pos: [0, 1, .5] });
  else { g.wound(1.5, id, part as never, by === 'troll' ? 'blow' : 'cut', { by: from, yaw, pitch: -.2 }); g.at(1.5, 'hurt', id, [0, 1, 0], 0, from); }
  return g.make();
}
const FRONT = Math.PI, BACK = 0, TO_LEFT = Math.PI / 2, HIT = tickOf(1.5);
/** How far his head goes the way of a blow over the first half second, against how it is held without one, and what is left of that a second and a half later. */
async function gives(yaw: number, o: Parameters<typeof struck>[1] = {}, way = yaw) {
  const r = struck(yaw, o), calm = struck(yaw, o), b = dwarfOf(r); if (!o.stops) { calm.wounds = []; calm.events = calm.events.filter(e => e.type !== 'hurt'); } else for (const f of calm.frames) if (f.exchanges) f.exchanges = f.exchanges.filter(e => e.result !== 'evade');
  const hit = await drawn(r, b), not = await drawn(calm, dwarfOf(calm)), off = (t: number) => { const p = hit(t)[0].at('head'), q = not(t)[0].at('head'); return (p.x - q.x) * Math.sin(way) + (p.z - q.z) * Math.cos(way); };
  let most = 0; for (let t = HIT + 1; t <= HIT + 30; t++) most = Math.max(most, off(t)); return { most, left: Math.abs(off(HIT + 100)), before: Math.abs(off(HIT - 2)) };
}

test('a blow drives him the way it went, from every side, and he is over it a second and a half later', async () => {
  for (const [name, yaw] of [['front', FRONT], ['back', BACK], ['his right', TO_LEFT], ['his left', -TO_LEFT]] as const) { const { most, left, before } = await gives(yaw); assert.ok(most > .06, `from ${name} his head only gives ${most.toFixed(3)} m`); assert.ok(most < .6); assert.ok(left < .02, `${left.toFixed(3)} m of it is left`); assert.ok(before < 1e-3); }
});
test('a club moves him more than a man with a sword, and a blow he stops less than one that lands', async () => {
  const blade = await gives(FRONT, { by: 'footman' }), club = await gives(FRONT, { by: 'troll' }), stopped = await gives(FRONT, { stops: true }); assert.ok(club.most > blade.most * 1.2, `${club.most} against ${blade.most}`); assert.ok(stopped.most > .01 && stopped.most < blade.most * .8, `${stopped.most} against ${blade.most}`); assert.ok(stopped.left < .02);
});
test('he falls the way the blow sent him, harder from a heavy one', () => {
  const w = (yaw: number, how: 'cut' | 'blow' = 'cut') => ({ part: 'body' as const, how, yaw }), orc = { kind: 'unit', type: 'orc' }, troll = { kind: 'unit', type: 'troll' }, many = (yaw: number) => new Set(Array.from({ length: 60 }, (_, k) => fallFrom(w(yaw), orc, 'Struck', k).way));
  assert.ok(many(FRONT).has('Down_Back')); assert.deepEqual([...many(BACK)], ['Down_Face_Hard']); assert.deepEqual([...many(TO_LEFT)], ['Down_L']); assert.deepEqual([...many(-TO_LEFT)], ['Down_R']);
  assert.equal(fallFrom(w(FRONT, 'blow'), troll, 'Struck', 1).way, 'Down_Back_Hard'); assert.equal(fallFrom(w(TO_LEFT, 'blow'), troll, 'Struck', 1).way, 'Down_L_Hard'); assert.ok(fallFrom(w(FRONT, 'blow'), troll, 'Struck', 1).lasts < fallFrom(w(TO_LEFT), orc, 'Struck', 1).lasts);
  assert.equal(fallFrom({ part: 'head', how: 'cut', yaw: FRONT }, orc, 'Beheaded by an orc', 1).way, 'Death'); assert.equal(fallFrom(undefined, undefined, '', 1).way, 'Death');
});
test('drawn, he lies on the ground with his head the way he fell, and no joint of his jumps on the way', async () => {
  for (const scene of [15, 16, 17, 18, 19, 20, 21]) { // whoever strikes him stands on +z
    const r = staged(scene), b = dwarfOf(r), at = await drawn(r, b), down = indexOf(r).down.get(b.id)!; let was = at(down - 3)[0].joints, worst = 0; for (let t = down - 2; t < down + 120; t++) { const now = at(t)[0].joints; now.forEach((p, i) => { worst = Math.max(worst, p.distanceTo(was[i])); }); was = now; } assert.ok(worst < .3, `scene ${scene}: ${worst.toFixed(3)} m in a tick`);
    const [end] = at(down + 200), box = end.box(), lies = end.at('head').clone().sub(end.at('pelvis')); assert.ok(Math.abs(box.min.y) < .06, `scene ${scene}: ${box.min.y.toFixed(3)} m over the ground`); assert.ok(box.max.y < .8, `scene ${scene}: ${box.max.y.toFixed(2)} m high`); assert.ok(-lies.z / Math.hypot(lies.x, lies.z) > .4, `scene ${scene}: his head lies ${lies.toArray().map(v => v.toFixed(2))} from his hips`);
  }
});
test('under a stone or the foot of a golem he goes flat, spread out and in place, and not with gore off', async () => {
  for (const scene of [22, 23]) {
    const r = staged(scene), b = dwarfOf(r), at = await drawn(r, b), down = indexOf(r).down.get(b.id)!, f = fateAt(r, b.id, down + 200)!; assert.ok(f.flat > .45 && f.pressed !== undefined && !f.off, `scene ${scene} is not flat`);
    const flat = at(down + 200)[0].box(), whole = at(down + 200, false)[0].box(); assert.ok(flat.max.y < whole.max.y * .65, `scene ${scene}: ${flat.max.y.toFixed(2)} m high against ${whole.max.y.toFixed(2)}`); assert.ok(Math.abs(flat.min.y) < .06); assert.ok(at(down + 200)[0].wide > 1.15 && at(down + 200, false)[0].wide === 1); if (scene === 22) /* he turns to the golem and goes down on his side, thrown another way with gore off, so those two cannot be laid over each other */ assert.ok(flat.max.x - flat.min.x > whole.max.x - whole.min.x - .01); assert.equal(at(down + 200)[0].faces, at(down + 200, false)[0].faces);
    let was = at(down - 3)[0].joints, worst = 0; for (let t = down - 2; t < down + 90; t++) { const now = at(t)[0].joints; now.forEach((p, i) => { worst = Math.max(worst, p.distanceTo(was[i])); }); was = now; } assert.ok(worst < .4, `scene ${scene}: ${worst.toFixed(3)} m in a tick`);
  }
});
test('a stone that never comes down on him leaves him as he is', () => {
  const r = staged(22), b = dwarfOf(r), stone = r.bodies.find(x => x?.kind === 'boulder')!; for (const f of r.frames) f.xf[stone.slot * f.xf.length / f.n + 1] = 32000; assert.equal(fateAt(r, b.id, r.frames.at(-1)!.tick)?.pressed, undefined);
});
test('cut through at the waist he is two halves that part from where he stood, lie on the ground and are the same from cold, and he is whole with gore off', async () => {
  for (const scene of [24, 25, 26]) {
    const r = staged(scene), b = dwarfOf(r), at = await drawn(r, b), f = fateAt(r, b.id, r.frames.at(-1)!.tick)!, end = f.tick + 200, [one] = at(f.tick - 1), [legs, top] = at(f.tick); assert.ok(f.half); assert.ok(top, 'there is no upper half'); assert.equal(at(f.tick - 1).length, 1); assert.equal(legs.faces + top.faces, one.faces); assert.equal(at(f.tick, false).length, 1); assert.equal(at(f.tick, false)[0].faces, one.faces);
    assert.ok(top.at('chest').distanceTo(one.at('chest')) < .12, `scene ${scene}: it starts ${top.at('chest').distanceTo(one.at('chest')).toFixed(2)} m off`); let was = top.joints, worst = 0; for (let t = f.tick + 1; t < end; t++) { const now = at(t)[1].joints; now.forEach((p, i) => { worst = Math.max(worst, p.distanceTo(was[i])); }); was = now; } assert.ok(worst < .4, `scene ${scene}: ${worst.toFixed(3)} m in a tick`);
    const [l, t] = at(end); for (const x of [l, t]) assert.ok(Math.abs(x.box().min.y) < .13, `scene ${scene}: ${x.box().min.y.toFixed(3)} m over the ground`); assert.ok(t.at('chest').distanceTo(l.at('pelvis')) > .7, 'they lie on each other');
    for (const k of [f.tick, f.tick + 11, end]) { const x = at(k), y = (await drawn(r, b))(k); x.forEach((h, i) => h.joints.forEach((p, j) => assert.ok(p.distanceTo(y[i].joints[j]) < 1e-3, `scene ${scene}, tick ${k}`))); }
  }
});
test('hits, falls and flattening are the same after a jump as played up to', async () => {
  for (const r of [struck(FRONT), struck(TO_LEFT, { by: 'troll', who: 'demolitionist' }), staged(17), staged(22), staged(23)]) { const b = dwarfOf(r), at = await drawn(r, b), down = indexOf(r).down.get(b.id) ?? HIT; for (let t = down - 20; t < down + 60; t++) { const x = at(t)[0]; if ((t - down) % 13) continue; const y = (await drawn(r, b))(t)[0]; x.joints.forEach((p, i) => assert.ok(p.distanceTo(y.joints[i]) < 1e-3, `tick ${t - down}: ${p.distanceTo(y.joints[i])} m off`)); } }
});
test('only a knight or an orc cuts a dwarf in half, only a stone or a giant on him presses him flat, and never both', () => {
  const seen = { half: new Set<string>(), flat: new Set<string>() }; for (const part of ['head', 'body', 'armL', 'legR'] as const) for (const [type, kind, how] of [['axeman', 'unit', 'cut'], ['knight', 'unit', 'cut'], ['orc', 'unit', 'cut'], ['troll', 'unit', 'blow'], ['warg', 'unit', 'cut'], [undefined, 'boulder', 'blow'], [undefined, 'log', 'blow'], [undefined, 'board', 'blow'], ['ballista', 'engine', 'bolt']] as const) for (let k = 0; k < 60; k++) {
    const f = fateOf({ tick: 100 + k, part, how, yaw: 0 }, { kind, type } as never, 'Struck', 'demolitionist', k * 31); assert.ok(!(f.half && (f.flat || f.off)) && !(f.flat && f.off)); if (f.half) seen.half.add(`${type} ${part}`); if (f.flat) seen.flat.add(kind); }
  assert.deepEqual([...seen.half].sort(), ['knight body', 'orc body']); assert.deepEqual([...seen.flat], ['boulder']); assert.ok(fateOf({ tick: 9, part: 'body', how: 'blow', yaw: 0 }, { kind: 'unit', type: 'golem' } as never, 'Stamped on by the golem', 'vanguard', 3, false, false, true).flat);
});
