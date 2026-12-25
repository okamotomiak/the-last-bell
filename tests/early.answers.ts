// Proven designs for challenges 1 to 6: the answer, another way to win, and good ideas that fail.
import { EARLY } from '../src/sim/challenges/early.ts';
import { plan, row, type Put, type PutUnit } from '../src/sim/layout.ts';
import type { Blueprint, FastenKind } from '../src/sim/model.ts';

/** Pieces, fastening, people. Kept apart from the blueprint so a test or a search can nudge them. */
export interface Design { p: Put[]; f?: FastenKind; u?: PutUnit[]; m?: boolean }
export const build = (id: string, d: Design, seed = EARLY[id].seed): Blueprint => plan({ ...EARLY[id], seed }, d.p, d.f ?? 'rope', d.u, d.m);
const at = (kind: PutUnit[0], z: number, ...xs: number[]): PutUnit[] => xs.map(x => [kind, x, z]);
const tied = (z: number): Put[] => [...row('post', 9, -3.1, 0.775, z), ...row('beam', 2, -1.3, 2.6, z)];
const braced = (...i: number[]): Put[] => [...tied(-1), ...i.map((k): Put => ['brace', -3.1 + 0.775 * k, -2.14, -90, 45])];
const palisade = (z: number) => row('post', 7, -2.325, 0.775, z), deck = (z: number) => row('plank', 2, -1.26, 2.52, z);
const flat = (n: number, z: number) => row('stone', n, -0.54 * (n - 1), 1.08, z), end = (z: number) => row('stone', 8, -2.38, 0.68, z, 90);
// two courses: anyone on foot gets over one
const door: Put[] = [['stone', -0.5, -3], ['stone', 0.5, -3], ['stone', -0.5, -3], ['stone', 0.5, -3]], logs = (n: number): Put[] => Array.from({ length: n * 6 }, (_, i): Put => ['beam', 0, +(-5.83 + (i % 6) * 0.31).toFixed(2)]);

export const DESIGNS: Record<string, { best: Design; other: Design; wrong: (Design & { why: string })[] }> = {
  timber: {
    best: { p: tied(-2.4) },
    other: { p: [...row('post', 9, -3.1, 0.775, -2.4), ...row('post', 8, -2.7, 0.775, -3.2)] },
    wrong: [
      { why: 'iron holds, so the posts split instead', p: row('post', 9, -3.1, 0.775, -2.4), f: 'iron' },
      { why: 'only half the row is tied together', p: [...row('post', 9, -3.1, 0.775, -2.4), ['beam', -1.3, -2.4]] },
    ],
  },
  steps: {
    best: { p: [...end(-3), ...flat(5, -3)] },
    other: { p: [...flat(5, -3), ...flat(5, -3), ...flat(5, -3)] },
    wrong: [
      { why: 'one course on the top step: they climb over it', p: end(-3) },
      { why: 'two courses longways, still too light', p: [...flat(5, -3), ...flat(5, -3)] },
      { why: 'low on the stair, so later stones fly over it into the bell', p: [...end(-1.15), ...end(-1.15)] },
    ],
  },
  lean: {
    best: { p: braced(1, 2, 3, 4, 5, 6) },
    other: { p: [...tied(-1), ...tied(-2)] },
    wrong: [
      { why: 'a log on the lawn stops the ram but not the stones', p: [...tied(-1), ['beam', 0, 0.4]] },
      { why: 'braces spread too thin', p: braced(0, 2, 4, 6, 8) },
      { why: 'iron without braces', p: tied(-1), f: 'iron' },
    ],
  },
  high: {
    best: { p: [...palisade(-1), ...deck(-1)], u: at('archer', -1, -1.8, -0.9, 0, 0.9, 1.8) },
    other: { p: [...palisade(-1), ...palisade(-1.9), ...deck(-1.9)], u: at('archer', -1.9, -1.8, -0.6, 0.6, 1.8) },
    wrong: [
      { why: 'five archers on the ground only see shields', p: palisade(-1), u: at('archer', -2.5, -2, -1, 0, 1, 2) },
      { why: 'twice the wood and nobody to shoot', p: [...palisade(-1), ...palisade(-1.9)] },
      { why: 'a deck with nobody on it', p: [...palisade(-1), ...deck(-1)] },
    ],
  },
  ladders: {
    best: { p: [...palisade(-0.6), ['plank', 0, -0.6]], u: at('guard', -0.6, -3.9, 0, 3.9) },
    other: { p: [], u: [...at('guard', -1, -2.2, -1.1, 0, 1.1, 2.2), ...at('guard', -2.2, -1.7, -0.6, 0.6, 1.7)] },
    wrong: [
      { why: 'everyone watches the gap and the ladders go up beside it', p: [...palisade(-0.6), ['plank', 0, -0.6]], u: at('guard', -0.6, -0.7, 0.7) },
      { why: 'guards on the ground come too late', p: palisade(-0.6), u: at('guard', -2, -0.7, 0.7) },
      { why: 'five cannot hold an open gap', p: [], u: at('guard', -1, -2.2, -1.1, 0, 1.1, 2.2) },
    ],
  },
  arch: {
    best: { p: [...door, ['arch', 0, -4.7], ['arch', 0, -5.45]], m: true },
    other: { p: [...door, ...logs(3)] },
    wrong: [
      { why: 'two layers of logs wear through', p: [...door, ...logs(2)] },
      { why: 'one arch alone is shaken apart', p: [...door, ['arch', 0, -4.6]], m: true },
    ],
  },
};
export const EARLY_ANSWERS: Record<string, { best: Blueprint; other: Blueprint; wrong: { why: string; bp: Blueprint }[] }> = Object.fromEntries(
  Object.entries(DESIGNS).map(([id, d]) => [id, { best: build(id, d.best), other: build(id, d.other), wrong: d.wrong.map(w => ({ why: w.why, bp: build(id, w) })) }]));
// A close call: about six seeds in ten win. This is one of them.
EARLY_ANSWERS.ladders.other.seed += 6;
