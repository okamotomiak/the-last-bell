'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { lockOf, tieLock } from '../../sim/village.ts';
import { attached, place, wireOffset } from '../editing.ts';
import { adjustSwing, hangRig, snapBraces, swingSettings } from '../swing.ts';
import { openRopes } from './RopeWorkshop.tsx';
import { deadfallRig } from '../deadfalls.ts';
import type { Deadfall } from '../../sim/model.ts';
import { preview } from '../preview.ts';
import { hungPiece, type Load } from '../../sim/suspension.ts';
import { nextId, type Piece, type Scenario, controlAt, inRect, label, simpleCord, type Blueprint, type Rig } from '../../sim/model.ts';
import type { Stress } from '../../sim/stress.ts';
import { order, player, useGame } from '../store.ts';
import { namesIn } from '../names.ts';
import { jump } from '../actions.ts';
import { alive, frameAt, indexOf, pose, POSE, rigAt } from '../recording.ts';
import { usePick, useTick } from './bits.tsx';

function Length({ settings, change }: { settings: ReturnType<typeof swingSettings>; change: (drop: number) => void }) {
  const { min, max, drop, length, clearance } = settings;
  if (max < min) return <small role="alert">Choose higher posts.</small>;
  return (
    <>
      <label>
        Ropes
        <input
          aria-label="Rope length"
          type="range"
          min={min}
          max={max}
          step=".01"
          value={drop}
          aria-valuetext={length + ' metres'}
          onChange={(e) => change(+e.target.value)}
        />
        <output>{length} m</output>
      </label>
      <small>Lowest gap ≈ {clearance.toFixed(2)} m</small>
    </>
  );
}

function Supports({ a, b, bp, site }: { a: Piece; b: Piece; bp: Blueprint; site: Scenario }) {
  const { fastenWith, sv, edit, ledger } = usePick('fastenWith', 'sv', 'edit', 'ledger');
  const braces = useMemo(() => snapBraces(a, b, bp, site), [a, b, bp, site]);
  const tag = useMemo(() => preview(braces, bp, site, fastenWith, false, sv), [braces, bp, site, fastenWith, sv]);
  if (!braces.length || (ledger && lockOf('brace', ledger.known))) return null;
  const issue = tag?.error;
  return (
    <>
      <button type="button" className="btn" disabled={!!issue} onClick={() => edit(place(braces, site, fastenWith))}>
        {braces.length === 2 ? 'Brace both posts' : 'Brace post'}
        {tag?.price && ' · ' + (tag.total ?? tag.price)}
      </button>
      {issue && <small role="alert">Braces · {issue}</small>}
    </>
  );
}

function SwingControls({ p, bp, site, build }: { p: Piece; bp: Blueprint; site: Scenario; build: boolean }) {
  const a = bp.pieces.find((q) => q.id === p.sling?.left),
    b = bp.pieces.find((q) => q.id === p.sling?.right);
  if (!a || !b) return null;
  if (!build && a.tree && b.tree) return null;
  if (p.sling?.deadfall) return (
    <section className="rig-controls">
      <small>{bp.pieces.filter(q => q.cargo === p.id).length} stones · {p.sling.deadfall === 'chute' ? 'The deck tips toward the tripwire.' : 'The grate drops straight down.'}</small>
      <Supports a={a} b={b} bp={bp} site={site} />
    </section>
  );
  const settings = build ? swingSettings(p, a, b, site) : null;
  return (
    <section className="rig-controls">
      <small>Latch · {p.sling?.rear ? label(p.sling.rear) : 'Rooted winch'} · The rear rope holds the load back.</small>
      {settings && (
        <Length
          settings={settings}
          change={(drop) => {
            const game = useGame.getState();
            const next = adjustSwing(settings.at(drop), bp, site);
            if (typeof next === 'string') game.say(next);
            else game.edit(() => next, 'swing-length-' + p.id);
          }}
        />
      )}
      <Supports a={a} b={b} bp={bp} site={site} />
    </section>
  );
}

