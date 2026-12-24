// Over a wall by ladder, siege tower and heap: hands on the wall, nothing through it, a fall that falls, and no jumps.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { indexOf, newRecording, type Recording } from '../src/game/recording.ts';
import { Matrix4, Vector3 } from 'three';
import type { Blueprint, Scenario } from '../src/sim/model.ts';
import { ANIM } from '../src/sim/tune.ts';
import { D, man, posts, RAPIER, row, Simulation, stones, yard } from './people.lab.ts';
import { layout, SCENARIOS } from '../src/sim/scenarios.ts';
import { watch, type Drawn } from './over-wall.lab.ts';

function record(bp: Blueprint, sc: Scenario, ticks: number): Recording {
  const sim = new Simulation(RAPIER, bp, sc, {}); for (let i = 0; i < ticks && !sim.ended; i++) sim.step();
  const r = newRecording(1, bp, sc), out = sim.drain(); for (const b of out.bodies) r.bodies[b.slot] = b;
  const { frames, events, notes, aims, shots, wounds } = out; Object.assign(r, { frames, events, notes, aims, shots, wounds }); sim.free(); return r;
}
const Z = -2.4, ladders = (courses: number, back = 0) => record(D('timber', [...stones(courses), ...(back ? stones(back, -3.35) : [])]), yard([{ t: 0, type: 'ladder', count: 2 }, { t: 0, type: 'orc', count: 1 }, { t: 0, type: 'captain', count: 1 }, { t: 0, count: 2 }]), 1500);
const parts = (d: Drawn) => [d.hips, d.head, ...d.hands, ...d.boots, ...d.knees];
/** Every tick of somebody's last crossing, from when his hips are up beside the edge until he stands inside. */
async function crossing(r: Recording, id: string) {
  const e = indexOf(r).climbs.get(id)!.at(-1)!, w = await watch(r, id), seen: { tick: number; d: Drawn }[] = [];
  let inside = 0; for (let t = e.tick + 4; t < r.frames.at(-1)!.tick && inside < 20; t++) { const d = w.see(t); if (!d) break; seen.push({ tick: t, d }); if (d.code !== ANIM.climb && d.hips.z < Z - .5) inside++; }
  assert.ok(inside, `${id} never got over`); return { e, w, seen };
}
/** The worst step of any part between two ticks. */
const leap = (seen: { tick: number; d: Drawn }[]) => { let far = 0, at = 0; for (let i = 1; i < seen.length; i++) { const p = parts(seen[i - 1].d); parts(seen[i].d).forEach((v, k) => { const n = v.distanceTo(p[k]); if (n > far) { far = n; at = seen[i].tick; } }); } return { far, at }; };
/** How long a hand was held up over the shoulder with no edge near it. */
function waving(seen: { d: Drawn }[], top: number, near = Z + .45, end = Z - .45) {
  let n = 0, worst = 0; for (const { d } of seen) n = d.hips.z < near + .1 && d.hands.some((h, i) => h.y > d.arms[i].y + .1 && !(Math.abs(h.y - top) < .25 && h.z < near + .25 && h.z > end - .25)) ? n + 1 : 0, worst = Math.max(worst, n); return worst;
}

