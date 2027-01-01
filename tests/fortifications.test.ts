import test from 'node:test';
import assert from 'node:assert/strict';
import { newRecording, terrainAt } from '../src/game/recording.ts';
import { RAPIER, run } from './lab.ts';
import { CASTLES } from '../src/sim/challenges/castles.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation, type SimEvent } from '../src/sim/sim.ts';
import { stones } from '../src/sim/ashlar.ts';
import { bays } from '../src/sim/masonry.ts';
import { BUILDS, buildCost, type Build } from '../src/sim/fortifications.ts';
import { cost, parseBlueprint, surfaceAt, unitError, type Scenario, type V3 } from '../src/sim/model.ts';
import { newVillage, longScenario, priceOf } from '../src/sim/village.ts';
import { newSurvival, survivalScenario, spend } from '../src/sim/survival.ts';
import { raise } from '../src/game/actions.ts';
import { useGame } from '../src/game/store.ts';
import { WALL, ghosts, place, spotFor, type Brush } from '../src/game/editing.ts';
import { CastleView } from '../src/game/view/castle.ts';

function advance(sim: Simulation, frames: number) {
  const events: SimEvent[] = [];
  for (let i = 0; i < frames; i++) {
    sim.step();
    events.push(...sim.drain().events);
  }
  return events.filter((e) => e.masonry);
}
const empty = (s: Scenario) =>
  new Simulation(RAPIER, { ...s.starter, units: [] }, { ...s, engines: [], groups: [], objective: false });

