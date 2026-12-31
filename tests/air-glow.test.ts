import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { Particles } from '../src/game/view/particles.ts';
import { BESIDE } from '../src/game/view/airPass.js';
import { Glow, burning, glow, lanterns, panes } from '../src/game/view/airGlow.ts';

const eye = () => { const c = new THREE.PerspectiveCamera(45, 16 / 9, .15, 900); c.position.set(0, 2, 20); c.lookAt(0, 2, 0); c.updateMatrixWorld(); return c; };
test('a torch across the yard glows, a dark yard costs nothing', () => {
  const g = new Glow(), c = eye(); g.begin(c); assert.equal(g.strength, 0);
  g.at(3, 2, 0, .3); assert.equal(g.strength, 1);
  const x = new THREE.Vector3(3, 2, 0).project(c).x * .5 + .5; assert.ok(g.x0 < x && g.x1 > x && g.x1 - g.x0 < .05 && g.y0 < .5 && g.y1 > .5);
  g.begin(c); assert.equal(g.strength, 0, 'nothing is remembered');
});
test('what is behind the eye or beside the picture does not count, and what is around the eye fills it', () => {
  const g = new Glow(), c = eye(); g.begin(c); g.at(0, 2, 40, 1); g.at(30, 2, 0, 1); g.at(6, 2, 20, .3); assert.equal(g.strength, 0);
  g.at(0, 2, 20.2, 1); assert.deepEqual([g.x0, g.y0, g.x1, g.y1, g.strength], [0, 0, 1, 1, 1]);
});
test('a far spark fades in instead of popping', () => {
  const g = new Glow(), c = eye(), at = (r: number) => { g.begin(c); g.at(0, 2, 0, r); return g.strength; };
  let last = 0; const all = Array.from({ length: 60 }, (_, i) => at(i * .002)); for (const k of all) { assert.ok(k >= last && k - last < .2, `${last} to ${k}`); last = k; } assert.equal(all[0], 0); assert.equal(last, 1);
});
test('of the particles only those that shine count', () => {
  const g = new Glow(), c = eye(), P = [0, 2, 0, .3, 5, 2, 0, .3], S = new Array(8).fill(0), C = [.5, .4, .3, 1, 2, 1, .2, 1];
  g.begin(c); g.sparks(P, S, C, [0, 0, 0, 0, 2, 0, 0, 0], 2); assert.equal(g.strength, 0);
  g.sparks(P, S, C, [0, 0, 0, 0, 1, 0, 1, 0], 2); assert.equal(g.strength, 1); assert.ok(g.x0 > .55, 'only around the flame');
});
test('lit panes are found in a shape, at the hours when lamps burn', () => {
  const box = new THREE.BoxGeometry(1, 1, 1), n = box.attributes.position.count, kind = (k: number) => { const g = box.clone(); g.setAttribute('aS', new THREE.Float32BufferAttribute(new Array(n * 4).fill(k), 4)); return g; };
  assert.equal(panes(kind(2)), null); assert.ok(panes(kind(8))!.radius > .8);
  const m = new THREE.Mesh(kind(8)); m.position.set(0, 2, 0); m.updateMatrixWorld(); const c = eye();
  lanterns(m.geometry, m, .25); glow.begin(c); assert.equal(glow.strength, 0, 'by day');
  lanterns(m.geometry, m, 4); glow.begin(c); assert.equal(glow.strength, 1, 'at night'); glow.begin(c); assert.equal(glow.strength, 0);
  const many = new THREE.InstancedMesh(box.clone(), undefined, 2); many.setMatrixAt(0, new THREE.Matrix4().setPosition(0, 2, 0)); many.setMatrixAt(1, new THREE.Matrix4().setPosition(1, 2, 0));
  burning(many, .5); glow.begin(c); assert.equal(glow.strength, 1);
  many.geometry.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array([0, 1, 0, 0, 0, 1, 0, 0]), 4)); burning(many, .5); glow.begin(c); assert.equal(glow.strength, 0, 'cold coals');
});

