import assert from 'node:assert/strict';
import test from 'node:test';
import { KEYS, clash, hint, keysOf, meaning, nameOf, readOwn, type Where } from '../src/game/keys.ts';
import { standing } from '../src/game/editing.ts';
import { words } from '../src/game/guide/entries.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { restY, type Piece } from '../src/sim/model.ts';

const key = (key: string, code = /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : /^\d$/.test(key) ? `Digit${key}` : key) => ({ key, code });
test('no key means two things in one place', () => {
  for (const w of ['build', 'siege', 'long', 'replay'] as Where[]) { const seen = new Map<string, string>(); for (const k of KEYS) if (k.in.includes(w)) for (const n of k.keys) { assert(!seen.has(n), `${n} in ${w}: ${seen.get(n)} and ${k.id}`); seen.set(n, k.id); } }
  assert.equal(new Set(KEYS.map(k => k.id)).size, KEYS.length);
});
test('numbers build in the yard and give orders in a siege, and frames only step in a replay', () => {
  assert.equal(meaning(key('2'), 'build', {}), 'post'); assert.equal(meaning(key('2'), 'long', {}), 'order2'); assert.equal(meaning(key(','), 'long', {}), undefined); assert.equal(meaning(key(','), 'replay', {}), 'frameback'); assert.equal(meaning(key('q'), 'build', {}), 'away');
  for (const w of ['build', 'siege', 'long', 'replay'] as Where[]) assert.equal(meaning({ key: ' ', code: 'Space' }, w, {}), undefined);
});
test('a key keeps its name with Shift, on other layouts and other alphabets', () => {
  assert.equal(nameOf(key('R')), 'R'); assert.equal(nameOf(key('r')), 'R'); assert.equal(nameOf({ key: '+', code: 'Equal' }), '='); assert.equal(nameOf({ key: '!', code: 'Digit1' }), '1'); assert.equal(nameOf({ key: 'к', code: 'KeyR' }), 'R'); assert.equal(nameOf({ key: 'a', code: 'KeyQ' }), 'A');
  assert.equal(nameOf({ key: 'Home', code: 'Numpad7' }), 'Home'); assert.equal(nameOf({ key: '7', code: 'Numpad7' }), '7');
});
test('changed keys replace the old ones everywhere, and a taken key is refused', () => {
  assert.equal(meaning(key('u'), 'long', {}), 'order6');
  assert.equal(meaning(key('6'), 'long', {}), 'order8');
  assert.equal(hint('order8', {}), 'Shift 6');
  assert.equal(meaning(key('o'), 'siege', {}), 'order7');
  assert.match(clash('raise', 'U', {})!, /relief horn/);
  assert.equal(clash('raise', 'U', { order6: '' }), null);
  const own = { order6: '', raise: 'U' }; assert.equal(meaning(key('u'), 'build', own), 'raise'); assert.equal(meaning(key('e'), 'build', own), undefined); assert.equal(hint('raise', own), 'U'); assert.equal(hint('raise', {}), 'Page Up');
  assert.match(clash('raise', 'R', {})!, /already/); assert.match(clash('raise', 'Escape', {})!, /always/); assert.equal(clash('order1', '4', { order4: '' }), null);
  assert.equal(clash('frameback', '1', {}), null, 'other places do not count'); assert.equal(hint('turn', { turn: '' }), undefined); assert.equal(hint('Ctrl Z', {}), 'Ctrl Z');
  assert.match(words('Turn it [with {turn}|] now.', false, { turn: 'K' }), /^Turn it with K now\.$/); assert.equal(words('Turn it [with {turn}|] now.', false, { turn: '' }), 'Turn it now.');
});
test('single keys can be off, the others go on', () => { assert.equal(meaning(key('r'), 'build', {}, false), undefined); assert.equal(meaning(key('PageUp'), 'build', {}, false), 'raise'); assert.equal(hint('turn', {}, false), undefined); assert.equal(hint('yard', {}, false), 'Home'); });
test('a broken settings file changes nothing', () => { assert.deepEqual(readOwn({ raise: 'U', nope: 'X', turn: 4, lower: 'Escape', tilt: '' }), { raise: 'U', tilt: '' }); assert.deepEqual(readOwn('x'), {}); assert(KEYS.every(k => keysOf(k, {}).length)); });
test('the readout says what a piece stands on', () => {
  const sc = SCENARIOS.sandbox, at = (id: string, pieces: Piece[], up = 0): Piece => { const p: Piece = { id, kind: 'stone', x: 0, y: 0, z: 3, yaw: 0 }; return { ...p, y: restY(p, pieces, sc.terrain) + up }; }, low = at('stone-1', []);
  assert.equal(standing(low, [], sc), 'On the ground · +0.00 m'); assert.match(standing(at('stone-2', [low]), [low], sc), /^On top of .*stone.* · \+0\.00 m$/i); assert.equal(standing(at('stone-2', [low], 0.25), [low], sc), 'Raised +0.25 m · no support');
});
