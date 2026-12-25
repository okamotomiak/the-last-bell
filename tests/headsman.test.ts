// The knight who takes the head off an axeman (headsman.ts): how the two of them move, from the numbers alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { readFileSync } from 'node:fs';
import { indexOf, newRecording, type Recording } from '../src/game/recording.ts';
import { Simulation } from '../src/sim/sim.ts';
import { battle, staged, studio } from './gore.lab.ts';
import { RAPIER } from './lab.ts';
import { bootsOf, FROM, jointsOf, knightPose, neckOf, pairUp, TO, victimPose, type Man, type Posed } from '../src/game/view/headsman.ts';

const R = Math.PI / 180, V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const stood = (gap: number, up = 0, a = 0, b = 0): [Man, Man] => [{ x: 0, y: 0, z: 0, yaw: a * R - .6, tall: 1.15 }, { x: 0, y: up, z: gap, yaw: Math.PI + b * R, tall: 1.1 }];
/** As they were drawn 16 ticks before it: staged clip 6, and tick 767 of duel-yard with seed 3, where he leaves for another foe. */
const DRAWN: [Man, Man][] = [
  [{ x: -3, y: 0, z: 7.08, yaw: 2.118, tall: 1.094, boots: [-2.904, 7.233, 2.726, -2.955, 6.758, 2.764], leaves: [-2.84, 6.963, 3.138, -3.15, 6.94, 3.102] }, { x: -3, y: 0, z: 6, yaw: .676, tall: 1.06, boots: [-3.202, 5.794, .415, -2.676, 6.164, .481] }],
  [{ x: 1.173, y: 0, z: 1.005, yaw: .52, tall: 1.236, boots: [1.022, 1.082, .353, 1.142, .605, .476], leaves: [1.232, 1.206, 2.233, 1.254, .94, 2.186] }, { x: 1.692, y: 0, z: 1.804, yaw: -2.771, tall: 1.17, boots: [2.146, 2.447, -2.851, 1.565, 1.769, -2.908] }]];
const placings = [...[.7, .96, 1.28].flatMap(g => [-.69, 0, .7].flatMap(h => [[0, 0], [45, -45], [-45, 45]].map(([a, b]) => stood(g, h, a, b)))), ...DRAWN];
const joint = (p: Posed, i: number) => V().fromArray(jointsOf(p), i * 3), on = (p: Posed, z: number, x = 0) => V(x, 0, z).applyMatrix4(p.weapon);

test('at the cut the leading edge is in the middle of his neck, and it is the edge that leads', () => {
  for (const [k, v] of placings) {
    const p = pairUp(k, v); assert.ok(p); const at = knightPose(0, p), hit = neckOf(victimPose(0, p)).applyMatrix4(new Matrix4().copy(at.weapon).invert());
    assert.ok(Math.hypot(hit.x - .042, hit.y) < .002 && hit.z > .2 && hit.z < 1.02, hit.toArray().join());
    const moves = on(knightPose(.1, p), hit.z).sub(on(knightPose(-.1, p), hit.z)).transformDirection(new Matrix4().copy(at.weapon).invert()); assert.ok(moves.x > .9 && Math.abs(moves.y) < .1, `flat of the blade first: ${moves.toArray()}`);
  }
});
test('both hands stay on the sword, no boot slides or sinks, and nothing jumps', () => {
  for (const [k, v] of placings) {
    const p = pairUp(k, v)!; for (const [who, pose, to, y] of [[k, knightPose, TO, k.y], [v, victimPose, 0, v.y]] as const) {
      let was: Posed | undefined; const slid = [0, 0]; for (let t = FROM; t <= to; t += .25) {
        const is = pose(t, p); assert.ok(is.row.every(Number.isFinite)); if (pose === knightPose) assert.ok(joint(is, 5).distanceTo(on(is, 0)) < .005 && joint(is, 8).distanceTo(on(is, -.14)) < .005, `a hand is off the grip at ${t}`);
        const ball = (q: Posed, i: number) => V(0, -.085, .125).applyQuaternion(new Quaternion().fromArray(q.row, i ? 77 : 73)).add(V().fromArray(q.row, i ? 6 : 3)).applyMatrix4(q.feet);
        for (const i of [0, 1]) { const b = ball(is, i), up = (b.y - y) / who.tall; assert.ok(up > .01, `a boot is in the ground at ${t}`); if (was) { const a = ball(was, i); if (Math.max(up, (a.y - y) / who.tall) < .0131) slid[i] += Math.hypot(a.x - b.x, a.z - b.z); } }
        if (was) for (let i = 0; i < 15; i++) assert.ok(joint(is, i).distanceTo(joint(was, i)) < .07, `joint ${i} jumps at ${t}`); was = is;
      }
      assert.ok(Math.max(...slid) < .01, `slid ${slid}`);
    }
  }
});
test('he begins in the boots he had, and what he does at a tick does not depend on the ones before', () => {
  const [k, v] = DRAWN[1], p = pairUp(k, v)!, first = knightPose(FROM, p), boots = bootsOf(first); boots.forEach((b, i) => assert.ok(Math.abs(b - k.boots![i]) < .002)); bootsOf(knightPose(TO, p)).forEach((b, i) => assert.ok(Math.abs(b - k.leaves![i]) < .002));
  const once = knightPose(-3, p); knightPose(40, p); victimPose(-9, p); assert.deepEqual([...knightPose(-3, p).row], [...once.row]);
});
test('two who stand wrong for it are left alone', () => { for (const [k, v] of [stood(.5), stood(1.6), stood(1, 1), stood(1, 0, 0, 120)]) assert.equal(pairUp(k, v), undefined); });

