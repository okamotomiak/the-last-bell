// How stones break: into the pieces the blow asks for, with nothing lost, and with crumbs where one is crushed. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { D } from './designs.ts';
import { SCENARIOS } from './yards.ts';
import { autoFasten, KINDS, type Piece, type V3 } from '../src/sim/model.ts';
import { chip, fills, outside, piecesFor, readShard, rough, shatter, solid } from '../src/sim/shards.ts';
import { salvageValue } from '../src/sim/survival.ts';
import { Simulation, type Body } from '../src/sim/sim.ts';
import type { SimEvent } from '../src/sim/tune.ts';
import { indexOf, newRecording } from '../src/game/recording.ts';
import { groundUnder, scatter } from '../src/game/view/crumbs.ts';
import { brokenOff, shardMesh } from '../src/game/view/shardArt.ts';
import { heft, sizeHeard, soundOf } from '../src/game/sound.ts';

const yard = { ...SCENARIOS.sandbox, impacts: [], groups: [], allowed: KINDS };
const stone = (id: string, x: number, y = .25, z = 0): Piece => ({ id, kind: 'stone', x, y, z, yaw: 0 });
const stage = (pieces: Piece[], mortar = false, rubble: Simulation['bp']['rubble'] = []) => { const sim = new Simulation(RAPIER, { ...D('sandbox', []), pieces, rubble, fastenings: mortar ? autoFasten(pieces.map(p => p.id), pieces, [], [], 'mortar') : [] }, yard); for (let i = 0; i < 20; i++) sim.step(); return sim; };
const left = (sim: Simulation, id: string) => sim.bodies.filter(b => b.parent === id && !b.gone);
const bulk = (d: readonly number[]) => d[0] * d[1] * d[2];
const WHOLE: V3 = [.9, .5, .5];

