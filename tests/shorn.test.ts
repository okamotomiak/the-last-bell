// What falls when a knight has taken the shield arm off a footman (shorn.ts): the arm, the shield, his sword, his body and his blood, in real battles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Color, Matrix4, Vector3 } from 'three';
import { readFileSync } from 'node:fs';
import { indexOf, newRecording, type Recording } from '../src/game/recording.ts';
import { fateAt, KNOCKS } from '../src/game/view/gore.ts';
import { Particles } from '../src/game/view/particles.ts';
import { SWORD } from '../src/game/view/shorn.ts';
import { Simulation } from '../src/sim/sim.ts';
import { studio } from './gore.lab.ts';
import { RAPIER } from './lab.ts';

const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), at = (m: Matrix4, x = 0, y = 0, z = 0) => V(x, y, z).applyMatrix4(m), RIM = Array.from({ length: 16 }, (_, i) => [.31 * Math.cos(i * Math.PI / 8), .31 * Math.sin(i * Math.PI / 8)]);
const SHIN = -.333, [TRUNK, UPPER, FORE, THIGH, SHINS] = [0, [2, 6], [3, 7], [4, 8], [5, 9]] as const;
/** How far two lines are from each other. */
const apart = (a: Vector3, b: Vector3, c: Vector3, d: Vector3) => { let least = Infinity; const e = d.clone().sub(c), l = e.lengthSq(); for (let i = 0; i <= 16; i++) { const p = a.clone().lerp(b, i / 16), t = Math.max(0, Math.min(1, p.clone().sub(c).dot(e) / l)); least = Math.min(least, p.distanceTo(c.clone().addScaledVector(e, t))); } return least; };
/** The trunk and the legs. */
const limbs = (b: Matrix4[]) => [[at(b[TRUNK]), at(b[THIGH[0]]), .1], [at(b[TRUNK]), at(b[THIGH[1]]), .1], ...[0, 1].flatMap(i => [[at(b[THIGH[i]]), at(b[SHINS[i]]), .07], [at(b[SHINS[i]]), at(b[SHINS[i]], 0, SHIN), .045]])] as [Vector3, Vector3, number][];

/** Five knights against footmen, or against footmen and axemen. */
function fought(seed: number, mixed: boolean): Recording {
  const { bp, scenario } = JSON.parse(readFileSync(new URL('./duel-yard.json', import.meta.url), 'utf8')), units = [-3, -1.5, 0, 1.5, 3].map((x, i) => ({ id: `knight-0${i + 1}`, kind: 'knight', x, y: 0, z: -2 - i % 2, yaw: 0 })), b = { ...bp, seed, units }, sc = { ...scenario, seed, groups: mixed ? [{ t: 0, count: 6, type: 'footman' }, { t: 3, count: 4, type: 'axeman' }, { t: 6, count: 4, type: 'footman' }] : [{ t: 0, count: 12, type: 'footman' }] }, sim = new Simulation(RAPIER, b, sc, {});
  for (let i = 0; i < 800 && !sim.ended; i++) sim.step(); const r = Object.assign(newRecording(1, b, sc), sim.drain()); sim.free(); return r;
}

