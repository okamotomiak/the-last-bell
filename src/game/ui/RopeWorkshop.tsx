'use client';
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { create } from 'zustand';
import { Spherical, Vector3 } from 'three';
import {
  cableHost,
  pieceLabel,
  knotAt,
  wirePoints,
  sizeOf,
  placementError,
  type V3,
  type Fastening,
  type Piece,
  type Blueprint,
} from '../../sim/model.ts';
import { add, rot } from '../../sim/math.ts';
import { attached, movePiece } from '../editing.ts';
import { practiceTraps } from '../practice.ts';
import type { Prompt } from '../trapLessons.ts';
import { Icon } from './icons.tsx';
import { useGame } from '../store.ts';
import { live } from '../view/live.ts';
import { connect, drawWire, knots, knotWorld, lengthOf, rehang, setLine, type End, type Knot } from '../ropeEditor.ts';
import { projection, orbit, grid, distance, proximity, nearest, type Frame, type View, type XY } from './rigProjection.ts';
import { usePick, useScenario } from './bits.tsx';
import { SaveTrap } from './TrapPlans.tsx';
import type { Trial } from '../ropeTrial.ts';
import './ropeWorkshop.css';

const workshop = create<{ active: boolean; id?: string }>(() => ({ active: false }));
export function openRopes(id?: string) {
  useGame.getState().set({ tool: 'fasten', sel: null, panel: false, coach: -1, tag: null, cinema: false });
  workshop.setState({ active: true, id });
}
function close() {
  workshop.setState({ active: false, id: undefined });
  useGame.getState().set({ tool: 'select', sel: null });
}
export function exitRopes() {
  workshop.setState({ active: false, id: undefined });
}
export const useDrawing = () => workshop((s) => s.active);
export function RopeTile() {
  const active = workshop((s) => s.active);
  return (
    <button
      type="button"
      className="tile rope-tile"
      title="Draw ropes, pulleys and tripwires"
      aria-pressed={active}
      onClick={() => (active ? close() : openRopes())}
    >
      <svg width="30" height="26" viewBox="0 0 32 28" fill="none" stroke="currentColor" strokeWidth="2.3">
        <path d="M5 6Q10 35 26 7" />
        <circle cx="5" cy="6" r="3" />
        <circle cx="26" cy="7" r="4" />
        <path d="M26 11V24M22 24H30" />
      </svg>
      <span>Ropes</span>
    </button>
  );
}
export function RopeWorkshop() {
  const { active, id } = workshop();
  const { sid, phase, tool, playing, screen } = usePick('sid', 'phase', 'tool', 'playing', 'screen');
  const on = active && screen === 'play' && tool === 'fasten' && (phase === 'build' || (phase === 'run' && !playing));
  useEffect(() => {
    if (active && !on) exitRopes();
  }, [active, on]);
  return on ? <Bench key={sid} initial={id} /> : null;
}
type Mode = 'line' | 'move' | 'via' | 'wire' | 'edit';
type Grab = { start: XY; last: XY; id?: string; end?: End; stake?: 0 | 1; part?: Piece; knot?: Knot; pan?: boolean };
const title = (p: Piece) => pieceLabel(p.id, p);
const amber = '#ffc566',
  white = '#fff1c9',
  blue = '#71ead6',
  red = '#ff8e61';
const path = (dots: XY[]) => dots.map((d) => d.x + ',' + d.y).join(' ');
function focus(bp: Blueprint, w: number, h: number, id?: string): Frame {
  const host = bp.pieces.find((p) => p.id === id);
  const focus = bp.pieces.filter((p) => cableHost(p) && (!host || Math.hypot(p.x - host.x, p.z - host.z) < 6));
  const centre: V3 = host ? [host.x, 2.3, host.z] : [0, 2.3, 0];
  if (focus.length) {
    for (const ax of [0, 2] as const) {
      const vs = focus.map((p) => (ax === 0 ? p.x : p.z));
      centre[ax] = (Math.max(...vs) + Math.min(...vs)) / 2;
    }
  }
  return { centre, scale: Math.max(24, Math.min(w / 10, (h - 110) / 6.5)) };
}

