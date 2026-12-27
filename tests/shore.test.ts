import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { bankMesh, dressing, nearest, sample, shoreField, type Look } from '../src/game/view/shore.ts';
import { sheets } from '../src/game/view/water.ts';
import { World, groundHeight } from '../src/game/view/world.ts';
import { MOAT, inRect, type Rect } from '../src/sim/model.ts';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { crossings } from '../src/game/view/places.ts';
import { waterline } from '../src/game/coast.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';

const look: Look = { tone: () => new T.Color('#657b4b'), mud: '#5d4c38', silt: '#2f3320', stones: ['#7d7a70'], reeds: true };
const at = (x: number, z: number): Rect => ({ x0: x, x1: x + 2, z0: z, z1: z + 2 });

test('distances match a plain search', () => {
  const w = 23, h = 17, marked = Uint8Array.from({ length: w * h }, (_, i) => +((i * 37) % 53 === 0)), d = nearest(marked, w, h);
  for (let i = 0; i < d.length; i++) {
    let best = Infinity;
    marked.forEach((m, k) => { if (m) best = Math.min(best, ((k % w) - (i % w)) ** 2 + (Math.floor(k / w) - Math.floor(i / w)) ** 2); });
    assert.equal(d[i], best);
  }
});

test('banks start level with the ground, stay inside the hole and leave water in every section', () => {
  const rects = [at(-4, 3), at(-2, 3), at(0, 3), at(0, 5), at(2, 3)], f = shoreField(rects);
  for (let x = -6; x <= 6; x += 0.21) for (let z = 1; z <= 9; z += 0.19) {
    const y = sample(f, x, z, 1);
    assert.ok(y <= 0 && y >= -MOAT.depth - 0.05);
    if (!rects.some((r) => inRect(r, x, z, 0.13))) assert.equal(y, 0);
  }
  for (const r of rects) assert.ok(sample(f, r.x0 + 1, r.z0 + 1, 1) < MOAT.water - 0.25);
  // sections that meet are one stretch of water, without a dam between them
  for (const x of [-2, 0, 2]) assert.ok(sample(f, x, 4, 1) < MOAT.water - 0.2);
  assert.ok(sample(f, 1, 5, 1) < MOAT.water - 0.2);
  const g = bankMesh(rects, f, look), p = g.attributes.position; g.computeBoundingBox();
  assert.deepEqual([g.boundingBox!.min.x, g.boundingBox!.max.x, g.boundingBox!.min.z, g.boundingBox!.max.z], [-4, 4, 3, 7]);
  for (let i = 0; i < p.count; i++) if (p.getX(i) === -4 || p.getZ(i) === 3) { assert.equal(p.getY(i), 0); assert.equal(g.attributes.normal.getY(i), 1); }
  assert.equal(sheets(rects).index!.count, 6 * rects.length);
});

test('a pebble does not move when a section is dug elsewhere', () => {
  const near = [at(-4, 3)], spots = (rects: Rect[]) => { const g = dressing(rects, shoreField(rects), look); return new Set(g ? Array.from({ length: g.attributes.position.count }, (_, i) => [0, 1, 2].map((k) => g.attributes.position.array[i * 3 + k].toFixed(3)).join()) : []); };
  const one = spots(near), two = spots([...near, at(8, 9)]);
  assert.ok(one.size > 0); for (const s of one) assert.ok(two.has(s));
});

test('the yard digs, changes and fills its moat, and leaves fixed water alone', () => {
  for (const id of ['timber', 'moat', 'lantern']) {
    const s = SCENARIOS[id], w = new World(s, true, 'low'), before = w.water;
    const names = () => { let n = 0; w.group.traverse((o) => { if (o.name.startsWith('Water') && o.visible) n++; }); return n; };
    const was = names();
    w.dig([]); assert.equal(names(), was);
    w.dig([at(-4, 3), at(-2, 3)]); assert.ok(w.water);
    const parts = w.group.children[0].children.length, mesh = w.water!.mesh.geometry;
    w.dig([at(-4, 3), at(-2, 3)]); assert.equal(w.water!.mesh.geometry, mesh);
    w.dig([at(-4, 3)]); w.dig([]); assert.equal(names(), was);
    assert.ok(w.group.children[0].children.length <= parts);
    if (before) assert.equal(w.water, before);
    w.dispose();
  }
});

