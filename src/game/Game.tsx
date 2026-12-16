'use client';
import { useEffect, useMemo, useReducer, useRef } from 'react';
import Scene from './Scene.tsx';
import { Bench } from './Bench.tsx';
import { ORDER, SCENARIOS } from '../sim/scenarios.ts';
import { FASTEN_COST, KINDS, SPEC, UNIT_KINDS, UNIT_SPEC, cost, isStone, label, runError, type Kind, type UnitKind } from '../sim/model.ts';
import { applyGhost, isPieceTool, isUnitTool, removePiece, turned } from './editing.ts';
import { HZ, SAMPLE, SETTLE, timeOf, type EvType, type SimEvent } from '../sim/sim.ts';
import { player, SANDBOX0, useGame, type SandboxSettings, type Tool } from './store.ts';
import {
  alive,
  capLeader,
  diff,
  firstFailure,
  firstMove,
  headTick,
  isFailure,
  noteAt,
  rootId,
  summarize,
  type Recording,
} from './recording.ts';
import { load, save, storage } from './storage.ts';

const useTick = () => {
  const [, f] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    window.addEventListener('lb-tick', f);
    return () => window.removeEventListener('lb-tick', f);
  }, []);
};
const seek = (tick: number, focus?: SimEvent) => {
  const r = useGame.getState().rec;
  if (!r) return;
  player.cursor = Math.max(0, Math.min(tick, headTick(r)));
  player.jumped++;
  if (focus) player.focus = focus.pos;
  window.dispatchEvent(new Event('lb-tick'));
};
const clock = (s: number) => `${s < 0 ? '−' : ''}${Math.abs(s).toFixed(1)} s`;
const ICON: Partial<Record<EvType, string>> = {
  split: '⋔',
  fracture: '◧',
  release: '⌇',
  shift: '↘',
  'bell-detached': '♁',
  'bell-fell': '♁',
  impact: '●',
  fall: '⤓',
  recover: '⤒',
  reroute: '↷',
  blocked: '⊘',
  'capture-start': '◔',
  'capture-lost': '○',
  captured: '⬤',
  retreat: '↩',
  win: '★',
  lose: '✕',
};
const toneOf = (e: SimEvent) =>
  isFailure(e) || e.type === 'lose' || e.type === 'captured'
    ? 'text-ember'
    : e.type === 'win'
      ? 'text-verdigris'
      : e.type === 'impact'
        ? 'text-ochre'
        : 'text-dim';
const Stars = ({ n }: { n: number }) => (
  <span role="img" aria-label={`${n} of 3 stars`} className="tracking-wider">
    {[0, 1, 2].map((i) => (
      <span key={i} className={i < n ? 'text-ochre' : 'text-line'}>
        ★
      </span>
    ))}
  </span>
);

function Header() {
  const { sid, best, open, phase } = useGame();
  const starred = useGame((s) => s.stamp);
  const stars = useStars(starred, best, sid);
  return (
    <header className="panel flex items-center gap-4 px-4 py-2 flex-wrap">
      <h1 className="text-2xl leading-none">The Last Bell</h1>
      <nav className="flex gap-1 flex-wrap" aria-label="Challenges">
        {ORDER.map((id) => (
          <button key={id} className="btn" aria-pressed={sid === id} disabled={phase === 'run'} onClick={() => void open(id)}>
            {SCENARIOS[id].name === 'The Last Bell' ? 'The Bell Yard' : SCENARIOS[id].name}
            {stars[id] ? (
              <span className="ml-2" aria-label={`${stars[id]} stars`}>
                {'★'.repeat(stars[id])}
              </span>
            ) : null}
          </button>
        ))}
      </nav>
    </header>
  );
}
function useStars(stamp: number, best: Recording | null, sid: string) {
  const ref = useRef<Record<string, number>>({}),
    [, f] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    void Promise.all(
      ORDER.map(async (id) => {
        const r = await load<Recording>(`best:${id}`);
        if (r?.result) ref.current[id] = r.result.stars;
      }),
    ).then(f);
  }, []);
  if (best?.result && best.scenario.id === sid) ref.current[sid] = best.result.stars;
  void stamp;
  return ref.current;
}

const KEYED: Partial<Record<Tool, string>> = { select: '1', post: '2', beam: '3', stone: '4', fasten: '5', erase: '6' };
const TOOLS: { t: Tool; name: string; key: string; cost?: number }[] = [
  { t: 'select' as const, name: 'Select and move' },
  ...KINDS.map((t) => ({ t, name: SPEC[t].name, cost: SPEC[t].cost })),
  { t: 'arch' as const, name: 'Arch', cost: 7 * SPEC.wedge.cost },
  ...UNIT_KINDS.map((t) => ({ t, name: UNIT_SPEC[t].name, cost: UNIT_SPEC[t].cost })),
  { t: 'fasten' as const, name: 'Fastenings' },
  { t: 'erase' as const, name: 'Remove' },
].map((t) => ({ ...t, key: KEYED[t.t] ?? '' }));
const usable = (t: Tool, s: { allowed: Kind[]; units?: UnitKind[] }) =>
  isPieceTool(t) ? s.allowed.includes(t) : isUnitTool(t) ? !!s.units?.includes(t) : t === 'arch' ? s.allowed.includes('wedge') : true;
