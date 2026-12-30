// The second death in headsman.ts: a knight takes the shield arm off a footman (shieldman.ts, shorn.ts). And that the first, an axeman's, looks as it did before there were two.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Line3, Matrix4, Quaternion, Vector3 } from 'three';
import { readFileSync } from 'node:fs';
import { FOOTMAN } from '../src/game/view/shieldman.ts';
import { jointsOf } from '../src/game/view/posing.ts';
import { knightPose, pairUp } from '../src/game/view/headsman.ts';
import { indexOf, newRecording, type Recording } from '../src/game/recording.ts';
import { fateAt } from '../src/game/view/gore.ts';
import { Simulation } from '../src/sim/sim.ts';
import { oldBattle } from './old-battles.ts';
import { staged, studio } from './gore.lab.ts';
import { RAPIER } from './lab.ts';

const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), at = (m: Matrix4, x = 0, y = 0, z = 0) => V(x, y, z).applyMatrix4(m);
interface Seen { b: Matrix4[]; loose?: Matrix4[]; w: Matrix4; s?: Matrix4; taken: boolean }
/** Whoever these are, as they lie in the batches after each picture. */
async function look(r: Recording, ids: string[], ticks: number[]) {
  const s = await studio(r), people = s.people, { draw } = people, last = new Map<string, any>(), out = new Map<number, Seen[]>(), TOOL: Record<string, string> = { knight: 'longsword', axeman: 'axe', footman: 'sword' };
  people.draw = function (...a: any[]) {
    const id = a[25], gear = this.gearing as any, m = this.model(a[0], a[8]), n = m?.n ?? 0, tool = gear[TOOL[a[0]] ?? 'axe'], board = gear.round, k = tool.n, h = board.n, taken = !!this.brawl; (draw as any).apply(this, a); if (this.rehearsing || this.hidden || !ids.includes(id)) return;
    last.set(id, { m, n, tool, k, board, h, has: board.n > h, two: m!.n > n + 1, taken });
  };
  for (const t of ticks) { last.clear(); s.at(t); out.set(t, ids.map(id => { const { m, n, tool, k, board, h, has, two, taken } = last.get(id), mat = (g: any, i: number) => new Matrix4().fromArray(g.mesh.instanceMatrix.array, i * 16); return { b: m.bones(n), loose: two ? m.bones(n + 1) : undefined, w: mat(tool, k), s: has && mat(board, h), taken }; })); }
  s.painter.dispose(); return out;
}

test('the axeman still dies as he did before there was a second death', async () => {
  // Every bone of both, the head and both weapons, at every tick of the staged clip, added up with a weight of its own for each number. One key pose that is a millimetre off shows.
  const r = staged(6), d = indexOf(r).down.get('axeman-6')!, film = await look(r, ['knight-7', 'axeman-6'], Array.from({ length: 161 }, (_, i) => d - 20 + i)), sums = [-16, 0, 24, 140].map((to, i, all) => { let sum = 0, n = 0; for (let t = i ? all[i - 1] + 1 : -20; t <= to; t++) for (const m of film.get(d + t)!) for (const b of [...m.b, ...m.loose ?? [], m.w]) for (const e of b.elements) sum += e * ((n++ * 7919 % 997) / 997 - .5); return sum; });
  SUMS.forEach((s, i) => assert.ok(Math.abs(sums[i] - s) < 1e-3, `he is drawn otherwise: ${sums.map(s => s.toFixed(5))}`));
});
/** Taken again when plate got its own stance: the stroke and the head's fall are as they were, how the two come to it and where the axe and the body end up is not. */
const SUMS = [3.93488, 12.96051, 7.47561, 21.20558];

