// What a mason does for a wall under attack: props what is being hit, and fills a hole with what has come down.
import assert from 'node:assert/strict';
import test from 'node:test';
import { D } from './people.lab.ts';
import { stage, type Man } from './reinforce.lab.ts';
import type { Blueprint } from '../src/sim/model.ts';
import type { Put } from './designs.ts';
import { shoulders } from '../src/sim/layout.ts';
import { axisQ } from '../src/sim/math.ts';
import type { V3 } from '../src/sim/model.ts';

/** A row of posts between two rocks, so that it closes the way. */
const shut = { terrain: shoulders(3.3, 1.5, -3, 1.5) };
const row = () => D('timber', Array.from({ length: 9 }, (_, i) => ['post', -3.2 + i * .775, 0]) as Put[], 'iron') as Blueprint;
const M: Man[] = [['mason', 0, -4]];
const TIMBER: V3 = [.2, 2.2, .2], DECK: V3 = [2.2, .14, .9], STONE: V3 = [.5, .45, .4];
/** Three posts are gone, and what is left of them lies inside. The raider stays where he is, unless he is let go. */
function hole(men: Man[], kind: 'log' | 'board' | 'stone', dims: V3, each = 1, pace = 0) {
  const g = stage(row(), men, shut), foe = g.us.recruit('footman', 0, 8); foe.hp = foe.maxHp = 60; foe.pace = pace; g.step(30);
  g.s.later(() => { let i = 0; for (const b of [...g.s.bodies]) if (!b.gone && b.kind === 'log' && !b.frame && Math.abs(g.s.pos(b)[0]) < .9) {
    g.s.remove(b); for (let j = 0; j < each; j++) g.s.make(b.id + 'ab'[j], b.id, kind, [...dims], [-1.5 + i * 1.1, .4, -1.8 - j * .8], kind === 'log' ? axisQ([0, 0, 1], Math.PI / 2) : [0, 0, 0, 1], false, { wear: .2 }).shifted = true; i++; } });
  g.step(40); return { ...g, foe, in: () => g.us.war.reach(foe) };
}

