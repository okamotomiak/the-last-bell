// The castle's bear and the horde's: a fight put together from beats as it goes. How they are chosen, that no two are alike, that the end fits who wins, and that nothing jumps on the way.
import test from 'node:test'; import assert from 'node:assert/strict'; import * as T from 'three'; import R from '@dimforge/rapier3d-compat';
import { bench, blank, stock } from '../src/game/designer.ts'; import { applyTest, DesignTest } from '../src/game/designerTest.ts'; import { indexOf, newRecording } from '../src/game/recording.ts';
import { beatAt, BLOWS, choose, DUEL, END, HOLD, joins } from '../src/sim/bearDuel.ts'; import { CUTS } from '../src/sim/bear-beats.ts'; import { SETTLE } from '../src/sim/tune.ts'; import { loadFight } from '../src/game/view/duel.ts'; import { stage } from './beasts.ts';
await R.init(); await loadFight();
type Way = { bear?: number; zombear?: number; seed?: number; /** so many ticks into it something else kills one */ kill?: ['bear' | 'zombear', number]; /** kills it when the fight is in this beat */ in?: number };
function duel({ bear = 9, zombear = 6, seed = 1, kill }: Way = {}) {
  const bp = blank(), part = stock(bp, 'bear'); bp.seed = seed; part.y = .75; bp.pieces.push(part); const d = new DesignTest(R, bp), r = newRecording(1, bp, bench), go = (n: number) => { for (let i = 0; i < n; i++) d.sim.step(); applyTest(r, d.advance(0)); }; go(SETTLE);
  const us = d.sim.units, a = us.find(part.id)!, b = us.recruit('zombear', 0, 6); a.hp = bear; b.hp = zombear; const cues = () => indexOf(r).duels, met = () => cues().find(e => e.bear === 'duel');
  for (let i = 0; i < 500 && !met(); i++) go(1); const from = met(); assert.ok(from, 'they never went for each other');
  if (kill) { go(from.tick + kill[1] - d.sim.tick); const p = kill[0] === 'bear' ? a : b; us.hurt(p, 98, 'ground', 'Test'); }
  for (let i = 0; i < 40 && !cues().some(e => e.bear === 'part'); i++) go(100); const over = cues().find(e => e.bear === 'part'); assert.ok(over, 'it never ended'); go(160);
  const out = { r, a: { hp: a.hp, slot: a.b.slot, state: a.state }, b: { hp: b.hp, slot: b.b.slot, state: b.state }, from: from.tick, over: over.tick, beats: cues().filter(e => e.bear === 'duel' && e.tick <= over.tick).map(e => ({ beat: beatAt(e.beat!.at), first: e.from === a.b.slot ? 'bear' : 'zombear', tick: e.tick })) }; d.free(); return out;
}
/** The most any joint of either changes its pace in a tick, until both are done. */
async function smooth(x: ReturnType<typeof duel>, what: string) {
  for (const k of ['bear', 'zombear'] as const) {
    const s = await stage(k, x.r), at = new T.Vector3(), was = s.mesh.skeleton.bones.map(() => new T.Vector3()), rate = was.map(() => new T.Vector3()), v = new T.Vector3(); let worst = 0, when = 0, bone = '', low = 0;
    for (let t = x.from - 20; t < x.over + 100; t++) { s.draw(t); s.mesh.skeleton.bones.forEach((b, i) => { s.joint(i, at); v.subVectors(at, was[i]); low = Math.min(low, at.y); if (t > x.from - 18) { const j = v.distanceTo(rate[i]) * (b.name.startsWith('shin') ? .45 : 1); if (j > worst) { worst = j; when = t - x.from; bone = b.name || String(i); } } rate[i].copy(v); was[i].copy(at); assert.ok(Number.isFinite(at.x + at.y + at.z)); }); }
    const e = x.beats.findLast(b => b.tick - x.from <= when); console.log(`# ${what}, ${k}: ${(worst * 100).toFixed(1)} cm at ${when} (${bone}, beat ${e?.beat} since ${when - (e ? e.tick - x.from : 0)}), lowest ${low.toFixed(2)}`); assert.ok(worst < .42 /* an elbow in the wildest swing; a body never comes near it */, `${what}: ${k} jumps ${(worst * 100).toFixed(1)} cm at ${when}, joint ${bone}`); assert.ok(low > -.24 /* the tail of one on its back */, 'through the ground');
    const cold = await stage(k, x.r), t = x.from + 420; s.draw(t); cold.draw(t); assert.ok(s.mesh.position.distanceTo(cold.mesh.position) < 1e-9, 'the same from cold');
  }
}
test('the beats: the same roll gives the same one, none soon again, the end only once it is won and always to the winner', () => {
  const seen = new Set<string>(); let rnd = 7, soon = 0, all = 0; const roll = () => (rnd = rnd * 16807 % 2147483647) / 2147483647;
  for (let n = 0; n < 400; n++) {
    let beat = [0, 1, 17, 18][n % 4], role: 0 | 1 = 0; const played = [beat], story = [beat];
    for (let k = 0; ; k++) {
      const won: 0 | 1 | undefined = k >= 4 ? role : undefined, o: Parameters<typeof choose>[2] = { won, favour: (roll() < .5 ? 0 : 1) as 0 | 1, played: played.slice(-6), fits: () => true, roll: roll() }, j = choose(beat, (CUTS[beat] + CUTS[beat + 1]) / 2 - 1, o);
      assert.deepEqual(choose(beat, (CUTS[beat] + CUTS[beat + 1]) / 2 - 1, o), j); assert.ok(j, `nothing after ${beat}`); assert.ok(joins(beat).includes(j));
      if (won === undefined) { assert.ok(!played.slice(-2).includes(j.to), 'again so soon'); soon += +played.slice(-4).includes(j.to); all++; assert.ok(!END.includes(j.to)); }
      if (j.swap) role = role ? 0 : 1; beat = j.to; played.push(beat); story.push(beat); if (beat === HOLD) { assert.equal(role, 0, 'the winner is the one on top'); break; } assert.ok(k < 20, story.join());
    }
    seen.add(story.join());
  }
  assert.ok(soon < all * .03, `${soon} of ${all} come again within four`); assert.ok(seen.size > 150, `${seen.size} different fights of 400`); for (const l of BLOWS) for (const [at] of l) assert.ok(at < 8);
});
test('real fights differ, end with the one that wins on top, and nothing jumps', async () => {
  const all = Array.from({ length: 24 }, (_, i) => duel({ seed: i + 1 })), stories = all.map(x => x.beats.map(b => (b.first === 'bear' ? '' : 'z') + b.beat).join(' ')); let wins = 0;
  all.forEach((x, i) => { const won = x.a.hp > 0 ? 'bear' : 'zombear', end = x.beats.find(b => b.beat === HOLD); wins += +(won === 'bear'); console.log(`# seed ${i + 1}: ${won} ${Math.max(x.a.hp, x.b.hp)} left, ${((x.over - x.from) / 60).toFixed(0)} s: ${stories[i]}`); assert.ok(x.a.hp > 0 !== x.b.hp > 0); if (end) assert.equal(end.first, won); });
  const lost = all.map(x => (x.r.wounds ?? []).filter(w => w.off)); assert.ok(lost.some(l => l.length), 'some lose a foreleg under the winner'); all.forEach((x, i) => { for (const w of lost[i]) assert.ok((w.id === 'zombear-1' ? x.b : x.a).hp <= 0 && w.part.startsWith('arm'), `seed ${i + 1}: ${w.id} ${w.part}`); });
  console.log(`# the bear wins ${wins} of ${all.length}`); assert.ok(new Set(all.map(x => x.beats[0].beat)).size > 2, 'they open it in different ways'); assert.ok(wins > all.length * .55 && wins < all.length, 'the bear is the favourite, not more'); assert.ok(new Set(stories).size >= all.length - 4); for (const i of [0, 1, 2, 3]) await smooth(all[i], `seed ${i + 1}`);
});
test('when one of them is killed by somebody else the other lets go, also on its back', async () => {
  const early = duel({ kill: ['zombear', 150] }); assert.ok(early.a.hp > 0 && early.a.state !== 'fight'); await smooth(early, 'cut short');
  // While the zombie bear lies under it: it turns over and gets up.
  let late: ReturnType<typeof duel> | undefined; for (let seed = 1; seed < 40 && !late; seed++) { const x = duel({ seed }), on = x.beats.find(b => b.beat === 6); if (on) { late = duel({ seed, kill: [on.first as 'bear', on.tick - x.from + 90] }); assert.equal(late.beats.at(-1)!.beat, 7); await smooth(late, 'freed'); } } assert.ok(late, 'never on its back');
});
