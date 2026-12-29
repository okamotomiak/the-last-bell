// How crawling under a beam or a trap looks: tests/crawl.lab.ts stages it, src/game/view/crawling.ts draws it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crawl, span, DOWN, END, START } from './crawl.lab.ts';
import { stage } from './reinforce.lab.ts';
import { STRIDE } from '../src/sim/tune.ts';
import { ANIM } from '../src/sim/tune.ts';
import { bodyShape } from '../src/sim/roster.ts';

const LIMBS = ['elbows', 'hands', 'knees', 'ankles'] as const, KINDS = ['footman', 'crew', 'axeman', 'orc', 'captain', 'mason', 'guard', 'bowman', 'orcbow', 'archer', 'longbow', 'sapper', 'ladder'];

test('the recording says that he crawls, not that he vaults', () => {
  const g = stage(null, [], { terrain: [{ c: [-6, 2, 0], h: [4.7, 2, .45] }, { c: [6, 2, 0], h: [4.7, 2, .45] }] });
  const beam = g.s.make('beam-1', null, 'board', [2.58, .22, .35], [0, 1.25, 0], [0, 0, 0, 1], false, { mass: 75, type: 'beam', spikes: 4 }); beam.rb.setBodyType(g.s.R.RigidBodyType.Fixed, true);
  const u = g.us.recruit('footman', 0, 6), crawled = new Set<number>(); for (let i = 0; i < 700; i++) { g.s.step(); if (u.crawl && u.pose === ANIM.crawl) crawled.add(g.s.tick); }
  const d = g.s.drain() as any, slot = d.bodies.find((b: any) => b.type === 'footman').slot, codes = new Map<number, number>(); for (const f of d.frames) if (slot < f.n) codes.set(f.tick, Math.floor(f.xf[slot * STRIDE + 8] / 1500 + 1e-3));
  g.free(); let seen = 0; for (const t of crawled) if (codes.has(t)) { seen++; assert.equal(codes.get(t), ANIM.crawl, `tick ${t}`); } assert.ok(seen > 60, `${seen} frames of it`);
});

for (const kind of KINDS) test(`${kind}: on the ground, under the beam, and nothing jumps`, async t => {
  const s = await crawl(kind); t.after(s.done); s.at(START - 50); const room = 2 * bodyShape(kind as never).r + .1; let was: ReturnType<typeof s.at> | undefined;
  for (let k = START - 30; k < END; k++) {
    const l = s.at(k), flat = k >= START + DOWN + 4 && k <= END - DOWN;
    if (was) { for (const n of ['head', 'hips'] as const) assert.ok(l[n].distanceTo(was[n]) < .14, `${n} at ${k - START}`); for (const n of LIMBS) l[n].forEach((v, i) => assert.ok(v.distanceTo(was![n][i]) < .34, `${n}${i} moves ${v.distanceTo(was![n][i]).toFixed(2)} at ${k - START}`)); if (l.things.bannerPole && was.things.bannerPole) assert.ok(l.things.bannerPole.every((v, i) => v.distanceTo(was!.things.bannerPole[i]) < .45), `the standard at ${k - START}`); }
    if (flat) { assert.ok(l.hips.y < .3 && l.head.y < .5 && l.hands.every(h => h.y < .25), `down at ${k - START}`); for (const [n, v] of Object.entries(l.things)) assert.ok(span(v)[1] < room + (n === 'heater' ? .04 : .01), `${n} reaches ${span(v)[1].toFixed(2)} of ${room.toFixed(2)}`); }
    if (k >= START && k % 6 === 0) { const [lo, hi] = span(l.skin().map(x => x[0])); assert.ok(lo > -.13, `${lo.toFixed(3)} under the ground at ${k - START}`); if (flat) assert.ok(hi < room + .01, `${hi.toFixed(2)} high`); }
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