for (const [courses, ids] of [[4, ['ladderman-1', 'footman-1', 'orc-1', 'captain-1']], [6, ['ladderman-1', 'footman-2']], [3, ['ladderman-2']]] as [number, string[]][]) test(`over a wall ${courses / 2} m high by ladder`, async () => {
  const r = ladders(courses), top = courses / 2;
  for (const id of ids) {
    const { e, w, seen } = await crossing(r, id), over = seen.filter(s => s.tick > e.tick + 60);
    const up = waving(over, top); assert.ok(up <= 5, `${id} holds a hand up in the air for ${up} ticks`);
    const { far, at } = leap(over); assert.ok(far < .3, `${id} jumps ${far.toFixed(2)} m at ${at}`);
    // The knee that comes up first may brush the edge itself.
    for (const { tick, d } of over) for (const v of parts(d)) assert.ok(!(v.y < top - .2 && Math.abs(v.z - Z) < .37), `${id} is inside the wall at ${tick}: ${v.y.toFixed(2)} ${v.z.toFixed(2)}`);
    // The fall: hips over the ground once he is past the wall.
    const down = over.filter(s => s.d.hips.z < Z - .4), v = down.map((s, i) => i ? (down[i - 1].d.hips.y - s.d.hips.y) * 60 : 0), fast = v.indexOf(Math.max(...v)), need = .7 * Math.sqrt(2 * 9.81 * Math.max(0, top - 1.6) + 1);
    assert.ok(v[fast] > need, `${id} comes down at ${v[fast].toFixed(1)} m/s, not ${need.toFixed(1)}`);
    if (top >= 2) assert.ok(v[fast - 4] < v[fast] - .4 && v[fast - 8] < v[fast - 4], `${id} does not speed up as he falls`);
    const low = Math.min(...down.slice(fast).map(s => s.d.hips.y)), stood = seen.at(-1)!.d.hips.y; assert.ok(low < .78 * stood, `${id} lands standing: ${low.toFixed(2)} of ${stood.toFixed(2)}`);
    // The skin too, now and then.
    for (const s of over.filter((_, i) => i % 12 === 0)) { const d = w.see(s.tick)!; let n = 0, deep = 0; w.skin(d, p => { n++; if (p.y < top - .15 && Math.abs(p.z - Z) < .3) deep++; }); assert.ok(deep < .02 * n, `${id}: ${deep} of ${n} points in the wall at ${s.tick}`); }
  }
});

test('on to a ledge behind the wall he hops down instead of hanging', async () => {
  const r = ladders(4, 3), { e, seen } = await crossing(r, 'footman-1'), over = seen.filter(s => s.tick > e.tick + 60);
  assert.ok(waving(over, 2) <= 5); assert.ok(leap(over).far < .3);
  assert.ok(Math.min(...over.filter(s => s.d.code === ANIM.climb).map(s => Math.min(...s.d.boots.map(b => b.z < Z - .5 ? b.y : 9)))) > 1.45, 'boots go through the ledge');
});

test('off a siege tower everybody gets down from the tip of its ramp', async () => {
  const r = record(D('timber', stones(5)), yard([{ t: 0, count: 6 }], { engines: [{ type: 'tower', id: 'tower-1', x: .5, z: 8 }] }), 1750);
  for (const id of ['crew-1', 'footman-5']) {
    const { seen } = await crossing(r, id), over = seen.filter(s => s.d.hips.z < Z + .3 && s.d.hips.y < 5);
    const up = waving(over, 2.55, Z + .45, Z - 1.4); assert.ok(up <= 5, `${id} holds a hand up in the air for ${up} ticks`);
    const { far, at } = leap(over); assert.ok(far < .3, `${id} jumps ${far.toFixed(2)} m at ${at}`);
    const v = over.map((s, i) => i ? (over[i - 1].d.hips.y - s.d.hips.y) * 60 : 0); assert.ok(Math.max(...v) > 3, `${id} floats down at ${Math.max(...v).toFixed(1)} m/s`);
  }
});

test('the dead claw their way over the edge of the heap and tumble down inside', async () => {
  const r = record(D('timber', posts()), yard([{ t: 0, type: 'zombie', count: 14 }]), 900);
  for (const id of ['zombie-1', 'zombie-7', 'zombie-6']) {
    const e = indexOf(r).climbs.get(id)![0], w = await watch(r, id), seen: { tick: number; d: Drawn }[] = [];
    for (let t = e.tick - 2; t < e.tick + 176; t++) seen.push({ tick: t, d: w.see(t)! });
    const { far, at } = leap(seen); assert.ok(far <= .31, `${id} jumps ${far.toFixed(2)} m at ${at}`);
    const up = waving(seen, 2.4, Z + .7, Z - .3); assert.ok(up <= 12, `${id} holds a hand up in the air for ${up} ticks`);
    assert.ok(seen.some(({ d }) => d.hips.y > 2.4 && d.head.y < d.hips.y + .35), `${id} walks upright over the edge`);
  }
});