/** Five knights in the duel yard against these. */
function duel(seed: number, ticks: number, groups: { t: number; count: number; type: string }[]) {
  const { bp, scenario } = JSON.parse(readFileSync(new URL('./duel-yard.json', import.meta.url), 'utf8')), units = [-3, -1.5, 0, 1.5, 3].map((x, i) => ({ id: `knight-0${i + 1}`, kind: 'knight', x, y: 0, z: -2 - i % 2, yaw: 0 })), b = { ...bp, seed, units }, sc = { ...scenario, seed, groups }, old = oldBattle(`${groups.length > 1 ? 'both' : groups[0].type}-${seed}`, ticks); if (old) return Object.assign(newRecording(1, b, sc), old); const sim = new Simulation(RAPIER, b, sc, {});
  for (let i = 0; i < ticks && !sim.ended; i++) sim.step(); const r = Object.assign(newRecording(1, b, sc), sim.drain()); sim.free(); return r;
}
test('a footman: the sword stops on the rim of his shield, takes the arm where it is drawn, and that goes down with the shield in its fist and lies', async () => {
  const r = duel(10387, 700, [{ t: 0, count: 6, type: 'footman' }, { t: 3, count: 4, type: 'axeman' }, { t: 6, count: 4, type: 'footman' }]);
  const ids = ['knight-05', 'footman-6'], d = indexOf(r).down.get(ids[1])!, film = await look(r, ids, Array.from({ length: 181 }, (_, i) => d - 20 + i)), of = (t: number) => film.get(d + t)!, edge = (m: Seen) => new Line3(at(m.w, .042, 0, .2), at(m.w, .042, 0, 1.02)), off = (m: Seen, p: Vector3) => edge(m).closestPointToPoint(p, true, V()).distanceTo(p);
  assert.ok(of(-16).every(m => m.taken) && of(100)[1].taken, 'they are taken over');
  for (const t of [-12, -11]) { const [k, f] = of(t), far = Math.min(...Array.from({ length: 48 }, (_, i) => off(k, at(f.s!, .3 * Math.cos(i * Math.PI / 24), .3 * Math.sin(i * Math.PI / 24), .01)))); assert.ok(far < .03, `the sword is ${(far * 100).toFixed(1)} cm from the rim at ${t}`); }
  assert.ok(at(of(-12)[0].w, 0, 0, .6).distanceTo(at(of(-11)[0].w, 0, 0, .6)) < .01, 'and it stops there, dead');
  const [k, v] = of(0); assert.ok(!of(-1)[1].loose && v.loose, 'the arm is off at the cut and not before'); assert.ok(off(k, at(v.loose![6])) < .03, 'where the edge is'); assert.ok(at(v.loose![6]).distanceTo(at(of(-1)[1].b[6])) < .06, 'and where it was drawn');
  const fist = (t: number) => { const m = of(t)[1]; return at((m.loose ?? m.b)[11]).distanceTo(at(m.s!, 0, 0, -.115)); }; for (let t = -13; t <= 160; t++) assert.ok(fist(t) < .06, `the shield is ${(fist(t) * 100).toFixed(1)} cm out of his fist at ${t}`);
  for (let t = 1; t <= 160; t++) { const [a, b] = [of(t - 1)[1], of(t)[1]]; for (const [what, p, q] of [['arm', a.loose![7], b.loose![7]], ['shield', a.s!, b.s!], ['sword', a.w, b.w]] as const) { const far = at(p).distanceTo(at(q)); assert.ok(far < .32, `the ${what} jumps ${(far * 100).toFixed(0)} cm at ${t}`); assert.ok(t < 120 || far < 1e-4, `the ${what} does not lie still at ${t}`); } }
  for (const t of [-9, -3, 0, 4]) { const again = (await look({ ...r }, ids, [d + t])).get(d + t)!; again.forEach((m, i) => [...m.b, ...m.loose ?? [], m.w, ...m.s ? [m.s] : []].forEach((x, j) => { const o = of(t)[i], was = [...o.b, ...o.loose ?? [], o.w, ...o.s ? [o.s] : []][j]; x.elements.forEach((e, n) => assert.ok(Math.abs(e - was.elements[n]) < 1e-6, `it is another picture for whoever jumps to ${t}`)); })); }
});