function swingMessage(stress: Stress, selected: string | null, bp: Blueprint) {
  const swings = stress.swings;
  if (!swings?.size) return null;
  const related = bp.pieces.find((p) => p.sling && [p.id, p.sling.left, p.sling.right, p.sling.rear].includes(selected ?? ''));
  const rank = { failed: 2, strained: 1, held: 0 };
  const swing = related
    ? swings.get(related.id)
    : [...swings.values()].sort((a, b) => rank[b.state] - rank[a.state] || b.drift - a.drift)[0];
  if (!swing) return null;
  if (swing.early) return <small data-swing="failed">Gave way before release · check post ties and braces</small>;
  if (swing.state === 'failed') return <small data-swing="failed">Support failed · check braces</small>;
  const text = swing.state === 'held' ? 'Held steady' : 'Held under strain';
  return (
    <small data-swing={swing.state}>
      {text} · {swing.drift.toFixed(2)} m sway
    </small>
  );
}

// Keep the proposed swing out of the blueprint, undo history and raid worker.
export const useHangGhost = create<{ piece?: Piece; post?: Piece; cargo?: Piece[]; invalid?: boolean }>(() => ({}));
function HangPreview({ p, post, cargo, invalid }: { p: Piece; post?: Piece; cargo?: Piece[]; invalid: boolean }) {
  useLayoutEffect(() => {
    useHangGhost.setState({ piece: p, post, cargo, invalid });
    return () => useHangGhost.setState({ piece: undefined, post: undefined, cargo: undefined });
  }, [p.kind, p.yaw, p.sling?.deadfall, cargo?.length, p.x, p.y, p.z, p.sling?.left, p.sling?.right, p.sling?.rear, post?.x, post?.y, post?.z, invalid]);
  return null;
}

