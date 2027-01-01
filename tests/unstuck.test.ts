// The eight ways in which big raiders used to end up standing about for good.
import assert from 'node:assert/strict';
import test from 'node:test';
import { RAPIER, D, yard, posts, Simulation } from './people.lab.ts';
import { aboard } from '../src/sim/dornak.ts';
import { Nav, type Solid } from '../src/sim/nav.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import type { Blueprint, Rubble, Scenario, V3 } from '../src/sim/model.ts';
import type { Person } from '../src/sim/units.ts';

const steps = (s: Simulation, n: number) => { for (let i = 0; i < n; i++) s.step(); };
const stage = (bp: Blueprint, o: Partial<Scenario> = {}) => { const s = new Simulation(RAPIER, bp, yard([], { duration: 200, ...o })); steps(s, 95); s.drain(); return s; };
const until = (s: Simulation, f: () => unknown, most: number) => { let n = 0; while (n < most && !f()) { s.step(); n++; } assert.ok(f(), `not within ${most} ticks: ${s.units.list.map(u => `${u.id} ${u.state} ${u.reason} ${u.x.toFixed(1)},${u.y.toFixed(1)},${u.z.toFixed(1)}`).join('; ')}`); return n; };
const box = (id: string, c: V3, h: V3): Solid => ({ id, c, h, ax: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], moving: false, fixed: false });
const plan = (solids: Solid[], moats: Scenario['moats'] = []) => { const n = new Nav({ x0: -5, x1: 5, z0: -5, z1: 5 }, moats); n.giants = n.colossi = true; n.rebuild(solids, 0); return n; };
/** Lays someone down like that. */
const lay = (u: Person, x: number, y: number, z: number, q = { x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }) => { u.b.rb.setTranslation({ x, y, z }, true); u.b.rb.setRotation(q, true); u.b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); u.b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true); };

test('a troll and a golem keep their feet off the edge of the water, a man may walk along it', () => {
  const moat = { x0: -5, x1: 5, z0: 0, z1: 2 }, n = plan([], [moat]), at = n.cell(1, -.1), back = n.cell(1, -.4);
  assert.deepEqual([0, 1, 2, 3].map(k => n.blocked[k][at]), [0, 0, 1, 1]); assert.deepEqual([0, 1, 2, 3].map(k => n.blocked[k][back]), [0, 0, 0, 0]);
  // a drawbridge and a single deck of boards still carry everyone over
  for (const half of [1.2, .45]) { const b = plan([box('bridge-1', [0, 0, 1], [half, .1, 1.5])], [moat]); for (let k = 0; k < 4; k++) assert.ok(b.path(0, -4, 0, 4, .5, k, 1).ok, `size ${k} over a bridge ${2 * half} m wide`); }
  // a wall right on the bank is still theirs to break
  const w = plan([box('stone-1', [0, 1, -.25], [5, 1, .24]), box('bridge-1', [0, 0, 1], [1.2, .1, 1.5])], [moat]); for (const k of [2, 3]) assert.ok(w.path(0, -4, 0, 4, .5, k, 1, { through: () => 5 }).ok);
});

test('nobody plans a way between a wall and the rock when he is too wide for it', () => {
  // a wall from the left bank to a gap so wide at the right one
  const over = (gap: number, k: number) => plan([box('post-1', [-gap / 2, 1.5, 0], [5 - gap / 2, 1.5, .1])]).path(0, -4, 0, 4, .5, k, 1).ok;
  assert.deepEqual([.45, .65].map(g => over(g, 0)), [false, true]);
  assert.deepEqual([.58, .8].map(g => over(g, 1)), [false, true]);
  assert.deepEqual([.7, 1.1, 1.8].map(g => over(g, 3)), [false, false, true]); assert.deepEqual([.5, 1.1].map(g => over(g, 2)), [false, true]); assert.ok(over(.8, 0));
});

