import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { dornakStage } from './dornakStage.ts';
import { DEED, DORNAK_POSE, LANDS, type Deed } from '../src/sim/dornak.ts';
import { read } from '../src/game/view/dornakClips.ts';
import { CLIPS } from '../src/game/view/dornak-data.ts';

const x = new T.Vector3(), seen = (label: string, ...v: number[]) => { if (process.env.SHOW) console.log(label, v.map(n => n.toFixed(3)).join(' ')); };
/** Stands, then does one thing from tick 120 on. */
const doing = (k: Deed) => dornakStage(120 + DEED[k] + 60, t => [0, Math.min(t, 90) / 60, 0, t >= 120 && t < 120 + DEED[k] ? DORNAK_POSE[k] + Math.min(.99, (t - 120) / DEED[k]) : 0]);
const span = (a: number[]) => Math.max(...a) - Math.min(...a);

test('the walk and the charge of the Dornak close on themselves, and what it does standing begins and ends as it stands', () => {
  const most = (a: ArrayLike<number>, b: (i: number) => number) => Array.from(a).reduce((w, v, i) => Math.max(w, Math.abs(v - b(i))), 0);
  for (const k of ['Walk', 'Charge'] as const) { const from = Float64Array.from(read(k, 0)); assert.ok(most(read(k, 1), i => from[i]) < .002, `${k} jumps where it starts again`); }
  for (const k of ['Ram', 'Toss', 'Tail', 'Stomp', 'Bellow'] as const) for (const u of [0, 1]) assert.ok(most(read(k, u), () => 0) < .02, `${k} is ${most(read(k, u), () => 0).toFixed(3)} off at ${u}`);
  for (const k of Object.keys(CLIPS) as (keyof typeof CLIPS)[]) assert.ok(read(k, .5).every(Number.isFinite));
});

test('the platform pitches less than a hand\'s breadth from end to end as the Dornak walks', async () => {
  const s = await dornakStage(420, t => [0, t / 60, 0]), nose: number[] = []; for (let t = 200; t < 400; t += 2) { s.draw(t); nose.push(x.set(0, 0, 1).applyQuaternion(s.rig().turn[s.rig().id.deck]).y); }
  seen('deck', span(nose)); assert.ok(span(nose) < .08, `its ends go up and down by ${span(nose).toFixed(3)} m a metre`);
});

test('it hooks a man from below: its head is still low as the blow lands, and high above him a fifth of a second later', async () => {
  const s = await doing('toss'), at = 120 + LANDS * DEED.toss, y = (t: number) => { s.draw(Math.round(t)); return s.joint('jaw').y; }; seen('toss', y(at - 12), y(at), y(at + 12));
  assert.ok(y(at) < 1.35, `its snout is ${y(at).toFixed(2)} m up when it strikes`); assert.ok(y(at + 12) > y(at) + .5, `and rises ${(y(at + 12) - y(at)).toFixed(2)} m`);
});

test('its tail is wound up to one side, comes across at the height of a man, and does not hang while it does', async () => {
  const s = await doing('tail'), at = 120 + LANDS * DEED.tail, tip = (t: number) => { s.draw(Math.round(t)); return s.joint('tail4').clone(); }, y: number[] = [], xs: number[] = []; for (let t = 130; t < 200; t += 2) { const p = tip(t); xs.push(p.x); if (Math.abs(t - at) < 10) y.push(p.y); }
  seen('tail', span(xs), Math.min(...y), Math.max(...y)); assert.ok(span(xs) > 2.6, `it sweeps ${span(xs).toFixed(2)} m`); assert.ok(Math.min(...y) > .9, `it is down to ${Math.min(...y).toFixed(2)} m as it strikes`);
});

test('kneeling, it folds one foreleg while the other still holds it up', async () => {
  const s = await doing('kneel'), lifts = (n: string) => { const y = (t: number) => { s.draw(t); return s.joint(n).y; }, from = y(118); let t = 120; while (t < 200 && y(t) < from + .06) t++; return t - 120; }, [l, r] = [lifts('toesL'), lifts('toesR')];
  seen('feet', l, r); assert.ok(Math.abs(l - r) >= 12, `its forefeet leave the ground at ${l} and ${r}`);
});
