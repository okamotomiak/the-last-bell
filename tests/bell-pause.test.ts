import test from 'node:test';
import assert from 'node:assert/strict';
import type { Batch, FromWorker, ToWorker } from '../src/sim/worker.ts';
import { D } from './designs.ts';
import { SCENARIOS } from './yards.ts';
import { HZ } from '../src/sim/tune.ts';

test('auto-pause stops on the first ringing frame, ignores queued advances and resumes without repeating', { timeout: 20000 }, async () => {
  const worker = {
    crypto: globalThis.crypto, performance,
    onmessage: null as unknown as (event: { data: ToWorker }) => Promise<void>,
    postMessage: (_m: FromWorker) => {},
  };
  const old = Object.getOwnPropertyDescriptor(globalThis, 'self');
  Object.defineProperty(globalThis, 'self', { value: worker, configurable: true });
  const send = (data: ToWorker) => worker.onmessage({ data });
  const next = () => new Promise<Batch>((resolve, reject) => {
    worker.postMessage = m => {
      if (m.t === 'error') reject(new Error(m.message));
      if (m.t === 'batch' && (m.bellPause || m.result)) resolve(m);
    };
  });
  try {
    await import('../src/sim/worker.ts');
    const scenario = { ...SCENARIOS.timber, impacts: [], groups: [{ t: 0, count: 1 }] };
    const pause = next();
    await send({ t: 'start', run: 1, blueprint: D('timber', []), scenario });
    const forward = { t: 'advance', run: 1, from: 0, to: 40 * HZ, pauseOnBell: true } as const;
    await send(forward);
    const m = await pause;
    assert.ok(m.bellPause && !m.result);
    assert.equal(m.frames.at(-1)?.tick, m.tick);
    assert.equal(m.events.find(e => e.type === 'capture-start')?.tick, m.tick);
    const late: FromWorker[] = [];
    worker.postMessage = msg => late.push(msg);
    await send(forward);
    assert.equal(late.length, 0);
    const end = next();
    await send({ ...forward, from: m.tick });
    const verdict = await end;
    assert.equal(verdict.result?.tick, m.tick + 8 * HZ - 1);
    assert.ok(!verdict.bellPause);
  } finally {
    await send({ t: 'stop' });
    if (old) Object.defineProperty(globalThis, 'self', old);
    else Reflect.deleteProperty(globalThis, 'self');
  }
});
