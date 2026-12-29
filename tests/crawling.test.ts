import test from 'node:test';
import assert from 'node:assert/strict';
import { raidPaths } from '../src/sim/raidPaths.ts';
import { Simulation, RAPIER, D, yard } from './people.lab.ts';
import { stage } from './reinforce.lab.ts';

function gate(height = 1.25, trap?: 'caltrops' | 'snare', objective = true) {
  const g = stage(trap ? D('timber', [[trap, 0, 0]]) : null, [], { objective, terrain: [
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

for (const kind of ['axeman', 'orc'] as const) {
  test(`an ${kind} cuts the beam down instead of crawling below it`, t => {
    const g = gate(); t.after(g.free); const u = g.us.recruit(kind, 0, 5); let crawled = false; g.beam.rb.setBodyType(g.s.R.RigidBodyType.Fixed, true);
    g.step(3000, () => { crawled ||= !!u.crawl; return g.beam.gone || g.beam.wear >= 1 || u.z < -2; });
    assert.ok(!crawled, 'he never got down'); assert.ok(g.beam.gone || g.beam.wear > .5, `wear ${g.beam.wear.toFixed(2)}, ${u.mem.job} ${u.reason}, z ${u.z.toFixed(2)}\n${g.told()}`);
  });
  test(`an ${kind} crawls below what no axe can cut`, t => {
    const g = stage(null, [], { terrain: [{ c: [-6, 2, 0], h: [4.7, 2, .45] }, { c: [6, 2, 0], h: [4.7, 2, .45] }] }); t.after(g.free);
    g.s.make('stone-1', null, 'stone', [2.58, .5, .7], [0, 1.25, 0], [0, 0, 0, 1], false, { mass: 900, type: 'stone' }).rb.setBodyType(g.s.R.RigidBodyType.Fixed, true);
    const u = g.us.recruit(kind, 0, 5); let crawled = false; g.step(1200, () => { crawled ||= !!u.crawl; return u.z < -2; });
    assert.ok(crawled && u.z < -2, `${u.mem.job} ${u.reason}, z ${u.z.toFixed(2)}`);
  });
}
test('a footman beside an axeman still crawls', t => {
  const g = gate(); t.after(g.free); const a = g.us.recruit('axeman', .6, 5), f = g.us.recruit('footman', -.6, 5); let crawled = false;
  g.step(900, () => { crawled ||= !!f.crawl; assert.ok(!a.crawl); return f.z < -2; }); assert.ok(crawled, `${f.mem.job} ${f.reason}`);
});

test('brief dips of a hanging beam do not send a raider back to regroup', t => {
  const g = gate();
  t.after(g.free);
  const u = g.us.recruit('footman', 0, 7);
  g.step(60, () => u.mem.job === 'under');
  assert.equal(u.mem.job, 'under');
  for (const y of [.85, 1.25, .85, 1.25, .85]) {
    g.beam.rb.setTranslation({ x: 0, y, z: 0 }, true);
    g.step(24);
    assert.equal(!!g.us.war.passages[0].length, y > 1);
    assert.equal(u.mem.job, 'under');
    assert.ok(!u.crawl);
  }
  g.beam.rb.setTranslation({ x: 0, y: 1.25, z: 0 }, true);
  g.step(650, () => u.z < -2);
  assert.ok(u.z < -2 && !u.crawl, g.told());
});

test('a raider gives up a crawl route if the gap stays closed', t => {
  const g = gate();
  t.after(g.free);
  const u = g.us.recruit('footman', 0, 6);
  g.step(60, () => u.mem.job === 'under');
  assert.equal(u.mem.job, 'under');
  g.beam.rb.setTranslation({ x: 0, y: .85, z: 0 }, true);
  g.step(90);
  assert.notEqual(u.mem.job, 'under');
  assert.ok(!u.crawl && u.z > 0);
});

test('a crowd queues for low passages without surging back and forth', t => {
  // Keep the test running after the first few men reach the bell.
  const g = gate(1.25, undefined, false);
  t.after(g.free);
  const men = Array.from({ length: 13 }, (_, i) => g.us.recruit('footman', (i % 5 - 2) * .82, 4 + Math.floor(i / 5) * 1.2));
  const closest = men.map(u => u.z);
  let parallel = false;
  g.step(2400, () => {
    if (men.filter(u => u.crawl && Math.abs(u.z) < 1).length > 1) parallel = true;
    men.forEach((u, i) => {
      if (u.z < 0) return;
      closest[i] = Math.min(closest[i], u.z);
      assert.ok(u.z - closest[i] < .75, u.id + ' doubled back at ' + g.s.tick);
    });
    return men.every(u => u.z < -2);
  });
  assert.ok(parallel);
  assert.ok(men.every(u => u.z < -2 && !u.crawl), g.told());
});
