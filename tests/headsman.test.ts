// The knight who takes the head off an axeman (headsman.ts): how the two of them move, from the numbers alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Color, Line3, Matrix4, Quaternion, Vector3 } from 'three';
import { readFileSync } from 'node:fs';
import { indexOf, newRecording, type Recording } from '../src/game/recording.ts';
import { Simulation } from '../src/sim/sim.ts';
import { oldBattle } from './old-battles.ts';
import { battle as fight, staged, studio } from './gore.lab.ts';
import { RAPIER } from './lab.ts';
import { fateAt, goreCues, KNOCKS } from '../src/game/view/gore.ts';
import { cBLOOD, Particles } from '../src/game/view/particles.ts';
import { BEAT, bootsOf, FROM, jointsOf, LEANS, MEET, knightPose, neckOf, pairUp, TO, victimPose, type Man, type Posed } from '../src/game/view/headsman.ts';
import { HIPS_FIRST } from '../src/game/view/ragdoll.ts';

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
test('the parry sends him half a step back that is done before the cut, and the wrist of the one who strikes is calm after it', () => {
  for (const [k, v] of placings) {
    const p = pairUp(k, v)!, feet = [BEAT + LEANS, -2, 0].map(t => bootsOf(victimPose(t, p))), gone = (a: number[], b: number[]) => [0, 3].map(i => Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1])).sort((a, b) => a - b), [stays, steps] = gone(feet[0], feet[1]); assert.ok(stays < .002 && steps > .15 && Math.max(...gone(feet[1], feet[2])) < .002, `${stays} ${steps}`);
    const wrist = (t: number) => { const { row } = knightPose(t, p), q = (i: number) => new Quaternion().fromArray(row, i); return q(49).invert().multiply(q(57)); }; for (let t = 5; t <= 40; t++) { const far = wrist(t - 1).angleTo(wrist(t)) / R; assert.ok(far < 20, `his wrist rolls by ${far.toFixed(0)} degrees at ${t}`); }
  }
});
test('two who stand wrong for it are left alone', () => { for (const [k, v] of [stood(.5), stood(1.6), stood(1, 1), stood(1, 0, 0, 120)]) assert.equal(pairUp(k, v), undefined); });

// Drawn, in the staged clip and in battles.
const SCENES: Record<string, { make(): Recording; dead: string }> = {
  staged: { make: () => staged(6), dead: 'axeman-6' }, 'duel-yard': { make: () => battle('duel-yard', 900, 3), dead: 'axeman-2' },
  cowering: { make: () => yard(9781, [{ t: 0, count: 12, type: 'axeman' }], 900), dead: 'axeman-7' }, 'in a crowd': { make: () => yard(10791, [{ t: 0, count: 6, type: 'axeman' }, { t: 3, count: 3, type: 'footman' }, { t: 6, count: 5, type: 'axeman' }], 1070), dead: 'axeman-9' },
};
/** The duel yard as it is, fought as it was when the kills were made, if that is kept. */
function battle(name: 'duel-yard', ticks: number, seed: number): Recording {
  const old = oldBattle(`yard-${seed}`, ticks); if (!old) return fight(name, ticks, seed); const { bp, scenario } = JSON.parse(readFileSync(new URL('./duel-yard.json', import.meta.url), 'utf8')); return Object.assign(newRecording(1, bp, scenario), old);
}
/** The duel yard with five knights against whoever comes. */
function yard(seed: number, groups: unknown[], ticks: number): Recording {
  const { bp, scenario } = JSON.parse(readFileSync(new URL('./duel-yard.json', import.meta.url), 'utf8')), units = [-3, -1.5, 0, 1.5, 3].map((x, i) => ({ id: `knight-0${i + 1}`, kind: 'knight', x, y: 0, z: -2 - i % 2, yaw: 0 })), b = { ...bp, seed, units }, sc = { ...scenario, groups, seed }, old = oldBattle(`${groups.length > 1 ? 'mix' : 'axes'}-${seed}`, ticks); if (old) return Object.assign(newRecording(1, b, sc), old); const sim = new Simulation(RAPIER, b, sc, {});
  for (let i = 0; i < ticks && !sim.ended; i++) sim.step(); const r = Object.assign(newRecording(1, b, sc), sim.drain()); sim.free(); return r;
}
interface Seen { b: Matrix4[]; w: Matrix4; loose?: Matrix4[]; taken: boolean }
const at = (m: Matrix4, x = 0, y = 0, z = 0) => new Vector3(x, y, z).applyMatrix4(m), HAND = [0, -.255, 0] as const, JOINT = [0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 14, 15, 18];
/** Both men and their weapons as they lie in the batches after each picture. */
async function look(r: Recording, ids: string[], ticks: number[], ordinary = false, before?: (tick: number) => void, model?: (m: any) => any) {
  const s = await studio(r), people = s.people, { draw } = people, last = new Map<string, any>(), out = new Map<number, Seen[]>(); if (ordinary) (s.painter as any).beheads = () => false;
  if (model) { const { model: was } = people; people.model = function (...a: Parameters<typeof was>) { return model(was.apply(this, a)); }; }
  people.draw = function (...a: any[]) { const id = a[25], m = this.model(a[0], a[8]), n = m?.n, arm = this.gearing[a[0] === 'knight' ? 'longsword' : 'axe'], k = arm?.n, taken = !!this.brawl; draw.apply(this, a); if (!this.rehearsing && !this.hidden && ids.includes(id)) last.set(id, { m, n, arm, k, taken, two: m.n > n + 1 }); };
  for (const t of ticks) { last.clear(); before?.(t); s.at(t); out.set(t, ids.map(id => { const x = last.get(id); return { b: x.m.bones(x.n), w: new Matrix4().fromArray(x.arm.mesh.instanceMatrix.array, x.k * 16), loose: x.two ? x.m.bones(x.n + 1) : undefined, taken: x.taken }; })); }
  s.painter.dispose(); return out;
}
/** The ball of a foot: the bone of a boot begins at the knee. */
const ball = (m: Seen, i: number) => at(m.b[i], 0, -.418, .125), turned = (a: Matrix4, b: Matrix4) => { const [p, q] = [a, b].map(m => { const q = new Quaternion(); m.decompose(V(), q, V()); return q; }); return p.angleTo(q) / R; };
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
  const front = [14, 15].map(i => { const p = Array.from({ length: 5 }, (_, n) => ball(film.get(d - 1 + n)![0], i)); return Math.max(...p.map(q => q.distanceTo(p[0]))); }); assert.ok(Math.min(...front) < .02, `his standing foot slides ${(Math.min(...front) * 100).toFixed(1)} cm`);
  // The same picture for whoever jumps there, and for whoever watches live. Before and after it the ordinary drawing depends on how one got there, so there it is only never worse than that.
  for (const t of [-9, -6, -3, 0, 2, 4]) for (const [how, q] of [['jumped', { ...r }], ['live', upTo(r, d + t + 18)]] as const) { const o = (await look(q, ids, [d + t])).get(d + t)!; for (const w of [0, 1]) { const far = apart(o[w], film.get(d + t)![w]); assert.ok(far < .03, `${ids[w]} is ${(far * 100).toFixed(1)} cm elsewhere at ${t} for one who ${how}`); } }
  for (const t of [10, 30, 100]) { const o = (await look({ ...r } /* nothing worked out yet: the whole fall at once */, ids, [d + t])).get(d + t)!; assert.ok(apart(o[1], film.get(d + t)![1]) < .005, `the body lies elsewhere at ${t}`); }
});