test('a jump into the middle of it shows what playing up to it shows', async () => {
  const r = ladders(4), { e, w, seen } = await crossing(r, 'footman-1'), n = seen.length;
  for (const at of [.5, .55, .65, .72, .78, .84, .9]) {
    const { tick, d } = seen[Math.floor(n * at)], cold = (await watch(r, 'footman-1')).see(tick)!, back = w.see(tick)!;
    parts(cold).forEach((v, k) => { assert.ok(v.distanceTo(parts(d)[k]) < .05, `part ${k} is ${v.distanceTo(parts(d)[k]).toFixed(3)} m off at ${tick - e.tick}`); });
    parts(back).forEach((v, k) => { assert.ok(v.distanceTo(parts(d)[k]) < .05, `part ${k} is off after going back to ${tick - e.tick}`); });
  }
});

test('at the head of the ladder and out of the tumble nothing starts with a jerk', async () => {
  const r = record(D('timber', stones(4)), yard([{ t: 0, type: 'ladder', count: 2 }, { t: 0, type: 'orc', count: 2 }, { t: 0, type: 'captain', count: 1 }, { t: 0, type: 'shield', count: 2 }, { t: 0, type: 'torch', count: 2 }, { t: 0, count: 2 }]), 1500);
  for (const id of ['torch-1', 'torch-2']) {
    const e = indexOf(r).climbs.get(id)!.at(-1)!, w = await watch(r, id), seen: { tick: number; d: Drawn }[] = []; for (let t = e.tick + 110; t < e.tick + 155; t++) seen.push({ tick: t, d: w.see(t)! });
    const { far, at } = leap(seen); assert.ok(far < .16, `${id} jerks ${far.toFixed(2)} m ${at - e.tick} ticks up the ladder`);
  }
  const h = record(D('timber', posts()), yard([{ t: 0, type: 'zombie', count: 14 }]), 1000);
  for (const id of ['zombie-1', 'zombie-7', 'zombie-6']) {
    const e = indexOf(h).climbs.get(id)![0], w = await watch(h, id); let y = NaN;
    for (let t = e.tick + 150; t < e.tick + 200; t++) { const { hips } = w.see(t)!; assert.ok(!(Math.abs(hips.y - y) > .16), `${id} is moved ${(hips.y - y).toFixed(2)} m up from one tick to the next at ${t - e.tick}`); y = hips.y; }
  }
});

test('a jump to just after the landing shows the arms on their way too', async () => {
  const r = ladders(4), { w, seen } = await crossing(r, 'footman-1'), end = seen.findIndex(s => s.d.code !== ANIM.climb && s.d.hips.z < Z - .5);
  for (const n of [0, 2, 4, 13]) {
    const { tick, d } = seen[end + n], cold = (await watch(r, 'footman-1')).see(tick)!;
    cold.hands.forEach((v, k) => assert.ok(v.distanceTo(d.hands[k]) < .1, `hand ${k} is ${v.distanceTo(d.hands[k]).toFixed(2)} m off ${n} ticks after`));
  }
  assert.equal(w.painter.overWall.slack, 0);
});

test('he is over the edge in a hurry, falls as things fall, and shield and sword come into his hands', async () => {
  const r = ladders(4), id = 'footman-1', { e, w, seen } = await crossing(r, id), art = w.painter.people as unknown as { draw(...a: unknown[]): void; put(item: string, m: Matrix4, ...x: unknown[]): void }, { draw, put } = art, held = new Map<string, Vector3>(); let mine = false;
  art.draw = function (...a) { mine = a[25] === id; draw.apply(this, a); mine = false; };
  art.put = function (item, m, ...x) { if (mine) held.set(item, new Vector3().setFromMatrixPosition(m)); put.call(this, item, m, ...x); };
  const over = seen.filter(s => s.tick > e.tick + 60), edge = over.filter(s => s.d.code === ANIM.climb && s.d.hips.y > 1.8);
  let still = 0, most = 0; for (let i = 1; i < edge.length; i++) { still = edge[i].d.hips.distanceTo(edge[i - 1].d.hips) < .004 ? still + 1 : 0; most = Math.max(most, still); } assert.ok(most < 15, `sits still for ${most} ticks`);
  const v = over.map((s, i) => i ? (over[i - 1].d.hips.y - s.d.hips.y) * 60 : 0), fast = v.indexOf(Math.max(...v)); for (let i = fast - 9; i < fast - 1; i++) assert.ok(Math.abs((v[i + 1] - v[i]) * 60 - 9.81) < 1.5, `falls at ${((v[i + 1] - v[i]) * 60).toFixed(1)} m/s2 at ${over[fast].tick - e.tick}`);
  // Both things, as his chest sees them, from one tick to the next.
  for (const item of ['round', 'sword']) {
    let was: Vector3 | undefined, far = 0, at = 0, travel = 0;
    for (const { tick } of over.slice(fast)) {
      const d = w.see(tick)!, back = d.chest.clone().invert(); const now = held.get(item)!.clone().applyMatrix4(back);
      if (was) { const n = now.distanceTo(was); travel += n; if (n > far) { far = n; at = tick; } } was = now;
    }
    assert.ok(travel > .4, `the ${item} stays where it is`); assert.ok(far < .16, `the ${item} jumps ${far.toFixed(2)} m at ${at}`);
  }
});

