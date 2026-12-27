import assert from 'node:assert/strict';
import test from 'node:test';
import { Line3, Matrix4, Vector3 } from 'three';
import { indexOf, newRecording, type Recording } from '../src/game/recording.ts';
import { Painter, stillThings } from '../src/game/view/painter.ts';
import { hollows, PIT, PITS } from '../src/game/view/pitfall.ts';
import { pitStakes } from '../src/game/view/shapes.ts';
import { Simulation } from '../src/sim/sim.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { QQ, STRIDE } from '../src/sim/tune.ts';
import { D, row } from './designs.ts';
import { RAPIER } from './lab.ts';

function duel(kind: 'guard' | 'knight') {
  const bp = D('sandbox', []);
  bp.seed = 2;
  bp.units = [{ id: kind + '-1', kind, x: 0, y: 0, z: -.6, yaw: 0 }];
  const sc = { ...SCENARIOS.sandbox, groups: [], engines: [], impacts: [], duration: 20 };
  const sim = new Simulation(RAPIER, bp, sc, {});
  try {
    for (let i = 0; i < 320; i++) {
      if (i === 92) sim.units.recruit('footman', 0, .55);
      sim.step();
    }
    const { bodies, events, wounds, frames } = sim.drain();
    return Object.assign(newRecording(1, bp, sc), { bodies, events, wounds, frames });
  } finally { sim.free(); }
}

function draw(painter: Painter, r: Recording, tick: number) {
  painter.paint({ tick, time: tick / 60, dt: 1 / 60, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null });
}
function matrix(batch: { n: number; mesh: { getMatrixAt(i: number, m: Matrix4): void } }) {
  assert.ok(batch.n);
  const m = new Matrix4();
  batch.mesh.getMatrixAt(0, m);
  return m;
}

test('swords meet at each recorded parry and replay cues survive incremental delivery', () => {
  const r = duel('knight'), p = new Painter();
  const all = r.frames.flatMap(f => f.exchanges ?? []);
  const tail = r.frames.splice(45);
  const ix = indexOf(r);
  assert.ok(ix.exchanges.length < all.length);
  r.frames.push(...tail);
  assert.deepEqual(indexOf(r).exchanges, all);
  assert.deepEqual(indexOf(r).exchanges, all);
  const clashes = all.filter(e => e.result === 'parry');
  assert.ok(clashes.length >= 2);
  const art = p.people['b'];
  for (let tick = 92; tick <= clashes.at(-1)!.tick; tick++) {
    draw(p, r, tick);
    if (!clashes.some(e => e.tick === tick)) continue;
    const a = matrix(art.sword), b = matrix(art.longsword);
    const blade = new Line3(new Vector3(0, 0, .11).applyMatrix4(b), new Vector3(0, 0, 1.17).applyMatrix4(b));
    let gap = Infinity;
    for (let i = 0; i <= 62; i++) {
      const point = new Vector3(0, 0, .09 + i / 100).applyMatrix4(a);
      gap = Math.min(gap, blade.closestPointToPoint(point, true, new Vector3()).distanceTo(point));
    }
    assert.ok(gap < .035, 'blade gap at ' + tick + ' was ' + gap);
  }
  const old = { ...r, frames: r.frames.map(({ tick, n, xf }) => ({ tick, n, xf })) };
  draw(p, old, clashes[0].tick);
  assert.equal(indexOf(old).exchanges.length, 0);
  assert.equal(art.sword.n, 1);
  p.dispose();
});

test('shield intercepts and the fourth guard shove follow the actual hit and fall ticks', () => {
  const r = duel('guard'), p = new Painter(), art = p.people['b'];
  const blows = indexOf(r).exchanges.filter(e => e.result !== 'windup');
  const swings = blows.filter(e => r.bodies[e.from].type === 'guard');
  assert.deepEqual(swings.slice(0, 4).map(e => e.bash), [false, false, false, true]);
  const bash = swings[3];
  assert.ok(r.events.some(e => e.tick === bash.tick && e.id === r.bodies[bash.to].id && e.type === 'fall'));
  const block = blows.find(e => e.result === 'block' && e.to === bash.from)!;
  for (const e of [block, bash]) {
    for (let t = e.tick - 24; t <= e.tick; t++) draw(p, r, t);
    const board = new Vector3().setFromMatrixPosition(matrix(art.heater));
    assert.ok(board.distanceTo(new Vector3(...e.pos)) < .32, 'shield missed the exchange');
  }
  p.dispose();
});

