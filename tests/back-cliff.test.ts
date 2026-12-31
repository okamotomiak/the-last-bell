// The ground for building runs up to the cliff behind the bell on every map, and nobody slips between a wall and the rock.
import assert from 'node:assert/strict';
import test from 'node:test';
import { SIEGE0, siegeScenario } from '../src/game/siege.ts';
import { landHeight } from '../src/game/view/world.ts';
import { plan } from '../src/sim/layout.ts';
import { LONG_GROUNDS } from '../src/sim/longMaps.ts';
import { placementError, surfaceAt, unitError, type Piece, type Scenario } from '../src/sim/model.ts';
import { CHALLENGES, SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { survivalField } from '../src/sim/survival.ts';
import { GROUNDS } from '../src/sim/survivalMaps.ts';
import { SETTLE } from '../src/sim/tune.ts';
import { landOf } from '../src/sim/village.ts';
import { RAPIER } from './lab.ts';

const survival = (g: (typeof GROUNDS)[number]) => ({ ...SCENARIOS.sandbox, id: 'survival', ...survivalField(g) }) as Scenario;
const maps: [string, Scenario][] = [...GROUNDS.map(g => ['Survival ' + g.id, survival(g)] as [string, Scenario]), ...LONG_GROUNDS.map(g => ['Long Siege ' + g.id, landOf(g.id)] as [string, Scenario]),
  ...CHALLENGES.map(id => [id, SCENARIOS[id]] as [string, Scenario]), ['small Sandbox', siegeScenario({ ...SIEGE0, large: false })], ['large Sandbox', siegeScenario({ ...SIEGE0, large: true })]];
const post = (x: number, z: number, n = 1, floor = 0): Piece => ({ id: 'post-' + n, kind: 'post', x, y: floor + 1.2, z, yaw: 0 });

test('on every map a post can stand against whatever is behind the bell', () => {
  for (const [name, s] of maps) {
    // one of the castles stands on terraces
    const sea = s.land === 'sea', on = (x: number, z: number) => post(x, z, 1, surfaceAt(x, Math.max(z, s.yard.z0 + .1), [], s.terrain)), x = [0, 1, -1, 2, -2, 10, 16].find(x => !placementError(on(x, s.build.z0 + .3), [], s));
    assert.notEqual(x, undefined, name);
    if (sea) assert.equal(s.build.z0, s.yard.z0, name); // the land ends here
    else assert.ok(landHeight(s, x!, s.build.z0) > .8, `${name}: the last of it is in the rock`);
    assert.equal(placementError(on(x!, s.build.z0 - .5), [], s), 'Outside the build area', name);
    assert.equal(placementError(on(s.bell[0], s.bell[2] - 1), [], s), 'Keep the capture ring clear', name);
  }
});

test('nobody is placed in the cliff, or pushed into it', () => {
  const s = { ...siegeScenario({ ...SIEGE0, large: true, engines: [] }), groups: [{ t: 0, count: 6 }] };
  assert.equal(unitError({ id: 'archer-1', kind: 'archer', x: 0, y: 0, z: s.yard.z0 - .5, yaw: 0 }, [], [], s), 'Outside the yard');
  const sim = new Simulation(RAPIER, plan(s, []), s);
  try {
    for (let t = 0; t < SETTLE + 120; t++) sim.step();
    const men = sim.units.list.filter(u => u.side === 'raid'); assert.ok(men.length);
    for (const u of men) { u.b.rb.setTranslation({ x: u.x, y: u.y, z: s.yard.z0 + 1 }, true); u.b.rb.setLinvel({ x: 0, y: 2, z: -30 }, true); }
    for (let t = 0; t < 60; t++) { sim.step(); for (const u of men) if (!u.b.gone) assert.ok(u.z >= s.yard.z0, String(u.z)); }
  } finally { sim.free(); }
});

/** Posts from the cliff on one side of the bell, round the front of it and back to the cliff on the other. */
const ringed = (s: Scenario, back: number) => {
  const out: Piece[] = [], put = (x: number, z: number) => { out.push(post(+x.toFixed(2), +z.toFixed(2), out.length + 1)); };
  for (let z = s.bell[2] + 3; z > back; z -= .5) { put(-4, z); put(4, z); }
  for (let x = -3.5; x < 4; x += .5) put(x, s.bell[2] + 3);
  return out;
};
test('a wall round the bell closes against the rock, and one that stops short does not', () => {
  const s = survival(GROUNDS[1]), open = (back: number) => {
    const pieces = ringed(s, back); for (const p of pieces) assert.equal(placementError(p, pieces, s), null, p.id);
    const sim = new Simulation(RAPIER, { ...plan(s, []), pieces }, { ...s, groups: [] });
    try { for (let t = 0; t < SETTLE; t++) sim.step(); return sim.nav.path(0, 5, 0, s.bell[2], s.ring, 0, 4).ok; } finally { sim.free(); }
  };
  assert.equal(open(s.build.z0 + .2), false, 'closed'); assert.equal(open(s.yard.z0 + 1.6), true, 'open');
});
test('raiders still come for a bell that is walled in up to the cliff', () => {
  const s = { ...survival(GROUNDS[1]), objective: true, duration: 120, engines: [], impacts: [], groups: [{ type: 'axeman' as const, t: 0, count: 8 }] };
  const sim = new Simulation(RAPIER, { ...plan(s, []), pieces: ringed(s, s.build.z0 + .2) }, s);
  try { for (let t = 0; t < SETTLE + 125 * 60 && !sim.result; t++) sim.step(); assert.equal(sim.result?.won, false); } finally { sim.free(); }
});
