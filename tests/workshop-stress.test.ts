import { test } from 'node:test';
import assert from 'node:assert/strict';
import R from '@dimforge/rapier3d-compat';
import { blank, stock, bench } from '../src/game/designer.ts';
import { connect } from '../src/game/ropeEditor.ts';
import { DesignTest, applyTest } from '../src/game/designerTest.ts';
import { cableRoute } from '../src/game/view/cableArt.ts';
import { drawLine } from '../src/game/view/ropeBreak.ts';
import { newRecording, ropeRelease } from '../src/game/recording.ts';
import { readStress } from '../src/game/stressRead.ts';
import { type Piece } from '../src/sim/model.ts';
import { testBuild } from '../src/sim/stress.ts';
import { QS, STRIDE, SETTLE } from '../src/sim/tune.ts';
await R.init();
function suspended(w: number, m: 'rope' | 'chain', slack: number, read = false) {
  const bp = blank();
  const p = { ...stock(bp, 'sawn'), x: 0, y: 5 },
    q: Piece = { ...stock(bp, 'stone'), y: 3, cut: [w, w, w] };
  bp.pieces = [p, q];
  const line = connect(bp, { id: p.id, point: [0, -0.15, 0] }, { id: q.id, point: [0, 0, 0] });
  line.cable!.material = m;
  line.cable!.slack = slack;
  bp.fastenings = [line];
  const t = new DesignTest(R, bp),
    s = t.sim;
  // Isolate the line with a fixed test fixture. Identical payload and length.
  s.body(p.id)!.rb.setBodyType(R.RigidBodyType.Fixed, true);
  const rec = newRecording(1, bp, bench);
  try {
    for (let i = 0; i < 250; i += 5) {
      const out = t.advance(5);
      applyTest(rec, out);
      if (read) {
        readStress(rec, i, 'live');
        readStress(rec, i + 5, 'peak');
      }
    }
    return rec;
  } finally {
    t.free();
  }
}
test('A taut rope strains over time, the same mass on chain holds. Rewind restores load and fatigue', () => {
  const r = suspended(0.91, 'rope', 0),
    c = suspended(0.91, 'chain', 0);
  const release = r.events.find((e) => e.type === 'release')!;
  assert.match(release.observed, /sustained/);
  assert.equal(release.rupture?.material, 'rope');
  assert.ok(release.rupture!.ratio >= 1 && release.rupture!.ratio < 2.8);
  assert.ok(release.tick > 60 && release.tick < 160);
  assert.ok(!c.events.some((e) => e.type === 'release'));
  const id = release.tie!;
  const late = readStress(r, 80, 'live');
  assert.ok(late.fatigue(id) > 0.5 && late.tie(id) > 1);
  assert.ok(readStress(r, 10, 'live').fatigue(id) < 0.3);
  assert.ok(readStress(r, 160, 'peak').tie(id) > 1);
  assert.equal(readStress(r, 0, 'peak').tie(id), 0);
  assert.ok(readStress(c, 200, 'peak').tie(id) < 1);
});
test('A sudden catch can break a rope that supported the same load at rest, without changing the chain result', () => {
  const shock = suspended(0.7, 'rope', 1.7);
  assert.ok(shock.events.some((e) => e.type === 'release' && e.observed.includes('sudden pull') && e.rupture!.ratio >= 2.8));
  assert.ok(!suspended(0.7, 'rope', 0).events.some((e) => e.type === 'release'));
  assert.ok(!suspended(0.7, 'chain', 1.7).events.some((e) => e.type === 'release'));
  assert.deepEqual(suspended(0.7, 'rope', 1.7, true).frames, shock.frames);
});
test('Tension tails recoil, stay knotted after the load shatters and reproduce exactly on seek', () => {
  const bp = blank();
  for (const x of [-1, 1]) {
    const p: Piece = { ...stock(bp, 'post'), postHeight: undefined, x, y: 2, cut: [0.75, 4, 0.75] };
    bp.pieces.push(p);
    bp.fastenings.push({ id: 'foot-' + p.id, kind: 'iron', a: p.id, b: 'ground' });
  }
  const stone: Piece = { ...stock(bp, 'stone'), y: 1.5, cut: [1.1, 1.1, 1.1] };
  bp.pieces.push(stone);
  for (const p of bp.pieces.slice(0, 2)) {
    const f = connect(bp, { id: p.id, point: [0, 1.84, 0] }, { id: stone.id, point: [p.x * 0.506, 0, 0] });
    f.cable!.material = 'rope';
    bp.fastenings.push(f);
  }
  const rec = newRecording(1, bp, bench),
    t = new DesignTest(R, bp);
  try {
    for (let i = 0; i < 300; i += 5) applyTest(rec, t.advance(5));
  } finally {
    t.free();
  }
  const f = bp.fastenings.find((x) => x.cable)!;
  const pieces = new Map(bp.pieces.map((p) => [p.id, p]));
  const route = cableRoute(f, pieces.get(f.a)!, pieces)!;
  const events = rec.events.filter((e) => e.tie === f.id);
  const cut = events.find((e) => e.rupture)!;
  const at = (tick: number) => {
    const spans: number[][] = [];
    drawLine(
      route,
      rec,
      tick,
      ropeRelease(events, -Infinity, tick),
      (a, b, w) => spans.push([...a.toArray(), ...b.toArray(), w]),
      '#deb56b',
    );
    assert.ok(spans.flat().every(Number.isFinite));
    return spans;
  };
  const before = at(cut.tick - 1);
  const tearing = at(cut.tick + 6);
  assert.ok(!before.some((s) => s[6] === 0.009));
  assert.equal(tearing.filter((s) => s[6] === 0.009).length, 10);
  assert.ok(rec.bodies.find((b) => b.id === stone.id)!.died < 295);
  const settled = at(295);
  assert.ok(
    settled.some((s) => s[6] === 0.009 && s[1] > 1.8),
    'frayed end hangs from the intact post',
  );
  assert.notDeepEqual(tearing, settled);
  assert.deepEqual(at(cut.tick - 1), before);
  assert.deepEqual(at(cut.tick + 6), tearing);
});

