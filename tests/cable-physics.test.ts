import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { RAPIER } from './lab.ts';
import { plan } from '../src/sim/layout.ts';
import { add, dist, rot } from '../src/sim/math.ts';
import { knotAt, parseBlueprint, type Blueprint, type Fastening, type V3 } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation, type Body } from '../src/sim/sim.ts';
import { testBuild } from '../src/sim/stress.ts';
import { HZ, SETTLE } from '../src/sim/tune.ts';

const yard = { ...SCENARIOS.sandbox, groups: [], impacts: [], engines: [], objective: false, repel: false };
function start(t: TestContext, bp: Blueprint) {
  const s = new Simulation(RAPIER, bp, yard);
  t.after(() => s.free());
  return s;
}
function step(s: Simulation, n: number) {
  for (let i = 0; i < n; i++) s.step();
}
const at = (s: Simulation, { body, local }: { body: Body; local: V3 }) =>
  add(s.pos(body), rot(s.rotation(body), local));
const length = (s: Simulation) => {
  const c = s.links.find((l) => l.cable)!.cable!;
  const a = at(s, c.a), b = at(s, c.b);
  return c.via ? dist(a, at(s, c.via)) + dist(at(s, c.via), b) : dist(a, b);
};

function pulley(iron = false, slack = 0) {
  const bp = plan(yard, [['post', 0, 0], ['beam', -0.83, 0.2, 90], ['stone', 0.83, 0.2, 90]], null);
  const [post, beam, stone] = bp.pieces;
  post.y = 2.4;
  if (iron) {
    post.postHeight = 4.8;
    bp.fastenings.push({ id: 'foot', kind: 'iron', a: post.id, b: 'ground' });
  } else post.tree = true;
  stone.y = beam.y = 2.5;
  bp.fastenings.push({
    id: 'line', kind: 'rope', a: beam.id, b: stone.id,
    cable: { a: [0, 0, 0], b: [0, 0, 0], via: { id: post.id, point: [0, 2.1, 0.2] }, slack },
  });
  return bp;
}

function loosePulley() {
  const bp = pulley(true);
  bp.fastenings.shift();
  const post = bp.pieces[0];
  post.y = 3.2;
  delete post.postHeight;
  bp.fastenings[0].cable!.via!.point = [0, 0.6, 0.2];
  return bp;
}

test('a pull on either end transmits force through the guide, with reaction torque at the eye', (t) => {
  for (const pull of ['beam-1', 'stone-1']) {
    const s = start(t, loosePulley());
    const other = s.body(pull === 'beam-1' ? 'stone-1' : 'beam-1')!.rb;
    const mount = s.body('post-1')!.rb;
    s.body(pull)!.rb.setLinvel({ x: 0, y: -1, z: 0 }, true);
    s.step();
    const falling = -s.T.gravity / HZ;
    assert.ok(other.linvel().y > falling + 0.03);
    assert.ok(mount.linvel().y < falling - 0.1);
    assert.ok(Math.abs(mount.angvel().x) > 0.05);
  }
});

test('the stress view allows moving rope ends but still warns if the guide falls', () => {
  const held = testBuild(RAPIER, pulley(true), yard);
  assert.equal(held.slipped.size, 0);
  assert.ok(held.ties.get('line')! > 0);
  assert.ok(held.ties.get('foot')! > 0);
  assert.ok(testBuild(RAPIER, loosePulley(), yard).slipped.has('post-1'));
});

test('a drawn tripwire releases the running line once and the lifted beam then falls', (t) => {
  const bp = pulley();
  bp.fastenings[0].rig = { mode: 'wire', dx: 0.83, dz: 1.8, threshold: 150, wire: [-0.5, 1.8, 2, 1.8] };
  const s = start(t, bp);
  step(s, SETTLE + 4);
  const beam = s.body('beam-1')!, raised = s.pos(beam)[1];
  assert.ok(raised > 4 && s.links.some((l) => l.cable));
  s.units.recruit('footman', 0, 2);
  step(s, 2);
  assert.ok(!s.links.some((l) => l.cable));
  step(s, 40);
  const released = s.drain().events.filter((e) => e.type === 'release' && e.tie === 'line');
  assert.equal(released.length, 1);
  assert.match(released[0].inferred!, /tripped the wire/);
  assert.ok(s.pos(beam)[1] < raised - 0.5);
});

test('a direct line gives a stone its authored slack, catches it and lets go when cut', (t) => {
  const bp = pulley();
  const [post, , stone] = bp.pieces;
  bp.pieces = [post, stone];
  bp.fastenings = [{
    id: 'line', kind: 'rope', a: stone.id, b: post.id,
    cable: { a: [0, 0, 0], b: [0, 2.1, 0.2], slack: 0.6 },
  }];
  const s = start(t, bp), l = s.links.find((l) => l.cable)!;
  assert.ok(Math.abs(l.cable!.length - length(s) - 0.6) < 1e-5);
  step(s, 10);
  assert.ok(s.pos(l.b)[1] < 2.4);
  assert.equal(s.flex(l), 0);
  step(s, 75);
  assert.ok(Math.abs(length(s) - l.cable!.length) < 0.02);
  assert.ok(s.flex(l) > 0);
  assert.equal(s.survey().rubble.length, 0);
  s.release(l, null, 0, 'Test cut');
  step(s, 24);
  assert.ok(s.pos(l.b)[1] < 1.25);
  assert.ok(!s.survey().fastenings.length);
});

