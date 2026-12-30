import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { SPEC } from '../src/sim/model.ts';
import { Simulation } from '../src/sim/sim.ts';
import { ANIM, HZ } from '../src/sim/tune.ts';
import { newVillage, longScenario, readLong } from '../src/sim/village.ts';
import { VillageMilitia } from '../src/sim/villageMilitia.ts';
import { RAPIER } from './lab.ts';

function yard(t: TestContext, wall = false) {
  const { blueprint, village } = newVillage('normal', 5);
  village.grow = 1000;
  const land = longScenario(village);
  blueprint.units = blueprint.units.filter(u => u.kind === 'villager');
  if (wall) {
    blueprint.units = [{ ...blueprint.units[0], x: -.5, z: -5.65 }];
    land.terrain = [...land.terrain, { c: [0, 1, -5.65], h: [.07, 1, .7] }];
  }
  const s = new Simulation(RAPIER, blueprint, land);
  t.after(() => s.free());
  return s;
}
const run = (s: Simulation, ticks: number) => { for (let i = 0; i < ticks; i++) s.step(); };
const watch = (s: Simulation) => s.realm!.villagers.filter(u => s.realm!.militia.has(u));

test('Auto calls a small last line at the bell, then releases it to work', t => {
  const s = yard(t), r = s.realm!;
  run(s, HZ);
  assert.equal(watch(s).length, 0);
  const volunteer = s.units.find('villager-1')!;
  s.command({ type: 'priority', id: volunteer.id, job: 'militia', value: 'prefer' });
  const raider = s.units.recruit('footman', 0, -5.5);
  raider.b.rb.setBodyType(RAPIER.RigidBodyType.Fixed, true);
  const before = Math.hypot(volunteer.x - raider.x, volunteer.z - raider.z);
  run(s, 3 * HZ);
  assert.deepEqual(watch(s).map(u => u.id), [volunteer.id]);
  assert.ok(before > 1.2 && Math.hypot(volunteer.x - raider.x, volunteer.z - raider.z) < 1.2);
  assert.equal(volunteer.pose, ANIM.strike);
  assert.ok(Number(volunteer.mem.blows) > 0, 'the tool swing reaches its contact frame');
  assert.ok(r.villagers.some(u => u.mem.hidden));
  assert.ok(raider.cap > 2.9, 'a villager cannot block capture by standing in the ring');
  assert.equal(r.s.folk![volunteer.id].history.filter(h => h.kind === 'militia').length, 1);
  s.units.hurt(raider, 99, 'ground', 'Test');
  run(s, 6 * HZ);
  assert.equal(watch(s).length, 0);
  assert.ok(!volunteer.mem.hidden && volunteer.state !== 'fight');
  assert.equal(r.people, 4);
});

test('Rally calls people out of cover, respects Never, and Shelter sends them back', t => {
  const s = yard(t), r = s.realm!;
  const outside = s.units.recruit('footman', 0, -1.9);
  outside.b.rb.setBodyType(RAPIER.RigidBodyType.Fixed, true);
  run(s, 4 * HZ);
  assert.ok(r.hiding);
  assert.equal(watch(s).length, 0);
  const sheltered = r.villagers.find(u => u.mem.hidden)!;
  assert.ok(sheltered);
  const others = r.villagers.filter(u => u !== sheltered);
  s.command({ type: 'priority', id: others[0].id, job: 'militia', value: 'never' });
  others[1].hp = 1;
  s.command({ type: 'alarm', mode: 'rally' });
  run(s, HZ);
  assert.ok(r.militia.has(sheltered) && !sheltered.mem.hidden && sheltered.b.col.isEnabled());
  assert.ok(!r.militia.has(others[0]) && !r.militia.has(others[1]));
  assert.ok(watch(s).every(u => u.state !== 'fight'), 'nobody chases a raider into the field');
  s.units.hurt(sheltered, 1, outside.id, 'Test');
  run(s, HZ / 2);
  assert.ok(!r.militia.has(sheltered), 'a wounded volunteer withdraws');
  s.command({ type: 'alarm', mode: 'shelter' });
  run(s, 4 * HZ);
  assert.equal(watch(s).length, 0);
  assert.ok(sheltered.mem.hidden);
});

test('a sheltered bucket crew can rally after the fire goes out, even during a raid', t => {
  const s = yard(t), r = s.realm!, house = s.body('house-1')!;
  run(s, HZ);
  house.fire = .25;
  run(s, HZ / 2);
  const crew = r.villagers.filter(u => u.mem.pail);
  assert.ok(crew.length > 0);
  for (const u of r.villagers)
    s.command({ type: 'priority', id: u.id, job: 'militia', value: crew.includes(u) ? 'prefer' : 'never' });
  s.command({ type: 'alarm', mode: 'shelter' });
  house.fire = 0;
  run(s, 5 * HZ);
  assert.ok(crew.every(u => u.mem.hidden));
  const raider = s.units.recruit('footman', 0, -1.9);
  raider.b.rb.setBodyType(RAPIER.RigidBodyType.Fixed, true);
  run(s, HZ / 2);
  s.command({ type: 'alarm', mode: 'rally' });
  run(s, HZ);
  assert.ok(r.hiding, 'the raider keeps civilians under cover');
  assert.deepEqual(watch(s).map(u => u.id), crew.map(u => u.id));
  assert.ok(crew.every(u => !u.mem.hidden && !u.mem.pail && !u.mem.fire));
});