// Drawn, in the staged clip and in battles.
const SCENES: Record<string, { make(): Recording; dead: string }> = {
  staged: { make: () => staged(6), dead: 'axeman-6' }, 'duel-yard': { make: () => battle('duel-yard', 900, 3), dead: 'axeman-2' },
  cowering: { make: () => yard(9781, [{ t: 0, count: 12, type: 'axeman' }], 900), dead: 'axeman-7' }, 'in a crowd': { make: () => yard(10791, [{ t: 0, count: 6, type: 'axeman' }, { t: 3, count: 3, type: 'footman' }, { t: 6, count: 5, type: 'axeman' }], 1070), dead: 'axeman-9' },
};
/** The duel yard with five knights against whoever comes. */
function yard(seed: number, groups: unknown[], ticks: number): Recording {
  const { bp, scenario } = JSON.parse(readFileSync(new URL('./duel-yard.json', import.meta.url), 'utf8')), units = [-3, -1.5, 0, 1.5, 3].map((x, i) => ({ id: `knight-0${i + 1}`, kind: 'knight', x, y: 0, z: -2 - i % 2, yaw: 0 })), b = { ...bp, seed, units }, sc = { ...scenario, groups, seed }, sim = new Simulation(RAPIER, b, sc, {});
  for (let i = 0; i < ticks && !sim.ended; i++) sim.step(); const r = Object.assign(newRecording(1, b, sc), sim.drain()); sim.free(); return r;
}
interface Seen { b: Matrix4[]; w: Matrix4; loose?: Matrix4[]; taken: boolean }
const at = (m: Matrix4, x = 0, y = 0, z = 0) => new Vector3(x, y, z).applyMatrix4(m), HAND = [0, -.255, 0] as const, JOINT = [0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 14, 15, 18];
/** Both men and their weapons as they lie in the batches after each picture. */
async function look(r: Recording, ids: string[], ticks: number[], ordinary = false) {
  const s = await studio(r), people = s.people, { draw } = people, last = new Map<string, any>(), out = new Map<number, Seen[]>(); if (ordinary) (s.painter as any).beheads = () => false;
  people.draw = function (...a: any[]) { const id = a[25], m = this.model(a[0], a[8]), n = m?.n, arm = this.gearing[a[0] === 'knight' ? 'longsword' : 'axe'], k = arm?.n, taken = !!this.brawl; draw.apply(this, a); if (!this.rehearsing && !this.hidden && ids.includes(id)) last.set(id, { m, n, arm, k, taken, two: m.n > n + 1 }); };
  for (const t of ticks) { last.clear(); s.at(t); out.set(t, ids.map(id => { const x = last.get(id); return { b: x.m.bones(x.n), w: new Matrix4().fromArray(x.arm.mesh.instanceMatrix.array, x.k * 16), loose: x.two ? x.m.bones(x.n + 1) : undefined, taken: x.taken }; })); }
  s.painter.dispose(); return out;
}
const apart = (a: Seen, b: Seen) => Math.max(...JOINT.map(i => at(a.b[i]).distanceTo(at(b.b[i])))), upTo = (r: Recording, t: number): Recording => ({ ...r, frames: r.frames.filter(f => f.tick <= t), events: r.events.filter(e => e.tick <= t), wounds: r.wounds?.filter(e => e.tick <= t) });
for (const [name, { make, dead }] of Object.entries(SCENES)) test(`${name}: the head comes off where the blade is, and nobody jumps before, in it or after`, async () => {
  const r = make(), ix = indexOf(r), d = ix.down.get(dead)!, knight = ix.wounds.get(dead)!.findLast(w => w.last)!.by, ids = [knight, dead], from = d - 30, film = await look(r, ids, Array.from({ length: 151 }, (_, i) => from + i)), [k, v] = film.get(d)!, neck = at(v.b[0], 0, .6, .01);
  assert.ok(film.get(d - 16)!.every(m => m.taken) && film.get(d + 100)![1].taken, 'they are taken over');
  const hit = neck.clone().applyMatrix4(k.w.clone().invert()); assert.ok(Math.hypot(hit.x - .042, hit.y) < .03 && hit.z > .2 && hit.z < 1.1, `the edge is ${(Math.hypot(hit.x - .042, hit.y) * 100).toFixed(1)} cm from the neck`);
  assert.ok(!film.get(d - 1)![1].loose && v.loose, 'the head is loose at the cut'); const gap = at(v.loose![1]).distanceTo(neck); assert.ok(gap < .06, `the head starts ${(gap * 100).toFixed(1)} cm from the neck`);
  for (let t = d - 20; t <= d + 120; t++) for (const w of [0, 1]) {
    const a = film.get(t - 1)![w], b = film.get(t)![w]; if (!b.taken && !a.taken) continue; // the ordinary drawing answers for itself
    // the knight's hands go at 13 m/s in the blow, and a new blow that cuts his recovery short is as quick as its own; nobody falls faster than he can
    const far = apart(a, b), most = w ? .19 : t <= d + 3 ? .25 : .33; assert.ok(far < most, `${ids[w]} moves ${(far * 100).toFixed(0)} cm in the tick at ${t - d}`);
  }
  for (let t = d - 16; t <= d + 3; t++) { const [m, x] = film.get(t)!; for (const [who, p, z, hands] of [[ids[0], m, [0, -.14], 2], [ids[1], x, [-.16], 1]] as const) for (let i = 0; i < hands; i++) { const off = at(p.w, 0, 0, z[i]).distanceTo(at(p.b[i ? 7 : 3], ...HAND)); assert.ok(off < .03, `${who}'s hand ${i} is ${(off * 100).toFixed(1)} cm off his grip at ${t - d}`); } }
  // Through the cut his front foot stands.
  const front = [14, 15].map(i => { const p = Array.from({ length: 5 }, (_, n) => at(film.get(d - 1 + n)![0].b[i], 0, -.085, .125)); return Math.max(...p.map(q => q.distanceTo(p[0]))); }); assert.ok(Math.min(...front) < .02, `his standing foot slides ${(Math.min(...front) * 100).toFixed(1)} cm`);
  // The same picture for whoever jumps there, and for whoever watches live. Before and after it the ordinary drawing depends on how one got there, so there it is only never worse than that.
  for (const t of [-9, -6, -3, 0, 2, 4]) for (const [how, q] of [['jumped', r], ['live', upTo(r, d + t + 18)]] as const) { const o = (await look(q, ids, [d + t])).get(d + t)!; for (const w of [0, 1]) { const far = apart(o[w], film.get(d + t)![w]); assert.ok(far < .03, `${ids[w]} is ${(far * 100).toFixed(1)} cm elsewhere at ${t} for one who ${how}`); } }
  for (const t of [10, 30, 100]) { const o = (await look(r, ids, [d + t])).get(d + t)!; assert.ok(apart(o[1], film.get(d + t)![1]) < .005, `the body lies elsewhere at ${t}`); }
});
