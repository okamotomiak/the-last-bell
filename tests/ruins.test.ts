// How the buildings of the village come down: roof, then walls, then the stumps, in parts of their own model.
import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { Box3, Matrix4, Quaternion, Vector3 } from 'three';
import { townModels } from '../scripts/fit-ruins.ts';
import { RuinArt, corners, solid, within } from '../src/game/view/ruinArt.ts';
import { SPEC, type BuildingKind } from '../src/sim/model.ts';
import { CELLS, type CutKind } from '../src/sim/ruinCells.ts';
import { LOOSE, RUINS, ruinMass, ruinOf } from '../src/sim/ruins.ts';
import { Simulation, type Body } from '../src/sim/sim.ts';
import { longScenario, newVillage } from '../src/sim/village.ts';

await RAPIER.init();
const CUT = Object.keys(CELLS) as CutKind[], ALL = [...CUT, ...Object.keys(LOOSE)] as BuildingKind[], ID = (k: string) => k + '-7';
/** A yard with one finished building at (0, 3). */
function yard(kind: BuildingKind) {
  const n = newVillage('normal', 5); n.village.known.push('healing');
  const s = new Simulation(RAPIER, n.blueprint, longScenario(n.village)); run(s, 5); s.realm!.s.stock.wood = s.realm!.s.stock.stone = 240;
  s.command({ type: 'build', units: [], fastenings: [], pieces: [{ id: ID(kind), kind, x: 0, y: SPEC[kind].size[1] / 2, z: 3, yaw: 0 }] }); run(s, 5);
  const b = s.body(ID(kind)); assert.ok(b, `${kind} was not built`); s.realm!.s.sites[b.id].done = 1; return { s, b };
}
const run = (s: Simulation, ticks: number) => { for (let i = 0; i < ticks; i++) s.step(); };
const parts = (s: Simulation, b: Body) => s.bodies.filter(o => !o.gone && o !== b && o.parent === b.id);
const stageOfPart = (b: Body) => ruinOf(b.wreckPart)!.cell.stage;

test('every part of a model is a solid piece that fills the box it falls as', async () => {
  const town = await townModels();
  for (const kind of CUT) {
    const tris = [...corners(town.get(kind)!)].flat(); assert.equal(RUINS[kind].length, CELLS[kind].length, kind);
    CELLS[kind].forEach((c, i) => {
      const { at, turn, size } = RUINS[kind][i], own = within(tris, c.planes), geo = solid(own, new Matrix4().compose(new Vector3(...at), new Quaternion(...turn), new Vector3(1, 1, 1)).invert());
      assert.ok(own.length > 20, `${kind}-${i} is empty`); const mid = new Box3().setFromBufferAttribute(geo.getAttribute('position') as never).getCenter(new Vector3()), span = new Box3().setFromBufferAttribute(geo.getAttribute('position') as never).getSize(new Vector3()).toArray();
      assert.ok(mid.length() < .45, `${kind}-${i} is drawn ${mid.length().toFixed(2)} m away from its box`);
      size.forEach((x, k) => assert.ok(x < span[k] + .1 && x > span[k] * .3 - .1, `${kind}-${i} axis ${k}: box ${x.toFixed(2)}, drawn ${span[k].toFixed(2)}`));
    });
  }
});

test('what stands and what fell add up to the whole model', async () => {
  const town = await townModels(), area = (t: number[][][]) => t.reduce((s, [a, b, c]) => s + new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])).length() / 2, 0);
  for (const kind of CUT) {
    const tris = [...corners(town.get(kind)!)].flat(), whole = area(tris), sum = CELLS[kind].reduce((s, c) => s + area(within(tris, c.planes)), 0);
    assert.ok(Math.abs(sum / whole - 1) < .001, `${kind}: parts make up ${(sum / whole * 100).toFixed(1)}%`);
    const art = new RuinArt(), geometry = town.get(kind)!; assert.equal(art.has(kind), false); art.install(kind, { geometry, materials: [] }); assert.equal(art.has(kind), true);
    for (const b of art.all) b.begin(); art.stump(kind, 2, new Matrix4()); art.bit(kind, 0, new Matrix4());
    const top = (g: import('three').BufferGeometry) => new Box3().setFromBufferAttribute(g.getAttribute('position') as never).max.y;
    assert.ok(top(art.of[kind].left[1].mesh.geometry) < top(art.of[kind].left[0].mesh.geometry), kind); assert.equal(art.of[kind].bits[0].n, 1); for (const b of art.all) b.dispose();
  }
});

