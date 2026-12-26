// Trying a lost siege again from the first wave, with the castle that was built for it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BREATH, longScenario, newVillage, practiced, readLong, rewound } from '../src/sim/village.ts';
import { applyResult, newSurvival, parseSurvival } from '../src/sim/survival.ts';
import type { FromWorker, ToWorker } from '../src/sim/worker.ts';

test('the Long Siege writes the village down once, just before the first raid, and starts again from there', { timeout: 60000 }, async () => {
  const { village, blueprint } = newVillage('normal', 5);
  Object.assign(village, { next: 2, time: 93, stock: { wood: 77, stone: 12, food: 34 }, known: ['gates'] });
  blueprint.pieces.push({ id: 'post-1', kind: 'post', x: 0, y: 1.2, z: 5, yaw: 0 });
  const said: FromWorker[] = [];
  let tick = 0;
  const worker = { crypto: globalThis.crypto, performance, onmessage: null as unknown as (e: { data: ToWorker }) => Promise<void>,
    postMessage: (m: FromWorker) => { said.push(m); if (m.t === 'batch') tick = m.tick; } };
  const old = Object.getOwnPropertyDescriptor(globalThis, 'self');
  Object.defineProperty(globalThis, 'self', { value: worker, configurable: true });
  try {
    await import('../src/sim/worker.ts');
    await worker.onmessage({ data: { t: 'start', run: 1, blueprint, scenario: longScenario(village) } });
    await worker.onmessage({ data: { t: 'advance', run: 1, to: 300 } });
    while (tick < 300 && !said.some(m => m.t === 'error')) await new Promise(r => setTimeout(r, 5));
    assert.deepEqual(said.filter(m => m.t === 'error'), []);
    const firsts = said.filter(m => m.t === 'saved' && m.dawn);
    assert.equal(firsts.length, 1);
    assert.ok(said.some(m => m.t === 'batch' && m.ledger?.wave === 1), 'the first wave did come');
    const saved = firsts[0] as Extract<FromWorker, { t: 'saved' }>, l = rewound(readLong(JSON.parse(JSON.stringify({ village: saved.village, blueprint: saved.blueprint }))));
    assert.equal(l.village.wave, 0);
    assert.deepEqual(l.village.raid, []);
    assert.equal(l.village.next, BREATH);
    assert.ok(Math.abs(l.village.time - (95 - BREATH)) < 0.1, `clock at ${l.village.time}`);
    assert.ok(l.village.stock.wood >= 77 && l.village.known.includes('gates'));
    assert.ok(l.blueprint.pieces.some(p => p.id === 'post-1'));
    assert.equal(l.blueprint.units.length, blueprint.units.length);
  } finally {
    await worker.onmessage({ data: { t: 'stop' } });
    if (old) Object.defineProperty(globalThis, 'self', old);
    else Reflect.deleteProperty(globalThis, 'self');
  }
});

test('a wave to practice comes without the raid before it, and the mark is saved', () => {
  const l = newVillage('normal', 5, 'zombies');
  Object.assign(l.village, { wave: 6, next: 0.01, time: 600, raid: [{ type: 'zombie', x: 0, z: 0, hp: 2, cap: 7 }], waiting: [{ type: 'zombear', tough: 0 }], zombieReserve: 4 });
  const { village } = readLong(JSON.parse(JSON.stringify(practiced(l))));
  assert.equal(village.practice, true);
  assert.equal(village.wave, 6);
  assert.equal(village.next, BREATH);
  assert.deepEqual([village.raid, village.machines, village.waiting, village.zombieReserve], [[], [], undefined, undefined]);
  assert.equal(readLong(JSON.parse(JSON.stringify(rewound(l)))).village.practice, undefined);
});

test('a practiced Survival siege keeps its mark through saving and through the next wave', () => {
  const s = parseSurvival(JSON.stringify({ ...newSurvival('normal', 7), practice: true }));
  assert.equal(s.practice, true);
  const next = applyResult(s, { won: true, reason: '', tick: 600, events: [], survey: { pieces: [], fastenings: [], units: [], rubble: [] } });
  assert.equal(next.wave, 2);
  assert.equal(parseSurvival(JSON.stringify(next)).practice, true);
  assert.equal(parseSurvival(newSurvival('normal', 7)).practice, undefined);
});