for (const s of Object.values(CASTLES)) {
  const narrows = s.id === 'narrows',
    x = narrows ? -8.025 : 12.48;
  test(s.id + ' a blow breaks individual joints and replay restores exactly those blocks', () => {
    const sim = empty(s),
      view = new CastleView(s, true);
    try {
      const count = () => view.group.children.slice(1, 3).reduce((n, o) => n + (o as import('three').InstancedMesh).count, 0);
      const before = count();
      const layout = bays(s).flatMap(stones);
      assert.equal(before, layout.length);
      const bonded = new Set<number>();
      sim.w.forEachRigidBody((rb) => {
        if (rb.isFixed() && rb.numColliders() === 1 && sim.fortress?.section(rb.collider(0).handle)) bonded.add(rb.handle);
      });
      assert.equal(bonded.size, layout.length);
      assert.ok(layout.every((o) => o.bearing.every(([key]) => key < o.key)));
      sim.boulder([x, 1.8, 5], [0, 0, -16], 140, 'raid');
      const events = advance(sim, 100);
      const e = events.find((e) => e.masonry!.loose?.length)!;
      const m = e.masonry!,
        b = bays(s)[m.index];
      assert.equal(b.kind, 'wall');
      assert.ok(m.loose!.length < stones(b).length);
      assert.equal(m.height, b.crown);
      assert.ok(sim.bodies.some((o) => o.parent === b.id && o.id.startsWith('chip-')));
      const moving = sim.bodies.filter((o) => o.parent === b.id && o.id.startsWith('ashlar-') && !o.gone);
      assert.ok(
        moving.some((o) => o.rb.isDynamic() && o.rb.mass() > 0 && o.shifted && Math.abs(sim.pos(o)[1] - o.home[1]) > 0.1),
      );
      assert.ok(new Set(moving.map((o) => o.rb.handle)).size > 1);
      assert.ok(moving.every((o) => bonded.has(o.rb.handle)), 'released blocks keep their original bodies');
      view.update(events, e.tick);
      assert.equal(count(), before - m.loose!.length);
      view.update(events, e.tick - 1);
      assert.equal(count(), before);
      view.update(events, e.tick);
      assert.equal(count(), before - m.loose!.length);
    } finally {
      sim.free();
      view.dispose();
    }
  });
  test(s.id + ' a cleared breach admits a ray and a troop path while the next wall stands', () => {
    const sim = empty(s),
      events: SimEvent[] = [];
    try {
      advance(sim, 1);
      const ray = () => sim.w.castRay(new RAPIER.Ray({ x, y: 1.7, z: 2 }, { x: 0, y: 0, z: -1 }), 4.8, true);
      const route = () => sim.nav.path(x, 3, x, -4, 0.6, 0, 1, { links: false }).ok;
      assert.ok(ray());
      assert.ok(!route());
      // Isolate the standing wall from rubble, which can itself plug a breach.
      for (let i = 0; i < 3; i++) {
        sim.boulder([x, 0.37, 4], [0, 0, -24], 340, 'raid');
        events.push(...advance(sim, 38));
        for (const o of sim.bodies) if (!o.gone && (o.kind === 'stone' || o.kind === 'boulder')) sim.remove(o);
        events.push(...advance(sim, 15));
      }
      assert.ok(!ray());
      assert.ok(route());
      assert.equal(sim.floor(x, -1), 0);
      assert.ok(sim.floor(x + (narrows ? -2.25 : 2.36), -1) > 3);
      const r = newRecording(1, s.starter, s);
      r.events = events;
      const inWay = (tick: number) =>
        terrainAt(r, tick).some((t) => Math.abs(t.c[0] - x) < t.h[0] && Math.abs(t.c[2] + 1) < t.h[2]);
      assert.ok(inWay(0));
      assert.ok(!inWay(sim.tick));
      assert.ok(inWay(0));
    } finally {
      sim.free();
    }
  });
  test(s.id + ' a high tower strike opens the near ring without erasing the far side or gate arch', () => {
    const sim = empty(s),
      x = narrows ? 3.1 : 4.2;
    try {
      advance(sim, 1);
      // Centre the probe on a single wedge, away from the joint between two stones.
      const bay = bays(s).find((b) => b.kind === 'tower' && Math.abs(b.boxes[0].c[0] - x) < 0.1)!;
      const ring = stones(bay).filter((o) => o.role === 'ring' && o.c[2] > 1.4 && Math.abs(o.c[1] - 5.85) < 0.4);
      const probe = (o: (typeof ring)[number]) =>
        sim.w.castRay(
          new RAPIER.Ray({ x: o.c[0], y: o.c[1], z: 4 }, { x: 0, y: 0, z: -1 }),
          8,
          true,
          undefined,
          undefined,
          undefined,
          undefined,
          (c) => !!sim.fortress?.section(c.handle),
        )?.timeOfImpact;
      const intact = ring.map(probe);
      sim.boulder([x, 6, 5], [0, 0, -16], 140, 'raid');
      const events = advance(sim, 100);
      const hit = events.find((e) => e.type === 'fracture' && e.observed.startsWith('Tower'))!;
      assert.ok(hit.masonry!.loose!.length > 0);
      assert.ok(!events.some((e) => e.observed.includes('arch')));
      assert.ok(ring.some((o, i) => hit.masonry!.loose!.includes(o.key) && probe(o)! > intact[i]! + 1));
      assert.ok(sim.floor(x, 0) > 7);
      assert.ok(sim.bodies.some((o) => o.parent === hit.id && o.ring && o.col.shapeType() === RAPIER.ShapeType.ConvexPolyhedron));
    } finally {
      sim.free();
    }
  });
  test(s.id + ' the gate arch falls when its bearing stones are knocked out', () => {
    const sim = empty(s);
    try {
      // Fire across the opening, below the arch, into the flank of one tower.
      sim.boulder([narrows ? 7.4 : 0, 4.22, 0.65], [narrows ? -24 : 24, 0, 0], 340, 'raid');
      const events = advance(sim, 45);
      const tower = events.find((e) => e.observed.startsWith('Tower lost'))!;
      const arch = events.find((e) => e.observed === 'Gate arch collapsed')!;
      assert.equal(arch.other, tower.id);
      assert.equal(arch.power, 0);
      assert.equal(arch.masonry!.height, bays(s)[arch.masonry!.index].base);
      assert.ok(sim.floor(narrows ? 11.7 : -4.2, 0) > 7);
    } finally {
      sim.free();
    }
  });
  test(s.id + ' a heavy inner hit dislodges courses and the spire needs its central support', () => {
    const sim = empty(s);
    try {
      const p: V3 = narrows ? [2, 6, -21] : [0, 8, -33];
      sim.boulder(p, [0, 0, -24], 340, 'raid');
      const events = advance(sim, 40);
      const e = events.find((e) => e.type === 'fracture' && e.observed.includes(narrows ? 'Keep' : 'Abbey'))!;
      assert.ok(e.masonry!.loose!.length > 1);
      assert.ok(e.masonry!.loose!.length < stones(bays(s)[e.masonry!.index]).length);
      if (!narrows) assert.ok(events.some((e) => e.observed === 'Spire collapsed'));
    } finally {
      sim.free();
    }
  });
}

