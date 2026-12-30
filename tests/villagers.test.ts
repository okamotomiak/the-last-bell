import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { Simulation } from '../src/sim/sim.ts';
import { HZ } from '../src/sim/tune.ts';
import { SPEC } from '../src/sim/model.ts';
import { BASE, newVillage, longScenario, readLong, SITE } from '../src/sim/village.ts';
import { levelOf, paceOf, practise, remember, villager, RESERVE, MEMORIES, TRAINING } from '../src/sim/villagers.ts';
import type { Trade } from '../src/sim/staffing.ts';

type Setup = ReturnType<typeof newVillage>;
const add = (save: Setup, kind: Trade | 'barracks', x: number, z: number) => {
  const id = kind + '-1';
  save.village.sites[id] = { done: 1, want: SITE[kind].hands };
  save.blueprint.pieces.push({ id, kind, x, y: SPEC[kind].size[1] / 2, z, yaw: 0 });
};
function start(edit?: (save: Setup) => void) {
  const save = newVillage('normal', 5);
  save.village.next = save.village.grow = 999;
  edit?.(save);
  return new Simulation(RAPIER, save.blueprint, longScenario(save.village));
}
function reload(s: Simulation) {
  const raw = { village: s.realm!.save(), blueprint: { ...s.bp, ...s.survey() } };
  const save = readLong(JSON.parse(JSON.stringify(raw)));
  s.free();
  return new Simulation(RAPIER, save.blueprint, longScenario(save.village));
}
const run = (s: Simulation, secs = 1) => {
  for (let i = 0; i < HZ * secs; i++) s.step();
};
const ledger = (s: Simulation) => s.realm!.report(true)!.ledger;

test('work follows shortages and moves away from full stores, an idle workshop and a closed site', t => {
  const s = start(n => {
    add(n, 'farm', -9, -3);
    add(n, 'quarry', 9, -3);
    add(n, 'study', -8, -9);
    n.village.stock.food = 0;
  });
  t.after(() => s.free());
  run(s);
  const hands = () => ledger(s).hands;
  assert.equal(hands()['farm-1'], 2);
  assert.equal(hands()['quarry-1'], 1);
  assert.equal(hands()['lumber-1'], 1);
  assert.equal(hands()['study-1'], 0);
  assert.match(ledger(s).pausedSites['study-1'], /research/);
  s.realm!.s.stock.food = s.realm!.cap;
  run(s);
  assert.equal(hands()['farm-1'], 0);
  assert.equal(ledger(s).pausedSites['farm-1'], 'Stores full');
  assert.equal(hands()['lumber-1'], 2);
  s.command({ type: 'study', id: 'masonry' });
  assert.equal(hands()['study-1'], 2);
  s.command({ type: 'hands', id: 'study-1', want: 0 });
  assert.equal(hands()['study-1'], 0);
  assert.equal(hands()['quarry-1'], 2);
  s.command({ type: 'hands', id: 'study-1', want: 9 });
  assert.equal(hands()['study-1'], 2);
  s.command({ type: 'study', id: null });
  assert.equal(hands()['study-1'], 0);
});

test('paused work orders, reset, and the drawn area survive worker reports and save loading', () => {
  let s = start(n => add(n, 'farm', -9, -3));
  run(s);
  const id = 'villager-1';
  const zone = { x0: -12, x1: -5, z0: -6, z1: 1 };
  s.command({ type: 'priority', id, job: 'lumber', value: 'prefer' });
  s.command({ type: 'priority', id, job: 'farm', value: 'never' });
  assert.equal(s.units.find(id)!.mem.site, 'lumber-1');
  s.command({ type: 'area', area: zone });
  assert.equal(ledger(s).hands['lumber-1'], 0);
  assert.match(ledger(s).pausedSites['lumber-1'], /work area/);
  assert.ok(!s.units.find(id)!.mem.site);
  s = reload(s);
  try {
    run(s);
    const r = ledger(s);
    assert.deepEqual(r.folk![id].priority, { farm: 'never', lumber: 'prefer' });
    assert.deepEqual(r.area, zone);
    assert.equal(r.hands['lumber-1'], 0);
    assert.equal(r.roster.find(u => u.id === id)!.job, undefined);
    s.command({ type: 'area', area: null });
    assert.equal(s.units.find(id)!.mem.site, 'lumber-1');
    s.command({ type: 'autoWork', id });
    assert.deepEqual(ledger(s).folk![id].priority, {});
    assert.equal(ledger(s).idle, 0);
  } finally { s.free(); }
});

