import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { bench, blank, designPlan, eyes, join, joints, locate, openDesign, setPart, stock } from '../src/game/designer.ts';
import { DesignTest } from '../src/game/designerTest.ts';
import { yardFit } from '../src/game/designYard.ts';
import { tiltDeck } from '../src/game/workshopEdits.ts';
import { connect, setLine } from '../src/game/ropeEditor.ts';
import { jointValue } from '../src/game/ui/jointHelp.ts';
import { isFailure } from '../src/game/recording.ts';
import { add, dist, rot } from '../src/sim/math.ts';
import { deckFoot, knotAt, parseBlueprint, type Blueprint, type Piece } from '../src/sim/model.ts';
import { Simulation } from '../src/sim/sim.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { HZ } from '../src/sim/tune.ts';

function ok(b: Blueprint | string) {
  if (typeof b === 'string') throw Error(b);
  return b;
}

function groundDeck(thickness = .14) {
  const b = blank();
  const deck: Piece = { ...stock(b, 'plank', 270), cut: [3.1, thickness, 1.9], y: thickness / 2, z: 1.33 };
  const placed = ok(setPart(b, deck));
  return ok(join(placed, joints(placed)[0], 'hinge'));
}

function raise(b: Blueprint, angle: number) {
  const change = tiltDeck(b, b.pieces[0], angle);
  assert.equal(change.reason, undefined);
  return change.bp;
}

test('a cut leaves a single-axis hinge attached through the swing and stop', () => {
  let bp = blank();
  const post = locate(bp, { ...stock(bp, 'post'), postHeight: undefined, cut: [.4, 4, .4] }, [-1.5, 0, 0], false, true);
  bp = ok(setPart(bp, post));
  const deck = locate(bp, stock(bp, 'plank'), [-.05, 2.85, 0], false);
  bp = ok(setPart(bp, deck));
  bp = ok(join(bp, joints(bp).find(j => j.b !== 'ground')!, 'hinge'));
  const rope = connect(bp, eyes(post).at(-1)!, eyes(deck).filter(k => k.point[2] === 0).at(-1)!);
  bp = ok(setLine(bp, bench, rope));
  const saved = ok(openDesign(designPlan(bp, 'Shelf')));
  const d = new DesignTest(RAPIER, saved);
  try {
    const s = d.sim, h = s.links.find(l => l.hinge)!, leaf = s.body(deck.id)!;
    assert.ok(d.advance(3 * HZ).tension[rope.id] > 0);
    assert.ok(s.pos(leaf)[1] > 2.8);
    const cut = d.advance(1, { kind: 'rope', id: rope.id });
    const release = cut.data.events.find(e => e.tie === rope.id && e.type === 'release')!;
    assert.ok(release && !isFailure(release));
    leaf.rb.applyTorqueImpulse({ x: 22, y: 13, z: 0 }, true);
    for (let i = 0; i < 3 * HZ; i++) {
      d.advance(1);
      assert.ok(s.links.includes(h));
      const a = add(s.pos(h.a!), rot(s.rotation(h.a!), h.pa)), b = add(s.pos(h.b), rot(s.rotation(h.b), h.pb));
      assert.ok(dist(a, b) < .025);
      assert.ok(dist(rot(s.rotation(leaf), [0,0,1]), rot(s.rotation(s.body(post.id)!), [0,0,1])) < .02);
    }
    assert.ok(rot(s.rotation(leaf), [1,0,0])[1] < -.99);
  } finally { d.free(); }
});

test('start angle keeps the rotated low edge still, with either end raised', () => {
  const flat = groundDeck();
  for (const sign of [-1, 1]) {
    const raised = raise(raise(flat, -sign * 30), sign * 65);
    const at = joints(raised)[0].p;
    assert.ok(dist(at, knotAt(flat.pieces[0], deckFoot(raised.pieces[0]))) < .00001);
    assert.ok(dist(joints(raise(raised, sign * 75))[0].p, at) < .00001);
    assert.ok(Math.abs(raise(raised, 0).pieces[0].z - 1.33) < .00001);
  }
});

