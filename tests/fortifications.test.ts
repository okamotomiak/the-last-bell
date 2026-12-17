import test from 'node:test';
import assert from 'node:assert/strict';
import { newRecording, terrainAt } from '../src/game/recording.ts';
import { RAPIER, run } from './lab.ts';
import { CASTLES } from '../src/sim/challenges/castles.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation, type SimEvent } from '../src/sim/sim.ts';
import { bays } from '../src/sim/masonry.ts';
import { BUILDS, buildCost, type Build } from '../src/sim/fortifications.ts';
import { cost, parseBlueprint, surfaceAt, unitError, type Scenario, type V3 } from '../src/sim/model.ts';
import { newVillage, longScenario, priceOf } from '../src/sim/village.ts';
import { newSurvival, survivalScenario, spend } from '../src/sim/survival.ts';
import { ghosts, place } from '../src/game/editing.ts';
import { CastleView } from '../src/game/view/castle.ts';

function advance(sim: Simulation, frames: number) {
  const events: SimEvent[] = [];
  for (let i = 0; i < frames; i++) { sim.step(); events.push(...sim.drain().events); }
  return events.filter(e => e.masonry);
}
const empty = (s: Scenario) => new Simulation(RAPIER, { ...s.starter, units: [] }, { ...s, engines: [], groups: [], objective: false });

for (const s of Object.values(CASTLES)) {
  test(s.id + ' repeated hits open a local breach in both collision and pathfinding, rewind restores it', () => {
    const sim = empty(s), view = new CastleView(s, true), x = s.id === 'narrows' ? -8.025 : 12.48;
    try {
      const floor = () => sim.floor(x, -1), mesh = view.group.children[0] as import('three').InstancedMesh;
      const ray = () => sim.w.castRay(new RAPIER.Ray({ x, y: 1.8, z: 2 }, { x: 0, y: 0, z: -1 }), 4, true);
      const hit = () => { sim.boulder([x, 1.8, 4], [0, 0, -16], 140, 'raid'); return advance(sim, 90); };
      assert.ok(floor() > 3);
      const first = hit(); assert.equal(first[0].type, 'strain'); assert.ok(ray());
      const events = [...first, ...hit()], breach = events.find(e => e.type === 'fracture')!;
      assert.equal(breach.masonry!.height, 0); assert.ok(floor() < 1); assert.ok(!ray());
      assert.ok(sim.bodies.some(b => b.parent === breach.id && b.shifted && !b.gone));
      advance(sim, 110);
      assert.ok(sim.nav.path(x, 4, x, -5, 0.6, 0, 1, { links: false }).ok);
      assert.ok(sim.floor(x + (s.id === 'narrows' ? -2.25 : 2.36), -1) > 3);
      const r = newRecording(1, s.starter, s);
      r.events = events;
      const inWay = (tick: number) => terrainAt(r, tick).some(t => Math.abs(t.c[0] - x) < t.h[0] && Math.abs(t.c[2] + 1) < t.h[2]);
      assert.ok(!inWay(breach.tick)); assert.ok(inWay(breach.tick - 1));
      view.update(events, breach.tick);
      const cut = mesh.geometry.drawRange.count; assert.ok(cut < mesh.geometry.index!.count);
      view.update(events, 0); assert.equal(mesh.geometry.drawRange.count, mesh.geometry.index!.count);
      view.update(events, breach.tick); assert.equal(mesh.geometry.drawRange.count, cut);
    } finally { sim.free(); view.dispose(); }
  });
  test(s.id + ' a high tower strike leaves a stump and drops the unsupported gate arch', () => {
    const sim = empty(s), x = s.id === 'narrows' ? 3.1 : 4.2;
    try {
      const hit = () => { sim.boulder([x, 6, 5], [0, 0, -16], 140, 'raid'); return advance(sim, 65); };
      const events = [...hit(), ...hit()];
      assert.ok(events.some(e => e.type === 'fracture' && /Tower/.test(e.observed) && e.masonry!.height > 0));
      assert.ok(events.some(e => e.type === 'fracture' && /arch/.test(e.observed) && e.power === 0));
      assert.ok(sim.floor(x, 0) < 5); assert.ok(sim.floor(s.id === 'narrows' ? 11.7 : -4.2, 0) > 7);
    } finally { sim.free(); }
  });
  test(s.id + ' inner stronghold can lose a bay and the spire needs its central support', () => {
    const sim = empty(s), narrows = s.id === 'narrows';
    try {
      const p: V3 = narrows ? [2, 6, -21] : [0, 8, -33];
      sim.boulder(p, [0, 0, -24], 340, 'raid');
      const events = advance(sim, 40);
      assert.ok(events.some(e => e.type === 'fracture' && e.observed.includes(narrows ? 'Keep' : 'Abbey')));
      if (!narrows) assert.ok(events.some(e => e.observed === 'Spire collapsed'));
      assert.ok(events.filter(e => e.type === 'fracture').every(e => e.masonry!.height === bays(s)[e.masonry!.index].base));
    } finally { sim.free(); }
  });
}

test('a ram can breach masonry when there is no wooden gate to attack', () => {
  const s = CASTLES.narrows;
  const r = run({ ...s.starter, pieces: [], fastenings: [], units: [] }, {
    ...s, groups: [], objective: false, engines: [{ id: 'ram-1', type: 'ram', t: 0, x: -8.025, z: 8, yaw: 180 }],
  }, {}, undefined, 23);
  try {
    const crack = r.events.find(e => e.type === 'strain' && e.masonry);
    const fall = r.events.find(e => e.type === 'fracture' && e.id === crack?.id);
    assert.ok(crack && fall && crack.tick < fall.tick);
    assert.ok(r.events.some(e => e.type === 'breach' && e.id === 'ram-1' && e.tick > fall.tick));
  } finally { r.sim.free(); }
});

const tools = Object.keys(BUILDS) as Build[];
for (const tool of tools) {
  const brush = { tool, yaw: 45, roll: null, lift: 0, fastenWith: 'rope' as const };
  const origin = { x: 0, z: 0, yaw: 45, roll: 0 };
  test(tool + ' makes a stable, editable, round-trippable assembly and rejects partial builds', () => {
    const s = SCENARIOS.sandbox, bp = { ...s.starter, pieces: [], fastenings: [], units: [] };
    const make = (x: number) => ghosts(brush, { ...origin, x }, origin, bp, s);
    const list = make(0), after = place(list, s)(bp);
    assert.equal(after.pieces.length, BUILDS[tool].parts.length);
    assert.equal(new Set(after.pieces.map(p => p.id)).size, list.length);
    assert.deepEqual(parseBlueprint(JSON.parse(JSON.stringify(after)), SCENARIOS).pieces, after.pieces);
    assert.equal(cost(after), buildCost(tool) + after.fastenings.length);
    assert.equal(place(make(s.build.x1), s)(bp), bp);
    if (tool === 'watchtower') {
      const y = surfaceAt(0, 0, after.pieces, []); assert.ok(y > 3);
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
      const stock = sim.realm!.s.stock, good = tool === 'woodCrenels' ? 'wood' : 'stone', bill = priceOf(order)[good]!;
      stock[good] = bill - 1; sim.command(order);
      assert.ok(order.pieces.every(p => !sim.body(p.id))); assert.equal(stock[good], bill - 1);
      stock[good] = bill; sim.command(order);
      assert.ok(order.pieces.every(p => sim.body(p.id))); assert.equal(stock[good], 0);
    } finally { sim.free(); }
  });
}
