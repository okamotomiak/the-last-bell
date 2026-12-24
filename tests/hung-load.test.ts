import assert from 'node:assert/strict';
import test from 'node:test';
import { POSE, frameAt, indexOf, pose } from '../src/game/recording.ts';
import { swingTurns } from '../src/game/hungLoad.ts';
import { battle } from './gore.lab.ts';

test('the ropes of a swinging log creak where it turns back, and at no other time', () => {
  const r = battle('swing-road', 1000), slot = indexOf(r).slot.get('beam-1')!, last = r.frames.at(-1)!.tick, hit = Math.min(...indexOf(r).down.values()), P = new Float32Array(POSE), x = (t: number) => { pose(r, slot, t, frameAt(r, t), P); return P[0]; };
  const heard: number[] = []; for (let t = hit; t < last; t++) if (swingTurns(r, t - 1, t)) heard.push(t);
  assert.ok(heard.length >= 4 && heard.length <= 8, `heard ${heard.map(t => t - hit)}`);
  for (const t of heard) { const at = [x(t - 26), x(t - 10), x(t + 6)], turned = Math.min(...[-20, -14, -8, -2, 4, 10].map(d => Math.abs(x(t + d) - x(t + d - 4)))); assert.ok(turned < .025, `${t - hit}: it is in full swing, ${at.map(v => v.toFixed(2))}`); }
});