/** How near two stretches come to each other. */
const gap = (a: Vector3, b: Vector3, c: Vector3, d: Vector3) => Math.min(...Array.from({ length: 41 }, (_, i) => { const p = V().lerpVectors(a, b, i / 40); return new Line3(c, d).closestPointToPoint(p, true, V()).distanceTo(p); }));
/** How two of them stood in real battles at the cut: boots, place, way he faces and size of the knight, and then of the footman. Near and far apart, turned away, and large ones. */
const STOOD: [string, ...number[]][] = [
  ['far apart', -2.59, 1.329, -2.899, -2.944, 1.195, -2.367, -2.872, 0, 1.2, 2.984, 1.236, -4.06, .354, .927, -3.266, .657, .639, -3.498, 0, .564, 1.358, 1.103],
  ['near', -1.783, -1.017, -.499, -1.943, -.229, -.36, -1.746, 0, -.179, -.602, 1.236, -1.645, .587, -2.641, -2.071, .423, -2.78, -2.072, 0, .495, -2.562, .977],
  ['aside', -3.189, -.279, .087, -2.83, .093, .107, -2.946, 0, -.152, -.817, 1.236, -2.814, .755, -2.992, -2.996, .869, -2.975, -2.738, 0, .642, -3.005, 1.103],
  ['straight', -3.599, .005, -1.285, -4.141, .512, -1.194, -3.966, 0, .44, -1.797, 1.236, -4.337, 1.148, 1.724, -4.791, 1.021, 2.019, -4.84, 0, 1.108, 1.859, .977],
  ['one foot behind', -.122, -1.031, -.4, .013, .076, -.065, -.098, 0, -.352, -.94, 1.236, -.267, 1.119, 3.106, -.622, .067, -3.008, -.418, 0, .514, 2.872, 1.103],
  ['turned away', .073, -1.101, -.658, -.092, -.273, -.559, -.068, 0, -.404, -1.796, 1.236, -.444, .949, 2.759, -.618, .125, 3.136, -.498, 0, .458, -2.805, .977],
  ['on his right', 2.709, -.194, .699, 3.524, .009, .965, 3.232, 0, .004, .065, 1.236, 4.408, .537, -2.085, 3.907, .487, -2.275, 4.002, 0, .454, -1.859, .977]];
const man = (n: number[]) => ({ boots: n.slice(0, 6), x: n[6], y: n[7], z: n[8], yaw: n[9], tall: n[10] });

test('however the two stand, the edge lies on the rim well up the blade, stays clear of his head and trunk on the way to his shoulder, and is braked above the grass', () => {
  for (const [how, ...n] of STOOD) {
    const pair = pairUp(man(n), man(n.slice(11)), FOOTMAN)!; assert.ok(pair, `${how}: they are a pair`); const is = (t: number) => { const k = knightPose(t, pair), f = FOOTMAN.pose(t, pair), j = jointsOf(f), J = (i: number) => V().fromArray(j, i * 3); return { w: k.weapon, s: f.shield!, J, blade: [at(k.weapon, 0, 0, .05), at(k.weapon, 0, 0, 1.02)] as const }; };
    for (const t of [-12, -11.5, -11]) { const { w, s } = is(t), rim = Array.from({ length: 48 }, (_, i) => at(s, .3 * Math.cos(i * Math.PI / 24), .3 * Math.sin(i * Math.PI / 24), .01)), edge = new Line3(at(w, .042, 0, 0), at(w, .042, 0, 1.02)), far = rim.map(p => [edge.closestPointToPoint(p, true, V()).distanceTo(p), edge.closestPointToPointParameter(p, true) * 1.02]).reduce((a, b) => b[0] < a[0] ? b : a); assert.ok(far[0] < .045, `${how}: the edge is ${(far[0] * 100).toFixed(1)} cm from the rim at ${t}`); assert.ok(far[1] > .27, `${how}: it strikes ${(far[1] * 100).toFixed(0)} cm up the blade, by his hands`); }
    for (let t = -11; t <= 3; t += .25) { const { J, blade } = is(t); for (const [what, a, b, least] of [['neck', J(2), V(0, .06).add(J(2)), .06], ['head', V(0, .1).add(J(2)), V(0, .24).add(J(2)), .12], ['ribs', J(1), J(2), .13], ['belly', J(0), J(1), .13], ['thigh', J(12), J(13), .02]] as const) { if (what === 'head' && t > 0) continue; const far = gap(...blade, a, b); assert.ok(far > least, `${how}: the blade is ${(far * 100).toFixed(1)} cm from the middle of his ${what} at ${t}`); } }
    const drops = is(-11).J(6).y - is(-7).J(6).y; assert.ok(drops > .1 * n[21], `${how}: his shoulder goes down ${(drops * 100).toFixed(0)} cm with the shield`);
    for (let t = 1; t <= 40; t++) { const y = at(knightPose(t, pair).weapon, 0, 0, 1.1).y; assert.ok(y > .02, `${how}: the point is ${(y * 100).toFixed(1)} cm high at ${t}`); }
  }
  // One who has him close by and all but behind him would come down through his head.
  const n = [-1.702, -.336, -.24, -1.353, .039, -.09, -1.916, 0, -.079, -1.204, 1.236, -2.424, .354, -2.78, -2.915, .152, -2.456, -2.184, 0, .587, -2.382, .977]; assert.equal(pairUp(man(n), man(n.slice(11)), FOOTMAN), undefined);
});

