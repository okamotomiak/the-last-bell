import { test } from 'node:test';
import assert from 'node:assert/strict';
import R from '@dimforge/rapier3d-compat';
import { blank, stock, bench, designPlan, openDesign, locate } from '../src/game/designer.ts';
import { drawingSpace, viewpoint } from '../src/game/ui/designerSpace.ts';
import { mirror, signal } from '../src/game/workshopEdits.ts';
import { previewTrap, validTrapPlan } from '../src/game/trapPlans.ts';
import { DesignTest, applyTest } from '../src/game/designerTest.ts';
import { indexOf, newRecording } from '../src/game/recording.ts';
import { trapEvents, marksOf } from '../src/game/story.ts';
import { gearIssue } from '../src/sim/fittings.ts';
import { SETTLE } from '../src/sim/tune.ts';
import { sizeOf, runError, type Blueprint, type Piece } from '../src/sim/model.ts';
import { type Fitting, type Gear, cordId, weightOfGear } from '../src/sim/fittings.ts';
import { testBuild } from '../src/sim/stress.ts';
await R.init();
function part(bp: Blueprint, k: Exclude<Fitting, 'ring'>, x: number, z: number, opt: Partial<Gear> = {}, y?: number) {
  const p = stock(bp, k);
  Object.assign(p.gear!, opt);
  Object.assign(p, { x, z, y: y ?? sizeOf(p)[1] / 2 });
  bp.pieces.push(p);
  return p;
}
function connect(bp: Blueprint, a: Piece, b: Piece) {
  const next = signal(bp, a, { to: b.id });
  assert.notEqual(typeof next, 'string');
  Object.assign(bp, next);
}
function gate() {
  const bp = blank(),
    g = part(bp, 'slide', -3, 0, { follow: true }),
    sw = part(bp, 'contact', -3, 0, {}, 4.52),
    alarm = part(bp, 'alarm', -5, 0);
  connect(bp, sw, alarm);
  return { bp, g, sw, alarm };
}
test('The cord tool sees a contact switch and a gate under the same top-view cursor in connection order', () => {
  const { bp, g, sw } = gate();
  const space = drawingSpace(1100, 700, viewpoint('Top'), 5);
  const cursor = space.screen([g.x, 0, g.z]);
  assert.equal(space.hit(cursor, bp.pieces)?.id, sw.id);
  assert.equal(space.signalHit(cursor, bp.pieces, false)?.id, sw.id);
  assert.equal(space.signalHit(cursor, bp.pieces, true)?.id, g.id);
});
test('Fixed hardware seats on a platform, cannot be placed unsupported and falls apart if the platform fails', () => {
  const bp = blank();
  const deck: Piece = { id: 'stone-1', kind: 'stone', x: 0, z: 0, y: 0.25, yaw: 0, cut: [1.8, 0.5, 0.85] };
  bp.pieces = [deck];
  const bow = locate(bp, stock(bp, 'bow'), [0, 3, 0], true);
  assert.equal(bow.y, 1.03);
  bp.pieces.push(bow);
  assert.equal(runError(bp, bench), null);
  assert.match(runError({ ...bp, pieces: [bow] }, bench)!, /support/);
  const trial = new DesignTest(R, bp);
  try {
    trial.advance(10);
    assert.ok(trial.sim.body(bow.id));
    trial.sim.remove(trial.sim.body(deck.id)!);
    const { events } = trial.advance(12).data;
    assert.ok(!trial.sim.body(bow.id));
    const wreck = trial.sim.bodies.filter((b) => b.parent === bow.id);
    assert.equal(wreck.filter((b) => b.wreckPart === 'bow').length, 1);
    assert.equal(wreck.filter((b) => b.dims[1] < 0.12).length, 4);
    const failure = events.find((e) => e.id === bow.id && e.type === 'split');
    assert.match(failure?.observed ?? '', /^Crossbow 01 /);
  } finally {
    trial.free();
  }
});
test('The replay list and timeline follow the trigger, bolt and only its actual victim', () => {
  const bp = blank();
  const wire = part(bp, 'trip', 0, 1),
    bow = part(bp, 'bow', -3, 1);
  bow.yaw = 90;
  connect(bp, wire, bow);
  const trial = new DesignTest(R, bp, [0, 0, 4.5]);
  const rec = newRecording(1, bp, bench);
  try {
    applyTest(rec, trial.advance(252));
    rec.ended = true;
    const events = trapEvents(rec);
    assert.deepEqual(
      events.filter((e) => e.device).map((e) => e.device),
      ['trip', 'bolt'],
    );
    assert.ok(events.some((e) => (e.type === 'hurt' || e.type === 'down') && e.other === bow.id));
    assert.ok(marksOf(rec).some((e) => e.device === 'trip'));
    const hit = events.at(-1)!;
    rec.events.push({ ...hit, type: 'hurt', other: 'archer-1' });
    assert.deepEqual(trapEvents(rec), events);
  } finally {
    trial.free();
  }
});

