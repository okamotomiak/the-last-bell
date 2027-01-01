import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { styleOf, type Castle } from '../src/sim/commander.ts';
import { LAST_WAVE } from '../src/sim/armies.ts';
import { newSurvival, type SurvivalState } from '../src/sim/survival.ts';
import { infernalLeaders } from '../src/game/story.ts';
import { TAUNTS, after, afterWave, before, beforeWave, onTheRoad, sights, type Chief } from '../src/game/taunts.ts';

const bare: Castle = { wood: 0, stone: 0, high: 0, gates: 0, traps: 0, bows: 0, blades: 0, engines: 0, crowd: 0 };
const archers = { ...bare, wood: 6, bows: 9, blades: 1 };
const all = Object.entries(TAUNTS) as [Chief, (typeof TAUNTS)[Chief]][];

test('every commander has a portrait, a voice of their own and a recording of every line', () => {
  const cast = JSON.parse(readFileSync('art/feast/commander-voices.json', 'utf8')) as { commander: string; voice_id: string }[];
  assert.equal(all.length, 18); assert.equal(new Set(cast.map(c => c.voice_id)).size, 18);
  for (const [chief, lines] of all) {
    assert.ok(cast.some(c => c.commander === chief), chief); assert.ok(existsSync(`public/ui/commanders/${chief}.webp`), chief);
    for (const [cue, said] of Object.entries(lines)) said.forEach((text, i) => { assert.ok(text.length < 90, text); assert.ok(existsSync(`public/voice/chief/${chief}-${cue}-${i + 1}.mp3`), `${chief}-${cue}-${i + 1}`); });
  }
});
test('no two commanders share a line, and only those with giants mourn them', () => {
  const lines = all.flatMap(([, l]) => Object.values(l).flat()); assert.equal(new Set(lines).size, lines.length);
  for (const [chief, l] of all) assert.equal(!!l.troll, !chief.startsWith('classic'), chief);
  // these never lead the first raid, the others do
  for (const [chief, l] of all) assert.equal(!!l.hello, /engineer|rider|butcher/.test(chief), chief);
});
test('they introduce themselves, boast, and know when it is the last raid', () => {
  const sv = newSurvival('normal', 4);
  assert.equal(beforeWave(sv)!.cue, 'hello'); assert.equal(beforeWave(sv)!.chief, `classic-${styleOf(4, 1)}`); assert.match(beforeWave(sv)!.name, /^Captain /);
  const said = [2, 3, 4, 5].map(wave => before(sv, wave)!); assert.ok(said.every(t => t.cue === 'start')); assert.equal(new Set(said.map(t => t.text)).size, 4);
  assert.equal(beforeWave({ ...sv, wave: LAST_WAVE })!.cue, 'final');
  assert.equal(beforeWave(newSurvival('normal', 4, 'zombies')), null, 'the dead have nobody to speak for them');
});
test('what they say at the end is what they saw', () => {
  const s = { seed: 4, scouted: archers };
  assert.equal(sights(s)[0], 'arrows'); assert.equal(after(s, { wave: 3, held: true })!.cue, sights(s)[3 % sights(s).length]);
  assert.deepEqual(sights({ seed: 4, scouted: bare }), ['open']);
  assert.ok(sights({ seed: 4, scouted: { ...bare, stone: 20, thin: 'left' } }).includes('left'));
  assert.equal(sights({ seed: 4, scouted: { ...bare, stone: 20 }, rival: { n: 1, by: 'traps' } })[0], 'traps', 'what stopped them comes first');
  // over a few waves they get through all of it
  const many = { seed: 4, scouted: { ...bare, stone: 20, high: 4, traps: 6, thin: 'right' as const } };
  assert.deepEqual(new Set([1, 2, 3, 4, 5, 6].map(wave => after(many, { wave, held: true })!.cue)), new Set(sights(many)));
  assert.deepEqual(new Set([1, 2, 3, 4, 5, 6, 7, 8].map(wave => after(many, { wave, held: true, wrecked: 1 })!.cue)), new Set([...sights(many), 'wrecked']), 'losses do not drown out the hints');
});
test('fallen trolls, a new leader, a lost bell and a siege held to the end each get their own words', () => {
  const s = { seed: 4, army: 'fantasy' as const, scouted: archers };
  assert.equal(after(s, { wave: 4, held: true, trolls: 2, wrecked: 1 })!.cue, 'troll');
  assert.equal(after({ ...s, army: 'classic' }, { wave: 4, held: true, trolls: 2 })!.cue === 'troll', false);
  assert.equal(after({ ...s, army: 'classic', rival: { n: 2 } }, { wave: 4, held: true, led: 1 })!.cue, 'heir');
  assert.equal(after({ ...s, army: 'infernal' }, { wave: 4, held: true, trolls: 1 })!.cue, 'troll'); assert.equal(before({ ...s, army: 'infernal' }, 2)!.name, infernalLeaders[styleOf(4, 1)]);
  const sv = newSurvival('normal', 4), entry = { wave: 1, won: false, reason: '', t: 1, earned: 0, lost: 0, down: 0, wrecked: 0 };
  assert.equal(afterWave(sv), null);
  assert.equal(afterWave({ ...sv, over: true, history: [entry] })!.cue, 'gloat');
  assert.equal(afterWave({ ...sv, won: true, history: [{ ...entry, wave: LAST_WAVE, won: true }] } as SurvivalState)!.cue, 'beaten');
});
test('in the Long Siege they boast before one raid and tell what they learned before the next', () => {
  const s = { seed: 4, scouted: archers };
  assert.deepEqual([1, 2, 3].map(n => onTheRoad(s, n)!.cue), ['hello', sights(s)[1 % sights(s).length], 'start']);
  assert.equal(onTheRoad({ ...s, intel: { returns: {}, best: 'footman', threat: 'arrows', side: 'left', waves: 2, n: 2, fresh: true } }, 3, 1)!.cue, 'heir');
});
