// How crawling under a beam or a trap looks: tests/crawl.lab.ts stages it, src/game/view/crawling.ts draws it.
import { Vector3 } from 'three';
import test from 'node:test';
import assert from 'node:assert/strict';
import { crawl, span, DOWN, END, START } from './crawl.lab.ts';
import { stage } from './reinforce.lab.ts';
import { STRIDE } from '../src/sim/tune.ts';
import { ANIM } from '../src/sim/tune.ts';
import { ORCS, actorName } from '../src/game/view/cast.ts';
import { bodyShape } from '../src/sim/roster.ts';

const LIMBS = ['elbows', 'hands', 'knees', 'ankles'] as const, KINDS = ['footman', 'crew', 'axeman', 'orc', 'captain', 'mason', 'guard', 'bowman', 'orcbow', 'archer', 'longbow', 'sapper', 'ladder'];

test('the recording says that he crawls, not that he vaults', () => {
  const g = stage(null, [], { terrain: [{ c: [-6, 2, 0], h: [4.7, 2, .45] }, { c: [6, 2, 0], h: [4.7, 2, .45] }] });
  const beam = g.s.make('beam-1', null, 'board', [2.58, .22, .35], [0, 1.25, 0], [0, 0, 0, 1], false, { mass: 75, type: 'beam', spikes: 4 }); beam.rb.setBodyType(g.s.R.RigidBodyType.Fixed, true);
  const u = g.us.recruit('footman', 0, 6), crawled = new Set<number>(); for (let i = 0; i < 700; i++) { g.s.step(); if (u.crawl && u.pose === ANIM.crawl) crawled.add(g.s.tick); }
  const d = g.s.drain() as any, slot = d.bodies.find((b: any) => b.type === 'footman').slot, codes = new Map<number, number>(); for (const f of d.frames) if (slot < f.n) codes.set(f.tick, Math.floor(f.xf[slot * STRIDE + 8] / 1500 + 1e-3));
  g.free(); let seen = 0; for (const t of crawled) if (codes.has(t)) { seen++; assert.equal(codes.get(t), ANIM.crawl, `tick ${t}`); } assert.ok(seen > 60, `${seen} frames of it`);
});

/** The three bodies an orc can have. */
const BODIES = ORCS.map(name => [name, [.1, .5, .9].find(s => actorName('orc', s) === name)!] as const);
for (const [kind, body, seed] of KINDS.flatMap((k): [string, string, number?][] => k.startsWith('orc') ? BODIES.map(([name, s]) => [k, ` as ${name}`, s]) : [[k, '']])) test(`${kind}${body}: on the ground, under the beam, and nothing jumps`, async t => {
  const s = await crawl(kind, undefined, undefined, seed); t.after(s.done); s.at(START - 50); const room = 2 * bodyShape(kind as never).r + .1; let was: ReturnType<typeof s.at> | undefined;
  for (let k = START - 30; k < END + 60; k++) {
    const l = s.at(k), flat = k >= START + DOWN + 4 && k <= END - DOWN;
    if (was) { for (const n of ['head', 'hips'] as const) assert.ok(l[n].distanceTo(was[n]) < .14, `${n} at ${k - START}`); for (const n of LIMBS) l[n].forEach((v, i) => assert.ok(v.distanceTo(was![n][i]) < .3 /* an elbow that swaps sides goes half a metre */, `${n}${i} moves ${v.distanceTo(was![n][i]).toFixed(2)} at ${k - START}`)); if (l.things.bannerPole && was.things.bannerPole) assert.ok(l.things.bannerPole.every((v, i) => v.distanceTo(was!.things.bannerPole[i]) < .45), `the standard at ${k - START}`); }
    if (flat) { assert.ok(l.hips.y < .3 && l.head.y < .5 && l.hands.every(h => h.y < .25), `down at ${k - START}`); for (const [n, v] of Object.entries(l.things)) assert.ok(span(v)[1] < room + (n === 'heater' ? .04 : .01), `${n} reaches ${span(v)[1].toFixed(2)} of ${room.toFixed(2)}`); }
    if (k >= START && k < END && k % 4 === 0) { const [lo, hi] = span(l.skin().map(x => x[0])); assert.ok(lo > -.045, `${lo.toFixed(3)} under the ground at ${k - START}`); if (flat) assert.ok(hi < room + .01, `${hi.toFixed(2)} high`); }
    was = l;
  }
});

