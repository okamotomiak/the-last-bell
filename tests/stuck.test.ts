// The stuck detector itself, on people who are stuck and on people who are fine, and one small test for every way of getting stuck that was found with it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { stage, D, type Man } from './reinforce.lab.ts';
import { watch, tell } from './stuck.lab.ts';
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
