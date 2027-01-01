// The ground of a yard goes on from building to the siege and back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newRecording } from '../src/game/recording.ts';
import { groundOf } from '../src/game/view/ground.ts';
import { World } from '../src/game/view/world.ts';
import type { Blueprint, Piece, Scenario } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import type { SimEvent } from '../src/sim/tune.ts';

const run = (s: Scenario, pieces: Piece[] = []) => newRecording(1, { ...s.starter, pieces } as Blueprint, s).scenario;
const ditch = (x: number): Piece => ({ id: `moat-${x}`, kind: 'moat', x, y: 0, z: 4, yaw: 0 });

test('a run stands on the ground of the yard it was started from, and so does the yard afterwards', () => {
  for (const id of ['sandbox', 'lantern', 'narrows', 'edrun-harl']) { const s = SCENARIOS[id], g = groundOf(s), r = run(s); assert.notEqual(r, s, 'a run has a scenario of its own'); assert.equal(groundOf(r), g, id); assert.equal(groundOf(s), g); assert.equal(groundOf(run(s)), g); }
  const a = SCENARIOS.sandbox, was = groundOf(a); groundOf(SCENARIOS.narrows); assert.equal(groundOf(a), was); assert.equal(groundOf(run(a)), was, 'also after a look at another yard');
});
test('ditches do not make it another ground, and are not in it either, also when they are filled while it plays', () => {
  const s = SCENARIOS.sandbox, g = groundOf(s), r = run(s, [ditch(0), ditch(1.2)]); assert.equal(r.moats?.length, 2); assert.equal(groundOf(r), g); r.moats = undefined; assert.equal(groundOf(r), g);
  const first = { ...run({ ...s, seed: 987654 }, [ditch(0)]) }; assert.deepEqual(groundOf(first).moats, [], 'nor when a run is the first that is seen of a yard');
});
test('another yard, other weather and other water are another ground', () => {
  const s = SCENARIOS.narrows, g = groundOf(s); for (const o of [{ ...s, terrain: [] }, { ...s, weather: { sky: 'storm' as const, rain: .8, wind: [1, 0] as [number, number] } }, { ...s, moats: [{ x0: 0, x1: 1, z0: 0, z1: 1 }] }, SCENARIOS.sandbox]) assert.notEqual(groundOf(o), g);
});
test('what a run did to the ground is gone when there is no run', () => {
  const w = new World(SCENARIOS.sandbox, false) as unknown as { tracks(m: SimEvent[], t: number): void; dig(r: object[]): void; scars: { count: number }; bankParts: unknown[]; dispose(): void }, mark = (tick: number) => ({ tick, t: tick / 60, type: 'mark', id: '', pos: [1, 0, 1], observed: 'path' }) as unknown as SimEvent;
  w.tracks([mark(5), mark(9)], 20); assert.ok(w.scars.count > 0); w.dig([{ x0: 0, x1: 1, z0: 3, z1: 4 }]); assert.ok(w.bankParts.length); w.tracks([], 0); w.dig([]); assert.equal(w.scars.count, 0); assert.equal(w.bankParts.length, 0); w.dispose();
});
