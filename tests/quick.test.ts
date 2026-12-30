import assert from 'node:assert/strict';
import test from 'node:test';
import { BufferGeometry, Euler, Float32BufferAttribute, Matrix4, TorusKnotGeometry } from 'three';
import { hypot2, hypot3 } from '../src/game/hypot.ts';
import { frameAt, indexOf, newRecording, peopleOf, pose, POSE, rootId, whereabouts, type Recording } from '../src/game/recording.ts';
import { cutBit } from '../src/game/view/bits.ts';
import { floorsAt, heightOn, stainHeight } from '../src/game/view/contact.ts';
import { Duels } from '../src/game/view/duels.ts';
import { joint } from '../src/game/view/engines.ts';
import { pen } from '../src/game/view/batch.ts';
import { Rest } from '../src/game/view/rest.ts';
import { ShardArt } from '../src/game/view/shardArt.ts';
import { rough, shatter, type Shard } from '../src/sim/shards.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { BITS, bitMiddle, type Bit } from '../src/sim/wreckage.ts';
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

test('shards put in and taken out while a wall comes down are drawn as if all of them were made anew', () => {
  const live = new ShardArt(), m = new Matrix4(), tint = new Map<Shard, number[]>(), spot = new Map<Shard, number>(); let list: Shard[] = [], most = 0, sent = 0;
  const draw = (art: ShardArt) => { art.begin(); for (const s of list) { [pen.r, pen.g, pen.b] = tint.get(s)!; art.put(s, m.makeTranslation(spot.get(s)!, 0, 0)); } art.end(); };
  const more = (i: number) => { const s = rough([.6 + rnd() * .4, .4, .4], i + 1), all = [s, ...shatter(s, [.1, 0, .1], 3, i + 1)]; for (const x of all) { tint.set(x, [rnd(), rnd(), rnd()]); spot.set(x, spot.size + 1); } return all; };
  // what the card would draw: for every shard still somewhere, by where it is, its corners in order
  const drawn = (art: ShardArt) => {
    const { attributes: a, drawRange } = art.mesh.geometry, rows = (art as unknown as { data: Float32Array }).data, all = new Map<number, number[]>(); assert.equal(drawRange.start, 0);
    for (let i = 0; i < drawRange.count; i++) { const row = a.aId.getX(i) * 24; if (!rows[row]) { assert.deepEqual([...rows.subarray(row, row + 16)], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]); continue; } const at = rows[row + 12]; let l = all.get(at); if (!l) all.set(at, l = []); for (const k of ['position', 'normal', 'aCol', 'aHalf', 'aS']) for (let c = 0; c < a[k].itemSize; c++) l.push(a[k].getComponent(i, c)); }
    return all;
  };
  for (let i = 0; i < 120; i++) {
    const what = i % 6; if (what < 3 && list.length < 90) list = [...list, ...more(i)]; else if (what === 3) list = list.filter(() => rnd() > .3); else if (what === 4) tint.set(list[Math.floor(rnd() * list.length)], [rnd(), rnd(), rnd()]); else if (i % 12 === 5) list = [...more(i), ...list, list[0]]; else live.fine = i % 36 !== 11;
    draw(live); const anew = new ShardArt(); anew.fine = live.fine; draw(anew); const a = drawn(live), b = drawn(anew); assert.equal(a.size, new Set(list).size); assert.equal(b.size, a.size);
    for (const [at, corners] of b) same(a.get(at)!, corners, `shard at ${at}, change ${i}`); most = Math.max(most, live.mesh.geometry.drawRange.count / anew.mesh.geometry.drawRange.count); sent++; anew.dispose();
  }
  assert.ok(most > 1 && most < 4, `holes: ${most}`); list = []; draw(live); assert.equal(live.mesh.visible, false); list = more(500); draw(live); assert.equal(drawn(live).size, 4); assert.equal(sent, 120); live.dispose();
});

test('a paused picture is left alone only once nothing has changed for a while, and made again now and then', () => {
  const rest = new Rest(), rec = {}, go = (now: unknown[], busy = false) => rest.still(now, busy); let left = 0;
  for (let i = 0; i < 45; i++) assert.equal(go([rec, 5, []]), false, `picture ${i}`);
  for (let i = 0; i < 60; i++) left += +go([rec, 5, []]); assert.equal(left, 50); // the empty list is another one each time
  assert.equal(go([rec, 6, []]), false); for (let i = 0; i < 44; i++) assert.equal(go([rec, 6, []]), false);
  while (!go([rec, 6, []])); assert.equal(go([rec, 6, [1]]), false); while (!go([rec, 6, null])); assert.equal(go([rec, 6, null], true), false); assert.equal(go([rec, 6, null]), false); assert.equal(go([rec, 6]), false);
});