export interface GuideStep {
  action: Prompt;
  preview: boolean;
  advance: () => void;
  tested: () => void;
  angle: 'side' | 'front';
}
export function Bench({ initial, guide, done }: { initial?: string; guide?: GuideStep; done?: () => void }) {
  const { bp, edit, undo, redo, past, future, phase, fastenWith } = usePick(
    'bp',
    'edit',
    'undo',
    'redo',
    'past',
    'future',
    'phase',
    'fastenWith',
  );
  const site = useScenario(),
    build = phase === 'build';
  const svg = useRef<SVGSVGElement>(null),
    grab = useRef<Grab | null>(null);
  const [{ w, h }, resize] = useState({ w: 0, h: 0 });
  const [freeView, viewAs] = useState<View>('yard'),
    [frame, reframe] = useState<Frame>(() => focus(bp, 960, 580));
  const [snap, setSnap] = useState(true),
    [mode, setMode] = useState<Mode>(initial ? 'edit' : 'line');
  const [selected, choose] = useState(initial),
    [start, setStart] = useState<Knot>(),
    [stake, stakeAt] = useState<V3>();
  const [hover, point] = useState<XY>(),
    [drag, dragTo] = useState<Grab>();
  const [hint, warn] = useState(''),
    [part, pick] = useState<string>();
  const [trial, simulate] = useState<Trial>(),
    [tick, seek] = useState(0),
    [testing, busy] = useState(false);
  const worker = useRef<Worker | null>(null);
  const trialFrame = trial?.frames[tick];
  const view = guide ? (trial ? (freeView === 'yard' ? guide.angle : freeView) : (guide.action.view ?? 'yard')) : freeView;
  const complete = !!trial && tick === trial.frames.length - 1;
  useEffect(() => {
    if (complete) guide?.tested();
  }, [complete, guide?.tested]);
  useLayoutEffect(() => {
    if (!guide || view === 'yard' || !w || !h) return;
    const scale = Math.min(w / 10, (h - 60) / 7);
    reframe({ centre: [0, view === 'plan' ? 0 : 2.2, view === 'side' ? 1 : 0], scale: Math.max(scale, 8) });
  }, [w, h, view, !!guide]);
  // A keyboard undo, sale or falling support can invalidate a partial gesture.
  useLayoutEffect(() => {
    if (start && !bp.pieces.some((q) => q.id === start.id)) clearGesture();
  }, [bp, start]);
  const [paused, pause] = useState(false);
  const [trialId, setTrialId] = useState<string>();
  const [, refresh] = useState(0);
  useLayoutEffect(() => {
    const box = svg.current!;
    const measure = () => resize({ w: box.clientWidth, h: box.clientHeight });
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    measure();
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (view !== 'yard') return;
    let last = '',
      id = 0;
    function update() {
      const camera = orbit()?.object;
      const sig = camera?.matrixWorld.elements.join(',') ?? '';
      if (sig !== last) {
        last = sig;
        refresh((n) => n + 1);
      }
      id = requestAnimationFrame(update);
    }
    update();
    return () => cancelAnimationFrame(id);
  }, [view]);
  useEffect(() => {
    resetTrial();
    return () => worker.current?.terminate();
  }, [bp]);
  useEffect(() => {
    if (!trial || paused) return;
    const id = setInterval(() => seek((t) => Math.min(t + 1, trial.frames.length - 1)), 1000 / trial.fps);
    return () => clearInterval(id);
  }, [trial, paused]);
  useEffect(() => {
    if (trial && tick === trial.frames.length - 1) pause(true);
  }, [trial, tick]);
  function resetTrial() {
    worker.current?.terminate();
    worker.current = null;
    busy(false);
    simulate(undefined);
    seek(0);
    pause(false);
  }
  function trialRun(id?: string) {
    resetTrial();
    warn('');
    clearGesture();
    setTrialId(id);
    busy(true);
    let job: Worker;
    try {
      job = new Worker(new URL('../ropeTrial.worker.ts', import.meta.url), { type: 'module' });
      worker.current = job;
    } catch {
      busy(false);
      warn('Test unavailable. Try again or return to the build.');
      return;
    }
    const finish = (result: Trial | null) => {
      if (worker.current !== job) return;
      resetTrial();
      if (result) {
        simulate(result);
        if (!guide && view === 'yard') switchView('side');
      } else warn('Could not test this layout. The yard is unchanged.');
    };
    job.onmessage = (e) => finish(e.data);
    job.onerror = () => finish(null);
    job.postMessage({ bp, site, id });
  }
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (guide || e.key !== 'Escape' || (e.target as HTMLElement)?.matches('input,select,textarea')) return;
      e.preventDefault();
      e.stopPropagation();
      if (trial || testing) resetTrial();
      else if (start || mode === 'wire' || mode === 'via') f ? select(f.id) : tool('line');
      else (done ?? close)();
    }
    window.addEventListener('keydown', escape, true);
    return () => window.removeEventListener('keydown', escape, true);
  });
  const pieces = trialFrame ? bp.pieces.filter((p) => trialFrame.pieces.some((q) => q.id === p.id)) : bp.pieces;
  const ropes = bp.fastenings.filter(
    (f) => f.kind === 'rope' && (f.cable || f.rig || f.id === selected) && bp.pieces.some((p) => p.id === f.a),
  );
  const f = ropes.find((f) => f.id === selected);
  const host = (id: string) => bp.pieces.find((p) => p.id === id)!;
  const world = (k: Knot): V3 => {
    const t = trialFrame?.pieces.find((p) => p.id === k.id);
    return t ? add(t.centre, rot(t.q, k.point)) : knotWorld(bp.pieces, k);
  };
  const P = projection(view, w, h, frame),
    { screen } = P;
  const lines = P.lines(pieces.filter(cableHost));
  const proj = (k: Knot) => screen(world(k));
  const targets = ropes
    .filter((q) => !trialFrame?.gone.includes(q.id))
    .map((q) => {
      const ends = q.cable ? knots(q).map((k) => ({ ...proj(k), end: k.end })) : [];
      const wire = q.rig?.wire ? wirePoints(host(q.a), site, q.rig).map(screen) : [];
      return { q, ends, wire };
    });
  const skip = start ? [start.id] : mode === 'via' && f ? [f.a, f.b] : [];
  const near = hover ? nearest(hover, lines, snap, skip) : undefined;
  const aim = near ? proj(near) : hover;
  const selectedPart = bp.pieces.find((p) => p.id === part);
  const here = [0, 0, 0] as V3;
  function ground(pt: XY): V3 {
    const pos = P.world(pt, here, true);
    return [grid(pos[0], snap), 0, grid(pos[2], snap)];
  }
  function moved(g: Grab, pt: XY) {
    const p = g.part!,
      o: V3 = [p.x, p.y, p.z];
    const start = P.world(g.start, o),
      end = P.world(pt, o);
    const delta = (i: number) => grid(end[i] - start[i], snap);
    return { ...p, x: p.x + delta(0), y: p.y + delta(1), z: p.z + delta(2) };
  }
  const ghost = drag?.part && hover ? moved(drag, hover) : undefined;
  function switchView(next: View) {
    if (view === 'yard' || next === 'yard' || next === 'plan') reframe(focus(bp, w, h, f?.a ?? part));
    viewAs(next);
    point(undefined);
    warn('');
  }
  function clearGesture() {
    setStart(undefined);
    stakeAt(undefined);
    dragTo(undefined);
    grab.current = null;
    warn('');
  }
  function tool(m: Mode) {
    clearGesture();
    setMode(m);
    pick(undefined);
    if (m === 'line' || m === 'move') choose(undefined);
    if (m === 'wire' && view !== 'plan') switchView('plan');
  }
  function select(id: string) {
    clearGesture();
    setMode('edit');
    choose(id);
    pick(undefined);
  }
  function apply(next: Fastening, tag?: string) {
    const nextBP = setLine(bp, site, next);
    if (typeof nextBP === 'string') {
      warn(nextBP);
      return;
    }
    edit(() => nextBP, tag);
    if (!build || useGame.getState().bp.fastenings.some((q) => q.id === next.id)) select(next.id);
    else warn('Could not place the rope. Check the available budget.');
  }
  function shift(p: Piece) {
    const issue = placementError(p, bp.pieces, site, bp.rubble);
    if (issue) {
      warn(issue);
      return;
    }
    const next = movePiece(p, site, fastenWith)(bp);
    if (next === bp) {
      warn('This piece is supporting a fixed assembly.');
      return;
    }
    edit(() => next);
    warn('');
  }
  function zoom(factor: number) {
    if (view === 'yard') live.pinch.k /= factor;
    else reframe({ ...frame, scale: Math.max(10, Math.min(250, frame.scale * factor)) });
  }
  function pan(g: Grab, pt: XY) {
    const dx = pt.x - g.last.x,
      dy = pt.y - g.last.y;
    if (view === 'yard') {
      const o = orbit();
      if (!o) return;
      const s = new Spherical().setFromVector3(o.object.position.clone().sub(o.target));
      s.theta -= dx * 0.006;
      s.phi = Math.max(0.16, Math.min(1.52, s.phi - dy * 0.006));
      o.object.position.copy(new Vector3().setFromSpherical(s)).add(o.target);
    } else {
      const centre: V3 = [...frame.centre];
      centre[P.axis] -= dx / frame.scale;
      centre[P.vertical] -= (dy * P.sign) / frame.scale;
      reframe({ ...frame, centre });
    }
    g.last = pt;
  }
  const xy = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  function down(e: PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary || e.button !== 0) return;
    const pt = xy(e),
      g: Grab = { start: pt, last: pt };
    point(pt);
    warn('');
    grab.current = g;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (testing || trial) {
      g.pan = true;
      return;
    }
    if (mode === 'wire') return;
    g.knot = nearest(pt, lines, snap, skip);
    if (mode === 'via' || start) return;
    if (mode === 'move') {
      const line = lines
        .filter((l) => proximity(pt, l.a, l.b) < 20)
        .sort((a, b) => proximity(pt, a.a, a.b) - proximity(pt, b.a, b.b))[0];
      if (line) {
        pick(line.p.id);
        if (!line.p.tree && !attached(line.p.id, bp)) g.part = line.p;
        else warn('This anchor stays fixed.');
      } else g.pan = true;
      return;
    }
    if (mode === 'edit') {
      const focus = targets.find((t) => t.q === f);
      const end = focus?.ends.find((k) => distance(k, pt) < 17);
      if (end) {
        g.end = end.end;
        g.id = f?.id;
        return;
      }
      const j = focus?.wire.findIndex((k) => distance(k, pt) < 18);
      if (j === 0 || j === 1) {
        g.stake = j;
        g.id = f?.id;
        return;
      }
    }
    if (!g.knot || mode === 'edit') {
      const hit = targets.find(({ ends, wire }) =>
        [ends, wire].some((v) => v.some((a, i) => i > 0 && proximity(pt, v[i - 1], a) < 12)),
      );
      if (hit) {
        g.id = hit.q.id;
        return;
      }
    }
    if (!g.knot) g.pan = true;
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    const pt = xy(e);
    point(pt);
    const g = grab.current;
    if (g?.pan) pan(g, pt);
    else if (g && distance(pt, g.start) > 4) dragTo(g);
  }
  function up(e: PointerEvent<SVGSVGElement>) {
    const pt = xy(e),
      g = grab.current;
    grab.current = null;
    dragTo(undefined);
    if (!g || g.pan || trial || testing) return;
    const pulled = distance(pt, g.start) > 5;
    if (g.part) {
      if (pulled) shift(moved(g, pt));
      return;
    }
    if (mode === 'move') return;
    if (g.stake !== undefined && f?.rig?.wire) {
      if (!pulled) return;
      if (view === 'front' || view === 'side') {
        switchView('plan');
        return;
      }
      const points = wirePoints(host(f.a), site, f.rig);
      points[g.stake] = ground(pt);
      apply(drawWire(host(f.a), f, ...points));
      return;
    }
    if (mode === 'wire' && f) {
      const a = stake ?? (pulled ? ground(g.start) : undefined);
      if (a) apply(drawWire(host(f.a), f, a, ground(pt)));
      else stakeAt(ground(pt));
      return;
    }
    const k = nearest(pt, lines, snap, skip);
    if (g.end && f) {
      if (pulled && k) apply(rehang(bp, f, g.end, k));
      else if (pulled) warn('Drop the knot onto a highlighted part.');
      return;
    }
    if (g.id) {
      select(g.id);
      return;
    }
    if (mode === 'via' && f) {
      if (k) apply(rehang(bp, f, 'via', k));
      else warn('Pick a third part for the pulley.');
      return;
    }
    const a = start ?? g.knot;
    if (!a) return;
    if (k && k.id !== a.id) {
      const rec = useGame.getState().rec;
      const reserved =
        build || !rec
          ? undefined
          : new Set([...rec.blueprint.fastenings.map((q) => q.id), ...rec.events.flatMap((e) => (e.tie ? [e.tie] : []))]);
      apply(connect(bp, a, k, undefined, reserved));
    } else if (!start) {
      setMode('line');
      choose(undefined);
      setStart(a);
    } else warn('Choose another part to finish the rope.');
  }
  const first = start ?? drag?.knot;
  const report =
    trial &&
    (complete
      ? trial.note
      : trial.releaseFrame >= 0 && tick < trial.releaseFrame
        ? 'Watch the rope for the release.'
        : 'Watch the load. Drag the slider to rewind.');
  const help =
    hint ||
    (testing
      ? 'Testing a copy of the yard…'
      : report
        ? report
        : !lines.length && !f
          ? 'Place posts and a beam from the bar below, then reopen Ropes.'
          : mode === 'wire'
            ? stake
              ? 'Pick the other end of the wire.'
              : 'Tap two places on the ground or drag across the path.'
            : mode === 'via'
              ? 'Choose a dot on a third part for the pulley.'
              : mode === 'move'
                ? 'Drag a part to move it. Use the front or side grid to set its height.'
                : mode === 'line'
                  ? first
                    ? 'Choose a dot on another part.'
                    : 'Tap a dot on each part. Use a grid if the dots overlap.'
                  : f?.cable
                    ? 'Drag a knot to move it. Add a pulley or draw a tripwire.'
                    : 'Choose a rope, then pick a release.');
  const lineStart = first && bp.pieces.some((q) => q.id === first.id) ? proj(first) : undefined;
  const isGrid = view !== 'yard',
    editing = !!trial || testing;
  const crowded = view === 'yard' && lines.length > 8;
  const spot = guide?.action.point && screen(guide.action.point);
  const origin = guide?.action.from && screen(guide.action.from);
  const lifting = !!(origin && spot && guide?.action.view === 'front');
  const [liftAt, moveLift] = useState<number>();
  const liftY = liftAt !== undefined && lifting ? Math.min(origin!.y, Math.max(spot!.y, liftAt)) : undefined;
  const ids = bp.pieces.filter((p) => cableHost(p) || p.sling || p.cargo);
  const parts = new Map(ids.map((p) => [p.id, p]));
  const shapes = trialFrame
    ? trialFrame.pieces.map((pose) => ({ p: parts.get(pose.fragment?.source ?? pose.id), current: pose }))
    : ids.map((p) => ({ p, current: undefined }));
  return (
    <section aria-label="Rope workshop" className="rope-work" data-grid={isGrid}>
      <svg
        ref={svg}
        className="rope-board"
        aria-label="Rope points"
        width="100%"
        height="100%"
        onPointerDown={guide && !trial ? undefined : down}
        onPointerMove={guide && !trial ? undefined : move}
        onPointerUp={up}
        onPointerCancel={clearGesture}
        onPointerLeave={() => {
          if (!grab.current) point(undefined);
        }}
        onWheel={guide && !trial ? undefined : (e) => zoom(Math.exp(-Math.sign(e.deltaY) * 0.13))}
      >
        {isGrid && (
          <>
            <defs>
              {[1, 4].map((n) => (
                <pattern
                  key={n}
                  id={'rg' + n}
                  width={frame.scale / n}
                  height={frame.scale / n}
                  patternUnits="userSpaceOnUse"
                  x={P.left}
                  y={P.top}
                >
                  <path
                    d={'M0 ' + frame.scale / n + ' V0 H' + frame.scale / n}
                    fill="none"
                    stroke={n === 1 ? '#627069' : '#37403d'}
                    strokeWidth="1.5"
                  />
                </pattern>
              ))}
            </defs>
            <rect width="100%" height="100%" fill="url(#rg4)" />
            <rect width="100%" height="100%" fill="url(#rg1)" />
            {view !== 'plan' ? (
              <>
                <rect x={0} y={P.top} width={w} height={h} fill="#665238" opacity=".48" />
                <path d={'M0 ' + P.top + ' H' + w} stroke="#ddbe83" strokeWidth={2} />
                {Array.from({ length: 9 }, (_, i) => (
                  <text className="rig-axis" key={i} x={12} y={P.top - frame.scale * i - 5}>
                    {i} m
                  </text>
                ))}
              </>
            ) : (
              <>
                <rect
                  x={P.left + site.build.x0 * frame.scale}
                  y={P.top + site.build.z0 * frame.scale}
                  width={(site.build.x1 - site.build.x0) * frame.scale}
                  height={(site.build.z1 - site.build.z0) * frame.scale}
                  stroke="#f7dba5"
                  strokeDasharray="8 6"
                  fill="none"
                />
                <text className="rig-axis" x={16} y={h - (guide && !trial ? 20 : 80)}>
                  ↑ Raiders
                </text>
              </>
            )}
            {shapes.map(({ p, current }) => {
              if (!p) return null;
              const shown = ghost?.id === p.id ? ghost : p;
              const [l, y, d] = current?.fragment?.size ?? sizeOf(p);
              const points = [-1, 1].flatMap((x) =>
                [-1, 1].flatMap((v) =>
                  [-1, 1].map((z) => {
                    const off: V3 = [(x * l) / 2, (v * y) / 2, (z * d) / 2];
                    return screen(current ? add(current.centre, rot(current.q, off)) : knotAt(shown, off));
                  }),
                ),
              );
              const stone = ['stone', 'block'].includes(p.kind);
              const centre = screen(current?.centre ?? [p.x, p.y, p.z]);
              return (
                <g
                  key={current?.id ?? p.id}
                  stroke={p.id === part ? amber : stone ? '#adae9f' : '#d3a768'}
                  fill={stone ? '#6b726e' : '#79502e'}
                  strokeWidth={1.5}
                >
                  {p.cargo && !current?.fragment ? (
                    <circle cx={centre.x} cy={centre.y} r={(l * frame.scale) / 2} />
                  ) : (
                    [
                      [0, 2, 6, 4],
                      [0, 1, 3, 2],
                      [0, 4, 5, 1],
                      [7, 6, 2, 3],
                      [7, 5, 4, 6],
                      [7, 3, 1, 5],
                    ].map((face, i) => <polygon key={i} points={path(face.map((j) => points[j]))} />)
                  )}
                </g>
              );
            })}
          </>
        )}
        {!editing &&
          !guide?.preview &&
          !lifting &&
          lines.map(({ p, a, b, dots }) => {
            const quiet = crowded && near?.id !== p.id && f?.cable?.via?.id !== p.id && f?.a !== p.id && f?.b !== p.id;
            return (
              <g key={p.id} opacity={skip.includes(p.id) ? 0.3 : quiet ? 0.72 : 1} data-host={p.id}>
                <line
                  x1={a.x}
                  x2={b.x}
                  y1={a.y}
                  y2={b.y}
                  stroke={part === p.id ? amber : white}
                  opacity={part === p.id ? 0.92 : 0.36}
                  strokeWidth={part === p.id ? 6 : 2}
                />
                {mode !== 'move' &&
                  mode !== 'wire' &&
                  dots.map((d, i) => (
                    <circle
                      key={i}
                      cx={d.x}
                      cy={d.y}
                      r={quiet ? 3 : snap ? 5.5 : 3.5}
                      stroke="#211707"
                      strokeWidth={2}
                      fill={white}
                    />
                  ))}
              </g>
            );
          })}
        {!guide?.preview &&
          targets.map(({ q, ends, wire }) => {
            const active = q === f,
              col = active ? amber : '#deb478';
            return (
              <g key={q.id} data-rope={q.id}>
                {ends.length > 0 && (
                  <>
                    <polyline points={path(ends)} fill="none" stroke="#231808" strokeWidth={active ? 6 : 4} />
                    <polyline
                      points={path(ends)}
                      fill="none"
                      stroke={col}
                      strokeWidth={active ? 3.4 : 2.2}
                      strokeDasharray={q.cable?.slack ? '7 3' : undefined}
                    />
                    {ends.map((d, i) =>
                      d.end === 'via' ? (
                        <g key={i} transform={'translate(' + d.x + ' ' + d.y + ')'}>
                          <circle r={12} stroke={col} strokeWidth={3} fill="#302817" />
                          <path d="M-10 0H10 M0 -10V10" stroke={col} strokeWidth="2.5" />
                          <circle r={4} fill={white} />
                        </g>
                      ) : (
                        <circle key={i} cx={d.x} cy={d.y} r={active ? 8 : 5} fill="#23180c" stroke={col} strokeWidth={3} />
                      ),
                    )}
                  </>
                )}
                {wire.length > 0 && (
                  <>
                    <polyline points={path(wire)} fill="none" stroke="#361409" strokeWidth={6} />
                    <polyline points={path(wire)} fill="none" stroke={red} strokeWidth={3} strokeDasharray="8 4" />
                    {wire.map((d, i) => (
                      <rect
                        key={i}
                        x={d.x - 7}
                        y={d.y - 7}
                        width={14}
                        height={14}
                        stroke="#201a11"
                        strokeWidth={2}
                        fill={red}
                      />
                    ))}
                  </>
                )}
              </g>
            );
          })}
        {ghost && !isGrid && (
          <circle
            cx={screen([ghost.x, ghost.y, ghost.z]).x}
            cy={screen([ghost.x, ghost.y, ghost.z]).y}
            r="13"
            fill="none"
            stroke={amber}
            strokeWidth={3}
          />
        )}
        {lineStart && aim && mode === 'line' && (
          <line x1={lineStart.x} y1={lineStart.y} x2={aim.x} y2={aim.y} stroke={blue} strokeWidth={4} strokeDasharray="6 3" />
        )}
        {drag?.end && f?.cable && aim && (
          <polyline
            points={path(knots(f).map((k) => (k.end === drag.end ? aim : proj(k))))}
            fill="none"
            stroke={blue}
            strokeWidth={4}
          />
        )}
        {drag?.stake !== undefined && f?.rig?.wire && hover && (
          <polyline
            points={path(wirePoints(host(f.a), site, f.rig).map((k, i) => (i === drag.stake ? hover : screen(k))))}
            fill="none"
            stroke={red}
            strokeWidth={4}
          />
        )}
        {mode === 'wire' && hover && (
          <>
            {(stake || drag) && (
              <polyline
                points={path([screen(stake ?? ground(drag!.start)), screen(ground(hover))])}
                fill="none"
                stroke={red}
                strokeWidth={4}
              />
            )}
            <circle
              cx={screen(ground(hover)).x}
              cy={screen(ground(hover)).y}
              r={9}
              fill={red}
              stroke="#301a11"
              strokeWidth={2}
            />
          </>
        )}
        {!editing && near && mode !== 'wire' && mode !== 'move' && (
          <circle cx={proj(near).x} cy={proj(near).y} r={10} fill={blue} stroke="#173b36" strokeWidth={3} />
        )}
        {lineStart && mode === 'line' && (
          <circle cx={lineStart.x} cy={lineStart.y} r={9} fill={blue} stroke="#173b36" strokeWidth={3} />
        )}
        {lifting && liftY !== undefined && (
          <rect
            x={origin!.x - frame.scale * 1.2}
            width={frame.scale * 2.4}
            y={liftY - 6}
            height={12}
            fill="#ebac59"
            stroke="#f8edcc"
            strokeWidth={2}
          />
        )}
        {spot && origin && (
          <g pointerEvents="none">
            <line x1={origin.x} y1={origin.y} x2={spot.x} y2={spot.y} stroke="#17201d" strokeWidth="6" />
            <line
              x1={origin.x}
              y1={origin.y}
              x2={spot.x}
              y2={spot.y}
              stroke={view === 'plan' ? red : amber}
              strokeWidth="3"
              strokeDasharray="7 5"
            />
            <circle r={8} cx={origin.x} cy={origin.y} fill={blue} stroke="#17201d" strokeWidth="3" />
          </g>
        )}
      </svg>
      {guide && !trial && (
        <div className="lesson-actions" key={guide.action.label}>
          {guide.preview && <span className="lesson-preview">What you’ll build</span>}
          {lifting && (
            <button
              type="button"
              className="lesson-grab"
              aria-label="Drag the beam up"
              style={{ left: origin!.x, top: origin!.y, width: frame.scale * 2.4 }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                moveLift(origin!.y);
              }}
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId))
                  moveLift(e.clientY - svg.current!.getBoundingClientRect().top);
              }}
              onPointerCancel={() => moveLift(undefined)}
              onPointerUp={(e) => {
                moveLift(undefined);
                if (e.clientY - svg.current!.getBoundingClientRect().top <= spot!.y + 25) guide.advance();
                else warn('Drag higher, or tap the gold ring.');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  guide.advance();
                }
              }}
            />
          )}
          {spot ? (
            <button
              type="button"
              data-tour-step="point"
              aria-label={guide.action.label}
              className="lesson-point"
              style={{ left: spot.x, top: spot.y }}
              onClick={guide.advance}
            >
              <span aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              className="go lesson-tool"
              data-tour-step="tool"
              disabled={testing}
              onClick={guide.action.test ? () => trialRun(initial) : guide.advance}
            >
              <Icon n={guide.action.icon === 'rope' ? 'fasten' : (guide.action.icon ?? 'select')} size={26} />
              {testing ? 'Testing…' : guide.action.label}
            </button>
          )}
          {hint && (
            <p className="panel lesson-error" role="alert">
              {hint}
            </p>
          )}
        </div>
      )}
      {!guide && (
        <div className="rope-head panel">
          <div className="rope-row">
            {!editing && (
              <>
                <button className="btn" aria-pressed={mode === 'line'} onClick={() => tool('line')}>
                  Tie rope
                </button>
                {build && (
                  <button className="btn" aria-pressed={mode === 'move'} onClick={() => tool('move')}>
                    Move part
                  </button>
                )}
                <button
                  className="btn"
                  title="Snap to marked knots, or choose Free to slide along a part"
                  aria-pressed={snap}
                  onClick={() => setSnap(!snap)}
                >
                  {snap ? 'Snap on' : 'Free'}
                </button>
                <button
                  className="btn"
                  disabled={build && !past.length}
                  onClick={() => {
                    clearGesture();
                    undo();
                  }}
                >
                  Undo
                </button>
                {build && (
                  <button
                    className="btn"
                    disabled={!future.length}
                    onClick={() => {
                      clearGesture();
                      redo();
                    }}
                  >
                    Redo
                  </button>
                )}
              </>
            )}
            <select
              aria-label="Rope view"
              value={view}
              onChange={(e) => {
                clearGesture();
                switchView(e.target.value as View);
              }}
            >
              {!trial && <option value="yard">3D yard</option>}
              {mode !== 'wire' && (
                <>
                  <option value="front">Front grid</option>
                  <option value="side">Side grid</option>
                </>
              )}
              <option value="plan">Top grid</option>
            </select>
            <button className="btn" aria-label="Zoom out" onClick={() => zoom(0.8)}>
              −
            </button>
            <button className="btn" aria-label="Zoom in" onClick={() => zoom(1.25)}>
              +
            </button>
            {build && !editing && (
              <button className="btn" disabled={!lines.length} onClick={() => trialRun(f?.id)}>
                Test {f ? 'release' : 'gravity'}
              </button>
            )}
            {!editing && build && !done && (
              <button className="btn rope-learn" type="button" onClick={practiceTraps}>
                Trap lessons
              </button>
            )}
            <button className="go" onClick={editing ? resetTrial : (done ?? close)}>
              {editing ? 'Back to build' : 'Done'}
            </button>
          </div>
          <div className={'rope-help' + (hint ? ' bad' : '')} role="status">
            {help}
          </div>
        </div>
      )}
      <div className="rope-bottom">
        {trial ? (
          <div className="panel rope-row rope-scrub">
            {guide && (
              <select
                aria-label="Test view"
                value={freeView === 'yard' ? guide.angle : freeView}
                onChange={(e) => viewAs(e.target.value as View)}
              >
                <option value="side">Side</option>
                <option value="front">Front</option>
                <option value="plan">Top</option>
              </select>
            )}
            <button
              className="btn"
              onClick={() => {
                if (tick === trial.frames.length - 1) seek(0);
                pause(!paused);
              }}
            >
              {complete ? 'Replay' : paused ? 'Play' : 'Pause'}
            </button>
            <span>{(tick / trial.fps).toFixed(2)} s</span>
            <input
              aria-label="Test time"
              type="range"
              min={0}
              max={trial.frames.length - 1}
              value={tick}
              onChange={(e) => {
                pause(true);
                seek(+e.target.value);
              }}
            />
            <b>{trialId && trial.releaseFrame >= 0 ? (tick >= trial.releaseFrame ? 'Released' : 'Held') : 'Gravity'}</b>
          </div>
        ) : (
          !testing &&
          !guide && (
            <>
              <div className="panel rope-row">
                {!!ropes.length && (
                  <select
                    aria-label="Choose rope"
                    value={f?.id ?? ''}
                    onChange={(e) => (e.target.value ? select(e.target.value) : tool('line'))}
                  >
                    <option value="">Choose rope</option>
                    {ropes.map((r, i) => (
                      <option key={r.id} value={r.id}>
                        {i + 1} · {title(host(r.a))}
                        {r.cable ? ' – ' + title(host(r.b)) : ''}
                      </option>
                    ))}
                  </select>
                )}
                {mode === 'move' && selectedPart && (
                  <>
                    <b>{title(selectedPart)}</b>
                    <button
                      className="btn"
                      disabled={!!selectedPart.tree || attached(selectedPart.id, bp)}
                      onClick={() => shift({ ...selectedPart, y: selectedPart.y + 0.25 })}
                    >
                      Raise
                    </button>
                    <button
                      className="btn"
                      disabled={!!selectedPart.tree || attached(selectedPart.id, bp)}
                      onClick={() => shift({ ...selectedPart, y: selectedPart.y - 0.25 })}
                    >
                      Lower
                    </button>
                  </>
                )}
                {f && (
                  <>
                    {f.cable && (
                      <>
                        <span className="num" title="Total rope length including slack">
                          {lengthOf(bp.pieces, f).toFixed(2)} m
                        </span>
                        {build && (
                          <label>
                            Slack {Number(f.cable.slack ?? 0).toFixed(2)} m
                            <input
                              type="range"
                              aria-label="Rope slack"
                              aria-valuetext={(f.cable.slack ?? 0).toFixed(2) + ' m'}
                              min={0}
                              max={3}
                              step={0.05}
                              value={f.cable.slack ?? 0}
                              onChange={(e) =>
                                apply({ ...f, cable: { ...f.cable!, slack: +e.target.value } }, 'slack-' + f.id)
                              }
                            />
                          </label>
                        )}
                        <button
                          className="btn"
                          aria-pressed={mode === 'via'}
                          onClick={() =>
                            f.cable!.via ? apply({ ...f, cable: { ...f.cable!, via: undefined } }) : tool('via')
                          }
                        >
                          {f.cable.via ? 'Remove pulley' : 'Add pulley'}
                        </button>
                      </>
                    )}
                    <button className="btn" aria-pressed={mode === 'wire'} onClick={() => tool('wire')}>
                      {f.rig?.wire ? 'Redraw wire' : 'Add tripwire'}
                    </button>
                    {f.rig?.wire && (
                      <button className="btn" onClick={() => apply({ ...f, rig: undefined })}>
                        Clear wire
                      </button>
                    )}
                    {f.cable && (
                      <button
                        className="btn"
                        onClick={() => {
                          edit((b) => ({ ...b, fastenings: b.fastenings.filter((t) => t.id !== f.id) }));
                          tool('line');
                        }}
                      >
                        Untie
                      </button>
                    )}
                  </>
                )}
                {(start || mode === 'via' || mode === 'wire') && (
                  <button className="btn" onClick={() => (f ? select(f.id) : tool('line'))}>
                    Cancel
                  </button>
                )}
              </div>
              {f && (
                <div className="rope-save panel">
                  <SaveTrap key={f.id} id={f.a} bp={bp} />
                </div>
              )}
            </>
          )
        )}
      </div>
    </section>
  );
}
