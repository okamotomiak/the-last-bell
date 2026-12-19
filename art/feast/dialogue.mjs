// Working directory is a scratch folder. No network access or synthesis.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sequence } from '../../src/game/campaign/reel.ts';

// Both acts share a few words. Each voice key needs one recording and one track.
const later = process.argv.includes('--later');
const stops = later ? [6,7,8,9,10,11,12,13,14,15] : [1,2,5,3,4];
const lines = stops.flatMap((n) => [...sequence(n, false), ...sequence(n, true)]).filter((c) => c.voice);
const cues = [...new Map(lines.map(c => [c.voice, c])).values()];
const tracks = new URL('../../src/game/campaign/speech.json', import.meta.url);
if (process.argv[2] === 'prepare') {
  fs.mkdirSync('take', { recursive: true });
  fs.writeFileSync('cuts.json', JSON.stringify(cues));
  for (const { voice } of cues) {
    const file = fileURLToPath(new URL('../../public/voice/edrun/' + voice + '.mp3', import.meta.url));
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-i',
      file,
      '-af',
      'adelay=260,apad=pad_dur=0.12',
      '-ac',
      '1',
      '-ar',
      '16000',
      'take/' + voice + '.wav',
    ]);
  }
  process.exit(0);
}
if (process.argv[2] !== 'pack') throw Error('Expected prepare or pack');
// Jaw opening, lip rounding, width, teeth, tongue. Coarticulate over
// adjacent frames, keeping bilabial closures intact.
const vocab = {
  sil: [0, 0, 0, 0, 0],
  PP: [0, 0, -0.16, 0, 0],
  FF: [0.135, 0.01, 0.28, 1, 0],
  TH: [0.28, 0, 0.28, 0.76, 1],
  DD: [0.235, 0.02, 0.32, 0.84, 0.38],
  kk: [0.42, 0.02, 0.26, 0.32, 0],
  CH: [0.21, 0.43, 0, 0.92, 0],
  SS: [0.16, 0, 0.7, 1, 0],
  nn: [0.24, 0, 0.32, 0.52, 0.54],
  RR: [0.35, 0.61, 0.06, 0.2, 0.1],
  aa: [0.96, 0.04, 0.42, 0.36, 0.18],
  E: [0.58, 0, 0.84, 0.62, 0.16],
  ih: [0.37, 0, 1, 0.85, 0.13],
  oh: [0.75, 0.83, 0, 0.14, 0],
  ou: [0.43, 1, 0, 0.05, 0],
  UNK: [0.32, 0.1, 0.18, 0.35, 0.1],
};
// Keep the other recording session intact when rebaking one group.
const all = JSON.parse(fs.readFileSync(tracks, 'utf8'));
for (let { voice: k } of cues) {
  const path = 'take/';
  let { frames } = JSON.parse(fs.readFileSync(path + k + '.json'));
  let at = frames.map((x) =>
    [0, 1, 2, 3, 4].map((a) => Object.entries(x).reduce((acc, [id, v]) => acc + v * vocab[id][a], 0)),
  );
  let result = at.map((p, i) =>
    p.map((_, j) => {
      const close = frames[i].PP || 0;
      let value = (j === 1 ? [0.08, 0.42, 0.4, 0.1] : [0.19, 0.49, 0.28, 0.04]).reduce(
        (acc, w, l) => acc + w * (at[i + l - 1]?.[j] || 0),
        0,
      );
      if (j === 0) value = Math.min(1, value * 1.12 * (1 - close ** 1.6));
      if (j === 1) value *= 1 - 0.92 * close;
      if (j > 2) value *= 1 - close;
      if (i < 3 || i > frames.length - 3) return 0;
      return Math.round(100 * value);
    }),
  );
  if (!result.some((r) => r[0] > 15)) throw Error(k);
  // The recognizer hears only the last syllable of "Teodor..." in the
  // rebuke. Match the opening dental and stressed vowel to frames 7–14.
  if (k === 'aldwyn-im13d1')
    result.splice(
      5,
      10,
      [4, 0, 1, 16, 6],
      [13, 0, 9, 48, 32],
      [27, 0, 27, 70, 29],
      [42, 0, 51, 69, 15],
      [55, 0, 66, 64, 11],
      [59, 2, 63, 51, 9],
      [49, 6, 53, 50, 14],
      [34, 10, 26, 58, 28],
      [20, 13, 16, 62, 32],
      [22, 24, 9, 44, 23],
    );
  all[k] = result;
}
fs.writeFileSync(
  tracks,
  '{\n' +
    Object.entries(all)
      .map(([k, v]) => '  "' + k + '": ' + JSON.stringify(v))
      .join(',\n') +
    '\n}\n',
);