test('Reject corrupt moving state and refuse a spent blueprint in the library', () => {
  const { bp, g, sw } = gate();
  for (const at of [Infinity, NaN, -0.1, 90]) assert.ok(gearIssue({ ...g, motion: { at } }));
  assert.ok(gearIssue({ ...sw, motion: { cuts: ['part:missing'] } }));
  assert.equal(gearIssue({ ...g, motion: { at: 0.72, want: 2.4 } }), undefined);
  const plan = designPlan(bp, 'Alarm');
  assert.ok(validTrapPlan(plan));
  plan.pieces[0].motion = { used: true };
  assert.equal(validTrapPlan(plan), false);
});

test('Saved mirror has its own trigger and the rotated blueprint retains a routed cord and a local rail', () => {
  const { bp, sw, g, alarm } = gate();
  const c = bp.pieces[1].gear!.cords![0];
  c.via = [-0.5, -1, 0.5];
  const reflected = mirror(
    bp,
    bp.pieces.map((p) => p.id),
    0,
  );
  assert.equal(reflected.outside, 0);
  assert.equal(reflected.issue, undefined);
  assert.equal(reflected.copy[1].gear!.cords![0].to, reflected.copy[2].id);
  assert.deepEqual(reflected.copy[1].gear!.cords![0].via, [0.5, -1, 0.5]);
  assert.equal(mirror(bp, [alarm.id], 0).outside, 1);
  bp.pieces.push(...reflected.copy);
  const plan = JSON.parse(JSON.stringify(designPlan(bp, 'The sentries')));
  assert.ok(validTrapPlan(plan));
  assert.equal(typeof openDesign(plan), 'object');
  const { next, error } = previewTrap(plan, { x: 0, z: 0, yaw: 90 }, blank(), bench);
  assert.equal(error, null);
  const f = next.pieces[1].gear!.cords![0];
  assert.deepEqual(f.via, [0.5, -1, 0.5]);
  assert.equal(f.to, next.pieces[2].id);
  assert.equal(next.pieces[0].gear?.follow, true);
  const t = new DesignTest(R, bp);
  try {
    t.advance(SETTLE);
    t.sim.command({ type: 'gate', id: g.id, open: true });
    const msg = t.advance(180).data.events;
    assert.equal(msg.filter((e) => e.device === 'alarm').length, 1);
    assert.ok(t.sim.machines.state(sw.id)?.used);
    assert.equal(t.sim.machines.state(reflected.copy[1].id)?.used, undefined);
  } finally {
    t.free();
  }
});
test('Group orders operate a standard gate and the consenting rail only. One-shot latch remains spent', () => {
  const { bp, g } = gate(),
    other = part(bp, 'slide', 2, 0),
    tread = part(bp, 'trip', 2, 2);
  bp.pieces.push({ id: 'gate-1', kind: 'gate', x: 6, y: 1.1, z: 0, yaw: 0 });
  connect(bp, tread, other);
  const t = new DesignTest(R, bp),
    s = t.sim;
  try {
    t.advance(100);
    s.command({ type: 'gate', id: null, open: true });
    t.advance(190);
    assert.equal(s.body(g.id)?.aux, 1);
    assert.equal(s.body(other.id)?.aux, 0);
    assert.equal(s.body('gate-1')?.aux, 1);
    t.advance(170, { kind: 'test', id: tread.id });
    s.command({ type: 'gate', id: null, open: false });
    s.command({ type: 'gate', id: other.id, open: false });
    t.advance(170);
    assert.equal(s.body(g.id)?.aux, 0);
    assert.equal(s.body(other.id)?.aux, 1);
    assert.equal(s.body('gate-1')?.aux, 0);
  } finally {
    t.free();
  }
});
test('Contact requires physical arrival. Short stop, broken cord, obstruction or a damaged rail prevent ringing', () => {
  for (const what of ['ring', 'short', 'sever', 'block', 'broken', 'loose', 'winch']) {
    const { bp, g, sw, alarm } = gate();
    if (what === 'short') g.gear!.stop = 1.5;
    if (what === 'loose') g.gear!.latch = false;
    if (what === 'winch') g.gear!.winch = false;
    if (what === 'block') {
      alarm.x = -6.5;
      // An actual lintel across two stone piers blocks the leaf midway.
      for (const [i, x] of [-4.78, -1.22].entries())
        bp.pieces.push({
          id: 'stone-' + (1 + i),
          kind: 'stone',
          x,
          y: 1.8,
          z: 0,
          yaw: 0,
          cut: [0.76, 3.6, 1],
        });
      bp.pieces.push({ id: 'stone-3', kind: 'stone', x: -3, y: 3.8, z: 0, yaw: 0, cut: [4.2, 0.4, 1] });
    }
    const t = new DesignTest(R, bp),
      s = t.sim,
      rec = newRecording(1, bp, bench);
    try {
      applyTest(rec, t.advance(100));
      if (what === 'sever') s.machines.sever(sw.id, 'part:' + alarm.id);
      s.command({ type: 'gate', id: g.id, open: true });
      applyTest(rec, t.advance(36));
      if (what === 'broken') s.damage(s.body(g.id)!, 0.7, 'troll-1', 'Damage');
      applyTest(rec, t.advance(200));
      const rings = rec.events.filter((e) => e.device === 'alarm');
      assert.equal(rings.length, ['ring', 'loose'].includes(what) ? 1 : 0, what);
      if (what === 'loose') assert.equal(s.body(g.id)!.aux, 0);
      if (what === 'block') assert.match(s.machines.state(g.id)?.jam ?? '', /Obstructed by Stone 03/);
      if (['block', 'broken'].includes(what)) assert.ok(s.body(g.id)!.aux > 0 && s.body(g.id)!.aux < 0.9);
      if (rings.length) {
        const b = rec.bodies.find((b) => b.id === alarm.id)!;
        assert.equal(indexOf(rec).mechanismAt(b, rings[0].tick - 1), undefined);
        assert.equal(indexOf(rec).mechanismAt(b, rings[0].tick)?.mechanism?.used, true);
      }
    } finally {
      t.free();
    }
  }
});
test('Brief gaps in an obstruction allow motion without flooding the replay with jam events', () => {
  const bp = blank(),
    // A saved upright cart fits in the narrow gap in this original fixture.
    cart = part(bp, 'cart', 0, 0, { drop: undefined, stop:4 }, .85);
  cart.cut = [2,1.7,.46];
  bp.pieces.push({ id: 'stone-1', kind: 'stone', x: 0, y: 0.25, z: 0.58, yaw: 0 });
  const t = new DesignTest(R, bp);
  try {
    const s = t.sim,
      block = s.body('stone-1')!;
    block.rb.setBodyType(R.RigidBodyType.Fixed, true);
    t.advance(100);
    s.machines.tryPart(cart.id);
    const events = t.advance(16).data.events;
    const initial = s.body(cart.id)!.aux;
    for (let i = 0; i < 12; i++) {
      const z = s.pos(s.body(cart.id)!)[2] + 0.48;
      block.rb.setTranslation({ x: i % 2 ? 0 : 4, y: 0.25, z }, true);
      events.push(...t.advance(3).data.events);
    }
    assert.ok(s.body(cart.id)!.aux > initial, 'a clear tick still moves the cart');
    block.rb.setTranslation({ x: 4, y: 0.25, z: 1 }, true);
    events.push(...t.advance(150).data.events);
    assert.equal(events.filter((e) => e.device === 'jam').length, 1);
    assert.equal(events.filter((e) => e.observed.includes('moving again')).length, 1);
    assert.equal(s.body(cart.id)!.aux, 1);
    assert.equal(s.machines.state(cart.id)?.jam, undefined);
  } finally {
    t.free();
  }
});
test('Weight and wheel damage change travel time. Traced path shows the correct motion', () => {
  const bp = blank(),
    cart = part(bp, 'cart', 1.5, 0),
    iron = part(bp, 'cart', -1.5, 0, { armor: true });
  const t = new DesignTest(R, bp);
  try {
    const s = t.sim;
    t.advance(100);
    s.machines.tryPart(cart.id);
    s.machines.tryPart(iron.id);
    t.advance(35);
    assert.ok(s.body(cart.id)!.aux > s.body(iron.id)!.aux);
    const before = s.body(cart.id)!.aux;
    s.damage(s.body(cart.id)!, 0.72, 'ram-1', 'Strike');
    t.advance(110);
    assert.equal(before, s.body(cart.id)!.aux);
    assert.match(s.machines.state(cart.id)!.jam!, /wheel/);
    const trail = testBuild(R, bp, bench, [cart.id]).trails!.get(cart.id)!;
    assert.ok(trail.at(-1)!.at[2] > 3.75);
  } finally {
    t.free();
  }
});
test('Pressure respects actual raider mass. A single soldier stays below the squad threshold', () => {
  for (const opponent of ['scout', 'squad', 'troll'] as const) {
    const bp = blank(),
      plate = part(bp, 'plate', 0, 0.25, { threshold: 145 }),
      alarm = part(bp, 'alarm', 3, 0);
    plate.cut = [4, 0.09, 3];
    connect(bp, plate, alarm);
    const t = new DesignTest(R, bp, [0, 0, 4.5], opponent);
    try {
      const events = t.advance(300).data.events;
      assert.equal(events.filter((e) => e.device === 'alarm').length, opponent === 'scout' ? 0 : 1, opponent);
    } finally {
      t.free();
    }
  }
});
test('A defender has to reach the lever. Cancelling and lack of an operator produce no action', () => {
  for (const choice of ['pull', 'cancel', 'empty']) {
    const bp = blank(),
      lever = part(bp, 'lever', 0, 0),
      alarm = part(bp, 'alarm', 2, 0);
    connect(bp, lever, alarm);
    if (choice !== 'empty') bp.units = [{ id: 'guard-1', kind: 'guard', x: -3, y: 0, z: 0, yaw: 0 }];
    const t = new DesignTest(R, bp),
      s = t.sim;
    try {
      t.advance(SETTLE);
      s.command({ type: 'lever', id: lever.id });
      t.advance(12);
      assert.ok(!s.machines.state(lever.id)?.used);
      if (choice === 'cancel') s.command({ type: 'lever', id: lever.id, cancel: true });
      const events = t.advance(300).data.events;
      assert.equal(
        events.filter((e) => e.device === 'alarm').length,
        choice === 'pull' ? 1 : 0,
        choice + JSON.stringify(events.slice(-3)),
      );
    } finally {
      t.free();
    }
  }
});
