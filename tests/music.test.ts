import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreFor } from '../src/game/music.ts';

const siege = {
  screen: 'play', phase: 'run', playing: true, sid: 'timber', ledger: null,
  rec: { scenario: { objective: true }, result: null },
} as const;

test('music follows the menu, building, combat and pause', () => {
  for (const screen of ['title', 'challenges', 'guide'] as const) {
    assert.equal(scoreFor({ ...siege, screen }, 0), 'the-old-tower-inn');
  }
  assert.equal(scoreFor({ ...siege, phase: 'build' }, 0), 'the-bards-tale');
  assert.equal(scoreFor(siege, 42), 'battle');
  assert.equal(scoreFor({ ...siege, playing: false }, 42), null);
});

test('Long Siege uses the village theme between attacks', () => {
  const village = { ...siege, sid: 'long' };
  assert.equal(scoreFor({ ...village, ledger: { left: 0 } }, 1), 'the-bards-tale');
  assert.equal(scoreFor({ ...village, ledger: { left: 3 } }, 2), 'battle');
});

test('the score does not give away outcomes ahead of the playhead', () => {
  for (const won of [true, false]) {
    const result = { tick: 91, won }, rec = { ...siege.rec, result };
    const theme = won ? 'victory-theme' : 'defeat-theme';
    assert.equal(scoreFor({ ...siege, rec }, 90), 'battle');
    assert.equal(scoreFor({ ...siege, rec }, 91), theme);
    assert.equal(scoreFor({ ...siege, rec, phase: 'review', playing: false }, 40), theme);
    assert.equal(scoreFor({ ...siege, rec: { scenario: { objective: false }, result } }, 91), 'battle');
  }
});

test('late Survival waves fight to the last stand', () => {
  const late = { ...siege, sid: 'survival', sv: { wave: 8 } };
  assert.equal(scoreFor(late, 5), 'last-stand');
  assert.equal(scoreFor({ ...late, sv: { wave: 7 } }, 5), 'battle');
  assert.equal(scoreFor({ ...late, phase: 'build' }, 0), 'the-bards-tale');
});