function Hang({ post, bp, site }: { post: Piece; bp: Blueprint; site: Scenario }) {
  const [drop, setDrop] = useState<Deadfall>();
  const hangButton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (drop && useGame.getState().practice) hangButton.current?.scrollIntoView({block:'nearest'});
  }, [drop]);
  const [count, setCount] = useState(3);
  const [rear, setRear] = useState('');
  const sv = useGame(g => g.sv);
  const [length, setLength] = useState<number>();
  const [second, choose] = useState(''),
    [angle, pull] = useState(62);
  const known = useGame((g) => g.ledger?.known);
  const options = (['beam', 'stone', 'plank'] as const).filter((k) => site.allowed.includes(k) && (!known || !lockOf(k, known)));
  const [load, pick] = useState<Load>(options[0]);
  const others = bp.pieces
    .filter((t) => t.kind === 'post' && !t.fixed && t.id !== post.id && !attached(t.id, bp))
    .sort(
      (a, b) => Math.abs(Math.hypot(a.x - post.x, a.z - post.z) - 4.9) - Math.abs(Math.hypot(b.x - post.x, b.z - post.z) - 4.9),
    );
  if (!options.length || !others.length) return null;
  const other = others.find((t) => t.id === second) ?? others[0];
  const initial = hungPiece(nextId(load, bp.pieces), load, post, other, angle, 0.94, site.terrain);
  const base = swingSettings(initial, post, other, site);
  const target = Math.max(base.min, Math.min(length ?? base.drop, base.max));
  const p = target === base.drop ? initial : base.at(target);
  const settings = p === initial ? base : swingSettings(p, post, other, site);
  const posts = others.filter(q => q !== other && !q.tree);
  const chosen = posts.find(q => q.id === rear);
  const allowDrop = !post.tree && !other.tree && options.includes('stone') && options.includes('plank');
  const mode = allowDrop ? drop : undefined;
  const ghosts = mode ? deadfallRig(mode, post, other, bp, site, count) : hangRig(p, bp, site, chosen?.id);
  const added = ghosts.find(g => g.piece?.kind === 'post')?.piece;
  const held = ghosts.find(g => g.piece?.sling)?.piece;
  const cargo = mode ? ghosts.flatMap(g => g.piece?.cargo ? [g.piece] : []) : undefined;
  const tie = !known || !tieLock('iron', known) ? 'iron' : 'rope';
  const tag = preview(ghosts, bp, site, tie, false, sv);
  const issue = ghosts[0].error || tag?.error;
  const invalid = !!issue || !held || (!mode && settings.max < settings.min);
  return (
    <section className="rig-controls">
      <label>
        Hang from
        <select
          aria-label="Second anchor"
          value={other.id}
          onChange={(e) => {
            choose(e.target.value);
            setLength(undefined);
          }}
        >
          {others.map((o) => (
            <option key={o.id} value={o.id}>
              {o.tree ? 'Tree ' + o.id.split('-')[1] : label(o.id)} · {Math.hypot(o.x - post.x, o.z - post.z).toFixed(1)} m
            </option>
          ))}
        </select>
      </label>
      <label>
        Load
        <select
          aria-label="Suspended load"
          value={mode ?? load}
          onChange={(e) => {
            const val = e.target.value;
            if (val === 'grate' || val === 'chute') setDrop(val);
            else {setDrop(undefined); pick(val as Load);}
            setLength(undefined);
          }}
        >
          {options.map((k) => (
            <option key={k} value={k}>
              {k === 'beam' ? 'Log' : k === 'stone' ? 'Stone' : 'Deck'}
            </option>
          ))}
          {allowDrop && <><option value="grate">Drop grate</option><option value="chute">Rock chute</option></>}
        </select>
      </label>
      {mode ? <label>
        Stones
        <select aria-label="Load stones" value={count} onChange={e => setCount(+e.target.value)}>
          {[1,2,3,4].map(n => <option key={n} value={n}>{n}</option>)}
        </select>
      </label> : <>
      <label>
        Pull back
        <select aria-label="Pull back" value={angle} onChange={(e) => pull(+e.target.value)}>
          <option value={62}>High</option>
          <option value={38}>Low</option>
        </select>
      </label>
      <label>
        Latch
        <select aria-label="Latch post" value={chosen?.id ?? ''} onChange={e => setRear(e.target.value)}>
          <option value="">{post.tree && other.tree ? 'Rooted winch' : 'New rear post'}</option>
          {posts.map(q => <option key={q.id} value={q.id}>{label(q.id)}</option>)}
        </select>
      </label>
      {added && <small>Includes {added.postHeight} m post · {tie} footing</small>}
      <Length settings={settings} change={setLength} />
      </>}
      {held && <HangPreview p={held} post={added} cargo={cargo} invalid={invalid} />}
      {issue && <small role="alert">{issue}</small>}
      <button
        type="button"
        className="btn"
        ref={hangButton}
        data-hang={mode}
        disabled={invalid}
        onClick={() => {
          const game = useGame.getState();
          game.edit(place(ghosts, site, tie));
          if (held && useGame.getState().bp.pieces.includes(held)) game.set({ sel: held.id });
        }}
      >
        {mode === 'grate' ? 'Hang drop grate' : mode === 'chute' ? 'Hang rock chute' : 'Hang between anchors'}{tag?.price && ' · ' + (tag.total ?? tag.price)}
      </button>
    </section>
  );
}

