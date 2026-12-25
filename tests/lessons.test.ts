// What the campaign teaches: every step can be done with what its stop offers, ticks itself off, and every enemy gets a card.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMPAIGN } from '../src/sim/campaign.ts';
import { plan, type Put, type PutUnit } from '../src/sim/layout.ts';
import { cost, placementError, runError, unitError, type Blueprint, type Scenario } from '../src/sim/model.ts';
import { SETTLE, type Command } from '../src/sim/tune.ts';
import { COUNTER, LESSONS, cardOf, cardType, learnt, lessonAt, lessonKey, lessonsNow, newcomer, skipAll, type Look } from '../src/game/campaign/lessons.ts';
import { ENEMIES, RAIDERS, about } from '../src/game/story.ts';
import { canMove, soldiers } from '../src/game/squad.ts';
import { useGame } from '../src/game/store.ts';
import { newRecording, type Recording } from '../src/game/recording.ts';

const look = (s: Scenario, more: Partial<Look> = {}): Look => ({ phase: 'build', s, bp: s.starter, tool: 'select', rec: null, last: null, sel: null, squad: [], did: [], ...more });
const ran = (s: Scenario, bp: Blueprint, ...cmds: Command[]): Recording => { const r = newRecording(1, bp, s); cmds.forEach((cmd, i) => r.commands.push({ tick: 100 + i, cmd })); return r; };
/** Adds to the starting castle what the building steps of a stop ask for. */
const ADD: Record<string, [Put[], PutUnit[]]> = {
  'edrun-postern': [[['post', -2.27, -1.5], ['post', -3.04, -1.5], ['post', 2.27, -1.5], ['post', 3.04, -1.5]], [['guard', 0, -3.2]]],
  'edrun-mill': [[['stone', -0.6, 0], ['stone', 0.6, 0], ['merlon', -3.14, -0.5]], [['archer', 3.14, -1.5], ['archer', -2.4, -1.5]]],
  'edrun-abbey': [[['stone', -2.7, -1.43], ['stone', -2.7, -1.43]], [['guard', -2.7, -1.43]]],
  'edrun-fields': [[['caltrops', 2.6, 3], ['merlon', 3, 0.5], ['stone', -0.47, -3], ['stone', -0.47, -3]], [['archer', -0.47, -3]]],
  'edrun-keep': [[['block', -6.9, -3], ['block', -5.8, -3], ['block', -4.7, -3], ['rocks', 5, -2.2]], [['guard', 6.2, -2.4]]],
  'edrun-ford': [[['ballista', 0, -2.2], ['stone', -2.4, -2.6], ['stone', -2.4, -2.6]], [['crossbow', -2.4, -2.6], ['mason', -1.2, -2]]],
  'edrun-wolf': [[['snare', 0.8, 2.4]], [['pikeman', -1, -1.6], ['pikeman', 0, -1.6], ['pikeman', 1, -1.6]]],
  'edrun-stair': [[], [['archer', -5.5, 0], ['archer', 5.5, 0]]],
  'edrun-eyrie': [[['ballista', 5.2, -2.4]], [['archer', 4.2, -1.2], ['archer', 5.4, -1.2], ['archer', -4.4, -1.6], ['archer', -5.4, -1.6]]],
  'edrun-moor': [[['post', -1, -1.5], ['post', -0.5, -1.5], ['post', 0, -1.5], ['post', 0.5, -1.5]], [['mason', 0, -2.4]]],
  'edrun-bridge': [[['ballista', 4.4, -0.2]], []],
  'edrun-harl': [[], [['pikeman', -1.5, -2.2], ['pikeman', -0.5, -2.2], ['pikeman', 0.5, -2.2], ['pikeman', 1.5, -2.2], ['archer', 6, -3], ['knight', 3.6, -2.2]]],
  'edrun-ash': [[['oil', -2.6, 0.4], ['gate', -3, -1], ['gate', 3, -1]], [['guard', -3, -2], ['guard', 3, -2]]],
  'edrun-camp': [[['post', -1, -1.6], ['post', -0.5, -1.6], ['post', 0.5, -1.6], ['post', 1, -1.6]], []],
  'edrun-gates': [[], [['guard', -4.2, -1.8], ['guard', -3.4, -1.9], ['guard', -2.6, -1.8], ['guard', 4.2, -1.8], ['guard', 3.4, -1.9], ['guard', 2.6, -1.8]]],
  'edrun-tower': [[['gate', 0, -4.2]], [['guard', -0.9, -4.4], ['guard', 0.9, -4.4]]],
};
/** What the steps during the battle ask for. */
const DO: Command[] = [
  { type: 'target', id: 'powderGoblin-1' }, { type: 'target', id: 'troll-1' }, { type: 'target', id: 'necromancer-1' }, { type: 'stance', stance: 'back' }, { type: 'fire', on: true }, { type: 'sally', on: true },
  { type: 'gate', id: null, open: true }, { type: 'gate', id: null, open: false }, { type: 'road', action: 'patch' }, { type: 'summon', who: 'eagle' }, { type: 'summon', who: 'horn' },
  { type: 'move', ids: ['pikeman-1', 'pikeman-2'], x: 0, y: 0, z: 0, form: { shape: 'wall', yaw: 0 } }, { type: 'move', ids: ['pikeman-1'], x: 0, y: 0, z: 1 },
];
const built = (s: Scenario) => {
  const [put, men] = ADD[s.id], from = s.starter;
  return plan(s, [...from.pieces.map((p) => [p.kind, p.x, p.z, p.yaw] as Put), ...put], 'rope', [...from.units.map((u) => [u.kind, u.x, u.z] as PutUnit), ...men]);
};

