import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { onward } from '../src/game/sound.ts';

test('steps noted in one picture are heard after the next move of the clock, also when that picture is drawn twice', () => {
  const noted = ['step'], heard: string[] = [], play = (w: readonly string[]) => { heard.push(...w); };
  onward(10, 10, noted, play); assert.deepEqual([heard, noted], [[], ['step']]);
  onward(10, 11, noted, play); assert.deepEqual([heard, noted], [['step'], []]);
  noted.push('step'); onward(11, 5, noted, play); assert.deepEqual([heard, noted], [['step'], []], 'a jump back is silent');
});

test('every take has a file', async () => {
  const src = await import('node:fs/promises').then(f => f.readFile(new URL('../src/game/sound.ts', import.meta.url), 'utf8')), dir = new URL('../public/sfx/', import.meta.url);
  const table = src.match(/const TAKES = \{([\s\S]*?)\} as const/)![1], skip = src.match(/FILES[^=]*= \{(.*)\};/)![1];
  const names = [...table.matchAll(/'?([a-z-]+)'?: (\d)/g)]; assert.ok(names.length > 30 && readdirSync(dir).length > 60);
  for (const [, n, count] of names) for (let i = 1; i <= +count; i++) if (!new RegExp(`${n}: \\[`).test(skip)) assert.ok(existsSync(new URL(`${n}-${i}.mp3`, dir)), `${n}-${i}`);
});
