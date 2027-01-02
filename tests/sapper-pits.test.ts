// What was dug under goes down into the pit, and is not left standing on ground that is no longer there.
import assert from 'node:assert/strict';
import test from 'node:test';
import { D, stones } from './people.lab.ts';
import { stage } from './reinforce.lab.ts';
import { shoulders } from '../src/sim/layout.ts';
import type { Blueprint, V3 } from '../src/sim/model.ts';
import { PIT } from '../src/sim/sapping.ts';

const TALL = 1.4;
/** A log on a post, kept upright by two more that it lies against. `tied` lashes it to one of them. */
function trap(wide: number, tied: boolean) {
  const bp = D('timber', [], 'iron') as Blueprint, post = (id: string, x: number, z: number, cut: V3) => { bp.pieces.push({ id, kind: 'post', x, y: cut[1] / 2, z, yaw: 0, cut }); bp.fastenings.push({ id: 'foot-' + id, a: id, b: 'ground', kind: 'iron' }); };
  post('post-1', 0, 0, [wide, TALL, wide]); post('post-2', 2, .36, [.4, 2.4, .4]); post('post-3', 3.2, .36, [.4, 2.4, .4]);
  bp.pieces.push({ id: 'beam-1', kind: 'beam', x: 2, y: TALL + .152, z: 0, yaw: 0, cut: [4.6, .3, .3] });
  bp.fastenings.push({ id: 'swivel', a: 'beam-1', b: 'post-1', kind: 'iron', pivot: true, stops: { axes: [0, 180, 0] } }); if (tied) bp.fastenings.push({ id: 'tie', a: 'beam-1', b: 'post-2', kind: 'rope' });
  return bp;
}
/** The ground gives way at each of these places, and everything comes to rest. */
function undermined(bp: Blueprint, ...at: V3[]) {
  const g = stage(bp, [], { duration: 300 }), S = g.s; g.step(30);
  for (const [i, to] of at.entries()) { g.us.saps.list.push({ id: 'hole-' + i, at: [to[0], 0, to[2] + 5], to, long: 5, what: 'post-1', work: 600, open: 1, lit: 2, fill: 0, done: true, idle: 0, fell: S.tick + 1, by: 'sapper-1' }); g.step(60); }
  g.step(420); return { ...g, foot: (id: string, tall = TALL) => S.pos(S.body(id)!)[1] - tall / 2, upright: (id: string) => { const q = S.rotation(S.body(id)!); return 1 - 2 * (q[0] ** 2 + q[2] ** 2); } };
}
test('a heavy post that a log keeps upright goes down into the pit all the same', () => {
  const g = undermined(trap(.8, true), [0, 0, 0]); try { assert.ok(g.upright('post-1') > .9); assert.ok(g.foot('post-1') < -.5, `its foot is at ${g.foot('post-1')} m`); assert.ok(g.foot('post-1') > -PIT.deep - .05, 'through the bottom'); assert.ok(Math.abs(g.foot('post-2', 2.4)) < .05, 'so did the one beside the pit'); } finally { g.free(); }
});
test('a light post hangs from what is tied to firm ground', () => {
  const g = undermined(trap(.4, true), [0, 0, 0]); try { assert.ok(g.s.links.some(l => l.id === 'tie') && g.s.links.some(l => l.id === 'swivel')); assert.ok(!g.s.links.some(l => l.id === 'foot-post-1')); assert.ok(g.foot('post-1') > -.2 && g.foot('post-1') < -.01, `its foot is at ${g.foot('post-1')} m`); } finally { g.free(); }
});
test('the ground about one pit does not close the next', () => {
  const bp = D('timber', [], 'iron') as Blueprint; for (const [i, x] of [0, 3.2].entries()) { bp.pieces.push({ id: `post-${i + 1}`, kind: 'post', x, y: .5, z: 0, yaw: 0, cut: [.9, 1, .9] }); }
  const g = undermined(bp, [0, 0, 0], [3.2, 0, 0]); try { for (const id of ['post-1', 'post-2']) { const y = g.s.pos(g.s.body(id)!)[1]; assert.ok(y < .3 && y > .45 - PIT.deep - .05, `${id} lies at ${y} m`); } } finally { g.free(); }
});
test('beside water the ground is left as it is, and nothing falls out of the world', () => {
  const bp = trap(.8, true), g = stage(bp, [], { moats: [{ x0: -6, x1: 6, z0: -5, z1: -3 }] } as never), h = { id: 'hole-1', at: [0, 0, 5] as V3, to: [0, 0, 0] as V3, long: 5, what: 'post-1', work: 600, open: 1, lit: 2, fill: 0, done: true, idle: 0, fell: g.s.tick + 1, by: 'sapper-1' };
  try { g.us.saps.list.push(h); g.step(300); assert.ok(g.s.bodies.every(b => b.gone || g.s.pos(b)[1] > -2)); } finally { g.free(); }
});
/** One sapper, all alone, before as many walls of stone as there are places given. */
function walls(...z: number[]) { const g = stage(D('timber', z.flatMap(k => stones(3, k)), 'mortar') as Blueprint, [], { terrain: shoulders(3.3, 3, -8, 1.5), duration: 400 }), u = g.us.recruit('sapper', -1, 9); u.hp = u.maxHp = 60; return { ...g, u }; }
for (const apart of [2.5, 6]) test(`a sapper digs again at a second wall, ${apart} m behind the first`, () => {
  const g = walls(1, 1 - apart); try { assert.ok(!g.us.war.reach(g.u)); assert.ok(g.step(7200, () => g.us.war.reach(g.u)), g.told()); assert.ok(g.us.saps.list.length >= 2); } finally { g.free(); }
});
test('three walls take three tunnels, and with the way open he digs no more', () => {
  const g = walls(1.5, -1, -3.5); try { assert.ok(g.step(10800, () => g.us.war.reach(g.u)), g.told()); const n = g.us.saps.list.length; assert.equal(n, 3); g.step(1200); assert.equal(g.us.saps.list.length, n); } finally { g.free(); }
});
test('beside a cliff he comes out of his hole on the ground, and not on top of the rock', () => {
  const g = stage(D('timber', stones(3, 1), 'mortar') as Blueprint, [], { terrain: shoulders(3.3, 9, -8, 1.5), duration: 400 }), to: V3 = [-2.4, 0, 1.25], u = g.us.recruit('sapper', -2.4, 7); u.hp = u.maxHp = 60;
  const h = { id: 'hole-1', at: [-2.4, 0, 6.2] as V3, to, long: 4.95, what: 'stone-1', work: 0, open: -1, lit: -1, fill: 0, done: false, idle: g.s.tick }; g.us.saps.list.push(h); u.mem.hole = h.id; u.mem.set = g.s.tick;
  try { assert.ok(g.step(3000, () => u.mem.hidden), g.told()); assert.ok(g.step(3000, () => !u.mem.hidden), g.told()); assert.ok(g.us.feet(u) < .5, `he stands ${g.us.feet(u)} m up`); assert.ok(Math.abs(u.x) < 3.3); } finally { g.free(); }
});