for (const [seed, who, mixed] of [[10387, 'footman-6', true], [11397, 'footman-3', false], [12306, 'footman-7', true]] as const) test(`${who} of battle ${seed}: his arm, his shield, his sword and he go down and lie apart, and he bleeds where he lost it`, async () => {
  const r = fought(seed, mixed), d = indexOf(r).down.get(who)!, by = r.wounds!.find(w => w.id === who && w.last)!.by; type Seen = { b: Matrix4[]; loose: Matrix4[]; w: Matrix4; s: Matrix4; n: Matrix4[]; taken: boolean };
  const look = async (q: Recording, ticks: number[]) => {
    const s = await studio(q), people = s.people, { draw } = people; let last: any, struck: any;
    people.draw = function (...a: any[]) { const m = this.model(a[0], a[8]), n = m?.n ?? 0, { sword, round } = this.gearing, k = sword.n, h = round.n, taken = !!this.brawl; draw.apply(this, a); if (!this.rehearsing && !this.hidden && a[25] === who) last = { m, n, two: m.n > n + 1, w: [sword, k], s: [round, h], taken }; if (!this.rehearsing && !this.hidden && a[25] === by) struck = [m, n]; };
    const all = ticks.map(t => { s.at(d + t); const { m, n, two, w, s: board, taken } = last, of = ([g, i]: any) => new Matrix4().fromArray(g.mesh.instanceMatrix.array, i * 16); return { b: m.bones(n), loose: two && m.bones(n + 1), w: of(w), s: of(board), n: struck[0].bones(struck[1]), taken } as Seen; }); s.painter.dispose(); return all;
  };
  const film = await look(r, Array.from({ length: 111 }, (_, t) => t)), f = fateAt(r, who, d + 110)!, floor = f.at![1]; assert.ok(film[50].taken, 'this is one of them');
  // The same picture and the same blood for whoever jumps there, and for whoever watches live and knows 18 ticks more.
  for (const t of [2, 12, 22, 40, 70]) for (const [how, q] of [['jumped', { ...r }], ['live', { ...r, frames: r.frames.filter(f => f.tick <= d + t + 18), events: r.events.filter(e => e.tick <= d + t + 18), wounds: r.wounds!.filter(w => w.tick <= d + t + 18) }]] as [string, Recording][]) {
    const [now] = await look(q, [t]), was = film[t]; for (const [what, a, b] of [['body', now.b, was.b], ['arm', now.loose, was.loose], ['sword', [now.w], [was.w]], ['shield', [now.s], [was.s]]] as const) a.forEach((m, i) => assert.ok(at(m).distanceTo(at(b[i])) < 1e-5 && at(m, 0, 0, 1).distanceTo(at(b[i], 0, 0, 1)) < 1e-5, `the ${what} is elsewhere at ${t} for one who ${how}`));
    assert.deepEqual(fateAt(q, who, d + t)!.bleeds!(d + t).drops.filter(o => o.at <= d + t), f.bleeds!(d + 110).drops.filter(o => o.at <= d + t), `other blood at ${t} for one who ${how}`);
  }
  const arm = (t: number) => { const { loose: l } = film[t]; return [at(l[6]), at(l[7]), at(l[11])]; }, cm = (x: number) => (100 * x).toFixed(1) + ' cm';
  // The arm
  for (let t = 9; t <= 110; t++) for (const [p, q, wide] of limbs(film[t].b)) { const [a, b, c] = arm(t), least = Math.min(apart(a, b, p, q), apart(b, c, p, q)) - wide; assert.ok(least > -.02, `the arm is ${cm(-least)} inside him at ${t}`); }
  const c = at(film[110].s), [end, elbow] = arm(110), over = Math.hypot(end.x - c.x, end.z - c.z); assert.ok(over > .36, `the arm does not hang over the rim, its raw end ${cm(over)} from the middle`); assert.ok(end.y - floor < .1 && elbow.y - floor < .16 && end.y < elbow.y, `it stands up, its raw end ${cm(end.y - floor)} and its elbow ${cm(elbow.y - floor)} high`);
  const high = (t: number) => { const [a, b, c] = arm(t); return (a.y + 2 * b.y + c.y) / 4 - floor; }; let hangs = 0; for (let t = 5; t <= 60; t++) if (high(t) > .14 && high(t - 1) - high(t) < .005) hangs++; assert.ok(hangs <= 3, `the arm hangs in the air for ${hangs} ticks`);
  // The strap holds it on the back of the shield: neither its raw end nor its elbow ever goes through the board. It lands, gives at the elbow once and is still, bent no further than an arm bends.
  const side = Math.sign(at(film[1].s.clone().invert().multiply(film[1].loose[11])).z); let fell = 1; while (fell < 60 && Math.min(...arm(fell).map(p => p.y)) - floor > .09) fell++;
  for (let t = 2; t <= 110; t++) for (const [i, p] of arm(t).slice(0, 2).entries()) { const q = p.clone().applyMatrix4(film[t].s.clone().invert()); assert.ok(Math.hypot(q.x, q.y) > .27 || q.z * side > .02, `the ${['raw end', 'elbow'][i]} is through the shield at ${t}`); }
  for (let t = fell + 24; t <= 110; t++) for (const [i, p] of arm(t).entries()) assert.ok(p.distanceTo(arm(t - 1)[i]) < .012, `the arm still creeps at ${t}, down since ${fell}`); { const [a, b, c] = arm(110); assert.ok(a.distanceTo(c) > .7 * (a.distanceTo(b) + b.distanceTo(c)), 'its hand is folded back to its raw end'); }
  // The shield
  assert.ok(at(film[110].s, 0, 0, .1).y < at(film[110].s).y, 'it fell over on its face, away from the arm'); for (let t = 1; t <= 110; t++) { const low = Math.min(...RIM.map(([x, y]) => at(film[t].s, x, y).y)) - floor; assert.ok(low > -.05, `the rim is ${cm(-low)} in the ground at ${t}`); }
  // The blade gives them its own speed, down and out to the side: they drop at once, turning, clear of the knight, and are down for good before he is.
  const middle = (t: number) => at(film[t].s), faces = (t: number) => at(film[t].s, 0, 0, 1).sub(middle(t)).normalize(); assert.ok(middle(0).y - middle(3).y > .12, `the shield has only come down ${cm(middle(0).y - middle(3).y)} by 3`); for (const t of [3, 6, 9]) assert.ok(faces(t).angleTo(faces(t - 3)) > .12, `it does not turn before ${t}`);
  const rim = (t: number) => Math.min(...RIM.map(([x, y]) => at(film[t].s, x, y).y)) - floor; assert.ok(rim(16) < .06, `its rim is still ${cm(rim(16))} up at 16`); for (let t = 16; t <= 110; t++) assert.ok(rim(t) < .1, `it is up again at ${t}`);
  for (let t = 6; t <= 24; t++) for (const [p, q, wide] of limbs(film[t].n)) { const least = Math.min(...[0, 1, 2, 3].map(i => apart(at(film[t].s, ...RIM[i * 2] as [number, number]), at(film[t].s, ...RIM[i * 2 + 8] as [number, number]), p, q)), apart(arm(t)[0], arm(t)[1], p, q)) - wide; assert.ok(least > .03, `they are ${cm(least)} from the knight at ${t}`); }
  // His sword leaves his hand on the shock of it and tumbles down.
  const heft = (t: number) => at(film[t].w, 0, 0, .3), points = (t: number) => at(film[t].w, 0, 0, 1).sub(at(film[t].w)).normalize(); assert.ok(SWORD.holds <= 3, 'he holds on to it'); assert.ok(heft(2).y - heft(10).y > .6, `it has only come down ${cm(heft(2).y - heft(10).y)} by 10`); assert.ok(points(2).angleTo(points(14)) > .8, 'it does not turn');
  for (let t = 1; t <= 110; t++) { const [p, q] = [at(film[t].w, 0, 0, .05), at(film[t].w, 0, 0, .7)]; for (const [i, [a, b, wide]] of limbs(film[t].b).entries()) { const least = apart(p, q, a, b) - wide * .7; assert.ok(least > -.01, `the sword goes ${cm(-least)} through him at ${t}, part ${i}`); } if (t > SWORD.holds + 1) { const far = at(film[t].w, 0, 0, .3).distanceTo(at(film[t - 1].w, 0, 0, .3)); assert.ok(far < .25, `it jumps ${cm(far)} at ${t}`); } }
  // His legs give way under him, and nothing kicks.
  for (let t = 1; t <= 13; t++) for (const i of [0, 1]) { const up = at(film[t].b[SHINS[i]], 0, SHIN).y - floor; assert.ok(up < .33, `his foot is ${cm(up)} up at ${t}`); }
  // The arm leaves him at once, wider and wider.
  const gap = (t: number) => arm(t)[0].distanceTo(at(film[t].b[6])); assert.ok(gap(1) > .08 && gap(2) > .12 && gap(4) > gap(2) + .08, `the raw ends are ${[1, 2, 4].map(t => cm(gap(t)))} apart at 1, 2 and 4`);
  // One motion into the ground: he never comes up again and hardly slackens on the way. Then nothing of him slides on or kicks.
  const chest = (t: number) => at(film[t].b[TRUNK], 0, .3), sinks = (t: number) => chest(t - 1).y - chest(t).y; let lies = 1; while (lies < 60 && chest(lies).y - floor > .25) lies++; assert.ok(lies <= 24, `he is down only at ${lies}`);
  for (let t = 2; t < lies; t++) assert.ok(sinks(t) > Math.max(0, sinks(t - 1) - .015), `his fall slackens at ${t}, from ${cm(sinks(t - 1))} to ${cm(sinks(t))} a tick`);
  const off = Math.hypot(chest(lies).x - chest(110).x, chest(lies).z - chest(110).z); assert.ok(off < .08, `he slides on for ${cm(off)}`); for (let t = lies; t <= 110; t++) for (const i of [0, 1]) { const up = at(film[t].b[SHINS[i]], 0, SHIN).y - floor; assert.ok(up < .2, `his foot is ${cm(up)} up at ${t}, once he is down`); }
  for (let t = lies + 16; t <= 110; t++) assert.ok(chest(t).distanceTo(chest(t - 1)) < .004, `he still moves at ${t}`);

  // Still, soon
  for (let t = 60; t <= 110; t++) for (const [what, p, q] of [['arm', film[t - 1].loose[6], film[t].loose[6]], ['shield', film[t - 1].s, film[t].s], ['sword', film[t - 1].w, film[t].w], ['body', film[t - 1].b[0], film[t].b[0]]] as const) assert.ok(at(p).distanceTo(at(q)) < 1e-3, `the ${what} still moves at ${t}`);
  // What is heard is heard as it strikes: the rim, the arm, the flat of the shield.
  const low = (t: number) => Math.min(...RIM.map(([x, y]) => at(film[t].s, x, y).y)) - floor, knocks = f.cues.filter(c => c[1] === 'knock').map(c => c[0] - d), [first, second] = knocks; assert.equal(knocks.length, 2); assert.ok(low(first) < .045 && low(first - 3) > low(first) + .03, `the shield is heard at ${first}, ${cm(low(first))} up`);
  const tilt = (t: number) => Math.abs(at(film[t].s, 0, 0, 1).sub(at(film[t].s)).normalize().y); assert.ok(tilt(second) > .9 && tilt(second - 4) < tilt(second) - .02, `it claps down at ${second}`); const thud = f.cues.find(c => c[1] === 'thud')![0] - d, down = (t: number) => Math.min(...arm(t).slice(0, 2).map(p => p.y)) - floor; assert.ok(down(thud) < .1 && down(thud - 3) > down(thud) + .02, `the arm is heard at ${thud}, ${cm(down(thud))} up`); assert.ok(KNOCKS.get(r)!.some(k => k.name === 'limb' && k.tick === d + thud), 'and the dust is there then');
  // Blood: every drop leaves the raw end where it is drawn, in weaker and weaker pulses, and marks only what it falls on.
  const { drops, pools } = f.bleeds!(d + 110); assert.ok(drops.length > 60, `${drops.length} drops`); for (const o of drops) { const t = o.at - d, [n, u] = [Math.floor(t), t % 1], near = Math.min(...(['b', 'loose'] as const).map(k => at(film[n][k][6]).lerp(at(film[n + 1][k][6]), u).distanceTo(V(...o.p)))); assert.ok(near < .12, `a drop starts ${cm(near)} from both raw ends at ${t.toFixed(1)}`); assert.ok(o.lands > o.at && Math.abs(o.on[1] - floor) < .3); }
  const pulse = (a: number, b: number) => drops.filter(o => o.at - d >= a && o.at - d < b).length; assert.ok(pulse(0, 9) > pulse(10, 19) && pulse(10, 19) > pulse(20, 30) && pulse(20, 30) > pulse(33, 43) && pulse(20, 30) > 1.3 * pulse(28, 33), `${[pulse(0, 9), pulse(10, 19), pulse(20, 30), pulse(28, 33), pulse(33, 43)]}`); const sizes = drops.map(o => o.size); assert.ok(Math.max(...sizes) > 3 * Math.min(...sizes)); const ways = drops.map(o => Math.atan2(o.v[0], o.v[2])); assert.ok(new Set(ways.map(a => Math.floor(a / 1.0472))).size === 6, 'to all sides');
  // One heavy burst along the way the blade goes, and then the wound is never dry until he lies.
  const burst = drops.filter(o => o.at - d < 4), heavy = burst.filter(o => o.size > .02).length, sent = burst.reduce((v, o) => v.add(V(...o.v)), V()).divideScalar(burst.length); assert.ok(burst.length > 80 && heavy > 20 && sent.y < -1, `${burst.length} drops at once, ${heavy} of them heavy, ${sent.y.toFixed(1)} m/s`); for (let t = 0; t < 24; t += 4) assert.ok(pulse(t, t + 4), `nothing runs out at ${t}`);
  const seen = (t: number) => { const marks: number[][] = [], air: number[][] = [], kinds: number[] = []; const fx = Object.assign(Object.create(Particles.prototype), { density: 1, gore: true, buf: new Float32Array(16), trails: new WeakMap(), tone: new Color(), losses() { }, dust() { }, sparks() { }, chips() { /* of others too */ }, put(k: number, x: number, y: number, z: number, size: number) { if (y - floor < .05) kinds.push(k); (y - floor < .05 && marks || air).push([x, y, z, size]); } }); const { wounds, events } = r; r.wounds = wounds!.filter(w => w.id === who && w.last); r.events = events.filter(e => 'id' in e && e.id === who); try { fx.blood(r, d + t); } finally { r.wounds = wounds; r.events = events; } return { marks, air, kinds }; };
  for (const t of [6, 16, 30, 60, 110]) for (const [x, , z, wide] of seen(t).marks) assert.ok(drops.some(o => o.lands < d + t && Math.hypot(o.on[0] - x, o.on[2] - z) < .02) || drops.some(o => o.lands > d + t && Math.hypot(o.p[0] + o.v[0] * (t + d - o.at) / 60 - x, o.p[2] + o.v[2] * (t + d - o.at) / 60 - z) < .02) || pools.some(p => Math.hypot(p[0] - x, p[2] - z) < .02), `a mark of ${cm(wide)} at ${t} where nothing fell`);
  assert.equal(pools.length, 2); const [mine] = pools, stump = at(film[110].b[6]); assert.ok(Math.hypot(mine[0] - stump.x, mine[2] - stump.z) < .2, 'the pool is under the shoulder'); assert.ok(mine[3] > .3 && !f.bleeds!(d + 20).pools.length, 'and grows once he lies'); { const { marks, kinds } = seen(48); assert.ok(marks.some(([x, , z, wide], i) => kinds[i] > 5 && kinds[i] < 5.1 && wide > .4 && Math.hypot(mine[0] - x, mine[2] - z) < .02), 'and is there with a clean edge by 48'); }
  assert.ok(seen(12).air.length > 5); assert.equal(seen(100).air.length, 0, 'nothing is left in the air');
});

