import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { CAPTAIN, DWARF, RAIDER, SOLDIER, clearSpeech, cueOf, cueOfOrder, shoutOf, voiceOf, yellOf } from '../src/game/voice.ts';
import { REPLIES } from '../src/game/replies.ts';
import { UNIT_SPEC } from '../src/sim/model.ts';
import { woman } from '../src/game/view/cast.ts';
import type { SimEvent } from '../src/sim/tune.ts';
import { useGame } from '../src/game/store.ts';

test('win and loss captions clear on replay, seek and rebuild', () => {
  const original = useGame.getState();
  try {
    for (const said of [CAPTAIN.win[0], CAPTAIN.lose[0]]) {
      useGame.setState({ phase: 'run' });
      useGame.setState({ said });
      useGame.setState({ phase: 'review' });
      assert.equal(useGame.getState().said, null);
      useGame.setState({ said });
      clearSpeech();
      assert.equal(useGame.getState().said, null);
      useGame.setState({ said });
      useGame.setState({ phase: 'build' });
      assert.equal(useGame.getState().said, null);
    }
  } finally { useGame.setState(original); }
});

const ev = (type: SimEvent['type'], observed = ''): SimEvent => ({ tick: 1, type, id: 'x', contacts: [], observed, pos: [0, 0, 0] });

test('the captain calls the moments that matter, and only those', () => {
  assert.equal(cueOf(ev('wave', 'Wave 4, a large one'), undefined, true), 'big');
  const cart = { id: 'merlon-4', kind: 'merlon' as const, x: 0, y: 1, z: 0, yaw: 0, gear: { kind: 'cart' as const } };
  const stop = { ...ev('jam'), device: 'jam' as const };
  assert.equal(cueOf(stop, { kind: 'gate', type: 'merlon', fitting: cart }, false), null);
  assert.equal(cueOf(stop, { kind: 'gate', type: 'merlon', fitting: { ...cart, gear: { kind: 'slide' } } }, false), 'jam');
  assert.equal(cueOf(ev('jam'), undefined, true), 'jam');
  assert.equal(cueOf(ev('spawn'), undefined, true), null);
  assert.equal(cueOf(ev('spawn'), undefined, false), 'wave');
  assert.equal(cueOf(ev('chop'), { kind: 'engine', type: 'ram', side: 'raid' }, false), 'ram');
  assert.equal(cueOf(ev('chop'), { kind: 'unit', type: 'axeman', side: 'raid' }, false), null);
  assert.equal(cueOf(ev('ignite'), { kind: 'log', type: 'post', side: 'home' }, false), 'fire');
  assert.equal(cueOf(ev('ignite'), { kind: 'unit', type: 'axeman', side: 'raid' }, false), null);
  assert.equal(cueOf(ev('wrecked'), { kind: 'engine', type: 'catapult', side: 'raid' }, false), 'engine');
  assert.equal(cueOf(ev('down'), { kind: 'unit', type: 'captain', side: 'raid' }, false), 'captain');
  assert.equal(cueOf(ev('down'), { kind: 'unit', type: 'guard', side: 'home' }, false), 'loss');
  assert.equal(cueOf(ev('down'), { kind: 'unit', type: 'villager', side: 'home' }, false), null);
  assert.equal(cueOf(ev('ladder-up'), undefined, false), 'ladder');
  assert.equal(cueOf({ ...ev('ladder-up'), crossing: true }, undefined, false), null);
  assert.equal(cueOf({ ...ev('climb'), crossing: true }, undefined, false), 'climb');
  assert.equal(cueOf(ev('fall'), undefined, false), null);
  assert.equal(cueOf(ev('ignite'), { kind: 'engine', type: 'ram', side: 'raid' }, false), 'burning');
  assert.equal(cueOf({ ...ev('learnt'), other: 'oil' }, undefined, true), 'arrows');
  assert.equal(cueOf({ ...ev('learnt'), other: 'pits' }, undefined, true), 'learnt');
  assert.equal(cueOfOrder({ type: 'sally', on: false }), 'return');
  assert.equal(cueOfOrder({ type: 'target', id: null }), null);
});

test('shield bearers name whom they shelter', () => {
  assert.equal(yellOf({ testudo: 'forms' }), 'form'); assert.equal(yellOf({ testudo: 'breaks' }), 'broken'); assert.equal(yellOf({}), null);
  assert.equal(yellOf({ testudo: 'marches' }, 'captain'), 'captain'); assert.equal(yellOf({ testudo: 'marches' }), 'march');
});

