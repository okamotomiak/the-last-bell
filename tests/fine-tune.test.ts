// Changing a placed piece by hand while building: size, tilt, and what goes along with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { aabbHalf, cost, obb, parseBlueprint, sizeOf, surfaceAt, type Blueprint, type Piece, type Scenario } from '../src/sim/model.ts';
import { newSurvival, spend } from '../src/sim/survival.ts';
import { layout, type Put } from '../src/sim/layout.ts';
import { applyGhost } from '../src/game/editing.ts';
import { dialsOf, leaned, leans, rangeOf, resized, stepped, type Change } from '../src/game/fineTune.ts';

const sc: Scenario = { ...SCENARIOS.sandbox, terrain: [], impacts: [], groups: [], engines: [] };
const yard = (...puts: Put[]): Blueprint => layout('sandbox', sc.version, 1, puts, []);
const get = (b: Blueprint, id: string) => b.pieces.find(p => p.id === id)!;
const of = (b: Blueprint, kind: string) => b.pieces.filter(p => p.kind === kind);
const top = (p: Piece) => p.y + aabbHalf(obb(p))[1], foot = (p: Piece) => p.y - aabbHalf(obb(p))[1];
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 2e-3, `${a} is not ${b}`);
const go = (b: Blueprint, c: Change | null) => { assert.ok(c); assert.equal(c.error, null); return applyGhost(c.ghosts[0], sc)(b); };
const saved = (b: Blueprint) => assert.deepEqual(parseBlueprint(JSON.parse(JSON.stringify(b)), SCENARIOS).pieces, b.pieces);
const high = { axis: 1, sign: 1 } as const;

test('a post grows from its foot, costs more, and is an ordinary post again at a shop height', () => {
  const b = yard(['post', 0, 0]), id = b.pieces[0].id, was = b.pieces[0];
  assert.deepEqual(dialsOf(was, b).map(d => d.key), ['11']);
  const taller = go(b, resized(was, high, .8, b, sc)), p = get(taller, id);
  near(sizeOf(p)[1], 3.2); near(foot(p), foot(was)); assert.ok(cost(taller) > cost(b)); saved(taller);
  const shop = go(b, resized(was, high, 1.2, b, sc)); assert.equal(get(shop, id).postHeight, 3.6); assert.equal(get(shop, id).cut, undefined); saved(shop);
  const back = go(taller, resized(p, high, -.8, taller, sc)); assert.equal(get(back, id).cut, undefined); assert.equal(cost(back), cost(b));
});

test('a log is drawn out at either end, and the other end stays put', () => {
  const b = yard(['beam', 0, 0, 90]), p = b.pieces[0], dials = dialsOf(p, b);
  assert.deepEqual(dials.map(d => d.key).sort(), ['01', '0-1'].sort());
  for (const d of dials) {
    const other = dials.find(e => e !== d)!, n = go(b, resized(p, d, 1, b, sc)), q = n.pieces[0], end = dialsOf(q, n).find(e => e.key === other.key)!;
    near(sizeOf(q)[0], sizeOf(p)[0] + 1); end.at.forEach((v, i) => near(v, other.at[i])); saved(n);
  }
});

test('sizes go in whole steps and stop at the ends of the range', () => {
  const b = yard(['post', 0, 0]), p = b.pieces[0], d = dialsOf(p, b)[0], [least, most] = rangeOf(p, 1);
  assert.equal(stepped(p, d, .29), .2); assert.equal(stepped(p, d, .05), 0);
  assert.ok(2.4 + stepped(p, d, 99) <= most + 1e-6); assert.ok(2.4 + stepped(p, d, -99) >= least - 1e-6);
  assert.equal(resized(p, d, 0, b, sc), null);
});

/** Four posts with a deck on them, tied. */
const platform = () => yard(['post', -1, -.25], ['post', 1, -.25], ['post', -1, .25], ['post', 1, .25], ['plank', 0, 0]);
test('a post under a deck lifts the deck, the other posts and whoever stands there', () => {
  const b0 = platform(), y = surfaceAt(0, 0, b0.pieces, []), b: Blueprint = { ...b0, units: [{ id: 'archer-1', kind: 'archer', x: 0, y, z: 0, yaw: 0 }] };
  const posts = of(b, 'post'), deck = of(b, 'plank')[0]; near(foot(deck), top(posts[0]));
  const n = go(b, resized(posts[0], high, .6, b, sc));
  for (const p of of(n, 'post')) { near(sizeOf(p)[1], 3); near(foot(p), 0); }
  near(of(n, 'plank')[0].y, deck.y + .6); near(n.units![0].y, y + .6);
  assert.equal(n.fastenings.length, b.fastenings.length); saved(n);
});

test('what cannot follow says why, and nothing changes', () => {
  const b = platform(), odd: Blueprint = { ...b, pieces: b.pieces.map(p => p.kind === 'post' && p.x > 0 ? { ...p, fixed: true as const } : p) };
  const c = resized(of(odd, 'post').find(p => !p.fixed)!, high, .4, odd, sc)!; assert.ok(c.error); assert.equal(c.ghosts[0].assembly, undefined);
  const beside = yard(['beam', 0, 0, 0], ['block', 2.6, 0]), log = of(beside, 'beam')[0], right = dialsOf(log, beside).find(d => d.dir[0] > .9)!;
  assert.match(resized(log, right, 3, beside, sc)!.error!, /Overlaps/);
});

test('the castle, trees and hanging loads have no handles', () => {
  const b = yard(['post', 0, 0], ['gate', 4, 0]), post = of(b, 'post')[0];
  for (const p of [{ ...post, fixed: true as const }, { ...post, tree: true as const }, of(b, 'gate')[0]]) assert.deepEqual(dialsOf(p as Piece, b), []);
});

test('a board can lean, its low edge stays on the ground, and it lies flat again', () => {
  const b = yard(['plank', 0, 0], ['stone', 4, 0]), p = of(b, 'plank')[0];
  assert.equal(leans(p, b), true); assert.equal(leans(of(b, 'stone')[0], b), false);
  const n = go(b, leaned(p, 30, b, sc)), q = get(n, p.id); assert.equal(q.roll, 30); near(foot(q), 0); saved(n);
  assert.equal(get(go(n, leaned(q, -30, n, sc)), p.id).roll, undefined);
});

test('sawing a used piece short in the Endless Siege pays half, like taking it down', () => {
  const s0 = newSurvival('normal', 1), at = (cut?: Piece['cut']): Piece => ({ id: 'beam-900', kind: 'beam', x: 0, y: .15, z: 6, yaw: 0, ...(cut && { cut }) });
  const long = { ...s0.blueprint, pieces: [...s0.blueprint.pieces, at([5, .3, .3])] }, short = { ...long, pieces: long.pieces.map(p => p.id === 'beam-900' ? at([1, .3, .3]) : p) };
  const off = cost(long) - cost(short), left = (carried: string[]) => spend({ ...s0, blueprint: long, credits: 10, carried }, short) as number;
  near(left([]) - 10, off); near(left(['beam-900']) - 10, off / 2);
});