test('whoever comes off with the ladder falls all the way down once', async () => {
  const bp = man(man(D('timber', posts()), 'guard', 0, -3.4), 'guard', .8, -3.4), r = record(bp, yard([{ t: 0, type: 'ladder', count: 2 }, { t: 0, type: 'orc', count: 1 }, { t: 0, type: 'captain', count: 1 }, { t: 0, count: 2 }]), 1180);
  const e = r.events.find(e => e.type === 'fall' && e.id === 'footman-2')!, w = await watch(r, 'footman-2'); assert.ok(indexOf(r).climbs.get('footman-2')!.some(c => c.tick < e.tick));
  let y = NaN; for (let t = e.tick; t < e.tick + 60; t++) { const { hips } = w.see(t)!; assert.ok(!(hips.y - y > .03), `lifted ${(hips.y - y).toFixed(2)} m up ${t - e.tick} ticks into the fall`); y = hips.y; }
});

test('the blade goes away and comes into the hand again and does not flip on the way', async () => {
  const r = ladders(4);
  for (const id of ['footman-1', 'captain-1']) {
    const { e, w, seen } = await crossing(r, id), art = w.painter.people as unknown as { draw(...a: unknown[]): void; put(item: string, m: Matrix4, ...x: unknown[]): void }, { draw, put } = art, now = new Vector3(), end = seen.at(-1)!.tick; let mine = false, was: Vector3 | undefined;
    art.draw = function (...a) { mine = a[25] === id; draw.apply(this, a); mine = false; };
    art.put = function (item, m, ...x) { if (mine && item === 'sword') now.setFromMatrixColumn(m, 2).normalize(); put.call(this, item, m, ...x); };
    for (let t = e.tick + 3; t < end + 40; t++) {
      w.see(t); if (was) assert.ok(now.angleTo(was) < .7, `${id}: the blade turns by ${(now.angleTo(was) * 57.3).toFixed(0)} degrees in a tick at ${t}`); was = now.clone();
    }
  }
});

test('a jump to a bearer who has turned along his ladder shows his legs as they were', async () => {
  const r = ladders(4);
  for (const id of ['ladderman-1', 'ladderman-2']) {
    const w = await watch(r, id), seen = new Map<number, Vector3[]>(); for (let t = 1; t <= 180; t++) { const d = w.see(t); if (d) seen.set(t, d.boots); }
    for (const t of [120, 140, 160, 180]) (await watch(r, id)).see(t)!.boots.forEach((v, k) => { const n = v.distanceTo(seen.get(t)![k]); assert.ok(n < .15, `${id}: boot ${k} is ${n.toFixed(2)} m off at ${t}`); });
  }
});

