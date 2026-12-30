import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { newcomers } from '../src/sim/armies.ts';
import { noticed } from '../src/sim/commander.ts';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { isEngine } from '../src/game/guide/commander.ts';
import { entryOf } from '../src/game/guide/entries.ts';
import { pageOf } from '../src/game/guide/faces.ts';
import { guidePicture } from '../src/game/portraits.ts';
import { commandSays, scoutHint } from '../src/game/story.ts';
import { waveVoice } from '../src/game/waveVoice.ts';

const scouted = { wood: 24, stone: 0, high: 4, gates: 0, traps: 0, bows: 0, blades: 0, engines: 0, crowd: 0 };
test('compact scout report moves observations into badges without losing the commander', () => {
  const s = { ...newSurvival('normal', 4), scouted };
  assert.deepEqual(noticed(scouted), ['high', 'wood']);
  assert.deepEqual(noticed({ ...scouted, wood: 10, high: 1, traps: 6, bows: 10 }), ['traps', 'bows']);
  assert.match(scoutHint('wood'), /timber/);
  assert.match(scoutHint('bows'), /bows/);
  assert.match(scoutHint('traps'), /traps/);
  const full = commandSays(s), compact = commandSays(s, false);
  assert.ok(compact.length > 0);
  assert.deepEqual(compact, full.filter(line => !line.includes('Their scouts')));
  assert.equal(full.length, compact.length + 1);
});

test('each new Survival portrait has art and a matching enemy Field Guide page', () => {
  for (const army of ['classic', 'fantasy', 'zombies'] as const) {
    for (let wave = 2; wave <= 15; wave++) for (const kind of newcomers(army, wave, false)) {
      const page = pageOf(kind, isEngine(kind)), entry = entryOf(page);
      assert.equal(entry.id, page);
      assert.ok(['raiders', 'siege'].includes(entry.group), kind);
      assert.ok(entry.name && entry.what);
      assert.ok(existsSync('public' + guidePicture(page)), kind);
    }
  }
});

test('guide audio follows public warnings only and uses shipped recordings', () => {
  const classic = newSurvival('normal', 4);
  const warning = survivalScenario({ ...classic, wave: 2, scouted }).brief;
  assert.match(waveVoice(warning)?.words ?? '', /brought a catapult/);
  assert.equal(waveVoice('The raiders choose their own order of battle now.'), undefined);
  for (const army of ['classic', 'fantasy', 'zombies'] as const) {
    for (let wave = 1; wave <= 15; wave++) {
      const call = waveVoice(survivalScenario({ ...newSurvival('normal', 4, army), wave }).brief);
      if (call) assert.ok(existsSync(`public/voice/${call.file}.mp3`), call.file);
    }
  }
});
