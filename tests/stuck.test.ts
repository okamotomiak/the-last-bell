// The stuck detector itself, on people who are stuck and on people who are fine, and one small test for every way of getting stuck that was found with it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { stage, D, type Man } from './reinforce.lab.ts';
import { watch, tell } from './stuck.lab.ts';
import { cases, play } from './stuck-matrix.lab.ts';
import { HZ } from '../src/sim/tune.ts';
import type { Blueprint, Box, Scenario } from '../src/sim/model.ts';

type G = ReturnType<typeof stage>;
const PEN: Box[] = [{ c: [-1.2, 1.5, 6], h: [.4, 1.5, 1.6] }, { c: [1.2, 1.5, 6], h: [.4, 1.5, 1.6] }, { c: [0, 1.5, 4.8], h: [.8, 1.5, .4] }, { c: [0, 1.5, 7.2], h: [.8, 1.5, .4] }];
const ROCKS: Box[] = [{ c: [-7.3, 2, -2], h: [3.9, 2, .5] }, { c: [7.3, 2, -2], h: [3.9, 2, .5] }];
const observe = (men: Man[], o: Partial<Scenario>, secs: number, go?: (g: G, eye: ReturnType<typeof watch>) => void, plan: Blueprint | null = null) => { const g = stage(plan, men, { march: true, ...o }), eye = watch(g.s); try { go?.(g, eye); g.step(secs * HZ, () => { eye.see(); }); return { found: eye.report(), told: g.told() }; } finally { g.free(); } };

test('the detector finds a raider walled in on all sides, a soldier who never sets off, and one who paces', () => {
  const pit = observe([], { terrain: [...ROCKS, ...PEN] }, 32, g => { g.us.recruit('footman', 0, 6); });
  assert.ok(pit.found.some(f => f.type === 'footman' && f.what === 'stranded'), pit.told);
  const root = observe([['archer', 0, 0]], {}, 14, (g, eye) => { g.s.command({ type: 'move', ids: ['archer-1'], x: 0, y: 0, z: 8 }); eye.sent(['archer-1'], 0, 0, 8); g.us.home[0].hold = 1e6; });
  assert.deepEqual(root.found.map(f => f.what), ['still'], root.told);
  const g = stage(null, [['guard', 0, 0]], { march: true }), eye = watch(g.s); try {
    const u = g.us.home[0]; g.s.command({ type: 'move', ids: [u.id], x: 0, y: 0, z: 9 }); eye.sent([u.id], 0, 0, 9);
    g.step(24 * HZ, () => { u.hold = 2; const k = Math.floor(g.s.tick / 80) % 2 ? 1 : -1; u.b.rb.setLinvel({ x: k * 1.4, y: 0, z: 0 }, true); eye.see(); }); assert.ok(eye.report().some(f => f.what === 'pacing' || f.what === 'late'), eye.report().map(tell).join());
  } finally { g.free(); }
});
test('the detector leaves alone who arrives, holds a post, fights, or is kept out by a sealed castle', () => {
  const walk = observe([['archer', 0, 0], ['guard', 1, 0]], {}, 20, (g, eye) => { g.s.command({ type: 'move', ids: ['archer-1', 'guard-1'], x: 0, y: 0, z: 9 }); assert.deepEqual(eye.sent(['archer-1', 'guard-1'], 0, 0, 9), []); });
  assert.deepEqual(walk.found.map(tell), [], walk.told);
  const post = observe([['archer', 0, 0], ['guard', 1, 0]], {}, 20); assert.deepEqual(post.found.map(tell), [], post.told);
  const sealed = observe([], { terrain: [{ c: [0, 2, -2], h: [12, 2, .5] }] }, 30, g => { for (const x of [-2, 0, 2]) g.us.recruit('footman', x, 9); }); assert.deepEqual(sealed.found.map(tell), [], sealed.told);
  const fight = observe([['knight', 0, 0]], {}, 20, g => { g.us.recruit('troll', 0, 6); }); assert.deepEqual(fight.found.map(tell), [], fight.told);
});
/** One case of the matrix for every cause that was found, by name: `node --experimental-strip-types --no-warnings tests/stuck-matrix.lab.ts <family> only=<case> -v` plays it by hand. */
for (const [says, id] of [
  ['grapplers do not squeeze each other off a thin wall into the gap behind it, or climb out of it again', 'walls/double-5-0.8/stealthGrapplerx12/1'],
  ['a grappler sent somewhere is done when she gets there', 'orders/far-side/stealthGrapplerx1/1'],
  ['people who pass each other on a wall walk do not step over its edge', 'orders/up/masonx5/1'],
  ['a siege giant does not set off for a place too low for him', 'orders/under-deck/siegeGiantx1/2'],
  ['nobody takes up their route again on the far side of a wall', 'crowds/double-door/stealthGrappler+footman/1'],
  ['whoever is wedged between two low stones climbs over them', 'breaks/fall-early/footman/3'],
  ['whoever is caught in a slot between fallen stones climbs up on them', 'breaks/fall-double/zombie/3'],
  ['a ladder over a low wall with tall posts behind it leans on the posts, and stays up', 'walls/low-tall/ladderx1/1'],
  ['wargs do not jump on to a low wall with tall posts behind it', 'walls/low-tall/wargx12/2'],
  ['an undead bear goes right up to the post it is sent to', 'orders/up/zombearx1/1'],
  ['whoever stands on the lip of a trench still knows the ground they are on', 'walls/trench/stealthGrapplerx12/3'],
  ['a horse archer in a corner of the yard makes up their mind which way to ride round', 'orders/gate/mountedArcherx5/1'],
  ['whoever falls on top of a heap of rubble gets down from it', 'walls/single-8/zombearx12/1'],
]) test(says, () => {
  const [family, , , seed] = id.split('/'), c = cases(family, [+seed]).find(c => c.id === id); assert.ok(c, id); const r = play(c); assert.deepEqual(r.found.filter(f => f.what !== 'spent').map(tell), [], r.told);
});
test('whoever stands right up against a round tower is on the ground and not on its roof', () => {
  const c = cases('forts', [1]).find(c => c.id === 'forts/narrows/sapper/1/raid')!; let feet = NaN;
  play({ ...c, secs: 1 }, s => { feet = s.nav.height[s.nav.stand(2.7, -1.1, 0, true)]; }); assert.ok(feet < .5, `the map puts them ${feet} m up`);
});