test('an armful already lifted gets delivered once, even if the worker changes jobs', t => {
  const s = start();
  t.after(() => s.free());
  const r = s.realm!, initial = r.s.stock.wood;
  for (let i = 0; i < 25 * HZ && !r.villagers.some(u => u.mem.load); i++) s.step();
  const carrier = r.villagers.find(u => u.mem.load)!;
  assert.ok(carrier);
  const amount = r.villagers.reduce((n, u) => n + Number(u.mem.load ?? 0), 0);
  s.command({ type: 'hands', id: 'lumber-1', want: 0 });
  run(s, 14);
  assert.equal(r.s.stock.wood, initial + amount);
  assert.equal(ledger(s).idle, r.villagers.length);
});

test('skills are earned while working, bounded, and retained with personal preferences across military service', () => {
  let s = start(n => { add(n, 'barracks', -8, -3); n.village.sites['lumber-1'].want = 0; });
  run(s);
  for (const u of s.realm!.villagers) {
    assert.deepEqual(s.realm!.s.folk![u.id].experience, {});
    s.command({ type: 'priority', id: u.id, job: 'farm', value: 'prefer' });
    practise(s.realm!.s.folk![u.id], 'farm', 100, 0);
  }
  s.command({ type: 'train', id: 'barracks-1', kind: 'guard' });
  run(s, 22);
  const soldier = s.units.find('guard-2')!;
  assert.ok(soldier);
  const identity = soldier.b.nameId!;
  assert.ok(identity);
  const trait = s.realm!.s.folk![identity].trait;
  s = reload(s);
  try {
    s.command({ type: 'sell', id: 'guard-2' });
    const row = ledger(s).roster.find(u => u.key === identity)!;
    assert.notEqual(row.id, identity);
    const v = s.realm!.s.folk![identity];
    assert.equal(v.trait, trait);
    assert.equal(v.priority.farm, 'prefer');
    assert.equal(levelOf(v, 'farm'), 2);
    assert.deepEqual(v.history.slice(-2).map(m => m.kind), ['trained', 'returned']);
    practise(v, 'farm', 1e6, 1);
    assert.equal(v.experience.farm, TRAINING[2]);
    assert.equal(levelOf(v, 'farm'), 3);
  } finally { s.free(); }
});

test('the assigned woodcutters earn practice on site and the work bonus affects real production', () => {
  const s = start(n => { n.village.sites['lumber-1'].want = 1; });
  try {
    run(s, 5);
    const worker = s.realm!.villagers.find(u => u.mem.at === 'lumber-1')!;
    assert.ok(worker);
    const v = s.realm!.s.folk![worker.id];
    assert.ok(v.experience.lumber! > 0 && v.experience.lumber! < 5);
    assert.ok(s.realm!.villagers.filter(u => u !== worker).every(u => !s.realm!.s.folk![u.id].experience.lumber));
    const site = s.realm!.s.sites['lumber-1'];
    const before = site.waiting!;
    v.trait = 'diligent';
    v.experience.lumber = TRAINING[2];
    run(s);
    assert.ok(Math.abs(site.waiting! - before - SITE.lumber.rate * 1.17 / 2) < .001);
    assert.ok(ledger(s).income.wood > 0);
  } finally { s.free(); }
});

