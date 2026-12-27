// What the screens are told: the reason a castle fell, old saves, the player's own siege. Run: npm test
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { newRecording, isFailure, hpAt, moodAt, readable, woundsAt, deeds, tally } from '../src/game/recording.ts';
import { LIMIT, SIEGE0, headcount, readDesign, readSiege, siegeScenario } from '../src/game/siege.ts';
import { about, coming, raidCount, foesToWatch, marksOf, nextWave, ordersFor, raidersLeft, runsOf, stalemate, starsOf, threatAt, whyFell } from '../src/game/story.ts';
import { KINDS, UNIT_KINDS, type Blueprint, type Scenario } from '../src/sim/model.ts';
import { plan, row } from '../src/sim/layout.ts';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { CHALLENGES, SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { XP, fresh } from '../src/sim/veterans.ts';
import { RAPIER } from './lab.ts';

function record(bp: Blueprint, s: Scenario, until = Infinity) {
  const sim = new Simulation(RAPIER, bp, s, {}), r = newRecording(1, bp, s);
  while (!sim.ended && sim.tick < until) { sim.step(); const d = sim.drain(); for (const b of d.bodies) r.bodies[b.slot] = b; r.frames.push(...d.frames); r.events.push(...d.events); r.notes.push(...d.notes); r.aims.push(...d.aims); r.shots.push(...d.shots); r.wounds!.push(...d.wounds); r.moods!.push(...d.moods); }
  r.result = sim.result; r.ended = true; return r;
}
const s = SCENARIOS.timber, rec = record(s.starter!, s);
test('crew are counted once from the briefing through their arrival', () => {
  const push = SCENARIOS.lean;
  assert.deepEqual(raidCount(s), { troops: 8, crew: 2, total: 10 });
  assert.deepEqual(raidCount(push), { troops: 6, crew: 7, total: 13 });
  assert.equal(raidCount({ ...s, engines: s.engines!.map(e => ({ ...e, crew: 0 })) }).crew, 0);
  assert.ok(coming(push).some(c => c.icon === 'ram' && c.t === 2.5 && c.text.includes('crew of 4')));
  assert.ok(coming(push).some(c => c.icon === 'trebuchet' && c.text.includes('crew of 3')));
  for (const r of [rec, record(push.starter, push, 350)]) {
    const { total, crew } = raidCount(r.scenario);
    assert.equal(r.bodies.filter(b => b?.type === 'crew' && b.side === 'raid').length, crew);
    for (const tick of [0, 1, 89, 90, 91, 245, 300]) assert.equal(raidersLeft(r, tick), total);
  }
});
test('the keys for the next threat and the next big event find something, in order', () => {
  const end = rec.result!.tick, foes = foesToWatch(rec, end); assert.equal(foes[0], threatAt(rec, end).id, 'whoever is at the bell comes first'); assert.equal(new Set(foes).size, foes.length);
  assert(foes.every(id => rec.bodies.some(b => b?.id === id && b.side === 'raid'))); assert(foesToWatch(rec, 1).every(id => rec.bodies.find(b => b?.id === id)!.kind === 'engine'), 'only what stands there from the start');
  const marks = marksOf(rec); assert(marks.length >= 2 && marks.length <= 46); for (let i = 1; i < marks.length; i++) assert(marks[i].tick > marks[i - 1].tick); assert(marks.some(m => ['lose', 'captured'].includes(m.type)), 'the end is one of them');
});
test('marks that say the same thing share a place, and none is lost', () => {
  const marks = marksOf(rec), all = runsOf(marks, rec.events, e => e.type, Infinity); assert.deepEqual(all.flatMap(m => m.at), marks);
  for (let i = 1; i < all.length; i++) assert.notEqual(all[i].e.type, all[i - 1].e.type); for (const m of all) assert(m.n >= m.at.length); assert.equal(runsOf(marks, [], () => 'x', 0).length, marks.length, 'far apart stays apart');
});
test('skipping ahead stops before the next raiders, and is not offered when nobody else is due', () => {
  const r = { ...rec, result: null } as typeof rec; const to = nextWave(r, 100)!; assert.equal(to, 8 * 60 + 90 - 120); assert.equal(nextWave(r, to), null);
  assert.equal(nextWave(rec, rec.result!.tick), null, 'it is over');
});
test('the starter wall falls and the reason runs from the first break to the bell', () => {
  assert.equal(rec.result!.won, false); const why = whyFell(rec); assert(why.length >= 2 && why.length <= 6, `${why.length} steps`);
  for (let i = 1; i < why.length; i++) assert(why[i].tick >= why[i - 1].tick, 'in order'); assert(isFailure({ type: why[0].icon } as never), 'starts with a failure'); assert(why.at(-1)!.tick <= rec.result!.tick + 1);
  for (const w of why) { assert(w.text && !/undefined|NaN|[—!]/.test(w.text), w.text); assert(w.pos.every(Number.isFinite)); }
  assert.deepEqual(starsOf(rec).map(x => x.got), [false, false, false]); assert.equal(threatAt(rec, rec.result!.tick).level, 2); assert(raidersLeft(rec, 90) > 0);
});
test('every piece, person and yard can be explained', () => { for (const k of [...KINDS, ...UNIT_KINDS, 'arch']) assert(about(k)?.line, k); for (const id of CHALLENGES) for (const c of coming(SCENARIOS[id])) assert(c.text && Number.isFinite(c.t), `${id} ${c.text}`); });
test('only orders that make sense are offered', () => { const none = ordersFor({ pieces: [], units: [] }); assert(!none.target && !none.stance && !none.sally && !none.fire && !none.gates.length); const some = ordersFor({ pieces: [{ id: 'gate-1', kind: 'gate', x: 0, y: 1, z: 0, yaw: 0 }], units: [{ id: 'archer-1', kind: 'archer', x: 0, y: 0, z: 0, yaw: 0 }] }); assert(some.target && some.fire && some.gates.length === 1); });
test('a first version castle loads, a removed yard opens in the sandbox, nonsense is refused', () => {
  const post = (x: number) => ({ id: `post-${x + 9}`, kind: 'post', x, y: 1.2, z: 0, yaw: 0 }), old = (scenario: string) => ({ version: 1, scenario, scenarioVersion: 1, seed: 1, pieces: [post(-1), post(1)], fastenings: [{ id: 'f1', a: 'post-8', b: 'ground', kind: 'rope' }] }) as unknown as Blueprint;
  const bell = readDesign(old('bell'), SIEGE0); assert.equal(bell.sid, 'sandbox'); assert.equal(bell.bp.pieces.length, 2); assert.equal(bell.bp.fastenings.length, 1); assert.match(bell.note!, /sandbox/);
  assert.equal(readDesign(old('timber'), SIEGE0).sid, 'timber'); for (const bad of [null, 4, {}, { version: 1, pieces: 'nope' }, { ...old('nowhere') }, { ...old('toString') }]) assert.throws(() => readDesign(bad, SIEGE0));
});
test('a siege is always one the physics can handle', () => {
  for (const raw of [null, 'x', { people: { footman: 1e9, captain: NaN }, engines: Array(40).fill({ type: 'tower', at: 9 }), duration: -4, shape: 'moon' }, { engines: [null, { type: 'dragon' }] }]) { const x = readSiege(raw); assert(headcount(x) <= LIMIT.people && x.engines.length <= LIMIT.engines && x.duration >= 10); siegeScenario(x); }
  const old = readSiege({ raiders: 10, wave2: 5, boulders: 3, mass: 200, duration: 40 }); assert.equal(old.people.footman, 15); assert.equal(old.waves, 2); assert.equal(old.stones!.count, 3); assert.equal(old.engines.length, 0);
});
test('a siege nobody can get into is skipped, and one that is being fought is not', () => {
  const sc = { ...survivalScenario(newSurvival('normal', 1)), groups: [{ t: 0, count: 8, type: 'footman' as const }] }, bp = plan(sc, row('post', 48, -10.75, 0.457, 4.5), 'iron', [['archer', 7.9, 1]]);
  // One kill short of a promotion, so that it does not hang on how many of them his arrows happen to bring down on this ground.
  bp.units[0].career = { ...fresh(), xp: XP[1] - 1 };
  const r = record(bp, sc), end = r.result!.tick, from = r.events.find(e => e.type === 'muster')!.tick; let on = 0, soon = 0; for (let t = 0; t < end; t += 10) if (stalemate(r, t)) { on += 10; if (t < from + 4 * 60) soon++; }
  assert(r.result!.won && r.shots.length > 4); assert.equal(soon, 0, 'not before they have waited a while'); assert(on > (end - from) * 0.6, `${on} of ${end - from} ticks skipped`);
  // Neither the quiver topping up nor a promotion should look like the
  // player issuing an order. An actual order still interrupts the skip.
  const ammo = r.events.find(e => e.type === 'order' && e.other === 'ammo' && e.tick > from + 10 * 60)!;
  assert(ammo && r.events.some(e => e.type === 'rank' && e.promotion));
  assert(stalemate(r, ammo.tick));
  const ordered = { ...r, events: r.events.map(e => e === ammo ? { ...e, other: undefined, observed: 'Fall back' } : e) };
  assert(!stalemate(ordered, ammo.tick));
  for (let t = 0; t < rec.result!.tick; t += 10) assert(!stalemate(rec, t), `a lost fight is never skipped, at ${t}`);
});
test('the card reads wounds and morale at any moment, and old recordings still open', () => {
  const sc = { ...survivalScenario(newSurvival('normal', 1)), groups: [{ t: 0, count: 8, type: 'footman' as const }] }, r = record(plan(sc, [], 'rope', [['archer', -1, -2], ['archer', 0, -2], ['archer', 1, -2], ['guard', 0, 1]]), sc), w = r.wounds!.find(x => x.part !== 'shield' && !x.last)!;
  assert(w && r.wounds!.some(x => x.last)); assert.equal(woundsAt(r, w.id, w.tick - 1).length, 0); assert.equal(woundsAt(r, w.id, w.tick)[0], w); const b = r.bodies.find(x => x.id === w.id)!; assert(hpAt(r, b.slot, w.tick - 4) > 0.99 && hpAt(r, b.slot, w.tick + 4) < 0.99); assert(moodAt(r, w.id, w.tick + 2) < 1);
  const { wounds: _w, moods: _m, ...old } = r; assert(readable(old)); assert.deepEqual(woundsAt(old, w.id, 9999), []); assert.equal(moodAt(old, w.id, 9999), 1);
});
test('an engine is credited with what its shots did, also after a long siege starts a new stretch', async () => {
  const { LATE_ANSWERS } = await import('./late.answers.ts'), s = SCENARIOS.duel, r = record(LATE_ANSWERS.duel.best, s), d = deeds(r, 'ballista-1', Infinity);
  const down = r.events.filter(e => e.type === 'down' && e.other === 'ballista-1').map(e => e.id), won = r.events.filter(e => e.type === 'wrecked' && e.other === 'ballista-1').map(e => e.id);
  assert.ok(d.shots >= 3 && d.wrecked.length + d.parts.length > 0, JSON.stringify(d)); assert.deepEqual(d.downed, [...new Set(down)]); assert.deepEqual(d.wrecked, won); assert.ok(!d.own.length && !d.damaged.some(x => d.wrecked.includes(x)));
  assert.equal(deeds(r, 'ballista-1', 0).shots, 0); const next = { ...r, events: [], shots: [], before: tally(r) }; assert.deepEqual(deeds(next, 'ballista-1', Infinity), d);
});
test('the ropes section of a selection never shares its key with the condition beside it', () => {
  for (const file of ['Build', 'Review']) {
    const src = readFileSync(new URL(`../src/game/ui/${file}.tsx`, import.meta.url), 'utf8');
    assert.match(src, /<Ropes key=\{'ropes-' \+/, file);
  }
});
