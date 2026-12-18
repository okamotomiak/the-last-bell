import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { routes } from '../src/sim/campaign.ts';
import { firstJourney, readJourney, victory } from '../src/game/campaign/journey.ts';
import { before, after } from '../src/game/campaign/script.ts';
import { holdTime, sequence, voiceFile, yardLines } from '../src/game/campaign/reel.ts';

test('all story turns, silent beats and sayings retain the script and original save coordinates', () => {
  const ids = new Set<string>();
  for (const [i] of routes.entries()) {
    for (const ending of [false, true]) {
      const pages = (ending ? after : before)[i + 1];
      const cuts = sequence(i + 1, ending);
      assert.deepEqual(
        cuts.map((c) => c.words),
        pages.flatMap((p) => p.lines.map((l) => l[1])),
      );
      for (const cut of cuts) {
        assert.ok(!ids.has(cut.id));
        ids.add(cut.id);
        assert.ok(holdTime(cut) > 2);
        const page = pages[cut.page];
        assert.equal(cut.shot, page.shot);
        assert.equal(cut.words, page.lines[cut.line][1]);
        if (cut.saying) assert.equal(cut.speaker, 'Aldwyn');
        assert.equal(!!cut.voice, !!cut.speaker && cut.words !== '...');
      }
    }
  }
  assert.equal(sequence(1, false).at(-1)?.speaker, 'Brannoc');
});

test('every spoken line has an exported recording and script edits invalidate stale takes', () => {
  const folder = new URL('../public/voice/edrun/', import.meta.url);
  const files = routes
    .flatMap((_, i) => [...sequence(i + 1, false), ...sequence(i + 1, true)])
    .map((c) => c.voice)
    .filter(Boolean);
  assert.equal(yardLines.length, routes.length);
  files.push(...yardLines.map(([who, line]) => voiceFile(who, line)));
  assert.notEqual(voiceFile('Varen', 'Then why?'), voiceFile('Varen', 'Then why, Father?'));
  const wanted = [...new Set(files)].map((n) => n + '.mp3').sort();
  assert.deepEqual(
    readdirSync(folder)
      .filter((n) => n.endsWith('.mp3'))
      .sort(),
    wanted,
  );
  for (const file of wanted) assert.ok(statSync(new URL(file, folder)).size > 1024, file);
});

test('a page-only save still opens its first line and victory resets the cut without changing mute', () => {
  const prior = { ...firstJourney(), screen: 'before', page: 2 };
  const j = readJourney(prior);
  assert.equal(j.line ?? 0, 0);
  const mid = readJourney({ ...prior, line: 2, muted: true });
  const cut = sequence(1, false).find((c) => c.page === mid.page && c.line === mid.line);
  assert.equal(cut?.speaker, 'Varen');
  const won = victory(mid, routes[0]);
  assert.equal(won.muted, true);
  assert.deepEqual(readJourney(won), won);
  assert.equal(readJourney({ ...mid, journal: true }).journal, true);
  assert.equal(won.line ?? 0, 0);
  assert.equal(won.page, 0);
  assert.equal(won.screen, 'after');
  assert.equal(readJourney({ ...prior, line: -1 }).line, undefined);
});
