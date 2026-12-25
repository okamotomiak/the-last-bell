import { battleLines, sights, turningPoints } from '../src/game/campaign/calls.ts';
import { awaiting, recordings } from '../src/game/campaign/recordings.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync, readFileSync } from 'node:fs';
import { routes, sites } from '../src/sim/campaign.ts';
import { firstJourney, readJourney, victory } from '../src/game/campaign/journey.ts';
import { before, after } from '../src/game/campaign/script.ts';
import { feastShot, filmShot, filmSource, holdTime, sequence, voiceFile, yardLines } from '../src/game/campaign/reel.ts';

test('all story turns, silent beats and sayings retain the script and original save coordinates', () => {
  const ids = new Set<string>();
  for (const [i] of sites.entries()) {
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
  const newCuts = sites.flatMap((_, i) => (i < 5 || i >= 15 ? [] : [...sequence(i + 1, false), ...sequence(i + 1, true)]));
  assert.equal(newCuts.length, 204);
  assert.equal(newCuts.filter((c) => c.voice).length, 145);
  const later = [16, 17, 18].flatMap((stop) => [...sequence(stop, false), ...sequence(stop, true)]);
  assert.equal(later.length, 61);
  assert.equal(later.filter((c) => c.voice).length, 55);
  assert.equal(sequence(1, false).at(-1)?.speaker, 'Brannoc');
});

test('only the five banquet cues use the feast movie and each jump lands inside its shot', () => {
  const lines = sites.flatMap((_, i) => [...sequence(i + 1, false), ...sequence(i + 1, true)]);
  const film = lines.filter((cue) => feastShot(cue));
  assert.deepEqual(
    film.map((cue) => cue.id),
    ['1b0-1', '1b0-2', '1b1-0', '1b1-1', '1b1-2'],
  );
  let next = 0;
  for (const cue of film) {
    const shot = feastShot(cue)!;
    assert.equal(shot.start * 24, next);
    assert.ok(shot.still >= shot.start && shot.still < shot.start + shot.duration);
    next += shot.duration * 24;
    const words = 'Revised scene';
    assert.equal(feastShot({ ...cue, words, voice: voiceFile(cue.speaker, words) }), undefined);
  }
  assert.equal(next, 568);
  const movie = readFileSync(new URL('../public/campaign/kingsbell-feast.mp4', import.meta.url));
  assert.equal(movie.toString('ascii', 4, 8), 'ftyp');
  const header = movie.indexOf('mvhd');
  assert.ok(header > 0 && header < movie.indexOf('mdat'));
  const seconds = movie.readUInt32BE(header + 20) / movie.readUInt32BE(header + 16);
  assert.ok(Math.abs(seconds - next / 24) < 1 / 24);
});

test('every campaign line and battle call is recorded or listed as awaiting its take, and script edits invalidate stale takes', () => {
  const folder = new URL('../public/voice/edrun/', import.meta.url);
  const files = sites
    .flatMap((_, i) => [...sequence(i + 1, false), ...sequence(i + 1, true)])
    .map((c) => c.voice)
    .filter(Boolean);
  assert.equal(yardLines.length, routes.length);
  const calls = [...yardLines, ...Object.values(battleLines).flat(), ...Object.values(turningPoints).flat(),
    ...Object.values(sights).flat().map((s) => s.line),
    ['Teodor', 'With me!'], ['Varen', 'With me!'], ['Teodor', 'Patch it, quickly!']];
  files.push(...calls.map(([who, line]) => voiceFile(who, line)));
  assert.deepEqual(new Set(files), new Set([...recordings, ...awaiting]));
  for (const file of awaiting) assert.ok(!recordings.has(file), file + ' is recorded and still listed as awaiting');
  assert.notEqual(voiceFile('Varen', 'Then why?'), voiceFile('Varen', 'Then why, Father?'));
  const wanted = [...recordings].map((n) => n + '.mp3').sort();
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

test('the Wolf Road film covers one encounter, with separate audio and a live fallback', () => {
  const all = sites.flatMap((_, i) => [...sequence(i + 1, false), ...sequence(i + 1, true)]);
  const road = all.filter((cue) => filmSource(cue) === '/campaign/wolf-road.mp4');
  assert.deepEqual(road.map((c) => c.id), ['6b0-0', ...Array.from({ length: 12 }, (_, i) => '6b1-' + i)]);
  assert.equal(filmShot(road[0]), undefined);
  let next = 0;
  for (const cue of road.slice(1)) {
    const clip = filmShot(cue)!;
    assert.equal(clip.start * 24, next);
    assert.ok(clip.still > clip.start && clip.still < clip.start + clip.duration);
    next += Math.round(clip.duration * 24);
    const words = 'A different reading';
    const changed = { ...cue, words, voice: voiceFile(cue.speaker, words) };
    assert.equal(filmShot(changed), undefined);
    assert.equal(filmSource(changed), undefined);
  }
  for (const cue of all.filter((cue) => !road.includes(cue))) {
    assert.equal(filmShot(cue), feastShot(cue));
    if (feastShot(cue)) assert.equal(filmSource(cue), '/campaign/kingsbell-feast.mp4');
  }
  const bytes = readFileSync(new URL('../public/campaign/wolf-road.mp4', import.meta.url));
  const header = bytes.indexOf('mvhd');
  assert.ok(header > 0 && header < bytes.indexOf('mdat'));
  assert.equal(bytes.readUInt32BE(header + 20) / bytes.readUInt32BE(header + 16), next / 24);
});
