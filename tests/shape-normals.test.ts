import test from 'node:test';
import assert from 'node:assert/strict';
import * as shapes from '../src/game/view/shapes.ts';

const at = (g: import('three').BufferGeometry, k: string, i: number) => { const a = g.getAttribute(k); return [a.getX(i), a.getY(i), a.getZ(i)]; };
test('the rounded edges of the built-in stones know which way they face, or they are drawn black until the real ones come', () => {
  for (const make of [shapes.stoneGeo, shapes.ringStoneGeo, shapes.mortarGeo, shapes.frameGeo]) {
    const g = make(); let edges = 0;
    for (let i = 0; i < g.getAttribute('position').count; i++) {
      const n = at(g, 'normal', i), p = at(g, 'position', i); assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-4, `corner ${i} faces ${n}`);
      if (n.filter(x => Math.abs(x) > .1).length > 1) edges++; if (make !== shapes.frameGeo) assert.ok(n[0] * p[0] + n[1] * p[1] + n[2] * p[2] > 0, 'outwards'); // the painted bands of the frame have undersides
    }
    assert.ok(edges > 90, 'an edge slopes between its two sides');
  }
});
test('no other built-in shape has a side without a direction that will show', () => {
  for (const [name, make] of Object.entries(shapes)) {
    if (!/Geo$/.test(name) || typeof make !== 'function' || make.length && !['loopGeo', 'snareGeo', 'deckGeo', 'roofGeo'].includes(name)) continue;
    const g = (make as (...a: unknown[]) => import('three').BufferGeometry)(...name === 'roofGeo' ? [4, true] : name === 'deckGeo' ? [4] : make.length ? [true] : []); if (g.index || !g.getAttribute('aOff')) continue;
    for (let i = 0; i < g.getAttribute('position').count; i += 3) {
      if (Math.hypot(...at(g, 'normal', i)) > .5) continue;
      const [a, b, c] = [0, 1, 2].map(j => { const p = at(g, 'position', i + j), o = at(g, 'aOff', i + j); return p.map((x, k) => x * 4 + o[k]); }), u = b.map((x, k) => x - a[k]), w = c.map((x, k) => x - a[k]);
      assert.ok(Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) < 1e-6, `${name}, triangle ${i / 3}`);
    }
  }
});