test('a ram can breach masonry when there is no wooden gate to attack', () => {
  const s = CASTLES.narrows;
  const r = run({ ...s.starter, pieces: [], fastenings: [], units: [] }, {
    ...s, groups: [], objective: false, engines: [{ id: 'ram-1', type: 'ram', t: 0, x: -6, z: 8, yaw: 180 }],
  }, {}, undefined, 56);
  try {
    const crack = r.events.find(e => e.type === 'strain' && e.masonry);
    const fall = r.events.find(e => e.type === 'fracture' && e.id === crack?.id);
    assert.ok(crack && fall && crack.tick < fall.tick);
    assert.ok(r.events.some(e => e.type === 'breach' && e.id === 'ram-1' && e.tick > fall.tick));
  } finally { r.sim.free(); }
});

const tools = Object.keys(BUILDS) as Build[];
test('raise and lower work on assembled fortifications without lifting units or traps', () => {
  const before = useGame.getState();
  try {
    for (const tool of tools) {
      useGame.setState({ tool, lift: 0 });
      raise(0.25);
      assert.equal(useGame.getState().lift, 0.25, tool);
      raise(-0.25);
      assert.equal(useGame.getState().lift, 0, tool);
    }
    for (const tool of ['archer', 'logroll'] as const) {
      useGame.setState({ tool, lift: 0 });
      raise(0.25);
      assert.equal(useGame.getState().lift, 0, tool);
    }
  } finally { useGame.setState(before); }
});

// a hoarding needs a wall under it: see roofs.test.ts
for (const tool of tools.filter(t => t !== 'hoarding')) {
  const brush = { tool, yaw: 45, roll: null, lift: 0, fastenWith: 'rope' as const };
  const origin = { x: 0, z: 0, yaw: 45, roll: 0 };
  test(tool + ' makes a stable, editable, round-trippable assembly and rejects partial builds', () => {
    const s = SCENARIOS.sandbox, bp = { ...s.starter, pieces: [], fastenings: [], units: [] };
    const make = (x: number) => ghosts(brush, { ...origin, x }, { ...origin, x }, bp, s);
    const list = make(0), after = place(list, s)(bp);
    assert.equal(after.pieces.length, BUILDS[tool].parts.length);
    assert.equal(new Set(after.pieces.map(p => p.id)).size, list.length);
    assert.deepEqual(parseBlueprint(JSON.parse(JSON.stringify(after)), SCENARIOS).pieces, after.pieces);
    assert.equal(cost(after), buildCost(tool) + after.fastenings.length);
    if (tool === 'platform') assert.equal(place(ghosts(brush, origin, origin, after, s), s)(after), after); // from the very edge it is moved in
    else assert.equal(place(make(s.build.x1), s)(bp), bp);
    if (tool === 'watchtower') {
      const y = surfaceAt(0, 0, after.pieces, []); assert.ok(y > 2);
      assert.equal(unitError({ id: 'archer-1', kind: 'archer', x: 0, y, z: 0, yaw: 45 }, after.pieces, [], s), null);
    }
    const sim = new Simulation(RAPIER, after, { ...s, groups: [], impacts: [] });
    try {
      advance(sim, 210);
      for (const p of after.pieces) {
        const b = sim.body(p.id)!;
        assert.ok(b && !b.shifted && Math.abs(sim.pos(b)[1] - p.y) < 0.05, p.id);
      }
    } finally { sim.free(); }
  });
  test(tool + ' charges all pieces together in Survival and The Long Siege', () => {
    const sv = newSurvival('normal', 12), scenario = survivalScenario(sv);
    const list = ghosts(brush, origin, origin, sv.blueprint, scenario), after = place(list, scenario)(sv.blueprint);
    assert.equal(spend(sv, after), sv.credits - cost(after));
    const { village, blueprint } = newVillage('normal', 9);
    village.known = ['masonry', 'mortar', 'great'];
    const s = longScenario(village), sim = new Simulation(RAPIER, blueprint, s);
    try {
      const spot = { ...origin, z: 3 };
      const parts = ghosts(brush, spot, spot, blueprint, s);
      const built = place(parts, s)(blueprint);
      const order = { type: 'build' as const, pieces: built.pieces.slice(blueprint.pieces.length), fastenings: built.fastenings.slice(blueprint.fastenings.length), units: [] };
      assert.equal(order.pieces.length, BUILDS[tool].parts.length);
      const stock = sim.realm!.s.stock, good = BUILDS[tool].base === 'stone' ? 'stone' : 'wood', bill = priceOf(order)[good]!;
      stock[good] = bill - 1; sim.command(order);
      assert.ok(order.pieces.every(p => !sim.body(p.id))); assert.equal(stock[good], bill - 1);
      stock[good] = bill; sim.command(order);
      assert.ok(order.pieces.every(p => sim.body(p.id))); assert.equal(stock[good], 0);
    } finally { sim.free(); }
  });
}

