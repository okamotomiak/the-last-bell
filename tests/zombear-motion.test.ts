// How the zombie bear is drawn, on recordings of the real battle: claws that hold, a body outside the wall, a blow on time.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { D, RAPIER, Simulation, man, stones, yard } from './people.lab.ts';
import { beast, path, killed } from './beasts.ts';
import { applyTest } from '../src/game/designerTest.ts';
import { frameAt, indexOf, newRecording, pose, POSE } from '../src/game/recording.ts';
import { AnimalMotion } from '../src/game/view/animalMotion.ts';
import { ANIM } from '../src/sim/tune.ts';

/** One bear after one person, with a wall of stones between them when there are courses. */
function battle(courses: number, who: 'mason' | 'guard' = 'mason') {
  const bp = D('timber', stones(courses)); man(bp, who, 0, -6); const s = new Simulation(RAPIER, bp, yard([], { duration: 200 })), r = newRecording(1, bp, s.s);
  const feed = () => applyTest(r, { data: s.drain() } as Parameters<typeof applyTest>[1], true);
  for (let i = 0; i < 95; i++) s.step(); s.units.recruit('zombear', .4, 5); for (let i = 1; i <= 780; i++) { s.step(); if (i % 60 === 0) feed(); } s.free(); return r;
}
async function drawn(r: ReturnType<typeof battle>) {
  const mesh = await beast('zombear'), motion = new AnimalMotion(), idx = indexOf(r), b = r.bodies.find(v => v?.type === 'zombear')!, a = new Float32Array(POSE);
  const draw = (tick: number, m = motion) => { pose(r, b.slot, tick, frameAt(r, tick), a); m.apply(mesh, 'zombear', b, a, a[1] - b.dims[0] - b.dims[1], tick, .32, r, idx, [], true); mesh.updateMatrix(); };
  const joint = (name: string) => new T.Vector3().setFromMatrixPosition(mesh.skeleton.bones.find(v => v.name === name)!.matrixWorld).applyMatrix4(mesh.matrix);
  return { mesh, motion, idx, b, a, draw, joint };
}
const PAWS = ['pawL', 'pawR', 'hockL', 'hockR'];

test('claws stay where they were planted while the body climbs past them, and the body stays outside the wall', async () => {
  const r = battle(5), v = await drawn(r), e = r.events.find(q => q.claws)!, c = e.claws!, up = c.legs.indexOf('up'), down = c.legs.indexOf('down'), top = c.via[up + 1][1], z = [c.via[down][2] + .4, c.via[up][2] - .4];
  // z runs from the far face to the near one. The climb hangs 0.4 m off each.
  const climbs = (v.motion as unknown as { climbs: { find(r: unknown, id: string, slot: number, tick: number): unknown; whole(w: unknown, tick: number): boolean; grip(): number } }).climbs, at = v.mesh.geometry.attributes.position, p = new T.Vector3();
  let was: T.Vector3[] = [], held = 0, slide = 0, deep = 0, ground = 0, grips = 0;
  for (let t = e.tick - 20; t < e.tick + 260; t++) {
    v.draw(t); const way = climbs.find(r, v.b.id, v.b.slot, t), on = way && climbs.whole(way, t) ? climbs.grip() : 0, now = PAWS.map(v.joint);
    PAWS.forEach((_, i) => { if (on & held & 1 << i) { grips++; slide = Math.max(slide, now[i].distanceTo(was[i])); } }); was = now; held = on;
    if (t % 3) continue;
    for (let i = 0; i < at.count; i += 5) { v.mesh.getVertexPosition(i, p).applyMatrix4(v.mesh.matrix); ground = Math.max(ground, -p.y); if (p.y < top && p.z > z[0] && p.z < z[1]) deep = Math.max(deep, Math.min(p.z - z[0], z[1] - p.z, top - p.y)); }
  }
  assert.ok(grips > 200, `held only ${grips} times`); assert.ok(slide < .12, `slid ${slide.toFixed(3)} m in one tick`); assert.ok(deep < .28, `${deep.toFixed(2)} m into the wall`); assert.ok(ground < .16, `${ground.toFixed(2)} m into the ground`);
});

