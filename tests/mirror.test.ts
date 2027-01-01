import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { Pace, REFLECTED, crop, litter, mirror, shown, tiles, waterSeen, without } from '../src/game/view/mirror.ts';
import { waterMesh, sheets } from '../src/game/view/water.ts';
import { graphics } from '../src/game/graphics.ts';

const SKY = { mid: '#a7bed2', low: '#dce7ea', power: 2.7, light: '#fff1d2', sun: [.4, .7, .2] } as never;
const camera = (at: [number, number, number], to: [number, number, number]) => { const c = new T.PerspectiveCamera(45, 16 / 9, .1, 400); c.position.set(...at); c.lookAt(...to); c.updateMatrixWorld(); return c; };
const pool = (x0: number, x1: number, z0: number, z1: number) => { const m = new T.Mesh(sheets([{ x0, x1, z0, z1 }])); m.rotation.x = -Math.PI / 2; m.updateMatrixWorld(); return m; };

test('how much of the picture is water is counted from what can be seen of it', () => {
  const c = camera([0, 6, 12], [0, 0, 0]), s = { ...waterSeen(c, pool(-3, 3, -2, 2)) };
  assert.ok(s.share > .03 && s.share < .3, String(s.share)); assert.ok(s.x0 > -1 && s.x1 < 1 && s.y0 < 0 && s.y1 > 0);
  assert.equal(waterSeen(c, pool(-3, 3, 30, 40)).share, 0, 'behind the camera');
  assert.equal(waterSeen(c, pool(200, 210, 0, 4)).share, 0, 'off to the side');
  const near = { ...waterSeen(camera([0, 1, 0], [0, .6, -6]), pool(-40, 40, -40, 40)) }; assert.ok(near.share > .3 && near.share <= 1, 'all around: ' + near.share); assert.equal(near.x0, -1); assert.equal(near.x1, 1);
  const two = tiles(sheets([{ x0: 0, x1: 1, z0: 0, z1: 1 }, { x0: 50, x1: 51, z0: 0, z1: 1 }])); assert.equal(two.length, 8, 'the ground between two ponds is not water');
  assert.equal(shown(.001), 0); assert.equal(shown(.05), 1);
});
test('a puddle far away is not worth a reflection, a river near by is drawn no larger than it is seen', () => {
  const was = graphics.now.reflections, eye = new T.PerspectiveCamera(), most = { width: 640, height: 384 };
  try {
    graphics.now.reflections = 2; const c = camera([0, 6, 12], [0, 0, 0]), a = crop(c, { ...waterSeen(c, pool(-1, 1, -1, 1)) }, eye, 960, 540, most), b = crop(c, { ...waterSeen(c, pool(-9, 9, -9, 9)) }, eye, 960, 540, most);
    assert.ok(a.width * a.height < b.width * b.height * .5); assert.ok(b.width <= 640 && b.height <= 384);
    assert.equal(shown(waterSeen(camera([0, 40, 120], [0, 0, 0]), pool(-1, 1, -1, 1)).share), 0);
  } finally { graphics.now.reflections = was; }
});
test('the part of the reflection that is drawn lies where the whole one would', () => {
  const water = waterMesh(sheets([{ x0: -3, x1: 3, z0: -2, z1: 2 }]), 'moat', SKY, 'high'), mesh = water.mesh as Reflector, was = graphics.now.reflections;
  mesh.updateMatrixWorld(); const c = camera([3, 5, 11], [1, 0, 1]), scene = new T.Scene(), mat = mesh.material as T.ShaderMaterial; let below: T.PerspectiveCamera | undefined, during = false;
  const gl = { getDrawingBufferSize: (v: T.Vector2) => v.set(960, 540), getRenderTarget: () => null, xr: { enabled: false }, shadowMap: { autoUpdate: true }, setRenderTarget() {}, state: { buffers: { depth: { setMask() {} } }, viewport() {} }, autoClear: true, clear() {},
    render(_: T.Scene, k: T.PerspectiveCamera) { below = k.clone(); below.projectionMatrix.copy(k.projectionMatrix); during = mirror.now && k.userData.mirror && k.layers.isEnabled(REFLECTED); } } as never;
  try {
    graphics.now.reflections = 2; mesh.onBeforeRender(gl, scene, c, mesh.geometry, mat, null!); assert.ok(below && during, 'drawn, and says so while it is'); assert.equal(mirror.now, false);
    const pane = mat.uniforms.pane.value as T.Vector4, level = mesh.position.y;
    for (const [x, z] of [[-2, -1], [0, 0], [2, 1.5], [2.5, -1.8]]) {
      const w = new T.Vector3(x, level, z), up = w.clone().sub(c.position).normalize().multiply(new T.Vector3(1, -1, 1)), thing = w.clone().addScaledVector(up, 7).applyMatrix4(new T.Matrix4().copy(below.matrixWorld).invert()).applyMatrix4(below.projectionMatrix);
      const q = new T.Vector4(...mesh.worldToLocal(w.clone()).toArray(), 1).applyMatrix4(mat.uniforms.textureMatrix.value), at = [(thing.x + 1) / 2 * pane.z, (thing.y + 1) / 2 * pane.w];
      assert.ok(Math.abs(q.x / q.w - at[0]) < 1e-3 && Math.abs(q.y / q.w - at[1]) < 1e-3, `${x},${z}: ${q.x / q.w},${q.y / q.w} not ${at}`); assert.ok(at[0] > 0 && at[0] < pane.z && at[1] > 0 && at[1] < pane.w);
    }
    below = undefined; graphics.now.reflections = 0; mesh.onBeforeRender(gl, scene, c, mesh.geometry, mat, null!); assert.equal(below, undefined); assert.equal(mat.uniforms.mirror.value, 0, 'the sky alone');
  } finally { graphics.now.reflections = was; water.dispose(); }
});
test('a little water rests every other picture, but never after a jump, a turn or a stop', () => {
  const was = graphics.now.reflections; graphics.now.reflections = 2;
  try {
    const p = new Pace(), c = camera([0, 6, 12], [0, 0, 0]);
    assert.deepEqual([0, 1, 2, 3].map(i => p.rests(.03, 5 + i / 60, c)), [false, true, false, true]);
    assert.equal(p.rests(.03, 5 + 3 / 60, c), false, 'stopped: the true one'); assert.equal(p.rests(.03, 5 + 3 / 60, c), false);
    assert.equal(p.rests(.03, 90, c), false, 'jumped'); assert.equal(p.rests(.03, 20, c), false, 'jumped back');
    assert.equal(p.rests(.03, 20.016, camera([0, 6, 12], [3, 0, 0])), false, 'turned'); assert.equal(p.rests(.5, 20.03, camera([0, 6, 12], [3, 0, 0])), false, 'much water');
  } finally { graphics.now.reflections = was; }
});
test('grass and pebbles are left out of a reflection and stand again after it', () => {
  const s = new T.Scene(), grass = new T.Mesh(new T.BoxGeometry()), wall = new T.Mesh(new T.BoxGeometry()), stones = new T.InstancedMesh(new T.BoxGeometry(.3, .2, .3), undefined, 900), hidden = new T.Mesh(new T.BoxGeometry()); grass.name = 'Grass meadow'; hidden.visible = false; s.add(grass, wall, stones, hidden);
  without(s, () => assert.deepEqual([grass, wall, stones, hidden].map(o => o.visible), [false, true, false, false])); assert.deepEqual([grass, wall, stones, hidden].map(o => o.visible), [true, true, true, false]); assert.ok(!litter(wall));
  assert.throws(() => without(s, () => { throw new Error('lost'); })); assert.ok(grass.visible && !mirror.now);
});