test('across a broad top he hurries on hands and feet, sits on the edge no longer than he must, shoves off and drops, and not on to the spot of the one before', async () => {
  const r = record(D('timber', [...stones(4), ...stones(4, -3.28)]), yard([{ t: 0, type: 'ladder', count: 2 }, { t: 0, type: 'orc', count: 1 }, { t: 0, type: 'captain', count: 1 }, { t: 0, count: 2 }]), 1500), spots: number[] = [];
  for (const id of ['ladderman-1', 'footman-1']) {
    const { e, w, seen } = await crossing(r, id), way = [...(w.painter.overWall as unknown as { ways: Map<unknown, { wide: number; off: number; top: number; z: number } | null> }).ways].find(([k]) => k === e)![1]!, over = seen.filter(s => s.d.hips.y > way.top + .2 && s.tick < way.off);
    let high = 0, knees = 0, n = 0; for (const { d } of over) if (way.z - d.hips.z > .55 && way.z - d.hips.z < way.wide - .65) { n++; high = Math.max(high, ...d.hands.map(h => h.y - way.top)); if (d.knees.every(k => k.y > way.top + .1)) knees++; }
    assert.ok(n > 10 && high > .1 && knees > .4 * n, `${id}: ${way.wide.toFixed(2)} m wide, hands ${high.toFixed(2)} m up at most, knees off the ground on ${knees} of ${n} ticks`);
    // One hand at least stands still on the stone while the hips go on over it, instead of both sliding along.
    let slid = 0; for (let i = 1; i < over.length; i++) { const at = way.z - over[i].d.hips.z; if (over[i].tick - over[i - 1].tick !== 1 || at < 0 || at > way.wide - .65 || Math.abs(over[i].d.hips.z - over[i - 1].d.hips.z) < .012) continue; if (Math.min(...over[i].d.hands.map((h, j) => Math.hypot(h.x - over[i - 1].d.hands[j].x, h.z - over[i - 1].d.hands[j].z))) > .013) slid++; }
    assert.ok(slid < 5, `${id}: both hands slide along on ${slid} ticks`);
    // Let go at the height of the edge, not lowered to arm's length first; belly down he hangs still for a moment.
    const at = seen.findIndex(s => s.tick >= way.off), y = (i: number) => seen[at + i].d.hips.y; assert.ok(y(0) > way.top || Math.abs(y(0) - y(-8)) < .04, `${id} is still being let down as he lets go`);
    assert.ok(y(-10) - y(0) < .06, `${id} sinks ${(y(-10) - y(0)).toFixed(2)} m before he lets go`); spots.push(seen[at + 30].d.hips.x - seen[at].d.hips.x);
  }
  assert.ok(spots.some(s => Math.abs(s) > .15), `both come straight down: ${spots.map(s => s.toFixed(2))}`);
});
test('the sword stays at his hip until he is down, and leaves it only with his hand on the hilt', async () => {
  const r = ladders(4), id = 'footman-1', { w, seen } = await crossing(r, id), art = w.painter.people as unknown as { draw(...a: unknown[]): void; put(item: string, m: Matrix4, ...x: unknown[]): void }, { draw, put } = art, sword = new Matrix4(); let mine = false;
  art.draw = function (...a) { mine = a[25] === id; draw.apply(this, a); mine = false; };
  art.put = function (item, m, ...x) { if (mine && item === 'sword') sword.copy(m); put.call(this, item, m, ...x); };
  const end = seen.at(-1)!.tick; let home: Vector3 | undefined, drawn = 0;
  for (let t = end - 110; t < end + 40; t++) {
    const d = w.see(t)!, hilt = new Vector3().setFromMatrixPosition(sword), at = hilt.clone().applyMatrix4(d.chest.clone().invert());
    if (!home) { home = at; assert.ok(hilt.distanceTo(d.hips) < .4, `the hilt hangs ${hilt.distanceTo(d.hips).toFixed(2)} m from his hips`); }
    if (at.distanceTo(home) < .03) { assert.equal(drawn, 0); continue; }
    drawn++; assert.ok(d.hips.y < 1.2, `draws it at ${t}, still up on the wall`); assert.ok(hilt.distanceTo(d.hands[0]) < .16, `the hand is ${hilt.distanceTo(d.hands[0]).toFixed(2)} m from the hilt at ${t}`);
  }
  assert.ok(drawn > 20, 'never drawn');
});
test('in the drop the air takes his arms out to the sides, his heels are drawn up under him, and the shield comes round only with his hand on it', async () => {
  const r = ladders(4), id = 'footman-1', { w, seen } = await crossing(r, id), art = w.painter.people as unknown as { draw(...a: unknown[]): void; put(item: string, m: Matrix4, ...x: unknown[]): void }, { draw, put } = art, board = new Matrix4(); let mine = false;
  art.draw = function (...a) { mine = a[25] === id; draw.apply(this, a); mine = false; };
  art.put = function (item, m, ...x) { if (mine && item === 'round') board.copy(m); put.call(this, item, m, ...x); };
  const end = seen.at(-1)!.tick; let home: Vector3 | undefined, falls = 0, turned = 0, flung = 0, was = 9, fold = 9;
  for (let t = end - 110; t < end + 40; t++) {
    const d = w.see(t)!, chest = d.chest.clone().invert(), at = new Vector3().setFromMatrixPosition(board).applyMatrix4(chest); home ??= at;
    const down = was - d.hips.y; was = d.hips.y; if (down > .035 && down < .08) { falls++; for (const h of d.hands) { const p = h.clone().applyMatrix4(chest); assert.ok(p.z > -.36, `at ${t} a hand is ${(-p.z).toFixed(2)} m behind his back`); flung = Math.max(flung, Math.abs(p.x)); } fold = Math.min(fold, ...d.boots.map(b => b.distanceTo(d.hips))); }
    if (at.distanceTo(home) > .06 && at.z < .1) { turned++; const far = d.hands[1].distanceTo(new Vector3().setFromMatrixPosition(board)); assert.ok(far < .36, `the shield turns at ${t} with the hand ${far.toFixed(2)} m from the middle of it`); }
  }
  assert.ok(falls > 4 && fold < .4 && flung > .4, `${falls} ticks in the air, boots ${fold.toFixed(2)} m from the hips, hands ${flung.toFixed(2)} m out`); assert.ok(turned > 4, 'the shield stays on his back');
});
test('let down by his arms he hangs with bent knees and his soles to the wall, not stretched like a plank', async () => {
  const { seen } = await crossing(ladders(6), 'footman-2'), hangs = seen.filter(({ d }) => d.hands.every(h => Math.abs(h.y - 3) < .2) && d.hips.y < 2.75 && d.hips.y > 2.1 && d.hips.z < Z); let long = 0;
  for (const { d } of hangs) long = Math.max(long, d.boots[0].distanceTo(d.hips) + d.boots[1].distanceTo(d.hips));
  assert.ok(hangs.length > 8 && long < 1.38, `${hangs.length} ticks, both legs ${long.toFixed(2)} m long`);
});

