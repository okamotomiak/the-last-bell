import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { D, row } from './designs.ts';
import { SCENARIOS } from './yards.ts';
import { CALM, SPEC, type Kind, type Unit, type Weather } from '../src/sim/model.ts';
import { HZ, QS, STRIDE, Simulation } from '../src/sim/sim.ts';
import { SLIP } from '../src/sim/traps.ts';
import type { Person } from '../src/sim/units.ts';

function yard(t: TestContext, puts: Parameters<typeof D>[1], weather: Weather = CALM, units: Unit[] = [], fireRate = 1) {
  const bp = { ...D('sandbox', puts), seed: 5, units };
  const sim = new Simulation(RAPIER, bp, { ...SCENARIOS.sandbox, weather, groups: [], impacts: [], repel: false }, { tune: { fireRate } });
  t.after(() => sim.free());
  return sim;
}
function advance(s: Simulation, ticks: number) { for (let i = 0; i < ticks; i++) s.step(); }
const rain = { ...CALM, rain: 1 };
const guard: Unit = { id: 'guard-1', kind: 'guard', x: 0, y: 0, z: 0, yaw: 0 };

test('traps are hidden, walkable sensors and defenders can stand on them', t => {
  const kinds = ['caltrops', 'pit', 'snare', 'oil', 'logroll'] as const;
  const s = yard(t, kinds.map((k, i) => [k, i * 3 - 6, 0]), CALM, kinds.map((_, i) => ({ ...guard, id: `guard-${i + 1}`, x: i * 3 - 6 })));
  advance(s, HZ);
  for (const k of kinds) {
    const b = s.body(k + '-1')!;
    assert.equal(b.type, k); assert.equal(b.side, 'home'); assert.deepEqual(b.dims, SPEC[k].size);
    assert.ok(b.col.isSensor() && b.rb.isKinematic() && s.traps.survives(b.id));
    assert.equal(s.nav.blocked[0][s.nav.cell(b.home[0], 0)], 0);
  }
  assert.deepEqual(s.traps.known(), []);
  assert.ok(s.units.home.every(u => u.hp === u.maxHp && !u.hold && u.state !== 'fallen'));
  assert.ok(!s.drain().events.some(e => e.type === 'trap'));
});

test('caltrops slow each crossing, hurt each raider once and wear out after five', t => {
  const s = yard(t, [['caltrops', 0, 0]]), b = s.body('caltrops-1')!;
  for (let i = 1; i <= 6; i++) {
    const u = s.units.recruit('footman', 0, 0.45);
    s.step();
    assert.equal(u.slow, i <= 5 ? 0.4 : 1);
    advance(s, 14);
    assert.equal(u.slow, i < 5 ? 0.4 : 1);
    assert.equal(b.aux, Math.min(i / 5, 1));
    assert.equal(s.traps.survives(b.id), i < 3);
    assert.equal(s.traps.known().length, i < 5 ? 1 : 0);
    advance(s, 105);
    assert.equal(u.hp, u.maxHp - Number(i <= 5));
  }
  assert.equal(s.drain().events.filter(e => e.type === 'trap').length, 5);
});

test('rows of caltrops wound a raider only once, but each one slows him and wears', t => {
  const s = yard(t, [['caltrops', 0, 0], ['caltrops', 0, 3]]), u = s.units.recruit('footman', 0, 3.45);
  s.step();
  assert.equal(u.slow, 0.4); assert.equal(u.hp, u.maxHp - 1);
  u.b.rb.setTranslation({ ...u.b.rb.translation(), z: 0.45 }, true);
  s.step();
  assert.equal(u.slow, 0.4); assert.equal(u.hp, u.maxHp - 1);
  for (const id of ['caltrops-1', 'caltrops-2']) assert.equal(s.body(id)!.aux, 0.2);
  assert.deepEqual(s.drain().events.filter(e => e.type === 'trap').map(e => /pricked|slowed/.exec(e.observed)![0]), ['pricked', 'slowed']);
});

