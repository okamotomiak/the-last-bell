// The horsemen as they are drawn: how one comes off, where the lance points, how the horse goes.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { BufferGeometry, Matrix4, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { RAPIER } from './lab.ts';
import { D, yard, Simulation } from './people.lab.ts';
import { frameAt, newRecording, pose, type Recording } from '../src/game/recording.ts';
import type { Rider } from '../src/sim/saddle.ts';
import { ANIM, HZ } from '../src/sim/tune.ts';
import { lanceOf, splinters, STUB } from '../src/game/view/lance.ts';
import { J, TR } from '../src/game/view/people.ts';
import { sit } from '../src/game/view/reinforcePoses.ts';
import { deathSounds } from '../src/game/view/deaths.ts';

const { watch } = await import('./over-wall.lab.ts'), { model } = await import('./wings.lab.ts');
/** The horses as they are in the game, but for their skin. */
const horses = (p: Awaited<ReturnType<typeof watch>>['painter']) => { for (const k of ['warhorse', 'bayHorse'] as const) { const f = readFileSync(`public/actors/${k}.glb`), mesh = new Mesh(new BufferGeometry(), new MeshStandardMaterial()); mesh.userData = JSON.parse(f.toString('utf8', 20, 20 + f.readUInt32LE(12))).meshes[0].extras; p.mounts.install(k, mesh as never); } };
/** One rider against a guard who does not die, killed in the saddle at tick 330. */
function shot(kind: Rider, at: number) {
  const plan = D('timber', []); plan.units = [{ id: 'guard-1', kind: 'guard', x: 0, y: 0, z: -5, yaw: 0 }]; const sc = yard([], { duration: 400, units: ['guard'] }), s = new Simulation(RAPIER, plan, sc), us = s.units;
  for (let i = 0; i < 100; i++) s.step(); us.home[0].hp = us.home[0].maxHp = 90; const u = us.recruit(kind, 0, 11); for (let i = 100; i < at; i++) s.step(); const m = us.find(u.mem.ride as string)!; us.hurt(u, 99, us.home[0].id, 'Test', 'arrow'); for (let i = 0; i < 260; i++) s.step();
  return { r: Object.assign(newRecording(1, plan, sc), s.drain()) as Recording, id: u.id, slot: u.b.slot, horse: m.b.slot };
}
test('a rider shot in the saddle goes over a flank and lies beside the horse, never through it', async () => {
  for (const at of [200, 330]) {
    const { r, id, horse } = shot('mountedArcher', at), { see } = await watch(r, id), a = new Float32Array(16); for (let t = at - 40; t < at; t++) see(t);
    for (let t = at; t < at + 100; t++) { const d = see(t)!; pose(r, horse, t, frameAt(r, t), a); const yaw = 2 * Math.atan2(a[4], a[6]), c = Math.cos(yaw), s = Math.sin(yaw);
      if (t < at + 22 || t > at + 60) continue;
      // the chest and the head are clear of the barrel by the time they are lower than its back
      for (const [what, v] of [['head', d.head], ['hips', d.hips]] as const) { const x = v.x - a[0], z = v.z - a[2], side = Math.abs(x * c - z * s), along = Math.abs(x * s + z * c); assert.ok(along > 1 || v.y > 1.3 || side > .5, `${what} ${side.toFixed(2)} m from the middle of the horse, ${v.y.toFixed(2)} up, ${t - at} ticks after the shot`); }
      if (t > at + 46) assert.ok(d.hips.y < .6 && d.head.y < .7, `still ${d.hips.y.toFixed(2)} and ${d.head.y.toFixed(2)} up at ${t - at}`);
    }
    const jump = (await watch(r, id)).see(at + 30)!, went = see(at + 30)!; assert.ok(new Vector3().subVectors(jump.head, went.head).length() < .12, 'the same from cold');
  }
});
test('he sinks out of the saddle and strikes with shoulder and hip, his bow falls by itself, and the horse comes to stand square', async () => {
  for (const at of [200, 330]) {
    const { r, id, horse } = shot('mountedArcher', at), { see, painter } = await watch(r, id); horses(painter); for (let t = at - 40; t < at; t++) see(t); const seat = see(at)!.hips.y;
    for (let t = at + 1; t < at + 60; t++) { const d = see(t)!, legs = Math.max(d.boots[0].y, d.boots[1].y); assert.ok(d.hips.y < seat + .1, `thrown up to ${d.hips.y.toFixed(2)} at ${t - at}`); assert.ok(legs < d.hips.y + .2, `his boots are ${(legs - d.hips.y).toFixed(2)} m over his hips at ${t - at}`); if (t === at + 38) assert.ok(d.hips.y < .3 && Math.min(d.arms[0].y, d.arms[1].y) < .3, 'shoulder and hip strike together'); }
    const cord = (painter.people as unknown as { cord: { put(m: Matrix4): void } }).cord, put = cord.put; let bow = new Vector3(); cord.put = function (m) { bow.setFromMatrixPosition(m); put.call(this, m); }; const d = see(at + 90)!; assert.ok(Math.min(bow.distanceTo(d.hands[0]), bow.distanceTo(d.hands[1])) > .35 && bow.y < .2, 'the bow lies apart from his hands');
    if (at !== 330) continue; for (let t = at + 90; t < at + 138; t++) see(t); const rig = (painter.mounts as unknown as { packs: Map<string, { rig: { reach: Float32Array } }> }).packs.get('bayHorse')!.rig, off = Math.max(...Array.from(rig.reach, Math.abs)); assert.ok(off < .1, `a hoof stands ${off.toFixed(2)} m off, ${horse}`);
  }
});
/** A relief knight's first charge at a footman who stands to one side by x, in a battle where the lance breaks, or where it does not. */
function joust(x: number, lance: 'broke' | 'whole' = 'broke', ticks = 260) {
  for (let seed = 1; ; seed++) {
    const plan = D('timber', []); plan.seed = seed; plan.units = [{ id: 'guard-1', kind: 'guard', x: 0, y: 0, z: -5, yaw: 0 }]; const sc = yard([], { duration: 400, units: ['guard'] }), s = new Simulation(RAPIER, plan, sc), us = s.units;
    for (let i = 0; i < 100; i++) s.step(); const foe = us.recruit('footman', x, 4); foe.hp = foe.maxHp = 50; foe.nerve = Infinity; const u = us.summon('reliefCavalry', 0, 0, -3, 0) as { id: string }; for (let i = 0; i < ticks; i++) s.step();
    const r = Object.assign(newRecording(1, plan, sc), s.drain()) as Recording, hit = r.events.find(e => e.type === 'slam' && e.id === u.id)!; s.free(); if (hit.lance === lance) return { r, u, hit }; assert.ok(seed < 30);
  }
}
/** Where everything of one shape was put when this tick was painted. */
type Put = { put(s: string, m: Matrix4, ...rest: unknown[]): void };
test('the lance is on the chest of the man it hits, goes, and only then is the sword drawn from the hip', async () => {
  const { r, u, hit } = joust(0), slot = r.bodies.find(b => b?.id === hit.other)!.slot, { see, painter } = await watch(r, u.id), a = new Float32Array(16), people = painter.people as unknown as Put, put = people.put; let at: Record<string, Matrix4> = {}; horses(painter);
  people.put = function (n, m, ...rest) { at[n] = m.clone(); put.call(this, n, m, ...rest); }; const look = (t: number) => { at = {}; return see(t)!; }; let guard = 0; for (let t = hit.tick - 60; t < hit.tick - 1; t++) { const d = look(t); if (t > hit.tick - 40) guard = Math.max(guard, new Vector3().setFromMatrixPosition(at.lance).distanceTo(d.hands[0])); } assert.ok(guard < .2, `the guard slides ${guard.toFixed(2)} m from his hand`);
  look(hit.tick - 1); pose(r, slot, hit.tick - 1, frameAt(r, hit.tick - 1), a); const point = new Vector3(0, 0, 2.6).applyMatrix4(at.lance), off = Math.hypot(point.x - a[0], point.y - a[1] - .25, point.z - a[2]); assert.ok(off < .4, `the point is ${off.toFixed(2)} m from his chest`);
  for (let t = hit.tick; t < hit.tick + 6; t++) look(t); let d = look(hit.tick + 6); assert.ok(!at.lance && at.lanceButt, 'it broke'); assert.ok(new Vector3().setFromMatrixPosition(at.sword).distanceTo(d.hips) < .4, 'the sword is still at his hip');
  let laid = 9; for (let t = hit.tick + 7; t < hit.tick + 48; t++) { d = look(t); laid = Math.min(laid, Math.atan2(d.head.z - d.hips.z, d.head.y - d.hips.y) * 57.3 * Math.sign(d.head.y)); } assert.ok(laid > -20, `the shock lays him ${(-laid).toFixed(0)} degrees back`); assert.ok(new Vector3().setFromMatrixPosition(at.sword).distanceTo(d.hands[0]) < .15, 'and then in his hand');
});
test('a lance that holds stays in his hand for the next charge, and stands at his stirrup while he uses the sword', async () => {
  const { r, u, hit } = joust(0, 'whole', 1500), { see, painter } = await watch(r, u.id), people = painter.people as unknown as Put, put = people.put; let at: Record<string, Matrix4> = {}; horses(painter);
  people.put = function (n, m, ...rest) { at[n] = m.clone(); put.call(this, n, m, ...rest); }; const look = (t: number) => { at = {}; return see(t)!; }, body = r.bodies.find(b => b?.id === u.id)!; const spot = new Vector3(), was = new Vector3();
  const broke = r.events.find(e => e.type === 'slam' && e.id === u.id && e.lance === 'broke')?.tick ?? 1500, a = new Float32Array(16); let fought = 0, most = 0, stood = 0;
  for (let t = hit.tick - 30; t < Math.min(broke, 1500) - 1; t++) { const d = look(t), rest = lanceOf(r, body, t).rest; pose(r, body.slot, t, frameAt(r, t), a); const code = Math.floor(a[8] + .001); if (code === ANIM.down || code === ANIM.move) break;
    assert.ok(at.lance && !at.lanceButt && !at.lanceHead, `no lance ${t - hit.tick} ticks after the blow`); spot.setFromMatrixPosition(at.lance).sub(d.hips); if (t > hit.tick - 30) most = Math.max(most, spot.distanceTo(was)); was.copy(spot);
    if (rest > .99) { fought++; const up = new Vector3().setFromMatrixColumn(at.lance, 2).normalize().y; stood += +(up > .9); assert.ok(new Vector3().setFromMatrixPosition(at.sword).distanceTo(d.hands[0]) < .2, 'the sword is in his hand'); } }
  assert.ok(most < .35, `it jumps ${most.toFixed(2)} m in a tick`); assert.ok(fought > 20 && stood === fought, `${stood} of ${fought} ticks upright`);
});
test('the couched lance lies outside his shoulder, whichever side the man stands on', async () => {
  for (const x of [-1, 1]) {
    const { r, u, hit } = joust(x), { see, painter } = await watch(r, u.id), people = painter.people as unknown as Put, put = people.put; let shaft = new Matrix4(), least = 9; horses(painter);
    people.put = function (n, m, ...rest) { if (n === 'lance') shaft = m.clone(); put.call(this, n, m, ...rest); };
    for (let t = hit.tick - 60; t < hit.tick; t++) { const d = see(t); if (!d) continue; const way = new Vector3().setFromMatrixColumn(shaft, 2).normalize(), off = d.arms[0].clone().sub(new Vector3().setFromMatrixPosition(shaft)); if (t > hit.tick - 40) least = Math.min(least, off.addScaledVector(way, -off.dot(way)).length()); }
    for (let t = hit.tick - 60; t < hit.tick; t++) assert.ok(lanceOf(r, r.bodies.find(b => b?.id === u.id)!, t).bend < .08, 'the shaft is ash, not rubber');
    assert.ok(least > .13, `the shaft goes ${least.toFixed(2)} m from the joint of his shoulder`);
  }
});
test('the hooves of a horse that turns stay where they came down, it leans into the turn, and every hoof is heard', async () => {
  const { r, horse } = shot('mountedArcher', 330), { see, painter } = await watch(r, '-'), b = r.bodies[horse], a = new Float32Array(16); horses(painter); const pack = () => (painter.mounts as unknown as { packs: Map<string, { rig: { hoof: number[]; low: number; at: Vector3[]; id: Record<string, number> }; pool: { mesh: Mesh }[] }> }).packs.get('bayHorse')!;
  const slips: number[] = []; let was: Vector3[] | undefined, heard = 0, best = 0; for (let t = 130; t < 328; t++) {
    see(t); heard += painter.people.noises.splice(0).filter(n => n.type === 'bayHorse').length; pose(r, horse, t, frameAt(r, t), a); const { rig, pool } = pack(), m = pool[0].mesh.matrix, floor = a[1] - b.dims[0] - b.dims[1], h = rig.hoof.map(i => rig.at[i].clone().applyMatrix4(m));
    if (was) h.forEach((p, i) => { if (Math.max(p.y, was![i].y) < floor + rig.low + .03) slips.push(Math.hypot(p.x - was![i].x, p.z - was![i].z) * 60); }); was = h; const up = new Vector3().subVectors(rig.at[rig.id.body], new Vector3(0, 0, rig.at[rig.id.body].z)); best = Math.max(best, Math.abs(Math.atan2(up.x, up.y)));
  }
  slips.sort((x, y) => x - y); assert.ok(slips.length > 80 && slips[slips.length >> 1] < .9, `half of them slide at ${slips[slips.length >> 1].toFixed(2)} m/s or more`); assert.ok(best > .17, `it leans ${best.toFixed(2)}`); assert.ok(heard > 12, `${heard} hooves heard`);
  const cold = await watch(r, '-'); horses(cold.painter); cold.see(300); const c = (cold.painter.mounts as unknown as { packs: Map<string, { rig: { hoof: number[]; at: Vector3[] } }> }).packs.get('bayHorse')!.rig; see(300); pack().rig.hoof.forEach((i, n) => assert.ok(c.at[c.hoof[n]].distanceTo(pack().rig.at[i]) < .03, 'the same from cold'));
});
test('a horse archer sits out the stride and holds the bow the way the arrow then flies', async () => {
  const { r, id, slot } = shot('mountedArcher', 420), { see, painter } = await watch(r, id); horses(painter); const people = painter.people as unknown as Put, put = people.put; let at: Matrix4[] = []; people.put = function (n, m, ...rest) { if (n === 'arrow') at.push(m.clone()); put.call(this, n, m, ...rest); };
  const all = [...new Map(r.shots.filter(s => s.by === id).map(s => [s.id, s])).values()]; assert.ok(all.length); const off: number[] = [];
  for (const s of all) { for (let t = s.born - 60; t < s.born - 1; t++) see(t); at = []; see(s.born - 1); const v = new Vector3(...s.vel).normalize(), from = new Vector3(...s.from), m = at.sort((x, y) => new Vector3().setFromMatrixPosition(x).distanceTo(from) - new Vector3().setFromMatrixPosition(y).distanceTo(from))[0]; off.push(new Vector3().setFromMatrixColumn(m, 1).angleTo(v) * 57.3); }
  assert.ok(Math.max(...off) < 9, `the bow points ${off.map(x => x.toFixed(0))} degrees beside the shot`);
  const heads: number[] = []; for (let t = 130; t < 330; t++) heads.push(see(t)!.head.y); const jolt = Math.sqrt(heads.slice(2).reduce((n, y, i) => n + (y - 2 * heads[i + 1] + heads[i]) ** 2, 0) / 198) * HZ * HZ;
  assert.ok(jolt < 25, `the stride throws his head about at ${jolt.toFixed(0)} m/s2`);
});
test('a rider is found in the saddle as he sat there, whenever one looks', async () => {
  const { r, id } = shot('mountedArcher', 420), { see, painter } = await watch(r, id); horses(painter); const warm = new Map<number, Vector3[]>(); for (let t = 130; t < 415; t++) { const d = see(t)!; if (t > 200 && t % 23 === 0) warm.set(t, [...d.boots, ...d.knees]); }
  for (const [t, was] of warm) { const cold = await watch(r, id); horses(cold.painter); const d = cold.see(t)!, off = Math.max(...[...d.boots, ...d.knees].map((v, i) => v.distanceTo(was[i]))); assert.ok(off < .12, `his legs are ${off.toFixed(2)} m off at ${t}`); }
});
test('the string stands in a sharp angle at the fingers at full draw', async () => {
  const { r, id } = shot('mountedArcher', 420), { see, painter } = await watch(r, id); horses(painter); const cord = (painter.people as unknown as { cord: { put(m: Matrix4): void } }).cord, was = cord.put; let halves: Matrix4[] = []; cord.put = function (m) { halves.push(m.clone()); was.call(this, m); };
  const s = r.shots.find(s => s.by === id)!; let hand = new Vector3(); for (let t = s.born - 50; t < s.born; t++) { halves = []; hand = see(t)!.hands[0]; }
  const near = halves.slice(0).sort((x, y) => new Vector3().setFromMatrixPosition(x).distanceTo(hand) - new Vector3().setFromMatrixPosition(y).distanceTo(hand)).slice(0, 2).map(m => new Vector3().setFromMatrixColumn(m, 1).normalize()), bend = near[0].angleTo(near[1]) * 180 / Math.PI;
  assert.ok(bend > 55, `it bends by ${bend.toFixed(0)} degrees`);
});
test('he folds in hip and knee as he goes over the flank, and does not topple like a plank', async () => {
  for (const at of [200, 330]) {
    const { r, id } = shot('mountedArcher', at), { see } = await watch(r, id); for (let t = at - 40; t < at + 28; t++) see(t); const d = see(at + 28)!, up = new Vector3().setFromMatrixColumn(d.chest, 1);
    for (const i of [0, 1]) { const thigh = d.hips.clone().sub(d.knees[i]), hip = up.angleTo(thigh), knee = thigh.angleTo(d.knees[i].clone().sub(d.boots[i])); assert.ok(hip > 1.1 && knee > .8, `hip ${hip.toFixed(2)}, knee ${knee.toFixed(2)}`); }
  }
});
test('he strikes the ground with a thud, his bow rattles after him, and the horse blows', () => {
  const { r, slot } = shot('mountedArcher', 330), heard: { n: string; t: number }[] = []; for (let t = 330; t < 460; t++) for (const s of deathSounds(r, t - 1, t) as { name: string }[]) heard.push({ n: s.name, t }); const when = (n: string) => heard.find(h => h.n === n)?.t ?? 0;
  assert.ok(slot >= 0 && when('bodyfall') > 340 && when('whinny') > 338 && when('whinny') < when('bodyfall') && when('bowdrop') > 340 && when('snort') > when('bodyfall'), JSON.stringify(heard));
});
test('at a gallop he keeps his seat whatever the horse does under him, and nocks over its mane and not into its neck', async () => {
  const { r, id, horse } = shot('mountedArcher', 330), { see, painter } = await watch(r, id); horses(painter); const seats = (painter.mounts as unknown as { seats: Map<number, { at: Matrix4 }> }).seats, people = painter.people as unknown as Put & { draw(...a: unknown[]): void }, { put, draw } = people; let mine = false, arrow = new Matrix4(), p = 0, least = 9, low = 0;
  people.draw = function (...a) { mine = a[25] === id; if (mine) p = a[2] === ANIM.shoot ? a[3] as number : 0; draw.apply(this, a); mine = false; }; people.put = function (n, m, ...rest) { if (n === 'arrow' && mine) arrow = m.clone(); put.call(this, n, m, ...rest); };
  for (let t = 120; t < 330; t++) { const d = see(t)!, hips = d.hips.clone().applyMatrix4(seats.get(horse)!.at.clone().invert()); least = Math.min(least, hips.y); if (p > .235 && p < .27) low = Math.max(low, -Math.asin(new Vector3().setFromMatrixColumn(arrow, 1).normalize().y)); }
  assert.ok(least > .74, `his hips come down to ${least.toFixed(2)} m in the saddle`); assert.ok(low < .25, `the arrow points ${low.toFixed(2)} down into the neck`);
});
test('the broken lance leaves his hand from where and how he held it, and the other hand stays down at the reins', async () => {
  for (const x of [-1.5, 1.5]) {
    const { r, u, hit } = joust(x), { see, painter } = await watch(r, u.id), people = painter.people as unknown as Put, put = people.put; let butt = new Matrix4(), high = 0; horses(painter);
    people.put = function (n, m, ...rest) { if (n === 'lanceButt' && new Vector3().setFromMatrixScale(m).z > .6) butt = m.clone(); put.call(this, n, m, ...rest); };
    for (let t = hit.tick - 40; t < hit.tick + STUB; t++) see(t); const was = butt; see(hit.tick + STUB); const far = new Vector3().setFromMatrixPosition(was).distanceTo(new Vector3().setFromMatrixPosition(butt)), turned = new Vector3().setFromMatrixColumn(was, 2).angleTo(new Vector3().setFromMatrixColumn(butt, 2));
    assert.ok(was !== butt && far < .2 && turned < .25, `it is ${far.toFixed(2)} m and ${turned.toFixed(2)} from where he held it a tick before`);
    const seats = (painter.mounts as unknown as { seats: Map<number, { at: Matrix4 }> }).seats; for (let t = hit.tick + STUB + 1; t < hit.tick + 30; t++) { const d = see(t)!; high = Math.max(high, d.hands[1].clone().applyMatrix4([...seats.values()][0].at.clone().invert()).y); } assert.ok(high < 1.35, `the rein hand goes up to ${high.toFixed(2)}`);
  }
});
test('a knight who charges keeps his forward seat through the whole stride', async () => {
  const { r, id } = shot('reliefCavalry', 420), { see, painter } = await watch(r, id); horses(painter); const a = new Float32Array(16), slot = r.bodies.find(b => b?.id === id)!.slot; const tip: number[] = [];
  for (let t = 130; t < 330; t++) { const d = see(t)!; pose(r, slot, t, frameAt(r, t), a); if (Math.floor(a[8] + .001) !== ANIM.wall && tip.length) break; if (Math.floor(a[8] + .001) !== ANIM.wall) continue; const v = d.head.clone().sub(d.hips); tip.push(Math.atan2(Math.hypot(v.x, v.z), v.y) * 57.3); }
  let best = 0, back = 0; for (const x of tip) { best = Math.max(best, x); back = Math.max(back, best - x); } assert.ok(tip.length > 40, `${tip.length}`); assert.ok(back < 7, `he comes back up ${back.toFixed(0)} degrees in the middle of it`);
});
test('a horse archer stands up in the stirrups to shoot, draws until it goes, and the string hand flies back', async () => {
  const { r, id } = shot('mountedArcher', 420), { see, painter } = await watch(r, id); horses(painter); const s = r.shots.find(s => s.by === id)!, mean = (from: number, to: number) => { let n = 0; for (let t = from; t < to; t++) n += see(t)!.hips.y; return n / (to - from); };
  const rides = mean(s.born - 105, s.born - 75), aims = mean(s.born - 14, s.born); assert.ok(aims - rides > .02, `his hips are ${(aims - rides).toFixed(3)} m higher as he aims`);
  const side = (t: number) => { const d = see(t)!; return d.hands[0].distanceTo(d.hands[1]); }; see(s.born - 30); const early = side(s.born - 24); for (let t = s.born - 23; t < s.born - 1; t++) see(t); const full = side(s.born - 1); let out = 0; for (let t = s.born; t < s.born + 16; t++) out = Math.max(out, side(t)); assert.ok(full - early > .2, `he waits with the string back: ${(full - early).toFixed(2)} m of the draw in its last third of a second`); assert.ok(out - full > .15, `the hand flies ${(out - full).toFixed(2)} m`);
});
test('the bow he lets go of turns over in the air, and claps down and skids round before it lies still', async () => {
  const at = 330, { r, id } = shot('mountedArcher', at), { see, painter } = await watch(r, id); horses(painter); const cord = (painter.people as unknown as { cord: { put(m: Matrix4): void } }).cord, put = cord.put; let way = new Vector3(), was: Vector3 | undefined, air = 0, ground = 0, end = 0; cord.put = function (m) { way = new Vector3().setFromMatrixColumn(m, 1).normalize(); put.call(this, m); };
  for (let t = at - 20; t < at + 130; t++) { see(t); const by = was ? way.angleTo(was) * 57.3 : 0, n = t - at; was = way.clone(); if (n > 9 && n < 38) air += by; else if (n >= 42 && n < 80) ground += by; else if (n > 110) end += by; }
  assert.ok(air > 230, `it turns by ${air.toFixed(0)} degrees`); assert.ok(ground > 25, `and by ${ground.toFixed(0)} on the ground`); assert.ok(end < 1.5, `still turning by ${end.toFixed(1)}`);
});
test('a rider is told how his horse turns, so that he looks and leans into it', async () => {
  const { r, id } = shot('mountedArcher', 420), { see, painter } = await watch(r, id); horses(painter); let most = 0; for (let t = 60; t < 420; t++) { see(t); most = Math.max(most, Math.abs(painter.people.astride?.veer ?? 0)); } assert.ok(most > .5, `${most.toFixed(2)} radians a second at most`);
});
test('in a tight turn the rider drops the inside shoulder', () => {
  const lean = (veer: number) => { sit('mountedArcher', ANIM.move, 0, { turn: 0, gait: 0, run: .5, rise: 0, veer }, 0, 0); return J[TR]; };
  assert.ok(lean(2) < -.18 && lean(-2) > .18, `${lean(2).toFixed(2)} and ${lean(-2).toFixed(2)}`);
});
test('having shot past its tail he comes round again the way he went, however the horse wheels under him', async () => {
  const { r, id } = shot('mountedArcher', 1100), { see, painter } = await watch(r, id); horses(painter); let was: Vector3[] | undefined, most = 0, at = 0, back = 0;
  for (let t = 60; t < 1100; t++) { const d = see(t); if (!d || d.code !== ANIM.shoot) { was = undefined; continue; } const now = d.hands.map(h => h.clone().sub(d.hips)); back = Math.max(back, Math.abs(painter.people.astride?.aim?.turn ?? 0)); if (was) now.forEach((h, i) => { const x = h.distanceTo(was![i]); if (x > most) { most = x; at = t; } }); was = now; }
  assert.ok(back > 3.2, `${back.toFixed(2)}: never`); assert.ok(most < .25, `a hand goes ${most.toFixed(2)} m in the tick ${at}`);
});
test('the lance is a real one, of ash, steel and leather, and as long as the reckoning says', async () => {
  const f = readFileSync('public/lance.glb'), json = JSON.parse(f.toString('utf8', 20, 20 + f.readUInt32LE(12))) as { nodes: { name: string; mesh: number }[]; meshes: { primitives: { indices: number; attributes: Record<string, number> }[] }[]; accessors: { count: number; min: number[]; max: number[] }[]; images: unknown[] };
  const part = (name: string) => { const p = json.meshes[json.nodes.find(n => n.name === 'person_' + name)!.mesh].primitives[0]; assert.ok(p.attributes.TEXCOORD_0 !== undefined && json.images.length === 1, `${name} has no texture`); return { ...json.accessors[p.attributes.POSITION], tris: json.accessors[p.indices].count / 3 }; };
  const [lance, head, butt, chip] = ['lance', 'lanceHead', 'lanceButt', 'lanceChip'].map(part); assert.ok(f.length < 250_000 && lance.tris < 2000 && chip.tris < 80, `${f.length} bytes, ${lance.tris} and ${chip.tris} triangles`);
  assert.ok(Math.abs(lance.max[2] - 2.66) < .02 && Math.abs(head.max[2]) < .02 && butt.max[2] < .85 && lance.min[2] > -.7, 'the point is where the blow is reckoned from');
  const spear = part('longSpear'); assert.ok(Math.abs(spear.max[2] - 2.94) < .02 && spear.min[2] > -1.05 && spear.tris < 1500, `the griffin knight's spear goes from ${spear.min[2]} to ${spear.max[2]} m`);
});
test('no cloth flies from the lance of a relief knight', async () => {
  const { r, u, hit } = joust(0, 'whole'), { see, painter } = await watch(r, u.id), people = painter.people as unknown as Put, put = people.put, seen = new Set<string>(); horses(painter);
  people.put = function (n, m, ...rest) { seen.add(n); put.call(this, n, m, ...rest); }; for (let t = hit.tick - 60; t < hit.tick + 60; t++) see(t); assert.ok(seen.has('lance') && !seen.has('pennon'), [...seen].join());
});
test('a griffin knight carries the long spear with no cloth on it, and it is the same one that falls', async () => {
  const plan = D('timber', []); plan.units = [{ id: 'guard-1', kind: 'guard', x: 0, y: 0, z: -5, yaw: 0 }]; const sc = yard([], { duration: 400, units: ['guard'] }), s = new Simulation(RAPIER, plan, sc), us = s.units;
  for (let i = 0; i < 100; i++) s.step(); const u = us.summon('griffinKnight', 0, 0, 8, 0)!; for (let i = 100; i < 200; i++) s.step(); us.hurt(u, 99, us.home[0].id, 'Test', 'arrow'); for (let i = 200; i < 320; i++) s.step();
  const r = Object.assign(newRecording(1, plan, sc), s.drain()) as Recording; s.free();
  const { see, painter } = await watch(r, u.id), people = painter.people as unknown as Put, put = people.put, seen = new Set<string>(), fell = new Set<string>(); painter.mounts.install('griffin', await model('griffin') as never);
  people.put = function (n, m, ...rest) { seen.add(n); put.call(this, n, m, ...rest); }; for (let t = 140; t < 200; t++) see(t); assert.ok(seen.has('longSpear') && !seen.has('pennon'), [...seen].join());
  splinters(r, 190, n => fell.add(n)); assert.equal(fell.size, 0, 'he still has it'); splinters(r, 300, n => fell.add(n)); assert.deepEqual([...fell], ['longSpear']);
});
