import { create } from 'zustand';
import { SCENARIOS } from '../sim/scenarios.ts';
import { parseBlueprint, runError, type Blueprint, type FastenKind, type Impact, type Scenario } from '../sim/model.ts';
import { SETTLE, HZ, type Command } from '../sim/tune.ts';
import type { FromWorker, ToWorker } from '../sim/worker.ts';
import type { Tool } from './editing.ts';
import { better, firstFailure, newRecording, readable, rootId, type Recording } from './recording.ts';
import { load, save } from './storage.ts';

export type Phase = 'build' | 'run' | 'review';
export type { Tool };
export interface SandboxSettings {
  raiders: number;
  wave2: number;
  boulders: number;
  mass: number;
  first: number;
  gap: number;
  aim: number;
  height: number;
  speed: number;
  duration: number;
}
export const SANDBOX0: SandboxSettings = {
  raiders: 8,
  wave2: 0,
  boulders: 2,
  mass: 180,
  first: 4,
  gap: 5,
  aim: 0,
  height: 0.8,
  speed: 15,
  duration: 45,
};
export function sandboxScenario(x: SandboxSettings): Scenario {
  const impacts: Impact[] = Array.from({ length: x.boulders }, (_, i) => ({
    t: x.first + i * x.gap,
    from: [x.aim * 0.5, 3.5, 17],
    target: [x.aim + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.5, x.height, 0],
    mass: x.mass,
    flight: Math.max(0.4, 17 / x.speed),
  }));
  return {
    ...SCENARIOS.sandbox,
    duration: x.duration,
    groups: [
      { t: 0, count: x.raiders },
      { t: 12, count: x.wave2 },
    ].filter((g) => g.count),
    impacts,
  };
}
/** Playback position. Mutated every frame, so it lives outside React state. */
export const player = { cursor: 0, focus: null as [number, number, number] | null, jumped: 0 };
export const perf = { simMs: 0, simTicks: 0, worst: 0 };

interface State {
  phase: Phase;
  sid: string;
  bp: Blueprint;
  past: Blueprint[];
  future: Blueprint[];
  tool: Tool;
  yaw: number;
  /** slant of the next brace or arch stone in degrees, null for the usual one */
  roll: number | null;
  lift: number;
  fastenWith: FastenKind;
  sel: string | null;
  rec: Recording | null;
  last: Recording | null;
  before: Recording | null;
  best: Recording | null;
  playing: boolean;
  speed: number;
  sandbox: SandboxSettings;
  shake: boolean;
  sound: boolean;
  overlay: boolean;
  side: boolean;
  /** replay: fade everything the selection never touched */
  isolate: boolean;
  /** replay: the camera flies around the biggest collapse */
  cinema: boolean;
  quality: 'low' | 'high';
  /** touch: a ghost is waiting for Place, Turn or Cancel. See view/editor.tsx */
  pending: boolean;
  coach: number;
  toast: string | null;
  storageOk: boolean;
  loaded: boolean;
  stamp: number;
  tag: { n: number; cost: number; error: string | null } | null;
  set: (p: Partial<State>) => void;
  scenario: () => Scenario;
  edit: (f: (b: Blueprint) => Blueprint) => void;
  undo: () => void;
  redo: () => void;
  open: (id: string) => Promise<void>;
  start: () => void;
  build: () => void;
  review: () => void;
  watch: (r: Recording) => void;
  say: (m: string) => void;
  importJson: (text: string) => Promise<void>;
}
let worker: Worker | null = null,
  runId = 0,
  toastT: ReturnType<typeof setTimeout>;
const send = (m: ToWorker) => worker?.postMessage(m);
/** Gives an order to the running siege. */
export const order = (cmd: Command) => send({ t: 'command', run: runId, cmd });
let asked = 0;
export const advance = (to: number) => {
  const t = Math.ceil(to);
  if (t > asked) {
    asked = t;
    send({ t: 'advance', run: runId, to: t });
  }
};

