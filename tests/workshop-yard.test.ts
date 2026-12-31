import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bench, blank, designPlan, openDesign, parts, setPart, stock, locate, join, joints } from '../src/game/designer.ts';
import { starterPlans } from '../src/game/starterPlans.ts';
import { newVillage, longScenario, readLong } from '../src/sim/village.ts';
import { newSurvival, survivalScenario, buy, parseSurvival } from '../src/sim/survival.ts';
import { buildArea, clearStart, landAt, landUnder, nearbyFit, outsideError, testSite, trail, workCentre, yardFit } from '../src/game/designYard.ts';
import { toolHelp, controlHint } from '../src/game/ui/designHints.ts';
import { jointOptions, jointValue, jointHelp, jointHint } from '../src/game/ui/jointHelp.ts';
import { connect, drawWire, setLine } from '../src/game/ropeEditor.ts';
import RAPIER from '@dimforge/rapier3d-compat';
import { DesignTest } from '../src/game/designerTest.ts';
import { HZ } from '../src/sim/tune.ts';
import { SIEGE0, siegeScenario } from '../src/game/siege.ts';
import { inRect, cost, wireError, wirePoints, type Blueprint } from '../src/sim/model.ts';

function check(value: Blueprint | string) {
  if (typeof value === 'string') assert.fail(value);
  return value;
}
function post(x: number, z: number, b = blank()) {
  return check(setPart(b, locate(b, stock(b, 'post', 0, 2.4), [x, 0, z], true, true)));
}
test('Reference pieces and feet stay separate even when the draft reuses their IDs', () => {
  const yard = post(0, 0),
    draft = post(-2, 1, post(2, 1));
  const original = structuredClone({ yard, draft });
  const result = yardFit(draft, yard, bench, { x: 1, z: 2 });
  assert.equal(result.error, null);
  assert.deepEqual(
    result.next.pieces.map((p) => [p.x, p.z]),
    [
      [0, 0],
      [3, 3],
      [-1, 3],
    ],
  );
  assert.equal(new Set(result.next.pieces.map((p) => p.id)).size, 3);
  assert.equal(cost(result.next), cost(yard) + cost(draft));
  assert.deepEqual(
    result.next.fastenings.map((f) => f.a),
    result.next.pieces.map((p) => p.id),
  );
  assert.deepEqual({ yard, draft }, original);
  assert.equal(designPlan(draft, 'draft').pieces.length, 2);
});

test('Placing the draft moves pulley and tripwire with the selected spot', () => {
  const draft = post(1, 0, post(0, -1, post(-1, 0)));
  const [a, b, c] = draft.pieces;
  const eye = (id: string) => ({ id, point: [0, 1, 0] as [number, number, number] });
  const line = connect(draft, eye(a.id), eye(c.id), eye(b.id));
  const withWire = check(setLine(draft, bench, drawWire(a, line, [-1, 0, 1], [1, 0, 1])));
  const result = yardFit(withWire, post(0, 0), bench, { x: 3, z: 2 });
  assert.equal(result.error, null);
  const pieces = result.next.pieces;
  const rope = result.next.fastenings.find((f) => f.cable)!;
  assert.equal(rope.a, pieces[1].id);
  assert.equal(rope.b, pieces[3].id);
  assert.equal(rope.cable?.via?.id, pieces[2].id);
  assert.deepEqual(wirePoints(pieces[1], bench, rope.rig!), [
    [2, 0.24, 3],
    [4, 0.24, 3],
  ]);
});

test('Exact placement respects the yard boundaries, budget, units, water and existing objects', () => {
  const yard = post(0, 0),
    draft = post(0, 0);
  const origin = workCentre(bench);
  assert.deepEqual(origin, { x: 0, z: 0 });
  assert.deepEqual(workCentre(bench, { x: 200, z: -13 }), { x: 10, z: -7 });
  const conflict = yardFit(draft, yard, bench, origin);
  assert.equal(conflict.next, yard);
  assert.match(conflict.error!, /Overlaps Post/);
  assert.match(yardFit(draft, yard, bench, { x: 10, z: 1 }).error!, /Outside/);
  assert.match(yardFit(draft, blank(), { ...bench, budget: 0 }, origin).error!, /budget/);
  assert.match(yardFit(draft, blank(), { ...bench, moats: [{ x0: -1, x1: 1, z0: -1, z1: 1 }] }, origin).error!, /moat/);
  const defended = blank();
  defended.units = [{ id: 'guard-1', kind: 'guard', x: 0, y: 0, z: 0, yaw: 0 }];
  assert.ok(yardFit(draft, defended, bench, origin).error);
});