test('upkeep pays a normal repair only for spare hands, never spends reserves or ignores area and opt-outs', t => {
  const s = start(n => {
    n.village.wave = 2;
    n.village.sites['lumber-1'].want = 0;
    n.village.stock.wood = RESERVE.wood;
  });
  t.after(() => s.free());
  const r = s.realm!, b = s.body('house-1')!;
  b.wear = .4;
  run(s);
  assert.equal(r.s.stock.wood, RESERVE.wood);
  assert.deepEqual(r.s.repairs, {});
  r.s.stock.wood += 50;
  const cost = r.costToMend(b).wood!;
  s.command({ type: 'upkeep', on: false });
  run(s, 10);
  assert.equal(b.wear, .4);
  s.command({ type: 'upkeep', on: true });
  s.command({ type: 'area', area: { x0: 0, x1: 10, z0: -10, z1: 0 } });
  const wood = r.s.stock.wood;
  s.command({ type: 'mend', id: b.id });
  s.command({ type: 'mend', id: null });
  assert.equal(r.s.stock.wood, wood);
  assert.deepEqual(r.s.repairs, {});
  run(s, 10);
  assert.equal(b.wear, .4);
  s.command({ type: 'area', area: null });
  for (const u of r.villagers) s.command({ type: 'priority', id: u.id, job: 'repair', value: 'never' });
  s.command({ type: 'mend', id: b.id });
  assert.equal(r.s.stock.wood, wood);
  run(s, 10);
  assert.equal(b.wear, .4);
  s.command({ type: 'priority', id: 'villager-1', job: 'repair', value: 'prefer' });
  run(s, 18);
  assert.equal(b.wear, 0);
  assert.equal(r.s.stock.wood, RESERVE.wood + 50 - cost);
  assert.ok(r.s.folk!['villager-1'].history.some(e => e.kind === 'mended' && e.other === b.id));
});

test('a refugee waits for a free bed, respects Ask across reload and cannot be admitted twice', () => {
  let s = start(n => { n.village.wave = 1; n.village.refugees = 'ask'; });
  run(s);
  const skill = s.realm!.s.guest!;
  assert.ok(skill);
  s = reload(s);
  try {
    const r = s.realm!, before = r.people, food = r.s.stock.food;
    assert.equal(r.s.guest, skill);
    assert.equal(r.s.refugees, 'ask');
    s.command({ type: 'admit', accept: true });
    s.command({ type: 'admit', accept: true });
    run(s);
    assert.equal(r.people, before + 1);
    assert.equal(r.s.stock.food, food - BASE.grow);
    assert.equal(r.s.guest, undefined);
    const v = r.s.folk!['villager-5'];
    assert.equal(levelOf(v, skill), 1);
    assert.equal(v.history[0].kind, 'refugee');
  } finally { s.free(); }
});

test('a refugee cannot move in without a bed and Closed turns them away', t => {
  const s = start(n => {
    n.village.wave = 1;
    n.village.stock.food = RESERVE.food;
    n.blueprint.pieces = n.blueprint.pieces.filter(p => p.kind !== 'house');
  });
  t.after(() => s.free());
  const r = s.realm!;
  run(s);
  assert.ok(r.s.guest);
  r.s.stock.food = RESERVE.food + BASE.grow;
  run(s);
  assert.ok(r.s.guest);
  s.command({ type: 'refugees', mode: 'closed' });
  run(s);
  assert.equal(r.s.guest, undefined);
  assert.equal(r.people, 5);
});

test('automatic admission keeps the food reserve and invites just one visitor every third wave', t => {
  const s = start(n => {
    n.village.wave = 1;
    n.village.stock.food = RESERVE.food + BASE.grow - 1;
  });
  t.after(() => s.free());
  const r = s.realm!;
  run(s);
  assert.ok(r.s.guest);
  assert.equal(r.people, 5);
  r.s.stock.food++;
  run(s);
  assert.equal(r.people, 6);
  assert.equal(r.s.stock.food, RESERVE.food);
  assert.equal(r.s.guest, undefined);
  assert.equal(r.s.folk!['villager-5'].history[0].kind, 'refugee');
  r.s.stock.food += BASE.grow;
  for (const wave of [1, 2, 3]) {
    r.s.wave = wave;
    run(s);
    assert.equal(r.people, 6);
    assert.equal(r.s.guest, undefined);
  }
  r.s.wave = 4;
  run(s);
  assert.equal(r.people, 7);
  assert.equal(r.s.stock.food, RESERVE.food);
  assert.equal(r.s.folk!['villager-6'].history[0].kind, 'refugee');
});

