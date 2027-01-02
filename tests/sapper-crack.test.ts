// The crack that climbs a wall over a sapper's gallery keeps to the stones: it does not run on through the air over a low wall or past the end of one.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Mesh } from 'three';
import { HoleArt } from '../src/game/view/holes.ts';
import { Show } from '../src/game/view/show.ts';
import type { Box, Scenario, V3 } from '../src/sim/model.ts';

const TICK = 900, WIDE = .9;
/** The corners of everything cracked when a gallery has run to this wall, and the boxes of its stones. */
function cracked(build: (g: Show) => void, over: Partial<Scenario> = {}, z = -2) {
  const g = new Show(over as never), at: V3 = [0, 0, 2.6], to: V3 = [0, 0, z]; build(g);
  for (const [t, step, dug] of [[0, 'dig'], [.2, 'stroke', .7], [.5, 'under']] as [number, 'dig' | 'stroke' | 'under', number?][]) { g.at(t, 'mine', 'sapper-1', at); g.events[g.events.length - 1].hole = { id: 'hole-1', step, at, to, ...(dug === undefined ? {} : { dug }) }; }
  const r = g.make(18), art = new HoleArt(); art.draw(r, TICK); const m = (art as unknown as { turf: Mesh }).turf, p = m.geometry.attributes.position, out: V3[] = []; for (let i = 0; i < (m.visible ? m.geometry.drawRange.count : 0); i++) out.push([p.getX(i), p.getY(i), p.getZ(i)]);
  art.dispose(); return { out, r };
}
const off = (p: V3, b: Box) => Math.hypot(...[0, 1, 2].map(k => Math.max(0, Math.abs(p[k] - b.c[k]) - b.h[k])));
const wall = (rows: number, xs: number[]) => (g: Show) => { for (let y = 0; y < rows; y++) for (const x of xs) g.put('stone', x, -2.3); };
const boxes = (r: ReturnType<typeof cracked>['r']): Box[] => r.blueprint.pieces.filter(p => p.kind === 'stone').map(p => { const d = r.bodies.find(b => b?.id === p.id)!.dims; return { c: [p.x, p.y, p.z], h: [d[0] / 2, d[1] / 2, d[2] / 2] }; });

for (const [name, rows, xs] of [['one stone high', 1, [-WIDE, 0, WIDE]], ['five stones high', 5, [-WIDE, 0, WIDE]], ['that ends beside it', 4, [0]]] as const) test(`the crack keeps to a wall ${name}`, () => {
  const { out, r } = cracked(wall(rows, [...xs])), all = boxes(r); assert.ok(out.length > 100, `${out.length} corners`); const far = Math.max(...out.map(p => Math.min(...all.map(b => off(p, b))))); assert.ok(far < .035, `it stands ${far.toFixed(3)} m off the stones`);
  const top = Math.max(...all.map(b => b.c[1] + b.h[1])), high = Math.max(...out.map(p => p[1])); assert.ok(high > Math.min(.9, top * .9), `it climbs ${high.toFixed(2)} of ${top.toFixed(2)} m`);
});
test('it shows on the face of a castle wall, though he digs for the middle of it', () => {
  const { out } = cracked(() => {}, { fixed: true, terrain: [{ c: [0, 2, -3], h: [5, 2, 1], as: 'wall' }] }, -3); assert.ok(out.length > 100, `${out.length} corners`); for (const p of out) assert.ok(p[2] > -2.12 && p[2] < -1.8, `at ${p.map(v => v.toFixed(2))}`);
});
test('where no stone stands nothing cracks', () => { assert.equal(cracked(() => {}).out.length, 0); });
