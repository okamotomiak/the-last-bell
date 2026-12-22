import test from 'node:test';
import assert from 'node:assert/strict';
import { fateAt, fateOf, goreCues, parted, type Fate } from '../src/game/view/gore.ts';
import { newRecording, type Recording } from '../src/game/recording.ts';
import { QP, STRIDE, type BodyMeta } from '../src/sim/tune.ts';
import type { Harm, Part } from '../src/sim/wounds.ts';

const many = (by: Partial<BodyMeta>, part: Part, how: Harm, victim = 'footman', why = 'Struck') =>
  Array.from({ length: 300 }, (_, i) => fateOf({ tick: i, part, how, yaw: 0 }, by as BodyMeta, why, victim, i * 31));
const some = (list: Fate[], f: (x: Fate) => unknown) => list.filter(f).length;

test('each cause of death leaves its own kind of ruin', () => {
  const rock = many({ kind: 'boulder' }, 'body', 'blow');
  assert.ok(some(rock, f => f.flat) > 100 && some(rock, f => f.half) > 40 && some(rock, f => f.neck !== undefined) > 60);
  assert.ok(some(many({ kind: 'stone' }, 'head', 'blow'), f => f.burst) > 100);
  assert.equal(some(many({ kind: 'engine' }, 'legL', 'blow', 'footman', 'Cut by stone chips'), f => parted(f) || f.flat || f.cues.length), 0);
  assert.ok(some(many({ kind: 'trap', type: 'pit' }, 'body', 'spike', 'footman', 'Fell into Pit 01'), f => f.broken.legL !== undefined) === 300);
  assert.equal(some(many({}, 'body', 'spike', 'footman', 'Fell into the moat'), f => f.cues.length), 0);
  assert.ok(some(many({ kind: 'unit', type: 'knight' }, 'body', 'cut'), f => f.half) > 80);
  assert.equal(some(many({ kind: 'unit', type: 'footman' }, 'body', 'cut'), f => parted(f) || f.flat), 0);
  assert.ok(some(many({ kind: 'unit', type: 'warg' }, 'legL', 'cut'), f => f.off === 'legL') > 200);
  assert.ok(some(many({ kind: 'engine', type: 'ballista' }, 'body', 'bolt'), f => f.half) > 120);
  for (const how of ['arrow', 'burn', 'spike'] as const) assert.equal(some(many({ kind: 'unit' }, 'legL', how), f => parted(f) || f.flat || f.cues.length), 0);
  assert.equal(some(many({ kind: 'boulder' }, 'body', 'blow', 'troll'), f => f.flat || f.half), 0);
});
test('a limb that is gone is not also broken, and a burst head has no neck to snap', () => {
  for (const part of ['head', 'armL', 'legR'] as const) for (const by of [{ kind: 'boulder' }, { kind: 'unit', type: 'troll' }] as Partial<BodyMeta>[])
    for (const f of many(by, part, 'blow')) { assert.ok(!f.off || !(f.off in f.broken)); assert.ok(!f.burst || f.off !== 'head'); }
});

/** One raider shot dead on a wall at tick 60, falling 5 m, then resting. */
function drop(frames: number, height = 5): Recording {
  const r = newRecording(1, { pieces: [], fastenings: [] } as never, { terrain: [] } as never);
  r.bodies = [{ slot: 0, id: 'a', parent: null, kind: 'unit', type: 'footman', dims: [0.27, 0.6, 0.27], born: 0, died: Infinity, frame: false, cut: [false, false] }];
  r.events = [{ tick: 60, type: 'down', id: 'a', contacts: [], observed: '', pos: [0, height, 0], inferred: 'Hit by an arrow' }];
  r.wounds = [{ tick: 60, id: 'a', part: 'body', how: 'arrow', by: 'b', yaw: 0, pitch: 0, last: true }];
  for (let i = 0; i < frames; i++) { const s = Math.max(0, i * 3 - 60) / 60, xf = new Int16Array(STRIDE); xf[1] = QP * Math.max(0.3, height - 4.9 * s * s); r.frames.push({ tick: i * 3, n: 1, xf } as never); }
  return r;
}
test('a body falling off a wall breaks its legs where it lands, live or on a rewind', () => {
  const full = drop(80), f = fateAt(full, 'a', 200)!;
  assert.ok(f.landed! > 110 && f.landed! < 130 && f.broken.legL === f.landed && f.broken.legR === f.landed);
  assert.equal(fateAt(full, 'a', 59), undefined);
  assert.equal(goreCues(full, 0, 100).length, 0);
  assert.ok(goreCues(full, 100, 200).some(c => c.name === 'bone'));
  const live = drop(30); assert.equal(fateAt(live, 'a', 87), undefined);
  live.frames.push(...drop(80).frames.slice(30)); assert.equal(fateAt(live, 'a', 200)?.landed, f.landed);
  const wet = drop(80); wet.events[0].inferred = 'Fell into the moat'; assert.equal(fateAt(wet, 'a', 200), undefined);
  assert.equal(fateAt(drop(80, 1.5), 'a', 200), undefined);
});