// Whoever stands or lies near him is there already as the arm comes off: he goes down where they are not.
for (const [seed, who, mixed] of [[12407, 'footman-8', false], [9983, 'footman-11', false], [9781, 'footman-2', true], [11397, 'footman-3', false]] as const) test(`${who} of battle ${seed} goes down beside those around him`, async () => {
  const r = fought(seed, mixed), d = indexOf(r).down.get(who)!, s = await studio(r), people = s.people, { draw } = people, all = new Map<string, Matrix4[]>(); let taken = false;
  people.draw = function (...a: any[]) { const m = this.model(a[0], a[8]), n = m?.n ?? 0, his = !!this.brawl; draw.apply(this, a); if (this.rehearsing || this.hidden || !(m?.n > n)) return; all.set(a[25], m.bones(n).map((b: Matrix4) => b.clone())); if (a[25] === who) taken = his; };
  const see = (t: number) => { all.clear(); s.at(d + t); return new Map(all); }, body = (b: Matrix4[]) => [[at(b[TRUNK]), at(b[TRUNK], 0, .35), .13], ...limbs(b).slice(2)] as [Vector3, Vector3, number][], start = see(0), knight = r.wounds!.find(w => w.id === who && w.last)!.by; assert.ok(taken, 'this is one of them'); let near = 0;
  for (const t of [10, 13, 16, 19, 22, 26, 45]) { const him = body(see(t).get(who)!); for (const [id, b] of start) { if (id === who || id === knight || at(b[TRUNK]).distanceTo(at(start.get(who)![TRUNK])) > 2.5) continue; near++; for (const [p, q, wide] of him) for (const [u, v, thick] of body(b)) { const least = apart(p, q, u, v) - wide - thick; assert.ok(least > -.05, `he goes ${(-100 * least).toFixed(1)} cm through ${id} at ${t}`); } } }
  s.painter.dispose(); assert.ok(near, 'somebody is near him');
});