test('a pulley exchanges length in either order, retains the moved load in a save and replays identically', (t) => {
  function play(reverse: boolean) {
    const bp = pulley();
    const f = bp.fastenings[0];
    if (reverse) [f.a, f.b] = [f.b, f.a];
    const s = start(t, bp), l = s.links.find((l) => l.cable)!;
    const beam = s.body('beam-1')!, stone = s.body('stone-1')!;
    const original = length(s);
    const positions = [];
    for (let i = 0; i < 29; i++) {
      s.step();
      const light = s.pos(beam), heavy = s.pos(stone);
      positions.push([light[1], heavy[1]]);
      assert.ok(Math.abs(length(s) - original) < 0.03);
    }
    assert.ok(s.pos(beam)[1] > 3 && s.pos(stone)[1] < 1.85);
    assert.ok(s.flex(l) > 0);
    const saved = s.survey();
    assert.equal(saved.rubble.length, 0);
    assert.deepEqual(saved.fastenings, bp.fastenings);
    assert.equal(parseBlueprint({ ...bp, ...saved }, SCENARIOS).pieces.length, 3);
    return positions;
  }
  const first = play(false);
  assert.deepEqual(first, play(false));
  assert.deepEqual(first, play(true));
});

test('a free-running line starts slack, then loads the movable support and its own footing', (t) => {
  const s = start(t, pulley(true, 0.6));
  const line = s.links.find((l) => l.cable)!, post = line.cable!.via!;
  const top = at(s, post);
  step(s, 8);
  assert.equal(s.flex(line), 0);
  assert.ok(s.pos(line.b)[1] < 2.5 && s.pos(line.a!)[1] < 2.5);
  step(s, 23);
  assert.ok(s.flex(line) > 0);
  assert.ok(dist(top, at(s, post)) > 0.005);
  assert.ok(s.flex(s.links.find((l) => l.id === 'foot')!) > 10);
  assert.ok(length(s) - line.cable!.length < 0.06);
});

test('removing any host releases the line once, and splitting one away from the knot leaves it on a fragment', (t) => {
  for (const id of ['beam-1', 'stone-1', 'post-1']) for (const gone of [true, false]) {
    const s = start(t, pulley(true));
    step(s, 6);
    if (gone) s.remove(s.body(id)!);
    else s.damage(s.body(id)!, 2, 'test', 'Broken');
    step(s, 9);
    // The beam and the stone break through the middle, right where they are tied.
    const lost = gone || id !== 'post-1', line = s.links.find((l) => l.cable);
    assert.equal(!line, lost, id);
    if (line) assert.equal(line.cable!.path.filter((end) => end.body.parent === id && !end.body.gone).length, 1);
    assert.equal(s.drain().events.filter((e) => e.type === 'release' && e.tie === 'line').length, lost ? 1 : 0);
    assert.ok(!s.survey().fastenings.some((f) => f.id === 'line'));
  }
  const s = start(t, pulley());
  s.discard(s.body('post-1')!);
  step(s, 12);
  assert.ok(!s.links.some((l) => l.cable));
  assert.ok(s.pos(s.body('beam-1')!)[1] < 2.4);
});

test('live cable placement uses piece-local knots on tilted, rotated logs and requires a real guide', (t) => {
  const s = start(t, plan(yard, [], null));
  const bp = pulley();
  const [mount, beam, stone] = bp.pieces;
  beam.roll = 35;
  const f = bp.fastenings[0];
  f.cable!.a = [0.82, 0.08, 0];
  s.raise(beam);
  s.raise(stone);
  s.tie(f);
  assert.equal(s.bp.fastenings.length, 0);
  s.raise(mount);
  s.tie(f);
  const l = s.links.find((l) => l.cable)!;
  assert.ok(dist(at(s, l.cable!.a), knotAt(beam, f.cable!.a)) < 1e-5);
  assert.ok(dist(at(s, l.cable!.b), knotAt(stone, f.cable!.b)) < 1e-5);
  assert.equal(l.b.id, beam.id);
  assert.equal(l.a!.id, stone.id);
  assert.deepEqual(s.survey().fastenings, [f]);
});

test('live untie disambiguates parallel ropes and a separate contact fastening on the same pair', (t) => {
  const bp = plan(yard, [['post', 0, 0], ['post', 0.4, 0]], null);
  const s = start(t, bp);
  const knot: Fastening = { id: 'iron', kind: 'iron', a: 'post-1', b: 'post-2' };
  for (const id of ['one', 'two']) s.tie({ ...knot, id, kind: 'rope', cable: { a: [0, 1, 0], b: [0, 1, 0] } });
  s.tie(knot);
  s.untie(knot.a, knot.b);
  assert.deepEqual(s.survey().fastenings.map((f) => f.id), ['one', 'two']);
  s.untie(knot.b, knot.a, 'two');
  assert.deepEqual(s.survey().fastenings.map((f) => f.id), ['one']);
  step(s, 3);
});

test('a rotating pulley mount sees the same impulse when the rig faces another direction', t => {
  const tensions = [0, 45, 90, 135].map(yaw => {
    const bp = loosePulley();
    const a = yaw * Math.PI / 180;
    for (const p of bp.pieces) {
      const { x, z } = p;
      p.x = Math.cos(a) * x + Math.sin(a) * z;
      p.z = Math.cos(a) * z - Math.sin(a) * x;
      p.yaw += yaw;
    }
    const sim = start(t, bp);
    sim.body('beam-1')!.rb.setLinvel({ x: 0, y: -1, z: 0 }, true);
    sim.step();
    return sim.links.find(l => l.cable)!.cable!.tension;
  });
  assert.ok(tensions[0] > 0);
  for (const f of tensions) assert.ok(Math.abs(f / tensions[0] - 1) < .001, tensions.join(', '));
});