test('a sized stone wall goes down with every stone square on the one below and stands', () => {
  const s = SCENARIOS.sandbox, bp = { ...s.starter, pieces: [], fastenings: [], units: [] }, at = { x: 0, z: 0, yaw: 0, roll: 0 };
  const wall = ghosts({ tool: 'stone', yaw: 0, roll: null, lift: 0, fastenWith: 'mortar', wall: { ...WALL, wide: 4, high: 3 } }, at, at, bp, s);
  assert.equal(wall.length, 4 * 3); assert.ok(wall.every(g => !g.error));
  for (const g of wall.slice(4)) assert.ok(wall.slice(0, 4).some(f => f.piece!.x === g.piece!.x && f.piece!.z === g.piece!.z), g.piece!.id);
  assert.deepEqual([...new Set(wall.map(g => g.piece!.y))].length, 3);
  const after = place(wall, s, 'mortar')(bp), sim = new Simulation(RAPIER, after, { ...s, groups: [], impacts: [] });
  try { advance(sim, 210); for (const p of after.pieces) { const b = sim.body(p.id)!; assert.ok(!b.shifted && Math.abs(sim.pos(b)[1] - p.y) < 0.05, p.id); } } finally { sim.free(); }
  const dragged = ghosts({ tool: 'stone', yaw: 0, roll: null, lift: 0, fastenWith: 'rope', wall: { ...WALL, wide: 2, high: 2 } }, at, { ...at, z: 2.76 }, bp, s);
  assert.equal(dragged.filter(g => !g.piece!.y || g.piece!.y < 0.3).length, 4, 'a drag sets the width');
});

