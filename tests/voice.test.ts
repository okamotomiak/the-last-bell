import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { CAPTAIN, RAIDER, SOLDIER, clearSpeech, cueOf, cueOfOrder, yellOf } from '../src/game/voice.ts';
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

test('every line has both takes on disk', () => {
  for (const [who, set] of [['c', CAPTAIN], ['r', RAIDER], ['s1', SOLDIER], ['s2', SOLDIER], ['s3', SOLDIER]] as const)
    for (const [cue, lines] of Object.entries(set)) (lines as readonly string[]).forEach((_, i) => { for (const t of [1, 2]) assert.ok(existsSync(`public/voice/${who}-${cue}-${i + 1}-${t}.mp3`), `${who}-${cue}-${i + 1}-${t}`); });
});
