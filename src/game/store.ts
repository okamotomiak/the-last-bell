import { create } from 'zustand';
import { SCENARIOS } from '../sim/scenarios.ts';
import {
  autoFasten,
  nextId,
  parseBlueprint,
  pairKey,
  placementError,
  pruneFastenings,
  restY,
  runError,
  SPEC,
  type Blueprint,
  type FastenKind,
  type Impact,
  type Kind,
  type Piece,
  type Scenario,
} from '../sim/model.ts';
import { SETTLE, HZ } from '../sim/sim.ts';
import type { FromWorker, ToWorker } from '../sim/worker.ts';
import { better, firstFailure, newRecording, rootId, type Recording } from './recording.ts';
import { load, save } from './storage.ts';

export type Phase = 'build' | 'run' | 'review';
export type Tool = 'select' | Kind | 'fasten' | 'erase';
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
let asked = 0;
export const advance = (to: number) => {
  const t = Math.ceil(to);
  if (t > asked) {
    asked = t;
    send({ t: 'advance', run: runId, to: t });
  }
};

export const useGame = create<State>((set, get) => ({
  phase: 'build',
  sid: 'timber',
  bp: SCENARIOS.timber.starter,
  past: [],
  future: [],
  tool: 'select',
  yaw: 0,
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
    const ok = (r?: Recording) => (r && r.scenario?.version === SCENARIOS[id].version && r.frames?.length ? r : null);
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
      sel: id && s.bp.pieces.some((p) => p.id === id) ? id : null,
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

// ---- editing helpers ----
const snapTo = (v: number, step: number) => Math.round(v / step) * step;
/** Snaps to neighbours' centres and edges first, then to a 10 cm grid. */
export function snapped(kind: Kind, yaw: number, x: number, z: number, pieces: Piece[], skip?: string): [number, number] {
  const ext = (k: Kind, y: number) => {
    const s = SPEC[k].size,
      a = (y * Math.PI) / 180;
    return [
      (Math.abs(Math.cos(a)) * s[0]) / 2 + (Math.abs(Math.sin(a)) * s[2]) / 2,
      (Math.abs(Math.sin(a)) * s[0]) / 2 + (Math.abs(Math.cos(a)) * s[2]) / 2,
    ];
  };
  const h = ext(kind, yaw);
  let bx = snapTo(x, 0.1),
    bz = snapTo(z, 0.1),
    dx = 0.13,
    dz = 0.13;
  for (const p of pieces) {
    if (p.id === skip || Math.hypot(p.x - x, p.z - z) > 3) continue;
    const q = ext(p.kind, p.yaw);
    for (const c of [p.x, p.x - q[0] - h[0] - 0.01, p.x + q[0] + h[0] + 0.01])
      if (Math.abs(c - x) < dx) {
        dx = Math.abs(c - x);
        bx = c;
      }
    for (const c of [p.z, p.z - q[1] - h[1] - 0.01, p.z + q[1] + h[1] + 0.01])
      if (Math.abs(c - z) < dz) {
        dz = Math.abs(c - z);
        bz = c;
      }
  }
  return [+bx.toFixed(3), +bz.toFixed(3)];
}
export interface Ghost {
  piece: Piece;
  error: string | null;
}
/** One piece for a click, a row for a drag, a course of stones for a dragged rectangle. */
export function ghosts(
  kind: Kind,
  yaw: number,
  lift: number,
  a: [number, number],
  b: [number, number],
  bp: Blueprint,
  sc: Scenario,
): Ghost[] {
  const s = SPEC[kind].size,
    r = (yaw * Math.PI) / 180,
    ex = Math.abs(Math.cos(r)) * s[0] + Math.abs(Math.sin(r)) * s[2],
    ez = Math.abs(Math.sin(r)) * s[0] + Math.abs(Math.cos(r)) * s[2];
  const px = kind === 'post' ? 0.775 : ex + 0.02,
    pz = kind === 'post' ? 0.775 : ez + 0.02,
    dx = b[0] - a[0],
    dz = b[1] - a[1];
  const spots: [number, number][] = [];
  if (kind === 'stone') {
    const nx = Math.min(24, Math.floor(Math.abs(dx) / px + 0.35)),
      nz = Math.min(24, Math.floor(Math.abs(dz) / pz + 0.35));
    for (let j = 0; j <= nz; j++)
      for (let i = 0; i <= nx; i++) spots.push([a[0] + Math.sign(dx) * i * px, a[1] + Math.sign(dz) * j * pz]);
  } else {
    const L = Math.hypot(dx, dz),
      along = Math.abs(dx) >= Math.abs(dz),
      p = kind === 'post' ? 0.775 : along ? px : pz,
      n = Math.min(40, Math.floor(L / p + 0.3));
    const u = kind === 'post' && L > 0 ? [dx / L, dz / L] : along ? [Math.sign(dx), 0] : [0, Math.sign(dz)];
    for (let i = 0; i <= n; i++) spots.push([a[0] + u[0] * i * p, a[1] + u[1] * i * p]);
  }
  const out: Ghost[] = [],
    all = [...bp.pieces];
  let n = +nextId(kind, all).split('-')[1];
  for (const [x, z] of spots) {
    const piece: Piece = { id: `${kind}-${n}`, kind, x: +x.toFixed(3), y: 0, z: +z.toFixed(3), yaw };
    piece.y = +(restY(piece, all, sc.terrain) + lift).toFixed(3);
    const error = placementError(piece, all, sc);
    out.push({ piece, error });
    if (!error) {
      all.push(piece);
      n++;
    }
  }
  return out;
}
export const addPieces =
  (add: Piece[], sc: Scenario) =>
  (b: Blueprint): Blueprint => {
    if (!add.length) return b;
    const pieces = [...b.pieces, ...add];
    return {
      ...b,
      pieces,
      fastenings: [
        ...b.fastenings,
        ...autoFasten(
          add.map((p) => p.id),
          pieces,
          b.fastenings,
          sc.terrain,
          'rope',
        ),
      ],
    };
  };
export const removePiece =
  (id: string) =>
  (b: Blueprint): Blueprint => ({
    ...b,
    pieces: b.pieces.filter((p) => p.id !== id),
    fastenings: b.fastenings.filter((f) => f.a !== id && f.b !== id),
  });
export const movePiece =
  (p: Piece, sc: Scenario) =>
  (b: Blueprint): Blueprint => {
    const pieces = b.pieces.map((q) => (q.id === p.id ? p : q)),
      kept = pruneFastenings(pieces, b.fastenings, sc.terrain);
    return { ...b, pieces, fastenings: [...kept, ...autoFasten([p.id], pieces, kept, sc.terrain, 'rope')] };
  };
/** none → rope → iron → none */
export const cycleFastening =
  (a: string, z: string) =>
  (b: Blueprint): Blueprint => {
    const k = pairKey(a, z),
      f = b.fastenings.find((x) => pairKey(x.a, x.b) === k);
    if (!f) return { ...b, fastenings: [...b.fastenings, { id: `f-${Date.now().toString(36)}`, a, b: z, kind: 'rope' }] };
    return {
      ...b,
      fastenings:
        f.kind === 'rope'
          ? b.fastenings.map((x) => (x === f ? { ...f, kind: 'iron' as const } : x))
          : b.fastenings.filter((x) => x !== f),
    };
  };