test('The yard underlay follows the exact elevation used to place a trap', () => {
  const sc = { ...bench, terrain: [{ c: [0, 0.5, 0] as [number, number, number], h: [1, 0.5, 1] as [number, number, number] }] };
  const bp = post(0, 0);
  const result = yardFit(bp, blank(), sc, { x: 0, z: 0 });
  assert.equal(result.error, null);
  assert.equal(result.floor, 1);
  assert.equal(result.next.pieces[0].y, 2.2);
  assert.match(yardFit(post(2, 0, bp), blank(), sc, { x: 0, z: 0 }).error!, /level ground/);
});

test('All palette entries, joint choices and core designer actions have help', () => {
  for (const k of parts) assert.ok(toolHelp[k]?.length > 25, k);
  for (const [k, v] of Object.entries(toolHelp)) assert.ok(v.length > 25, k);
  for (const k of [
    'Show yard',
    'Place here',
    'Set area',
    'Find a fit',
    'Fix foot with iron',
    'Test with raider',
    'Change test speed',
    'Fit design',
    'Depth',
    'Increase Diameter',
    'Decrease Length',
    'Line length',
    'Slack',
    'Let out',
    'Follow gate orders',
    'Mirror',
    'Stress',
    'First failure · 2 s',
    'Undo',
    'Redo',
    'Raider start',
    'Fit latch',
  ])
    assert.ok(controlHint(k), k);
  for (const stone of [false, true]) {
    const b = blank(),
      kind = stone ? 'stone' : 'post';
    const draft = check(setPart(b, locate(b, stock(b, kind), [0, 0, 0], true, true)));
    const joint = joints(draft).find((j) => j.b === 'ground')!;
    for (const k of jointOptions(stone)) {
      const change = check(join(draft, joint, k));
      assert.equal(jointValue(joints(change)[0].tie), k);
      assert.ok(jointHelp[k].hint.length > 20);
      assert.match(jointHint(k, true), /base|ground/);
    }
  }
});


test('Survival names the posts on different levels and finds a valid preview without buying or moving parts', () => {
  const state = newSurvival('normal', 21);
  // Anchor the height check to the stone shelf behind the field.
  const sc = survivalScenario(state), centre = workCentre(sc, {x: 0, z: .5});
  const bp = state.blueprint, draft = post(-4.75, -4, post(0, 0));
  const initial = structuredClone({ bp, draft });
  const blocked = yardFit(draft, bp, sc, centre);
  assert.deepEqual(blocked.conflict, [0, 1]);
  assert.match(blocked.error!, /Post 02 is 1.2 m above Post 01/);
  assert.equal(blocked.next, bp);
  const spot = nearbyFit(draft, {bp, sc, centre, floor: blocked.floor});
  assert.ok(spot);
  assert.deepEqual({bp, draft}, initial);
  const fit = yardFit(draft, bp, sc, spot);
  assert.equal(fit.error, null);
  assert.equal(fit.conflict, undefined);
  assert.equal(fit.next.pieces.length, 2);
  assert.equal(fit.next.pieces[1].x - fit.next.pieces[0].x, -4.75);
  assert.equal(fit.next.pieces[1].z - fit.next.pieces[0].z, -4);
  assert.equal(cost(fit.next), cost(draft));
  assert.deepEqual(fit.next.fastenings.map(f => f.b), ['ground', 'ground']);
});

test('fit search respects existing defenses and gives up safely if the yard cannot accept the design', () => {
  const sc = { ...bench, terrain: [{ c: [0, .5, 0] as [number, number, number], h: [.5, .5, .5] as [number, number, number] }] };
  const draft = post(2, 0, post(0, 0));
  const centre = workCentre(sc), bp = post(-.75, 0);
  assert.match(yardFit(draft, bp, sc, centre).error!, /Post 01 is 1 m above Post 02/);
  const spot = nearbyFit(draft, {bp, sc, centre, floor: 1});
  assert.ok(spot);
  assert.notDeepEqual(spot, {x:-.75,z:0});
  assert.equal(yardFit(draft, bp, sc, spot).error, null);
  assert.equal(nearbyFit(draft, {bp, sc: {...sc, budget: 0}, centre, floor: 1}), undefined);
});

