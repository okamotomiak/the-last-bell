import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { CASTLES, FITS, FROM, LEADERS, NAMES, START, TO, TOPICS, castleOf, earliest, fitOf, leaderOf, plan, topicPortrait, type Plan } from '../src/game/guide/commander.ts';
import { ENTRIES } from '../src/game/guide/entries.ts';
import { search } from '../src/game/guide/find.ts';
import { pageOf } from '../src/game/guide/faces.ts';
import { isEngine } from '../src/game/guide/commander.ts';
import { ARRIVES } from '../src/sim/armies.ts';
import { STYLE, styleOf } from '../src/sim/commander.ts';
import { commanderPortrait } from '../src/game/portraits.ts';
import { commanderOf, commandSays } from '../src/game/story.ts';

const ids = new Set(ENTRIES.map(e => e.id)), armies = ['classic', 'fantasy', 'infernal'] as const;

test('the pages about the commander have a picture, an id of their own and can be found', () => {
  for (const t of TOPICS) { assert.ok(existsSync(`public${t.face}`), t.face); assert.ok(!ids.has(t.id)); assert.equal(search(t.name)[0].page.id, t.id); }
  assert.ok(search('commander').some(h => h.page.id === 'commander-plan')); assert.equal(search('captain')[0].page.id, 'captain');
});
test('everybody a commander can send has a name and a page', () => {
  for (const a of armies) for (const k of Object.keys(ARRIVES[a]) as (keyof typeof NAMES)[]) { assert.ok(NAMES[k], k); assert.ok(ids.has(pageOf(k, isEngine(k))), k); }
});
test('the planner has an answer for every commander, wave and castle, within the allowance', () => {
  for (const army of armies) for (const { style } of LEADERS) for (const [name, castle] of Object.entries(CASTLES)) for (const wave of [FROM, 5, 6, 8, 9, 15, 16, TO]) for (const by of [undefined, 'arrows', 'traps'] as const) {
    const p: Plan = { ...START, army, style, castle, wave, by, side: by && 'left', merciless: by === 'traps' }, r = plan(p), at = `${army} ${style} ${name} ${wave} ${by}`;
    assert.ok(r.men.length && r.says.length && r.scores.length, at); assert.ok(r.spent.engines + r.spent.special + r.spent.ranks <= r.budget, at);
    for (const m of r.men) assert.ok(NAMES[m.k] && m.n > 0 && ARRIVES[army][m.k]![0] <= Math.max(wave, earliest(p)), `${at}: ${m.k}`);
    for (const s of r.scores) assert.ok(s.all > 0 && Number.isFinite(s.fit), at); assert.ok(army === 'classic' || !r.says.join().includes('captain'), at); assert.equal(!!r.feint, style === 'trickster', at);
  }
});
test('a castle that is not there yet cannot be planned against', () => {
  assert.equal(castleOf({ pieces: [], units: [] }), null); assert.equal(castleOf({ pieces: [], units: [{ id: 'archer-1', kind: 'archer', x: 0, y: 0, z: 0 }] as never })!.bows, 1);
});
test('the pages say what the game says about each commander', () => {
  for (const l of LEADERS) {
    assert.ok(plan({ ...START, style: l.style }).says.some(t => t.endsWith(`${l.heard}.`)), l.name);
    if (l.style !== 'pair') for (const k of l.likes) assert.ok(STYLE[l.style].likes[k]! > 1, `${l.name} has no liking for ${k}`);
  }
  assert.deepEqual(commandSays({ seed: 1 }), []);
  for (const f of FITS) for (const k of f.of) assert.ok(Object.values(CASTLES).every(c => fitOf(c, k) > 0), k);
  const text = ['Commander.tsx', 'commander.ts'].map(f => readFileSync(new URL(`../src/game/guide/${f}`, import.meta.url), 'utf8')).join(''); assert.doesNotMatch(text, /[\u2013\u2014]/);
});
test('Infernal commanders match their scout reports and only favour their own army', () => {
  for (const { style } of LEADERS) {
    const l = leaderOf(style, 'infernal'), p = { ...START, army: 'infernal' as const, style };
    assert.ok(plan(p).says.includes(l.name + ' ' + l.heard + '.'), l.name);
    assert.ok(l.likes.length && l.likes.every(k => k in ARRIVES.infernal), l.name);
  }
});

// Numbers written on the pages that have no name to import.
test('numbers on the commander pages still match the simulation', () => {
  const has = (f: string, s: string) => assert.ok(readFileSync(new URL(`../src/sim/${f}.ts`, import.meta.url), 'utf8').includes(s), `${f}.ts no longer has "${s}". Update src/game/guide/Commander.tsx`);
  has('commander', '=== k ? 1.7 : 1)'); has('commander', 'THRIFT = .85'); has('commander', 'raid.left * .45'); has('commander', 'sharp = o.merciless ? 3 : 2'); has('commander', 'run = o.merciless ? .2 : 0'); has('commander', 'purse = raid.left * .9'); has('commander', '< 2.5).length'); has('commander', '1.5 * Math.min(left, right)');
  has('scouting', '* .65'); has('scouting', 'FEW = 5'); has('scouting', 'FORGET = 3'); has('raiders', 'same.eta *= 0.75'); has('units', "this.scare(p, 7, 0.8, 'captain', u)"); has('units', "isPlated(u.type) && met === 'arrow'"); has('model', "k === 'captain' || k === 'knight'");
});

test('each commander has a distinct woodcut per army in the planner and field guide', () => {
  const faces = new Set<string>();
  for (const army of armies) for (const { style } of LEADERS) {
    const path = commanderPortrait(army, style), p = { ...START, army, style };
    assert.ok(path.includes(`/${army}-`));
    const bytes = readFileSync(`public${path}`);
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    faces.add(bytes.toString('base64'));
    assert.equal(topicPortrait(TOPICS.find(t => t.id === 'commander-plan')!, p), path);
    assert.equal(topicPortrait(TOPICS.find(t => t.id === 'commander-six')!, p), path);
  }
  assert.equal(faces.size, armies.length * LEADERS.length);
});

test('scouts follow the actual leader across saves, succession and fantasy rotations', () => {
  const seed = 4, intel = { waves: 4, returns: {}, best: 'footman', threat: 'walls', side: 'left', fresh: true } as const;
  assert.deepEqual(commanderOf({ seed }), { army: 'classic', n: 1, style: styleOf(seed, 1) });
  assert.deepEqual(commanderOf({ seed, rival: { n: 2 } }), { army: 'classic', n: 2, style: styleOf(seed, 2) });
  assert.equal(commanderOf({ seed, army: 'zombies', intel }), null);
  for (const waves of [1, 4, 5, 9, 10]) {
    const state = { seed, army: 'fantasy' as const, intel: { ...intel, waves } };
    const n = 1 + Math.floor(waves / 5);
    assert.deepEqual(commanderOf(JSON.parse(JSON.stringify(state))), { army: 'fantasy', n, style: styleOf(seed, n) });
    const report = commandSays(state).join(' ');
    assert.match(report, /The (orc|troll|goblin) warlord/);
    assert.doesNotMatch(report, /captain/i);
  }
});
