import test from 'node:test';
import assert from 'node:assert/strict';
import { HALF, KEY, Murk, SIZE, heap, raised } from '../src/game/view/murk.ts';
import { MOODS, moodOf } from '../src/game/view/mood.ts';
import { HZ, QP, STRIDE } from '../src/sim/tune.ts';
import type { Recording } from '../src/game/recording.ts';

/** One man who runs along x at the given speed, and a wall that falls after three seconds. */
const battle = (speed: number, seconds = 10) => {
  const frames = Array.from({ length: seconds * HZ / 2 }, (_, i) => { const xf = new Int32Array(STRIDE); xf[0] = (-10 + speed * i * 2 / HZ) * QP; xf[1] = .9 * QP; xf[6] = 1; return { tick: i * 2, n: 1, xf }; });
  return { id: 1, scenario: { terrain: [] }, blueprint: { pieces: [], fastenings: [] }, bodies: [{ kind: 'unit', id: 'raider-1', slot: 0, dims: [.3, .9, .3], born: 0, died: Infinity, side: 'raid', type: 'footman' }], frames, events: [{ type: 'wrecked', id: 'house-1', tick: 3 * HZ, pos: [5, 0, 5] }], notes: [], aims: [], shots: [], commands: [], result: null, ended: true } as unknown as Recording;
};
const seen = (r: Recording, tick: number, m = new Murk(), wind: [number, number] = [2, 1]) => { m.fill(r, tick, wind, 1); return [...(m.map.image.data as unknown as Uint16Array)]; };
test('the same tick has the same dust, played, jumped to or watched live', () => {
  const r = battle(3), a = new Murk(); let played: number[] = []; for (let t = 0; t <= 400; t += 1.7) played = seen(r, t, a); played = seen(r, 401, a);
  assert.deepEqual(played, seen(r, 401)); const back = new Murk(); seen(r, 590, back); assert.deepEqual(seen(r, 401, back), played, 'going back');
  assert.deepEqual(seen({ ...r, frames: r.frames.filter(f => f.tick <= 402) }, 401), played, 'live, with nothing after it yet'); assert.ok(a.most > 0);
});
test('dust comes and goes without a jump', () => {
  const r = battle(3), m = new Murk(); let last = 0; for (let t = 0; t < 590; t++) { m.fill(r, t, [2, 1], 1); assert.ok(Math.abs(m.most - last) < .12, `tick ${t}: ${last} to ${m.most}`); last = m.most; }
});
test('a walk raises none, rain lays it, and clean air is told apart', () => {
  const calm = battle(.5); calm.events.length = 0; const m = new Murk(); m.fill(calm, 200, [2, 1], 1); assert.equal(m.most, 0);
  m.fill(battle(3), 150, [2, 1], 1); assert.ok(m.most > 0); m.fill(battle(3), 150, [2, 1], 0); assert.equal(m.most, 0); m.fill(battle(3), 150, [2, 1], 1); m.fill(null, 0, [2, 1], 1); assert.equal(m.most, 0);
});
test('a heap spreads but does not grow, and smoke of a fire lies downwind', () => {
  const total = (r: number) => { const g = new Float32Array(SIZE * SIZE * 2); heap(g, 1, 2, r, 5); return g.reduce((a, b) => a + b); }; assert.ok(Math.abs(total(2) / total(5) - 1) < .06, `${total(2)} ${total(5)}`);
  const m = new Murk(); m.fill(null, 0, [4, 0], 1, [{ x: 0, y: 0, z: 0, k: 1, r: .5 }], 1); const d = m.map.image.data as unknown as Uint16Array, at = (x: number) => d[(Math.floor(HALF / (2 * HALF / SIZE)) * SIZE + Math.floor((x + HALF) / (2 * HALF / SIZE))) * 2 + 1]; assert.ok(at(5) > at(-5)); assert.equal(at(-8), 0); assert.ok(KEY > 0);
});
test('what throws up dust', () => { assert.equal(raised({ type: 'hurt' } as never), null); const b = raised({ type: 'blast', power: 2 } as never)!; assert.ok(b[1] > b[0]); });
test('dawn is mistier than day, wind clears it, and the Long Siege turns by and by', () => {
  assert.equal(moodOf({ w: { sky: 'day' } }).mist, 0); const calm = moodOf({ w: { sky: 'dawn', wind: [1, 0] } }).mist; assert.equal(calm, MOODS.dawn.mist); assert.ok(moodOf({ w: { sky: 'dawn', wind: [6, 0] } }).mist < calm);
  assert.ok(moodOf({ w: { sky: 'day' }, s: { snow: true } }).mist > 0); let last = 0; for (let i = 0; i <= 10; i++) { const m = moodOf({ w: { sky: 'day' }, turn: { rain: i / 10, dusk: 0 } }).mist; assert.ok(m >= last && m - last < .004); last = m; } assert.ok(Math.abs(last - MOODS.storm.mist) < 1e-9);
});
test('each weather keeps its own light: no picture is pushed far, and wind clears the mist', () => {
  for (const sky of ['day', 'dawn', 'dusk', 'night', 'storm']) for (const snow of [false, true]) {
    const m = { ...moodOf({ w: { sky, wind: [0, 0] }, s: { snow } }) }; assert.ok(m.lift > .85 && m.lift < 1.2 && m.contrast > .85 && m.contrast < 1.1 && m.colour > .8 && m.colour < 1.1, sky);
    assert.ok(moodOf({ w: { sky, wind: [9, 0] }, s: { snow } }).mist <= m.mist);
  }
  assert.equal(moodOf({ w: { sky: 'day' } }).mist, 0, 'a plain day pays for no mist'); assert.ok(moodOf({ w: { sky: 'dawn' } }).mist > 0);
  const half = { ...moodOf({ w: { sky: 'day' }, turn: { rain: .5, dusk: 0 } }) }; assert.ok(half.mist > 0 && half.mist < moodOf({ w: { sky: 'storm' } }).mist, 'weather that is on its way comes in bit by bit');
});
