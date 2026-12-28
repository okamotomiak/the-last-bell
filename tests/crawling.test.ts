import test from 'node:test';
import assert from 'node:assert/strict';
import { raidPaths } from '../src/sim/raidPaths.ts';
import { Simulation, RAPIER, D, yard } from './people.lab.ts';
import { stage } from './reinforce.lab.ts';

function gate(height = 1.25, trap?: 'caltrops' | 'snare') {
  const g = stage(trap ? D('timber', [[trap, 0, 0]]) : null, [], { terrain: [
    { c: [-6, 2, 0], h: [4.7, 2, .45] },
    { c: [6, 2, 0], h: [4.7, 2, .45] },
  ] });
  const beam = g.s.make('beam-1', null, 'board', [2.58, .22, .35], [0, height, 0], [0,0,0,1], false, { mass: 75, type: 'beam', spikes: 4 });
  beam.rb.setBodyType(g.s.R.RigidBodyType.Fixed, true);
  return { ...g, beam };
}

test('a footman crawls below hanging spikes and stands up beyond them', t => {
  const g = gate();
  t.after(g.free);
  const u = g.us.recruit('footman', 0, 6);
  g.step(500, () => Math.abs(u.z) < .1);
  assert.ok(u.crawl && u.y < .4);
  assert.ok(Math.abs(g.us.feet(u)) < .04);
  assert.equal(u.hp, u.maxHp);
  g.step(320, () => u.z < -3);
  assert.ok(!u.crawl && u.z < -3 && u.y > .8);
});

test('a beam that falls during a crawl can still hurt the raider', t => {
  const g = gate();
  t.after(g.free);
  const u = g.us.recruit('footman', 0, 6);
  g.step(500, () => Math.abs(u.z) < .1);
  assert.ok(u.crawl);
  g.beam.rb.setBodyType(g.s.R.RigidBodyType.Dynamic, true);
  g.step(55);
  assert.ok(u.hp < u.maxHp, g.told());
});

test('the tips of the spikes and the width of the body count', t => {
  const g = gate(1.03);
  t.after(g.free);
  g.step(24);
  assert.ok(g.us.war.passages[0].length);
  assert.equal(g.us.war.passages[1].length, 0);
  g.beam.rb.setTranslation({x:0, y:.9, z:0},true);
  g.step(24);
  assert.equal(g.us.war.passages[0].length, 0);
  const u = g.us.recruit('footman', 0, 5);
  g.step(450, () => u.crawl || u.z < 0);
  assert.ok(!u.crawl && u.z > 0);
});

test('a group can get through an opening in succession', t => {
  const g = gate();
  t.after(g.free);
  const men = [-1, 0, 1].map(x => g.us.recruit('footman', x, 5));
  g.step(1150, () => men.every(u => u.z < -2));
  assert.ok(men.every(u => u.z < -2 && !u.crawl), g.told());
});

test('the route preview follows a crawl, stops at a closed gap and switches back to walking', t => {
  const g = gate();
  t.after(g.free);
  g.step(24);
  const routes = raidPaths(g.s);
  assert.equal(routes.length, 3);
  for (const path of routes) {
    assert.ok(path.crawl && !path.blocked && path.points.at(-1)![2] < -4);
    assert.ok(path.points.every(p => p[1] < .2));
  }
  g.beam.rb.setTranslation({ x: 0, y: .85, z: 0 }, true);
  g.step(24);
  assert.ok(raidPaths(g.s).every(p => p.blocked && !p.crawl && p.points.at(-1)![2] > 0));
  g.beam.rb.setTranslation({ x: 0, y: 2.7, z: 0 }, true);
  g.step(24);
  assert.ok(raidPaths(g.s).every(p => !p.blocked && !p.crawl));
  const u = g.us.recruit('footman', 0, 5);
  g.step(420, () => u.crawl || u.z < -2);
  assert.ok(!u.crawl && u.z < -2);
});

test('build preview paths start on the scheduled flank and go around a post', t => {
  const s = new Simulation(RAPIER, D('timber', [['post', 0, 0]]), yard([{ t: 0, count: 3, from: 'right' }]));
  t.after(() => s.free());
  s.step();
  s.step();
  const paths = raidPaths(s);
  assert.equal(paths.length, 3);
  for (const { points, blocked } of paths) {
    assert.ok(!blocked && points[0][0] > 0);
    assert.ok(points.every(([x, , z]) => Math.hypot(x, z) > .4));
  }
});

test('crawling across caltrops still triggers the ground trap', t => {
  const g = gate(1.25, 'caltrops');
  t.after(g.free);
  const u = g.us.recruit('footman', 0, 5);
  g.step(500, () => u.hp < u.maxHp);
  assert.ok(u.crawl && u.hp < u.maxHp, g.told());
});

test('a snared raider stays low and finishes crawling after release', t => {
  const g = gate(1.25, 'snare');
  t.after(g.free);
  const u = g.us.recruit('footman', 0, 5);
  g.step(500, () => u.hold > 300);
  assert.ok(u.crawl && u.hold > 300, g.told());
  const z = u.z;
  g.step(300);
  assert.ok(u.crawl && Math.abs(u.z - z) < .05);
  g.step(500, () => u.z < -2);
  assert.ok(!u.crawl && u.z < -2, g.told());
});
