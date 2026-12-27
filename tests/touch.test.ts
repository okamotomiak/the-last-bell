// Fingers on the yard: what a movement of one or two of them means. Run: npm test
import assert from 'node:assert/strict';
import test from 'node:test';
import { BUILDS } from '../src/sim/fortifications.ts';
import { SPEC, UNIT_SPEC } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { WALL, ghosts, isPlacing, spotFor, type Aim, type Tool } from '../src/game/editing.ts';
import { Pair, REACH, gripUnder, gripsAt, still, stretches, wrap, type Move, type XY } from '../src/game/view/touch.ts';

/** Moves both fingers in steps, one report per finger as a browser sends them, and adds up what came out. */
function go(a: XY, b: XY, a2: XY, b2: XY, n = 20): Move {
  const p = new Pair(a, b), sum = still(), mix = (f: XY, t: XY, i: number): XY => [f[0] + (t[0] - f[0]) * i / n, f[1] + (t[1] - f[1]) * i / n]; let A = a, B = b;
  const add = (m: Move) => { sum.x += m.x; sum.y += m.y; sum.k *= m.k; sum.turn += m.turn; sum.tilt += m.tilt; };
  for (let i = 1; i <= n; i++) { A = mix(a, a2, i); add(p.move(A, B)); B = mix(b, b2, i); add(p.move(A, B)); } return sum;
}
test('two fingers apart come closer, together they back off, and neither turns or tilts', () => {
  const near = go([300, 200], [400, 200], [200, 200], [500, 200]), far = go([200, 200], [500, 200], [300, 200], [400, 200]);
  assert.ok(near.k < .4 && far.k > 2.4, `${near.k} ${far.k}`); for (const m of [near, far]) { assert.equal(m.turn, 0); assert.equal(m.tilt, 0); assert.ok(Math.abs(m.x) < 6 && Math.abs(m.y) < 1); }
});
test('two fingers sideways slide the ground', () => { const m = go([300, 200], [400, 210], [420, 200], [520, 210]); assert.ok(m.x > 100 && m.x < 121, `${m.x}`); assert.equal(m.tilt, 0); assert.ok(Math.abs(m.turn) < .01 && Math.abs(m.k - 1) < .1); });
test('two fingers side by side up or down tilt and do nothing else', () => {
  for (const d of [90, -90]) { const m = go([300, 200], [420, 205], [303, 200 + d], [421, 205 + d]); assert.ok(m.tilt * Math.sign(d) > 70, `${m.tilt}`); assert.deepEqual([m.x, m.y, m.k, m.turn], [0, 0, 1, 0]); }
});
test('a twist turns the view, and the small one that comes with every pinch does not', () => {
  const round = (deg: number): [XY, XY] => { const a = deg * Math.PI / 180, x = Math.cos(a) * 80, y = Math.sin(a) * 80; return [[400 - x, 200 - y], [400 + x, 200 + y]]; }, spin = (to: number) => { const p = new Pair(...round(0)), sum = still(); for (let d = 1; d <= to; d++) { const m = p.move(...round(d)); sum.turn += m.turn; sum.tilt += m.tilt; } return sum; };
  assert.ok(spin(60).turn > .7 && spin(60).turn < 1.05); assert.equal(spin(60).tilt, 0); assert.equal(spin(6).turn, 0);
});
test('turning past half a circle goes the short way', () => { assert.ok(Math.abs(wrap(Math.PI + .1) + Math.PI - .1) < 1e-9); assert.equal(wrap(.5), .5); });
test('what is drawn out into a row has a second grip, what stands alone has not', () => {
  const sc = SCENARIOS.sandbox, bp = { ...sc.starter, pieces: [], units: [], fastenings: [] }, b = sc.build, at = (dx: number, dz: number): Aim => ({ x: (b.x0 + b.x1) / 2 + dx, y: 0, z: (b.z0 + b.z1) / 2 + dz, n: [0, 1, 0], id: null });
  for (const tool of [...Object.keys(SPEC), ...Object.keys(UNIT_SPEC), ...Object.keys(BUILDS), 'arch'] as Tool[]) {
    if (!isPlacing(tool)) continue; const brush = { tool, yaw: 0, roll: null, lift: 0, fastenWith: 'rope' as const, wall: WALL }, count = (dx: number, dz: number) => JSON.stringify(ghosts(brush, spotFor(brush, at(0, 0), bp, sc), spotFor(brush, at(dx, dz), bp, sc), bp, sc)).split('"kind"').length;
    assert.equal(stretches(tool, WALL), count(4, 0) !== count(0, 0) || count(0, 4) !== count(0, 0), tool);
  }
  for (const t of ['select', 'erase', 'fasten'] as const) assert.ok(!stretches(t), t); assert.ok(!stretches('logroll', { swing: 'beam' }));
});
test('the grips keep off the piece, off each other and on the screen, wherever it stands', () => {
  for (const [w, h] of [[844, 346], [667, 331], [1024, 600]]) for (let x = 0; x <= w; x += 31) for (let y = 0; y <= h; y += 23) for (const f of [null, [x + 90, y - 30], [x, y], [x - 60, y + 40]] as (XY | null)[]) {
    const g = gripsAt([x, y], f, w, h, 70); for (const p of [g.move, g.stretch]) if (p) assert.ok(p[0] >= 28 && p[0] <= w - 28 && p[1] >= 28 && p[1] <= h - 28);
    if (g.stretch) assert.ok(Math.hypot(g.move[0] - g.stretch[0], g.move[1] - g.stretch[1]) >= 48, `${x} ${y} ${f} in ${w}x${h}`);
    assert.equal(gripUnder(g.move, g), 'move'); if (g.stretch) assert.equal(gripUnder(g.stretch, g), 'stretch');
  }
  assert.equal(gripUnder([0, 0], null), null); assert.equal(gripUnder([400, 100 + REACH + 1], { move: [400, 100], stretch: null }), null);
});