test('a stone breaks into as many pieces as asked for, uneven, and none of it is lost', () => {
  const looks = new Set<string>();
  for (let seed = 0; seed < 60; seed++) for (const n of [2, 3, 4, 6]) {
    const parts = shatter({ of: WHOLE, cuts: [] }, [(seed / 60 - .5) * .9, 0, .25], n, seed * 17), v = parts.map(p => solid(p)!.volume);
    assert.equal(parts.length, n); assert.ok(Math.abs(v.reduce((a, b) => a + b) - bulk(WHOLE)) < 1e-6, 'nothing lost'); if (n === 6) looks.add(v.map(x => x.toFixed(3)).join());
  }
  assert.ok(looks.size > 50, 'hardly two alike');
});
test('it splits where it was struck, and harder blows make more pieces', () => {
  const [low, high] = [-.2, .2].map(x => { const [a, b] = shatter({ of: WHOLE, cuts: [] }, [x, 0, .25], 2, 5).map(p => solid(p)!); return (a.at[0] < b.at[0] ? a : b).volume; });
  assert.ok(low < high * .75, `${low} ${high}`);
  assert.deepEqual([1, 1.5, 2, 4].map(over => piecesFor(over, WHOLE)), [2, 3, 4, 6]); assert.ok(piecesFor(4, [.4, .3, .3]) <= 2, 'a small one does not go into six');
});
test('the pieces weigh what the stone weighed, and lie inside it', () => {
  const sim = stage([stone('stone-1', 0)]), b = sim.body('stone-1')!, m = b.rb.mass(); sim.split(b, [0, .5, 0], 'boulder-1', 9000, 'Hit');
  const kids = left(sim, 'stone-1'); assert.ok(kids.length > 2, `${kids.length}`); assert.ok(Math.abs(kids.reduce((a, k) => a + k.rb.mass(), 0) / m - 1) < .02);
  for (const k of kids) { const p = sim.pos(k); assert.ok(Math.abs(p[0]) + k.dims[0] / 2 < .52, 'inside the old stone'); }
  assert.ok(sim.drain().events.some(e => /burst into/.test(e.observed)));
});
test('mortar holds on to the piece it was laid on', () => {
  const sim = stage([stone('stone-1', -.455), stone('stone-2', .455), stone('stone-3', -.455, .752), stone('stone-4', .455, .752)], true), n = sim.links.length; assert.ok(n > 2);
  sim.split(sim.body('stone-3')!, [-.45, .75, .25], 'boulder-1', 1700, 'Hit'); const kids = left(sim, 'stone-3'), on = (b: Body | null) => !!b && kids.includes(b), held = sim.links.filter(l => on(l.a) || on(l.b));
  assert.equal(sim.links.length, n, 'no joint is lost or doubled'); assert.ok(held.length);
  for (const l of held) { const k = (on(l.a) ? l.a : l.b)!, p = (on(l.a) ? l.pa : l.pb) as V3, at = solid(k.shard!)!.at; assert.ok(outside(k.shard!, [p[0] + at[0], p[1] + at[1], p[2] + at[2]]) < .08, 'the joint is on the piece'); }
});
test('a knock takes a corner off, but the stone stays the same to everything that touches it', () => {
  const s = chip({ of: WHOLE, cuts: [] }, [.45, .25, .25], .2, 3)!; assert.ok(fills(s) > .9 && fills(s) < 1); assert.equal(chip({ of: WHOLE, cuts: [] }, [0, 0, 0], .2, 3), null, 'nothing comes off the middle');
});
test('broken stones lie the same after a save, and nonsense in one is thrown out', () => {
  const sim = stage([stone('stone-1', 0)]); sim.split(sim.body('stone-1')!, [0, .5, 0], 'boulder-1', 9000, 'Hit'); for (let i = 0; i < 200; i++) sim.step();
  const lying = sim.survey().rubble, saved = JSON.parse(JSON.stringify(lying)) as typeof lying; assert.ok(saved.length > 2 && saved.every(r => r.shard));
  for (const r of saved) assert.ok(readShard(r.shard, r.dims), 'read back');
  const again = stage([], false, saved), back = again.bodies.filter(b => b.shard); assert.equal(back.length, saved.length);
  back.forEach((b, i) => { const p = again.pos(b); assert.ok(Math.hypot(p[0] - saved[i].p[0], p[1] - saved[i].p[1], p[2] - saved[i].p[2]) < .06, `moved: ${b.id}`); });
  const { of, cuts } = saved[0].shard!, d = saved[0].dims; for (const bad of [null, 7, { of }, { of, cuts: [1, 2, 3] }, { of, cuts: [NaN, 0, 0, 1] }, { of: [9, 9, 9], cuts }, { of, cuts: [3, 0, 0, 1] }, { of, cuts: [1, 0, 0, -5] }]) assert.equal(readShard(bad, d), undefined, JSON.stringify(bad));
  assert.ok(saved.reduce((a, r) => a + salvageValue(r), 0) <= 3.01, 'no more back than the stone is worth in pieces');
});
test('a crushed stone leaves a heap that is drawn on the ground it fell on, the same every time, and not on water', () => {
  const sim = stage([stone('stone-1', 0)]), sc = { ...yard, moats: [{ x0: 5, x1: 8, z0: -2, z1: 2 }] }; sim.crumble(sim.body('stone-1')!, 'Crushed', 'golem-1');
  const e = sim.drain().events.find(e => e.crumbs)!; assert.deepEqual(e.crumbs, WHOLE); assert.equal(sim.bodies.filter(b => !b.gone && /^stone/.test(b.id)).length, 0, 'nothing in the way');
  const r = newRecording(1, sim.bp, sc as never); r.events = [e]; assert.equal(indexOf(r).rubble.length, 1); assert.equal(groundUnder(r, 30, 0, 0, 1), 0); assert.equal(groundUnder(r, 30, 6, 0, 1), null);
  const bits = scatter(e, 0, { x: 0, z: 1 }); assert.deepEqual(bits, scatter(e, 0, { x: 0, z: 1 })); assert.ok(bits.length > 8 && bits.every(b => b.to[1] > 0 && b.to[1] < .5 && Math.hypot(b.to[0], b.to[2]) < 1.5));
});
test('a drawn piece is as big as the real one', () => {
  for (const s of [...shatter({ of: WHOLE, cuts: [] }, [0, 0, .25], 6, 9), rough([.5, .35, .38], 4)]) {
    const { pos } = shardMesh(s), k = solid(s)!; for (let i = 0; i < 3; i++) { const c = pos.filter((_, j) => j % 3 === i), lo = Math.min(...c), hi = Math.max(...c); assert.ok(Math.abs(hi - lo - k.dims[i]) < .1, `${hi - lo} ${k.dims[i]}`); }
  }
});
test('small things break with a small high sound, great ones loud and low', () => {
  const e = { type: 'fracture', tick: 1, id: 'stone-1', pos: [0, 0, 0], observed: '' } as SimEvent, [bit, plain, great] = [[.3, .25, .25], WHOLE, [1.4, .7, .7]].map(d => soundOf(e, 'stone', undefined, d)!);
  assert.ok(bit[1] < plain[1] && plain[1] < great[1]); assert.ok(bit[2]! > plain[2]! && plain[2]! > great[2]!);
  assert.ok(heft(sizeHeard({ kind: 'log', dims: [.05, 1, .05] })) < heft(sizeHeard({ kind: 'log', dims: [.2, 3, .2] })));
});

