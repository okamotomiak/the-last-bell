import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { arrivals, roomy } from '../src/game/arrivals.ts';
import { Prepare } from '../src/game/view/prepare.ts';

/** A renderer that draws nothing and remembers what it was asked for. */
function fake() {
  const drawn: THREE.Object3D[][] = [], made: THREE.Object3D[] = [], own = new Map<object, { currentProgram: { id: number; isReady(): boolean } }>(), o = { done: true, linked: true, target: null as unknown, drawn, made, whole: 0 };
  const ctx = { SYNC_STATUS: 1, SIGNALED: 2, SYNC_GPU_COMMANDS_COMPLETE: 3, fenceSync: () => ({}), getSyncParameter: () => (o.done ? 2 : 0), deleteSync() {}, flush() {}, isContextLost: () => false };
  const gl = { getContext: () => ctx, capabilities: { maxSamples: 4 }, properties: { get: (m: object) => own.get(m) ?? {} }, getRenderTarget: () => o.target, setRenderTarget(t: unknown) { o.target = t; },
    compile(one: THREE.Object3D) { one.traverse(x => { made.push(x); const m = (x as THREE.Mesh).material as THREE.Material; if (!own.has(m)) { const id = own.size; own.set(m, { currentProgram: { id, isReady: () => o.linked } }); } }); },
    render(scene: THREE.Scene) { const now: THREE.Object3D[] = []; scene.traverseVisible(x => { if ((x as THREE.Mesh).isMesh && x.layers.mask && (x as THREE.InstancedMesh).count !== 0) now.push(x); }); drawn.push(now); } };
  return Object.assign(o, { gl: gl as unknown as THREE.WebGLRenderer });
}
const yard = (n: number, material = () => new THREE.MeshBasicMaterial() as THREE.Material) => { const s = new THREE.Scene(); for (let i = 0; i < n; i++) s.add(new THREE.Mesh(new THREE.BufferGeometry(), material())); return s; };
const run = (p: Prepare, s: THREE.Scene, whole?: () => void) => { let n = 0; while (!p.step(s, new THREE.PerspectiveCamera(), whole)) assert.ok(++n < 500, 'never done'); return n; };

test('everything in the yard goes through once, a few new ways of drawing at a time, and the whole picture last', () => {
  const f = fake(), p = new Prepare(f.gl), s = yard(30); let whole = 0;
  run(p, s, () => { whole++; assert.equal(f.drawn.flat().length, 30); });
  assert.equal(whole, 1); assert.equal(new Set(f.drawn.flat()).size, 30); assert.deepEqual(f.drawn.map(d => d.length), [8, 8, 8, 6]);
  assert.ok(s.children.every(o => o.layers.mask === 1)); assert.equal(f.target, null);
  assert.ok(p.step(s, new THREE.PerspectiveCamera(), () => { whole++; })); assert.equal(whole, 1);
});
test('behind something that moves, a turn ends after one new thing that took long', () => {
  const f = fake(), p = new Prepare(f.gl), s = yard(6), c = new THREE.PerspectiveCamera(), render = f.gl.render; let turns = 0, last = 0;
  f.gl.render = (a, b) => { const t = performance.now(); while (performance.now() - t < 8); render(a, b); };
  while (!p.step(s, c, undefined, true)) { assert.ok(f.drawn.length - last <= 1); last = f.drawn.length; assert.ok(++turns < 50); }
  assert.deepEqual(f.drawn.map(d => d.length), [1, 1, 1, 1, 1, 1]);
});
test('things drawn in a way the card knows already go through together', () => {
  const f = fake(), one = new THREE.MeshBasicMaterial(), p = new Prepare(f.gl); run(p, yard(40, () => one)); assert.ok(f.drawn.length <= 3, String(f.drawn.length));
});
test('nothing more is asked of a card that is still busy, or of a shader that is still being made', () => {
  const f = fake(), p = new Prepare(f.gl), s = yard(20), c = new THREE.PerspectiveCamera();
  f.linked = false; for (let i = 0; i < 9; i++) assert.equal(p.step(s, c), false); assert.equal(f.drawn.length, 0); assert.equal(f.made.length, 20);
  f.linked = true; p.step(s, c); f.done = false; for (let i = 0; i < 9; i++) assert.equal(p.step(s, c), false); assert.equal(f.drawn.length, 1);
  f.done = true; run(p, s); assert.equal(new Set(f.drawn.flat()).size, 20);
});
test('what gets another shape or material goes through again, and what is hidden or empty does not', () => {
  const f = fake(), p = new Prepare(f.gl), s = yard(3), m = s.children[0] as THREE.Mesh; s.children[2].visible = false; s.add(new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), 0));
  run(p, s); assert.equal(f.drawn.flat().length, 2); m.geometry = new THREE.BufferGeometry(); run(p, s); m.material = new THREE.MeshBasicMaterial(); run(p, s); assert.deepEqual(f.drawn.flat().slice(2), [m, m]);
});
test('a thing that cannot be drawn leaves the others where they were', () => {
  const f = fake(), p = new Prepare(f.gl), s = yard(9); f.gl.render = () => { throw new Error('lost'); };
  assert.throws(() => run(p, s), /lost/); assert.ok(s.children.every(o => o.layers.mask === 1)); assert.equal(f.target, null);
});
test('a yard is only got ready behind the title where there is memory and data to spare', () => {
  const was = Object.getOwnPropertyDescriptor(globalThis, 'navigator')!, g = globalThis as { matchMedia?: unknown }, on = (n: object, touch = false) => { Object.defineProperty(globalThis, 'navigator', { value: n, configurable: true }); g.matchMedia = () => ({ matches: touch }); return roomy(); };
  try { assert.ok(on({ deviceMemory: 8 })); assert.ok(on({})); assert.ok(!on({ deviceMemory: 4 })); assert.ok(!on({}, true)); assert.ok(!on({ deviceMemory: 8, connection: { saveData: true } })); } finally { Object.defineProperty(globalThis, 'navigator', was); delete g.matchMedia; }
  arrivals.begin(); assert.ok(!arrivals.late);
});
