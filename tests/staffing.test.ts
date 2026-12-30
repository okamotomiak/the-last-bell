import assert from 'node:assert/strict';
import test from 'node:test';
import { assignWork, type Trade, type Worker, type Workplace } from '../src/sim/staffing.ts';

const worker = (id: string, options: Partial<Worker> = {}): Worker => ({ id, x: 0, z: 0, ...options });
const site = (kind: Trade, options: Partial<Workplace> = {}): Workplace =>
  ({ id: kind + '-1', kind, x: 0, z: 0, limit: 1, need: 1, ...options });

test('Auto staffs open workplaces up to their limits, including when workers outnumber jobs', () => {
  const workers = [worker('a'), worker('b'), worker('c'), worker('d')];
  const places = [site('farm', { limit: 2 }), site('lumber'), site('study', { need: 0 }), site('healer', { limit: 0 })];
  assert.deepEqual([...assignWork(workers, places).values()].sort(), ['farm-1', 'farm-1', 'lumber-1']);
  assert.equal(assignWork([], places).size, 0);
  assert.equal(assignWork(workers, []).size, 0);
});

test('Auto spreads workers across trades but moves spare hands to a shortage', () => {
  const workers = [worker('a'), worker('b')], farm = site('farm', { limit: 2 }), quarry = site('quarry', { x: 12 });
  const initial = assignWork(workers, [farm, quarry]);
  assert.deepEqual([...initial.values()].sort(), ['farm-1', 'quarry-1']);
  const assigned = workers.map(w => ({ ...w, site: initial.get(w.id) }));
  assert.deepEqual([...assignWork(assigned, [{ ...farm, need: 3 }, quarry]).values()], ['farm-1', 'farm-1']);
  assert.deepEqual(assignWork(assigned, [farm, quarry]), initial);
});

test('Prefer overrides an existing job or skill, falls back when unavailable, and Auto clears the preference', () => {
  const w = worker('a', { priority: { lumber: 'prefer' }, site: 'study-1', skill: { study: 3 } });
  const study = site('study', { need: 3 }), lumber = site('lumber', { z: 24 });
  assert.equal(assignWork([w], [study, lumber]).get('a'), 'lumber-1');
  assert.equal(assignWork([w], [study, { ...lumber, need: 0 }]).get('a'), 'study-1');
  assert.equal(assignWork([w], [study, { ...lumber, limit: 0 }]).get('a'), 'study-1');
  assert.equal(assignWork([{ ...w, priority: { lumber: 'auto' } }], [study, lumber]).get('a'), 'study-1');
});

test('Never rules out even urgent work at every building of the trade', () => {
  const w = worker('a', { priority: { healer: 'never' }, site: 'healer-1', skill: { healer: 3 } });
  const healers = [site('healer', { need: 3 }), site('healer', { id: 'healer-2', need: 3 })];
  assert.equal(assignWork([w], healers).size, 0);
  assert.equal(assignWork([w], [...healers, site('lumber')]).get('a'), 'lumber-1');
  assert.equal(assignWork([w, worker('b')], healers.slice(0, 1)).get('b'), 'healer-1');
});

test('A flexible worker leaves a job for the only villager who needs it', () => {
  const a = worker('a', { priority: { lumber: 'prefer', farm: 'never' } });
  const b = worker('b', { priority: { farm: 'prefer', lumber: 'never' } });
  const c = worker('c', { priority: { farm: 'never', quarry: 'never' } });
  const jobs = [site('lumber'), site('farm'), site('quarry')];
  const result = assignWork([a, b, c], jobs);
  assert.equal(result.size, 3);
  assert.equal(result.get('c'), 'lumber-1');
  assert.equal(result.get('b'), 'farm-1');
  assert.equal(result.get('a'), 'quarry-1');
});

test('Experienced workers favor their trade and otherwise walk to the closest open site', () => {
  const left = site('lumber', { x: -5 }), right = site('quarry', { x: 5 });
  const a = worker('a', { x: 5 }), b = worker('b', { x: -5 });
  assert.deepEqual(assignWork([a, b], [left, right]), new Map([['a', right.id], ['b', left.id]]));
  const skilled = [{ ...a, skill: { lumber: 2 } }, { ...b, skill: { quarry: 2 } }];
  assert.deepEqual(assignWork(skilled, [left, right]), new Map([['a', left.id], ['b', right.id]]));
});

test('One rank of skill keeps the current worker in place, but a master can relieve a beginner', () => {
  const farm = site('farm'), beginner = worker('b', { site: farm.id });
  const farmer = (rank: number) => worker('a', { x: 17, skill: { farm: rank } });
  assert.equal(assignWork([beginner, farmer(1)], [farm]).get('b'), farm.id);
  assert.equal(assignWork([beginner, farmer(3)], [farm]).get('a'), farm.id);
});

test('Multiple preferences follow demand and return to other work once a study ends', () => {
  const w = worker('a', { priority: { study: 'prefer', farm: 'prefer' }, site: 'farm-1' });
  const farm = site('farm'), study = site('study', { need: 3 }), healer = site('healer', { need: 3 });
  assert.equal(assignWork([w], [farm, study, healer]).get('a'), study.id);
  assert.equal(assignWork([{ ...w, site: study.id }], [farm, { ...study, need: 0 }, healer]).get('a'), farm.id);
});

test('Stable ties survive changing input order and workers passing one another while hauling', () => {
  const crew = [worker('a'), worker('b'), worker('c')];
  const sites = [site('lumber', { x: -12 }), site('lumber', { id: 'lumber-2', x: 12 })];
  const original = assignWork(crew, sites);
  assert.deepEqual(assignWork([...crew].reverse(), [...sites].reverse()), original);
  assert.deepEqual(crew.map(w => w.id), ['a', 'b', 'c']);
  const hauling = crew.map(w => ({ ...w, site: original.get(w.id), x: original.get(w.id) === 'lumber-1' ? 12 : -12 }));
  assert.deepEqual(assignWork(hauling, sites), original);
});