test('Rally preserves the identity of a recruit walking to the barracks across a reload', t => {
  const { village, blueprint } = newVillage('normal', 5);
  village.sites['lumber-1'].want = 0;
  village.sites['barracks-1'] = { done: 1, want: 0 };
  blueprint.pieces.push({ id: 'barracks-1', kind: 'barracks', x: 5, y: SPEC.barracks.size[1] / 2, z: -2.5, yaw: 0 });
  const s = new Simulation(RAPIER, blueprint, longScenario(village));
  t.after(() => s.free());
  run(s, HZ);
  s.command({ type: 'train', id: 'barracks-1', kind: 'archer' });
  run(s, HZ / 2);
  const recruit = s.realm!.villagers.find(u => u.mem.arms === 'barracks-1');
  assert.ok(recruit && !recruit.mem.hidden);
  s.command({ type: 'priority', id: recruit.id, job: 'militia', value: 'prefer' });
  s.command({ type: 'alarm', mode: 'rally' });
  const before = watch(s).map(u => u.id);
  assert.ok(before.length === 3 && !before.includes(recruit.id));
  const saved = readLong(JSON.parse(JSON.stringify({
    village: s.realm!.save(), blueprint: { ...s.bp, ...s.survey() },
  })));
  const resumed = new Simulation(RAPIER, saved.blueprint, longScenario(saved.village));
  t.after(() => resumed.free());
  assert.deepEqual(watch(resumed).map(u => u.id), before);
  run(resumed, HZ);
  assert.equal(resumed.units.find(recruit.id)!.mem.arms, 'barracks-1');
  assert.deepEqual(watch(resumed).map(u => u.id), before);
});

test('an intact wall stops a mattock even with an enemy a metre away', t => {
  const s = yard(t, true), worker = s.realm!.villagers[0];
  const enemy = s.units.recruit('footman', .5, -5.65);
  for (const u of [worker, enemy]) u.b.rb.setBodyType(RAPIER.RigidBodyType.Fixed, true);
  s.command({ type: 'alarm', mode: 'rally' });
  run(s, HZ * 2);
  assert.ok(s.realm!.militia.has(worker));
  assert.equal(s.shots.sees(s.units.at(worker), s.units.at(enemy)), false);
  assert.equal(worker.mem.swung, undefined);
  assert.equal(enemy.hp, enemy.maxHp);
});

test('a rally order and individual opt-outs survive saving, and can be changed while paused', t => {
  const s = yard(t);
  s.command({ type: 'priority', id: 'villager-1', job: 'militia', value: 'never' });
  s.command({ type: 'alarm', mode: 'rally' });
  const saved = readLong(JSON.parse(JSON.stringify({
    village: s.realm!.save(), blueprint: { ...s.bp, ...s.survey() },
  })));
  const resumed = new Simulation(RAPIER, saved.blueprint, longScenario(saved.village));
  t.after(() => resumed.free());
  assert.deepEqual(watch(resumed).map(u => u.id), ['villager-2', 'villager-3', 'villager-4']);
  resumed.command({ type: 'priority', id: 'villager-2', job: 'militia', value: 'never' });
  assert.deepEqual(watch(resumed).map(u => u.id), ['villager-3', 'villager-4']);
  resumed.command({ type: 'alarm', mode: 'auto' });
  assert.equal(watch(resumed).length, 0);
  assert.equal(resumed.tick, 0);
});

test('Brave gets the first call, an explicit volunteer comes first, and a full watch has a limit', t => {
  const s = yard(t), m = new VillageMilitia(), folk = s.realm!.villagers;
  s.units.recruit('footman', 0, -5.5);
  s.step();
  const [brave, willing] = folk;
  const calls: string[] = [];
  const ask = (volunteer: boolean) => m.update(s, 'auto', folk,
    u => volunteer && u === willing ? 'prefer' : 'auto', u => u === brave, u => calls.push(u.id));
  ask(false); ask(false);
  assert.deepEqual(calls, [brave.id]);
  ask(true);
  assert.ok(!m.has(brave) && m.has(willing));
  folk.push(s.units.enlist({ id: 'villager-5', kind: 'villager', x: 2.4, z: -2.4, y: 0, yaw: 0 }));
  ask(true);
  assert.equal(folk.filter(u => m.has(u)).length, 2);
  m.update(s, 'rally', folk, () => 'auto', () => false, () => {});
  assert.equal(folk.filter(u => m.has(u)).length, 3);
});
