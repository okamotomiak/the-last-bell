// Shield against shield in the yard, drawn with the shipped models: the cuts, the man the shield knocks over, and the cape of the one who dies beside them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { indexOf, newRecording, type Recording } from '../src/game/recording.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { RAPIER } from './lab.ts';
import { GP, GS, GW, GX, GY, GZ, OZ } from '../src/game/view/people.ts';
import { ANIM } from '../src/sim/tune.ts';
import { watch } from './over-wall.lab.ts';

const kept = new Map<number, Recording>();
function yard(seed = 0): Recording {
  const was = kept.get(seed); if (was) return was;
  const { id, bp: plan, scenario } = JSON.parse(readFileSync(new URL('./duel-yard.json', import.meta.url), 'utf8')), sc = scenario ?? { ...SCENARIOS[id], weather: { sky: 'day', rain: 0, wind: [2, 1] } }, bp = seed ? { ...plan, seed } : plan, sim = new Simulation(RAPIER, bp, sc, { tune: { tiring: 0 } }), r = newRecording(1, bp, sc);
  try { for (let i = 0; i < 960; i++) sim.step(); kept.set(seed, Object.assign(r, sim.drain())); return r; } finally { sim.free(); }
}
test('a shield bearer turns his hips and shoulders away behind the board and brings them round with the cut', async () => {
  const w = await watch(yard(), 'shield-2'), yaw = (m: Matrix4) => Math.atan2(m.elements[8], m.elements[10]) * 180 / Math.PI;
  // The one at 561 is a cut, right shoulder in. The one at 706 is a shove with the board, which goes in with the left one.
  for (const [lands, way] of [[561, 1], [706, -1]]) {
    let least = 180, there = 0;
    for (let t = lands - 60; t <= lands; t++) { const d = w.see(t)!; there = yaw(d.chest) * way; if (t > lands - 40) least = Math.min(least, there); }
    assert.ok(there - least > 50, `the blow at ${lands} turns him ${(there - least).toFixed(0)} degrees`);
  }
});
test('against a shield he brings the sword down from over his shoulder', async () => {
  const w = await watch(yard(), 'shield-2'), slot = yard().bodies.findIndex(b => b.id === 'shield-2'); let up = 0;
  for (let t = 525; t <= 561; t++) { w.see(t); up = Math.min(up, w.painter['walks'].get(slot)!.pose[GP]); }
  assert.ok(up < -1.7, `the blade is drawn back by no more than ${(-up).toFixed(2)}`);
});
test('knocked over by a shield he folds at the knees and lies down, and does not beat the air with his legs as if he flew', async () => {
  const w = await watch(yard(), 'shield-2');
  let high = 0, fold = 9;
  for (let t = 740; t < 830; t++) { const d = w.see(t)!; if (t >= 784) high = Math.max(high, ...d.boots.map(b => b.y)); if (t >= 784 && t < 792) for (const k of [0, 1]) fold = Math.min(fold, d.boots[k].distanceTo(d.hips)); }
  assert.ok(high < .5, `a boot goes up to ${high.toFixed(2)} m`);
  assert.ok(fold < .72, `boot to hips ${fold.toFixed(2)} m at the most folded`);
});
test('the cape of a man who lies on his face or his side lies on him and on the ground', async () => {
  const r = yard(12), died = indexOf(r).down.get('captain-1')!, w = await watch(r, 'captain-1'), people = w.painter.people, put = people['put'], at = new Matrix4(), v = new Vector3(), points = people['b'].cape.mesh.geometry.attributes.position;
  people['put'] = function (this: typeof people, ...a: Parameters<typeof put>) { if (a[0] === 'cape' && !this.rehearsing) at.copy(a[1]); return put.apply(this, a); };
  for (let t = died - 49; t < died + 66; t++) {
    w.see(t); if (t < died + 40) continue; // by then he is down, on his side
    let mean = 0, top = -9; for (let i = 0; i < points.count; i++) { v.fromBufferAttribute(points as never, i).applyMatrix4(at); mean += v.y / points.count; top = Math.max(top, v.y); }
    assert.ok(mean < .5, `at ${t} the cape stands ${mean.toFixed(2)} m over the ground`);
    if (t >= died + 48) assert.ok(top < .35, `at ${t} its edge stands up ${top.toFixed(2)} m`);
  }
});
test('the blade that takes a head off runs on through, though the next blow is already asked for', async () => {
  const r = yard(), w = await watch(r, 'knight-04'), slot = r.bodies.findIndex(b => b?.id === 'knight-04'); w.painter.people.gore = true;
  let most = -9; // how far round to the left it points, after it lands at 384 and before the next one is drawn back
  for (let t = 330; t < 394; t++) { w.see(t); if (t > 384) most = Math.max(most, w.painter['walks'].get(slot)!.pose[GW]); }
  assert.ok(most > 1.2, `the blade stops at ${most.toFixed(2)}`);
});
test('a long sword stopped by a shield glances off across the body and is not held up before the face', async () => {
  const r = yard(), w = await watch(r, 'knight-04'), slot = r.bodies.findIndex(b => b?.id === 'knight-04');
  for (let t = 360; t < 430; t++) { w.see(t); const up = -w.painter['walks'].get(slot)!.pose[GP]; if (t >= 421) assert.ok(up < .95, `at ${t} it points up by ${up.toFixed(2)}`); }
});
test('off the shield the sword is brought back round and not held out where it was stopped', async () => {
  const r = yard(), w = await watch(r, 'knight-04'), slot = r.bodies.findIndex(b => b?.id === 'knight-04'); let was: number[] | undefined, way = 0;
  for (let t = 360; t < 440; t++) { w.see(t); const P = w.painter['walks'].get(slot)!.pose, now = [Math.cos(P[GP]) * Math.sin(P[GW]) + P[GX], -Math.sin(P[GP]) + P[GY], Math.cos(P[GP]) * Math.cos(P[GW]) + P[GZ]]; if (was && t > 421) way += Math.hypot(...now.map((v, i) => v - was![i])); was = now; }
  assert.ok(way > .5, `in 18 ticks the point goes ${way.toFixed(2)} m`);
});
test('one killing cut goes over into the next without a jerk of the hands', async () => {
  const r = yard(), w = await watch(r, 'knight-05'), slot = r.bodies.findIndex(b => b?.id === 'knight-05'); w.painter.people.gore = true; let was: number[] | undefined;
  for (let t = 380; t < 430; t++) { w.see(t); const P = w.painter['walks'].get(slot)!.pose, now = [P[GX], P[GY], P[GZ]]; if (was && t > 406) { const n = Math.hypot(...now.map((v, i) => v - was![i])); assert.ok(n < .22, `the hands jump ${n.toFixed(2)} m at ${t}`); } was = now; }
});
test('a killing swing keeps its speed as it lands: the blade does not stand still for a tick and jump on the next', async () => {
  const r = yard(), kills = indexOf(r).exchanges.filter(e => e.result === 'hit' && r.events.some(d => d.type === 'down' && d.tick === e.tick && d.id === r.bodies[e.to]?.id) && ['knight', 'footman', 'captain', 'shield', 'axeman'].includes(r.bodies[e.from]!.type!));
  assert.ok(kills.length >= 3);
  for (const e of kills) {
    const id = r.bodies[e.from]!.id, w = await watch(r, id); let was: number[] | undefined; const by: number[] = [];
    for (let t = e.tick - 20; t < e.tick + 3; t++) { w.see(t); const P = w.painter['walks'].get(e.from)!.pose, now = [Math.cos(P[GP]) * Math.sin(P[GW]) + P[GX], -Math.sin(P[GP]) + P[GY], Math.cos(P[GP]) * Math.cos(P[GW]) + P[GZ]]; if (was && t > e.tick - 5) by.push(Math.hypot(...now.map((v, i) => v - was![i]))); was = now; }
    for (let i = 1; i < by.length; i++) assert.ok(by[i] > .12 * by[i - 1] || by[i - 1] < .05, `${id} at ${e.tick}: ${by.map(v => v.toFixed(2))}`);
    for (let i = 1; i < by.length; i++) assert.ok(by[i] < .2 || by[i] < 3.5 * by[i - 1], `${id} at ${e.tick}: ${by.map(v => v.toFixed(2))}`);
  }
});
test('a spear that gets home goes past the rim of the shield, which is knocked aside, and not through the middle of the board', async () => {
  const r = yard(), hits = indexOf(r).exchanges.filter(e => e.result === 'hit' && !e.bash && r.bodies[e.from]?.type === 'guard' && r.bodies[e.to]?.type === 'footman').slice(0, 2);
  assert.equal(hits.length, 2);
  for (const e of hits) {
    const w = await watch(r, 'none'), people = w.painter['people'], draw = people.draw, put = people['put'], got = new Map<string, Matrix4>(); let who: unknown = '';
    people.draw = function (...x) { who = x[25]; return draw.apply(this, x); }; people['put'] = function (...x) { if (!this.rehearsing) got.set(`${who} ${x[0]}`, x[1].clone()); return put.apply(this, x); };
    for (let t = e.tick - 60; t < e.tick + 4; t++) {
      w.see(t); if (t < e.tick - 2) continue;
      const back = got.get(`${r.bodies[e.to]!.id} round`)!.clone().invert(), spear = got.get(`${r.bodies[e.from]!.id} spear`)!, a = new Vector3(0, 0, 1.44).applyMatrix4(spear).applyMatrix4(back), b = new Vector3(0, 0, 0).applyMatrix4(spear).applyMatrix4(back);
      if (a.z > 0 === b.z > 0) continue;
      const at = b.clone().lerp(a, b.z / (b.z - a.z)); assert.ok(Math.hypot(at.x, at.y) > .3, `at ${t} the spear of ${r.bodies[e.from]!.id} is through the board ${Math.hypot(at.x, at.y).toFixed(2)} m from its middle`);
    }
  }
});
test('the arm goes out with a thrust of the spear', async () => {
  const r = yard(), hits = indexOf(r).exchanges.filter(e => e.result === 'hit' && !e.bash && r.bodies[e.from]?.type === 'guard' && r.bodies[e.to]?.type === 'footman').slice(0, 2);
  for (const e of hits) {
    const w = await watch(r, 'none'), out = [];
    for (let t = e.tick - 24; t <= e.tick; t++) { w.see(t); const P = w.painter['walks'].get(e.from)!.pose; out.push(P[GZ] - P[OZ] + Math.cos(P[GW]) * Math.cos(P[GP]) * P[GS]); }
    assert.ok(Math.max(...out.slice(-5)) > .3, `the hand of ${r.bodies[e.from]!.id} is only ${Math.max(...out.slice(-5)).toFixed(2)} m ahead of his hips at ${e.tick}`);
  }
});
test('the weapon of someone thrown down alive tips over with him, and does not stand upright in his fist until he lies and then drop flat at once', async () => {
  const w = await watch(yard(), 'none'), people = w.painter['people'], draw = people.draw, put = people['put'], was = new Map<unknown, Vector3>(), had = new Map<unknown, number>(); let who: unknown = '', flop = 0, t = 0, most = 0, at = '', seen = 0;
  people.draw = function (...x) { who = x[25]; flop = x[2] === ANIM.down || x[10] < (had.get(who) ?? 0) ? 0 : x[10]; if (!this.rehearsing) { had.set(who, x[10]); if (!flop) was.delete(who); } return draw.apply(this, x); };
  people['put'] = function (...x) {
    if (!this.rehearsing && flop && ['axe', 'sword', 'spear'].includes(x[0])) {
      const now = new Vector3().setFromMatrixColumn(x[1], 2).normalize(), old = was.get(who); was.set(who, now); seen++;
      if (old && old.angleTo(now) > most) { most = old.angleTo(now); at = `${who} at ${t}`; }
    }
    return put.apply(this, x);
  };
  for (t = 270; t < 950; t++) w.see(t);
  assert.ok(seen > 60, `${seen}`); assert.ok(most < .48, `${at}: ${most.toFixed(2)}`);
});
test('whoever is on his feet turns the sword to guard the short way round, without a leap as he begins', async () => {
  const w = await watch(yard(), 'none'), people = w.painter['people'], draw = people.draw, put = people['put'], seen: Vector3[] = []; let who: unknown = '';
  people.draw = function (...x) { who = x[25]; return draw.apply(this, x); }; people['put'] = function (...x) { if (!this.rehearsing && who === 'captain-1' && x[0] === 'sword') seen.push(new Vector3().setFromMatrixColumn(x[1], 2).normalize()); return put.apply(this, x); };
  for (let t = 590; t < 625; t++) w.see(t);
  const most = Math.max(...seen.slice(1).map((v, i) => v.angleTo(seen[i]))); assert.ok(seen.length > 30 && most < .3, `turns ${most.toFixed(2)} in one tick`);
});
test('the hand of someone thrown down goes to the ground on one path, and the shield of whoever strikes at him does not leap aside', async () => {
  for (const [id, hand, from, to, limit] of [['shield-1', 0, 616, 645, .3], ['guard-01', 1, 660, 676, .15]] as const) {
    const w = await watch(yard(), id); let was: Vector3 | undefined, most = 0, at = 0;
    for (let t = from - 200; t <= to; t++) { const d = w.see(t); if (!d || t < from) continue; const p = d.hands[hand].clone().sub(d.hips); if (was && p.distanceTo(was) > most) { most = p.distanceTo(was); at = t; } was = p; }
    if (process.env.SHOW) console.log(id, at, most);
    assert.ok(most < limit, `the hand of ${id} jumps ${most.toFixed(2)} m at ${at}`); w.painter.dispose();
  }
});