test('the blade drives the shield down and springs off it in one swing, he is never still before it comes, and it stays in the arm for a tick before it is through', () => {
  for (const [how, ...n] of STOOD) {
    const k = man(n), v = man(n.slice(11)), pair = pairUp(k, v, FOOTMAN)!, is = (t: number) => { const w = knightPose(t, pair).weapon, f = FOOTMAN.pose(t, pair), j = jointsOf(f); return { w, s: f.shield!, way: V(0, 0, 1).transformDirection(w), tip: at(w, 0, 0, 1), J: (i: number) => V().fromArray(j, i * 3) }; }, cm = (m: number) => `${(m * 100).toFixed(1)} cm`;
    // The two directions seen from him: to the knight, and to his own left.
    const on = V(k.x - v.x, 0, k.z - v.z).normalize(), left = V(on.z, 0, -on.x), off = (w: Matrix4, p: Vector3) => new Line3(at(w, .042), at(w, .042, 0, 1.02)).closestPointToPoint(p, true, V()).distanceTo(p);
    for (const t of [-10, -9, -8]) { const { w, s } = is(t), far = Math.min(...Array.from({ length: 48 }, (_, i) => off(w, at(s, .3 * Math.cos(i * Math.PI / 24), .3 * Math.sin(i * Math.PI / 24), .01)))); assert.ok(far < .09, `${how}: nothing drives the shield down at ${t}, the edge is ${cm(far)} off its rim`); }
    for (let t = -9; t <= 0; t++) { const turn = is(t).way.angleTo(is(t - 1).way) * 180 / Math.PI; assert.ok(turn < 60 && (t < -6 || t > -4 || turn > 20), `${how}: the sword turns ${turn.toFixed(0)} degrees at ${t}`); }
    for (let t = -4; t <= 0; t++) { const far = is(t).J(6).distanceTo(is(t - 1).J(6)); assert.ok(far > .035, `${how}: he waits for it at ${t}, his shoulder goes ${cm(far)}`); }
    for (const [what, i, a, b, least] of [['left', 14, -10, -5, .13], ['right', 11, -6, 0, .1]] as const) { const far = is(a).J(i).distanceTo(is(b).J(i)); assert.ok(far > least, `${how}: his ${what} foot goes ${cm(far)}`); }
    const cut = is(0), sh = cut.J(6), turned = V().subVectors(sh, cut.J(3)).dot(on); assert.ok(turned > .02, `${how}: his own chest hides the arm, that shoulder is ${cm(turned)} further forward`);
    const bites = off(is(1).w, sh), through = is(3).tip.distanceTo(is(2).tip) + is(2).tip.distanceTo(is(1).tip); assert.ok(bites < .135 && is(1).tip.distanceTo(cut.tip) < .2, `${how}: it goes through without a check, ${cm(bites)} on at once`); assert.ok(through > .75, `${how}: and then it is not let go, ${cm(through)}`);
    for (let t = 1; t <= 4; t += .5) { const { w } = is(t); for (let z = .1; z <= 1.02; z += .02) { const p = at(w, 0, 0, z).sub(cut.J(0)); if (Math.abs(p.dot(on)) < .25) assert.ok(p.dot(left) > .2, `${how}: it goes by ${cm(p.dot(left))} beside the middle of his hips at ${t}`); } }
  }
});