test('every defense has two steps or more, with ids of their own and plain dashes', () => {
  assert.deepEqual(Object.keys(LESSONS).sort(), Object.keys(CAMPAIGN).sort());
  for (const [sid, list] of Object.entries(LESSONS)) {
    assert.ok(list.length >= 2, sid);
    assert.equal(new Set(list.map((x) => x.id)).size, list.length, sid);
    for (const x of list) assert.doesNotMatch(x.title + x.text + (x.touch ?? ''), /[–—]/, sid + ' ' + x.id);
  }
  for (const line of Object.values(COUNTER)) assert.doesNotMatch(line, /[–—]/);
});
for (const s of Object.values(CAMPAIGN)) test(s.name + ': nothing is ticked at the start, and all of it can be', () => {
  assert.deepEqual(learnt(look(s), []), []);
  // the pieces and people the building steps point at are there to be had
  for (const x of LESSONS[s.id]) for (const [, t] of (x.point ?? '').matchAll(/data-tool="(\w+)"/g)) assert.ok([...s.allowed, ...(s.units ?? [])].includes(t as never), x.id + ' needs ' + t);
  const bp = built(s);
  const there = [...s.starter.pieces, ...s.starter.units].map((p) => p.kind + p.x + p.z);
  for (const p of bp.pieces) if (!there.includes(p.kind + p.x + p.z)) assert.equal(placementError(p, bp.pieces, s), null, p.id);
  for (const u of bp.units) if (!there.includes(u.kind + u.x + u.z)) assert.equal(unitError(u, bp.pieces, bp.units, s), null, `${u.id} at ${u.x} ${u.z}`);
  assert.equal(runError(bp, s), null, `${cost(bp)} of ${s.budget}`);
  const done = learnt(look(s, { bp, did: ['look'] }), []), open = lessonsNow(look(s)).filter((x) => x.phase === 'build' && !done.includes(lessonKey(s.id, x.id))).map((x) => x.id);
  // a log or a trap comes from Plans, and the first siege has not begun
  assert.deepEqual(open.filter((id) => !['logs', 'trap', 'start'].includes(id)), []);
  const taught = learnt(look(s, { phase: 'run', bp, rec: ran(s, bp, ...DO), did: ['pause'], squad: ['pikeman-1', 'pikeman-2'] }), []);
  for (const x of LESSONS[s.id].filter((x) => x.phase === 'run' && x.id !== 'raider')) assert.ok(taught.includes(lessonKey(s.id, x.id)) || (x.when && !x.when(look(s, { phase: 'run', bp, rec: ran(s, bp) }))), x.id);
});
test('a machine from Plans ticks the step that asks for one', () => {
  for (const [sid, id] of [['edrun-stair', 'logs'], ['edrun-bridge', 'trap']]) {
    const s = CAMPAIGN[sid], bp = { ...s.starter, pieces: [...s.starter.pieces, { id: 'beam-9', kind: 'beam', x: 0, y: 3, z: 1, yaw: 0, sling: {} } as never] };
    assert.ok(learnt(look(s, { bp }), []).includes(lessonKey(sid, id)));
  }
});
test('the steps come one at a time, in order, and a skipped stop stays quiet', () => {
  const s = CAMPAIGN['edrun-postern'], first = lessonAt(look(s), [])!;
  assert.deepEqual([first.lesson.id, first.n, first.of], ['look', 1, 7]);
  assert.equal(lessonAt(look(s), [lessonKey(s.id, 'look')])!.lesson.id, 'post');
  assert.equal(lessonAt(look(s, { phase: 'run', rec: ran(s, s.starter) }), [])!.lesson.id, 'pause');
  assert.equal(lessonAt(look(s), skipAll(s.id)), null);
  assert.equal(lessonAt(look(CAMPAIGN['edrun-mill']), skipAll(s.id))!.n, 1);
});
test('one gap that is still open keeps the step open', () => {
  const s = CAMPAIGN['edrun-postern'], bp = plan(s, [['gate', 0, -1.5], ['post', -1.5, -1.5], ['post', 1.5, -1.5], ['post', -2.27, -1.5], ['post', -3.04, -1.5]]);
  assert.ok(!learnt(look(s, { bp }), []).includes(lessonKey(s.id, 'gaps')));
});
test('the review is explained after a loss, which always has lines to click', () => {
  const s = CAMPAIGN['edrun-postern'], over = (won: boolean) => { const rec = ran(s, s.starter); rec.result = { won, tick: 900, reason: '', stars: 0, frameIntact: true } as never; return look(s, { phase: 'review', rec, sel: 'footman-1' }); };
  assert.equal(lessonAt(over(false), [])?.lesson.id, 'why'); assert.equal(lessonAt(over(true), []), null);
});
test('a siege left before its aftermath still counts as the last one', () => {
  const s = CAMPAIGN['edrun-postern'], rec = ran(s, s.starter); rec.result = { won: false, tick: 900, reason: '', stars: 0, frameIntact: true } as never;
  (globalThis as { Worker?: unknown }).Worker ??= class { postMessage() {} terminate() {} };
  useGame.setState({ sid: s.id, phase: 'review', rec, last: null }); useGame.getState().build();
  assert.equal(useGame.getState().last, rec); useGame.setState({ last: null });
});
test('changing one thing is asked for after a loss only', () => {
  const s = CAMPAIGN['edrun-postern'], bp = built(s), end = (won: boolean) => { const r = ran(s, bp); r.result = { won, tick: 900, reason: '', stars: 0, frameIntact: true } as never; return r; };
  const ids = (last: Recording) => lessonsNow(look(s, { bp, last })).map((x) => x.id);
  assert.ok(ids(end(false)).includes('fix') && !ids(end(true)).includes('fix'));
  assert.ok(!learnt(look(s, { bp, last: end(false) }), []).includes(lessonKey(s.id, 'fix')));
  assert.ok(learnt(look(s, { bp: { ...bp, pieces: bp.pieces.slice(1) }, last: end(false) }), []).includes(lessonKey(s.id, 'fix')));
});

