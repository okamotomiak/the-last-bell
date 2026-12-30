import assert from 'node:assert/strict';
import test from 'node:test';
import { Euler, Matrix4 } from 'three';
import { hypot2, hypot3 } from '../src/game/hypot.ts';
import { frameAt, indexOf, newRecording, peopleOf, pose, POSE, rootId, whereabouts, type Recording } from '../src/game/recording.ts';
import { floorsAt, heightOn, stainHeight } from '../src/game/view/contact.ts';
import { Duels } from '../src/game/view/duels.ts';
import { joint } from '../src/game/view/engines.ts';
import { pen } from '../src/game/view/batch.ts';
import { Rest } from '../src/game/view/rest.ts';
import { ShardArt } from '../src/game/view/shardArt.ts';
import { rough, shatter, type Shard } from '../src/sim/shards.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { D } from './designs.ts';
import { RAPIER } from './lab.ts';

// What makes the drawing quicker has to give the very same numbers, to the last bit: a replay may not show anything else.
let n = 7; const rnd = () => (n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0, (n >>> 0) / 2 ** 32), any = () => (rnd() - .5) * 10 ** Math.floor(rnd() * 12 - 7);
const same = (a: ArrayLike<number>, b: ArrayLike<number>, what: string) => { assert.equal(a.length, b.length); for (let i = 0; i < a.length; i++) assert.ok(Object.is(a[i], b[i]), `${what}, number ${i}: ${a[i]} and ${b[i]}`); };

function battle(): Recording {
  const bp = D('sandbox', []); bp.seed = 5; bp.units = [-2, -.7, .7, 2].map((x, i) => ({ id: `${i % 2 ? 'knight' : 'guard'}-${i + 1}`, kind: i % 2 ? 'knight' : 'guard', x, y: 0, z: -.6, yaw: 0 }));
  const sc = { ...SCENARIOS.sandbox, groups: [], engines: [], impacts: [], duration: 20 }, sim = new Simulation(RAPIER, bp, sc, {});
  try {
    for (let i = 0; i < 420; i++) { if (i === 60 || i === 90) for (const x of [-2, -.6, .8, 1.9]) sim.units.recruit(i === 60 ? 'footman' : 'zombie', x, 1.2); sim.step(); }
    const { bodies, events, wounds, frames } = sim.drain(); return Object.assign(newRecording(1, bp, sc), { bodies, events, wounds, frames });
  } finally { sim.free(); }
}

test('hypot2 and hypot3 agree with Math.hypot to the last bit', () => {
  for (let i = 0; i < 200_000; i++) { const x = any(), y = any(), z = any(); assert.ok(Object.is(hypot2(x, y), Math.hypot(x, y)), `${x} ${y}`); assert.ok(Object.is(hypot3(x, y, z), Math.hypot(x, y, z)), `${x} ${y} ${z}`); }
  for (const x of [0, -0, 1, NaN, Infinity, -Infinity, 1e-320, 1e300]) for (const y of [0, -0, 3, NaN, Infinity, 1e-320, -1e300]) { assert.ok(Object.is(hypot2(x, y), Math.hypot(x, y))); assert.ok(Object.is(hypot3(x, y, x), Math.hypot(x, y, x))); }
});

test('a joint is its parent times a turn and a move, to the last bit', () => {
  const parent = new Matrix4(), turn = new Matrix4(), out = new Matrix4(), by = () => rnd() < .4 ? 0 : rnd() < .1 ? -0 : (rnd() - .5) * 7;
  for (let i = 0; i < 20_000; i++) {
    parent.makeRotationFromEuler(new Euler(by(), by(), by(), 'YXZ')).setPosition(any(), any(), any()); const [x, y, z, a, b, c] = [by(), by(), by(), by(), by(), by()], k = i % 9 ? 1 : 1.3;
    turn.makeRotationFromEuler(new Euler(a, b, c, 'YXZ')).scale({ x: k, y: k, z: k } as never).setPosition(x, y, z); const right = new Matrix4().multiplyMatrices(parent, turn);
    if (i % 2) joint(out, parent, x, y, z, a, b, c, k); else joint(out.copy(parent), out, x, y, z, a, b, c, k); // its own parent, too
    same(out.elements, right.elements, `joint ${i}`);
  }
});

test('the id a piece came from is the same however often it is asked for', () => {
  for (const [id, root] of [['post-6ab', 'post-6'], ['frame-beam-1a', 'frame-beam-1'], ['ashlar-3-12', 'ashlar-3'], ['bell', 'bell'], ['stone-ring-4b', 'stone-ring-4']]) for (let i = 0; i < 3; i++) assert.equal(rootId(id), root);
});

test('one person worked out alone stands on guard as among all the others', () => {
  const r = battle(), ix = indexOf(r), all = new Duels(), alone = new Duels(), at = new Float32Array(POSE), spot = new Float64Array(2), people: readonly number[] = peopleOf(r), last = r.frames.at(-1)!.tick;
  assert.deepEqual(people, r.bodies.flatMap((b, i) => b?.kind === 'unit' ? [i] : [])); assert.ok(people.length >= 12); let fights = 0;
  for (let tick = 5; tick < last; tick += 7.3) {
    const fi: number = frameAt(r, tick); all.prepare(r, ix, tick, fi);
    for (const i of people as number[]) { const { slot, id }: { slot: number; id: string } = r.bodies[i]; assert.equal(whereabouts(r, slot, tick, fi, spot), pose(r, slot, tick, fi, at)); if (whereabouts(r, slot, tick, fi, spot)) same(Float32Array.from(spot), [at[0], at[2]], id);
      alone.prepare(r, ix, tick, fi, slot); const a = all.get(slot); fights += +!!a; assert.deepEqual(alone.get(slot), a, `${id} at ${tick}`); }
  }
  assert.ok(fights > 100, `${fights} times on guard`);
});