for (const [how, seed, ids, d, at0] of [['his sword has far to go', 11397, 'footman', 594, 760], ['the knight is wanted elsewhere at once', 10185, 'footman', 532, 700]] as const) test(`a footman, ${how}: no weapon flips, and the knight has his sword out of the way of him`, async () => {
  const r = duel(seed, at0, [{ t: 0, count: 12, type: ids }]), idx = indexOf(r), id = [...idx.down].find(([, t]) => t === d)![0], by = idx.wounds.get(id)!.findLast(w => w.last)!.by!, film = await look(r, [by, id], Array.from({ length: 61 }, (_, i) => d - 20 + i)), of = (t: number) => film.get(d + t)!;
  for (let t = -15; t <= 0; t++) { const far = at(of(t)[1].w, 0, 0, .6).distanceTo(at(of(t - 1)[1].w, 0, 0, .6)); assert.ok(of(t)[1].taken && far < .32, `his sword turns ${(far * 100).toFixed(0)} cm in one tick at ${t}`); }
  for (let t = 1; t <= 40; t++) { const [k, f] = of(t), blade = [at(k.w, 0, 0, .05), at(k.w, 0, 0, 1.02)] as const; assert.ok(blade[1].y > -.03, `its point is ${(blade[1].y * 100).toFixed(1)} cm high at ${t}`); for (const [what, i, a, b, wide] of [['chest', 0, -.17, .09, .13], ['hips', 18, 0, .2, .12]] as const) { const far = gap(...blade, at(f.b[i], 0, a), at(f.b[i], 0, b)); assert.ok(far > wide, `the sword is in his ${what} at ${t}`); } }
  // Nothing rolls over in a hand either, the knight's left one does not flip as it comes back to the grip, every number is one, and his sword is not in the shield that lies or falls there.
  const turned = (a: Matrix4, b: Matrix4) => { const [p, q] = [a, b].map(m => { const q = new Quaternion(); m.decompose(V(), q, V()); return q; }); return p.angleTo(q) * 180 / Math.PI; };
  for (let t = -15; t <= 40; t++) { const [k, f] = of(t), [k0, f0] = of(t - 1); for (const m of [...k.b, k.w, ...f.b, f.w, ...f.loose ?? [], f.s!]) assert.ok(m.elements.every(Number.isFinite), `there is no such number at ${t}`); const hand = turned(k0.b[11], k.b[11]), sword = turned(f0.w, f.w); assert.ok(hand < 75, `his left hand turns ${hand.toFixed(0)} degrees at ${t}`); assert.ok(t > 0 || sword < 60, `his sword rolls ${sword.toFixed(0)} degrees at ${t}`); }
  for (let t = 4; t <= 40; t++) { const [k, f] = of(t), to = f.s!.clone().invert(), a = at(k.w, 0, 0, .05).applyMatrix4(to), b = at(k.w, 0, 0, 1.02).applyMatrix4(to); if (a.z * b.z < 0) { const p = V().lerpVectors(a, b, a.z / (a.z - b.z)); assert.ok(Math.hypot(p.x, p.y) > .29, `the sword goes through the shield at ${t}`); } }
  const live: Recording = { ...r }; for (const t of [-12, -9, -4, 0, 2, 4]) { const known = d + t + 18; Object.assign(live, { frames: r.frames.filter(f => f.tick <= known), events: r.events.filter(e => e.tick <= known), wounds: r.wounds!.filter(w => w.tick <= known) }); const now = (await look({ ...live }, [by, id], [d + t])).get(d + t)!; if (t > -10) now.forEach((m, i) => [...m.b, m.w].forEach((x, j) => { const was = [...of(t)[i].b, of(t)[i].w][j]; x.elements.forEach((e, n) => assert.ok(Math.abs(e - was.elements[n]) < 1e-6, `it is another picture live at ${t}, ${i ? 'him' : 'the knight'}, bone ${j}`)); })); }
});