const HINT: Partial<Record<Tool, string>> = {
  select: 'Click something to select it. Drag to move it.',
  post: 'Click to set one post. Drag to set a row.',
  beam: 'Point at a post to set a beam on top. Drag across posts for a row.',
  stone: 'Click for one block. Drag a rectangle for a course.',
  brace: 'Point at the side of a wall or post. The brace leans in from there.',
  arch: 'Point at the middle of the opening. Both feet need the same height.',
  fasten: 'Click a joint to change how it is tied.',
  erase: 'Click a piece to remove it for a full refund.',
};
const hintOf = (t: Tool) => HINT[t] ?? (isPieceTool(t) ? SPEC[t].blurb : isUnitTool(t) ? UNIT_SPEC[t].blurb : '');
const change = (by: { yaw?: number; roll?: number; lift?: number }) => {
  const g = useGame.getState(),
    m = g.tool === 'select' && g.sel ? turned(g.sel, by, g.bp, g.scenario()) : null;
  if (!m) return false;
  if (m.error) g.say(m.error);
  else g.edit(applyGhost(m, g.scenario()));
  return true;
};
const turn = (d: number) => {
  const g = useGame.getState();
  if (!change({ yaw: d })) g.set({ yaw: (g.yaw + d + 360) % 360 });
};
const raise = (d: number) => {
  const g = useGame.getState();
  if (!change({ lift: d })) g.set({ lift: Math.max(0, +(g.lift + d).toFixed(2)) });
};
const tilt = (d: number) => {
  const g = useGame.getState();
  if (!change({ roll: d })) g.set({ roll: ((g.roll ?? (g.tool === 'brace' ? 45 : 0)) + d + 360) % 360 });
};
const remove = () => {
  const g = useGame.getState();
  if (!g.sel) return;
  g.edit(removePiece(g.sel, g.scenario()));
  g.set({ sel: null });
};
const duplicate = () => {
  const g = useGame.getState(),
    p = g.bp.pieces.find((x) => x.id === g.sel);
  if (p) g.set({ tool: p.kind, yaw: p.yaw, roll: p.roll ?? null, sel: null });
};
function exportJson() {
  const g = useGame.getState(),
    a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(g.bp, null, 1)], { type: 'application/json' }));
  a.download = `last-bell-${g.sid}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function BuildPanel() {
  const g = useGame(),
    s = g.scenario(),
    spent = cost(g.bp),
    err = runError(g.bp, s),
    file = useRef<HTMLInputElement>(null),
    sel = g.bp.pieces.find((p) => p.id === g.sel),
    stones = g.bp.pieces.filter((p) => isStone(p.kind)).length;
  const over = s.budget !== null && spent > s.budget,
    joints = sel ? g.bp.fastenings.filter((f) => f.a === sel.id || f.b === sel.id) : [];
  return (
    <aside className="panel scroll p-4 flex flex-col gap-4 pointer-events-auto" aria-label="Build tools">
      <div>
        <h2 className="text-xl leading-tight">{s.lesson}</h2>
        <p className="text-dim mt-1">{s.brief}</p>
      </div>
      {s.budget !== null ? (
        <div>
          <div className="flex items-baseline justify-between">
            <span>Credits left</span>
            <span className={`num text-3xl leading-none ${over ? 'text-ember' : ''}`}>{s.budget - spent}</span>
          </div>
          <div className="relative h-2 mt-2 rounded-sm bg-pitch2 overflow-hidden">
            <div
              className={`h-full ${over ? 'bg-ember' : spent <= s.thrift ? 'bg-verdigris' : 'bg-ochre'}`}
              style={{ width: `${Math.min(100, (spent / s.budget) * 100)}%` }}
            />
            <div className="absolute inset-y-0 w-0.5 bg-chalk" style={{ left: `${(s.thrift / s.budget) * 100}%` }} />
          </div>
          <p className="text-dim text-sm mt-1">
            Spent {spent} of {s.budget}. Stay at {s.thrift} or less for the thrift star.
            {Number.isFinite(s.stoneSupply) && s.allowed.includes('stone') ? ` Stones: ${stones} of ${s.stoneSupply}.` : ''}
          </p>
        </div>
      ) : (
        <p className="text-dim">
          {g.bp.pieces.length} pieces, {spent} credits at challenge prices.
        </p>
      )}
      <div className="grid grid-cols-2 gap-1" role="toolbar" aria-label="Tools">
        {TOOLS.filter((t) => usable(t.t, s))
          .filter((t) => t.t !== 'fasten' || s.allowed.some((k) => k !== 'stone'))
          .map((t) => (
            <button
              key={t.t}
              className="btn text-left flex justify-between"
              aria-pressed={g.tool === t.t}
              onClick={() => g.set({ tool: t.t, sel: t.t === 'select' ? g.sel : null, lift: 0 })}
            >
              <span>{t.name}</span>
              <span className="key">
                {t.cost ? `${t.cost} cr` : ''} {t.key}
              </span>
            </button>
          ))}
      </div>
      <p className="text-sm text-dim -mt-2 min-h-10">
        {g.tag && (g.tag.n || g.tag.error) ? (
          g.tag.n ? (
            <span className="text-chalk">
              {g.tag.n} × {TOOLS.find((t) => t.t === g.tool)?.name} for {g.tag.cost} credits
              {g.tag.n && g.tool !== 'stone' ? ', plus 1 per joint' : ''}
            </span>
          ) : (
            <span className="text-ember">{g.tag.error}</span>
          )
        ) : (
          hintOf(g.tool)
        )}
      </p>
      {sel && (
        <div className="border-t border-line pt-3">
          <div className="flex justify-between">
            <strong>{label(sel.id)}</strong>
            <span className="text-dim">{SPEC[sel.kind].cost} credits</span>
          </div>
          <p className="text-dim text-sm">
            {joints.length
              ? joints.map((f) => `${{ rope: 'Rope', iron: 'Iron', mortar: 'Mortar' }[f.kind]} to ${label(f.a === sel.id ? f.b : f.a)}`).join(', ')
              : isStone(sel.kind)
                ? 'Held by weight and friction only'
                : 'Not fastened to anything'}
          </p>
          {joints.some((f) => f.kind !== 'mortar') && (
            <button
              className="btn mt-2"
              onClick={() => {
                const iron = joints.every((f) => f.kind === 'iron'),
                  ids = new Set(joints.map((f) => f.id));
                g.edit((b) => ({
                  ...b,
                  fastenings: b.fastenings.map((f) => (ids.has(f.id) ? { ...f, kind: iron ? 'rope' : 'iron' } : f)),
                }));
              }}
            >
              {joints.every((f) => f.kind === 'iron')
                ? `Switch to rope (−${joints.length})`
                : `Switch to iron (+${joints.filter((f) => f.kind !== 'iron').length * (FASTEN_COST.iron - FASTEN_COST.rope)})`}
            </button>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-1">
        <button className="btn" onClick={() => turn(g.tool === 'select' ? 90 : 45)}>
          Rotate<span className="key">R</span>
        </button>
        <button className="btn" onClick={() => raise(0.25)}>
          Raise<span className="key">E</span>
        </button>
        <button className="btn" onClick={() => raise(-0.25)}>
          Lower<span className="key">Q</span>
        </button>
        <button className="btn" onClick={() => tilt(15)}>
          Tilt<span className="key">T</span>
        </button>
        <button className="btn" disabled={!sel} onClick={duplicate}>
          Duplicate<span className="key">C</span>
        </button>
        <button className="btn" disabled={!g.sel} onClick={remove}>
          Remove<span className="key">Del</span>
        </button>
      </div>
      {g.sid === 'sandbox' && <SandboxPanel />}
      <div className="mt-auto flex flex-col gap-2">
        <button className="go" disabled={!!err} onClick={g.start}>
          {err ?? 'Start the siege'}
          {!err && <span className="key">Space</span>}
        </button>
        <div className="flex flex-wrap gap-1">
          <button className="btn" disabled={!g.past.length} onClick={g.undo}>
            Undo
          </button>
          <button className="btn" disabled={!g.future.length} onClick={g.redo}>
            Redo
          </button>
          <button
            className="btn"
            onClick={() => {
              g.edit(() => SCENARIOS[g.sid].starter);
              g.set({ sel: null });
            }}
          >
            Starter
          </button>
          <button
            className="btn"
            onClick={() => {
              g.edit((b) => ({ ...b, pieces: [], units: [], fastenings: [] }));
              g.set({ sel: null });
            }}
          >
            Clear
          </button>
          <button className="btn" onClick={exportJson}>
            Export
          </button>
          <button className="btn" onClick={() => file.current?.click()}>
            Import
          </button>
        </div>
        {g.last && (
          <button className="btn" onClick={() => g.watch(g.last!)}>
            Watch the last attempt
          </button>
        )}
        {!g.storageOk && <p className="text-ochre text-sm">This browser is not saving designs. Export to keep yours.</p>}
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          className="hidden"
          aria-label="Import design file"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            if (f.size > 2e6) return g.say('That file is too large to be a design.');
            await g.importJson(await f.text());
          }}
        />
      </div>
    </aside>
  );
}
const FIELDS: [keyof SandboxSettings, string, number, number, number, string][] = [
  ['raiders', 'Raiders at the start', 0, 60, 1, ''],
  ['wave2', 'Second wave at 12 s', 0, 60, 1, ''],
  ['boulders', 'Boulders', 0, 8, 1, ''],
  ['mass', 'Boulder mass', 20, 600, 10, ' kg'],
  ['speed', 'Boulder speed', 8, 30, 1, ' m/s'],
  ['first', 'First boulder lands', 3, 30, 1, ' s'],
  ['gap', 'Time between', 1, 12, 1, ' s'],
  ['aim', 'Aim left or right', -7, 7, 0.5, ' m'],
  ['height', 'Aim height', 0.2, 3, 0.1, ' m'],
  ['duration', 'Run length', 10, 90, 5, ' s'],
];
function SandboxPanel() {
  const x = useGame((s) => s.sandbox),
    set = useGame((s) => s.set);
  const put = (p: Partial<SandboxSettings>) => {
    const n = { ...x, ...p };
    set({ sandbox: n });
    void save('sandbox', n);
  };
  return (
    <div className="border-t border-line pt-3 flex flex-col gap-2">
      <div className="flex justify-between items-center">
        <strong>Siege settings</strong>
        <button className="btn" onClick={() => put(SANDBOX0)}>
          Defaults
        </button>
      </div>
      <div className="flex gap-1">
        {(
          [
            ['Light', 50, 10],
            ['Medium', 160, 15],
            ['Heavy', 380, 18],
          ] as const
        ).map(([n, mass, speed]) => (
          <button
            key={n}
            className="btn flex-1"
            aria-pressed={x.mass === mass && x.speed === speed}
            onClick={() => put({ mass, speed })}
          >
            {n}
          </button>
        ))}
      </div>
      {FIELDS.map(([k, n, a, b, st, u]) => (
        <label key={k} className="grid grid-cols-[1fr_auto] text-sm">
          <span>{n}</span>
          <span className="num text-base">
            {x[k]}
            {u}
          </span>
          <input
            className="range col-span-2"
            type="range"
            min={a}
            max={b}
            step={st}
            value={x[k]}
            onChange={(e) => put({ [k]: +e.target.value })}
          />
        </label>
      ))}
    </div>
  );
}

function Picked({ r }: { r: Recording }) {
  useTick();
  const sel = useGame((s) => s.sel);
  if (!sel) return <p className="text-dim text-sm">Click any piece or raider to inspect it.</p>;
  const c = player.cursor,
    mine = r.events.filter((e) => e.id === sel || rootId(e.id) === sel),
    past = mine.filter((e) => e.tick <= c);
  if (r.bodies.find((b) => b?.id === sel)?.kind === 'unit') {
    const n = noteAt(r, sel, c),
      state: Partial<Record<string, string>> = {
        seek: 'Heading for the bell',
        wait: 'Waiting for a way in',
        capture: 'Holding the bell',
        fallen: 'Down',
        recovering: 'Getting up',
        retreat: 'Retreating',
      };
    return (
      <div>
        <strong>{label(sel)}</strong>
        <p>{n ? (state[n.state] ?? n.reason) : 'Not in the yard yet'}</p>
        {n && (
          <p className="text-dim text-sm">
            {n.reason}, at {clock(timeOf(n.tick))}
          </p>
        )}
      </div>
    );
  }
  const broke = past.find((e) => isFailure(e) && e.type !== 'shift'),
    parts = r.bodies.filter((b) => b && rootId(b.id) === rootId(sel) && alive(b, c)).length;
  return (
    <div>
      <strong>{label(sel)}</strong>
      <p>
        {broke
          ? broke.type === 'release'
            ? 'Wood whole, fastening gave way'
            : broke.type === 'split'
              ? `Wood split, ${parts} parts`
              : `Stone broken, ${parts} parts`
          : sel.startsWith('boulder')
            ? 'Incoming boulder'
            : past.length
              ? 'Whole, but moved'
              : 'Whole and in place'}
      </p>
      {(broke ?? past.at(-1))?.inferred && <p className="text-dim text-sm">Likely cause: {(broke ?? past.at(-1))!.inferred}</p>}
    </div>
  );
}
function Transport() {
  useTick();
  const g = useGame(),
    step = (d: number) => {
      g.set({ playing: false });
      seek(Math.round(player.cursor / SAMPLE) * SAMPLE + d * SAMPLE);
    };
  return (
    <div className="grid grid-cols-[1.4fr_1fr_1fr_auto_auto] gap-1 [&_.btn]:px-2">
      <button className="btn" onClick={() => toggle()}>
        {g.playing ? 'Pause' : 'Play'}
      </button>
      {[1, 0.25].map((v) => (
        <button key={v} className="btn" aria-pressed={g.speed === v} onClick={() => g.set({ speed: v })}>
          {v === 1 ? 'Full' : '¼ speed'}
        </button>
      ))}
      <button className="btn" aria-label="Back one frame" onClick={() => step(-1)}>
        ◂
      </button>
      <button className="btn" aria-label="Forward one frame" onClick={() => step(1)}>
        ▸
      </button>
    </div>
  );
}
function toggle() {
  const g = useGame.getState(),
    r = g.rec;
  if (!g.playing && r?.ended && player.cursor >= headTick(r) - 1) seek(0);
  g.set({ playing: !g.playing });
}

function RunPanel() {
  useTick();
  const g = useGame(),
    r = g.rec;
  if (!r) return null;
  const c = player.cursor,
    t = timeOf(c),
    L = capLeader(r, c),
    over = r.result && c >= r.result.tick ? r.result : null,
    inYard = r.bodies.filter((b) => b?.kind === 'unit' && b.side === 'raid' && alive(b, c)).length,
    broken = r.events.filter((e) => e.tick <= c && isFailure(e) && e.type !== 'shift').length;
  return (
    <aside className="panel scroll p-4 flex flex-col gap-4 pointer-events-auto" aria-label="Siege status">
      {over ? (
        <div className="rise">
          <h2 className={`text-3xl leading-tight ${over.won ? 'text-verdigris' : 'text-ember'}`}>
            {over.won ? (r.scenario.objective ? 'The bell still stands' : 'Run complete') : 'The bell is lost'}
          </h2>
          <p>{over.won ? `You held for ${r.scenario.duration} seconds.` : `${over.reason}.`}</p>
        </div>
      ) : (
        <div>
          <p className="text-dim">{t < 0 ? 'Settling under gravity' : 'Time left'}</p>
          <p className="num text-5xl leading-none">{t < 0 ? (-t).toFixed(1) : Math.max(0, r.scenario.duration - t).toFixed(1)}</p>
        </div>
      )}
      <dl className="grid grid-cols-[1fr_auto] gap-y-1">
        <dt className="text-dim">Raiders in the yard</dt>
        <dd className="num text-lg leading-tight">{inYard}</dd>
        <dt className="text-dim">Breaks so far</dt>
        <dd className="num text-lg leading-tight">{broken}</dd>
      </dl>
      {r.scenario.objective && (
        <div>
          <div className="flex justify-between">
            <span className="text-dim">Capture</span>
            <span>{L ? label(L.id) : 'Nobody at the bell'}</span>
          </div>
          <div
            className="h-3 mt-1 bg-pitch2 rounded-sm overflow-hidden"
            role="progressbar"
            aria-valuenow={Math.round((L?.p ?? 0) * 100)}
            aria-label="Capture progress"
          >
            <div className="h-full bg-ember" style={{ width: `${(L?.p ?? 0) * 100}%` }} />
          </div>
        </div>
      )}
      <Transport />
      <div className="border-t border-line pt-3">
        <Picked r={r} />
      </div>
      <div className="mt-auto flex flex-col gap-2">
        {over && (
          <button className="go" onClick={g.review}>
            Review what broke
          </button>
        )}
        <button className="btn" onClick={g.build}>
          Return to Build<span className="key">B</span>
        </button>
      </div>
    </aside>
  );
}

const GROUP = {
  all: () => true,
  castle: (e: SimEvent) => isFailure(e) || e.type.startsWith('bell') || e.type === 'impact',
  raiders: (e: SimEvent) => e.id.startsWith('raider') && e.type !== 'spawn',
};
function ReviewPanel() {
  useTick();
  const g = useGame(),
    r = g.rec;
  const [f, setF] = useReducer(
    (_: 'all' | 'castle' | 'raiders' | 'picked', n: 'all' | 'castle' | 'raiders' | 'picked') => n,
    'castle',
  );
  const list = useRef<HTMLOListElement>(null);
  const events = useMemo(
    () =>
      r
        ? r.events.filter(
            (e) =>
              e.type !== 'spawn' &&
              (f === 'picked' ? e.id === g.sel || rootId(e.id) === g.sel || e.other === g.sel : GROUP[f](e)),
          )
        : [],
    [r, f, g.sel],
  );
  if (!r) return null;
  const s = summarize(r),
    ff = firstFailure(r),
    fm = firstMove(r),
    c = player.cursor;
  const jump = (e: SimEvent) => {
    g.set({ sel: e.id === 'bell' ? null : e.id, playing: false });
    seek(e.tick - HZ / 2, e);
  };
  const row = (n: string, e: SimEvent | null) => (
    <button className="btn w-full text-left whitespace-normal h-auto py-2" disabled={!e} onClick={() => e && jump(e)}>
      <span className="text-dim text-sm block">{n}</span>
      {e ? (
        <>
          {e.observed} <span className="num">{clock(timeOf(e.tick))}</span>
        </>
      ) : (
        'Nothing'
      )}
      {e?.inferred && <span className="block text-sm text-dim">Likely cause: {e.inferred}</span>}
    </button>
  );
  return (
    <aside className="panel scroll p-4 flex flex-col gap-3 pointer-events-auto" aria-label="Review">
      <div>
        <div className="flex justify-between items-baseline gap-2">
          <h2 className={`text-2xl leading-tight ${s.won ? 'text-verdigris' : 'text-ember'}`}>
            {s.won ? (r.scenario.objective ? 'The bell still stands' : 'Run complete') : 'The bell is lost'}
          </h2>
          {r.scenario.objective && <Stars n={s.stars} />}
        </div>
        <p className="text-dim">
          {s.won
            ? r.scenario.objective
              ? `${s.cost <= r.scenario.thrift ? 'Thrift star earned' : `Thrift star needs ${r.scenario.thrift} credits or less`}. ${s.frameIntact ? 'Bell frame intact' : 'Bell frame damaged'}.`
              : 'See what gave way below.'
            : `${s.reason} after ${clock(s.survived)}.`}
        </p>
      </div>
      <div className="flex flex-col gap-1">
        {row('Broke first', ff)}
        {fm && fm !== ff && row('Moved first', fm)}
      </div>
      <Transport />
      <Picked r={r} />
      <div className="flex gap-1 flex-wrap" role="group" aria-label="Filter events">
        {(['castle', 'raiders', 'all', 'picked'] as const).map((k) => (
          <button key={k} className="btn" aria-pressed={f === k} disabled={k === 'picked' && !g.sel} onClick={() => setF(k)}>
            {{ castle: 'Castle', raiders: 'Raiders', all: 'All', picked: 'Selected' }[k]}
          </button>
        ))}
      </div>
      <ol ref={list} className="scroll min-h-40 flex-1 -mx-1">
        {events.map((e, i) => (
          <li key={i}>
            <button
              className={`w-full text-left px-2 py-1 rounded hover:bg-pitch2 grid grid-cols-[46px_22px_1fr] gap-1 ${e.tick > c ? 'opacity-55' : ''}`}
              onClick={() => jump(e)}
              title={e.contacts.length ? `In contact: ${e.contacts.map(label).join(', ')}` : undefined}
            >
              <span className="num">{timeOf(e.tick).toFixed(1)}</span>
              <span className={toneOf(e)} aria-hidden>
                {ICON[e.type]}
              </span>
              <span>{e.observed}</span>
            </button>
          </li>
        ))}
        {!events.length && <li className="text-dim px-2">No events here.</li>}
      </ol>
      <Compare r={r} />
      <div className="grid grid-cols-2 gap-2">
        <button className="go" onClick={g.build}>
          Edit<span className="key">B</span>
        </button>
        <button
          className="btn"
          onClick={() => {
            g.build();
            g.start();
          }}
        >
          Run again
        </button>
      </div>
    </aside>
  );
}
function Compare({ r }: { r: Recording }) {
  const g = useGame(),
    prior = g.last === r ? g.before : g.last,
    same = (o: Recording | null) =>
      !o || o === r || o.scenario.id !== r.scenario.id || (o.id === r.id && o.result?.tick === r.result?.tick);
  return (
    <>
      {!same(prior) && <CompareOne r={r} other={prior!} isBest={false} />}
      {!same(g.best) && g.best !== prior && <CompareOne r={r} other={g.best!} isBest />}
    </>
  );
}
function CompareOne({ r, other, isBest }: { r: Recording; other: Recording; isBest: boolean }) {
  const g = useGame();
  const a = summarize(other),
    b = summarize(r),
    d = diff(other.blueprint, r.blueprint),
    rows: [string, string, string][] = [
      ['Cost', `${a.cost}`, `${b.cost}`],
      ['First break', a.firstFail === null ? 'None' : clock(a.firstFail), b.firstFail === null ? 'None' : clock(b.firstFail)],
      ['Bell held', clock(a.survived), clock(b.survived)],
    ];
  return (
    <details className="border-t border-line pt-2">
      <summary className="cursor-pointer">Compare with {isBest ? 'your best' : 'your last attempt'}</summary>
      <table className="w-full mt-2 text-left">
        <thead className="text-dim text-sm">
          <tr>
            <th className="font-normal" />
            <th className="font-normal">{isBest ? 'Best' : 'Last'}</th>
            <th className="font-normal">This run</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x[0]}>
              <th className="font-normal text-dim">{x[0]}</th>
              <td className="num">{x[1]}</td>
              <td className="num">{x[2]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm text-dim mt-1">
        {d.length ? `Changed: ${d.slice(0, 6).join(', ')}${d.length > 6 ? ` and ${d.length - 6} more` : ''}.` : 'Same design.'}
      </p>
      <button className="btn mt-2" onClick={() => g.watch(other)}>
        Watch {isBest ? 'the best run' : 'that run'}
      </button>
    </details>
  );
}

/** The same strip shows the schedule before a run and the recording after it. */
function Timeline() {
  useTick();
  const g = useGame(),
    r = g.phase === 'build' ? null : g.rec,
    s = r ? r.scenario : g.scenario(),
    start = -SETTLE / HZ,
    end = r?.ended ? timeOf(headTick(r)) : s.duration + 4,
    bar = useRef<HTMLDivElement>(null);
  const at = (t: number) => `${((t - start) / (end - start)) * 100}%`,
    head = r ? timeOf(headTick(r)) : start;
  const go = (x: number) => {
    const b = bar.current!.getBoundingClientRect();
    seek((start + Math.max(0, Math.min(1, (x - b.left) / b.width)) * (end - start)) * HZ + SETTLE);
  };
  const marks = r
    ? r.events
        .filter((e) => (isFailure(e) && e.type !== 'shift') || ['captured', 'win', 'lose', 'capture-lost'].includes(e.type))
        .filter((e) => g.phase === 'review' || e.tick <= player.cursor)
    : [];
  return (
    <section className="panel px-5 pt-2 pb-3 pointer-events-auto" aria-label="Timeline">
      <div className="relative h-5 text-sm text-dim">
        {s.groups
          .filter((w) => w.t <= end)
          .map((w, i) => (
            <span key={i} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: at(w.t) }}>
              {w.count} raiders
            </span>
          ))}
        {s.impacts
          .filter((m) => m.t <= end)
          .slice(0, 10)
          .map((m, i) => (
            <span key={i} className="absolute -translate-x-1/2 whitespace-nowrap text-ochre" style={{ left: at(m.t) }}>
              ● {m.t} s
            </span>
          ))}
        {s.duration <= end && (
          <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: at(s.duration) }}>
            {s.duration} s
          </span>
        )}
      </div>
      <div
        ref={bar}
        className={`relative h-7 ${g.phase === 'review' ? 'cursor-pointer' : ''}`}
        role={g.phase === 'review' ? 'slider' : undefined}
        tabIndex={g.phase === 'review' ? 0 : undefined}
        aria-label={g.phase === 'review' ? 'Replay position' : undefined}
        aria-valuemin={0}
        aria-valuemax={Math.round(end)}
        aria-valuenow={Math.round(timeOf(player.cursor))}
        onPointerDown={(e) => {
          if (g.phase !== 'review' || (e.target as HTMLElement).closest('button')) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          g.set({ playing: false });
          go(e.clientX);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) go(e.clientX);
        }}
      >
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 bg-line rounded-full" />
        {r && (
          <div
            className="absolute left-0 top-1/2 h-1 -translate-y-1/2 bg-dim rounded-full"
            style={{ width: at(Math.min(head, timeOf(player.cursor))) }}
          />
        )}
        {s.groups
          .filter((w) => w.t <= end)
          .map((w, i) => (
            <i key={i} className="absolute top-1/2 w-0.5 h-4 -translate-y-1/2 bg-dim" style={{ left: at(w.t) }} />
          ))}
        {s.impacts
          .filter((m) => m.t <= end)
          .map((m, i) => (
            <i key={i} className="absolute top-1/2 w-0.5 h-4 -translate-y-1/2 bg-ochre" style={{ left: at(m.t) }} />
          ))}
        {s.duration <= end && (
          <i className="absolute top-1/2 w-0.5 h-5 -translate-y-1/2 bg-chalk" style={{ left: at(s.duration) }} />
        )}
        {marks.map((e, i) => (
          <button
            key={i}
            className={`mark ${toneOf(e)}`}
            style={{ left: at(timeOf(e.tick)) }}
            title={`${e.observed}, ${clock(timeOf(e.tick))}`}
            aria-label={`${e.observed} at ${clock(timeOf(e.tick))}`}
            disabled={g.phase !== 'review'}
            onClick={() => {
              g.set({ sel: e.id === 'bell' ? null : e.id, playing: false });
              seek(e.tick - HZ / 2, e);
            }}
          >
            {ICON[e.type]}
          </button>
        ))}
        {r && (
          <i
            className="absolute top-1/2 w-1 h-7 -translate-x-1/2 -translate-y-1/2 rounded-full bg-chalk pointer-events-none"
            style={{ left: at(timeOf(player.cursor)) }}
          />
        )}
      </div>
    </section>
  );
}

const COACH = [
  'Press Space to start the siege. This wall is going to fail, and that is the point.',
  'Watch which post goes first, and where the raiders turn.',
  'Paused just before the first break. Press Space to watch it, then click the piece to see whether the wood or the fastening failed.',
  'Change one thing. Pick Beam, then drag across the middle posts to tie them together.',
  'Same raiders, same boulders. Only your change is different.',
];
function Coach() {
  const { coach, sid, set } = useGame();
  if (coach < 0 || coach >= COACH.length || sid !== 'timber') return null;
  return (
    <div key={coach} className="panel rise pointer-events-auto flex gap-4 items-center px-4 py-3 max-w-xl" role="status">
      <p className="text-lg leading-snug">{COACH[coach]}</p>
      <button
        className="btn"
        onClick={() => {
          set({ coach: -1 });
          void save('coached', true);
        }}
      >
        {coach === 4 ? 'Got it' : 'Skip tips'}
      </button>
    </div>
  );
}
function ViewBar() {
  const g = useGame();
  const T = ({ k, n }: { k: 'sound' | 'shake' | 'overlay' | 'side' | 'isolate' | 'cinema'; n: string }) => (
    <button
      className="btn"
      aria-pressed={g[k]}
      onClick={() => {
        g.set({ [k]: !g[k] });
        void save('prefs', { sound: g.sound, shake: g.shake, overlay: g.overlay, quality: g.quality, [k]: !g[k] });
      }}
    >
      {n}
    </button>
  );
  return (
    <div className="panel p-1 flex gap-1 pointer-events-auto flex-wrap">
      <T k="side" n="Side view" />
      {g.phase !== 'build' && <T k="overlay" n="Relative load" />}
      {g.phase === 'review' && <T k="isolate" n="Only what it touched" />}
      {g.phase === 'review' && <T k="cinema" n="Biggest collapse" />}
      <button
        className="btn"
        aria-pressed={g.quality === 'high'}
        onClick={() => {
          const quality = g.quality === 'high' ? 'low' : 'high';
          g.set({ quality });
          void save('prefs', { sound: g.sound, shake: g.shake, overlay: g.overlay, quality });
        }}
      >
        Rich detail
      </button>
      <T k="sound" n="Sound" />
      <T k="shake" n="Camera shake" />
    </div>
  );
}

export default function Game() {
  const phase = useGame((s) => s.phase),
    sid = useGame((s) => s.sid),
    sandbox = useGame((s) => s.sandbox),
    rec = useGame((s) => s.rec),
    toast = useGame((s) => s.toast),
    loaded = useGame((s) => s.loaded); // eslint-disable-line
  const scenario = useMemo(() => useGame.getState().scenario(), [sid, sandbox]); // eslint-disable-line
  useEffect(() => {
    void (async () => {
      const [id, prefs, coached, box] = await Promise.all([
        load<string>('sid'),
        load<object>('prefs'),
        load<boolean>('coached'),
        load<SandboxSettings>('sandbox'),
      ]);
      useGame.setState({
        ...(prefs ?? {}),
        ...(coached ? { coach: -1 } : {}),
        ...(box ? { sandbox: { ...SANDBOX0, ...box } } : {}),
      });
      await useGame.getState().open(id && Object.hasOwn(SCENARIOS, id) ? id : 'timber');
      useGame.setState({ storageOk: storage.usable });
    })();
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.matches('input:not([type=range]),select,textarea')) return;
      const g = useGame.getState(),
        mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        if (g.phase === 'build') {
          e.preventDefault();
          if (e.shiftKey) g.redo();
          else g.undo();
        }
        return;
      }
      if (mod || e.altKey) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (e.repeat) return;
        if (g.phase === 'build') g.start();
        else toggle();
        return;
      }
      if (g.phase === 'build') {
        const t = TOOLS.find((x) => x.key === e.key),
          s = g.scenario();
        if (t?.key && usable(t.t, s)) return g.set({ tool: t.t, lift: 0 });
        const k = e.key.toLowerCase();
        if (k === 'r') turn(g.tool === 'select' ? 90 : 45);
        else if (k === 'e') raise(0.25);
        else if (k === 'q') raise(-0.25);
        else if (k === 't') tilt(e.shiftKey ? -15 : 15);
        else if (k === 'c') duplicate();
        else if (k === 'delete' || k === 'backspace') remove();
        else if (k === 'escape') g.set({ tool: 'select', sel: null });
      } else if (e.key === 'b' || e.key === 'Escape') g.build();
      else if (e.key === ',' || e.key === 'ArrowLeft') {
        g.set({ playing: false });
        seek(player.cursor - SAMPLE);
      } else if (e.key === '.' || e.key === 'ArrowRight') {
        g.set({ playing: false });
        seek(player.cursor + SAMPLE);
      }
    };
    // Space belongs to the run, not to whichever button was clicked last
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space' && (e.target as HTMLElement).tagName === 'BUTTON') e.preventDefault();
    };
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', up);
    };
  }, []);
  if (!loaded) return <div className="loading">Opening the yard</div>;
  return (
    <main className="h-dvh w-full relative overflow-hidden">
      <div className="absolute inset-0 lg:right-[21rem]">
        <Scene scenario={phase === 'build' || !rec ? scenario : rec.scenario} />
      </div>
      <div className="absolute inset-0 p-3 grid gap-3 pointer-events-none grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_minmax(0,45%)_auto] lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_minmax(0,1fr)_auto]">
        <div className="pointer-events-auto justify-self-start">
          <Header />
        </div>
        <div className="flex flex-col items-start justify-between lg:row-start-2 lg:col-start-1">
          <Coach />
          <div className="mt-auto flex items-end gap-3 flex-wrap">
            <ViewBar />
          </div>
        </div>
        <div className="min-h-0 flex flex-col *:flex-1 *:min-h-0 lg:row-span-3 lg:row-start-1 lg:col-start-2">
          {phase === 'build' ? <BuildPanel /> : phase === 'run' ? <RunPanel /> : <ReviewPanel />}
        </div>
        <div className="lg:row-start-3 lg:col-start-1">
          <Timeline />
        </div>
      </div>
      {toast && (
        <div className="panel rise absolute left-1/2 top-20 -translate-x-1/2 px-4 py-3 border border-ochre" role="alert">
          {toast}
        </div>
      )}
      <Bench />
    </main>
  );
}