test('a ladder on two shoulders goes up and down with each of them, and lies there after a jump in the recording', async () => {
  const r = ladders(4), ids = ['ladderman-1', 'ladderman-2'], men = await Promise.all(ids.map(id => watch(r, id))), slot = ids.map(id => r.bodies.findIndex(b => b?.id === id)), gaps: number[][] = [[], []], jogs: number[][] = [[], []];
  const rail = (k: number, w: typeof men[0], d: Drawn) => { const g = w.painter['rails'], h = g.hold(slot[k]), m = h && h.shoulder > .99 ? g.carried(h.slot) : undefined; if (!m) return; const e = m.elements, s = d.arms[0].clone().lerp(d.arms[1], .5); return { s: s.y, y: e[13] + e[5] * ((s.x - e[12]) * e[4] + (s.z - e[14]) * e[6]) }; };
  let last = 0, y = 0;
  for (let t = 60; t < 400; t++) men.forEach((w, k) => { const d = w.see(t), at = d && d.code === ANIM.carry && rail(k, w, d); if (!at || t < 105) return; gaps[k].push(at.y - at.s); jogs[k].push(at.s); if (!k) { last = t; y = at.y - at.s; } });
  gaps.forEach((g, k) => { assert.ok(g.length > 60, `${ids[k]} had it on his shoulder for ${g.length} ticks`); const range = (a: number[]) => Math.max(...a) - Math.min(...a); if (process.env.SHOW) console.log(g.length, range(g), range(jogs[k])); assert.ok(range(jogs[k]) > .03); assert.ok(range(g) < .03, `the ladder moves by ${range(g)} on the shoulder of ${ids[k]}`); });
  const w = await watch(r, ids[0]), cold = rail(0, w, w.see(last)!)!; assert.ok(Math.abs(cold.y - cold.s - y) < .03, `after a jump it is ${cold.y - cold.s - y} m off his shoulder`);
});
test('as he lets himself drop his heels come up from where they hang, not in one kick', async () => {
  const { seen } = await crossing(ladders(4), 'footman-1'); let kick = 0, at = 0, feet: Vector3[] = [];
  for (const { d, tick } of seen) { const now = d.boots.map(b => b.clone().sub(d.hips)); feet.forEach((f, i) => { const by = f.distanceTo(now[i]); if (by > kick) { kick = by; at = tick; } }); feet = now; }
  assert.ok(kick < .13, `a heel jumps ${kick.toFixed(2)} m at ${at}`);
});
test('from a wall higher than himself he turns round, hangs by both hands facing it and drops, his arms never behind his back', async () => {
  const r = ladders(5);
  for (const id of ['ladderman-1', 'footman-1']) {
    const { seen } = await crossing(r, id), near = (d: Drawn) => d.hands.every(h => Math.abs(h.y - 2.5) < .2 && Math.abs(h.z - Z) < .5), hangs = seen.filter(({ d }) => near(d) && d.hips.y < 2.2 && d.hips.z < Z - .3);
    assert.ok(hangs.length > 8, `${id} hangs by his hands for ${hangs.length} ticks`); const front = new Vector3();
    for (const { d, tick } of hangs) assert.ok(front.setFromMatrixColumn(d.chest, 2).normalize().z > .7, `${id} hangs with his back to the wall at ${tick}`);
    for (const { d, tick } of seen) if (d.hips.z < Z - .3 && d.hips.y > 1.1 && d.hips.y < 2.2) { const back = d.chest.clone().invert(); for (const h of d.hands) { const z = h.clone().applyMatrix4(back).z; assert.ok(z > -.12, `${id} has a hand ${(-z).toFixed(2)} m behind his back at ${tick}`); } }
  }
});
test('he turns on the wall with his shins tucked under him, one leg after the other, and hangs where there is stone for both hands', async () => {
  // Rock ends at x -2.8, and the ladder comes up beside that end.
  const r = record(layout('ladders', 1, 11, row('post', 7, -2.325, .775, -.6), SCENARIOS.ladders.terrain), SCENARIOS.ladders, 1400), side = new Vector3();
  for (const id of ['ladderman-1', 'footman-3']) {
    const { seen } = await crossing(r, id); let turns = 0, hangs = 0, was: Vector3 | undefined;
    for (const { d, tick } of seen) {
      const up = new Vector3().setFromMatrixColumn(d.chest, 1).normalize(); if (was && d.hips.z < -1.5) assert.ok(up.distanceTo(was) < .17, `${id} tips by ${up.distanceTo(was).toFixed(2)} in a tick at ${tick}`); was = up;
      side.setFromMatrixColumn(d.chest, 0).normalize(); const far = (b: Vector3) => Math.hypot(b.x - d.hips.x, b.z - d.hips.z);
      if (d.hips.y > 2.6 && Math.abs(side.z) > .55) { turns++; assert.ok(Math.min(...d.boots.map(far)) < .5 && d.boots.every(b => far(b) < .62), `${id} turns with both legs out, ${d.boots.map(b => far(b).toFixed(2))} m from his hips at ${tick}`); }
      if (d.hips.y < 2.2 && d.hips.z < -1.9 && d.hands.every(h => Math.abs(h.y - 2.4) < .15)) { hangs++; assert.ok(d.hands.every(h => h.x < -2.95), `${id} holds on to the air at ${tick}: ${d.hands.map(h => h.x.toFixed(2))}`); }
    }
    assert.ok(turns > 12 && hangs > 8, `${id}: ${turns} ticks turning, ${hangs} hanging`);
  }
});

test('the two under a ladder walk out of step, and the free arm swings', async () => {
  const r = ladders(4), w = await watch(r, 'ladderman-1'), walks = (w.painter as unknown as { walks: Map<number, { phase: number }> }).walks, slot = (id: string) => r.bodies.findIndex(b => b?.id === id);
  let apart = 1, back = 0, ahead = 0;
  for (let t = 100; t < 230; t++) {
    const d = w.see(t)!, u = Math.abs(walks.get(slot('ladderman-1'))!.phase - walks.get(slot('ladderman-2'))!.phase) % 1, [x, , z] = new Vector3().setFromMatrixColumn(d.chest, 2).normalize(), free = d.hands[0].y < d.hands[1].y ? 0 : 1;
    const by = (d.hands[free].x - d.arms[free].x) * x + (d.hands[free].z - d.arms[free].z) * z; apart = Math.min(apart, u, 1 - u); back = Math.min(back, by); ahead = Math.max(ahead, by);
  }
  assert.ok(apart > .25, `only ${apart.toFixed(2)} of a stride apart`);
  assert.ok(ahead - back > .5, `the free hand swings ${(ahead - back).toFixed(2)} m`);
});