test('an axeman breaches the palisade instead of running into the cliff, and walks through a wider opening', () => {
  for (const gap of [.58, .83]) {
    const wall = Array.from({ length: 8 }, (_, i): ['post', number, number] => ['post', 5 - gap - .2 - i * .74, 0]);
    const s = stage(D('timber', wall), {
      yard: { x0: -5, x1: 5, z0: -9, z1: 9 },
      build: { x0: -4.9, x1: 4.9, z0: -6, z1: 3 },
      terrain: [{ c: [-3.3, 2, 0], h: [2, 2, .4] }],
    });
    try {
      const u = s.units.recruit('axeman', 3.4, 5);
      assert.equal(u.size, 1);
      assert.equal(s.units.war.reach(u), gap > 2 * u.r);
      until(s, () => u.z < -2, 950);
      assert.equal(s.drain().events.some(e => e.type === 'chop'), gap < 2 * u.r);
    } finally { s.free(); }
  }
});

test('a shove behind a row of posts makes a raider go back around the end', () => {
  const wall = Array.from({ length: 6 }, (_, i): ['post', number, number] => ['post', .9 + i * .74, .8]);
  for (let i = 0; i < 4; i++) wall.push(['post', .9, 1.54 + i * .74]);
  const s = stage(D('timber', wall), {
    yard: { x0: -5, x1: 5, z0: -9, z1: 9 },
    build: { x0: -4.9, x1: 4.9, z0: -6, z1: 3 },
    terrain: [],
  });
  try {
    const u = s.units.recruit('axeman', .1, 6);
    until(s, () => u.z < 4.7, 150);
    u.b.rb.applyImpulse({ x: u.mass * 6.7, y: 0, z: 0 }, true);
    until(s, () => u.x > 1.5 && u.z < 3.9, 150);
    until(s, () => u.x < .9, 420);
    assert.ok(u.z > 3.76, 'he must turn back past the end post');
    until(s, () => u.z < -2, 360);
    assert.ok(!s.drain().events.some(e => e.type === 'chop'));
  } finally { s.free(); }
});

test('the seam between two stones is no way through', () => {
  for (const x of [.11, .115, .12, .125, .13, .135, .14]) {
    const n = plan([-1, 1].map((s, i) => ({ ...box(`stone-${i + 1}`, [x + s * .47, .25, 0], [.46, .25, .25]), low: true })));
    for (let k = 0; k < 2; k++) for (let z = -.2; z < .2; z += .1) assert.ok(n.height[n.cell(x, z)] > .4, `the seam at ${x} reads as ground`);
  }
});

test('tall raiders only start wading back when submerged and can all leave by the same bank', () => {
  const s = stage(D('timber', []), { moats: [{ x0: -3, x1: 3, z0: 2, z1: 6 }] });
  try {
    for (const type of ['troll', 'siegeGiant', 'golem'] as const) {
      const u = s.units.recruit(type, 0, 9); steps(s, 30); assert.ok(u.hp > 0, `${type} is well on land`);
      assert.ok(!u.wadingBack);
      u.b.rb.setTranslation({ x: 0, y: u.hh + u.r - 1.4, z: 4 }, true);
      until(s, () => u.wadingBack, 5);
      until(s, () => !u.wadingBack && u.z > 6.25 && s.units.feet(u) > -.05, 300);
      assert.equal(u.hp, u.maxHp);
    }
  } finally { s.free(); }
});

test('fallen timber against the bell does not keep it from the raider beside it', () => {
  const slab: Rubble = { id: 'heap-1', from: 'stone', kind: 'stone', dims: [3, 1.7, .4], p: [0, .86, -5.7], q: [0, 0, 0, 1], cut: [false, false], wear: 0 };
  const bp = D('timber', []); bp.rubble = [slab]; const s = stage(bp);
  try {
    const b = s.body('heap-1')!, u = s.units.recruit('orc', 0, -5); assert.ok(b.shifted); until(s, () => u.state === 'capture', 90); assert.ok(u.z > s.pos(b)[2], 'from where he stood, with the stone in between');
  } finally { s.free(); }
});