for (const [seed, id, mixed] of [[10387, 'footman-6', true], [11397, 'footman-3', false], [12306, 'footman-7', true]] as const) test(`${id} of battle ${seed} is wrenched round by it, sways on his knees, goes for the wound with his good hand and lies as he lands`, async () => {
  const r = duel(seed, 800, mixed ? [{ t: 0, count: 6, type: 'footman' }, { t: 3, count: 4, type: 'axeman' }, { t: 6, count: 4, type: 'footman' }] : [{ t: 0, count: 12, type: 'footman' }]), d = indexOf(r).down.get(id)!, film = await look(r, [id], Array.from({ length: 71 }, (_, t) => d + t)), floor = fateAt(r, id, d + 60)!.at![1];
  const J = (i: number, t: number) => at(film.get(d + t)![0].b[i]), up = (i: number, t: number) => J(i, t).y - floor, front = (t: number) => V(0, 0, 1).transformDirection(film.get(d + t)![0].b[0]), cm = (m: number) => `${(m * 100).toFixed(1)} cm`, when = (i: number, high: number) => { let t = 1; while (t < 60 && up(i, t) > high) t++; return t; };
  // The shock: that shoulder goes down with the blade, his sword hand comes down at once and is at the wound while he sinks.
  assert.ok(up(6, 0) - up(6, 3) > .1, `the blow leaves that shoulder where it is, ${cm(up(6, 0) - up(6, 3))} lower by 3`); assert.ok(up(10, 0) - up(10, 10) > .6, `his good hand stays up, ${cm(up(10, 0) - up(10, 10))} lower by 10`); const near = Math.min(...[7, 8, 9, 10, 11, 12].map(t => J(10, t).distanceTo(J(6, t)))); assert.ok(near < .3, `it never comes nearer the wound than ${cm(near)}`);
  // One knee and then the other, both well before the rest of him; then hips, that shoulder and his head, and his chest is still sinking and turning all that time.
  const knees = [when(5, .16), when(9, .16)], [hips, stump, head] = [when(18, .22), when(6, .22), when(1, .24)]; assert.ok(Math.max(...knees) <= 14, `his knees are down at ${knees}`); assert.ok(hips >= Math.max(...knees) + 5 && hips <= stump && stump <= head && head - hips <= 6, `hips, shoulder and head strike at ${[hips, stump, head]}`);
  for (let t = 5; t < hips; t++) assert.ok(up(0, t - 1) - up(0, t) > .008 && front(t).angleTo(front(t - 1)) > .008, `he hangs there at ${t}`);
  // His chest is turned to the ground before it strikes, and nothing turns him over after that.
  for (let t = stump; t <= 70; t++) { const turn = front(t).angleTo(front(70)) * 180 / Math.PI; assert.ok(turn < 15, `he rolls ${turn.toFixed(0)} degrees on the ground, at ${t}`); } for (let t = 45; t <= 70; t++) for (const i of [0, 1, 5, 9, 10, 18]) assert.ok(J(i, t).distanceTo(J(i, t - 1)) < .006, `he still moves at ${t}`);
});
test('whoever jumps to the moment when the knight goes back to his own steps sees him as if it had been played', async () => {
  const r = duel(8569, 450, [{ t: 0, count: 12, type: 'footman' }]), bodies: Recording['bodies'] = []; for (const b of r.bodies) bodies[b.slot] = b; r.bodies = bodies; // as in store.ts, or one who is buried later is drawn twice
  const ids = ['knight-01', 'footman-1'], d = indexOf(r).down.get(ids[1])!, born = r.bodies.find(b => b?.id === ids[1])!.born, to = (end: number) => Array.from({ length: end - born }, (_, i) => born + 1 + i), ticks = [-10, 3, 20, 25, 30, 45], apart = (a: Seen, b: Seen) => Math.max(...[...a.b, a.w].flatMap((m, i) => m.elements.map((e, n) => Math.abs(e - [...b.b, b.w][i].elements[n]))));
  const played = await look(r, ids, to(d + 45)), same = (seen: Map<number, Seen[]>, t: number, how: string) => ids.forEach((id, i) => { const far = apart(seen.get(d + t)![i], played.get(d + t)![i]); assert.ok(far < 1e-5, `${id} is ${far.toFixed(3)} elsewhere at ${t} for one who ${how}`); });
  for (const t of ticks) { same(await look({ ...r }, ids, [d + t]), t, 'comes from nowhere'); same(await look({ ...r }, ids, [d + t - 22, d + t]), t, 'jumps on'); same(await look({ ...r }, ids, [d + t + 5, d + t]), t, 'jumps back'); }
});