test('he crawls by turns: a hand stays put while the body goes on past it, and both sides take their share', async t => {
  const s = await crawl('footman'); t.after(s.done); s.at(START - 50); const seen: ReturnType<typeof s.at>[] = []; for (let k = START + DOWN + 6; k < END - DOWN; k++) seen.push(s.at(k));
  for (const n of ['hands', 'elbows'] as const) for (const i of [0, 1]) {
    let holds = 0, on = 0; for (let a = 0; a < seen.length; a++) { let b = a; while (b + 1 < seen.length && Math.abs(seen[b + 1][n][i].z - seen[a][n][i].z) < .03 && Math.abs(seen[b + 1][n][i].x - seen[a][n][i].x) < .05 /* he sways from side to side */) b++; if (b - a >= 18) { holds++; on = Math.max(on, Math.abs(seen[b].hips.z - seen[a].hips.z)); a = b; } }
    assert.ok(holds >= 2 && on > .25, `${n} ${i}: ${holds} holds, the hips go ${on.toFixed(2)} m past`);
    const ahead = seen.map(l => Math.abs(l[n][i].z - l.hips.z)); assert.ok(Math.max(...ahead) - Math.min(...ahead) > .2, `${n} ${i} reaches`);
  }
});

test('a jump into the crawl shows what playing up to it shows', async t => {
  const played = await crawl('footman'); t.after(played.done); const at = [6, 15, 24, 90, END - START - 12]; let i = 0;
  for (let k = START - 50; i < at.length; k++) { const l = played.at(k); if (k !== START + at[i]) continue; const fresh = await crawl('footman'), j = fresh.at(k); for (const n of LIMBS) l[n].forEach((v, q) => assert.ok(v.distanceTo(j[n][q]) < .02, `${n}${q} at ${at[i]}: ${v.distanceTo(j[n][q]).toFixed(3)}`)); fresh.done(); i++; }
});

test('a short skip into the moment he gets down does not find his axe on his back already', async t => {
  const s = await crawl('axeman'); t.after(s.done); s.at(START - 30); const l = s.at(START + 3); assert.ok(l.things.axe[0].z > l.hips.z, 'the head of it is still ahead of him'); const late = s.at(START + DOWN + 20); assert.ok(late.things.axe[0].z < late.hips.z, 'and in the end behind');
});

test('the lamp of a sapper sits on his helmet, standing and crawling', async t => {
  const s = await crawl('sapper'); t.after(s.done); const { light } = s; for (let k = START - 40; k < END; k += 9) { const l = s.at(k); assert.ok(light.lamp && light.lamp.distanceTo(l.head) < .3, `${light.lamp?.distanceTo(l.head).toFixed(2)} m off at ${k - START}`); }
});

/** How far the hand is from the shaft, and from the middle of the axe. */
const inFist = (v: Vector3[], hand: Vector3) => {
  const far = (p: Vector3) => v.reduce((m, x) => x.distanceTo(p) > m.distanceTo(p) ? x : m, v[0]), a = far(v[0]), d = far(a).clone().sub(a), u = Math.max(0, Math.min(1, hand.clone().sub(a).dot(d) / d.lengthSq()));
  return [hand.distanceTo(a.clone().addScaledVector(d, u)), v.reduce((m, x) => m.add(x), new Vector3()).divideScalar(v.length).distanceTo(hand)];
};
for (const kind of ['axeman', 'orc']) test(`${kind}: the axe comes off the back in the hand, does not slip through it, and stays there while the replay is paused`, async t => {
  const s = await crawl(kind); t.after(s.done); let was: number | undefined;
  for (let k = END - 20; k < END + 80; k++) { const l = s.at(k); if (k < END + 21) continue; const [off, along] = inFist(l.things.axe, l.hands[0]); assert.ok(off < .06, `${off.toFixed(2)} m off the shaft at ${k - END}`); assert.ok(was === undefined || Math.abs(along - was) < .06, `slips ${Math.abs(along - was!).toFixed(2)} m at ${k - END}`); was = along; }
  for (const k of [END + 21, END + 27, END + 33]) { s.at(START - 60); for (let n = 0; n < 60; n++) { const l = s.at(k); if (n % 20 === 19) assert.ok(inFist(l.things.axe, l.hands[0])[0] < .06, `off the shaft when drawn ${n + 1} times at ${k - END}`); } }
});