export const useStress = create<{ source?: Blueprint; result?: Stress | null; focus?: string }>(() => ({}));
const percent = (v: number) => Math.round(100 * v) + '%';
const status = (v: number) => (v >= 0.6 ? 'Strained' : v >= 0.3 ? 'Bearing weight' : 'Steady');
export function LoadKey() {
  const { bp, phase, overlay, rec, cinema, pref, sel } = usePick('bp', 'phase', 'overlay', 'rec', 'cinema', 'pref', 'sel');
  const stress = useStress((g) => (g.source === bp ? g.result : undefined));
  const build = phase === 'build';
  useEffect(() => {
    if (!overlay || !build) return;
    let worker: Worker | undefined;
    const timer = setTimeout(() => {
      const done = (result: Stress | null) => {
        useStress.setState({ source: bp, result });
        worker?.terminate();
      };
      try {
        worker = new Worker(new URL('../../sim/stress.worker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = (e) => done(e.data);
        worker.onerror = () => done(null);
        worker.postMessage({ bp, scenario: useGame.getState().scenario() });
      } catch {
        done(null);
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      worker?.terminate();
    };
  }, [overlay, build, bp]);
  if (!overlay || cinema) return null;
  const fail =
    phase === 'review' &&
    rec?.events.find(
      (e) => ['release', 'split', 'fracture'].includes(e.type) && rec.blueprint.pieces.some((p) => p.id === e.id),
    );
  return (
    <section className="stress-key panel" aria-label="Structural stress">
      <button className="stress-close" aria-label="Hide stress" onClick={() => pref({ overlay: false })}>
        ×
      </button>
      <b>{!build ? 'Live load' : stress ? stress.swings?.size ? bp.pieces.some(p=>p.sling?.deadfall) ? 'Test release' : 'Test swing' : 'Self-weight' : stress === null ? 'Preview unavailable' : 'Testing load…'}</b>
      <span>
        <i />
        Steady <i />
        Loaded <i />
        At risk
      </span>
      {build && stress && swingMessage(stress,sel,bp)}
      {build && stress && !stress.swings?.size && !sel && stress.slipped.size > 0 && (
        <small>{label([...stress.slipped][0])} moves under its own weight</small>
      )}
      {fail && (
        <button className="btn" onClick={() => jump(fail)}>
          First failure · {label(fail.id)}
        </button>
      )}
    </section>
  );
}

export function Ropes({ id }: { id: string }) {
  useTick();
  const { bp: plan, rec, phase, edit, overlay, pref, playing } = usePick('bp', 'rec', 'phase', 'edit', 'overlay', 'pref','playing');
  const known = useGame(g=>g.ledger?.known);
  const [choice, choose] = useState('');
  const [show, expand] = useState(false);
  const build = phase === 'build',
    r = build ? null : rec,
    bp = r?.blueprint ?? plan;
  const stress = useStress((g) => (g.source === bp ? g.result : undefined));
  const p = bp.pieces.find((p) => p.id === id);
  const ties = bp.fastenings.filter((f) => f.kind === 'rope' && (f.a === id || f.b === id));
  const f = ties.find((t) => t.id === choice) ?? ties.find((t) => t.rig) ?? ties[0];
  const pick = show ? f?.id : undefined;
  useEffect(() => {
    useStress.setState({ focus: pick });
    return () => {
      useStress.setState({ focus: undefined });
    };
  }, [pick]);
  if (!p || p.fixed || !['post', 'beam', 'brace', 'plank', 'stone', 'block', 'merlon', 'wedge'].includes(p.kind))
    return null;
  const tick = player.cursor;
  const b = r?.bodies.find((b) => b?.id === id),
    xf = new Float32Array(POSE);
  const load = r && b && alive(b, tick) && pose(r, b.slot, tick, frameAt(r, tick), xf) ? xf[7] : stress?.pieces.get(id);
  const line = f && r ? (indexOf(r).ties.get(f.id) ?? []).filter((e) => e.tick <= tick) : [],
    last = line.at(-1);
  const broken = line.findLast((e) => e.type === 'release');
  const joined = f && bp.pieces.find((p) => p.id === f.a),
    peer = f && bp.pieces.find((p) => p.id === (f.a === id ? f.b : f.a));
  const lost =
    broken ||
    (r &&
      f &&
      [f.a, f.b].some((k) => {
        const m = r.bodies.find((b) => b?.id === k);
        return m && !alive(m, tick);
      }));
  const raised = line.some((e) => e.rope === 'reinforced');
  const busy = !!last?.rope && ['walking', 'pulling', 'cutting', 'reinforcing'].includes(last.rope);
  const canRun = phase === 'run' && !r?.result && !lost;
  const config = build || (canRun && !!r?.scenario.village && !busy);
  const pausedLong = canRun && !!r?.scenario.village && !playing;
  const rig = f && r && !pausedLong ? rigAt(f, indexOf(r).ties.get(f.id), tick) : f?.rig,
    opts = rig ?? simpleCord;
  const scenario = r?.scenario ?? useGame.getState().scenario();
  const point = joined && controlAt(joined, scenario, rig);
  const wet = point && scenario.moats?.some((m) => inRect(m, point[0], point[2]));
  const change = (rig?: Rig) => {
    if (build || pausedLong) edit((b) => ({ ...b, fastenings: b.fastenings.map((t) => (t.id === f.id ? { ...t, rig } : t)) }));
    else order({ type: 'rig', id: f.id, rig });
  };
  const update = (patch: Partial<Rig>) => change({ ...opts, ...patch });
  const weights = bp.pieces.filter((p) => !p.fixed && !p.cargo && ['stone', 'block'].includes(p.kind));
  const gates = bp.pieces.filter((p) => !p.fixed && ['gate', 'bridge'].includes(p.kind));
  const send = (action: 'cut' | 'cancel' | 'reinforce') => order({ type: 'rope', id: f.id, action });
  return (
    <>
      {(build || (canRun && scenario.village && known && !lockOf('logroll',known))) && p.kind==='post' && plan.pieces.some(t=>t.id===id) && !attached(p.id,plan) && !scenario.fixed && scenario.allowed.includes('logroll') &&
        <Hang post={p} bp={plan} site={scenario} />}
      {p.sling && (build || (canRun && scenario.village && !lost)) &&
        <SwingControls p={p} bp={build ? bp : plan} site={scenario} build={build}/>}
      <button type="button" className="btn stress-toggle" aria-pressed={overlay} onClick={() => pref({ overlay: !overlay })}>
        {build && p.sling ? overlay ? 'Hide stress' : p.sling.deadfall ? 'Show stress · test drop' : 'Show stress · test swing' : overlay && load != null ? status(load) + ' · ' + percent(load) : overlay ? 'Hide stress' : 'Show stress'}
      </button>
      {overlay && !p.sling && (stress?.slipped.has(id) || (load ?? 0) >= 0.3) && (
        <small className="stress-tip">
          {p.kind === 'stone' || p.kind === 'block' || p.kind === 'wedge'
            ? 'Widen the footing under this stone.'
            : p.kind === 'post'
              ? 'Brace the post against the ground.'
              : 'Brace the free end or add a post below.'}
        </small>
      )}
      {f && joined && (
        <section className="rig-controls">
          <button type="button" className="rig-open" aria-expanded={show} onClick={() => expand(!show)}>
            {show ? '▾' : '▸'} Ropes & releases {ties.length > 1 ? '· ' + ties.length : ''}
          </button>
          {show && (
            <>
              <label>
                Rope
                <select aria-label="Rope connection" value={f.id} onChange={(e) => choose(e.target.value)}>
                  {ties.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.cable ? 'Rope to '+label(t.a === id ? t.b : t.a) : p.sling ? 'Release cord' : 'To '+label(t.a === id ? t.b : t.a)}
                    </option>
                  ))}
                </select>
              </label>
              {(build || pausedLong) && <button type="button" className="btn" onClick={()=>openRopes(f.id)}>
                {f.cable?'Edit rope points':'Draw tripwire'}
              </button>}
              {overlay && stress?.ties.has(f.id) && <small>Joint load · {percent(stress.ties.get(f.id)!)}</small>}
              {config && (
                <>
                  <label>
                    Release
                    <select
                      aria-label="Release"
                      value={rig?.mode ?? ''}
                      onChange={(e) => {
                        const mode = e.target.value as Rig['mode'];
                        if (!mode) change();
                        else
                          update({
                            mode, wire: undefined,
                            threshold: mode === 'weak' ? 50 : 150,
                            ...(p.sling && ['wire','plate'].includes(mode) ? wireOffset(p,bp.pieces) :
                              {dx:p.sling?0:Math.max(-6,Math.min(6,opts.dx)), dz: ['wire', 'plate'].includes(mode) ? 1.25 : -1.25}),
                          });
                      }}
                    >
                      <option value="">Plain rope</option>
                      <option value="cord">Cut cord</option>
                      <option value="lever">Lever</option>
                      <option value="wire">Tripwire</option>
                      <option value="plate">Pressure plate</option>
                      {!p.sling && <option value="weak">Breakaway</option>}
                    </select>
                  </label>
                  {rig && (
                    <>
                      {(rig.mode === 'plate' || rig.mode === 'weak') && (
                        <label>
                          {rig.mode === 'plate' ? 'Weight' : 'Load'}
                          <select value={rig.threshold} onChange={(e) => update({ threshold: +e.target.value })}>
                            {(rig.mode === 'plate'
                              ? [50, 100, 150, 200, 250, 300, 400]
                              : [5, 10, 20, 30, 40, 45, 50, 60, 70, 80, 90, 95]
                            ).map((n) => (
                              <option key={n} value={n}>
                                {n}
                                {rig.mode === 'plate' ? ' kg' : '%'}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      {rig.mode !== 'weak' && !rig.wire &&
                        (['dx', 'dz'] as const).map((k) => (
                          <label key={k}>
                            {k === 'dx' ? 'Across' : 'Forward'}{' '}
                            <input
                              aria-label={k === 'dx' ? 'Across' : 'Forward'}
                              type="range"
                              min="-6"
                              max="6"
                              step={p.sling ? .01 : .25}
                              value={rig[k]}
                              onChange={(e) => update({ [k]: +e.target.value })}
                            />
                            <output>{(k === 'dx' ? point![0] - joined.x : point![2] - joined.z).toFixed(2)}</output>
                          </label>
                        ))}
                      {wet && <small role="alert">Move the release onto dry land.</small>}
                      {gates.length > 0 && weights.length > 0 && (
                        <>
                          <label>
                            Pulley
                            <select
                              value={rig.lift ?? ''}
                              onChange={(e) =>
                                update({
                                  lift: e.target.value || undefined,
                                  weight: e.target.value ? weights[0].id : undefined,
                                })
                              }
                            >
                              <option value="">None</option>
                              {gates.map((g) => (
                                <option key={g.id} value={g.id}>
                                  {label(g.id)}
                                </option>
                              ))}
                            </select>
                          </label>
                          {rig.lift && (
                            <>
                              <label>
                                Motion
                                <select
                                  value={rig.lower ? 'lower' : 'lift'}
                                  onChange={(e) => update({ lower: e.target.value === 'lower' ? true : undefined })}
                                >
                                  <option value="lift">Raise</option>
                                  <option value="lower">Lower</option>
                                </select>
                              </label>
                              <label>
                                Weight
                                <select value={rig.weight ?? ''} onChange={(e) => update({ weight: e.target.value })}>
                                  {weights.map((w) => (
                                    <option key={w.id} value={w.id}>
                                      {label(w.id)}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <small>
                                The stone must fall 0.55 m to {rig.lower ? 'lower' : 'raise'} {label(rig.lift)}.
                              </small>
                            </>
                          )}
                        </>
                      )}
                    </>
                  )}
                </>
              )}
              {lost ? (
                <small>
                  {(r && broken?.inferred ? namesIn(broken.inferred, r, true) : null) ?? 'This rope has come loose.'}
                </small>
              ) : (
                <>
                  <small>
                    {busy || last?.type === 'refused'
                      ? r && last
                        ? namesIn(last.observed, r, true)
                        : last?.observed
                      : opts.mode === 'plate'
                        ? 'Combined raider weight releases this joint.'
                        : opts.mode === 'wire'
                          ? 'The first raider across the wire releases the rope.'
                          : opts.mode === 'weak'
                            ? 'Breaks at the chosen bending load.'
                            : opts.mode === 'lever'
                              ? 'A guard or mason must reach the lever.'
                              : 'A guard or mason walks to the cord and cuts it.'}
                  </small>
                  {canRun && (
                    <div className="tools">
                      {busy ? (
                        <button className="btn" onClick={() => send('cancel')}>
                          Cancel order
                        </button>
                      ) : (
                        <>
                          <button className="btn" onClick={() => send('cut')}>
                            {rig?.mode === 'lever' ? 'Pull lever' : 'Cut rope'}
                          </button>
                          {!raised && !p.sling && (
                            <button
                              className="btn"
                              title="Send a mason to strengthen the joint by half"
                              onClick={() => send('reinforce')}
                            >
                              Reinforce
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                  {raised && <small>Reinforced · 50% stronger</small>}
                  {build && (
                    <small>
                      {p.sling?.deadfall === 'grate' ? 'Releases the grate and its stones.' : p.sling?.deadfall === 'chute' ? 'Tips the deck to spill its stones.' : p.sling ? 'Releases the swing, leaving both suspension ropes intact.' : 'Releases '+label(id)+' from '+(peer ? label(peer.id) : 'the ground')+'. Other ties stay in place.'}
                    </small>
                  )}
                </>
              )}
            </>
          )}
        </section>
      )}
    </>
  );
}
