import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { onward, play } from '../src/game/sound.ts';
import { useGame } from '../src/game/store.ts';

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

test('a faint sound does not swallow a loud one of its kind that comes right after it, but two alike are still one', async () => {
  const heard: number[] = [], node = () => ({ connect: (to: unknown) => to, gain: { value: 0 }, pan: { value: 0 }, threshold: { value: 0 }, ratio: { value: 0 }, playbackRate: { value: 1 }, start() {} });
  const g = globalThis as Record<string, unknown>, was = [g.AudioContext, g.document, g.fetch], on = useGame.getState().sound;
  g.AudioContext = class { currentTime = 1; state = 'running'; destination = {}; createDynamicsCompressor = node; createStereoPanner = node; createBufferSource = node; decodeAudioData = async () => ({}); createGain() { const n = node(), gain = { set value(v: number) { heard.push(v); } }; return { ...n, gain }; } };
  g.document = { baseURI: 'http://localhost/' }; g.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) });
  try { useGame.setState({ sound: true }); for (const v of [.03, .04, .68, .7]) play('mail', v); await new Promise(f => setTimeout(f, 20)); assert.deepEqual(heard.filter(v => v !== .8), [.03, .68]); }
  finally { [g.AudioContext, g.document, g.fetch] = was; useGame.setState({ sound: on }); }
});
