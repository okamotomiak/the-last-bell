import RAPIER from '@dimforge/rapier3d-compat';
import { Simulation, type Command, type SimOptions, type Survey } from './sim.ts';
import type { Blueprint, Scenario } from './model.ts';

export type ToWorker =
  | { t: 'start'; run: number; blueprint: Blueprint; scenario: Scenario; options?: SimOptions }
  | { t: 'command'; run: number; cmd: Command }
  | { t: 'advance'; run: number; to: number }
  | { t: 'stop' };
export type Batch = ReturnType<Simulation['drain']> & {
  t: 'batch';
  run: number;
  tick: number;
  result: Simulation['result'];
  ended: boolean;
  ms: number;
  ticks: number;
  stats: ReturnType<Simulation['stats']>;
  /** sent once, with the last batch */
  survey?: Survey;
};
export type FromWorker = Batch | { t: 'error'; run: number; message: string };

const ready = RAPIER.init();
let sim: Simulation | null = null,
  run = -1,
  target = 0,
  busy = false;
const post = (m: FromWorker, tr: Transferable[] = []) => (self as unknown as Worker).postMessage(m, tr);

// The page asks for ticks as its playback cursor moves, so pausing or hiding the tab simply stops asking.
function pump() {
  busy = false;
  if (!sim) return;
  try {
    const t0 = performance.now(),
      from = sim.tick;
    while (!sim.ended && sim.tick < target && performance.now() - t0 < 12) sim.step();
    const d = sim.drain(),
      ticks = sim.tick - from;
    for (const f of d.frames) f.xf = f.xf.slice();
    if (ticks || d.frames.length)
      post(
        {
          t: 'batch',
          run,
          tick: sim.tick,
          result: sim.result,
          ended: sim.ended,
          ms: performance.now() - t0,
          ticks,
          stats: sim.stats(),
          survey: sim.ended ? sim.survey() : undefined,
          ...d,
        },
        d.frames.map((f) => f.xf.buffer as ArrayBuffer),
      );
    if (!sim.ended && sim.tick < target) {
      busy = true;
      setTimeout(pump, 0);
    }
  } catch (e) {
    sim = null;
    post({ t: 'error', run, message: e instanceof Error ? e.message : String(e) });
  }
}
self.onmessage = async (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  await ready;
  if (m.t === 'start') {
    sim?.free();
    sim = null;
    run = m.run;
    target = 1;
    try {
      sim = new Simulation(RAPIER, m.blueprint, m.scenario, m.options);
    } catch (err) {
      post({ t: 'error', run, message: String(err) });
    }
  } else if (m.t === 'command') {
    if (m.run === run && sim && !sim.ended) sim.command(m.cmd);
    return;
  } else if (m.t === 'advance') {
    if (m.run !== run) return;
    target = Math.max(target, m.to);
  } else {
    sim?.free();
    sim = null;
  }
  if (!busy) pump();
};