test('a troll who has fallen into a cleft crawls out of it and gets up', () => {
  // wide enough to lie in, too narrow to walk
  const rocks = [-1, 1].map(k => ({ c: [k * .85, .4, 2] as V3, h: [.5, .4, 1] as V3 })), s = stage(D('timber', []), { terrain: [...yard([]).terrain, ...rocks] });
  try {
    const u = s.units.recruit('troll', 0, 6); steps(s, 20); s.units.topple(u, 'Slipped', null); lay(u, 0, .4, 2, { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 });
    until(s, () => u.state === 'recovering', 900); until(s, () => u.state !== 'recovering', 120); assert.ok(Math.abs(u.z - 2) > 1 && s.units.feet(u) < .1, `he stands at ${u.z.toFixed(2)}`); until(s, () => u.state === 'capture', 1500);
  } finally { s.free(); }
});

test('the riders of a Dornak kneeling between two waters come down on dry ground', () => {
  const s = stage(D('timber', []), { moats: [{ x0: 1.4, x1: 4, z0: -1, z1: 6 }, { x0: -4, x1: -1.4, z0: -1, z1: 6 }] });
  try {
    const u = s.units.recruit('dornak', 0, 2.5), crew = aboard(s.units, u); assert.equal(crew.length, 3);
    until(s, () => { u.mem.sx = u.x; u.mem.sz = u.z; u.mem.sat = -1e5; return u.deed?.kind === 'kneel'; }, 60);
    until(s, () => !aboard(s.units, u).length, 700); steps(s, 30); for (const o of crew) assert.ok(o.hp === o.maxHp && Math.abs(s.units.feet(o)) < .3, `${o.id} hp ${o.hp} at ${o.x.toFixed(2)},${s.units.feet(o).toFixed(2)}`);
  } finally { s.free(); }
});

test('a golem breaks a beam that hangs over its head', () => {
  const sc: Scenario = { ...SCENARIOS.arch, impacts: [], engines: [], seed: 1, duration: 80, groups: [{ type: 'golem', count: 1, t: 0 }] } as Scenario, s = new Simulation(RAPIER, { ...sc.starter!, version: 1, scenario: 'arch', seed: 1, units: [] } as never, sc);
  try { until(s, () => s.ended, 80 * 60); assert.match(s.result!.reason, /captured/); } finally { s.free(); }
});

test('a siege giant gives up a stone he cannot get to', () => {
  const bp = D('timber', posts(-2.4)); bp.rubble = [{ id: 'heap-1', from: 'stone', kind: 'stone', dims: [.92, .5, .5], p: [1, .26, -4.2], q: [0, 0, 0, 1], cut: [false, false], wear: 0 }]; const s = stage(bp);
  try {
    const u = s.units.recruit('siegeGiant', 0, 2); steps(s, 60); u.mem.job = 'break'; Object.assign(u.mem, { step: 'fetch', stone: 'heap-1', from: s.tick }); u.next = s.tick;
    until(s, () => u.mem.step !== 'fetch', 500);
  } finally { s.free(); }
});

test('danger from falling posts keeps the same inner and outer edges, including exact cell centres', () => {
  const n = plan([]), expected = new Float32Array(n.n);
  for (const [x, z, radius] of [[.125, -.125, 2.5], [4.75, -3.5, 1.7], [-5.2, 0, 2], [.125, .125, 0], [-.875, .375, 1.25]]) {
    n.splash(n.danger, x, z, radius, 3);
    for (let c = 0; c < n.n; c++) {
      const d = Math.hypot(n.x(c) - x, n.z(c) - z);
      if (d < radius) expected[c] += d < .7 * radius ? 3 : 1.5;
    }
    assert.deepEqual(n.danger, expected);
  }
});

test('the distance estimate belongs to just one search, even if the next path crosses it', () => {
  const n = plan([]), goal = (map: Nav, z: number) => map.path(-3, 0, 3, z, .2, 1, 37);
  for (const z of [-2, 0, 2, 4, 0, -2]) assert.deepEqual(goal(n, z), goal(plan([]), z));
});
