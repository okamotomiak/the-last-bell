import test from 'node:test';
import assert from 'node:assert/strict';
import { applyResult, newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { AFTERMATH, tickOf } from '../src/sim/tune.ts';
import type { Batch, FromWorker, ToWorker } from '../src/sim/worker.ts';

test('opening review on the first Survival verdict already has the yard for wave four', { timeout: 10000 }, async () => {
  const sv = { ...newSurvival('easy', 7, 'fantasy'), wave: 3 };
  const scenario = { ...survivalScenario(sv), duration: 1, groups: [], engines: [] };
  const worker = {
    crypto: globalThis.crypto, performance,
    onmessage: null as unknown as (event: { data: ToWorker }) => Promise<void>,
    postMessage: (_m: FromWorker) => {},
  };
  const verdict = new Promise<Batch>((resolve, reject) => {
    worker.postMessage = m => {
      if (m.t === 'error') reject(new Error(m.message));
      if (m.t === 'batch' && m.result) resolve(m);
    };
  });
  const old = Object.getOwnPropertyDescriptor(globalThis, 'self');
  Object.defineProperty(globalThis, 'self', { value: worker, configurable: true });
  try {
    await import('../src/sim/worker.ts');
    await worker.onmessage({ data: { t: 'start', run: 1, blueprint: sv.blueprint, scenario } });
    // Request only the winning tick. Once in review the client requests no more frames.
    await worker.onmessage({ data: { t: 'advance', run: 1, to: tickOf(1) } });
    const m = await verdict;
    assert.ok(m.ended && m.result?.won && m.survey);
    assert.equal(m.tick, m.result.tick + AFTERMATH);
    assert.equal(applyResult(sv, { ...m.result, events: m.events, survey: m.survey }).wave, 4);
  } finally {
    await worker.onmessage({ data: { t: 'stop' } });
    if (old) Object.defineProperty(globalThis, 'self', old);
    else Reflect.deleteProperty(globalThis, 'self');
  }
});