/** As the bits of a gate were cut before: every corner read again for every bit. */
type Row = number[]; const PER = new Set(['iCol', 'iA', 'iB', 'iBow']);
function cutBefore(source: BufferGeometry, bit: Bit): BufferGeometry {
  const names = Object.keys(source.attributes).filter(k => !PER.has(k)), attrs = names.map(k => source.getAttribute(k)), offs: number[] = []; let width = 0; for (const a of attrs) { offs.push(width); width += a.itemSize; }
  const o = (k: string) => offs[names.indexOf(k)] ?? -1, oP = o('position'), oN = o('normal'), oC = o('aCol'), read = (i: number): Row => attrs.flatMap(a => Array.from({ length: a.itemSize }, (_, j) => a.getComponent(i, j)));
  const long = bit.upright ? 1 : 0, across = bit.upright ? 0 : 2, planes = [[across, bit.lo[across], 1], [across, bit.hi[across], -1], [long, bit.lo[long], 1], [long, bit.hi[long], -1]] as const;
  let tris: Row[][] = []; const n = source.index?.count ?? attrs[0].count; for (let i = 0; i < n; i += 3) tris.push([0, 1, 2].map(k => read(source.index ? source.index.getX(i + k) : i + k)));
  for (const [axis, at, side] of planes) {
    const next: Row[][] = [], edge: [Row, Row][] = [], far = (v: Row) => (v[oP + axis] - at) * side;
    for (const t of tris) {
      const poly: Row[] = [], seam: Row[] = [];
      for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], da = far(a), db = far(b); if (da >= 0) poly.push(a); if (da >= 0 !== db >= 0) { const u = da / (da - db), c = a.map((x, j) => x + (b[j] - x) * u); poly.push(c); seam.push(c); } }
      for (let k = 2; k < poly.length; k++) next.push([poly[0], poly[k - 1], poly[k]]);
      if (seam.length === 2) edge.push([seam[0], seam[1]]);
    }
    // Close the cut with a fan round its middle. A model ends on its own at a face that is not torn, and then nothing is cut there.
    if (edge.length > 2) {
      const mid = [0, 1, 2].map(j => edge.reduce((s, [a, b]) => s + a[oP + j] + b[oP + j], 0) / edge.length / 2), torn = axis === long, shade = torn ? 1.7 : 0.62;
      for (const [a, b] of edge) {
        const face = (v: Row, p: Row) => { const c = [...v]; for (let j = 0; j < 3; j++) { c[oP + j] = p[j]; if (oN >= 0) c[oN + j] = j === axis ? -side : 0; if (oC >= 0) c[oC + j] *= shade; } return c; };
        const A = a.slice(oP, oP + 3), B = b.slice(oP, oP + 3), u = [0, 1, 2].map(j => A[j] - mid[j]), w = [0, 1, 2].map(j => B[j] - mid[j]), j1 = (axis + 1) % 3, j2 = (axis + 2) % 3, out = (u[j1] * w[j2] - u[j2] * w[j1]) * -side > 0;
        next.push(out ? [face(a, mid), face(a, A), face(b, B)] : [face(a, mid), face(b, B), face(a, A)]);
      }
    }
    tris = next;
  }
  const geo = new BufferGeometry(), rows = tris.flat();
  names.forEach((k, i) => geo.setAttribute(k, new Float32BufferAttribute(rows.flatMap(v => v.slice(offs[i], offs[i] + attrs[i].itemSize)), attrs[i].itemSize)));
  const c = bitMiddle(bit); geo.translate(-c[0], -c[1], -c[2]); if (bit.upright) geo.rotateZ(-Math.PI / 2);
  geo.addGroup(0, rows.length, 0); return geo;
}

test('the bits of a gate are cut as they were', () => {
  const knot = new TorusKnotGeometry(1.2, .5, 90, 14), n = knot.attributes.position.count; knot.setAttribute('aCol', new Float32BufferAttribute(Float32Array.from({ length: n * 3 }, () => rnd()), 3)); knot.setAttribute('iA', new Float32BufferAttribute(new Float32Array(n), 1));
  for (const source of [knot, knot.toNonIndexed()]) for (const bit of [...BITS.gate, ...BITS.bridge]) { const a = cutBit(source, bit), b = cutBefore(source, bit); assert.deepEqual(Object.keys(a.attributes), Object.keys(b.attributes)); assert.deepEqual(a.groups, b.groups); for (const k in a.attributes) same(a.attributes[k].array, b.attributes[k].array, k); }
});