/** How close one straight piece comes to another, ends given. */
const near = (a: Vector3, b: Vector3, c: Vector3, d: Vector3) => { const L = new Line3(c, d); let least = 9; for (let i = 0; i <= 40; i++) { const p = a.clone().lerp(b, i / 40); least = Math.min(least, p.distanceTo(L.closestPointToPoint(p, true, V()))); } return least; };
const limbs = (m: Seen, of: number[], low: number) => of.flatMap(i => [[at(m.b[i]), at(m.b[i + 1])], [at(m.b[i + 1]), at(m.b[i + 1], 0, low)]]), trunk = (m: Seen) => [at(m.b[18]), at(m.b[0], 0, .55)];
/** The head goes well clear of the one who took it, however the two stand, and never after the body. */
function headFlies(film: Map<number, Seen[]>, d: number) {
  for (let t = 3; t <= 45; t++) { const [k, v] = film.get(d + t)!, h = at(v.loose![1], 0, .1), his = Math.min(...[trunk(k), ...limbs(k, [2, 6], -.3), ...limbs(k, [4, 8], -.4)].map(([a, b]) => near(h, h, a, b))); if (k.taken) assert.ok(his > .35, `the head is ${(his * 100).toFixed(0)} cm from the knight at ${t}`); if (t >= 6) { const [a, b] = trunk(v), far = near(h, h, a, b); assert.ok(far > .5, `the head is ${(far * 100).toFixed(0)} cm from the trunk at ${t}`); } }
}
/** Both hands from his breastbone and the bend of both wrists, tick by tick, of every kill below: the last test looks at them all together. */
const ARCS: Map<number, number[]>[] = [];
/** And not through the one who lies there. */
function clears(film: Map<number, Seen[]>, d: number) {
  for (let t = 14; t <= 60 && film.has(d + t); t++) { const [k, v] = film.get(d + t)!; if (!k.taken) continue; const blade = Math.min(...[trunk(v), ...limbs(v, [2, 6], -.255), ...limbs(v, [4, 8], -.33)].map(([a, b]) => near(at(k.w, 0, 0, .15), at(k.w, 0, 0, 1.08), a, b))); assert.ok(blade > .25, `the sword is ${(blade * 100).toFixed(0)} cm from the body at ${t}`); }
}
/** He parries over the other's head, and the head he takes leaves the shoulders, arms and back it came from. The sword goes round him and never through him, also on its way back. */
function sweeps(film: Map<number, Seen[]>, d: number) { clears(film, d);
  const cm = (n: number) => `${(n * 100).toFixed(0)} cm`, least = (h: Vector3, of: Vector3[][]) => Math.min(...of.map(([a, b]) => near(h, h, a, b))), arc = new Map<number, number[]>(); ARCS.push(arc);
  for (let t = BEAT; t <= -7; t++) { const [k, v] = film.get(d + t)!, far = near(at(v.b[0], 0, .6, .01), at(v.b[1], 0, .1), at(k.w, 0, 0, .15), at(k.w, 0, 0, 1.08)); assert.ok(far > .15, `the sword is ${cm(far)} from the head it has yet to take at ${t}`); }
  for (let t = 3; t <= 34; t++) {
    const [k, v] = film.get(d + t)!, h = at(v.loose![1], 0, .1), own = least(h, [[at(v.b[2]), at(v.b[6])], [at(v.b[0], 0, .1, -.12), at(v.b[0], 0, .5, -.12)], ...limbs(v, [2, 6], -.255)]);
    if (t === 4) assert.ok(own > .4, `the head is ${cm(own)} from his own shoulders, arms or back at ${t}`); if (!k.taken) continue;
    const self = Math.min(...[trunk(k), ...limbs(k, [4, 8], -.33)].map(([a, b]) => near(at(k.w, 0, 0, .3), at(k.w, 0, 0, 1.08), a, b))); assert.ok(self > .15, `his sword is ${cm(self)} from himself at ${t}`);
    const way = at(k.w, 0, 0, 1).sub(at(k.w)), chest = [[at(k.b[0], 0, .15), at(k.b[0], 0, .5)]]; arc.set(t, [3, 7].flatMap(i => { const hand = at(k.b[i], ...HAND); return [least(hand, chest), hand.clone().sub(at(k.b[i])).angleTo(way) / R]; }));
  }
}
for (const [name, { make, dead }] of Object.entries(SCENES)) test(`${name}: the axe is beaten aside, all of it misses the one who strikes, and the head and the sword go clear of the body`, async () => {
  const r = make(), ix = indexOf(r), d = ix.down.get(dead)!, knight = ix.wounds.get(dead)!.findLast(w => w.last)!.by, film = await look(r, [knight, dead], Array.from({ length: 121 }, (_, i) => d - 20 + i)), cm = (n: number) => `${(n * 100).toFixed(0)} cm`;
  const [k, v] = film.get(d + BEAT)!, touch = near(at(k.w, .03, 0, .1), at(k.w, .03, 0, 1.05), at(v.w), at(v.w, 0, 0, .84)); assert.ok(touch < .06, `the edge of the sword is ${cm(touch)} from the haft`);
  for (let t = BEAT + 1; t <= BEAT + LEANS; t++) { const [k, v] = film.get(d + t)!, off = near(at(k.w, .03, 0, .1), at(k.w, .03, 0, 1.05), at(v.w), at(v.w, 0, 0, .84)); assert.ok(off < .08, `it does not stay on the haft: ${cm(off)} at ${t}`); } headFlies(film, d); sweeps(film, d);
  const all = KNOCKS.get(r)!, [clash, thud] = (['clash', 'thud'] as const).map(n => all.filter(x => x.name === n)); assert.ok(clash.length === 1 && clash[0].tick === d + BEAT && near(V(...clash[0].pos), V(...clash[0].pos), at(k.w), at(k.w, 0, 0, 1.08)) < .1, 'it rings once, where they touch');
  // He lands heavily once, and it is heard then for whoever jumps to just before it, too.
  assert.ok(thud.length === 1 && thud[0].tick > d + 25 && thud[0].tick < d + 75, `he lands at ${thud.map(x => x.tick - d)}`); const there = thud[0].tick, other = { ...r }; await look(other, [knight, dead], [there - 1]); assert.ok(goreCues(other, there - 1, there).some(c => c.name === 'thud' && Math.abs(c.vol - thud[0].vol) < .01));
  for (let t = -10; t <= 60; t++) {
    const [k, v] = film.get(d + t)!, haft = [at(v.w, 0, 0, -.2), at(v.w, 0, 0, .84)], his = [trunk(k), ...limbs(k, [2, 6], -.255), ...limbs(k, [4, 8], -.33)], axe = Math.min(...his.map(([a, b]) => near(haft[0], haft[1], a, b))); assert.ok(axe > .2, `the axe is ${cm(axe)} from him at ${t}`);
    if (t >= -6 && t <= 10) { const free = Math.min(...limbs(k, [2, 6], -.255).map(([a, b]) => near(at(v.b[7], 0, -.255), at(v.b[7], 0, -.32), a, b))); assert.ok(free > .15, `the free hand is ${cm(free)} from his arms at ${t}`); }
    if (t >= 6) { const [a, b] = trunk(v), h = at(v.loose![1], 0, .1), far = near(h, h, a, b); assert.ok(far > .55, `the head is ${cm(far)} from the trunk at ${t}`); }
  }
});

