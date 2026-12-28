import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { bench, blank, stock } from '../src/game/designer.ts';
import { connect } from '../src/game/ropeEditor.ts';
import { drawLine } from '../src/game/view/ropeBreak.ts';
import { cableRoute } from '../src/game/view/cableArt.ts';
import { frameAt, indexOf, newRecording, POSE, pose, type Recording } from '../src/game/recording.ts';
import { add, dist, rot } from '../src/sim/math.ts';
import type { Piece, V3 } from '../src/sim/model.ts';
import { Simulation, type Body } from '../src/sim/sim.ts';

// A crossbar on two posts holds a log on a chain. A third post stands alone,
// with a second chain from near its top to the same log.
function yard(kind: 'post' | 'block' = 'post', at = 1.8) {
  const bp = blank();
  const put = (k: 'post' | 'beam' | 'block', x: number, y: number, z: number, cut: V3) => {
    const p: Piece = stock(bp, k);
    Object.assign(p, { x, y, z, yaw: 0, cut });
    delete p.postHeight;
    bp.pieces.push(p);
    return p;
  };
  const posts = [-3, 3].map((x) => put('post', x, 2.5, 0, [0.5, 5, 0.5]));
  const bar = put('beam', 0, 5.25, 0, [7, 0.5, 0.5]);
  for (const p of posts) bp.fastenings.push({ id: 'foot-' + p.id, kind: 'iron', a: p.id, b: 'ground' }, { id: 'top-' + p.id, kind: 'iron', a: p.id, b: bar.id });
  const log = put('beam', 0, 1.5, 0, [1.4, 0.3, 0.3]);
  const host = kind === 'post' ? put('post', 0, 2, 4, [0.4, 4, 0.4]) : put('block', 0, 0.3, 4, [2.4, 0.6, 0.6]);
  if (kind === 'post') bp.fastenings.push({ id: 'foot-host', kind: 'iron', a: host.id, b: 'ground' });
  const chain = (point: V3, to = host) => {
    const f = connect(bp, { id: to.id, point }, { id: log.id, point: [0, 0, 0] });
    f.cable!.material = 'chain';
    bp.fastenings.push(f);
    return f;
  };
  const up = chain([0, -0.25, 0], bar), line = chain(kind === 'post' ? [0, at, 0] : [at, 0.3, 0]);
  return { bp, bar, log, host, up, line };
}
/** Runs it and keeps the recording the way the screen gets it. */
function film(bp: ReturnType<typeof yard>['bp']) {
  const sim = new Simulation(RAPIER, structuredClone(bp), bench), rec: Recording = newRecording(1, bp, bench);
  const step = (n: number) => {
    for (let i = 0; i < n; i++) sim.step();
    sim.flush();
    const out = sim.drain();
    for (const b of out.bodies) rec.bodies[b.slot] = b;
    rec.frames.push(...out.frames);
    rec.events.push(...out.events);
  };
  return { sim, rec, step };
}
const cable = (sim: Simulation, id: string) => sim.links.find((l) => l.id === id)?.cable;
const world = (sim: Simulation, end: { body: Body; local: V3 }) => add(sim.pos(end.body), rot(sim.rotation(end.body), end.local));
/** Where the drawing puts the knot. */
function drawn(rec: Recording, id: string, tick: number, local: V3): V3 | undefined {
  const at = indexOf(rec).holder(id, tick, local), xf = new Float32Array(POSE);
  if (!at || !pose(rec, at.slot, tick, frameAt(rec, tick), xf)) return;
  const own = [...local] as V3;
  own[at.ax] -= at.mid;
  return add([xf[0], xf[1], xf[2]], rot([xf[3], xf[4], xf[5], xf[6]], own));
}

