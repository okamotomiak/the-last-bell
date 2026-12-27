import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { DesignTest } from '../src/game/designerTest.ts';
import { bench, blank, designPlan, openDesign, stock, room } from '../src/game/designer.ts';
import { connect, isJoin, knots, knotWorld, lengthOf, rehang, setLine, splitLine, spotAt, tidyJoins, untieJoin, type LineSpot } from '../src/game/ropeEditor.ts';
import { previewTrap, validTrapPlan } from '../src/game/trapPlans.ts';
import { fittingTools } from '../src/sim/fittings.ts';
import { dist } from '../src/sim/math.ts';
import { cost, parseBlueprint, runError, wheels, type Blueprint, type Fastening, type V3 } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { testBuild } from '../src/sim/stress.ts';

// Two posts with a crossbar, and two logs under it. One log hangs on a chain.
function yard(size = 0.3) {
  const bp = blank();
  const put = (k: 'post' | 'beam', x: number, y: number, cut: V3) => {
    const p = stock(bp, k);
    Object.assign(p, { x, y, z: 0, yaw: 0, cut });
    delete p.postHeight;
    bp.pieces.push(p);
    return p;
  };
  const posts = [-3, 3].map((x) => put('post', x, 2.5, [0.5, 5, 0.5]));
  const bar = put('beam', 0, 5.25, [7, 0.5, 0.5]);
  const logs = [-0.9, 0.9].map((x) => put('beam', x, 1.8, [1.4, size, size]));
  for (const p of posts) bp.fastenings.push({ id: 'foot-' + p.id, kind: 'iron', a: p.id, b: 'ground' }, { id: 'top-' + p.id, kind: 'iron', a: p.id, b: bar.id });
  const line = connect(bp, { id: logs[0].id, point: [0, 0, 0] }, { id: bar.id, point: [0, -0.25, 0] });
  line.cable!.material = 'chain';
  bp.fastenings.push(line);
  return { bp, bar, logs, line };
}
const must = <T>(v: T | string): T => {
  assert.notEqual(typeof v, 'string', String(v));
  return v as T;
};
function tie(bp: Blueprint, from: string, spot: LineSpot) {
  const at = must(splitLine(bp, spot));
  const f = connect(at.bp, { id: from, point: [0, 0, 0] }, at.knot);
  f.cable!.material = 'chain';
  return { bp: must(setLine(at.bp, room, f)), join: at.knot.id, branch: f.id };
}
const cables = (bp: Blueprint) => bp.fastenings.filter((f) => f.cable);

test('A chain can be tied to any point along another one, and the join stays where the pointer was', () => {
  const { bp, logs, line } = yard();
  for (const t of [0.25, 0.5, 0.83]) {
    const next = tie(bp, logs[1].id, { id: line.id, leg: 0, t });
    const join = next.bp.pieces.find((p) => p.id === next.join)!;
    assert.ok(isJoin(join));
    assert.ok(dist([join.x, join.y, join.z], spotAt(bp.pieces, line, { leg: 0, t })) < 1e-5);
    assert.equal(cables(next.bp).length, 3);
    assert.equal(cables(next.bp).filter((f) => f.a === join.id || f.b === join.id).length, 3);
    assert.equal(runError(next.bp, bench), null);
    assert.equal(cost(next.bp) - cost(bp) > 0, true);
  }
  assert.match(splitLine(bp, { id: line.id, leg: 0, t: 0.01 }) as string, /farther/);
  assert.equal(fittingTools.includes('ring' as never), false);
});

test('Pulleys, slack and the tripwire stay with the right half', () => {
  const { bp, bar, line } = yard();
  const post = bp.pieces[1].id;
  const pulled: Fastening = { ...line, b: post, rig: { mode: 'wire', threshold: 150, dx: 0, dz: 0, wire: [-1, 2, 1, 2], payout: 1 },
    cable: { a: [0, 0, 0], b: [0, 0, 0.25], material: 'chain', slack: 0.6, via: { id: bar.id, point: [0, -0.25, 0] } } };
  const start = { ...bp, fastenings: bp.fastenings.map((f) => (f.id === line.id ? pulled : f)) };
  for (const leg of [0, 1]) {
    const { bp: next, knot } = must(splitLine(start, { id: line.id, leg, t: 0.5 }));
    const [first, second] = cables(next);
    assert.equal(first.id, line.id);
    assert.deepEqual(first.rig, pulled.rig);
    assert.equal(second.rig, undefined);
    assert.equal(wheels(first.cable).length, leg);
    assert.equal(wheels(second.cable).length, 1 - leg);
    assert.ok(Math.abs(first.cable!.slack! + second.cable!.slack! - 0.6) < 1e-5);
    assert.ok(Math.abs(lengthOf(next.pieces, first) + lengthOf(next.pieces, second) - lengthOf(start.pieces, pulled)) < 1e-4);
    // Nothing else was tied there, so tidying gives the same line back.
    const back = tidyJoins(next);
    assert.equal(back.pieces.some((p) => p.id === knot.id), false);
    assert.deepEqual(cables(back)[0].cable!.a, pulled.cable!.a);
    assert.equal(cables(back)[0].b, post);
    assert.equal(wheels(cables(back)[0].cable).length, 1);
    assert.deepEqual(cables(back)[0].rig, pulled.rig);
  }
});