/** Finger first device. */
export const coarse = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
export const useGame = create<State>((set, get) => ({
  phase: 'build',
  sid: 'timber',
  bp: SCENARIOS.timber.starter,
  past: [],
  future: [],
  tool: 'select',
  yaw: 0,
  roll: null,
  lift: 0,
  fastenWith: 'rope',
  sel: null,
  rec: null,
  last: null,
  before: null,
  best: null,
  playing: true,
  speed: 1,
  sandbox: SANDBOX0,
  shake: true,
  sound: true,
  overlay: false,
  side: false,
  isolate: false,
  cinema: false,
  quality: coarse() && Math.min(innerWidth, innerHeight) < 700 ? 'low' : 'high',
  pending: false,
  coach: 0,
  toast: null,
  storageOk: true,
  loaded: false,
  stamp: 0,
  tag: null,
  set: (p) => set(p),
  scenario: () => (get().sid === 'sandbox' ? sandboxScenario(get().sandbox) : SCENARIOS[get().sid]),
  edit: (f) => {
    const s = get(),
      bp = f(s.bp);
    if (bp === s.bp) return;
    set({ bp, past: [...s.past.slice(-99), s.bp], future: [] });
    void save(`bp:${s.sid}`, bp);
  },
  undo: () => {
    const s = get(),
      b = s.past.at(-1);
    if (b) {
      set({ bp: b, past: s.past.slice(0, -1), future: [s.bp, ...s.future] });
      void save(`bp:${s.sid}`, b);
    }
  },
  redo: () => {
    const s = get(),
      b = s.future[0];
    if (b) {
      set({ bp: b, future: s.future.slice(1), past: [...s.past, s.bp] });
      void save(`bp:${s.sid}`, b);
    }
  },
  open: async (id) => {
    send({ t: 'stop' });
    runId++;
    let bp = SCENARIOS[id].starter;
    const [raw, last, best] = await Promise.all([
      load<unknown>(`bp:${id}`),
      load<Recording>(`last:${id}`),
      load<Recording>(`best:${id}`),
    ]);
    if (raw)
      try {
        bp = parseBlueprint(raw, SCENARIOS);
      } catch {
        /* an old or damaged save falls back to the starter */
      }
    const ok = (r?: Recording) => (r && r.scenario?.version === SCENARIOS[id].version && readable(r) ? r : null);
    set({
      sid: id,
      bp,
      past: [],
      future: [],
      phase: 'build',
      sel: null,
      tool: 'select',
      rec: null,
      last: ok(last),
      before: null,
      best: ok(best),
      loaded: true,
      side: false,
      cinema: false,
      isolate: false,
    });
    void save('sid', id);
  },
  start: () => {
    const s = get(),
      sc = s.scenario(),
      err = runError(s.bp, sc);
    if (err) return s.say(err);
    if (!worker) {
      worker = new Worker(new URL('../sim/worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<FromWorker>) => receive(e.data);
      worker.onerror = () => {
        get().say('The simulation stopped unexpectedly. Back to building.');
        get().build();
        worker?.terminate();
        worker = null;
      };
    }
    const rec = newRecording(++runId, structuredClone(s.bp), sc);
    asked = 0;
    player.cursor = 0;
    player.jumped++;
    perf.simMs = perf.simTicks = perf.worst = 0;
    send({ t: 'start', run: runId, blueprint: rec.blueprint, scenario: sc });
    set({
      phase: 'run',
      rec,
      playing: true,
      speed: 1,
      tool: 'select',
      tag: null,
      coach: s.coach === 0 ? 1 : s.coach === 3 ? 4 : s.coach,
    });
  },
  build: () => {
    runId++;
    send({ t: 'stop' });
    const s = get(),
      id = s.sel ? rootId(s.sel) : null;
    set({
      phase: 'build',
      rec: null,
      cinema: false,
      isolate: false,
      sel: id && [...s.bp.pieces, ...(s.bp.units ?? [])].some((p) => p.id === id) ? id : null,
      playing: true,
      coach: s.coach === 2 ? 3 : s.coach,
    });
  },
  review: () => {
    const s = get(),
      r = s.rec;
    if (!r) return;
    const f = firstFailure(r);
    player.cursor = f ? Math.max(0, f.tick - HZ / 2) : SETTLE;
    player.jumped++;
    if (f) player.focus = f.pos;
    set({ phase: 'review', playing: false, speed: 1, sel: f?.id ?? null, coach: s.coach === 1 ? 2 : s.coach });
  },
  watch: (r) => {
    set({ rec: r });
    get().review();
  },
  say: (m) => {
    clearTimeout(toastT);
    set({ toast: m });
    toastT = setTimeout(() => set({ toast: null }), 4200);
  },
  importJson: async (text) => {
    try {
      const b = parseBlueprint(JSON.parse(text), SCENARIOS);
      if (b.scenario !== get().sid) await get().open(b.scenario);
      get().edit(() => b);
      get().say('Design loaded');
    } catch (e) {
      get().say(
        `Could not load that file. ${e instanceof SyntaxError ? 'It is not valid JSON' : (e as Error).message}. Your design is unchanged.`,
      );
    }
  },
}));

function receive(m: FromWorker) {
  const s = useGame.getState(),
    r = s.rec;
  if (m.run !== runId || !r || r.id !== m.run) return; // late frames from an old run
  if (m.t === 'error') {
    s.say(`The simulation failed: ${m.message}`);
    return s.build();
  }
  for (const b of m.bodies) r.bodies[b.slot] = b;
  for (const f of m.frames) r.frames.push(f);
  for (const e of m.events) r.events.push(e);
  for (const n of m.notes) r.notes.push(n);
  for (const a of m.aims) r.aims.push(a);
  for (const x of m.shots) r.shots.push(x);
  for (const c of m.commands) r.commands.push(c);
  perf.simMs += m.ms;
  perf.simTicks += m.ticks;
  perf.worst = Math.max(perf.worst, m.ms / Math.max(1, m.ticks));
  r.result = m.result;
  if (m.ended && !r.ended) {
    r.ended = true;
    const best = better(r, s.best) ? r : s.best;
    useGame.setState({ last: r, before: s.last, best, stamp: s.stamp + 1 });
    if (r.scenario.id === s.sid && !new URLSearchParams(location.search).has('bench')) {
      void save(`last:${s.sid}`, r);
      if (best === r) void save(`best:${s.sid}`, r);
    }
  }
}
// ?debug puts the store on the window for browser checks
if (typeof location !== 'undefined' && location.search.includes('debug')) Object.assign(window, { lb: { useGame, player } });
