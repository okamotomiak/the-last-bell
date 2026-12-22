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