test('hinges cannot masquerade as swivels or rope bindings, and old joints remain selectable', () => {
  const bp = groundDeck();
  for (const key of ['pin', 'iron', 'rope', 'free', 'hinge'] as const) {
    const saved = ok(openDesign(designPlan(ok(join(bp, joints(bp)[0], key)), key)));
    assert.equal(jointValue(joints(saved)[0].tie), key);
  }
  for (const bad of [{ pivot: true }, { kind: 'rope' }]) {
    const broken = structuredClone(bp);
    Object.assign(broken.fastenings[0], bad);
    assert.throws(() => parseBlueprint(broken, { [bench.id]: bench }), /Invalid hinge/);
  }
});

test('a heavy landing can still break the axle', () => {
  const d = new DesignTest(RAPIER, raise(groundDeck(.55), 65));
  try {
    const h = d.sim.links.find(l => l.hinge)!;
    assert.ok(h);
    const events = d.advance(3 * HZ).data.events;
    assert.ok(events.some(e => e.tie === h.id && e.type === 'release' && isFailure(e)));
  } finally { d.free(); }
});

test('Dry Bridge accepts a bank hinge, rejects water anchoring and routes raiders across after a lever order', () => {
  let bp = raise(groundDeck(), 65);
  const deck = bp.pieces[0];
  const sc = SCENARIOS.moat;
  const base = { ...blank(), scenario: sc.id, scenarioVersion: sc.version, seed: sc.seed };
  assert.match(yardFit(bp, base, sc, { x: 0, z: .6 }).error!, /solid ground/);
  const post = locate(bp, stock(bp, 'post', 0, 3.6), [1.2, 0, -.6], false, true);
  bp = ok(setPart(bp, post));
  const rope = connect(bp, eyes(post).at(-1)!, eyes(deck).filter(k => k.point[2] === 0).at(-1)!);
  rope.rig = { mode: 'lever', dx: .65, dz: -.9, threshold: 150 };
  bp = ok(setLine(bp, bench, rope));
  const placed = yardFit(bp, base, sc, { x: 0, z: 0 });
  assert.equal(placed.error, null);
  placed.next.units = [{ id: 'guard-1', kind: 'guard', x: 2.7, y: 0, z: -2.2, yaw: 0 }];
  const castle = parseBlueprint(placed.next, SCENARIOS);
  const s = new Simulation(RAPIER, castle, sc);
  try {
    const h = s.links.find(l => l.hinge)!;
    let crossed = false;
    const entered = new Set<string>();
    for (let i = 0; i < 760; i++) {
      if (i === 250) {
        assert.ok(s.pos(h.b)[1] > 1.4);
        s.rigging.order(castle.fastenings.find(f => f.cable)!.id, 'cut');
      }
      s.step();
      for (const u of s.units.list) {
        if (u.side !== 'raid') continue;
        if (Math.abs(u.x) < .95 && u.z > .4 && u.z < 2.2) entered.add(u.id);
        if (entered.has(u.id) && u.z < -.25) crossed = true;
      }
    }
    const lever = s.drain().events.find(e => e.inferred?.includes('pulled the lever'));
    assert.ok(lever && !isFailure(lever));
    assert.ok(s.links.includes(h) && Math.abs(s.pos(h.b)[1] - .07) < .03);
    assert.ok(crossed);
  } finally { s.free(); }
});

test('A deck hinged along its long side swings down off it', () => {
  const pitch = 15, deck: any = { id: 'plank-1', kind: 'plank', x: 0, z: 0, yaw: 0, pitch, y: .45 * Math.sin(pitch * Math.PI / 180) + .1 };
  const pieces: any[] = [deck], fastenings: any[] = [], z = knotAt(deck, [0, 0, .45])[2] + .12;
  for (const [id, x] of [['post-1', -.8], ['post-2', .8]] as const) {
    pieces.push({ id, kind: 'post', x, y: .5, z, yaw: 0, cut: [.2, 1, .2] });
    fastenings.push({ id: 'g' + id, a: id, b: 'ground', kind: 'iron' }, { id: 'j' + id, a: id, b: 'plank-1', kind: 'iron', hinge: true });
  }
  const bp = openDesign({ name: 'side', workshop: true, resetAfterRaid: true, pieces, fastenings } as any);
  if (typeof bp === 'string') assert.fail(bp);
  const d = new DesignTest(RAPIER, bp); d.advance(300);
  assert.ok(d.sim.pos(d.sim.body('plank-1')!)[1] < .13); d.free();
});