test('a dwarf shouts about his own fight, and the owner of a barrel when it comes back', () => {
  const at = (type: SimEvent['type'], id: string, more: Partial<SimEvent> = {}): SimEvent => ({ ...ev(type), id, ...more }), log = [at('plant', 'demolitionist-1', { tick: 1 }), at('plant', 'demolitionist-2', { tick: 9 })];
  assert.deepEqual(shoutOf(at('cable', 'vanguard-1', { other: 'troll-1' }), []), { cue: 'leap', by: 'vanguard-1' });
  assert.equal(shoutOf(at('cable', 'vanguard-1'), []), null, 'a hop to another post is nothing to shout about');
  assert.equal(shoutOf(at('unlatch', 'vanguard-1', { inferred: 'done' }), []), null); assert.equal(shoutOf(at('unlatch', 'vanguard-1', { inferred: 'thrown' }), [])?.cue, 'thrown');
  assert.equal(DWARF.vanguard.latch[shoutOf(at('latch', 'vanguard-1', { other: 'dornak-1' }), [])!.line!], 'I am on his back!', 'nobody has a Dornak by the neck');
  assert.deepEqual(shoutOf(at('down', 'troll-3', { other: 'vanguard-2' }), []), { cue: 'kill', by: 'vanguard-2' }); assert.equal(shoutOf(at('down', 'footman-3', { other: 'vanguard-2' }), []), null);
  assert.deepEqual(shoutOf(at('boot', 'troll-1', { tick: 5, inferred: 'kick' }), log), { cue: 'back', by: 'demolitionist-1' }); assert.equal(shoutOf(at('boot', 'troll-1', { tick: 5 }), log), null, 'he saw it coming already');
});

test('a soldier answers in a voice that fits the body on the field', () => {
  const ids = (type: string) => Array.from({ length: 40 }, (_, i) => `${type}-${i + 1}`);
  for (const type of ['footman', 'captain', 'mountedArcher']) {
    assert.deepEqual([...new Set(ids(type).map(id => voiceOf(id)))].sort(), ['s1', 's2'], type);
  }
  assert.ok(ids('stealthGrappler').every(id => voiceOf(id) === 's3'));
  const folk = ids('villager'), she = folk.filter(id => woman({ id, type: 'villager' })); assert.ok(she.length && she.length < folk.length);
  for (const id of folk) assert.equal(voiceOf(id) === 's3', she.includes(id), id);
  assert.deepEqual(['vanguard-1', 'demolitionist-1', 'mountainMage-1', 'archer-3', 'knight-2'].map(id => voiceOf(id)), ['d1', 'd2', 'u-mountainMage', 'u-archer', 'u-knight']);
});

test('every line has both takes on disk', () => {
  for (const [who, set] of [['c', CAPTAIN], ['r', RAIDER], ['s1', SOLDIER], ['s2', SOLDIER], ['s3', SOLDIER], ['d1', DWARF.vanguard], ['d2', DWARF.demolitionist]] as const)
    for (const [cue, lines] of Object.entries(set)) (lines as readonly string[]).forEach((_, i) => { for (const t of [1, 2]) assert.ok(existsSync(`public/voice/${who}-${cue}-${i + 1}-${t}.mp3`), `${who}-${cue}-${i + 1}-${t}`); });
});

test('every fighter the castle hires has a voice of its own, and its lines are all recorded', () => {
  const own = (kind: string) => voiceOf(`${kind}-1`), hired = ['archer', 'guard', 'mason', 'longbow', 'crossbow', 'knight', 'pikeman', 'griffinKnight', 'vanguard', 'demolitionist', 'mountainMage'];
  assert.ok(hired.every(k => k in UNIT_SPEC)); assert.equal(new Set(hired.map(own)).size, hired.length);
  const said = new Set<string>(), want = new Set<string>();
  for (const [kind, cues] of Object.entries(REPLIES)) for (const [cue, lines] of Object.entries(cues)) {
    assert.ok(lines.length, `${kind} ${cue}`);
    lines.forEach((text, i) => { assert.ok(text.length < 48, text); want.add(`u-${kind}-${cue}-${i + 1}.mp3`); if (cue === 'yes') { assert.ok(!said.has(text), text); said.add(text); } });
  }
  assert.deepEqual(readdirSync('public/voice').filter(f => f.startsWith('u-')).sort(), [...want].sort());
});
