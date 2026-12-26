// The music of a film follows the battle: when it is quiet, who is winning, who has the bell, and how it ends.
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import test from 'node:test';
import type { Blueprint } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { headTick, newRecording, type Recording } from '../src/game/recording.ts';
import { Conductor, LOOP, moodAt, type Cue, type Mood } from '../src/game/score.ts';
import { defense } from './campaign-designs.ts';
import { RAPIER } from './lab.ts';

function fight(id: string, bp: Blueprint, secs: number): Recording {
  const sc = SCENARIOS[id], sim = new Simulation(RAPIER, id === 'edrun-bridge' ? { ...bp, seed: bp.seed + 5 } : bp, sc, {});
  try { while (!sim.ended && sim.tick < secs * 60) sim.step(); const d = sim.drain(), bodies: Recording['bodies'] = []; for (const b of d.bodies) bodies[b.slot] = b; return Object.assign(newRecording(1, bp, sc), d, { bodies, ended: true, result: sim.result ?? null }); } finally { sim.free(); }
}
const listen = (r: Recording) => { const band = new Conductor(), out: Cue[] = []; for (let t = 5; t < headTick(r); t += 6) { const q = band.hear(moodAt(r, t), t / 60); if (q) out.push(q); } return out; };
const held = fight('edrun-bridge', defense(SCENARIOS['edrun-bridge']), 200), bare = fight('edrun-bridge', { ...SCENARIOS['edrun-bridge'].starter, units: [] }, 200);

test('a battle that is held ends in victory and one that is lost in a lament', () => {
  const a = listen(held), b = listen(bare); if (process.env.SHOW) for (const [n, c, r] of [['held', a, held], ['bare', b, bare]] as const) console.log(n, r.result, c.map(q => `${q.at.toFixed(0)}s ${q.mood}`).join(', '));
  assert.equal(held.result?.won, true); assert.equal(a[0].mood, 'calm'); assert.equal(a.at(-1)!.mood, 'victory'); assert(a.some(q => q.mood === 'fierce'));
  assert.equal(bare.result?.won, false); assert.equal(b.at(-1)!.mood, 'defeat'); assert(b.some(q => q.mood === 'dark'));
  for (const c of [a, b]) for (let i = 1; i < c.length; i++) if (!['victory', 'defeat'].includes(c[i].mood)) assert(c[i].at - c[i - 1].at >= 8, 'it changes its mind too often');
});
test('the ending is not heard before it is seen', () => { for (const r of [held, bare]) assert(!['victory', 'defeat'].includes(moodAt(r, r.result!.tick - 1))); });
test('every change keeps the beat', () => {
  const band = new Conductor(), moods: Mood[] = ['calm', 'fierce', 'hope', 'fierce', 'dark', 'calm', 'fierce', 'victory']; let at = 0; const seen: Cue[] = [];
  for (const m of moods) { const q = band.hear(m, at)!; seen.push(q); assert(q.from >= 0 && q.from < LOOP[m]); assert(Math.abs((q.from - at) % 2) < 1e-9); at += 8.3; }
  assert.notEqual(Math.floor(seen[1].from / 2), Math.floor(seen[3].from / 2), 'a piece that comes back starts over');
});
test('every piece is there and as long as it says', () => { for (const [m, secs] of Object.entries(LOOP)) { assert.equal(secs % 2, 0); const size = statSync(new URL(`../public/music/film/${m}.mp3`, import.meta.url)).size; assert(Math.abs(size / 20000 - secs - .5) < .5, `${m} is ${size / 20000} s`); } });
