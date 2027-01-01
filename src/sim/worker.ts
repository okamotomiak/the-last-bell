import RAPIER from '@dimforge/rapier3d-compat';
import { Simulation, type Command, type Out, type SimOptions, type Survey } from './sim.ts';
import { AFTERMATH } from './tune.ts';
import type { Blueprint, Scenario } from './model.ts';
import type { Ledger, Village } from './village.ts';

export type ToWorker =
  | { t: 'start'; run: number; blueprint: Blueprint; scenario: Scenario; options?: SimOptions; pauseOnBell?: boolean }
  | { t: 'command'; run: number; cmd: Command }
  | { t: 'advance'; run: number; to: number; pauseOnBell?: boolean; from?: number }
  | { t: 'save' }
  | { t: 'stop' };
export type Batch = Out & {
  t: 'batch';
  run: number;
  tick: number;
  result: Simulation['result'];
  ended: boolean;
  ms: number;
  ticks: number;
  bellPause?: boolean;
  stats: ReturnType<Simulation['stats']>;
  /** sent once, with the last batch */
  survey?: Survey;
  /** the Long Siege: how the village is doing, the yard as it stands, and how many orders that already includes */
  ledger?: Ledger;
  live?: Survey;
  heard?: number;
};
export type FromWorker = Batch | { t: 'saved'; village: Village; blueprint: Blueprint; /** as it stood when a raid set out, to try again from there */ dawn?: true } | { t: 'error'; run: number; message: string; tick?: number; stack?: string };

const ready = RAPIER.init();
let sim: Simulation | null = null,
  run = -1,
  target = 0,
  pauseOnBell = false,
  stoppedAt = -1,
  busy = false,
  heard = 0,
  told = false;
const post = (m: FromWorker, tr: Transferable[] = []) => (self as unknown as Worker).postMessage(m, tr);

// The page asks for ticks as its playback cursor moves, so pausing or hiding the tab simply stops asking.
function pump() {
  busy = false;
  if (!sim) return;
  try {
    const t0 = performance.now(),
      from = sim.tick;
    while (!sim.ended && sim.tick < target && performance.now() - t0 < 12) {
      if (sim.realm?.dawn()) keep(true);
      sim.step();
      // Stop the simulation itself, even when fast-forward requested a whole
      // second ahead. Commands issued during the pause apply at this tick.
      if (pauseOnBell && sim.bellReachedAt === sim.tick && !sim.result) {
        stoppedAt = target = sim.tick;
        break;
      }
    }
    // Review stops requesting ticks. Finish the post-battle physics in normal
    // time slices and deliver the verdict together with the surviving yard.
    const settling = sim.s.id === 'survival' && !sim.ended ? sim.result : null;
    if (settling) target = Math.max(target, settling.tick + AFTERMATH);
    const all = sim.drains(),
      news = sim.realm?.report(told || !!sim.result),
      ticks = sim.tick - from;
    told = false;
    for (const [i, d] of all.entries()) {
      for (const f of d.frames) f.xf = f.xf.slice();
      if (i === all.length - 1 && !ticks && !d.frames.length && !news) continue;
      const last = i === all.length - 1;
      post(
        {
          t: 'batch',
          run,
          tick: sim.tick,
          result: last && !settling ? sim.result : null,
          ended: last && sim.ended,
          ms: performance.now() - t0,
          ticks: last ? ticks : 0,
          ...(last && ticks && sim.tick === stoppedAt && { bellPause: true }),
          stats: sim.stats(),
          survey: last && sim.ended ? sim.survey() : undefined,
          ...(last && news ? { ledger: news.ledger, live: news.survey ? sim.survey('live') : undefined, heard } : {}),
          ...d,
        },
        d.frames.map((f) => f.xf.buffer as ArrayBuffer),
      );
    }
    if (sim.realm && !sim.result && sim.tick - kept > 600) keep();
    if (!sim.ended && sim.tick < target) {
      busy = true;
      setTimeout(pump, 0);
    }
  } catch (e) {
    const tick = sim?.tick;
    sim = null;
    post({ t: 'error', run, tick, message: e instanceof Error ? e.message : String(e), stack: e instanceof Error ? e.stack : undefined });
  }
}
let kept = 0;
function keep(dawn?: true) {
  if (!sim?.realm || sim.result) return;
  kept = sim.tick;
  post({ t: 'saved', village: sim.realm.save(), blueprint: { ...sim.bp, ...sim.survey() }, ...(dawn && { dawn }) });
}
self.onmessage = async (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  await ready;
  if (m.t === 'start') {
    sim?.free();
    sim = null;
    run = m.run;
    target = 1;
    stoppedAt = -1;
    pauseOnBell = !!m.pauseOnBell;
    heard = kept = 0;
    try {
      sim = new Simulation(RAPIER, m.blueprint, m.scenario, m.options);
    } catch (err) {
      post({ t: 'error', run, message: String(err) });
    }
  } else if (m.t === 'command') {
    if (m.run !== run || !sim || sim.ended) return;
    sim.command(m.cmd);
    if (!sim.realm && m.cmd.type !== 'releaseLogs' && m.cmd.type !== 'rope') { if (m.cmd.type === 'move') { sim.flush(); if (!busy) pump(); } return; } // an answer to show, also while paused
    // Building and pull-cord assignments should show even while paused.
    heard++;
    told = true;
    sim.flush();
  } else if (m.t === 'save') {
    keep();
    return;
  } else if (m.t === 'advance') {
    if (m.run !== run) return;
    // Older requests can still be queued when we reach the bell.
    if ((m.from ?? -1) < stoppedAt) return;
    stoppedAt = -1;
    pauseOnBell = !!m.pauseOnBell;
    target = Math.max(target, m.to);
  } else {
    sim?.free();
    sim = null;
  }
  if (!busy) pump();
};