test('any tick of the climb looks the same from cold as when it is watched', async () => {
  const r = battle(5), v = await drawn(r), start = r.events.find(q => q.claws)!.tick, seen = new Map<number, number[]>(), bones = () => PAWS.concat('head').flatMap(n => v.joint(n).toArray());
  for (let t = start - 40; t < start + 260; t++) { v.draw(t); if (t % 23 === 0) seen.set(t, bones()); }
  for (const [t, want] of [...seen].reverse()) { v.draw(t, new AnimalMotion()); bones().forEach((q, i) => assert.ok(Math.abs(q - want[i]) < 1e-3, `tick ${t}`)); }
});

test('the paw or the jaws are at their mark when the blow lands', async () => {
  const r = battle(0, 'guard'), v = await drawn(r), hits = v.idx.exchanges.filter(e => e.from === v.b.slot && e.result === 'hit').slice(0, 4); assert.ok(hits.length > 1);
  for (const e of hits) {
    const foe = new Float32Array(POSE), far = (t: number) => { v.draw(t); pose(r, e.to, e.tick, frameAt(r, e.tick), foe); return Math.min(...['pawL', 'pawR', 'head'].map(n => { const q = v.joint(n); return Math.hypot(q.x - foe[0], q.z - foe[2]); })); };
    const at = far(e.tick), before = far(e.tick - 14); assert.ok(at < 1.05, `${at.toFixed(2)} m from its victim`); assert.ok(at < before + .02, `${before.toFixed(2)} before, ${at.toFixed(2)} at the blow`);
  }
});

test('it goes on for half a second after its death, then drops, lies on the ground and never moves again', async () => {
  const at = 200, v = await killed('zombear', path('zombear', 700, t => [0, t * .04, 0, ANIM.move]), at), p = new T.Vector3(), pos = v.mesh.geometry.attributes.position;
  const low = (t: number) => { v.draw(t); let y = 9; for (let i = 0; i < pos.count; i += 3) y = Math.min(y, v.mesh.getVertexPosition(i, p).applyMatrix4(v.mesh.matrix).y); return y; };
  const chest = v.mesh.skeleton.bones.findIndex(b => b.name === 'chest'), y = (t: number) => { v.draw(t); return v.joint(chest).y; };
  assert.ok(y(at + 24) > y(at - 1) - .2, 'it fell at once'); assert.ok(y(at + 110) < .7, `still up at ${y(at + 110).toFixed(2)}`); const l = low(at + 200); assert.ok(l > -.12 && l < .02, `lowest point at ${l.toFixed(2)}`);
  const rest = PAWS.map(n => v.mesh.skeleton.bones.findIndex(b => b.name === n)), still = (t: number) => { v.draw(t); return rest.map(i => v.joint(i)); }, a = still(at + 220), b = still(at + 400); a.forEach((q, i) => assert.ok(q.distanceTo(b[i]) < .02));
});

test('mauling somebody it rears up and strikes them, and between blows its head is not inside them', async () => {
  const r = battle(0, 'guard'), v = await drawn(r), hits = v.idx.exchanges.filter(e => e.from === v.b.slot && e.result === 'hit').slice(0, 3), at = v.mesh.geometry.attributes.position, p = new T.Vector3(), foe = new Float32Array(POSE); assert.ok(hits.length > 1);
  const near = (e: typeof hits[number], t: number) => { v.draw(t); pose(r, e.to, t, frameAt(r, t), foe); let d = 9; for (let i = 0; i < at.count; i += 5) { v.mesh.getVertexPosition(i, p).applyMatrix4(v.mesh.matrix); if (Math.abs(p.y - foe[1]) < .65) d = Math.min(d, Math.hypot(p.x - foe[0], p.z - foe[2])); } return d; };
  for (const e of hits) {
    for (const dt of [-14, 8, 16]) { const d = near(e, e.tick + dt); assert.ok(d > .4, `${d.toFixed(2)} m from the middle of its victim ${dt} ticks from the blow`); }
    const d = near(e, e.tick); assert.ok(d < .5, `${d.toFixed(2)} m short at the blow`); for (const n of ['padL', 'padR']) assert.ok(v.joint(n).y < .12, `${n} ${v.joint(n).y.toFixed(2)} m up at the blow`);
    v.draw(e.tick - 14); const up = v.joint('head').y; v.draw(e.tick + 8); assert.ok(up - v.joint('head').y > .3, 'no weight behind it');
  }
});