test('A chain near the top of a post stays with the top when the post breaks lower down', () => {
  const { bp, host, log, line } = yard();
  const { sim, rec, step } = film(bp);
  try {
    step(30);
    const post = sim.body(host.id)!, before = world(sim, cable(sim, line.id)!.a), length = cable(sim, line.id)!.length;
    assert.ok(sim.split(post, add(sim.pos(post), [0, -0.8, 0]), 'test', 0, 'test'));
    const c = cable(sim, line.id)!;
    assert.equal(c.a.body.id, host.id + 'b');
    assert.equal(c.b.body.id, log.id);
    assert.equal(c.length, length);
    assert.ok(dist(world(sim, c.a), before) < 0.02, 'the knot does not jump');
    for (let i = 0; i < 20; i++) {
      step(12);
      const now = cable(sim, line.id)!;
      assert.ok(dist(world(sim, now.a), world(sim, now.b)) < length + 0.12, 'the chain still holds');
      assert.ok(dist(drawn(rec, host.id, sim.tick, [0, 1.8, 0])!, world(sim, now.a)) < 0.03, 'and is drawn where it is tied');
    }
    assert.equal(rec.events.some((e) => e.type === 'release' && e.tie === line.id), false);
    // The picture has a line all the way through, before and after.
    const route = cableRoute(line, host, new Map(bp.pieces.map((p) => [p.id, p])))!;
    for (const t of [10, sim.tick - 60, sim.tick]) {
      let drawnLinks = 0;
      drawLine(route, rec, t, undefined, () => drawnLinks++, '#fff');
      assert.ok(drawnLinks > 12, 'at ' + t);
    }
  } finally {
    sim.free();
  }
});

test('It lets go when the post breaks right at the knot, and stays on the stump below a higher break', () => {
  for (const [at, stays] of [[0.4, false], [-1, true]] as const) {
    const { bp, host, line, up } = yard('post', at);
    const { sim, rec, step } = film(bp);
    try {
      step(30);
      const post = sim.body(host.id)!;
      sim.split(post, add(sim.pos(post), [0, 0.4, 0]), 'test', 0, 'test');
      step(1);
      assert.equal(cable(sim, line.id)?.a.body.id, stays ? host.id + 'a' : undefined);
      assert.ok(cable(sim, up.id), 'the other chain is not touched');
      const gone = rec.events.find((e) => e.type === 'release' && e.tie === line.id);
      assert.equal(!!gone, !stays);
      if (gone) assert.match(gone.inferred!, /broke where the chain was tied/);
    } finally {
      sim.free();
    }
  }
});

test('A chain follows a stone through two breaks, and goes when its piece crumbles', () => {
  const { bp, host, line } = yard('block', 1);
  const { sim, rec, step } = film(bp);
  try {
    step(30);
    const break_ = (id: string) => { const b = sim.body(id)!; return sim.split(b, sim.pos(b), 'test', 0, 'test'); };
    assert.ok(break_(host.id));
    step(6);
    const half = cable(sim, line.id)!.a.body;
    assert.equal(half.id, host.id + 'b');
    // The second break, in the middle of the half, is 0.4 m from the knot.
    assert.ok(break_(half.id));
    step(6);
    const c = cable(sim, line.id)!;
    assert.equal(c.a.body.id, host.id + 'bb');
    assert.ok(dist(drawn(rec, host.id, sim.tick, [1, 0.3, 0])!, world(sim, c.a)) < 0.03);
    sim.remove(c.a.body);
    step(1);
    assert.equal(cable(sim, line.id), undefined);
    assert.ok(rec.events.some((e) => e.type === 'release' && e.tie === line.id));
  } finally {
    sim.free();
  }
});

test('A pulley stays on its half of a broken crossbar', () => {
  const { bp, bar, log } = yard();
  const f = connect(bp, { id: log.id, point: [0.4, 0, 0] }, { id: bp.pieces[1].id, point: [0, -1, 0] });
  f.cable = { ...f.cable!, via: { id: bar.id, point: [2.6, -0.25, 0] } };
  bp.fastenings.push(f);
  const { sim, step } = film(bp);
  try {
    step(20);
    const b = sim.body(bar.id)!;
    assert.ok(sim.split(b, sim.pos(b), 'test', 0, 'test'));
    const c = cable(sim, f.id)!;
    assert.match(c.guides[0].body.id, new RegExp('^' + bar.id + '[ab]$'));
    assert.equal(c.via!.body, c.guides[0].body);
    step(60);
    assert.ok(sim.pos(sim.body(log.id)!).every(Number.isFinite));
  } finally {
    sim.free();
  }
});

test('A new recording starts without lines on rubble', () => {
  const { bp, host, line, up } = yard();
  const { sim, step } = film(bp);
  try {
    step(30);
    const post = sim.body(host.id)!;
    sim.split(post, add(sim.pos(post), [0, -0.8, 0]), 'test', 0, 'test');
    step(30);
    sim.restart();
    assert.equal(cable(sim, line.id), undefined);
    assert.ok(cable(sim, up.id));
    assert.deepEqual(sim.bp.fastenings.filter((f) => f.cable).map((f) => f.id), [up.id]);
  } finally {
    sim.free();
  }
});