test('ground stops follow either raised end, and a free deck can land on the opposite face', () => {
  for (const sign of [-1, 1]) for (const target of [65, 130, 180]) {
    const bp = raise(groundDeck(), sign * 85);
    bp.fastenings[0].stops = { min: 65, max: 130, ...(target === 180 && { free: true }) };
    const d = new DesignTest(RAPIER, ok(openDesign(designPlan(bp, 'Flip'))));
    try {
      const s = d.sim, h = s.links.find(l => l.hinge)!, leaf = h.b;
      // Start the rising swing with matching centre and axle velocities.
      if (target > 90) {
        const speed = sign * 2;
        const [x, y, z] = rot(s.rotation(leaf), [h.pb[1] * speed, -h.pb[0] * speed, 0]);
        const [ax, ay, az] = rot(s.rotation(leaf), [0, 0, speed]);
        leaf.rb.setLinvel({ x, y, z }, true);
        leaf.rb.setAngvel({ x: ax, y: ay, z: az }, true);
      }
      d.advance(2 * HZ);
      assert.ok(s.links.includes(h));
      const up = rot(s.rotation(leaf), [0, 1, 0])[1];
      assert.ok(Math.abs(up - Math.cos(target * Math.PI / 180)) < .015, String(up));
      if (target === 180) assert.ok(Math.abs(s.pos(leaf)[1] - .07) < .01);
    } finally { d.free(); }
  }
});

function shortLeaf() {
  let bp = blank();
  const post = locate(bp, { ...stock(bp, 'post'), postHeight: undefined, cut: [.4, 4, .4] }, [-1.5, 0, 0], false, true);
  bp = ok(setPart(bp, post));
  const deck = locate(bp, { ...stock(bp, 'plank'), cut: [1, .14, .6] }, [-.8, 2.85, 0], false);
  bp = ok(setPart(bp, deck));
  bp = ok(join(bp, joints(bp).find(j => j.b !== 'ground')!, 'hinge'));
  return { bp, deck, tie: bp.fastenings.find(f => f.hinge)! };
}

test('free rotation allows a complete revolution on an elevated axle', () => {
  const { bp, deck, tie } = shortLeaf();
  tie.stops = { min: -90, max: 90, free: true };
  const d = new DesignTest(RAPIER, bp);
  try {
    const s = d.sim, h = s.links.find(l => l.hinge)!, leaf = s.body(deck.id)!;
    const [x, y] = h.b === leaf ? h.pb : h.pa;
    leaf.rb.setLinvel({ x: 9 * y, y: -9 * x, z: 0 }, true);
    leaf.rb.setAngvel({ x: 0, y: 0, z: 9 }, true);
    let last = 0, travel = 0;
    for (let i = 0; i < HZ; i++) {
      d.advance(1);
      const [dx, dy] = rot(s.rotation(leaf), [1, 0, 0]);
      const angle = Math.atan2(dy, dx), delta = angle - last;
      travel += Math.atan2(Math.sin(delta), Math.cos(delta));
      last = angle;
    }
    assert.ok(s.links.includes(h) && travel > 2 * Math.PI);
  } finally { d.free(); }
});

test('an off-ground hinge limits the leaf relative to its post in either fastening order', () => {
  for (const reverse of [true, false]) {
    const { bp, deck, tie } = shortLeaf();
    if (reverse) [tie.a, tie.b] = [tie.b, tie.a];
    tie.stops = { min: -35, max: 15 };
    const d = new DesignTest(RAPIER, bp);
    try {
      d.advance(2 * HZ);
      const dir = rot(d.sim.rotation(d.sim.body(deck.id)!), [1, 0, 0]);
      assert.ok(Math.abs(dir[1] + Math.sin(35 * Math.PI / 180)) < .02, String(dir));
    } finally { d.free(); }
  }
});

