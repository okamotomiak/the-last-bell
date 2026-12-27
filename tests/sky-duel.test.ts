// The castle's giant eagles and the horde's wyvern or a harpy, two against one or one against one: a fight put together from clips as it goes. How they are chosen, that no two are alike, that the end fits who wins, and that nothing jumps on the way.
import test from 'node:test'; import assert from 'node:assert/strict';
import { choose, clipAt, CLIPS, ENDS, hips, PAIR, PAIR_ENDS, SKY, STRIKES } from '../src/sim/skyDuel.ts'; import type { Exchange } from '../src/sim/tune.ts';
import { readFileSync } from 'node:fs'; import { fights, loadPair, loadSky, skyAt } from '../src/game/view/skyDuel.ts'; import type { MountRig } from '../src/game/view/mountRig.ts'; import { HarpyRig } from '../src/game/view/harpyRig.ts'; import { ClipRig, WyvernRig } from '../src/game/view/clipRig.ts';
import { D, stage } from './reinforce.lab.ts';
type Way = { foe?: 'wyvern' | 'harpy'; seed?: number; eagle?: number; wyvern?: number; /** so many ticks into it something else kills one */ kill?: ['giantEagle' | 'wyvern', number]; /** something else kills the winner so many ticks after it tore something off */ late?: number; bp?: Parameters<typeof stage>[0] };
function bout({ foe = 'wyvern', seed = 1, eagle = 6, wyvern = foe === 'harpy' ? 4 : 14, kill, late, bp = null }: Way = {}) {
  const plan = bp ?? D('timber', []) as NonNullable<Way['bp']>; plan.seed = seed; const g = stage(plan, [['guard', 0, -5]], { calls: { eagle: 1 } }), cues: Exchange[] = [], tell = g.s.exchange.bind(g.s); g.s.exchange = e => { cues.push(e); tell(e); };
  const w = g.us.recruit(foe, 0, 9); g.step(60); g.s.command({ type: 'summon', who: 'eagle' }); const [e, mate] = g.of('giantEagle'); g.s.remove(mate.b) /* one against one here */; e.hp = eagle; w.hp = wyvern;
  const torn: { tick: number; id: string; part: string }[] = [], hurt = g.us.hurt.bind(g.us); g.us.hurt = ((...a: Parameters<typeof hurt>) => { if (a[7]) torn.push({ tick: g.s.tick, id: a[0].id, part: a[5]! }); return hurt(...a); }) as typeof hurt;
  const begun = () => cues.find(c => c.bear === 'duel'), over = () => cues.find(c => c.bear === 'part'); assert.ok(g.step(1500, () => !!begun()), `they never met: ${g.told()}`); const start = g.s.tick;
  let leap = 0, low = 9, was: number[][] = [], rate: number[][] = []; const watch = () => {
    if (kill && g.s.tick === start + kill[1]) g.us.hurt(kill[0] === 'wyvern' ? w : e, 99, 'ground', 'Test');
    if (late && torn[0] && g.s.tick === torn[0].tick + late) g.us.hurt(torn[0].id === w.id ? e : w, 99, 'ground', 'Test');
    [e, w].forEach((p, i) => { if (p.hp <= 0 || p.b.gone) { was[i] = []; return; } const at = g.us.at(p) as number[]; if (was[i]?.length) { const v = at.map((x, k) => x - was[i][k]); if (rate[i]) leap = Math.max(leap, Math.hypot(...v.map((x, k) => x - rate[i][k]))); rate[i] = v; } was[i] = at; low = Math.min(low, at[1]); }); return !!over(); };
  assert.ok(g.step(5000, watch), 'it never ended'); const out = { won: e.hp > 0 ? 'giantEagle' : foe, hp: [e.hp, w.hp], ticks: over()!.tick - start, clips: cues.filter(c => c.bear === 'duel').map(c => clipAt(c.beat!.at)), leap, low, torn: torn.map(x => ({ ...x, lived: (x.id === w.id ? w : e).hp > 0 })), cues: JSON.stringify(cues), after: '' };
  g.step(400); out.after = g.told(); g.free(); return out;
}
test('the clips: the same roll gives the same one, none soon again, and the end is the winner\'s', () => {
  let rnd = 7; const roll = () => (rnd = rnd * 16807 % 2147483647) / 2147483647, seen = new Set<string>();
  for (let n = 0; n < 400; n++) {
    const who = n % 2, ends = Object.keys(ENDS[who]), end = ends[n % ends.length], played: string[] = []; let hold = 'AIR' as Parameters<typeof choose>[0];
    for (let k = 0; ; k++) { const o = { end: k >= 6 ? end : undefined, favour: (roll() < .5 ? 0 : 1) as 0 | 1, played, fits: () => true, roll: roll() }, c = choose(hold, o); assert.equal(choose(hold, o), c); assert.equal(CLIPS[c][2], hold, 'it begins as the last one ended'); if (k < 6) { assert.notEqual(c, played.at(-1)); assert.notEqual(c, 'Finish_EagleFalls'); } played.push(c); hold = CLIPS[c][3]; if (c === end && k >= 6) break; assert.ok(k < 12, played.join()); }
    seen.add(played.join());
  }
  assert.ok(seen.size > 300, `${seen.size} of 400 differ`); for (const k in STRIKES) assert.ok(CLIPS[k]);
});
test('real fights differ, either can win, and no body leaps', () => {
  const all = Array.from({ length: 16 }, (_, i) => bout({ seed: i + 1 })); all.forEach((x, i) => { console.log(`# seed ${i + 1}: ${x.won} ${x.hp} ${(x.ticks / 60).toFixed(0)} s, leap ${(x.leap * 100).toFixed(0)} cm, low ${x.low.toFixed(2)}: ${x.clips.join(' ')}`); assert.ok(x.leap < .4, `a body leaps ${x.leap}`); assert.ok(x.low > .2, 'into the ground'); assert.ok(x.hp[0] > 0 !== x.hp[1] > 0); });
  const wins = all.filter(x => x.won === 'giantEagle').length; console.log(`# the eagle won ${wins} of 16`); assert.ok(wins > 2 && wins < 14); assert.equal(new Set(all.map(x => x.clips.join())).size, 16); assert.equal(bout({ seed: 3 }).cues, all[2].cues, 'the same battle gives the same fight');
});
test('somebody else kills one of them: the other flies on', () => { for (const kill of [['giantEagle', 500], ['wyvern', 700]] as Way['kill'][]) { const x = bout({ kill }); assert.ok(x.ticks <= kill![1] + 2, `${x.ticks}`); } });
test('the end tears wings and legs off, only ever off the one that dies of it, also when the winner is killed first', () => {
  for (const foe of ['wyvern', 'harpy'] as const) {
    const all = Array.from({ length: 10 }, (_, i) => bout({ foe, seed: i + 1 })), some = all.filter(x => x.torn.length); console.log(`# ${foe}: ${all.map(x => x.torn.map(t => `${t.id} ${t.part}`).join(' + ') || 'whole').join(', ')}`);
    assert.ok(some.length >= 7, `${some.length} of 10`); assert.ok(some.some(x => x.torn.some(t => t.part.startsWith('arm')))); for (const x of some) for (const t of x.torn) assert.ok(!t.lived, `${t.id} lives on without ${t.part}`);
  }
  let cut = 0; for (let seed = 1; seed < 9; seed++) { const x = bout({ foe: 'harpy', seed, late: 1 }); if (!x.torn.length) continue; cut++; for (const t of x.torn) assert.ok(!t.lived, `seed ${seed}: ${t.id} flies on without ${t.part}`); assert.ok(x.hp[0] <= 0 && x.hp[1] <= 0); } assert.ok(cut > 3);
});
test('a harpy fights the eagle too: always in the air, either can win, and no body leaps', () => {
  const all = Array.from({ length: 16 }, (_, i) => bout({ foe: 'harpy', seed: i + 1 })); all.forEach((x, i) => { assert.ok(x.leap < .4, `seed ${i + 1}: a body leaps ${x.leap}`); assert.ok(!x.clips.some(k => /GROUND/.test(CLIPS[k].slice(2).join())), x.clips.join()); assert.ok(x.hp[0] > 0 !== x.hp[1] > 0); x.clips.forEach((k, n) => assert.ok(k !== x.clips[n - 1], `seed ${i + 1}: ${k} twice running`)); });
  const wins = all.filter(x => x.won === 'giantEagle').length; console.log(`# the eagle beat the harpy ${wins} of 16`); assert.ok(wins > 7 && wins < 16); assert.ok(new Set(all.map(x => x.clips.join())).size > 13); assert.equal(bout({ foe: 'harpy', seed: 3 }).cues, all[2].cues);
});
test('the harpy is drawn the right way up in the clips made for the wyvern', async () => {
  const b = readFileSync('public/actors/harpy.glb'), { joints, ...packed } = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))).meshes[0].extras, rig = new HarpyRig({ joints, ...packed }); await loadSky();
  for (let row = CLIPS.Air_Idle[0]; row < CLIPS.Air_Idle[1]; row += 5) { fights(rig as unknown as MountRig, 1, row, 1, 1, 0, -9); const y = (j: string) => rig.at[joints.indexOf(j)].y; assert.ok(y('head') > y('chest') && y('chest') > y('pelvis') && y('pelvis') > y('padL'), `row ${row}`); for (const q of rig.q) assert.ok(Math.abs(q.length() - 1) < .02); }
});

