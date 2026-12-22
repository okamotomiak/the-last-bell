import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bench, blank, designPlan, parts, setPart, stock, locate, join, joints } from '../src/game/designer.ts';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { landAt, landUnder, nearbyFit, trail, workCentre, yardFit } from '../src/game/designYard.ts';
import { toolHelp, controlHint } from '../src/game/ui/designHints.ts';
import { jointOptions, jointValue, jointHelp, jointHint } from '../src/game/ui/jointHelp.ts';
import { connect, drawWire, setLine } from '../src/game/ropeEditor.ts';
import { cost, wireError, wirePoints, type Blueprint } from '../src/sim/model.ts';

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
  const sc = survivalScenario(state), centre = workCentre(sc);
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