// Out of 50 of them in 32 battles, the ones that went wrong: a second head 34 ticks after the first, hands that went over by 171 degrees, a tipping victim, one that was drawn otherwise live, and the quickest wrists there are.
const AXES = [{ t: 0, count: 12, type: 'axeman' }], MIX = [{ t: 0, count: 6, type: 'axeman' }, { t: 3, count: 3, type: 'footman' }, { t: 6, count: 5, type: 'axeman' }];
const REAL: [unknown[] | undefined, number, string, number][] = [[undefined, 8771, 'axeman-1', 551], [undefined, 9175, 'axeman-2', 742], [MIX, 8569, 'axeman-3', 415], [MIX, 8872, 'axeman-11', 853], [MIX, 9478, 'axeman-8', 880], [MIX, 10286, 'axeman-8', 828], [MIX, 10387, 'axeman-4', 545], [MIX, 10791, 'axeman-9', 926], [MIX, 11700, 'axeman-11', 1058], [AXES, 8468, 'axeman-10', 1491], [AXES, 9781, 'axeman-7', 741], [AXES, 10589, 'axeman-12', 649], [AXES, 12306, 'axeman-7', 567]];
for (const [name, groups, seed, dead, d] of [['two heads in a row', AXES, 8973, 'axeman-5', 445], ['hands that have far to go', AXES, 10589, 'axeman-12', 649], ['a cowering one', MIX, 9579, 'axeman-3', 443], ['one who is tipping over', undefined, 8771, 'axeman-1', 551], ['a quick next foe', MIX, 8670, 'axeman-3', 522], ['the quickest wrist', MIX, 9175, 'axeman-9', 813], ['hands that go back a long way', MIX, 11599, 'axeman-10', 878], ['a sword that has far to go', AXES, 11801, 'axeman-4', 476]] as const) test(`${name}: it starts in time, no weapon or hand flips, no foot slides, and live is as played`, async () => {
  const r = groups ? yard(seed, groups, d + 90) : battle('duel-yard', d + 90, seed), ix = indexOf(r), knight = ix.wounds.get(dead)!.findLast(w => w.last)!.by, ids = [knight, dead], ticks = Array.from({ length: 131 }, (_, i) => d - 60 + i); assert.equal(ix.down.get(dead), d);
  const film = await look(r, ids, ticks), plain = await look(r, ids, ticks, true), own = pairUp(...DRAWN[0])!; assert.ok(film.get(d - 16)!.every(m => m.taken) && !film.get(d - 17)![1].taken, 'it starts 16 ticks before the cut'); headFlies(film, d); sweeps(film, d);
  for (let t = -16; t <= 70; t++) for (const w of [0, 1]) {
    const [a, b, p, q] = [film.get(d + t - 1)![w], film.get(d + t)![w], plain.get(d + t - 1)![w], plain.get(d + t)![w]]; if (!a.taken && !b.taken || w && t > 0) continue;
    const pose = w ? victimPose : knightPose, [x, y] = [t - 1, t].map(t => pose(Math.max(FROM, t), own)), hand = (z: Posed, i: number) => new Matrix4().makeRotationFromQuaternion(new Quaternion().fromArray(z.row, i)), blow = turned(x.weapon, y.weapon);
    // What the blow itself needs, or the battle, and 20 degrees for getting there. Two wrists in fifty take 2 more.
    for (const [what, far, needs] of [['weapon', turned(a.w, b.w), Math.max(blow, turned(p.w, q.w))], ...([10, 11] as const).map((h, i) => [i ? 'left hand' : 'right hand', turned(a.b[h], b.b[h]), Math.max(w ? 0 : blow, turned(hand(x, i ? 61 : 57), hand(y, i ? 61 : 57)), turned(p.b[h], q.b[h]))] as const)] as [string, number, number][]) assert.ok(far <= needs + 22.5, `${ids[w]} turns his ${what} by ${far.toFixed(0)} degrees at ${t}, not ${needs.toFixed(0)}`);
  }
  // A foot that is down stays where it is, as far as the battle's own steps let it.
  for (const [w, to] of [[0, 60], [1, 0]] as const) for (const i of [14, 15]) { let slid = 0; for (let t = -15; t <= to; t++) { const a = film.get(d + t - 1)![w], b = film.get(d + t)![w], [p, q, u, o] = [a, b, plain.get(d + t - 1)![w], plain.get(d + t)![w]].map(m => ball(m, i)); if (a.taken && b.taken && Math.max(p.y, q.y) < .028) slid += Math.max(0, Math.hypot(p.x - q.x, p.z - q.z) - Math.hypot(u.x - o.x, u.z - o.z)); } assert.ok(slid < .03, `${ids[w]} slides ${(slid * 100).toFixed(1)} cm`); }
  // The battle comes in three ticks at a time, 18 ahead of the picture.
  const live: Recording = { ...r, frames: [], events: [], wounds: [] }, seen = await look(live, ids, ticks, false, t => Object.assign(live, (({ frames, events, wounds }) => ({ frames, events, wounds }))(upTo(r, Math.floor((t + 18) / 3) * 3))));
  for (let t = -9; t <= 4; t++) for (const w of [0, 1]) assert.ok(apart(seen.get(d + t)![w], film.get(d + t)![w]) < 1e-6, `${ids[w]} is elsewhere at ${t} for one who watches live`);
});
// An axe that points right away from the sword, one that is only reached by its head, and one who is cowering, whose hand went over by 74 degrees as he died and who then came down on his axe.
for (const [name, groups, seed, dead, d] of [['an axe that points away', MIX, 9579, 'axeman-11', 945], ['an axe out of reach', MIX, 11498, 'axeman-9', 870], ['a hand along the haft', AXES, 9781, 'axeman-7', 741]] as const) test(`${name}: the sword meets it, it misses the knight, it turns with the hand and lies clear of the body`, async () => {
  const r = yard(seed, groups, d + 120), ix = indexOf(r), knight = ix.wounds.get(dead)!.findLast(w => w.last)!.by, film = await look(r, [knight, dead], Array.from({ length: 131 }, (_, i) => d - 20 + i)), haft = (m: Seen) => [at(m.w, 0, 0, -.2), at(m.w, 0, 0, .84)] as const, all = (m: Seen, low: number) => [trunk(m), ...limbs(m, [2, 6], -.255), ...limbs(m, [4, 8], low)], cm = (n: number) => `${(n * 100).toFixed(0)} cm`;
  headFlies(film, d); sweeps(film, d); const [k, v] = film.get(d + BEAT)!, touch = near(at(k.w, .03, 0, .1), at(k.w, .03, 0, 1.05), ...haft(v)); assert.ok(touch < .06, `the edge of the sword is ${cm(touch)} from the axe`);
  for (let t = -9; t <= 60; t++) { const [k, v] = film.get(d + t)!, axe = Math.min(...all(k, -.33).map(([a, b]) => near(...haft(v), a, b))); assert.ok(axe > .2, `the axe is ${cm(axe)} from him at ${t}`); }
  for (let t = -6; t <= 0; t++) { const far = turned(film.get(d + t - 1)![1].b[10], film.get(d + t)![1].b[10]); assert.ok(far < 45, `his hand turns by ${far.toFixed(0)} degrees in the tick at ${t}`); }
  const end = film.get(d + 110)![1], rest = Math.min(...all(end, -.33).map(([a, b]) => near(...haft(end), a, b))); assert.ok(rest > .1, `the axe lies ${cm(rest)} from the middle of a limb`);
});
// The three in 50 where his rear leg, which comes round in front of him after the cut, went through the legs that fold up there: 5, 7 and 8 cm from bone to bone.
for (const [groups, seed, dead, d] of [[MIX, 11498, 'axeman-5', 502], [MIX, 9579, 'axeman-11', 945], [AXES, 12003, 'axeman-12', 576]] as const) test(`${dead} of ${seed}: the knight steps clear of the falling body, which bleeds from the neck as it is drawn and gives off dust only where it lands`, async () => {
  const r = yard(seed, groups, d + 90), ix = indexOf(r), knight = ix.wounds.get(dead)!.findLast(w => w.last)!.by, film = await look(r, [knight, dead], Array.from({ length: 101 }, (_, i) => d - 20 + i)), slot = ix.slot.get(dead)!; sweeps(film, d);
  for (let t = 2; t <= 24; t++) { const [k, v] = film.get(d + t)!; if (!k.taken) break; const far = Math.min(...limbs(k, [4, 8], -.36).flatMap(([a, b]) => [trunk(v), ...limbs(v, [4, 8], -.36)].map(([c, e]) => near(a, b, c, e)))); assert.ok(far > .14, `a leg of his is ${(far * 100).toFixed(0)} cm from the body at ${t}`); }
  const fresh: number[][] = [], puffs: number[] = []; let t = 0; const fx = Object.assign(Object.create(Particles.prototype), { density: 1, gore: true, buf: new Float32Array(16), put() { }, sparks() { }, chips(p: number[], s: number, _k: number, _n: number, c: unknown) { if (c === cBLOOD && s >= 0 && s < .5 / 60) fresh.push([t, ...p]); }, dust(_p: number[], s: number) { if (s >= 0 && s < .04) puffs.push(t); } }) as { spurts(r: Recording, t: number): void; acted(r: Recording, t: { tick: number; slot: number }): boolean };
  const lands = KNOCKS.get(r)!.find(n => n.name === 'thud' && n.tick > d && n.tick < d + 60)!.tick - d; for (t = 1; t <= 60; t++) fx.spurts(r, d + t);
  assert.ok(fx.acted(r, { tick: d + 1, slot }) && !fx.acted(r, { tick: d - 1, slot })); assert.ok(puffs.includes(lands), `no dust at ${lands}: ${puffs}`);
  // At every beat of his heart some of it leaves the very neck that is drawn, on its way down as well; the head drips too, further off.
  const off = (n: number) => fresh.filter(p => p[0] === n).map(p => V().fromArray(p, 1).distanceTo(at(film.get(d + n)![1].b[0], 0, .62, 0))); for (const n of [6, 9, 18, 21, 31, 34]) assert.ok(Math.min(9, ...off(n)) < .1, `at ${n} the nearest blood is ${off(n)} from the neck`); assert.ok(!fresh.some(([n]) => n > 6 && off(n).some(far => far > .1 && far < .5)), 'and none hangs where the neck was');
});
test('the axe goes over slowly and then faster, the axeman moves until the blade is there, and the sword goes round him in one arc that dies away', () => {
  const p = pairUp(...DRAWN[0])!, by = (pose: typeof knightPose, t: number) => { const [a, b] = [pose(t - 1, p), pose(t, p)]; return { turns: turned(a.weapon, b.weapon), goes: Math.max(...Array.from({ length: 9 }, (_, i) => joint(a, i).distanceTo(joint(b, i)))) }; };
  const axe = [-7, -5, -3, 0].map(t => by(victimPose, t).turns); assert.ok(axe[0] < 9 && axe.every((x, i) => !i || x > axe[i - 1]), `the axe turns by ${axe.map(x => x.toFixed(0))}`);
  for (let t = -7; t <= 0; t++) assert.ok(by(victimPose, t).goes > .03, `he stands still at ${t}`);
  const arc = Array.from({ length: 20 }, (_, i) => by(knightPose, i + 1).turns); assert.ok(Math.max(...arc) < 19, `the sword turns by ${arc.map(x => x.toFixed(0))}`); assert.ok(arc[12] < arc[8] && arc[16] < arc[12] && arc[19] < 5, `it stops dead: ${arc.map(x => x.toFixed(0))}`);
  const [r, l] = [11, 14].map(i => joint(knightPose(19, p), i)); assert.ok(Math.hypot(r.x - l.x, r.z - l.z) > .35, 'his feet are close together as he ends it');
});
test('the blood comes as the head parts and not before, in separate streaks with depth that fly on along the blade and fall', () => {
  const at = (t: number, reduced = false) => { const drops: number[][] = []; (Object.assign(Object.create(Particles.prototype), { reduced, put: (_k: number, ...a: number[]) => drops.push(a) }) as any).sprays([0, 0, 0], t / 60, 90, .4); return drops; }, way = [Math.sin(.4), Math.cos(.4)];
  const along = (d: number[]) => d[0] * way[0] + d[2] * way[1], off = (d: number[]) => d[0] * way[1] - d[2] * way[0], wide = (d: number[][], n: (a: number[]) => number) => { const v = d.map(n).sort((a, b) => a - b); return v[Math.floor(v.length * .95)] - v[Math.floor(v.length * .05)]; }, far = (d: number[][]) => Math.max(0, ...d.map(along));
  assert.ok(at(0).length < 10 && far(at(0)) < .1, `${at(0).length} drops on the cut already, as far as ${far(at(0))}`); const [one, three, burst, late] = [1, 3, 6, 18].map(t => at(t)); assert.ok(one.length > 8 && three.length > 2 * one.length && at(3, true).length < three.length / 2, `${[one, three].map(d => d.length)} drops after it`);
  // Neither a card nor a ball: as deep and high as it is, most of it goes on with the blade, and from the side there is air between the streaks.
  assert.ok(far(three) > .2 && burst.filter(d => along(d) > 0).length > .9 * burst.length, 'it does not go with the blade'); assert.ok(wide(burst, off) > .2 && wide(burst, d => d[1]) > .15, `it is flat: ${wide(burst, off)} deep and ${wide(burst, d => d[1])} high`);
  const rays = new Set(burst.map(d => Math.round(Math.atan2(off(d), along(d)) / R / 4))); assert.ok(rays.size > 7, `all of it goes in ${rays.size} directions`); assert.ok(new Set(burst.map(d => d[4])).size > 2 && wide(burst, d => d[3]) > .01, 'all drops are alike');
  assert.ok(late.length > 10 && late.reduce((n, d) => n + d[10], 0) < 0, 'it hangs in the air'); assert.equal(at(60).length, 0);
  // A thin line all round the neck as the edge is in it, gone as the head is off, and then more and more, most of all three or four ticks on.
  const area = (d: number[][]) => d.reduce((n, a) => n + a[3] * (a[3] + a[12]) * a[5], 0), ring = at(0), sides = new Set(ring.map(d => Math.floor(Math.atan2(d[0], d[2]) / (Math.PI / 2)))), all = Array.from({ length: 13 }, (_, t) => area(at(t))), most = all.indexOf(Math.max(...all));
  assert.ok(ring.length > 6 && sides.size === 4 && ring.every(d => Math.abs(d[1]) < .01 && d[3] < .012), `${ring.length} drops on ${sides.size} sides of the neck at the cut`); assert.ok(most >= 3 && most <= 5, `there is most of it at ${most}`);
});
test('only sparks grow with the distance, a flame says something else in the same place', () => { assert.match(readFileSync(new URL('../src/game/view/particles.ts', import.meta.url), 'utf8'), /iT\.x > 2\.5 && iT\.x < 3\.5 \? iT\.y : 0\.0/); });
/** How high the iron is above the neck a tick before the cut, in every kill below. */
const LOWS: number[] = [];
// Real ones, of every kind there is: from the front and the side, upright and crouching, near and far, and those that were the worst at something.
for (const [groups, seed, dead, d] of REAL) test(`${dead} of ${seed} at ${d}: the blade sticks and breaks through, the axe goes out with his arm and away from the knight, the head falls, and the knight stands`, async () => {
  const r = groups ? yard(seed, groups, d + 90) : battle('duel-yard', d + 90, seed), knight = indexOf(r).wounds.get(dead)!.findLast(w => w.last)!.by, film = await look(r, [knight, dead], Array.from({ length: 101 }, (_, i) => d - 20 + i)), of = (t: number) => film.get(d + t)!, sword = (t: number) => turned(of(t - 1)[0].w, of(t)[0].w), axe = (t: number) => turned(of(t - 1)[1].w, of(t)[1].w);
  LOWS.push(at(of(-1)[1].w, 0, 0, .75).y - at(of(-1)[1].b[1]).y);
  assert.ok(sword(0) > 12 && sword(1) < 8 && sword(2) < 9 && Math.max(...[3, 4, 5, 6].map(sword)) > 2 * sword(1), `the sword turns by ${[0, 1, 2, 3, 4, 5, 6].map(t => sword(t).toFixed(0))}`);
  // Parry, stagger, cut: they come at each other, sink and stand still with both weapons, and then all of it moves again.
  const goes = (t: number) => [0, 1].map(w => apart(of(t - 1)[w], of(t)[w]) * 100), low = (t: number, w: number) => at(of(t)[w].b[18]).y;
  assert.ok(Math.max(...goes(MEET), sword(MEET), axe(MEET), sword(MEET - 1)) < 1.5, `they do not stand on each other: ${[...goes(MEET), sword(MEET), axe(MEET), sword(MEET - 1)].map(x => x.toFixed(1))}`); assert.ok(Math.min(...goes(BEAT), ...goes(MEET + 1)) > 7, `it is no stop if they were slow anyway: ${[...goes(BEAT), ...goes(MEET + 1)].map(x => x.toFixed(1))}`);
  const sunk = [0, 1].map(w => (low(BEAT, w) - low(MEET, w)) * 100); assert.ok(Math.max(...sunk) > 1, `they sink ${sunk.map(x => x.toFixed(1))} cm under the shock`); // one who is on his haunches already cannot
  // It never whips round, stays off his head, back and legs, and is let go of once.
  const turns = Array.from({ length: 11 }, (_, i) => axe(i - 7)); assert.ok(Math.max(...turns) < 21 && turns.reduce((a, b) => a + b) < 165, `the axe turns by ${turns.map(x => x.toFixed(0))}`);
  for (let t = -4; t <= 3; t++) { const [, v] = of(t), haft = [at(v.w, 0, 0, .1), at(v.w, 0, 0, .84)] as const, own = Math.min(...[trunk(v), ...limbs(v, [4, 8], -.36), ...t < 0 ? [[at(v.b[1], 0, .02), at(v.b[1], 0, .16)]] : []].map(([a, b]) => near(...haft, a, b))); assert.ok(own > .15, `the axe is ${(own * 100).toFixed(0)} cm from his own body at ${t}`); }
  const grip = (t: number) => at(of(t)[1].w, 0, 0, -.16).distanceTo(at(of(t)[1].b[3], ...HAND)); assert.ok(grip(3) < .03 && grip(8) > .1, `his hand is ${grip(3).toFixed(2)} and ${grip(8).toFixed(2)} m from the haft`);
  // As thick as they are, neither haft nor iron comes near the one who strikes, and from the third tick before the cut the iron points away from him: across him it reads as going through him, however clear it is.
  for (let t = -7; t <= 12; t++) { const [k, v] = of(t), K = V().setFromMatrixScale(k.b[18]).x, on = (y: number, z: number) => at(v.w, 0, y, z), axe = [[on(0, -.23), on(0, .84), .022], [on(0, .7), on(-.26, .57), .015], [on(0, .7), on(-.26, .85), .015], [on(-.26, .57), on(-.26, .85), .012]] as const, his = [[at(k.b[18]), at(k.b[18], 0, .12), .15], [at(k.b[0], 0, .15), at(k.b[0], 0, .46), .15], [at(k.b[1], 0, .06), at(k.b[1], 0, .16), .115], ...limbs(k, [2, 6], -.255).map(l => [...l, .065]), ...limbs(k, [4, 8], -.4).map(l => [...l, .085])] as [Vector3, Vector3, number][];
    if (!k.taken) break; const room = Math.min(...axe.flatMap(([a, b, thick]) => his.map(([c, d, r]) => near(a, b, c, d) - (thick + r) * K))); assert.ok(room > (t < -5 ? .06 : .2), `the axe is ${(room * 100).toFixed(1)} cm from the skin of the knight at ${t}`);
    if (t >= -3 && t <= 3) { const out = on(0, .75).sub(on(0, -.16)).setY(0), to = at(k.b[18]).sub(at(v.b[18])).setY(0), away = out.angleTo(to) / R; assert.ok(away > 90, `the iron points ${away.toFixed(0)} degrees from the knight at ${t}`); } }
  // The blow sends him a step back on a foot he lifts, and both stand as the blade comes.
  const lifted = [14, 15].map(i => { const y = Array.from({ length: 9 }, (_, n) => ball(of(n - 8)[1], i).y); return Math.max(...y) - Math.min(y[0], y[8]); }), back = [14, 15].map(i => ball(of(-8)[1], i).setY(0).distanceTo(ball(of(-1)[1], i).setY(0))); assert.ok(Math.max(...lifted) > .04 && Math.max(...back) > .1, `he lifts a foot ${Math.max(...lifted).toFixed(2)} and sets it ${Math.max(...back).toFixed(2)} back`);
  // The head is shoved up a little and then falls, faster and faster, and turns over slowly.
  const high = (t: number) => at(of(t)[1].loose![1], 0, .12 /* its middle */).y, lift = Math.max(...[1, 2, 3, 4, 5, 6].map(high)) - high(0); assert.ok(lift < .06 && high(8) < high(4) - .02 && high(16) < high(8) - .2, `the head goes ${[0, 2, 4, 8, 12, 16].map(t => (high(t) - high(0)).toFixed(2))}`);
  // Under the same weight as all else, on the ground with the body or before it, up from there once, and then it lies.
  let hit = 12; while (high(hit + 1) < high(hit)) hit++; const thud = KNOCKS.get(r)!.find(k => k.name === 'thud' && k.tick > d)!.tick - d, pull = (high(20) - 2 * high(14) + high(8)) / 36 * 3600; assert.ok(pull < -8.8 && pull > -11.8, `it falls at ${pull.toFixed(1)}`); assert.ok(hit <= thud + 1, `the head is down at ${hit}, his shoulder at ${thud}`);
  const up = Array.from({ length: 30 }, (_, i) => high(hit + 1 + i)); assert.ok(Math.max(...up) - high(hit) > .03 && Math.max(...up) - high(hit) < .2, `it bounces by ${(Math.max(...up) - high(hit)).toFixed(2)}`); for (let t = 62; t <= 78; t++) assert.ok(at(of(t)[1].loose![1], 0, .1).distanceTo(at(of(t - 1)[1].loose![1], 0, .1)) < .003, `the head still rolls at ${t}`);
  for (let t = 1; t <= 60; t++) { const by = turned(of(t - 1)[1].loose![1], of(t)[1].loose![1]); assert.ok(by < 16, `the head turns by ${by.toFixed(0)} degrees at ${t}`); }
  // The edge takes the head along at once and there is a gap a tick later. It never sits on that neck again and ends on its side.
  const seat = (t: number) => at(of(t)[1].loose![1]).y - at(of(t)[1].b[0], 0, .6).y, up1 = (t: number) => at(of(t)[1].loose![1], 0, 1).sub(at(of(t)[1].loose![1])).normalize().y; assert.ok(seat(1) - seat(0) > .015, `${((seat(1) - seat(0)) * 100).toFixed(1)} cm of gap a tick after the cut`);
  for (let t = 26; t <= 78; t++) assert.ok(up1(t) < .6, `the head stands on its neck at ${t}`); assert.ok(Math.abs(up1(78)) < .5, `it ends ${(Math.asin(up1(78)) / R).toFixed(0)} degrees from lying`);
  // And the axe is clear of the arm that let go of it.
  for (let t = 4; t <= 12; t++) { const v = of(t)[1], arm = near(at(v.w, 0, 0, -.23), at(v.w, 0, 0, .84), at(v.b[2]), at(v.b[3])); assert.ok(arm > .08, `the haft is ${(arm * 100).toFixed(1)} cm from the middle of his arm at ${t}`); }
  // One boot at a time leaves the ground, also when somebody else comes at him and he has to run from here.
  for (let t = 1; t <= 15; t++) { const [k] = of(t); const y = [14, 15].map(i => ball(k, i).y).sort((a, b) => a - b); assert.ok(y[0] - Math.min(...[14, 15].map(i => ball(of(0)[0], i).y)) < .045, `he hops at ${t}`); }
});
test('the axe is below the neck before the blade gets there, or it hides that; only one who crouches holds it higher', () => { LOWS.sort((a, b) => a - b); assert.ok(LOWS.length === REAL.length && LOWS[LOWS.length >> 1] < 0 && LOWS.at(-1)! < .2, `the iron is ${LOWS.map(y => (y * 100).toFixed(0))} cm above it`); });
// Those whose own axe went through the face or the chest as it was knocked aside.
for (const [groups, seed, dead, d] of [[MIX, 11498, 'axeman-5', 502], [MIX, 11498, 'axeman-9', 870], [MIX, 11700, 'axeman-11', 1058], [undefined, 8771, 'axeman-1', 551], [MIX, 9478, 'axeman-8', 880], [MIX, 10791, 'axeman-9', 926]] as const) test(`${dead} of ${seed} at ${d}: his axe goes past his face, out of his hand and to the ground in one, and his hips are heard before his shoulder`, async () => {
  const r = groups ? yard(seed, groups, d + 90) : battle('duel-yard', d + 90, seed), knight = indexOf(r).wounds.get(dead)!.findLast(w => w.last)!.by, film = await look(r, [knight, dead], Array.from({ length: 61 }, (_, i) => d - 20 + i)), of = (t: number) => film.get(d + t)!;
  for (let t = -9; t < 0; t++) { const [k, v] = of(t), haft = [at(v.w, 0, 0, -.2), at(v.w, 0, 0, .84)] as const, gap = (a: Vector3, b: Vector3) => near(...haft, a, b), own = Math.min(gap(at(v.b[1], 0, .02), at(v.b[1], 0, .16)), gap(...trunk(v) as [Vector3, Vector3])), his = Math.min(...[trunk(k), ...limbs(k, [2, 6], -.255)].map(([a, b]) => gap(a, b))); assert.ok(own > .065, `the haft is ${(own * 100).toFixed(1)} cm from the middle of him at ${t}`); assert.ok(his > .2, `and ${(his * 100).toFixed(0)} cm from the knight`); }
  // The iron goes on at the speed it had as his hand opens, until the ground takes it.
  const iron = (t: number) => at(of(t)[1].w, 0, 0, .75), goes = (t: number) => iron(t).sub(iron(t - 1)); for (let t = 1; t <= 4; t++) { const jerk = goes(t).distanceTo(goes(t - 1)); assert.ok(jerk < .2, `the axe jerks by ${(jerk * 100).toFixed(0)} cm a tick at ${t}`); }
  const heard = (n: string) => KNOCKS.get(r)!.filter(k => k.name === n && k.tick > d && k.tick < d + 40).map(k => k.tick); assert.deepEqual(heard('hips'), [heard('thud')[0] - HIPS_FIRST]); const vol = KNOCKS.get(r)!.find(k => k.name === 'hips')!.vol; assert.equal(goreCues(r, heard('hips')[0] - 1, heard('hips')[0]).filter(c => c.name === 'thud' && Math.abs(c.vol - vol) < .01 /* his head may land on that very tick, more softly */).length, 1);
});
test('after the cut he never stands still nor changes gear: he sinks after the sword, a foot catches up, and he ends breathing', () => {
  for (const [n, [k, v]] of placings.entries()) { const p = pairUp(k, v); if (!p) continue; const all = Array.from({ length: 130 }, (_, t) => knightPose(t, p)), go = (t: number, of: (q: Posed) => Vector3) => of(all[t]).distanceTo(of(all[t - 1])) * 100, tip = (q: Posed) => on(q, 1), neck = (q: Posed) => neckOf(q);
    for (let t = 14; t <= 80; t++) assert.ok(go(t, tip) > .8, `${n}: the point of the sword stands still at ${t}`); for (let t = 16; t <= 80; t++) assert.ok(Math.abs(go(t, tip) - go(t - 1, tip)) < 3.5, `${n}: the point goes from ${go(t - 1, tip).toFixed(1)} to ${go(t, tip).toFixed(1)} cm a tick at ${t}`);
    for (let t = 20; t <= 80; t++) assert.ok(go(t, neck) < 7, `${n}: he jerks by ${go(t, neck).toFixed(1)} cm at ${t}`); const y = all.slice(90).map(q => neck(q).y); assert.ok(Math.max(...y) - Math.min(...y) > .01, `${n}: he does not breathe`);
    // One curve: the sword is never close to standing before he has it back, and his hands and hips go on with it, but for a moment as he turns.
    const slow = (of: (q: Posed) => Vector3, least: number) => { let most = 0, now = 0; for (let t = 5; t <= 60; t++) most = Math.max(most, now = go(t, of) < least ? now + 1 : 0); return most; }, still = [slow(tip, 4), slow(q => on(q, 0), 1), slow(q => joint(q, 0), .5)]; assert.ok(Math.max(...still) <= 4, `${n}: the point, the hands and the hips hardly move for ${still} ticks`); }
});
test('he cuts through with long arms and a straight wrist, and comes back through a low guard', () => {
  const mid = (t: number) => { const of = ARCS.flatMap(a => a.get(t) ?? []); return [0, 1, 2, 3].map(i => { const v = of.filter((_, n) => n % 4 === i).sort((a, b) => a - b); return v[v.length >> 1]; }); }, says = (t: number) => `at ${t}: ${mid(t).map(x => x.toFixed(2))}`; assert.ok(ARCS.length >= 15);
  for (let t = 3; t <= 18; t++) { const [right, bend, left] = mid(t); assert.ok(right > .5 && left > .4 && (t < 10 || bend < 40), says(t)); }
  // The left wrist bends more, for the hands lie one behind the other on the grip. Later many are on their way to the next foe already.
  for (let t = 19; t <= 34; t++) { const [right, bend, left] = mid(t); assert.ok(right > .25 && left > .2 && bend < 60, says(t)); }
  for (const a of ARCS) for (let t = 3; t <= 8; t++) { const [right, , left] = a.get(t)!; assert.ok(right > .4 && left > .25, `one of them at ${t}: ${right.toFixed(2)} and ${left.toFixed(2)}`); }
});