test('swivel stops can lock tilt while allowing a limited turn or a spin past 180 degrees', () => {
  for (const limit of [0, 35, 180, undefined]) {
    let bp = blank();
    bp = ok(setPart(bp, locate(bp, stock(bp, 'post'), [0,0,0], false, true)));
    bp = ok(join(bp, joints(bp)[0], 'pin'));
    bp.fastenings[0].stops = { axes: [0, limit ?? 35, 0], ...(limit === undefined && { free: true }) };
    const d = new DesignTest(RAPIER, ok(openDesign(designPlan(bp, 'Turntable'))));
    try {
      const pin = d.sim.links.find(l => l.pivot)!;
      pin.b.rb.setAngvel({ x: 0, y: 3, z: 0 }, true);
      d.advance(110);
      assert.ok(d.sim.links.includes(pin));
      const [x,,z] = rot(d.sim.rotation(pin.b), [1,0,0]);
      const yaw = Math.atan2(-z,x) * 180 / Math.PI;
      if (limit === undefined || limit === 180) assert.ok(yaw < -90, String(yaw));
      else assert.ok(Math.abs(yaw - limit) < 1, String(yaw));
    } finally { d.free(); }
  }
});

test('joint limits survive yard placement and reject unsafe settings and poses', () => {
  const bp = raise(groundDeck(), 60);
  const f = bp.fastenings[0];
  f.stops = { min: 25, max: 115 };
  const sc = SCENARIOS.moat;
  const base = { ...blank(), scenario: sc.id, scenarioVersion: sc.version, seed: sc.seed };
  const placed = yardFit(bp, base, sc, { x: 0, z: 0 });
  assert.equal(placed.error, null);
  assert.deepEqual(parseBlueprint(placed.next, SCENARIOS).fastenings.find(t => t.hinge)?.stops, f.stops);
  assert.match(tiltDeck(bp, bp.pieces[0], 15).reason!, /start angle/);
  for (const stops of [{ min: -1, max: 90 }, { min: 80, max: 90 }, { min: 0, max: 181 },
    { min: 0, max: NaN }, { axes: [30, 30, 30] }, { min: 0, max: 90, free: 'yes' }]) {
    Object.assign(f, { stops });
    assert.throws(() => parseBlueprint(bp, { [bench.id]: bench }), /stops/);
  }
  const pin = ok(join(bp, joints(bp)[0], 'pin'));
  assert.equal(pin.fastenings[0].stops, undefined);
  pin.fastenings[0].stops = { axes: [30, -1, 30] };
  assert.throws(() => parseBlueprint(pin, { [bench.id]: bench }), /swivel stops/);
});

test('swivel limits mean the same directions whichever part was placed first', () => {
  for (const first of ['post', 'arm']) for (const yaw of [0, 90]) {
    let bp = blank();
    const post: Piece = { ...stock(bp, 'post'), postHeight: undefined, cut: [.4, 2, .4], y: 1 }, arm: Piece = { ...stock(bp, 'beam', yaw), y: 2.152 };
    for (const p of first === 'post' ? [post, arm] : [arm, post]) bp = ok(setPart(bp, p, p === post));
    bp = ok(join(bp, joints(bp).find(j => j.b !== 'ground')!, 'pin'));
    const pin = bp.fastenings.find(f => f.pivot)!;
    assert.equal(pin.a, first === 'post' ? post.id : arm.id);
    pin.stops = { axes: [0, 180, 0] };
    const d = new DesignTest(RAPIER, ok(openDesign(designPlan(bp, 'Arm'))));
    try {
      const b = d.sim.body(arm.id)!, along = () => rot(d.sim.rotation(b), [0, 1, 0]);
      d.advance(30); const was = along(); b.rb.setAngvel({ x: 0, y: 3, z: 0 }, true); d.advance(40); const now = along();
      assert.ok(was[0] * now[0] + was[2] * now[2] < .2, `turns round the post, ${first} first`);
      assert.ok(Math.abs(now[1]) < .03, 'and stays level');
    } finally { d.free(); }
  }
});