test('Taking a line off, or the join itself, leaves the first chain whole', () => {
  const { bp, logs, line } = yard();
  const { bp: tied, join, branch } = tie(bp, logs[1].id, { id: line.id, leg: 0, t: 0.5 });
  assert.equal(tidyJoins(tied), tied);
  for (const back of [tidyJoins({ ...tied, fastenings: tied.fastenings.filter((f) => f.id !== branch) }), untieJoin(tied, join)]) {
    assert.deepEqual(back.pieces, bp.pieces);
    assert.equal(cables(back).length, 1);
    assert.deepEqual(knots(cables(back)[0]).map((k) => k.id), [line.a, line.b]);
  }
  // An end moved off the join and onto the bar does the same.
  const moved = must(setLine(tied, room, rehang(tied, tied.fastenings.find((f) => f.id === branch)!, 'b', { id: line.b, point: [1, -0.25, 0] })));
  assert.equal(tidyJoins(moved).pieces.length, bp.pieces.length);
  assert.equal(cables(tidyJoins(moved)).length, 2);
});

test('The shared stretch carries both logs, and each branch only its own', () => {
  const { bp, logs, line } = yard();
  const { bp: tied, branch } = tie(bp, logs[1].id, { id: line.id, leg: 0, t: 0.5 });
  const trial = new DesignTest(RAPIER, tied);
  try {
    trial.advance(180);
    const sim = trial.sim, shared = cables(tied).find((f) => f.b === line.b)!.id, ids = [shared, line.id, branch];
    const weight = sim.body(logs[0].id)!.rb.mass() * 9.81, pull = [0, 0, 0], n = 600;
    // The logs swing a little, so the pull is averaged over ten seconds.
    for (let i = 0; i < n; i++) {
      trial.advance(1);
      const now = ids.map((id) => sim.links.find((l) => l.id === id)!.cable!.tension);
      now.forEach((v, j) => (pull[j] += v / n));
    }
    assert.ok(Math.abs(pull[0] - 2 * weight) < 0.1 * weight, `${pull} against ${weight}`);
    for (const v of pull.slice(1)) assert.ok(Math.abs(v - weight) < 0.15 * weight, `${pull} against ${weight}`);
    for (const l of logs) assert.ok(sim.body(l.id) && sim.pos(sim.body(l.id)!)[1] > 0.8);
  } finally {
    trial.free();
  }
});

test('When one branch is cut the rest holds, and when the shared stretch is cut all of it falls', () => {
  const { bp, logs, line } = yard();
  const { bp: tied, join, branch } = tie(bp, logs[1].id, { id: line.id, leg: 0, t: 0.5 });
  const shared = cables(tied).find((f) => f.b === line.b)!.id;
  for (const [cut, falls] of [[branch, [false, true]], [shared, [true, true]]] as const) {
    const trial = new DesignTest(RAPIER, tied);
    try {
      trial.advance(60);
      trial.advance(180, { kind: 'rope', id: cut });
      logs.forEach((l, i) => assert.equal(trial.sim.pos(trial.sim.body(l.id)!)[1] < 0.6, falls[i], `${cut} ${l.id}`));
      assert.ok(trial.sim.body(join));
    } finally {
      trial.free();
    }
  }
});

test('A trap with joined ropes can be saved, placed in the yard and given a load preview', () => {
  const { bp, logs, line } = yard();
  const { bp: tied, join } = tie(bp, logs[1].id, { id: line.id, leg: 0, t: 0.5 });
  const plan = designPlan(tied, 'Shared chain');
  assert.ok(plan && validTrapPlan(JSON.parse(JSON.stringify(plan))));
  assert.equal(must(openDesign(plan)).pieces.filter(isJoin).length, 1);
  const sc = SCENARIOS.sandbox, c = { x: (sc.build.x0 + sc.build.x1) / 2, z: (sc.build.z0 + sc.build.z1) / 2 };
  const placed = previewTrap(plan, { ...c, yaw: 90 }, { ...blank(), scenario: sc.id }, sc);
  assert.equal(placed.error, null);
  const read = parseBlueprint(placed.next, SCENARIOS), at = read.pieces.find(isJoin)!;
  assert.equal(cables(read).filter((f) => f.a === at.id || f.b === at.id).length, 3);
  assert.equal(runError(read, sc), null);
  const load = testBuild(RAPIER, tied, bench);
  assert.ok(load);
  assert.ok(Object.values(load).length);
});

test('A level rope with a load tied to its middle sags or snaps, but never throws the load about', () => {
  for (const slack of [0, 0.3]) {
    const { bp, logs } = yard();
    const [left, right] = bp.pieces;
    const level = connect({ ...bp, fastenings: bp.fastenings.filter((f) => !f.cable) }, { id: left.id, point: [0, 1.5, 0.25] }, { id: right.id, point: [0, 1.5, 0.25] });
    level.cable!.material = 'chain';
    if (slack) level.cable!.slack = slack;
    const start = { ...bp, fastenings: [...bp.fastenings.filter((f) => !f.cable), level] };
    const { bp: tied } = tie(start, logs[0].id, { id: level.id, leg: 0, t: 0.5 });
    const trial = new DesignTest(RAPIER, tied);
    try {
      for (let i = 0; i < 360; i++) {
        trial.advance(1);
        const at = trial.sim.pos(trial.sim.body(logs[0].id)!);
        assert.ok(at.every(Number.isFinite) && at[1] < 2.2 && Math.abs(at[0]) < 3.5, `slack ${slack} tick ${i}: ${at}`);
      }
    } finally {
      trial.free();
    }
  }
});