// How the two stand as it begins once hung on the picture that asked: he breathed by its clock, and the axe that rolls away made 4 cm of that.
// The haft pressed in on him went 7, 5 and 7 cm through his chest or his face, for as long as the sword leaned on it, the iron touched the head on its way down, and one who had to leave slid 4 cm over the ground as he set his foot down.
for (const [groups, seed, dead, d] of [[MIX, 9478, 'axeman-8', 880], [MIX, 11498, 'axeman-9', 870], [MIX, 11700, 'axeman-11', 1058], [undefined, 8771, 'axeman-1', 551], [MIX, 11195, 'axeman-10', 900]] as const) test(`${dead} of ${seed}: he bends back from his own axe, that never touches his head again, and each part of him is heard as it lands`, async () => {
  const r = groups ? yard(seed, groups as unknown as unknown[], d + 130) : battle('duel-yard', d + 130, seed), ix = indexOf(r), knight = ix.wounds.get(dead)!.findLast(w => w.last)!.by, film = await look(r, [knight, dead], Array.from({ length: 141 }, (_, i) => d - 20 + i)), cm = (n: number) => `${(n * 100).toFixed(1)} cm`, haft = (m: Seen) => [at(m.w, 0, 0, -.23), at(m.w, 0, 0, .84)] as const;
  for (let t = -9; t <= 0; t++) { const v = film.get(d + t)![1], face = near(at(v.b[1], 0, .06), at(v.b[1], 0, .16), ...haft(v)), chest = near(at(v.b[0], 0, .15), at(v.b[0], 0, .46), ...haft(v)), at0 = [3, 7].map(i => at(v.b[i], ...HAND).distanceTo(at(v.w, 0, 0, i === 3 ? -.16 : .1))); assert.ok(face > .135 && chest > .17, `the haft is ${cm(face)} from the middle of his head and ${cm(chest)} from that of his chest at ${t}`); assert.ok(at0[0] < .03, `his hand is ${cm(at0[0])} off it at ${t}`); }
  for (let t = 1; t <= 120; t++) { const v = film.get(d + t)![1], h = at(v.loose![1], 0, .1), iron = near(at(v.w, 0, 0, .7), at(v.w, 0, -.26, .71), h, h), wood = near(h, h, ...haft(v)); assert.ok(Math.min(iron, wood) > .28, `the axe is ${cm(Math.min(iron, wood))} from the middle of his head at ${t}`); }
  for (const i of [14, 15]) for (let t = 4; t <= 60; t++) { const [a, b] = [film.get(d + t - 1)![0], film.get(d + t)![0]], [p, q] = [a, b].map(m => ball(m, i)); if (a.taken && b.taken && Math.max(p.y, q.y) < .03) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < .015, `a foot of the knight slides ${cm(Math.hypot(p.x - q.x, p.z - q.z))} at ${t}`); }
  // Knees, hips, shoulder, chest and hand: every one on the tick that part is down on the grass, and none of them twice.
  const heard = KNOCKS.get(r)!.filter(k => k.tick > d && k.tick < d + 60), all = heard.sort((a, b) => a.tick - b.tick).map(k => k.name), names = all.filter(n => n !== 'iron' && n !== 'swing'), when = (n: string) => heard.find(k => k.name === n)!.tick; assert.deepEqual(names, ['knees', 'hips', 'thud', 'chest', 'hand'].filter(n => n !== 'hips' || names.includes('hips'))); for (const n of ['swing', 'iron']) assert.equal(all.filter(a => a === n).length, 1, `${n}: the trail of the blade and his axe striking the ground, each once`);
  const breast = (t: number) => at(film.get(t)![1].b[0], 0, .3).y, low = Math.min(...Array.from({ length: 30 }, (_, i) => breast(d + 20 + i))), slap = when('chest'); assert.ok(breast(slap) - low < .03 && breast(slap - 4) - low > .05, `his chest is ${cm(breast(slap) - low)} over the ground as it is heard, and ${cm(breast(slap - 4) - low)} just before`);
  const thud = fateAt(r, dead, d + 60)!.cues.find(c => c[1] === 'thud' && c[2] === .34)![0]; assert.ok(thud <= slap, `his head lands at ${thud - d}, after his chest at ${slap - d}`);
});
/** How far from the middle of him the axe ends, in every kill below. */
const AWAY: number[] = [];
// The light after the sword hung loose behind it as a bar and lay over the head, the pool was a pale patch on the grass, and head and axe flew out of the picture.
for (const [name, make, dead, d] of [['staged', () => staged(6), 'axeman-6', 180], ...REAL.map(([groups, seed, dead, d]) => [`${dead} of ${seed}`, () => groups ? yard(seed, groups, d + 125) : battle('duel-yard', d + 125, seed), dead, d])] as [string, () => Recording, string, number][]) test(`${name}: the light stays on the blade and behind the head, one dark pool grows from the neck, and head and axe stay near`, async () => {
  const r = make(), knight = indexOf(r).wounds.get(dead)!.findLast(w => w.last)!.by, seen = new Map<number, number[][]>(); let now = 0;
  const fx = Object.assign(Object.create(Particles.prototype), { density: 1, gore: true, buf: new Float32Array(16), trails: new WeakMap(), tone: new Color(), losses() { }, dust() { }, chips() { }, sparks() { }, put(kind: number, x: number, y: number, z: number, size: number, c: Color, alpha: number, _glow = 0, rot = 0) { seen.get(now)!.push([kind, x, y, z, size, c.r, c.g, alpha, rot]); } }) as { blood(r: Recording, t: number): void };
  const film = await look(r, [knight, dead], Array.from({ length: 130 }, (_, i) => d - 8 + i), false, t => { now = t - 1; seen.set(now, []); fx.blood(r, now); /* the picture before this one */ }), of = (t: number) => film.get(d + t)!, neck = (t: number) => at(of(t)[1].b[0], 0, .55), head = (t: number) => at(of(t)[1].loose![1], 0, .1);
  const drawn = (t: number, kind: number) => seen.get(d + t)!.filter(a => a[0] === kind).map(a => ({ p: V(a[1], a[2], a[3]), size: a[4], r: a[5], g: a[6], alpha: a[7], far: a[8] })), light = (t: number) => drawn(t, 3).filter(a => a.g > .5 && a.p.distanceTo(at(of(0)[1].b[0], 0, .6)) < 2);
  for (let t = -3; t <= 3; t++) { const all = light(t); if (t !== 1 /* it all but sticks there */) assert.ok(all.length > 20, `${all.length} of the light at ${t}`);
    for (const { p, far } of all) { let off = Infinity; for (let n = 0; n <= 24; n++) { const u = t - n / 8, a = Math.floor(u), e = [.4, 1.02].map(z => at(of(a)[0].w, .042, 0, z).lerp(at(of(Math.min(t, a + 1))[0].w, .042, 0, z), u - a)); off = Math.min(off, near(p, p, e[0], e[1])); } assert.ok(off < .1, `light ${(off * 100).toFixed(0)} cm from where the edge has been at ${t}`); if (t > 0) assert.ok(-.18 * far > p.distanceTo(head(t)) + .1, `it can lie over the head at ${t}`); } }
  for (const t of [4, 5]) for (const { p, far } of light(t)) assert.ok(-.18 * far > p.distanceTo(head(t)), `it can lie over the head at ${t}`); for (let t = 6; t < 20; t++) assert.equal(light(t).length, 0, `light at ${t}`);
  // From far off it is one thin line that runs out at both ends, and what is wide close by is not drawn there at all.
  assert.match(readFileSync(new URL('../src/game/view/particles.ts', import.meta.url), 'utf8'), /far < -9\.0 \? off \* [^:]+ : far < 0\.0 \? 1\.0 - off :/);
  for (let t = -2; t <= 5; t++) { const line = light(t).filter(a => a.far < -9), wide = line.map(a => a.size), most = Math.max(...wide), long = Math.max(...line.map(a => a.p.distanceTo(line[0].p))); assert.ok(line.length > 7 && most < .05 && wide[0] < .5 * most && wide.at(-1)! < .5 * most, `the line is ${wide.map(x => (x * 100).toFixed(1))} cm wide at ${t}`); if (t === 0) assert.ok(long > .6, `and ${long.toFixed(2)} m long`); }
  const pool = (t: number) => { const all = drawn(t, 5).filter(a => a.size > .06 && Math.hypot(a.p.x - neck(t).x, a.p.z - neck(t).z) < .25), size = Math.max(0, ...all.map(a => a.size)), its = all.filter(a => a.size === size); return { size, thick: 1 - its.reduce((n, a) => n * (1 - .75 * a.alpha), 1), r: its[0]?.r }; }, pools = [42, 60, 100].map(pool);
  assert.ok(pools[0].size < pools[1].size && pools[1].size < pools[2].size && pools[2].size > .4, `the pool is ${pools.map(p => p.size.toFixed(2))}`); assert.ok(pools[2].thick > .85 && pools[2].r < .6 * cBLOOD[0].r, `it is pale: ${pools[2].thick.toFixed(2)} thick, ${(pools[2].r / cBLOOD[0].r).toFixed(2)} as bright as blood`);
  const flat = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z), way = flat(head(100), head(0)), axe = flat(at(of(100)[1].w, 0, 0, .54), at(of(100)[1].b[0], 0, .1)); assert.ok(way > 1.4 && way < 2.1, `the head lies ${way.toFixed(2)} m off`); assert.ok(axe < 1.85, `the axe lies ${axe.toFixed(2)} m off`); AWAY.push(axe);
});
test('on the whole the axe comes to rest an arm away from him, not off by itself', () => { const mean = AWAY.reduce((a, b) => a + b, 0) / AWAY.length; assert.ok(AWAY.length > 10 && mean < 1.3, `${mean.toFixed(2)} m off: ${AWAY.map(a => a.toFixed(2))}`); });
test('the axe he drops goes the same way for one who jumps to it', async () => {
  const d = 907, r = yard(9175, MIX, d + 60), ids = ['knight-02', 'axeman-11'], film = await look(r, ids, Array.from({ length: 101 }, (_, i) => d - 60 + i));
  for (const t of [-5, 12, 33]) { const [p, q] = [film, await look({ ...r }, ids, [d + t])].map(f => f.get(d + t)![1]), far = Math.max(...[-.2, .8].map(z => at(p.w, 0, 0, z).distanceTo(at(q.w, 0, 0, z)))); assert.ok(p.taken && far < .001, `it is ${(far * 100).toFixed(1)} cm elsewhere at ${t}`); }
});
for (const [name, make, d, ids, after] of [['staged', () => staged(6), 180, ['knight-7', 'axeman-6'], 5], ['in a battle', () => battle('duel-yard', 650, 8771), 551, ['knight-05', 'axeman-1'], 4]] as const) test(`${name}: it is all the same for the one who loses his head if the knight goes down right after`, async () => {
  const r = make(), down = r.events.find(e => e.type === 'down' && e.id === ids[1])!, last = r.wounds!.find(w => w.id === ids[1] && w.last)!, by = (a: { tick: number }, b: { tick: number }) => a.tick - b.tick;
  const dies: Recording = { ...r, events: [...r.events, { ...down, id: ids[0], tick: d + after }].sort(by), wounds: [...r.wounds!, { ...last, id: ids[0], tick: d + after, part: 'body' as const, how: 'bolt' as const, by: '' }].sort(by) }, ticks = Array.from({ length: 71 }, (_, i) => d - 30 + i), film = await look(dies, [...ids], ticks), other = await look(r, [...ids], ticks);
  for (let t = -16; t <= 40; t++) assert.ok(film.get(d + t)![1].taken && apart(film.get(d + t)![1], other.get(d + t)![1]) < 1e-6); assert.ok(film.get(d)![0].taken && !film.get(d + 18)![0].taken);
  // He goes over into his own death as he falls: let go of on the tick he dies, he jumped by 68 cm.
  for (let t = 1; t <= 40; t++) { const far = apart(film.get(d + t - 1)![0], film.get(d + t)![0]); assert.ok(far < .3, `he jumps ${(far * 100).toFixed(0)} cm as he dies, at ${t}`); }
  for (const t of [-9, -4, 0, 2]) assert.ok(apart((await look(upTo(dies, d + t + 18), [...ids], [d + t])).get(d + t)![0], film.get(d + t)![0]) < 1e-6, `live he strikes otherwise at ${t}`);
});
test('a model that comes late changes nobody in the middle of it', async () => {
  const r = staged(6), ids = ['knight-7', 'axeman-6'], ticks = Array.from({ length: 70 }, (_, i) => 150 + i); let t = 0;
  const film = await look(r, ids, ticks, false, now => { t = now; }, m => m && t < 185 ? new Proxy(m, { get: (o, k) => k === 'fine' ? false : typeof o[k] === 'function' ? o[k].bind(o) : o[k], set: (o, k, v) => { o[k] = v; return true; } }) : m);
  for (const t of ticks) assert.ok(film.get(t)!.every(m => !m.taken), `taken over at ${t - 180}`); assert.ok((await look(r, ids, [150, 170])).get(170)!.every(m => m.taken), 'the next time through he has it');
});