test('Ask keeps the last bed open while waiting for an answer, then releases it on decline', t => {
  const s = start(n => {
    n.village.wave = 1;
    n.village.refugees = 'ask';
    n.village.grow = .5;
  });
  t.after(() => s.free());
  const r = s.realm!, food = r.s.stock.food;
  run(s, 11);
  assert.ok(r.s.guest);
  assert.equal(r.people, 6);
  assert.equal(r.s.stock.food, food - BASE.grow);
  s.command({ type: 'admit', accept: false });
  run(s, BASE.every);
  assert.equal(r.s.guest, undefined);
  assert.equal(r.people, 7);
  assert.equal(r.s.folk!['villager-6'].history[0].kind, 'joined');
});

test('manual shelter holds both active and queued training without losing the trainee or restarting', () => {
  let s = start(n => add(n, 'barracks', -8, -3));
  const site = () => s.realm!.s.sites['barracks-1'];
  s.command({ type: 'train', id: 'barracks-1', kind: 'archer' });
  s.command({ type: 'train', id: 'barracks-1', kind: 'guard' });
  for (let i = 0; i < HZ * 15 && !site().left; i++) s.step();
  const trainee = s.realm!.villagers.find(u => u.mem.arms)!.id;
  const remaining = site().left;
  assert.ok(remaining);
  s.command({ type: 'alarm', mode: 'shelter' });
  run(s, 3);
  s = reload(s);
  try {
    run(s, 8);
    assert.equal(site().left, remaining);
    assert.equal(s.units.find(trainee)!.mem.arms, 'barracks-1');
    assert.equal(site().queue!.length, 2);
    assert.ok(ledger(s).roster.every(r => r.job === 'hide'));
    s.command({ type: 'alarm', mode: 'auto' });
    run(s, 7);
    assert.equal(s.units.find('archer-1')!.b.nameId, trainee);
    assert.deepEqual(site().queue, ['guard']);
  } finally { s.free(); }
});

test('the chronicle keeps a fallen neighbour and identifies both people in a rescue after reload', () => {
  let s = start();
  run(s);
  const [helper, patient] = s.realm!.villagers;
  patient.hp = 1;
  s.realm!.rescueDone(helper, patient);
  s.units.hurt(patient, 99, 'ground', 'Crushed');
  run(s);
  s = reload(s);
  try {
    const L = ledger(s);
    assert.deepEqual(L.fallen, [patient.id]);
    assert.equal(L.folk![patient.id].history.at(-1)?.kind, 'fell');
    assert.ok(L.folk![patient.id].history.some(m => m.kind === 'rescued' && m.other === helper.id));
    assert.ok(L.folk![helper.id].history.some(m => m.kind === 'helped' && m.other === patient.id));
    assert.ok(!L.roster.find(r => r.id === patient.id));
  } finally { s.free(); }
});

test('old or malformed saves fall back to safe defaults and the book stays bounded', () => {
  const save = newVillage('normal', 11), v = save.village;
  const old = readLong(save);
  assert.equal(old.village.alarm, 'auto');
  assert.equal(old.village.upkeep, true);
  const p = villager(11, 'villager-1', 0);
  p.trait = 'curious';
  assert.equal(paceOf(p, 'study'), 1.05);
  assert.equal(paceOf(p, 'farm'), 1);
  for (let wave = 1; wave <= 20; wave++) remember(p, wave, 'mended');
  assert.equal(p.history.length, MEMORIES);
  assert.equal(p.history[0].kind, 'settled');
  v.folk = { 'villager-1': p, 'villager-999': p };
  v.area = { x0: -10, x1: -20, z0: 1, z1: 2 };
  p.experience = { farm: Infinity, quarry: -1, study: 500 };
  p.priority = { farm: 'never', healer: 'nonsense' as 'prefer' };
  const clean = readLong(save).village;
  assert.equal(clean.area, undefined);
  assert.deepEqual(clean.folk!['villager-1'].priority, { farm: 'never' });
  assert.deepEqual(clean.folk!['villager-1'].experience, { study: TRAINING[2] });
  assert.ok(!clean.folk!['villager-999']);
});