test('the coast wanders but never into the yard', () => {
  const s = SCENARIOS.lantern, y = s.yard;
  for (let z = y.z0; z < y.z1; z += 0.7) { assert.equal(groundHeight(s, y.x1 - 0.1, z), 0); assert.ok(groundHeight(s, y.x1 + 5.5, z) < MOAT.water); }
});

test('the Ford is one river with stones to cross on, and a moat can still be dug beside it', () => {
  const s = survivalScenario(newSurvival('normal', 1, 'classic', false, 'ford')) as Parameters<typeof crossings>[0], level = waterline(s), over = crossings(s);
  assert.ok(level > MOAT.water && level < 0);
  assert.deepEqual(over.map((r) => [r.x0, r.x1]), [[-9.25, -6.75], [-1.75, 1.75], [6.75, 9.25]]);
  const w = new World(s, true, 'low'), f = (w as unknown as { shore: { field: Parameters<typeof sample>[0] } }).shore.field;
  // water everywhere along the middle, shallow where people cross and deep where they drown
  for (let x = -30; x <= 30; x += 0.25) {
    if (Math.abs(x) > 14) continue;
    const y = sample(f, x, 10.5, 1), dry = over.some((r) => inRect(r, x, 10.5));
    assert.ok(y < level); if (dry) assert.ok(y > level - 0.25); else if (!over.some((r) => inRect(r, x, 10.5, 2))) assert.ok(y < level - 0.8);
  }
  // the yard on both banks is level, also beside the wider arms outside
  for (let x = s.yard.x0 + 0.1; x < s.yard.x1; x += 0.4) for (const z of [7.5, 8.8, 12.2, 13.5]) assert.equal(sample(f, x, z, 1), 0);
  w.dig([at(-4, 3), at(-6, 7), at(-4, 7)]);
  const g = (w as unknown as { shore: { field: Parameters<typeof sample>[0] } }).shore.field;
  assert.ok(sample(g, -3, 4, 1) < level - 0.5); assert.ok(sample(g, -3, 4, 0) > 0.8);
  // Two neighbouring cuts open into the same river. The isolated cut still has a bank.
  for (const [x, z] of [[-4, 8], [-5, 9], [-4, 9], [-3, 9]]) {
    assert.ok(sample(g, x, z, 1) < level, `dry seam at ${x}, ${z}`);
  }
  assert.equal(sample(g, -3, 6, 1), 0);
  w.dig([]); w.dispose();
});

test('a moat dug into the cliff ends at its foot, and the hill over it stays whole', () => {
  const s = SCENARIOS.sandbox, y = s.yard, row = Array.from({ length: 12 }, (_, i) => ({ id: `moat-${i}`, ...at(y.x0 - 2 + i * 2, 3) }));
  const world = new World(s, false, 'low') as unknown as { dig(r: Rect[]): void; dispose(): void; rise(x: number, z: number): number; shore: { field: Parameters<typeof sample>[0] } };
  world.dig(row); const f = world.shore.field; let under = 0;
  for (let x = y.x0 - 2; x <= y.x1 + 2; x += 0.11) for (let z = 3.05; z < 5; z += 0.13) {
    const up = world.rise(x, z), cut = sample(f, x, z, 0);
    if (up > 0.5) { under++; assert.ok(cut <= 0.05, `the ground at ${x.toFixed(2)}, ${z.toFixed(2)} is ${up.toFixed(2)} m up and left out`); assert.ok(sample(f, x, z, 1) > 0); }
  }
  assert.ok(under > 100);
  for (const x of [y.x0 + 1, 0, y.x1 - 1]) assert.ok(sample(f, x, 4, 1) < MOAT.water - 0.2, `no water at ${x}`);
  world.dispose();
});