test('a lit pane is told from a fire by how far it lifts alpha, and only its light is held down', () => {
  const read = (f: string) => fs.readFileSync(new URL('../src/game/view/' + f, import.meta.url), 'utf8'), grade = read('grade.js'), material = read('material.ts');
  const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const [, a, b] = grade.match(/hot=smoothstep\(([.\d]+),([.\d]+),s\.a-1\./)!.map(Number), [, c, d] = grade.match(/1\.-smoothstep\(([.\d]+),([.\d]+),s\.a-1\./)!.map(Number);
  const lamp = +material.match(/fGlow = c \* uLamp; fLit = ([.\d]+)/)![1] * .1, fire = .1, seen = (lift: number) => step(a, b, lift), held = (lift: number) => 1 - step(c, d, lift);
  assert.ok(seen(lamp) > .05 && seen(lamp) < .5, 'a lamp has a small halo'); assert.equal(held(lamp), 1);
  assert.equal(seen(fire), 1); assert.equal(held(fire), 0);
  const most = +grade.match(/const float LAMPS=([.\d]+)/)![1], shown = (l: number) => l - l * l / (l + most); // as in bloomed
  assert.ok(shown(.02) > .017, 'one alone keeps nearly all of its light'); for (const l of [1, 10, 1000]) assert.ok(shown(l) < most, 'many together do not add up');
});
test('runes keep a thin halo however near they are', () => {
  const grade = fs.readFileSync(new URL('../src/game/view/grade.js', import.meta.url), 'utf8'), most = +grade.match(/RUNES=([.\d]+)/)![1];
  assert.match(grade, /g\.g>g\.r\?vec3\([^)]*\)\*\(RUNES\/\(RUNES\+g\.g\)\)/);
  const shown = (l: number) => l * most / (l + most); assert.ok(shown(.005) > .0045, 'far off they still shine'); let last = 0; for (const l of [.02, .1, 1, 100]) { assert.ok(shown(l) > last && shown(l) < most); last = shown(l); }
});

test('blood and chips over a red mark are not taken for fire, and the dust is drawn over them', () => {
  const mk = () => Array.from({ length: 4 }, () => ({ array: new Float32Array(48), itemSize: 4, clearUpdateRanges() {}, addUpdateRange() {} })), a = mk(), sa = mk(), mesh = () => ({ count: 0, visible: false });
  const fx = Object.assign(Object.create(Particles.prototype), { n: 0, sn: 0, hn: 0, cap: 12, a, sa, b: a.map(x => x.array), sb: sa.map(x => x.array), ha: mk().map(x => x.array), mesh: mesh(), soft: mesh(), arrows: { end() {} } }) as { put: Particles['put']; end(): void; mesh: { count: number }; soft: { count: number } }, red = new THREE.Color('#a01010');
  for (const type of [0, 1.8, 9.5, 2, 3, 0, 5]) fx.put(type, type, 1, 0, .1, red, 1); fx.put(1, 0, 1, 0, .3, red, 1, 1); fx.put(3, 0, 1, 0, .05, red, 1, .8); fx.end();
  assert.deepEqual([fx.mesh.count, fx.soft.count], [2, 7], 'only what shines is drawn where the glow looks');
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(i => +sa[3].array[i * 4].toFixed(2)), [1.8, 2, 3, 5, 0, 9.5, 0]); assert.equal(sa[0].array[5 * 4], 9.5, 'each keeps its own place');
});

test('the slope of a surface is taken between pixels of one model, also while two levels are mixed', () => {
  // the shader's own grid, said again in numbers: see bayer in material.ts
  const material = fs.readFileSync(new URL('../src/game/view/material.ts', import.meta.url), 'utf8'), line = material.match(/float bayer\(vec2 p\) \{.*return (.*?); \}/)![1];
  assert.equal(line, '(4.0 * (2.0 * abs(a.x - a.y) + a.y) + 2.0 * abs(b.x - b.y) + b.y + 0.5) / 16.0', 'the grid has changed, so look again how far apart its halves lie');
  const bayer = (x: number, y: number) => { const [ax, ay, bx, by] = [x & 1, y & 1, x >> 1 & 1, y >> 1 & 1]; return (4 * (2 * Math.abs(ax - ay) + ay) + 2 * Math.abs(bx - by) + by + .5) / 16; };
  /** How many of the pixels have a neighbour so far away that belongs to the other level. */
  const torn = (step: number, part: number) => { let n = 0; for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) for (const [i, j] of [[step, 0], [0, step]]) if (bayer(x, y) < part !== bayer(x + i & 3, y + j & 3) < part) n++; return n / 32; };
  assert.equal(torn(1, .5), 1, 'half and half, the very next pixel is always the other one'); assert.equal(torn(BESIDE, .5), 0);
  for (let k = 0; k <= 16; k++) assert.ok(torn(BESIDE, k / 16) <= .25 && torn(BESIDE, k / 16) <= torn(1, k / 16) + 1e-9, `${k} of 16`);
});