test('A peak between frame samples is visible at its tick only. Live and Peak scrub independently', () => {
  const rec = newRecording(0, blank(), bench);
  const xf = new Int16Array(STRIDE);
  xf[7] = QS / 10;
  rec.frames.push({ tick: 0, n: 1, xf }, { tick: 3, n: 1, xf, spikes: [2, 0, 0.87] }, { tick: 6, n: 1, xf });
  const v = (t: number) => readStress(rec, t, 'peak').body('post-1', 0);
  assert.equal(v(1), 0.1);
  assert.equal(v(2), 0.87);
  assert.equal(v(6), 0.87);
  assert.equal(v(0), 0.1);
  assert.equal(readStress(rec, 6, 'live').body('post-1', 0), 0.1);
});
test('Very tall and narrow cut posts buckle. A thick post at the same height stays up', () => {
  for (const width of [0.19, 0.9]) {
    const b = blank();
    b.pieces = [{ ...stock(b, 'post'), postHeight: undefined, cut: [width, 10, width], y: 5 }];
    b.fastenings = [{ id: 'foot-1', kind: 'iron', a: 'post-1', b: 'ground' }];
    const t = new DesignTest(R, b);
    try {
      const output = t.advance(120);
      assert.equal(
        output.data.events.some((e) => e.type === 'split'),
        width < 0.2,
      );
    } finally {
      t.free();
    }
  }
});
test('A centered beam loses height after the narrow column buckles, including on playback', () => {
  function run() {
    const bp = blank();
    bp.pieces = [{ ...stock(bp, 'post'), postHeight: undefined, cut: [0.15, 7.2, 0.15], y: 3.6 }];
    bp.pieces.push({ ...stock(bp, 'sawn'), y: 7.35 });
    bp.fastenings = [{ id: 'foot-1', kind: 'iron', a: 'post-1', b: 'ground' }];
    const t = new DesignTest(R, bp);
    try {
      const { data } = t.advance(58);
      const split = data.events.find((e) => e.type === 'split' && e.id === 'post-1');
      assert.match(split?.inferred ?? '', /buckled/);
      const cap = t.sim.body('post-1b')!;
      const [x, y, z] = t.sim.pos(cap);
      assert.ok(Math.hypot(x, z) > 0.3 || y < 4, 'broken ends stayed balanced ' + [x, y, z]);
      const rest = t.advance(87);
      const beam = t.sim.body('beam-1');
      assert.ok(!beam || t.sim.pos(beam)[1] < 6.7, 'beam still balanced');
      return [...data.frames, ...rest.data.frames].map((f) => f.xf);
    } finally {
      t.free();
    }
  }
  assert.deepEqual(run(), run());
});
test('With identical grip points a thicker frame survives the bench load, leaving the line as the weak part', () => {
  for (const d of [0.225, 0.75])
    for (const material of ['rope', 'chain'] as const) {
      const bp = blank();
      for (const x of [-1, 1]) {
        const p: Piece = { ...stock(bp, 'post'), postHeight: undefined, x, y: 2, cut: [d, 4, d] };
        bp.pieces.push(p);
        bp.fastenings.push({ id: 'foot-' + bp.pieces.length, kind: 'iron', a: p.id, b: 'ground' });
      }
      const stone: Piece = { ...stock(bp, 'stone'), y: 1.5, cut: [1.1, 1.1, 1.1] };
      bp.pieces.push(stone);
      for (const post of bp.pieces.slice(0, 2)) {
        const f = connect(bp, { id: post.id, point: [0, 1.84, 0] }, { id: stone.id, point: [post.x * 0.506, 0, 0] });
        f.cable!.material = material;
        bp.fastenings.push(f);
      }
      const t = new DesignTest(R, bp);
      try {
        const events = t.advance(330).data.events;
        if (d < 0.3) assert.ok(events.some((e) => e.type === 'split' && e.id.startsWith('post-')));
        else if (material === 'rope') assert.ok(events.some((e) => e.type === 'release' && e.observed.includes('sustained')));
        else {
          assert.ok(!events.some((e) => e.type === 'release' || e.type === 'split'));
          assert.ok(t.sim.pos(t.sim.body(stone.id)!)[1] > 1.35);
        }
      } finally {
        t.free();
      }
    }
});
test('A path preview uses a private trial and does not change the blueprint', () => {
  const bp = blank();
  bp.pieces = [{ ...stock(bp, 'stone'), y: 2 }];
  const before = structuredClone(bp),
    trial = testBuild(R, bp, bench, ['stone-1']);
  assert.ok((trial.trails!.get('stone-1')?.length ?? 0) > 1);
  assert.deepEqual(before, bp);
});
test('All four workshop presets spawn the requested army on ordinary ground', () => {
  for (const mode of ['scout', 'squad', 'zombies', 'troll'] as const) {
    const t = new DesignTest(R, blank(), [0, 0, 4.5], mode);
    try {
      t.advance(SETTLE + 2);
      const people = t.sim.bodies.filter((b) => b.kind === 'unit');
      assert.equal(people.length, mode === 'squad' || mode === 'zombies' ? 8 : 1);
      assert.equal(people[0].type, mode === 'zombies' ? 'zombie' : mode === 'troll' ? 'troll' : 'footman');
    } finally {
      t.free();
    }
  }
});
