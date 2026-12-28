import assert from 'node:assert/strict';
import test from 'node:test';
import { RAPIER } from './lab.ts';
import { bench, blank, stock } from '../src/game/designer.ts';
import { DesignTest, trialRun, type TestWind } from '../src/game/designerTest.ts';
import { testSite } from '../src/game/designYard.ts';
import { Simulation } from '../src/sim/sim.ts';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';

function panel() {
  const draft = blank(), p = stock(draft, 'merlon');
  Object.assign(p, { y: 4, cut: [2, 1, .1] });
  draft.pieces.push(p);
  return draft;
}

test('trap tests and deployed timber take the same wind load, including direction and face area', t => {
  const draft = panel(), id = draft.pieces[0].id;
  const run = (wind: TestWind) => {
    const { bp, sc } = trialRun(draft, wind);
    const d = new DesignTest(RAPIER, bp, undefined, 'scout', sc);
    const state = newSurvival('normal', 5);
    const deployed = new Simulation(RAPIER, { ...state.blueprint, pieces: [{ ...draft.pieces[0], assembly: 'rig-1' }] },
      { ...survivalScenario(state), engines: [], groups: [], repel: false, weather: sc.weather });
    t.after(() => { d.free(); deployed.free(); });
    d.advance(30);
    for (let i = 0; i < 30; i++) deployed.step();
    const at = d.sim.pos(d.sim.body(id)!);
    assert.deepEqual(at, deployed.pos(deployed.body(id)!));
    return at;
  };
  const still = run([0, 0]), north = run([0, -12]), south = run([0, 12]), edge = run([12, 0]);
  assert.equal(still[2], 0);
  assert.ok(north[2] < -.01 && south[2] > .01);
  assert.ok(edge[0] > 0 && edge[0] < south[2] / 5);
  assert.equal(draft.pieces[0].assembly, undefined);
  assert.deepEqual(bench.weather?.wind, [0, 0]);
});

test('wind overrides stay local to the test and preserve yard rain, sky and other structures', () => {
  const draft = panel(), yard = panel();
  const site = testSite(draft, { bp: yard, sc: { ...bench, weather: { wind: [4, 5], rain: .6, sky: 'storm' } },
    centre: { x: 3, z: 0 }, floor: 0 });
  const before = structuredClone(site);
  const { bp, sc } = trialRun(draft, [-3, 0], site);
  assert.deepEqual(sc.weather, { wind: [-3, 0], rain: .6, sky: 'storm' });
  assert.ok(bp.pieces[0].assembly && !bp.pieces[1].assembly);
  assert.deepEqual(site, before);
  assert.deepEqual(trialRun(draft, [-3, 0], site), { bp, sc });
});