const GREAT: V3 = [3, 1.8, 2];
test('the crack through a great stone is rough all over, not one fan of long thin splinters', () => {
  for (const s of shatter({ of: GREAT, cuts: [] }, [.1, .9, 0], 6, 77)) {
    const { pos, raw } = shardMesh(s); assert.ok(raw.length < 40000, `${raw.length} corners`);
    for (let i = 0; i < raw.length; i += 3) if (raw[i]) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const l = Math.hypot(...[0, 1, 2].map(c => pos[(i + a) * 3 + c] - pos[(i + b) * 3 + c])); assert.ok(l < .5, `${l} m`); }
  }
});
test('a stone that broke straight across is drawn as large as it is, whichever end broke', () => {
  for (const cut of [[true, false], [false, true], [true, true]] as [boolean, boolean][]) { const s = brokenOff(GREAT, cut), k = solid(s)!; k.dims.forEach((x, i) => assert.ok(Math.abs(x - GREAT[i]) < 1e-6)); assert.equal(k.sides.filter(f => f.crack >= 0).length, +cut[0] + +cut[1]); assert.equal(brokenOff(GREAT, cut), s); }
});
test('a great stone ground to bits leaves more bits, not boulders', () => {
  const heap = (d: V3) => scatter({ type: 'fracture', tick: 1, id: 'block-1', pos: [0, d[1] / 2, 0], observed: '', crumbs: d } as SimEvent, 0, { x: 0, z: 0 }), most = (d: V3) => Math.max(...heap(d).flatMap(b => b.size));
  assert.equal(heap([1.4, .7, .7]).length, 30); assert.ok(heap(GREAT).length > 60 && heap([3, 3, 3]).length <= 110); assert.ok(most([3, 3, 3]) < 1.3, `${most([3, 3, 3])}`);
});
test('a great stone that cracks in two lies there in two, and does not go on breaking under its own weight; dropped from a height it still bursts', () => {
  for (const cut of [[3, 3, 3], [3, .5, 3], [1, 3, 1]] as V3[]) {
    const sim = stage([{ ...stone('stone-1', 0, cut[1] / 2), cut }]), b = sim.body('stone-1')!; assert.deepEqual(b.dims, cut); sim.split(b, [0, cut[1], 0], 'boulder-1', 1.1 * (cut[1] > .6 ? 3200 : 1500), 'Hit'); const n = sim.bodies.filter(q => !q.gone && q.kind === 'stone').length;
    for (let i = 0; i < 300; i++) sim.step(); assert.equal(sim.bodies.filter(q => !q.gone && q.kind === 'stone').length, n, cut.join());
  }
  const sim = stage([{ ...stone('stone-1', 0, 4.5), cut: [3, 3, 3] }]); for (let i = 0; i < 120; i++) sim.step(); assert.ok(sim.body('stone-1')?.gone ?? true, 'it falls three metres');
});