test('a pit takes two people half a second apart, stops their fall, then lets others through', t => {
  const s = yard(t, [['pit', 0, 0]]), pit = s.body('pit-1')!;
  const first = s.units.recruit('footman', -0.35, 0), second = s.units.recruit('footman', 0.35, 0);
  second.hold = HZ;
  s.step();
  const y = s.pos(first.b)[1];
  assert.equal(first.state, 'down'); assert.equal(pit.aux, 0);
  assert.equal(s.traps.known().length, 1); assert.equal(s.traps.survives(pit.id), false);
  advance(s, HZ / 2 - 1);
  assert.notEqual(second.state, 'down');
  assert.ok(s.pos(first.b)[1] < y - 0.7);
  s.step();
  assert.equal(second.state, 'down'); assert.equal(pit.aux, 1); assert.deepEqual(s.traps.known(), []);
  const third = s.units.recruit('footman', 0, 1);
  advance(s, HZ * 2);
  assert.ok(Math.abs(y - s.pos(first.b)[1] - 1.4) < 0.02);
  assert.ok(s.pos(third.b)[2] < -0.6 && third.hp === third.maxHp);
  assert.deepEqual(s.drain().events.filter(e => e.type === 'trap').map(e => e.other), [first.id, second.id]);
});

test('a snare holds one raider for eight seconds, then movement resumes', t => {
  const s = yard(t, [['snare', 0, 0]]), u = s.units.recruit('footman', 0, 0);
  s.step();
  assert.equal(u.hold, 8 * HZ); assert.equal(s.body('snare-1')!.aux, 1);
  assert.deepEqual(s.traps.known(), []); assert.ok(!s.traps.survives('snare-1'));
  advance(s, 8 * HZ);
  assert.equal(u.hold, 0); assert.ok(Math.abs(s.pos(u.b)[2]) < 0.1);
  advance(s, HZ);
  assert.ok(s.pos(u.b)[2] < -1);
  const next = s.units.recruit('footman', 0, 0);
  s.step(); assert.equal(next.hold, 0);
  assert.equal(s.drain().events.filter(e => e.type === 'trap').length, 1);
});

test('the rotated trip line releases three rolling logs that physically knock a raider down', t => {
  const s = yard(t, [['logroll', 0, 0, 90]]), trap = s.body('logroll-1')!;
  const cross = (z: number) => {
    const u = s.units.recruit('footman', 2, z);
    u.hold = HZ; u.b.rb.setLinvel({ x: -4, y: 0, z: 0 }, true);
    return u;
  };
  cross(1.4); advance(s, 12); assert.equal(trap.aux, 0);
  const u = cross(0);
  while (!trap.aux && s.tick < HZ) s.step();
  assert.equal(trap.aux, 1); assert.ok(Math.abs(s.pos(u.b)[0] - 1.6) < 0.08);
  for (const suffix of 'abc') {
    const log = s.body(trap.id + suffix)!;
    assert.deepEqual(log.dims, [0.22, 2.3, 0.22]); assert.equal(log.parent, trap.id);
    assert.ok(log.rb.isDynamic() && Math.abs(log.up0[2]) > 0.99 && log.rb.linvel().x > 4.5);
  }
  advance(s, HZ);
  const events = s.drain().events;
  assert.equal(events.filter(e => e.type === 'trap').length, 1);
  assert.ok(events.some(e => (e.type === 'fall' || e.type === 'down') && e.id === u.id && e.other?.startsWith(trap.id)));
});

test('unlit oil becomes known only after a slip, and a fire arrow lights it', t => {
  const s = yard(t, [['oil', 0, 0]]), oil = s.body('oil-1')!, slipped = () => s.units.list.some(u => u.side === 'raid' && u.state === 'fallen');
  for (let i = 0; i < 20 && !slipped(); i++) { assert.equal(s.traps.known().length, 0, 'nobody has slipped yet'); s.units.recruit('footman', 0, 3); for (let k = 0; k < 90 && !slipped(); k++) s.step(); }
  assert.ok(slipped()); assert.equal(oil.aux, 0); assert.equal(s.traps.known().length, 1);
  assert.ok(s.drain().events.some(e => e.type === 'fall' && e.other === oil.id));
  s.shots.loose('archer-1', 'home', [-0.8, 2, 0.7], [0, -10, 0], true);
  advance(s, 20);
  assert.ok(oil.fire > 0 && !s.traps.survives(oil.id));
  const frame = s.drain().frames.at(-1)!;
  assert.equal(frame.xf[oil.slot * STRIDE + 8], 2 * QS);
});