test('every enemy and engine of the campaign has a card that says what to do', () => {
  const met = new Set<string>();
  for (const s of Object.values(CAMPAIGN)) { for (const g of s.groups) met.add(g.type ?? 'footman'); for (const e of s.engines ?? []) met.add(e.type); }
  for (const t of met) { assert.ok(COUNTER[t], t); assert.ok(about('raid:' + t), t); assert.ok(t in RAIDERS || t in ENEMIES, t); }
});
test('the campaign introduces an enemy even to somebody who met it elsewhere, once', () => {
  const s = CAMPAIGN['edrun-wolf'], r = ran(s, s.starter);
  r.bodies.push({ slot: 0, id: 'warg-1', kind: 'unit', type: 'warg', side: 'raid', born: 0, died: Infinity } as never);
  assert.equal(newcomer(r, SETTLE, []), undefined);
  assert.equal(newcomer(r, SETTLE + 1, ['raid:warg'])?.id, 'warg-1');
  assert.equal(newcomer(r, SETTLE + 1, [cardOf(s, 'warg')]), undefined);
  assert.equal(cardOf({ ...s, convoy: undefined }, 'warg'), 'raid:warg');
  assert.deepEqual([cardType('edrun:warg'), cardType('raid:ram'), cardType('post'), cardType(null)], ['warg', 'ram', null, null]);
});

test('people can be moved where the stop allows it, and only there', () => {
  for (const [sid, ok] of [['edrun-harl', true], ['edrun-camp', true], ['edrun-gates', true], ['edrun-tower', true], ['edrun-wolf', false], ['edrun-postern', false]] as const) {
    const s = CAMPAIGN[sid], rec = ran(s, s.starter);
    rec.bodies.push({ slot: 0, id: 'pikeman-1', kind: 'unit', type: 'pikeman', side: 'home', born: 0, died: Infinity } as never);
    useGame.setState({ sid, phase: 'run', rec });
    assert.equal(soldiers(rec).length, ok ? 1 : 0, sid);
    assert.equal(canMove(useGame.getState()), ok, sid);
  }
  useGame.setState({ phase: 'build', rec: null });
});
test('steps are remembered, and can be shown again', () => {
  const g = useGame.getState(); g.learn(['edrun-mill:archer']); g.learn(['edrun-mill:archer', 'edrun-mill:stone']); g.meet('edrun:warg');
  assert.deepEqual(useGame.getState().taught, ['edrun-mill:archer', 'edrun-mill:stone']);
  assert.deepEqual(useGame.getState().seen, ['edrun:warg', 'raid:warg']);
  g.relearn(); assert.deepEqual(useGame.getState().taught, []); assert.deepEqual(useGame.getState().seen, ['raid:warg']);
});