test('On a cliff the tripwire stakes stand at its foot, and the cord goes over the edge', () => {
  const sc = survivalScenario(newSurvival('normal', 7)), cliff = sc.terrain[0], top = cliff.c[1] + cliff.h[1];
  const yard = { sc, centre: { x: cliff.c[0], z: cliff.c[2] }, floor: top };
  assert.equal(landAt(yard, 0, 0), 0);
  assert.equal(landAt(yard, 3, 0), -top);
  // Straight down, and at a slant that would pass over the edge and land beyond it.
  assert.deepEqual(landUnder(yard, () => [3, 0, 0]), [3, -top, 0]);
  assert.deepEqual(landUnder(yard, () => [.25, 0, 0]), [.25, 0, 0]);
  assert.deepEqual(landUnder(yard, (h) => [1.5 - h, 0, 0]), [1.5 + top, -top, 0]);
  const cord = trail(yard, [0, 1, 0], [3, -top, 0]);
  assert.equal(cord.length, 4);
  assert.ok(Math.abs(cord[1][0] - cord[2][0]) < .06 && Math.abs(cord[1][1] - cord[2][1] - top) < .01, 'drops down the face');
  // The whole trap fits there with its stakes below, and warns when only one is.
  const draft = post(0, 0), wired = (x: number, z: number) => {
    const p = draft.pieces[0], rig = { mode: 'wire' as const, dx: 0, dz: 0, threshold: 150, wire: [x, -1, x, z] as [number, number, number, number] };
    return wireError({ ...p, x: yard.centre.x, z: yard.centre.z }, sc, rig);
  };
  assert.equal(wired(3, 1), null);
  assert.match(wireError({ ...draft.pieces[0], x: yard.centre.x, z: yard.centre.z }, sc, { mode: 'wire', dx: 0, dz: 0, threshold: 150, wire: [0, 0, 3, 0] })!, /same level/);
});

test('a test in the yard keeps the raider out of its rock and water, and leaves the draft and the yard alone', async (t) => {
  await RAPIER.init();
  // Rock across the yard but for a gap on the left, and water behind it: the straight way from the start is shut.
  const sc = { ...bench, moats: [{ x0: -1, x1: 9, z0: -3, z1: -1 }], terrain: [{ c: [4, 1.5, 1] as [number, number, number], h: [6, 1.5, 0.5] as [number, number, number] }] };
  const draft = post(-1, -4), there = post(3, 5), kept = structuredClone({ draft, there });
  const yard = { bp: there, sc, centre: { x: 1, z: 0 }, floor: 0 }, site = testSite(draft, yard);
  assert.deepEqual({ draft, there }, kept);
  assert.deepEqual(site.bp.pieces.map((p) => [p.id === 'post-1', p.x, p.z]), [[true, 0, -4], [false, 3, 5]]);
  assert.equal(new Set(site.bp.fastenings.map((f) => f.id)).size, 2);
  assert.ok(site.bp.fastenings.every((f) => site.bp.pieces.some((p) => p.id === f.a)));
  assert.deepEqual(clearStart(site, [0, 0, 4]), [0, 0, 4]);
  const moved = clearStart(site, [2, 0, 1])!; assert.ok(moved && Math.abs(moved[2] - 1) > 0.5, 'not inside the rock');
  const run = new DesignTest(RAPIER, site.bp, [1, 0, 4], 'scout', site.sc); t.after(() => run.free());
  let left = 9;
  for (let i = 0; i < 14 * HZ; i += 6) {
    run.advance(6);
    for (const u of run.sim.units.raiders) {
      left = Math.min(left, u.x);
      assert.ok(!sc.moats.some((m) => inRect(m, u.x, u.z, -0.4)) || u.y > 0.5, 'never walks on the water');
      assert.ok(!(u.x > -1.8 && Math.abs(u.z - 1) < 0.4 && u.y < 2), 'never walks through the rock');
    }
  }
  assert.ok(left < -1.8, 'went round by the gap');
});