test('about one raider in three slips on unlit oil, and nobody is tried twice on one way across', t => {
  const xs = [-9, -6, -3, 0, 3, 6, 9], s = yard(t, xs.map(x => ['oil', x, 0] as [Kind, number, number]));
  const across = (u: Person, x: number, ticks: number) => { for (let i = 0; i < ticks && u.state !== 'fallen'; i++) { u.b.rb.setTranslation({ ...u.b.rb.translation(), x, z: 0 }, true); u.b.rb.setLinvel({ x: 0, y: 0, z: -2 }, true); s.step(); } return u.state === 'fallen'; };
  let tries = 0, slips = 0, slow = 0;
  while (tries < 300) {
    const u = s.units.recruit('footman', 0, 3);
    for (const x of xs) { tries++; if (across(u, x, 1)) { slips++; break; } }
    if (u.state !== 'fallen' && slow < 12) { slow++; assert.ok(!across(u, xs[6], 5 * HZ), 'wading on for five seconds is still one way across'); }
    s.units.hurt(u, 99, 'test', 'Taken off the yard');
  }
  assert.ok(Math.abs(slips / tries - SLIP) < 0.08, `${slips} of ${tries} slipped`); assert.ok(slow >= 3, `${slow} waded on`);
  assert.ok(s.bodies.filter(b => b.type === 'oil').every(b => !b.aux), 'slipping never uses oil up');
});

test('oil burns for fourteen seconds, scares raiders, lights overlapping wood and hurts both sides every 1.2 seconds', t => {
  // both held fast, or they would walk out of the flames, and out of each other's reach, or their blows would end it first
  const s = yard(t, [['oil', 0, 0]], CALM, [{ ...guard, x: -0.8, z: -0.6 }]);
  const u = s.units.recruit('shield', 0.8, -0.6), oil = s.body('oil-1')!;
  u.hold = s.units.find(guard.id)!.hold = 5 * HZ;
  const wood = s.make('beam-1', null, 'log', [0.15, 2.5, 0.15], [0, 0.4, 0.8], [0, 0, Math.SQRT1_2, Math.SQRT1_2], false);
  assert.ok(s.traps.torch([0, 0, 0], 'archer-1'));
  assert.ok(u.stress > 0);
  advance(s, 150);
  assert.ok(wood.fire > 0);
  const events = s.drain().events;
  for (const id of [guard.id, u.id]) {
    const hits = events.filter(e => e.type === 'hurt' && e.id === id && e.other === oil.id);
    assert.deepEqual(hits.map(e => e.tick), [1, 73, 145]);
  }
  advance(s, 14 * HZ - 151);
  assert.ok(oil.fire > 0); s.step();
  assert.equal(oil.fire, 0); assert.equal(oil.aux, 1); assert.deepEqual(s.traps.known(), []);
  assert.ok(!s.traps.torch([0, 0, 0], 'archer-1'));
});

test('a dry wall catches one post at a time, weakens and burns through on schedule, with identical replays', t => {
  function burn() {
    const s = yard(t, row('post', 6, -2, SPEC.post.pitch, 0)), post = s.body('post-1')!;
    s.fire.ignite(post, 'archer-1');
    assert.equal(post.fire, 0.15);
    advance(s, 4 * HZ); assert.ok(post.fire < 0.9 && post.fire > 0.75);
    advance(s, HZ + 1); assert.equal(post.fire, 1);
    advance(s, 10 * HZ); assert.ok(post.wear > 0.4 && post.wear < 0.6 && post.col.isValid());
    advance(s, 14 * HZ);
    const { events, frames } = s.drain(), lit = events.filter(e => e.type === 'ignite' && /^post-\d+$/.test(e.id));
    assert.equal(lit.length, 6);
    for (let i = 1; i < lit.length; i++) {
      const delay = (lit[i].tick - lit[i - 1].tick) / HZ;
      assert.equal(lit[i].other, lit[i - 1].id);
      assert.ok(delay >= 4 && delay <= 7, `${delay}s to light ${lit[i].id}`);
    }
    const burnt = events.find(e => e.type === 'burnt' && e.id === post.id)!;
    assert.ok(post.gone && Math.abs(burnt.tick / HZ - 28) < 1);
    return { events, last: frames.at(-1) };
  }
  assert.deepEqual(burn(), burn());
});

