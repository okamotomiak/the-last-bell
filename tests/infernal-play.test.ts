import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { animate, ClipRig, Look, stand, type Unit } from '../src/game/view/infernalPlay.ts';
import { Show } from '../src/game/view/show.ts';
import { ANIM, HZ, tickOf } from '../src/sim/tune.ts';
import type { Recording } from '../src/game/recording.ts';

/** A body, a head on it and an arm, listed child first as an exporter may do. */
function rig() {
  const base = new T.Bone(), head = new T.Bone(), arm = new T.Bone(); base.name = 'base'; head.name = 'head'; arm.name = 'arm';
  base.position.set(0, .8, 0); head.position.set(0, .7, 0); arm.position.set(.3, .5, 0); base.add(head, arm); base.updateMatrixWorld(true);
  const mesh = new T.SkinnedMesh(new T.BufferGeometry(), new T.MeshBasicMaterial()); mesh.bind(new T.Skeleton([head, base, arm]), new T.Matrix4());
  const turn = (x: number) => new T.Quaternion().setFromEuler(new T.Euler(x, 0, 0)).toArray(), clip = (name: string, joint: string, xs: number[], s = 1) =>
    new T.AnimationClip(name, s, [new T.QuaternionKeyframeTrack(joint + '.quaternion', xs.map((_, i) => i * s / (xs.length - 1)), xs.flatMap(turn))]);
  return new ClipRig(mesh, [clip('Idle', 'head', [0, 0]), clip('Walk', 'arm', [0, 1, 0]), clip('Strike', 'arm', [0, -2, 0]), clip('Hit', 'head', [.4, .9, .4], .5), clip('Death', 'base', [0, -1.5])]);
}
const angle = (r: ClipRig, joint: string) => 2 * Math.atan2(r.joints[joint].q.x, r.joints[joint].q.w);
/** An imp that stands for a second, strikes for one, and dies at 3 s, going over forward. */
function story() {
  const g = new Show({}), id = g.body('unit', 'imp', 'raid', [.25, .3, .25], [0, .55, 0], 90, (t, a) => {
    a[8] = t >= 3 ? ANIM.down : t >= 1 && t < 2 ? ANIM.strike + (t - 1) * .999 : 0;
    if (t > 3) { const k = Math.min(1, (t - 3) * 2) * Math.PI / 4, y = Math.SQRT1_2; a[3] = y * Math.sin(k); a[4] = y * Math.cos(k); a[5] = -y * Math.sin(k); a[6] = y * Math.cos(k); a[1] = .25 + .3 * Math.cos(2 * k); }
  }); g.notes.push({ tick: tickOf(3), id, state: 'down', reason: '', route: null }); g.at(3, 'down', id, [0, .55, 0]); g.at(2.4, 'hurt', id, [0, .55, 0]);
  return g.make(6);
}
function look(rec: Recording, t: number, probe = 0) {
  const body = rec.bodies.find(b => b?.type === 'imp')!, tick = tickOf(t) + probe, seed = new Look({ kind: 'imp', body, rec, tick, time: tick / HZ, speed: 0, walked: 0, seats: 0, souls: 0, broken: false }, rec.events, [0, 0, 0, 0, 0, 0, 1, 0, 0]);
  return seed.before(tick)!;
}

test('at rest every joint leaves the model where it is, whatever order the skin lists them in', () => {
  const r = rig(); for (const j of r.order) assert.ok(j.matrix.elements.every((v, i) => Math.abs(v - +(i % 5 === 0)) < 1e-6), j.name); assert.ok(r.joints.head.origin.distanceTo(new T.Vector3(0, 1.5, 0)) < 1e-6);
});
test('a blow follows the act, walking follows the ground, and the same tick gives the same pose after a rewind', () => {
  const r = rig(), rec = story(), u: Unit = {}, at = (t: number) => { animate(r, look(rec, t), u); return angle(r, 'arm'); };
  assert.ok(Math.abs(at(1.5) + 2) < .1); assert.ok(Math.abs(at(.5)) < .01);
  const once = [1.05, 1.3, 1.9, 2.05, 2.6].map(at), again = [2.6, 2.05, 1.9, 1.3, 1.05].map(at).reverse(); assert.deepEqual(once, again);
  const l = look(rec, .5); l.speed = 2; l.walked = .35; animate(r, l, { gaits: [{ clip: 'Walk', stride: 1.4 }], blend: 0 }); assert.ok(Math.abs(angle(r, 'arm') - .5) < .02);
});
test('acts ease into each other and a unit can look back at the last one', () => {
  const r = rig(), rec = story(), held: Unit = { acts: { [ANIM.strike]: { clip: 'Walk' } }, move(x, l) { x.play('Idle', 0); if (l.code === ANIM.strike) x.phase('Death', 1); } };
  const at = (t: number) => { animate(r, look(rec, t), held); return -angle(r, 'base'); };
  const a = at(1.02), b = at(1.08), c = at(1.3); assert.ok(a < b && b < c && Math.abs(c - 1.5) < .01, [a, b, c].join());
  const was = look(rec, 2.2).previous(); assert.equal(was?.code, ANIM.strike); assert.ok(Math.abs(was!.at - tickOf(2)) < 3);
});
test('a flinch is added on top, starting from nothing', () => {
  const r = rig(), rec = story(), at = (t: number) => { animate(r, look(rec, t), {}); return angle(r, 'head'); };
  assert.ok(Math.abs(at(2.4)) < .01); assert.ok(at(2.65) > .3); assert.ok(Math.abs(at(2.95)) < .01);
});
test('the dead fall by their clip, on the feet they stood on and facing the way they did', () => {
  const r = rig(), rec = story(), l = look(rec, 5), m = new T.Matrix4(); animate(r, l, {}); assert.ok(l.standing); assert.ok(Math.abs(angle(r, 'base') + 1.5) < .01);
  stand(l, m); const front = new T.Vector3(0, 0, 1).transformDirection(m), foot = new T.Vector3().setFromMatrixPosition(m); assert.ok(front.x > .99, front.toArray().join()); assert.ok(Math.abs(foot.y) < .02 && Math.abs(foot.x + .3) < .02, foot.toArray().join());
});
test('a unit eases from its stride into the fall instead of snapping', () => {
  const r = rig(), rec = story(), u: Unit = { move(x, l) { x.play('Idle', 0); if (l.dead) { x.phase('Death', 1); l.standing = true; } } }, at = (t: number) => { animate(r, look(rec, t), u); return -angle(r, 'base'); };
  assert.ok(at(2.9) < .01); const a = at(3), b = at(3.04); assert.ok(a < 1 && a < b && b < 1.49, [a, b].join()); assert.ok(Math.abs(at(3.3) - 1.5) < .01);
});
test('a blow that ends as it lands is carried through, and is the same from any side', () => {
  const g = new Show({}), id = g.body('unit', 'imp', 'raid', [.25, .3, .25], [0, .55, 0], 90, (t, a) => { a[8] = t >= 1 && t < 1.55 ? ANIM.strike + (t - 1) : 0; }); g.at(9, 'hurt', id, [0, .55, 0]);
  const r = rig(), rec = g.make(4), at = (t: number, u: Unit = {}) => { animate(r, look(rec, t), u); return -angle(r, 'arm'); };
  assert.ok(at(1.7) > .6, String(at(1.7))); assert.ok(at(2.2) < .01); assert.ok(at(1.75, { follow: false }) < .01);
  let last = at(1.5); for (let t = 1.5; t < 2.1; t += 1 / HZ) { const x = at(t); assert.ok(Math.abs(x - last) < .2, `${t} ${last} ${x}`); last = x; }
});