const drawn = (to: [number, number], o: { yaw?: number; deck?: boolean; braces?: boolean; shields?: boolean } = {}) => {
  const s = { ...SCENARIOS.sandbox, terrain: [], budget: null }, bp = { ...s.starter, pieces: [], fastenings: [], units: [] }, yaw = o.yaw ?? 0, at = { x: -3, z: 1, yaw, roll: 0 };
  const g = ghosts({ tool: 'timberWall', yaw, roll: null, lift: 0, fastenWith: 'rope', wall: { ...WALL, braces: o.braces ?? true, deck: o.deck ?? false, shields: o.shields } }, at, { ...at, x: -3 + to[0], z: 1 + to[1] }, bp, s);
  return { s, bp, g, of: (k: string) => g.map(h => h.piece!).filter(p => p.kind === k) };
};
test('a timber wall is as long as it is dragged, from where the drag began to where it ends, with its braces on the near side', () => {
  for (const deck of [false, true]) for (const [x, z] of [[0.7, 0], [1, 0], [2.5, 0], [6, 0], [-3.25, 0], [0, 4], [4, -3]] as [number, number][]) {
    const w = drawn([x, z], { deck }), L = Math.hypot(x, z), front = w.of('post').filter(p => Math.abs((p.x + 3) * z - (p.z - 1) * x) / L < 0.03), name = `${x},${z} ${deck}`;
    assert.deepEqual(w.g.flatMap(g => g.error ?? []), [], name);
    for (const [ex, ez] of [[-3, 1], [-3 + x, 1 + z]]) assert.ok(front.some(p => Math.hypot(p.x - ex, p.z - ez) < 0.03), `${name}: a post at each end`);
    const gap = L / (front.length - 1); assert.ok(gap >= 0.45 && gap <= 0.92, `${name}: posts ${gap.toFixed(2)} m apart`);
    if (!z) for (const b of w.of('brace')) assert.ok(b.z < 1, `${name}: braces behind`);
  }
  for (const b of drawn([5, 0], { yaw: 180 }).of('brace')) assert.ok(b.z > 1, 'turned around, the braces go to the other side');
  assert.equal(drawn([0.25, 0]).of('post').length, 4, 'a click sets four posts');
});
test('a walkway on a timber wall holds a crowd along either edge, in any length', () => {
  for (const [long, n] of [[0, 4], [1, 2], [5, 8]]) for (const braces of [true, false]) for (const edge of ['front', 'back']) {
    const w = drawn([long, 0], { deck: true, braces }), bp = place(w.g, w.s)(w.bp), boards = w.of('plank'), lo = Math.min(...boards.map(p => p.x - p.cut![2] / 2)) + 0.2, hi = Math.max(...boards.map(p => p.x + p.cut![2] / 2)) - 0.2, z = boards[0].z + (edge === 'front' ? 1 : -1) * 0.62;
    const units = Array.from({ length: n }, (_, i) => ({ id: `archer-${i + 1}`, kind: 'archer' as const, x: lo + ((hi - lo) * i) / (n - 1), y: boards[0].y + 0.07, z, yaw: 0 }));
    const sim = new Simulation(RAPIER, { ...bp, units }, { ...w.s, groups: [], impacts: [] }), name = `${long} m, ${braces ? 'braced' : 'bare'}, ${edge}`;
    try {
      advance(sim, 360);
      assert.ok(sim.units.home.length === n && sim.units.home.every(u => sim.units.feet(u) > 2), `${name}: everybody is still up there`);
      for (const p of bp.pieces) { const b = sim.body(p.id)!; assert.ok(!b.shifted && Math.abs(sim.pos(b)[1] - p.y) < 0.06, `${name}: ${p.id}`); }
    } finally { sim.free(); }
  }
});
test('timber shields stand along the front of a walkway in any length, tied down, without a gap between them', () => {
  assert.equal(drawn([5, 0], { shields: true }).of('merlon').length, 0, 'none without a walkway');
  for (const long of [0, 1, 2.5, 6, 9]) {
    const w = drawn([long, 0], { deck: true, shields: true }), bp = place(w.g, w.s)(w.bp), up = w.of('merlon').sort((a, b) => a.x - b.x), deck = w.of('plank'), front = deck[0].z + deck[0].cut![0] / 2;
    assert.deepEqual(w.g.flatMap(g => g.error ?? []), [], `${long}`); const end = (i: number, s: number) => up.at(i)!.x + s * up.at(i)!.cut![0] / 2, edge = (s: number) => Math.max(...deck.map(p => s * p.x + p.cut![2] / 2)); assert.ok(edge(-1) + end(0, -1) < 0.03 && edge(1) - end(-1, 1) < 0.03, `${long} m: from end to end`);
    for (const [i, m] of up.entries()) {
      assert.ok(front - m.z - 0.17 > -0.01 && front - m.z < 0.3, 'on the front edge'); if (i) { const gap = m.x - up[i - 1].x - (m.cut![0] + up[i - 1].cut![0]) / 2; assert.ok(gap > 0 && gap < 0.04, `${long} m: gap ${gap.toFixed(2)}`); }
      assert.ok(bp.fastenings.some(f => [f.a, f.b].includes(m.id) && [f.a, f.b].some(id => id.startsWith('plank'))), `${m.id} is tied`);
    }
    const units = up.map((m, i) => ({ id: `archer-${i + 1}`, kind: 'archer' as const, x: m.x, y: deck[0].y + 0.07, z: m.z - 0.5, yaw: 0 })), sim = new Simulation(RAPIER, { ...bp, units }, { ...w.s, groups: [], impacts: [] });
    try { advance(sim, 360); for (const p of bp.pieces) assert.ok(!sim.body(p.id)!.shifted, `${long} m: ${p.id}`); assert.ok(sim.units.home.every(u => sim.units.feet(u) > 2)); } finally { sim.free(); }
  }
});
test('archers shoot over the shields of a walkway and are hit less behind them', async () => {
  const { yard, man, run } = await import('./people.lab.ts'), { plan } = await import('../src/sim/layout.ts'), { timber } = await import('../src/sim/fortifications.ts');
  const fight = (shields: boolean) => {
    const y = yard([{ t: 0, count: 8, type: 'bowman' }], { duration: 30, posts: true }), b = plan(SCENARIOS.timber, timber(8, true, true, undefined, shields).parts.map(([k, x, z, yaw, roll, cut]) => [k, x, z - 1.5, yaw, roll, cut]));
    for (const x of [-2, -0.7, 0.7, 2]) man(b, 'archer', x, -2.05, surfaceAt(x, -2.05, b.pieces, y.terrain)); for (const u of b.units) u.hp = 999;
    const us = run(b, y).sim.units; return { hurt: us.home.reduce((n, u) => n + 999 - u.hp, 0), felled: us.list.filter(u => u.side === 'raid' && u.state === 'down').length };
  };
  const open = fight(false), behind = fight(true);
  assert.ok(behind.felled >= 3 && behind.felled >= open.felled - 2, `they still shoot: ${behind.felled} down, ${open.felled} without shields`); assert.ok(behind.hurt < open.hurt / 2, `hit ${behind.hurt} against ${open.hurt}`);
});
test('a walkway takes a 110 kg stone at the top of its posts without coming apart', async () => {
  const { yard, run } = await import('./people.lab.ts'), { plan } = await import('../src/sim/layout.ts'), { timber } = await import('../src/sim/fortifications.ts');
  const r = run(plan(SCENARIOS.timber, timber(4, true, true).parts.map(([k, x, z, yaw, roll, cut]) => [k, x, z - 1, yaw, roll, cut]) as never), yard([], { duration: 8, impacts: [{ t: 3, from: [0, 2.5, 12], target: [0, 1.9, -1], mass: 110, flight: 0.9 }] }));
  assert.equal(r.events.filter(e => e.type === 'release').length, 0);
});