test('a metre of stone stops fire, even with faster burning', t => {
  const s = yard(t, [['post', 0, 0], ['stone', 0.7, 0], ['post', 1.4, 0]], CALM, [], 2);
  s.fire.ignite(s.body('post-1')!, 'archer-1');
  s.fire.ignite(s.body('stone-1')!, 'archer-1');
  advance(s, 16 * HZ);
  const events = s.drain().events;
  assert.deepEqual(events.filter(e => e.type === 'ignite').map(e => e.id), ['post-1']);
  assert.ok(Math.abs(events.find(e => e.type === 'burnt')!.tick / HZ - 14) < 1);
  assert.deepEqual(s.fire.spots(), []);
});

test('rain puts out wood before it can spread and shortens an oil fire', t => {
  const s = yard(t, [['post', 0, 0], ['post', 0.775, 0], ['oil', 3, 0]], rain);
  s.fire.ignite(s.body('post-1')!, 'archer-1'); s.traps.torch([3, 0, 0], 'archer-1');
  advance(s, 2 * HZ);
  assert.equal(s.body('post-1')!.fire, 0); assert.ok(s.body('oil-1')!.fire > 0);
  advance(s, 6 * HZ);
  assert.equal(s.body('oil-1')!.aux, 1); assert.equal(s.body('post-2')!.wear, 0);
  assert.ok(s.drain().events.some(e => e.type === 'doused' && e.other === 'rain'));
});

test('heat reaches nearby people once every two seconds, and dousing stops the damage', t => {
  const s = yard(t, [['post', 0, 0]]), b = s.body('post-1')!;
  const near = s.units.recruit('shield', 0.8, 0), far = s.units.recruit('shield', -1.2, 0);
  near.hold = far.hold = 10 * HZ;
  s.fire.ignite(b, 'archer-1'); advance(s, 5 * HZ);
  assert.equal(near.hp, 3); assert.equal(far.hp, 5);
  s.fire.douse(b, 0.6, 'mason-1'); assert.ok(Math.abs(b.fire - 0.4) < 0.01);
  s.fire.douse(b, 0.36, 'mason-1'); s.fire.douse(b, 1, 'mason-1');
  const wear = b.wear; advance(s, 4 * HZ);
  assert.equal(b.fire, 0); assert.equal(b.wear, wear); assert.equal(near.hp, 3);
  const events = s.drain().events, hits = events.filter(e => e.type === 'hurt');
  assert.equal(hits[1].tick - hits[0].tick, 2 * HZ);
  assert.equal(events.filter(e => e.type === 'doused').length, 1);
});

test('wind carries flames down the wall faster than it carries them upwind', t => {
  function delay(wind: number) {
    const s = yard(t, row('post', 2, 0, SPEC.post.pitch, 0), { ...CALM, wind: [wind, 0] });
    s.fire.ignite(s.body('post-1')!, 'archer-1');
    advance(s, 12 * HZ);
    return s.drain().events.find(e => e.type === 'ignite' && e.id === 'post-2')!.tick;
  }
  assert.ok(delay(6) < delay(-6));
});

test('fire arrows light dry timber about three times in four, far less in a storm', t => {
  function catches(weather: Weather) {
    const s = yard(t, [['post', 0, 0]], weather), post = s.body('post-1')!;
    for (let i = 0; i < 300; i++) {
      s.step();
      s.fire.spark(s.pos(post), post, 'archer-1');
      s.fire.douse(post, 1, 'mason-1');
    }
    return s.drain().events.filter(e => e.type === 'ignite').length;
  }
  const dry = catches(CALM), wet = catches(rain);
  assert.ok(dry > 200 && dry < 250 && wet > dry * 0.08 && wet < dry * 0.22);
});

test('the bell frame catches fire and adjacent flames share walk grid warnings', t => {
  const s = yard(t, row('post', 30, -7.25, 0.5, 1));
  for (const b of s.bodies) if (b.type === 'post' || b.id === 'frame-post-1') s.fire.ignite(b, 'archer-1');
  advance(s, 8 * HZ);
  assert.ok(s.body('frame-beam-1')!.fire > 0);
  const spots = s.fire.spots();
  assert.ok(spots.length < 30);
  for (const b of s.bodies) if (b.fire) {
    const [x, , z] = s.pos(b);
    assert.ok(spots.some(a => a.heat > 0 && Math.hypot(x - a.p[0], z - a.p[2]) <= a.r));
  }
});
