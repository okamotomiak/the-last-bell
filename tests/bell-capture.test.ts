import test from 'node:test';
import assert from 'node:assert/strict';
import { D, RAPIER, Simulation, yard, man } from './people.lab.ts';
import { HZ, ANIM } from '../src/sim/tune.ts';
import { newVillage, longScenario, readLong } from '../src/sim/village.ts';

function battle(long = false) {
  if (!long) return new Simulation(RAPIER, D('timber', []), yard([], { repel: false }));
  const v = newVillage('normal', 5);
  return new Simulation(RAPIER, { ...v.blueprint, units: [] }, longScenario(v.village));
}

// Keep everyone within reach for the whole measurement, even in a crowd.
function place(s: Simulation, angle: number, bell = s.s.bell) {
  const u = s.units.recruit('footman', bell[0] + Math.sin(angle) * 1.59, bell[2] + Math.cos(angle) * 1.59);
  u.b.rb.setBodyType(RAPIER.RigidBodyType.Fixed, true);
  return u;
}

for (const [long, n, ticks] of [[false, 2, 240], [false, 3, 160], [false, 10, 60], [true, 1, 600], [true, 2, 300]] as const) {
  test(`${n} ${n === 1 ? 'ringer takes' : 'ringers take'} ${ticks} ticks in ${long ? 'The Long Siege' : 'the yard'}`, t => {
    const s = battle(long);
    t.after(() => s.free());
    for (let i = 0; i < n; i++) place(s, 2 * Math.PI * i / n);
    for (let i = 0; i < ticks; i++) s.step();
    assert.equal(s.result?.tick, ticks);
    assert.match(s.result!.reason, /captured the bell/);
    assert.equal(s.drain().events.filter(e => e.type === 'capture-start').length, n);
  });
}

test('a helper joins, then loses their grip while the original ringer keeps going', t => {
  const s = battle();
  t.after(() => s.free());
  const lead = place(s, 0);
  for (let i = 0; i < HZ; i++) s.step();
  const helper = place(s, Math.PI);
  for (let i = 0; i < HZ; i++) s.step();
  assert.ok(Math.abs(lead.cap - 3) < 1e-6);
  assert.equal(helper.cap, lead.cap);
  s.units.knock(1);
  s.step();
  assert.equal(helper.cap, 0);
  assert.ok(Math.abs(lead.cap - 3 - 1 / HZ) < 1e-6);
});

test('a raider fighting inside the ring contributes nothing', t => {
  const y = yard([], { repel: false });
  const bp = man(D('timber', []), 'archer', 0, y.bell[2] - 2.35);
  const s = new Simulation(RAPIER, bp, y);
  t.after(() => s.free());
  const lead = place(s, 0), cover = place(s, Math.PI);
  for (let i = 0; i < 15; i++) s.step();
  assert.equal(cover.state, 'fight');
  assert.equal(cover.cap, 0);
  assert.equal(lead.pose, ANIM.capture);
  assert.ok(Math.abs(lead.cap - 15 / HZ) < 1e-6);
  assert.deepEqual(s.drain().events.filter(e => e.type === 'capture-start').map(e => e.id), [lead.id]);
});

test('opposite bells have separate progress', t => {
  const y = yard([], { repel: false, bell: [-3, 0, -6.6], watchBell: [3, 0, -6.6] });
  const s = new Simulation(RAPIER, D('timber', []), y);
  t.after(() => s.free());
  const west = place(s, 0), east = place(s, 0, y.watchBell);
  place(s, Math.PI, y.watchBell);
  s.step();
  assert.equal(west.cap, 1 / HZ);
  assert.equal(east.cap, 2 / HZ);
});

test('saving The Long Siege mid-capture keeps one shared hold without another arrival alert', t => {
  const s = battle(true);
  t.after(() => s.free());
  place(s, 0);
  place(s, Math.PI);
  for (let i = 0; i < 255; i++) s.step();
  const save = readLong(JSON.parse(JSON.stringify({ village: s.realm!.save(), blueprint: { ...s.bp, ...s.survey() } })));
  const resumed = new Simulation(RAPIER, save.blueprint, longScenario(save.village));
  t.after(() => resumed.free());
  for (let i = 0; i < 45; i++) resumed.step();
  assert.equal(resumed.result?.tick, 45);
  assert.match(resumed.result!.reason, /captured the bell/);
  assert.ok(!resumed.drain().events.some(e => e.type === 'capture-start'));
});