test('both wave yards fit a saved swinging log beyond the old front and keep the camp clear', () => {
  const survival = newSurvival('normal', 21), long = newVillage('normal', 21);
  long.village.known = ['gates', 'iron', 'spikes', 'pits', 'logs'];
  const draft = check(openDesign(starterPlans().find(p => p.icon === 'swing')!.plan));
  for (const [sc, bp, oldFront] of [
    [survivalScenario(survival), survival.blueprint, 7],
    [longScenario(long.village), long.blueprint, 9],
  ] as const) {
    assert.equal(sc.build.z1, oldFront + 10);
    assert.equal(sc.yard.z1, sc.entry.z1);
    assert.ok(sc.entry.z0 >= sc.build.z1 + 5);
    const centre = workCentre(sc, {x: 0, z: oldFront + 6});
    const fit = yardFit(draft, bp, sc, centre, sc.village);
    assert.equal(fit.error, null);
    assert.ok(fit.ghosts.length && fit.ghosts.every(g => g.piece!.z > oldFront));
    assert.match(yardFit(draft, bp, sc, {x: 0, z: sc.entry.z0}).error!, /inside the build area/);
    const saved = sc.village
      ? readLong({village: long.village, blueprint: fit.next})
      : parseSurvival(buy(survival, fit.next));
    assert.deepEqual(saved.blueprint.pieces.map(p => p.z), fit.next.pieces.map(p => p.z));
    assert.equal(saved.blueprint.fastenings.length, fit.next.fastenings.length);
  }
});

test('With the yard shown a part may stand anywhere in its build area, and nowhere past it', () => {
  const sc = siegeScenario({ ...SIEGE0, large: true }), centre = { x: 2, z: 1 }, yard = { sc, centre };
  assert.deepEqual(buildArea(yard), { x0: -18, x1: 14, z0: -13, z1: 6 });
  // Past the old edge of the grid, just inside the dashed line, as far as it goes on the other side, and on every front corner.
  for (const [x, z] of [[13.75, 4.5], [-17.75, 0], [13.75, 5.75], [-17.75, 5.75]]) {
    const draft = post(x, z);
    assert.equal(outsideError(blank(), draft, yard), null, `${x}, ${z}`);
    assert.equal(yardFit(draft, blank(), sc, centre).error, null, `${x}, ${z}`);
  }
  for (const [x, z] of [[14, 0], [-18, 0], [0, 6.5], [0, -13.5]]) assert.equal(outsideError(blank(), post(x, z), yard), 'Outside the build area');
  // The open grid keeps its own edge while the yard is hidden.
  assert.deepEqual(buildArea(), bench.build);
  assert.equal(outsideError(blank(), post(9.75, 0)), null);
  assert.equal(outsideError(blank(), post(13.75, 0)), 'Outside the build area');
});

test('A part left outside when the area moves or the yard is hidden does not block other edits, and can be brought back', () => {
  const far = post(13.75, 0), more = post(0, 0, far), id = far.pieces[0].id;
  const at = (x: number) => ({ ...more, pieces: more.pieces.map((p) => (p.id === id ? { ...p, x } : p)) });
  assert.equal(outsideError(far, more), null);
  assert.equal(outsideError(more, at(11)), null);
  assert.equal(outsideError(more, at(5)), null);
  assert.equal(outsideError(at(5), more), 'Outside the build area');
});

test('Tripwire stakes follow the same edge as parts', () => {
  const sc = siegeScenario({ ...SIEGE0, large: true }), yard = { sc, centre: { x: 0, z: 0 } };
  const bp = post(9, 0), a = bp.pieces[0].id;
  const wired = (x: number): Blueprint => ({ ...bp, fastenings: [...bp.fastenings,
    { id: 'rope-1', a, b: 'ground', kind: 'rope', rig: { mode: 'wire', wire: [0, 1, x - 9, 1], dx: 0, dz: 1, threshold: 150 } }] });
  assert.equal(outsideError(bp, wired(15), yard), null);
  assert.equal(outsideError(bp, wired(17), yard), 'Keep both ends inside the build area');
  assert.equal(outsideError(bp, wired(15)), 'Keep both ends inside the build area');
});

test('A plan wider than the open grid opens again', () => {
  const wide = post(-15, 0, post(15, 0));
  const back = check(openDesign(designPlan(wide, 'Wide')));
  assert.deepEqual(back.pieces.map((p) => p.x), wide.pieces.map((p) => p.x));
});
