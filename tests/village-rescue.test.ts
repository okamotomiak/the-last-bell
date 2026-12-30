import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Simulation } from '../src/sim/sim.ts';
import { ANIM, HZ } from '../src/sim/tune.ts';
import { longScenario, newVillage, readLong } from '../src/sim/village.ts';
import { RAPIER } from './lab.ts';

function yard(t: TestContext) {
  const { blueprint, village } = newVillage('normal', 5);
  village.grow = 1000;
  const s = new Simulation(RAPIER, blueprint, longScenario(village));
  t.after(() => s.free());
  run(s, HZ);
  return { s, r: s.realm!, guard: s.units.find('guard-1')! };
}
function run(s: Simulation, ticks: number) { for (let i = 0; i < ticks; i++) s.step(); }
const aid = (s: Simulation) => s.drains().flatMap(o => o.events).filter(e => e.observed.includes('gave first aid'));

test('a villager reaches the wounded, escorts them to shelter, gives one dressing and returns them to their post', t => {
  const { s, r, guard } = yard(t), post = [...guard.home];
  guard.hp = 1;
  const helper = r.villagers[0];
  s.command({ type: 'priority', id: helper.id, job: 'rescue', value: 'prefer' });
  assert.ok(r.rescue.helping(helper));
  let walked = 0, escorted = 0, bandaged = 0;
  for (let i = 0; i < 18 * HZ; i++) {
    const x = guard.x, z = guard.z;
    s.step();
    assert.ok(Math.hypot(guard.x - x, guard.z - z) < .2, 'the patient must walk on the ground');
    if (guard.reason === 'Going for first aid') {
      assert.ok(Math.hypot(helper.x - guard.x, helper.z - guard.z) < 1.7);
      walked++;
      if (helper.pose === ANIM.escort) escorted++;
    }
    if (helper.reason.startsWith('Bandaging')) {
      assert.ok(Math.hypot(helper.x - guard.x, helper.z - guard.z) < 1.1);
      assert.ok(Math.hypot(guard.x - post[0], guard.z - post[2]) > 3);
      assert.equal(helper.pose, ANIM.bandage);
      assert.equal(helper.poseT, bandaged / (2 * HZ));
      if (bandaged > 0) {
        assert.equal(guard.pose, ANIM.patient);
        assert.ok(Math.abs(guard.poseT - helper.poseT) < .01);
      }
      bandaged++;
    }
  }
  assert.ok(walked > HZ && escorted > HZ && bandaged > HZ);
  assert.deepEqual(aid(s).map(e => [e.id, e.other]), [[helper.id, guard.id]]);
  assert.ok(guard.hp >= 2 && guard.hp < 2.5);
  assert.ok(!r.rescue.busy(guard) && !r.rescue.busy(helper));
  assert.deepEqual(guard.home, post);
  assert.ok(Math.hypot(guard.x - post[0], guard.z - post[2]) < .65);
  assert.ok(r.s.folk![helper.id].history.some(e => e.kind === 'helped'));
});

test('first aid respects work boundaries and Never, and a wounded villager remembers the rescue', t => {
  const { s, r } = yard(t), patient = r.villagers[1];
  patient.hp = 1;
  s.command({ type: 'area', area: { x0: -12, x1: -6, z0: -12, z1: -6 } });
  run(s, HZ);
  assert.ok(!r.rescue.busy(patient));
  for (const u of r.villagers) s.command({ type: 'priority', id: u.id, job: 'rescue', value: 'never' });
  s.command({ type: 'area', area: null });
  run(s, HZ);
  assert.ok(!r.rescue.busy(patient));
  const helper = r.villagers[0];
  s.command({ type: 'priority', id: helper.id, job: 'rescue', value: 'auto' });
  assert.ok(r.rescue.helping(helper));
  run(s, 18 * HZ);
  assert.deepEqual(aid(s).map(e => e.id), [helper.id]);
  assert.ok(r.s.folk![patient.id].history.some(e => e.kind === 'rescued'));
});