test('ram stops on the gate face, the suspended leaf recoils, and the rails stay fixed on rewind', () => {
  const bp = D('timber', row('post', 9, -3.1, .775, -2.4).filter((_, i) => i < 3 || i > 5));
  bp.pieces.push({ id: 'gate-1', kind: 'gate', x: 0, y: 1.1, z: -2.4, yaw: 0 });
  const sc = { ...SCENARIOS.timber, groups: [], impacts: [], duration: 60, engines: [{ id: 'ram-1', type: 'ram' as const, x: 1, z: 9 }] };
  const sim = new Simulation(RAPIER, bp, sc, {});
  const p = new Painter(), art = p['b'];
  try {
    for (let i = 0; i < 1120; i++) sim.step();
    const { bodies, frames, events } = sim.drain();
    const r = Object.assign(newRecording(2, bp, sc), { bodies, frames, events });
    const hit = events.find(e => e.type === 'chop' && e.other === 'gate-1')!;
    const at = (age: number) => {
      draw(p, r, hit.tick + age);
      return matrix(art.gate);
    };
    const rest = at(-1), rails = matrix(art.gateFrame), winch = matrix(art.winch);
    at(0);
    const cap = new Vector3(0, 0, 2.18).applyMatrix4(matrix(p.engines['p'].ramLog));
    assert.ok(Math.hypot(cap.x - hit.pos[0], cap.z - hit.pos[2]) < .04);
    const kick = at(5);
    assert.ok(kick.elements[14] < rest.elements[14] - .075);
    assert.deepEqual(matrix(art.gateFrame), rails);
    assert.notDeepEqual(matrix(art.winch), winch);
    assert.deepEqual(at(112), rest);
    assert.deepEqual(at(5), kick);
    // Rotate the gate a quarter turn. A strike on its opposite face must
    // reverse the kick in local space, independent of world orientation.
    const slot = bodies.find(b => b.id === 'gate-1')!.slot;
    for (const f of frames) f.xf[slot * STRIDE + 4] = f.xf[slot * STRIDE + 6] = Math.round(QQ * Math.SQRT1_2);
    bp.pieces.at(-1)!.yaw = 90;
    hit.pos = [-.14, 1, -2.4];
    assert.ok(at(5).elements[12] > .075);
  } finally { sim.free(); p.dispose(); }
});

test('pit cover falls once, snare springs and both reset on replay rewind', () => {
  const bp = D('sandbox', [['pit', -2, 0], ['snare', 2, 0]]);
  const sc = { ...SCENARIOS.sandbox, groups: [], engines: [], impacts: [], repel: false };
  const sim = new Simulation(RAPIER, bp, sc, {}), p = new Painter(), art = p['b'];
  try {
    for (let i = 0; i < 185; i++) {
      if (i === 92) {
        sim.units.recruit('footman', -2, 0);
        sim.units.recruit('footman', 2, 0);
      }
      if (i === 133) sim.units.recruit('footman', -2, 0);
      sim.step();
    }
    const { bodies, events, frames } = sim.drain();
    const r = Object.assign(newRecording(3, bp, sc), { bodies, events, frames });
    const pits = events.filter(e => e.type === 'trap' && e.id === 'pit-1');
    assert.equal(pits.length, 2);
    draw(p, r, 90);
    const cover = matrix(art.pitLid);
    assert.equal(art.snare.n, 1);
    draw(p, r, pits[0].tick + 4);
    assert.notDeepEqual(matrix(art.pitLid), cover);
    const spring = matrix(art.snareUp);
    draw(p, r, pits[1].tick + 4);
    assert.equal(art.pitLid.n, 0);
    assert.equal(art.pitHole.n, 1);
    assert.notDeepEqual(matrix(art.snareUp), spring);
    draw(p, r, 90);
    assert.deepEqual(matrix(art.pitLid), cover);
    assert.equal(art.snareUp.n, 0);
  } finally { sim.free(); p.dispose(); }
});

test('a pit is a hole in the ground with stakes in it, under a lid one can see through', () => {
  const bp = D('sandbox', [['pit', -2, 0, 30], ['snare', 2, 0]]), sc = { ...SCENARIOS.sandbox, groups: [], engines: [], impacts: [], repel: false };
  const sim = new Simulation(RAPIER, bp, sc, {}), p = new Painter(), art = p['b'];
  try {
    for (let i = 0; i < 160; i++) { if (i === 92) sim.units.recruit('footman', -2, 0); sim.step(); }
    const { bodies, events, frames } = sim.drain(), r = Object.assign(newRecording(3, bp, sc), { bodies, events, frames });
    // covered: the ground is open already, and nothing grows there
    draw(p, r, 90);
    assert.deepEqual([art.pitHole.n, art.pitLid.n, art.pitRim.n, hollows.count], [1, 1, 0, 1]);
    const bare = hollows.bare(); assert.equal(bare.length, 1); assert.ok(Math.abs(bare[0][0] + 2) < .02 && Math.abs(bare[0][2]) < .02);
    draw(p, r, 91); assert.equal(hollows.bare(), bare, 'the grass is cut once, not every frame');
    // sprung: the lid is gone, its snapped ends are left round the mouth
    draw(p, r, 159); assert.deepEqual([art.pitHole.n, art.pitLid.n, art.pitRim.n, hollows.count], [1, 0, 1, 1]);
    // a plan held over the yard digs nothing
    const still = stillThings(bp, sc); p.paint({ time: 0, dt: 1, tick: 0, rec: null, still: [], ghosts: still.map(t => ({ ...t, tone: 1 })), blueprint: bp, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null } as Parameters<Painter['paint']>[0]);
    assert.equal(art.pitLid.n, 1); assert.deepEqual([art.pitHole.n, hollows.count, hollows.bare().length], [0, 0, 0]);
  } finally { sim.free(); p.dispose(); }
  // the stakes stand on the floor, inside the walls, with their points just under the grass
  const stakes = pitStakes(); assert.ok(stakes.length >= 12);
  for (const { foot, tip } of stakes) { assert.equal(foot[1], -PIT.deep); assert.ok(tip[1] < -.05 && tip[1] > -.4); for (const q of [foot, tip]) assert.ok(Math.max(Math.abs(q[0]), Math.abs(q[2])) < PIT.floor + .02); }
});

test('only so many pits as the ground can be told about', () => {
  hollows.begin(); for (let i = 0; i < PITS; i++) assert.ok(hollows.add(i, 0, 0, 0)); assert.equal(hollows.add(99, 0, 0, 0), false); assert.equal(hollows.count, PITS);
  hollows.begin(); assert.equal(hollows.bare().length, 0);
});