test('floors read once give every stain the height it had', () => {
  // as it was worked out before, stain by stain
  const before = (r: Recording, tick: number, fi: number, x: number, base: number, z: number, radius: number) => {
    const pad = radius * .85; if (Math.abs(base) < .14) return 0; if (base < -.14) return null; const p = new Float32Array(POSE);
    for (const b of r.bodies) { if (b?.kind !== 'board' || b.born > tick || b.died <= tick || !pose(r, b.slot, tick, fi, p)) continue; const [cx, cy, cz, qx, qy, qz, qw] = p, [w, h, d] = b.dims, up = 1 - 2 * (qx * qx + qz * qz); if (up < .999 || Math.abs(cy + h / 2 - base) > .14) continue;
      const dx = x - cx, dz = z - cz, cos = 1 - 2 * qy * qy, sin = 2 * qw * qy; if (Math.abs(dx * cos - dz * sin) + pad > w / 2 || Math.abs(dx * sin + dz * cos) + pad > d / 2) continue; return cy + (h / 2 - 2 * ((qx * qy - qw * qz) * dx + (qy * qz + qw * qx) * dz)) / up; }
    return null;
  };
  const r = battle();
  const bodies = r.bodies.map(b => b && b.kind === 'unit' ? { ...b, kind: 'board' as const, dims: [1.1, 2 * (b.dims[0] + b.dims[1]), 1.1] as [number, number, number] } : b), s = { ...r, bodies } as Recording; let found = 0;
  for (const tick of [20, 100, 300]) { const fi = frameAt(s, tick), floors = floorsAt(s, tick, fi), at = new Float32Array(POSE);
    for (const b of bodies) { if (!b || !pose(s, b.slot, tick, fi, at)) continue; for (const [dx, dz, up] of [[0, 0, 0], [.3, -.2, .05], [.9, 0, 0], [0, 0, .5]]) { const base = at[1] + b.dims[1] / 2 + up, y = heightOn(s, floors, at[0] + dx, base, at[2] + dz, .2); assert.ok(Object.is(y, before(s, tick, fi, at[0] + dx, base, at[2] + dz, .2))); assert.equal(y, stainHeight(s, tick, fi, at[0] + dx, base, at[2] + dz, .2)); found += +(y !== null && y !== 0); } } }
  assert.ok(found > 10, `${found} found`);
});

test('shards put in one by one while a wall comes down are the same as all of them made anew', () => {
  const live = new ShardArt(), m = new Matrix4(), tint = new Map<Shard, number[]>(); let list: Shard[] = [], turns = 0;
  const draw = (art: ShardArt) => { art.begin(); for (const s of list) { [pen.r, pen.g, pen.b] = tint.get(s)!; art.put(s, m); } art.end(); };
  const more = (i: number) => { const s = rough([.6 + rnd() * .4, .4, .4], i + 1), all = [s, ...shatter(s, [.1, 0, .1], 3, i + 1)]; for (const x of all) tint.set(x, [rnd(), rnd(), rnd()]); return all; };
  for (let i = 0; i < 60; i++) {
    const what = i % 6; if (what < 3) list = [...list, ...more(i)]; else if (what === 3) list = list.filter(() => rnd() > .1); else if (what === 4) tint.set(list[Math.floor(rnd() * list.length)], [rnd(), rnd(), rnd()]); else if (i % 12 === 5) list = [...more(i), ...list]; else live.fine = !live.fine;
    draw(live); const anew = new ShardArt(); anew.fine = live.fine; draw(anew); const a = live.mesh.geometry, b = anew.mesh.geometry, n = b.drawRange.count; assert.equal(a.drawRange.count, n); assert.ok(n > 0);
    for (const k of ['position', 'normal', 'aCol', 'aHalf', 'aS', 'aId']) { const { array, itemSize } = b.attributes[k]; same((a.attributes[k].array as Float32Array).subarray(0, n * itemSize), (array as Float32Array).subarray(0, n * itemSize), `${k}, change ${i}`); } anew.dispose(); turns++;
  }
  list = []; draw(live); assert.equal(live.mesh.visible, false); assert.equal(turns, 60); live.dispose();
});

test('a paused picture is left alone only once nothing has changed for a while, and made again now and then', () => {
  const rest = new Rest(), rec = {}, go = (now: unknown[], busy = false) => rest.still(now, busy); let left = 0;
  for (let i = 0; i < 45; i++) assert.equal(go([rec, 5, []]), false, `picture ${i}`);
  for (let i = 0; i < 60; i++) left += +go([rec, 5, []]); assert.equal(left, 50); // the empty list is another one each time
  assert.equal(go([rec, 6, []]), false); for (let i = 0; i < 44; i++) assert.equal(go([rec, 6, []]), false);
  while (!go([rec, 6, []])); assert.equal(go([rec, 6, [1]]), false); while (!go([rec, 6, null])); assert.equal(go([rec, 6, null], true), false); assert.equal(go([rec, 6, null]), false); assert.equal(go([rec, 6]), false);
});