test('crenels stand on a braced deck: a timber shield weighs what boards do, not a solid block', async () => {
  const { yard, run } = await import('./people.lab.ts'), { plan } = await import('../src/sim/layout.ts'), { timber, BUILDS } = await import('../src/sim/fortifications.ts');
  const wall = timber(4, true, true).parts.map(([k, x, z, yaw, roll, cut]) => [k, x, z - 1.5, yaw, roll, cut]);
  const crenels = BUILDS.crenels.parts.map(([k, x, z, yaw, roll, cut]) => [k, x, z - 1.5 + 0.23, yaw, roll, cut]);
  const r = run(plan(SCENARIOS.timber, [...wall, ...crenels] as never), yard([], { duration: 4 }));
  assert.equal(r.events.filter((e) => e.type === 'release').length, 0, 'no tie gives way');
  assert.ok(r.sim.body('merlon-1')!.rb.mass() < 60, 'a timber shield is boards, not a solid block');
});

test('Crenels keep to the wall top: shorter near its ends, and refused only where there is no room', () => {
  const sc = { ...SCENARIOS.sandbox, terrain: [] }, wall = [-0.93, 0, 0.93].map((x, i) => ({ id: `stone-${i + 1}`, kind: 'stone' as const, x, y: .25, z: 0, yaw: 0 }));
  for (const masonry of [false, true]) for (const x of [-1.3, 0, 1, 1.33]) {
    const bp = { ...SCENARIOS.sandbox.starter, pieces: wall, fastenings: [], units: [] }, brush: Brush = { tool: 'crenels', yaw: 0, roll: null, lift: 0, fastenWith: 'mortar', wall: { ...WALL, masonry } };
    const from = spotFor(brush, { x, y: .5, z: .1, n: [0, 1, 0], id: wall[x < -.47 ? 0 : x > .47 ? 2 : 1].id }, bp, sc), row = ghosts(brush, from, from, bp, sc);
    assert.deepEqual(row.map(g => g.error), row.map(() => null), `${masonry} ${x}`);
    const ends = row.map(g => [g.piece!.x - g.piece!.cut![0] / 2, g.piece!.x + g.piece!.cut![0] / 2]).sort((a, b) => a[0] - b[0]);
    assert.ok(ends[0][0] >= -1.4 && ends.at(-1)![1] <= 1.4, 'nothing over the end'); assert.ok(Math.abs(ends.at(-1)![1] - ends[0][0] - 2) < .1, 'two metres for a click');
    for (let i = 1; i < ends.length; i++) assert.ok(ends[i][0] - ends[i - 1][1] < .03, 'no gaps');
    assert.ok(row.every(g => g.piece!.kind === (masonry ? 'stone' : 'merlon') && Math.abs(g.piece!.y - 1.06) < .01));
  }
});