test('a direct move order overrides an escort, and a live attack suspends first aid', t => {
  const { s, r, guard } = yard(t);
  guard.hp = 1;
  run(s, HZ);
  assert.ok(r.rescue.busy(guard));
  s.command({ type: 'move', ids: [guard.id], x: 4, y: 0, z: -3 });
  run(s, 12);
  assert.ok(!r.rescue.busy(guard));
  assert.ok(guard.home[0] > 3);
  s.units.recruit('footman', 0, 25);
  run(s, 6 * HZ);
  assert.ok(!r.rescue.busy(guard));
  assert.ok(Math.hypot(guard.x - guard.home[0], guard.z - guard.home[2]) < .65);
  assert.equal(aid(s).length, 0);
});

test('a fatal hit ends the rescue and never revives the victim', t => {
  const { s, r, guard } = yard(t);
  guard.hp = 1;
  run(s, HZ);
  const helper = r.villagers.find(u => r.rescue.helping(u))!;
  assert.ok(helper);
  s.units.hurt(guard, 99, 'ground', 'Crushed');
  run(s, 3 * HZ);
  assert.equal(guard.state, 'down');
  assert.ok(!r.rescue.busy(helper) && !r.rescue.busy(guard));
  assert.equal(aid(s).length, 0);
});

test('a guard ordered to stay gets one dressing in place and can be helped again after a new hit', t => {
  const { s, r, guard } = yard(t);
  s.command({ type: 'stay', ids: [guard.id], hold: true });
  const post = guard.home;
  guard.hp = 1;
  run(s, 5 * HZ);
  assert.equal(aid(s).length, 1);
  assert.ok(!r.rescue.busy(guard));
  assert.ok(guard.hp < guard.maxHp / 2);
  assert.ok(Math.hypot(guard.x - post[0], guard.z - post[2]) < .4);
  guard.hp -= 1;
  run(s, HZ);
  assert.ok(r.rescue.busy(guard));
  s.command({ type: 'alarm', mode: 'shelter' });
  assert.ok(!r.rescue.busy(guard));
  assert.equal(aid(s).length, 0);
});

test('a dressing and a Stay order survive a reload, and only a fresh hit warrants another visit', t => {
  const { s, r, guard } = yard(t);
  s.command({ type: 'stay', ids: [guard.id], hold: true });
  guard.hp = 1;
  run(s, 5 * HZ);
  assert.equal(aid(s).length, 1);
  const raw = { village: r.save(), blueprint: { ...s.bp, ...s.survey() } };
  const saved = readLong(JSON.parse(JSON.stringify(raw)));
  const resumed = new Simulation(RAPIER, saved.blueprint, longScenario(saved.village));
  t.after(() => resumed.free());
  const g = resumed.units.find(guard.id)!, post = g.home;
  for (let tick = 0; tick < 5 * HZ; tick++) {
    resumed.step();
    assert.ok(!resumed.realm!.rescue.busy(g));
  }
  assert.ok(g.hp < g.maxHp / 2);
  assert.equal(aid(resumed).length, 0);
  // Even a hit smaller than the intervening passive recovery counts.
  resumed.units.hurt(g, .05, 'ground', 'Bruised');
  for (let tick = 0; tick < 5 * HZ; tick++) {
    resumed.step();
    assert.ok(Math.hypot(g.x - post[0], g.z - post[2]) < .4);
  }
  assert.equal(aid(resumed).length, 1);
  assert.equal(resumed.realm!.s.treated?.[g.id], undefined);
  resumed.command({ type: 'stance', stance: 'hold' });
  assert.ok(!resumed.realm!.save().aidPosts?.includes(g.id));
});

test('first aid saves tolerate rounded HP and discard invalid, dead and missing patients', () => {
  const raw = newVillage('normal', 5);
  const units = raw.blueprint.units!;
  units.find(u => u.id === 'guard-1')!.hp = 2.04;
  units.find(u => u.id === 'villager-1')!.hp = 0;
  units.find(u => u.id === 'villager-2')!.hp = 1;
  raw.village.treated = { 'guard-1': 2.044, 'guard-2': 1, 'villager-1': 1, 'villager-2': 1.5, 'villager-3': NaN };
  raw.village.aidPosts = ['guard-1', 'guard-2', 'villager-1', 'guard-1'];
  const { village } = readLong(raw);
  assert.deepEqual(village.treated, { 'guard-1': 2.04 });
  assert.deepEqual(village.aidPosts, ['guard-1']);
});