test('the roof goes first, then the walls, then what is left, and each building leaves its own wreckage', () => {
  for (const kind of ALL) {
    const { s, b } = yard(kind), cut = kind in CELLS, want = (n: number) => (cut ? CELLS[kind as CutKind] : LOOSE[kind as keyof typeof LOOSE]).filter(c => c.stage <= n).length;
    s.damage(b, .5, 'x', 'Chopped'); assert.equal(parts(s, b).length, 0, kind);
    for (const [stage, wear] of [[1, .6], [2, .85]] as const) {
      s.damage(b, wear - b.wear, 'x', 'Chopped'); run(s, 60); const now = parts(s, b); assert.equal(now.length, want(stage), `${kind} at stage ${stage}`); if (cut) assert.ok(now.every(o => stageOfPart(o) <= stage));
    }
    s.damage(b, 1, 'x', 'Chopped'); assert.ok(b.gone); run(s, 150); const left = parts(s, b);
    assert.ok(left.length >= want(3) - 1, `${kind} left ${left.length} of ${want(3)}`);
    for (const o of left) { const [x, y, z] = s.pos(o); assert.ok(Math.hypot(x, z - 3) < 5 && y < 1.9 && y > -.1, `${kind}: ${o.wreckPart ?? o.kind} at ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`); if (cut) assert.equal(ruinOf(o.wreckPart)!.kind, kind); else assert.equal(o.wreckPart, undefined); }
    if (kind === 'barracks') assert.ok(left.filter(o => o.kind === 'stone').length > 12); s.free();
  }
});

test('brought down by one blow, the walls stand until the roof has gone', () => {
  const { s, b } = yard('house'), up = (o: Body) => s.pos(o)[1]; s.damage(b, 1, 'x', 'Chopped'); assert.ok(b.gone);
  const all = parts(s, b); assert.equal(all.length, CELLS.house.length); const start = new Map(all.map(o => [o, up(o)]));
  run(s, 18); const roof = all.filter(o => stageOfPart(o) === 1), gable = all.filter(o => stageOfPart(o) === 2 && ruinOf(o.wreckPart)!.cell.fold !== 'drop');
  const fell = (l: Body[]) => l.reduce((n, o) => n + start.get(o)! - up(o), 0) / l.length; assert.ok(fell(roof) > fell(gable) + .1, `roof ${fell(roof).toFixed(2)}, walls ${fell(gable).toFixed(2)}`); s.free();
});

test('wreckage keeps its shape in a save, and mending the building clears what lay inside', () => {
  const { s, b } = yard('house'); s.damage(b, .6, 'x', 'Chopped'); run(s, 150); const lay = parts(s, b); assert.equal(lay.length, 5);
  const saved = s.survey().rubble.filter(r => ruinOf(r.wreckPart)); assert.equal(saved.length, 5);
  const n = newVillage('normal', 5), next = new Simulation(RAPIER, { ...n.blueprint, rubble: saved }, longScenario(n.village)), again = next.bodies.filter(o => ruinOf(o.wreckPart)); assert.equal(again.length, 5);
  for (const o of again) assert.ok(Math.abs(o.rb.mass() - ruinMass(o.dims)) < 1, `${o.rb.mass()} kg`); next.free();
  // a saved siege goes on: mending clears the old ones too
  const live = s.survey('live'), later = new Simulation(RAPIER, { ...n.blueprint, ...live }, longScenario(s.realm!.save())), h = later.body(b.id)!; assert.ok(h); assert.equal(h.wear, b.wear); later.damage(h, .85 - h.wear, 'x', 'Chopped'); run(later, 30);
  const ids = later.bodies.filter(o => !o.gone && ruinOf(o.wreckPart)).map(o => o.id); assert.equal(ids.length, 10); assert.equal(new Set(ids).size, 10);
  const worn = h.wear; h.wear = .1; later.realm!.stage(h, worn); run(later, 2); assert.ok(later.bodies.filter(o => !o.gone && ruinOf(o.wreckPart)).every(o => Math.abs(later.pos(o)[0]) > b.dims[0] / 2 || Math.abs(later.pos(o)[2] - 3) > b.dims[2] / 2)); later.free();
  const inside = lay.filter(o => { const [x, , z] = s.pos(o); return Math.abs(x) < b.dims[0] / 2 && Math.abs(z - 3) < b.dims[2] / 2; }); assert.ok(inside.length > 0);
  const was = b.wear; b.wear = .1; s.realm!.stage(b, was); run(s, 2); assert.ok(inside.every(o => o.gone)); assert.equal(parts(s, b).length, 5 - inside.length); s.free();
});

test('a part that is hit again falls to boards', () => {
  const { s, b } = yard('store'); s.damage(b, .6, 'x', 'Chopped'); run(s, 60); const slab = parts(s, b).find(o => ruinOf(o.wreckPart)!.cell.fold === 'slide')!;
  s.damage(slab, 1, 'x', 'Chopped'); run(s, 2); assert.ok(slab.gone); const boards = s.bodies.filter(o => !o.gone && o.parent === slab.id); assert.ok(boards.length >= 1 && boards.length <= 3 && boards.every(o => o.kind === 'board' && !o.wreckPart)); s.free();
});

test('names from an old or a broken save are no part of a building', () => {
  for (const x of [undefined, 5, 'house', 'house-99', 'gate-1', 'toString-1', 'wheel']) assert.equal(ruinOf(x), undefined);
});