/** Two eagles are called against a wyvern. shot: something else kills one of the three so many ticks into it. */
function three(seed: number, shot?: ['first' | 'second' | 'wyvern', number]) {
  const plan = D('timber', []) as NonNullable<Way['bp']>; plan.seed = seed; const g = stage(plan, [['guard', 0, -5]], { calls: { eagle: 1 } }), cues: Exchange[] = [], tell = g.s.exchange.bind(g.s); g.s.exchange = e => { cues.push(e); tell(e); };
  const w = g.us.recruit('wyvern', 0, 9); g.step(60); g.s.command({ type: 'summon', who: 'eagle' }); const birds = g.of('giantEagle'); assert.equal(birds.length, 2); assert.ok(g.step(1500, () => cues.some(c => c.bear === 'duel')), g.told());
  const start = g.s.tick, first = cues.find(c => c.beat?.pair === 0)!.from, e = birds.find(b => b.b.slot === first)!, f = birds.find(b => b !== e)!, all = [e, w, f], was: (number[] | undefined)[] = [], rate: (number[] | undefined)[] = [], died: string[] = []; let leap = 0, low = 9, again = false;
  const ended = g.step(5400, () => {
    if (shot && g.s.tick === start + shot[1]) g.us.hurt({ first: e, second: f, wyvern: w }[shot[0]], 99, 'ground', 'Test'); if (shot && g.s.tick > start + shot[1] && cues.at(-1)?.bear === 'duel' && !again) again = cues.at(-1)!.tick > start + shot[1];
    all.forEach((p, i) => { if (p.hp <= 0 || p.b.gone) { if (p.hp <= 0 && !died.includes(p.id)) died.push(p.id); was[i] = undefined; return; } const at = g.us.at(p) as number[]; if (was[i]) { const v = at.map((x, k) => x - was[i]![k]); if (rate[i]) leap = Math.max(leap, Math.hypot(...v.map((x, k) => x - rate[i]![k]))); rate[i] = v; } was[i] = at; low = Math.min(low, at[1]); });
    return (w.hp <= 0 || e.hp <= 0 && f.hp <= 0) && cues.at(-1)?.bear === 'part';
  });
  const out = { ended, clips: cues.filter(c => c.bear === 'duel' && c.beat!.pair !== 2).map(c => clipAt(c.beat!.at)), left: birds.filter(b => b.hp > 0).length, wyvern: w.hp > 0, leap, low, died, ids: all.map(p => p.id), again, cues: JSON.stringify(cues), told: g.told() }; g.free(); return out;
}
test('the clips of two eagles: each begins as the last one ended, and every end can be come to from everywhere', () => {
  let rnd = 11; const roll = () => (rnd = rnd * 16807 % 2147483647) / 2147483647, seen = new Set<string>();
  for (let n = 0; n < 300; n++) {
    const who = n % 2, ends = Object.keys(PAIR_ENDS[who]), end = ends[(n >> 1) % ends.length], played: string[] = []; let hold = 'AIR' as Parameters<typeof choose>[0];
    for (let k = 0; ; k++) { const c = choose(hold, { end: k >= 6 ? end : undefined, favour: roll() < .5 ? 0 : 1, played, fits: () => true, roll: roll(), pair: true }); assert.ok(c.startsWith('Duo_') && CLIPS[c][0] >= PAIR); assert.equal(CLIPS[c][2], hold); if (k < 6) assert.notEqual(c, played.at(-1)); played.push(c); hold = CLIPS[c][3]; if (c === end && k >= 6) break; assert.ok(k < 14, played.join()); }
    seen.add(played.join());
  }
  assert.ok(seen.size > 200, `${seen.size} of 300 differ`); for (const who of [0, 1] as const) for (let i = 0; i < 3; i++) assert.ok(Math.abs(hips(PAIR, who)[i] - hips(0, who)[i]) < .03, 'one eagle can go on from where two left off');
});
test('two eagles against a wyvern: it always ends, they mostly win, sometimes one of them falls and the other fights on, and no body leaps', () => {
  const all = Array.from({ length: 24 }, (_, i) => three(i + 1)); all.forEach((x, i) => { console.log(`# seed ${i + 1}: ${x.left} eagles left, wyvern ${x.wyvern ? 'alive' : 'dead'}, leap ${(x.leap * 100).toFixed(0)} cm: ${x.clips.join(' ')}`); assert.ok(x.ended, `seed ${i + 1} never ended: ${x.told}`); assert.ok(x.leap < .4, `a body leaps ${x.leap}`); assert.ok(x.low > .2, 'into the ground'); assert.ok(x.left > 0 !== x.wyvern); assert.ok(x.clips[0].startsWith('Duo_')); x.clips.forEach((k, n) => assert.ok(k !== x.clips[n - 1], `seed ${i + 1}: ${k} twice running`)); });
  const won = all.filter(x => !x.wyvern).length, alone = all.filter(x => x.clips.some(k => !k.startsWith('Duo_') && k !== 'Air_RoarAndScream')); console.log(`# two eagles won ${won} of 24, one fought on alone in ${alone.length}`);
  assert.ok(won > 14 && won < 24); assert.ok(alone.length > 1); for (const x of alone) assert.equal(x.died[0], x.ids[2], 'it is the second that falls first'); assert.equal(new Set(all.map(x => x.clips.join())).size, 24); assert.equal(three(3).cues, all[2].cues);
});
test('something else kills one of the three: the eagle that is left goes for the wyvern again, or both fly on', () => {
  for (const who of ['first', 'second'] as const) { const x = three(5, [who, 400]); assert.ok(x.again, `${who}: the other never came back to it`); assert.ok(x.clips.some(k => !k.startsWith('Duo_'))); }
  const x = three(5, ['wyvern', 400]); assert.ok(x.ended && x.left === 2 && !x.again);
});
test('two eagles and a wyvern are drawn from their own clips, every joint turned as a joint can be', async () => {
  const model = (k: string) => { const b = readFileSync(`public/actors/${k}.glb`); return JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))).meshes[0].extras; }, bird = new ClipRig(model('giantEagle')), wyvern = new WyvernRig(model('wyvern')); await loadSky(); await loadPair();
  const cue = (from: number, pair: 0 | 2) => ({ tick: 100, from, to: 8, bash: false, result: 'grapple', start: 0, bear: 'duel', pos: [0, 0, 0], beat: { at: PAIR + 3, yaw: 0, pair } }) as Exchange, idx = { duels: [cue(7, 0), cue(9, 2)] } as unknown as Parameters<typeof skyAt>[0];
  assert.deepEqual([7, 8, 9].map(slot => skyAt(idx, slot, 110)!.who), [0, 1, 2]); assert.equal(skyAt(idx, 9, 110)!.clip, 'Duo_Air_Idle');
  const last = Math.max(...Object.values(CLIPS).map(c => c[1])); for (const who of [0, 1, 2] as const) { const rig = who === 1 ? wyvern : bird; for (let row = PAIR; row < last; row += 4) { fights(rig, who, row, 1, 1, 0, -9); for (const q of rig.q) assert.ok(Math.abs(q.length() - 1) < .02, `${who} row ${row}`); for (const p of rig.at) assert.ok(Math.hypot(p.x, p.y - 1, p.z) < 6, `${who} row ${row}: ${p.toArray()}`); } }
});