test('a mason props the posts that are being chopped, and it takes longer to get through', () => {
  const through = (men: Man[]) => { const g = stage(row(), men, shut); try { const a = g.us.recruit('axeman', 0, 6); a.hp = a.maxHp = 60; assert.ok(g.step(5000, () => g.us.war.reach(a)), g.told()); return { t: g.s.tick, braced: g.said(/braced/) }; } finally { g.free(); } };
  const alone = through([]), with_ = through([['mason', 0, -3]]); assert.equal(alone.braced, 0); assert.ok(with_.braced > 0); assert.ok(with_.t > alone.t * 1.25, `${with_.t} against ${alone.t}`);
  if (process.env.SHOW) console.log(with_, alone);
});
test('a prop counts once, and a blow takes a third less off what it holds', () => {
  const g = stage(row(), [['mason', 0, -3]], shut); try {
    const b = g.s.body('post-5')!, l = g.s.links.find(l => l.b === b || l.a === b)!, was = l.limit; g.s.later(() => g.s.damage(b, .05, 'axeman-9', 'Chopped')); assert.ok(g.step(1500, () => b.braced), g.told());
    assert.ok(Math.abs(l.limit / was - 1.5) < 1e-6); const w = b.wear; g.s.damage(b, .3, 'axeman-9', 'Chopped'); assert.ok(Math.abs(b.wear - w - .2) < 1e-6); g.step(1500); assert.ok(Math.abs(l.limit / was - 1.5) < 1e-6, 'propped twice');
  } finally { g.free(); }
});
test('he props what they are heading for before the first of them is there', () => {
  const g = stage(row(), [['mason', 0, -3]], shut); try { const a = g.us.recruit('axeman', 0, 16); a.hp = a.maxHp = 60; assert.ok(g.step(1500, () => g.s.bodies.some(b => b.braced) || a.z < 2), g.told()); assert.ok(a.z > 3, `he was at ${a.z.toFixed(1)} already`); assert.ok(g.s.bodies.filter(b => b.braced).every(b => Math.abs(g.s.pos(b)[0]) < 3)); } finally { g.free(); }
});
test('he does not prop a wall against somebody who only climbs over it', () => {
  for (const kind of ['zombear', 'ladder', 'harpy'] as const) { const g = stage(row(), [['mason', 0, -3]], shut); try { g.us.recruit(kind, 0, 16); g.step(420, () => { assert.ok(!/brac/i.test(g.us.home[0].reason), `${kind}: ${g.us.home[0].reason}`); return false; }); } finally { g.free(); } }
});
test('with nobody at the wall he props nothing', () => { const g = stage(row(), [['mason', 0, -3]], shut); try { g.step(900); assert.equal(g.said(/braced/), 0); assert.ok(g.s.bodies.every(b => !b.braced)); } finally { g.free(); } });
for (const [what, kind, dims, each] of [['posts', 'log', TIMBER, 1], ['decking', 'board', DECK, 1], ['stone', 'stone', STONE, 2]] as const) test(`a mason closes a hole with fallen ${what}`, () => {
  const a = hole([], kind, dims, each); try { assert.ok(a.in(), 'there is no hole'); a.step(1200); assert.ok(a.in(), 'it closed by itself'); } finally { a.free(); }
  const g = hole(M, kind, dims, each); try { assert.ok(g.in()); assert.ok(g.step(3500, () => !g.in()), g.told()); g.step(900); assert.ok(!g.in() && g.said(/filled the gap/) > 0, g.told()); assert.ok(g.s.bodies.every(b => !b.held)); } finally { g.free(); }
});
test('what he puts up is rubble to the castle: nothing is rebuilt for nothing', () => {
  const g = hole(M, 'log', TIMBER); try { assert.ok(g.step(3500, () => !g.in())); const s = g.s.survey(); assert.ok(!s.pieces.some(p => ['post-4', 'post-5', 'post-6'].includes(p.id)), s.pieces.map(p => p.id).join()); assert.equal(s.rubble.filter(r => r.from === 'post').length, 3); } finally { g.free(); }
});
test('raiders can chop it down again', () => {
  const g = hole(M, 'log', TIMBER); try { assert.ok(g.step(3500, () => !g.in())); const a = g.us.recruit('axeman', 0, 6); a.hp = a.maxHp = 60; assert.ok(g.step(4000, () => g.us.war.reach(a)), g.told()); } finally { g.free(); }
});
test('he does not go to the hole while somebody comes through it, nor shut his own people out', () => {
  const g = hole(M, 'log', TIMBER, 1, 1); try { const first = g.step(900, () => { const u = g.us.home[0]; return u.mem.job === 'plug' && Math.hypot(g.foe.x - u.x, g.foe.z - u.z) < 1.5; }); assert.ok(!first, g.told()); } finally { g.free(); }
  const h = hole([...M, ['guard', 0, 2.5]], 'log', TIMBER); try { h.step(900); assert.equal(h.said(/filled the gap/), 0); } finally { h.free(); }
});
test('hit on the way, he lets go of it', () => {
  const g = hole(M, 'log', TIMBER); try { const u = g.us.home[0]; assert.ok(g.step(1500, () => g.s.bodies.some(b => b.held))); g.us.hurt(u, 99, 'x', 'Test', 'arrow'); g.step(60); assert.ok(g.s.bodies.every(b => !b.held)); g.step(240); assert.ok(g.s.bodies.filter(b => !b.gone && /^post-[456]a$/.test(b.id)).every(b => g.s.pos(b)[1] < .6)); } finally { g.free(); }
});
test('the same yard plays the same twice', () => {
  const run = () => { const g = hole(M, 'stone', STONE, 2); try { g.step(1500); return JSON.stringify([g.log.map(e => [e.tick, e.observed]), g.us.home.map(u => [u.x, u.z])]); } finally { g.free(); } }; assert.equal(run(), run());
});
