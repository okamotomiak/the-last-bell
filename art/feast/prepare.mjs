// Run from an empty render directory. The GLBs are the archived 125-model exports.
import { read } from '../tripo-source.mjs';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const source = process.argv[2];
const voices = fileURLToPath(new URL('../../public/voice/edrun/', import.meta.url));
mkdirSync('data', { recursive: true });
for (const name of ['axeman', 'ladder', 'archer', 'villager', 'footman', 'captain', 'cathedral-bell']) {
  const [{ p, uv, idx, tex }] = read(path.join(source, name + '.glb'));
  const xyz = [];
  for (let i = 0; i < p.length; i += 3) xyz.push([-p[i + 2], -p[i], p[i + 1] + 0.5]);
  writeFileSync('data/' + name + '.jpg', tex);
  writeFileSync('data/' + name + '.json', JSON.stringify([xyz, Array.from(uv), Array.from(idx)]));
}
for (const [i, file] of ['aldwyn-1mekys9', 'aldwyn-1mc4d81', 'teodor-1291wrn', null, 'aldwyn-im13d1'].entries()) {
  if (!file) continue;
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-y',
    '-i',
    path.join(voices, file + '.mp3'),
    '-ar',
    '16000',
    '-ac',
    '1',
    '-f',
    'f32le',
    'data/' + i + '.pcm',
  ]);
}
