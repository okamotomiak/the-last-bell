'use client';
import { useEffect, useMemo, useRef, useState, type PointerEvent as PE } from 'react';
import { priceOf, priceText } from '../../sim/village.ts';
import { Pair, type XY as Touch } from '../view/touch.ts';
import { freeToJoin, joinFrame, snapFrame, type Binding } from '../autoJoin.ts';
import { add, sub,rot } from '../../sim/math.ts';
import {
  attachBrace,
  braceSockets,
  brushPart,
  fitBrace,
  shiftParts,
  socketAt,
  type Change,
  type StockBrush,
  type Reflection,
} from '../workshopEdits.ts';
import {
  FASTEN_COST, cost,
  pieceCost,pieceQ,pieceLabel,
  sizeOf,
  inRect,
  isWood,
  knotAt,
  wirePoints,
  type Blueprint,
  type Fastening,
  type Piece,
  type Rect,
  type V3,
} from '../../sim/model.ts';
import {
  bench,
  benchArch,
  blank,
  centre,
  groupAt,
  half,
  join,
  joints,
  linkWire,
  locate,
  parts,
  room,
  round,
  scoutError,
  setPart,
  type Stock,
} from '../designer.ts';
import { addPulley, connect, isJoin, knotWorld, knots, onLine, rehang, setLine, splitLine, type End, type Hold, type Knot, type LineSpot } from '../ropeEditor.ts';
import { BenchHelp } from './BenchHelp.tsx';
import { jointHelp, jointHint, jointValue, jointOptions } from './jointHelp.ts';
import { StressScale } from './Ropes.tsx';
import { ZUP, qinv, qmul } from '../../sim/math.ts';
import { horizontalLog } from '../../sim/model.ts';
import type { StressMode } from '../stressRead.ts';
import type { Stress } from '../../sim/stress.ts';
import type { SimEvent } from '../../sim/tune.ts';
import type { Yard, Centre } from '../designYard.ts';
import { buildArea, clearStart, landAt, landUnder, outsideError, pathFits, testSite, yardFit } from '../designYard.ts';
import { DesignScene, YardLayer, linesAt, type Film } from './DesignScene.tsx';
import {
  drawingSpace,
  fitView,
  gap,
  hull,
  onSegment,
  tip,
  viewpoint,
  type Space,
  type ViewState,
  type Viewpoint,
  type XY,
} from './designerSpace.ts';
import { grab as grabHandle, handles, press, work as working, type Grip, type Handle, type Op } from './partHandles.ts';
import type { Coach } from '../trapLessons.ts';
import type { Snip } from '../designerTest.ts';
import { BuildIcon, Icon } from './icons.tsx';

import { boltAngle, triggers, cordEnd, cordStart } from '../../sim/fittings.ts';
import { signal, spikeFace } from '../workshopEdits.ts';
import { canSpike, faceNames } from '../../sim/spikes.ts';
const joinedUp = 'Tied together. The ropes now share the load where they meet.';
type DrawnLine = { f: Fastening; ends: XY[] };
/** The point on a rope under the pointer, clear of the rope's own ends. With snap it favours the quarter points. */
function ropeSpot(pt: XY, lines: DrawnLine[], snap: boolean, skip?: string) {
  let best: { spot: LineSpot; distance: number } | undefined;
  for (const { f, ends } of lines) {
    if (f.id === skip) continue;
    ends.slice(1).forEach((b, leg) => {
      const a = ends[leg], long = gap(a, b);
      if (long < 30) return;
      let t = ((pt.x - a.x) * (b.x - a.x) + (pt.y - a.y) * (b.y - a.y)) / long ** 2;
      const distance = onSegment(pt, a, b);
      if (distance > 15 || distance >= (best?.distance ?? Infinity) || Math.min(t, 1 - t) * long < 14) return;
      const quarter = Math.round(t * 4) / 4;
      if (snap && quarter > 0 && quarter < 1 && Math.abs(quarter - t) * long < 12) t = quarter;
      best = { spot: { id: f.id, leg, t }, distance };
    });
  }
  return best;
}
// Join tags stand clear of the join, so its hardware stays in view.
const tag = (p: XY): XY => ({ x: p.x + 26, y: p.y - 26 });
export type Tool =
  'signal' | 'arch' | Stock | 'select' | 'rope' | 'chain' | 'pulley' | 'wire' | 'link' | 'joint' | 'spikes' | 'erase' | 'pan' | 'entry' | 'route';
export type Brush = StockBrush & { arch?: import('../../sim/model.ts').ArchSize };
export type Pending = { knot?: Hold; stake?: V3; brace?: Knot };
export type BenchCommand = (key: string, fine: boolean) => boolean;
export type DesignBoardProps = {
  guide?: { parts: Piece[]; preview?: Piece; points: V3[]; target: number; place: () => void };
  yard?: Yard;
  yardTools?: React.ReactNode;
  /** sits beside Stress and Path */
  corner?: React.ReactNode;
  pickArea?: (pt: Centre) => void;
  bp: Blueprint;
  coach?: Coach;
  film?: Film;
  tool: Tool;
  brush: Brush;
  selected?: string;
  pending: Pending;
  setPending: (p: Pending) => void;
  select: (id?: string, extend?: boolean) => void;
  apply: (change: Change, id?: string) => void;
  ids: string[];
  multi: boolean;
  limit?: string;
  reflection?: Reflection;
  commands: { current: BenchCommand | null };
  /** Blender's keys. Says whether the press was used. `fresh` is off when single keys are switched off. */
  modal: { current: ((e: KeyboardEvent, fresh: boolean) => boolean) | null };
  grips: Grip[];
  copy: (p: Piece) => void;
  lift: (n: number) => void;
  warn: (s: string) => void;
  edit: (bp: Blueprint | string, id?: string) => boolean;
  remove: (id: string) => void;
  activate: (t: Tool, id?: string) => void;
  view: ViewState;
  failure?: SimEvent;
  camera: (s: ViewState) => void;
  changeView: (v: Viewpoint) => void;
  plane: number;
  snap: boolean;
  autoJoin?: Binding;
  autoDetach?: boolean;
  village: boolean;
  message: (text: string) => void;
  scout: V3;
  route: V3[];
  addStroke: (points: V3[]) => void;
  placeScout: (at: V3) => void;
  cut: (s: Snip) => void;
  cutting: boolean;
  fit: number;
};
type Drag = {
  start: XY;
  camera: ViewState;
  button: number;
  part?: Piece;
  line?: Fastening;
  socket?: number;
  extend?: boolean;
  orbit?: boolean;
  grip?: End;
  stake?: number;
  knot?: Hold;
  wire?: boolean;
  wasMoved?: boolean;
  stroke?: V3[];
  handle?: Handle;
  pointerId: number;
};
const fixed = (n: number) => (Math.abs(n) < 0.005 ? '0' : Number(n.toFixed(2)).toString());
const line = (a: XY, b: XY) => ({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
const dots = (a: XY[]) => a.map((p) => p.x + ',' + p.y).join(' ');
/** Arrows are spaced in pixels so a fine stroke stays readable at any zoom. */
function RaiderPath({ points }: { points: XY[] }) {
  const arrows = [];
  let ahead = 36;
  for (let i = 1; i < points.length; i++) {
    const a = points[i-1], b = points[i], d = gap(a, b);
    const turn = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    while (ahead < d) {
      const x = a.x + (b.x - a.x) * ahead / d, y = a.y + (b.y - a.y) * ahead / d;
      arrows.push(<path key={arrows.length} d="M-6 -6 L6 0 L-6 6 L-3 0 Z" transform={`translate(${x} ${y}) rotate(${turn})`} />);
      ahead += 68;
    }
    ahead -= d;
  }
  const end = points.at(-1)!;
  return <g className="raider-path" stroke="#31231a" fill="#ffda7d">
    <polyline points={dots(points)} fill="none" strokeWidth={5} strokeLinejoin="round" opacity={.7} />
    <polyline points={dots(points)} fill="none" stroke="#ffda7d" strokeWidth={3} strokeDasharray="8 5" />
    {arrows}
    <circle cx={end.x} cy={end.y} r={5} strokeWidth={2} />
  </g>;
}
function Grid({ space, view, plane, area }: { space: Space; view: Viewpoint; plane: number; area: Rect }) {
  const lines = [],
    s = space.screen,
    side = view === 'Side',
    flat = space.axis === 1;
  const [left, right] = side ? [area.z0, area.z1] : [area.x0, area.x1];
  const y = flat ? area.z1 : Math.max(8, Math.ceil(space.world({ x: 0, y: 0 }, plane)[1]));
  const bottom = flat ? area.z0 : Math.max(0, Math.floor(space.world({ x: 0, y: space.h }, plane)[1]) - 1);
  const to = (u: number, v: number) => s(flat ? [u, 0, v] : side ? [plane, v, u] : [u, v, plane]);
  const stride = Math.max(1, Math.ceil((y - bottom) / 35));
  const step = space.scale > 58 ? 1 : space.scale > 28 ? 2 : 4;
  const start = flat ? Math.ceil(bottom * 4 / step) * step / 4 : Math.floor(bottom / stride) * stride;
  for (let i = Math.ceil(left * 4 / step) * step; i <= right * 4; i += step)
    lines.push(
      <line key={'x' + i} {...line(to(i / 4, flat ? bottom : 0), to(i / 4, y))} className={i % 4 ? 'fine' : i ? 'major' : 'axis'} />,
    );
  for (let j = start * 4; j <= y * 4 && j + step * stride > j; j += step * stride)
    lines.push(<line key={'y' + j} {...line(to(left, j / 4), to(right, j / 4))} className={j % 4 ? 'fine' : j ? 'major' : 'axis'} />);
  if (view !== 'Angle')
    for (let i = Math.ceil(left); i <= right; i++) {
      const p = to(i, 0);
      if (i % (space.scale > 42 ? 1 : space.scale >= 16 ? 2 : space.scale >= 8 ? 5 : 10) === 0)
        lines.push(
          <text key={'t' + i} x={p.x} y={p.y + 20} textAnchor="middle">
            {i}
          </text>,
        );
    }
  if (!flat)
    for (let j = start || stride; j <= y && j + stride > j; j += stride) {
      const p = to(0, j);
      lines.push(
        <text key={'h' + j} x={10} y={p.y - 4}>
          {j} m
        </text>,
      );
    }
  return (
    <svg className="bench-grid" aria-hidden="true">
      {lines}
    </svg>
  );
}
export function DesignBoard(props: DesignBoardProps) {
  const {
    coach,
    film,
    view,
    plane,
    camera,
    changeView,
    tool,
    brush,
    scout,
    activate,
    select,
    selected,
    pending,
    setPending,
    edit,
    warn,
    remove,
  } = props;
  // A test in the yard has everything in the yard's coordinates, so the camera goes there instead.
  const site = props.film?.site, bp = site?.bp ?? props.bp;
  const host = useRef<HTMLDivElement>(null);
  const [heat, showLoad] = useState<StressMode>(),
    [path, showPath] = useState(false);
  const [trial, showTrial] = useState<Stress>();
  const targets = path ? props.ids.join('|') : '';
  useEffect(() => {
    showTrial(undefined);
    if (film || (!heat && !targets) || !bp.pieces.length) return;
    let worker: Worker | undefined;
    const t = setTimeout(() => {
      try {
        worker = new Worker(new URL('../../sim/stress.worker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = (e) => {
          showTrial(e.data ?? undefined);
          worker?.terminate();
        };
        worker.onerror = () => warn('Load preview unavailable. Try a test instead.');
        worker.postMessage({ bp, scenario: outsideError(blank(), bp) ? room : bench, path: targets ? targets.split('|') : undefined });
      } catch {
        warn('Load preview unavailable. Try a test instead.');
      }
    }, 145);
    return () => {
      clearTimeout(t);
      worker?.terminate();
    };
  }, [!!heat, bp, !!film, targets, warn]);
  const [dim, resize] = useState({ w: 800, h: 540 });
  const [cursor, pointAt] = useState<XY>(),
    [drag, grab] = useState<Drag>();
  const held = useRef<Drag | undefined>(undefined);
  const [op, setOp] = useState<Op>(),
    [flip, setFlip] = useState(false);
  // Ctrl turns snapping round for as long as it is held.
  const snap = props.snap !== flip;
  const [moved, setMoved] = useState(false);
  const top = useMemo(() => Math.max(0, ...bp.pieces.map((p) => p.y + half(p)[1])), [bp]);
  const bench0 = useMemo(() => drawingSpace(dim.w, dim.h, view, top), [view, dim, top]);
  const frame = useMemo(() => (site ? drawingSpace(dim.w, dim.h, { ...view, focus: add(view.focus, site.at) }, top) : bench0), [bench0, site]);
  const { world, screen, hit, axis } = frame;
  const yard = props.yard;
  const area = useMemo(() => buildArea(yard), [yard]);
  // Refuse an edit that would take a part out of the ground shown here.
  const kept = <T extends Change>(change: T): T => {
    const reason = change.reason || change.bp === bp ? undefined : outsideError(bp, change.bp, yard);
    return reason ? { ...change, bp, reason } : change;
  };
  const showAll = !!props.pickArea;
  function fitArea() {
    if (!yard) return;
    const b = yard.sc.build;
    const x = (b.x0 + b.x1) / 2 - yard.centre.x;
    const z = (b.z0 + b.z1) / 2 - yard.centre.z;
    // Leave room to tap the far edge below the yard controls.
    const compact = dim.h < 345;
    const scale = Math.min(dim.w / (b.x1 - b.x0 + 1), Math.max(50, dim.h - (compact ? 94 : 122)) / (b.z1 - b.z0 + 1));
    camera({ ...viewpoint('Top', scale / Math.min(dim.w / 9.2, dim.h / 7.5)), focus: [x, 0, z - (compact ? 30 : 10) / scale] });
  }
  function fitBoard() {
    if (yard && (showAll || !bp.pieces.length)) fitArea();
    else camera(fitView(view, props.guide?.parts ?? props.bp.pieces, dim.w, dim.h));
  }
  useEffect(() => {
    if (showAll) fitArea();
  }, [showAll, dim.w, dim.h]);
  useEffect(() => {
    if (yard && !bp.pieces.length) fitArea();
  }, [!!yard]);
  useEffect(() => {
    const el = host.current!;
    const o = new ResizeObserver(() => resize({ w: Math.max(1, el.clientWidth), h: Math.max(1, el.clientHeight) }));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    if (props.fit) camera(fitView(view, props.guide?.parts ?? bp.pieces, dim.w, dim.h));
  }, [props.fit]);
  useEffect(() => {
    pointAt(undefined);
    grab(undefined);
    held.current = undefined;
    setMoved(false);
  }, [view.view, tool, !!film]);
  useEffect(() => setOp(undefined), [view.view, tool, !!film, bp, props.ids.join('|')]);
  const routes = useMemo(() => linesAt(bp, film?.rec ?? null, film?.tick ?? 0, site?.sc, yard), [bp, film, yard, site]);
  const lines = useMemo(
    () => routes.filter((r) => !r.release).map((r) => ({ ...r, ends: r.points.map(screen), ground: r.wire?.map(screen) })),
    [routes, frame],
  );
  const focus = lines.find((l) => l.f.id === selected);
  const timber = bp.pieces.find((p) => p.id === selected);
  const cordTarget = !film && tool==='signal' && cursor ? frame.signalHit(cursor,bp.pieces,!!timber) : undefined;
  const spikeOn = !film && tool === 'spikes' && cursor ? hit(cursor, bp.pieces) : undefined;
  const control = !!film;
  const stockTool = tool === 'arch' || parts.some((k) => k === tool);
  const jointsAt = useMemo(() => joints(bp).map((j) => ({ ...j, at: screen(j.p) })), [frame, bp]);
  const wireMode = tool === 'wire' && focus;
  const lineTool = tool === 'rope' || tool === 'chain';
  const fitting = tool === 'brace' && !brush.manual;
  const sockets = timber?.kind === 'brace' && tool === 'select' ? braceSockets(bp, timber) : [];
  // With a rope in hand, a tap on a rope that is there already picks it. A knot nearer to the pointer comes first.
  const tapped = (pt: XY) => {
    const on = lineTool && !film && !pending.knot ? lineAt(pt) : undefined;
    if (!on) return;
    const k = near(pt);
    return on.distance < (k ? Math.min(9, snap ? gap(screenKnot(k), pt) : 5) : 12) ? on.line : undefined;
  };
  const editingSocket = drag?.socket !== undefined;
  const cableMode = fitting || editingSocket || lineTool || (tool === 'pulley' && focus) || drag?.grip;
  const from = pending.knot ?? drag?.knot;
  const allowed = bp.pieces.filter((p) =>
    fitting || editingSocket
      ? isWood(p.kind) && !isJoin(p) && !p.tree && (!editingSocket || p !== timber)
      : drag?.grip || (tool === 'pulley' && focus)
        ? tool !== 'pulley' || !isJoin(p)
        : p.id !== from?.id,
  );
  const near = (pt: XY) => frame.knot(pt, allowed, snap);
  const screenKnot = (k: Hold) => screen(k.line ? k.point : socketAt(bp, k));
  // An end can be tied to a part, or to any point along another rope.
  const tieAt = (pt: XY, skip?: string): Hold | undefined => {
    const part = near(pt), rope = ropeSpot(pt, lines, snap, skip);
    if (!rope || (part && (rope.distance > 8 || gap(screenKnot(part), pt) < 14))) return part;
    return onLine(bp, rope.spot);
  };
  const tieEnd = drag?.grip === 'a' || drag?.grip === 'b';
  const knot = cursor && cableMode ? (tieEnd ? tieAt(cursor, selected) : lineTool ? tieAt(cursor, from?.line?.id) : near(cursor)) : undefined;
  const local = (e: { clientX: number; clientY: number }): XY => {
    const rect = host.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };
  const grid = (n: number) => (snap ? Math.round(n * 4) / 4 : +n.toFixed(2));
  const floor = (pt: XY): V3 => {
    const [x, , z] = world(pt, axis === 1 ? 0 : plane);
    return [grid(x), 0, grid(z)];
  };
  // With the yard shown, a tripwire stake stands on whatever ground is under it.
  const stake = (pt: XY): V3 => {
    if (!yard || axis !== 1) return floor(pt);
    const [x, , z] = landUnder(yard, (h) => world(pt, h));
    return [grid(x), landAt(yard, grid(x), grid(z)), grid(z)];
  };
  const zoom = (n: number) => camera({ ...view, zoom: Math.max(Math.min(0.15, 3 / (top + 1)), Math.min(12, n)) });
  const socket = (pt: XY): Knot | undefined =>
    near(pt) ??
    (axis === 1 || Math.abs(world(pt, plane)[1]) < Math.max(0.35, 24 / frame.scale)
      ? { id: 'ground', point: floor(pt) }
      : undefined);
  const fromBrace = editingSocket ? sockets[1 - drag!.socket!] : fitting ? pending.brace : undefined;
  const toBrace = (fitting || editingSocket) && cursor ? socket(cursor) : undefined;
  const thickness = sizeOf(editingSocket && timber ? timber : brushPart(bp, brush))[1];
  const brace =
    fromBrace && toBrace ? fitBrace(bp, fromBrace, toBrace, thickness, editingSocket ? timber : undefined) : undefined;
  function getPiece(pt: XY, g?: Drag) {
    if (g?.part) {
      const p = g.part,
        at = centre(p);
      const delta = sub(world(pt, at[axis]), world(g.start, at[axis]));
      const pos = add(at, delta);
      // Preserve the coordinate perpendicular to the current drawing plane.
      const result = locate(bp, p, pos, snap);
      if (axis === 1) result.y = p.y;
      else if (axis === 0) result.x = p.x;
      else result.z = p.z;
      return canSnapDrag(g) ? snapFrame(bp, result, pos, axis, frame.scale, 'move') : result;
    }
    if (!stockTool) return;
    const p = brushPart(bp, brush);
    const under = axis === 1 ? hit(pt, bp.pieces) : undefined;
    const pos = world(pt, axis === 1 ? under ? under.y + half(under)[1] : 0 : plane);
    const placed = locate(bp, p, pos, snap, axis === 1 || p.kind === 'post' || p.kind === 'brace');
    placed.y = round(placed.y + (brush.lift ?? 0));
    const mode = p.kind === 'post' && !brush.cuts?.post ? 'fitPost' : 'place';
    return props.autoJoin && !brush.lift ? snapFrame(bp, placed, pos, axis, frame.scale, mode) : placed;
  }
  function canSnapDrag(g: Drag) {
    return props.autoJoin && g.part && (!props.ids.includes(g.part.id) || props.ids.length === 1) && (props.autoDetach || freeToJoin(bp, g.part.id));
  }
  function movePart(g: Drag, pt: XY) {
    const p = g.part!;
    const ids = props.ids.includes(p.id) ? props.ids : [p.id];
    const change = kept(shiftParts(bp, ids, sub(centre(getPiece(pt, g)!), centre(p)), props.autoDetach));
    if (!props.autoJoin || !canSnapDrag(g) || change.reason || change.bp === bp) return {...change, marks: []};
    return {...change, ...joinFrame(change.bp, p.id, props.autoJoin)};
  }
  function propose(p: Piece) {
    const set = setPart(bp, p, brush.foot, props.autoJoin);
    const next = typeof set === 'string' ? set : outsideError(bp, set, yard) ?? set;
    if (!props.autoJoin || typeof next === 'string' || fitting) return {bp: next, marks: []};
    return joinFrame(next, p.id, props.autoJoin);
  }
  type Marks = ReturnType<typeof joinFrame>['marks'];
  function connection(marks: Marks, next: Blueprint, part?: Piece, done = false) {
    const target = marks.length === 1 ? pieceLabel(marks[0].host.id, marks[0].host) : marks.length + ' parts';
    const addition = {
      pieces: part ? [part] : [],
      fastenings: next.fastenings.filter(f => !bp.fastenings.some(prev => prev.id === f.id)),
    };
    const credits = cost(addition);
    const price = props.village ? priceText(priceOf(addition)) : credits + (credits === 1 ? ' credit' : ' credits');
    const height = part?.kind === 'post' ? fixed(sizeOf(part)[1]) + ' m · ' : '';
    return (done ? 'Joined to ' : 'Join to ') + target + ' · ' + jointHelp[props.autoJoin!].name + ' · ' + height + price;
  }
  function archAt(pt: XY) {
    const [x, , z] = world(pt, axis === 1 ? 0 : plane);
    const grid = (n: number) => snap ? Math.round(n * 4) / 4 : +n.toFixed(2);
    return benchArch(bp, grid(x), grid(z), brush.yaw, brush.lift, brush.arch);
  }
  function place(pt: XY) {
    if (tool === 'arch') {
      const arch = archAt(pt);
      if (edit(arch.bp, arch.stones[0].id)) pointAt(undefined);
      return;
    }
    const p = getPiece(pt)!;
    const next = propose(p);
    if (!edit(next.bp, p.id)) return;
    if (next.marks.length && typeof next.bp !== 'string') props.message(connection(next.marks, next.bp, p, true));
    pointAt(undefined);
  }
  const moving = drag?.part && cursor && moved && !film ? movePart(drag, cursor) : undefined;
  const chosen = !film && !props.guide && tool === 'select' ? props.ids.map((id) => bp.pieces.find((p) => p.id === id)!).filter(Boolean) : [];
  const hub: V3 | undefined = chosen.length ? (chosen.map(centre).reduce(add).map((n) => n / chosen.length) as V3) : undefined;
  const shape = (o: Op, at?: XY) => {
    const result = hub && working(o, at, { bp, ids: props.ids, hub, space: frame, view: view.view, snap, autoDetach: props.autoDetach });
    return result && { ...result, change: kept(result.change) };
  };
  const doing = useMemo(() => op && shape(op, cursor), [op, cursor, bp, frame, snap, yard]);
  const grips = useMemo(
    () => (hub && !op && !moving ? handles(frame, chosen, hub, props.grips) : []),
    [bp, frame, !!op, !!moving, props.ids.join('|'), props.grips, tool, !!film],
  );
  const hot = cursor && !drag ? grabHandle(grips, cursor, 10) : undefined;
  function settle(o: Op, at?: XY) {
    const result = shape(o, at);
    setOp(undefined);
    if (result) props.apply(result.change, props.ids[0]);
  }
  props.modal.current = (e, fresh) => {
    if (held.current && (e.ctrlKey || e.metaKey) && ['c','v'].includes(e.key.toLowerCase())) return true;
    if (film || (!op && (!fresh || held.current))) return false;
    const next = press(op, e);
    if (!next) return false;
    if (next === 'set') settle(op!, cursor);
    else if (next === 'drop') setOp(undefined);
    else if (op) setOp(next.kind === op.kind ? next : { ...next, start: cursor });
    else if (hub) setOp({ ...next, start: cursor });
    // With nothing chosen S still moves the camera, and R still turns the part in hand.
    else if (next.kind === 'size' || (next.kind === 'turn' && stockTool)) return false;
    else warn('Select a part with the Move tool first.');
    return true;
  };
  const display = moving?.bp ?? doing?.change.bp ?? bp;
  const limit = moving?.limit ?? doing?.change.limit ?? props.limit;
  const previewing = cursor && !showAll && !film && (!drag || drag.button === 0) && stockTool && !drag?.orbit;
  const arch = !props.guide && previewing && tool === 'arch' ? archAt(cursor) : undefined;
  const ghost = props.guide ? props.guide.preview : arch ? arch.stones[0] :
    previewing ? fitting ? typeof brace === 'object' ? brace : undefined : getPiece(cursor) : undefined;
  const ghosts = arch?.stones ?? (ghost ? [ghost] : []);
  const placement = !arch && ghost ? propose(ghost) : undefined;
  const proposal = arch && typeof arch.bp !== 'string' ? outsideError(bp, arch.bp, yard) ?? arch.bp : arch?.bp ?? placement?.bp;
  const archCost = arch && proposal && typeof proposal !== 'string'
    ? { pieces: arch.stones, fastenings: proposal.fastenings.slice(bp.fastenings.length) } : undefined;
  const marks = placement?.marks ?? moving?.marks ?? [];
  const joined = proposal && typeof proposal !== 'string' ? proposal : moving?.bp;
  // An existing mismatch belongs to the supports, not every new cursor position.
  const yardError = yard && !yard.conflict && proposal && typeof proposal !== 'string'
    ? yardFit(proposal, yard.bp, yard.sc, yard.centre).error : null;
  const invalid = typeof proposal === 'string' || !!yardError;
  props.commands.current = (key, fine) => {
    const mouse = cursor ?? { x: dim.w / 2, y: dim.h / 2 };
    if (key === 'pick' && cursor) {
      const p = hit(mouse, bp.pieces);
      if (p) props.copy(p);
      return true;
    }
    if (key === 'focus') {
      const group = props.bp.pieces.filter((p) => props.ids.includes(p.id));
      if (group.length)
        camera({
          ...view,
          focus: group
            .map(centre)
            .reduce(add)
            .map((n) => n / group.length) as V3,
        });
      return true;
    }
    if (key === 'yard') {
      fitBoard();
      return true;
    }
    const dir: Record<string, XY> = {
      ArrowLeft: { x: -1, y: 0 },
      ArrowRight: { x: 1, y: 0 },
      ArrowUp: { x: 0, y: -1 },
      ArrowDown: { x: 0, y: 1 },
      left: { x: -1, y: 0 },
      right: { x: 1, y: 0 },
      ahead: { x: 0, y: -1 },
      back: { x: 0, y: 1 },
    };
    if (key === 'Enter' && !film && stockTool && !fitting) {
      place(mouse);
      return true;
    }
    const d = dir[key];
    if (!d) return false;
    if (key.startsWith('Arrow') && !film && (stockTool || timber)) {
      const step = fine ? 0.05 : stockTool ? 0.5 : 0.25;
      const pt = { x: mouse.x + frame.scale * d.x * step, y: mouse.y + frame.scale * d.y * step };
      if (stockTool) pointAt(pt);
      else if (timber) props.apply(shiftParts(bp, props.ids, sub(world(pt), world(mouse)), props.autoDetach), timber.id);
    } else {
      const px = fine ? 12 : 35;
      camera({ ...view, focus: add(view.focus, sub(world({ x: d.x * px, y: d.y * px }), world({ x: 0, y: 0 }))) });
    }
    return true;
  };
  function lineAt(pt: XY) {
    let best = 15,
      result: { line: Fastening; wire: boolean; distance: number } | undefined;
    for (const item of lines) {
      function check(a: XY, b: XY, wire: boolean) {
        const d = onSegment(pt, a, b);
        if (d < best) {
          result = { line: item.f, wire, distance: d };
          best = d;
        }
      }
      if (item.ground) check(item.ground[0], item.ground[1], true);
      for (const [a, b] of item.segments) check(screen(a), screen(b), false);
      if (item.ends.slice(1,-1).some(pos=>gap(pt,pos)<13) && best > 0) {
        result = { line: item.f, wire: false, distance: 0 };
        best = 0;
      }
    }
    return result;
  }
  // a second finger lets go of whatever the first one held and moves the view
  const fingers = useRef(new Map<number, Touch>()), two = useRef<{ pair: Pair; camera: ViewState } | undefined>(undefined);
  const lift = (e: PE<HTMLDivElement>) => { fingers.current.delete(e.pointerId); const was = !!two.current; if (!fingers.current.size) two.current = undefined; return was; };
  const spot = (e: PE<HTMLDivElement>): Touch => { const p = local(e); return [p.x, p.y]; };
  function pinch(e: PE<HTMLDivElement>) {
    if (e.pointerType !== 'touch' || !fingers.current.has(e.pointerId)) return !!two.current;
    fingers.current.set(e.pointerId, spot(e)); const t = two.current, [a, b] = [...fingers.current.values()]; if (!t) return false; if (!b) return true;
    const m = t.pair.move(a, b), c = t.camera, mid = { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }, angled = c.view === 'Angle';
    const near: ViewState = { ...c, zoom: Math.max(Math.min(0.15, 3 / (top + 1)), Math.min(12, c.zoom / m.k)), yaw: c.yaw + (angled ? m.turn : 0), pitch: angled ? tip(c.pitch, m.tilt * 0.008) : c.pitch };
    // what was between the fingers stays between them
    const was = drawingSpace(dim.w, dim.h, c).world({ x: mid.x - m.x, y: mid.y - m.y - (angled ? 0 : m.tilt) });
    t.camera = { ...near, focus: add(near.focus, sub(was, drawingSpace(dim.w, dim.h, near).world(mid))) }; camera(t.camera); return true;
  }
  function down(e: PE<HTMLDivElement>) {
    if (e.pointerType === 'touch') {
      if (e.isPrimary) { fingers.current.clear(); two.current = undefined; }
      if (fingers.current.size < 2) fingers.current.set(e.pointerId, spot(e));
      if (fingers.current.size === 2 && !two.current) { e.currentTarget.setPointerCapture(e.pointerId); clear(); pointAt(undefined); const [a, b] = [...fingers.current.values()]; two.current = { pair: new Pair(a, b), camera: view }; }
      if (two.current) return;
    }
    if (!e.isPrimary || held.current) return;
    if (op) {
      if (e.button === 2) setOp(undefined);
      else if (!e.button) settle(op, local(e));
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    const start = local(e);
    pointAt(start);
    const g: Drag = { start, camera: view, button: tool === 'pan' ? 1 : e.button, pointerId: e.pointerId };
    g.extend = e.shiftKey || props.multi;
    if (!g.button && !control) {
      if (sockets.length === 2) {
        const i = sockets.findIndex((k) => gap(screenKnot(k), start) < 14);
        if (i >= 0) g.socket = i;
      }
      if (tool === 'select' && focus) {
        const i = focus.ends.findIndex((k) => gap(k, start) < 15);
        if (i >= 0) g.grip = knots(focus.f)[i].end;
        if (!g.grip && axis === 1) {
          const j = focus.ground?.findIndex((k) => gap(k, start) < 15);
          if (j !== undefined && j >= 0) g.stake = j;
        }
      }
      if (lineTool && !pending.knot) g.knot = tieAt(start);
      if (g.socket === undefined && !g.extend) g.handle = grabHandle(grips, start, e.pointerType === 'touch' ? 21 : 10);
      if (g.handle) setOp({ kind: g.handle.kind, axis: [g.handle.axis], local: g.handle.kind === 'size', typed: '', start, handle: true });
      if ((tool === 'select' || tool === 'erase') && !g.handle && !g.grip && g.stake === undefined && g.socket === undefined) {
        const target = lineAt(start);
        g.part = hit(start, bp.pieces);
        // A join always has ropes over it, so it has to win or it could never be picked.
        if (target && (!g.part || (!isJoin(g.part) && !g.extend && target.distance < 5 && g.part.id !== selected))) {
          g.line = target.line;
          g.wire = target.wire;
          g.part = undefined;
        }
      }
    }
    g.orbit =
      view.view === 'Angle' &&
      (g.button === 2 ||
        (!g.button &&
          !g.handle &&
          !g.part &&
          !g.grip &&
          !g.line &&
          g.socket === undefined &&
          g.stake === undefined &&
          (stockTool || tool === 'select' || tool === 'spikes' || control || e.altKey)));
    held.current = g;
    grab(g);
    setMoved(false);
  }
  function move(e: PE<HTMLDivElement>) {
    if (pinch(e)) return;
    if (!e.isPrimary) return;
    const pt = local(e),
      g = held.current;
    pointAt(pt);
    setFlip(e.ctrlKey || e.metaKey);
    if (op && (!op.start || !!op.fine !== e.shiftKey)) setOp({ ...op, start: op.start ?? pt, fine: e.shiftKey });
    if (!g || g.pointerId !== e.pointerId) return;
    const dx = pt.x - g.start.x,
      dy = pt.y - g.start.y;
    if (!g.wasMoved && Math.hypot(dx, dy) < 5) return;
    if (!g.wasMoved) {
      g.wasMoved = true;
      setMoved(true);
    }
    if (g.handle) return;
    if (!g.button && tool === 'route') {
      const stroke = g.stroke ??= [floor(g.start)];
      const last = stroke.at(-1)!, p = floor(pt);
      if (Math.hypot(p[0] - last[0], p[2] - last[2]) >= .4) stroke.push(p);
      return;
    }
    if (g.orbit) {
      camera({
        ...g.camera,
        yaw: g.camera.yaw - dx * 0.005,
        pitch: tip(g.camera.pitch, dy * 0.008),
      });
    } else if (
      g.button ||
      (!g.part && !g.grip && g.stake === undefined && !g.line && g.socket === undefined && (tool === 'select' || control))
    ) {
      const start = drawingSpace(dim.w, dim.h, g.camera);
      const delta = sub(start.world(g.start), start.world(pt));
      camera({ ...g.camera, focus: add(g.camera.focus, delta) });
    }
  }
  function clear() {
    if (held.current?.handle) setOp(undefined);
    held.current = undefined;
    grab(undefined);
    setMoved(false);
  }
  function wireOn(f: Fastening) {
    activate('wire', f.id);
    if (axis !== 1 || view.view !== 'Top') changeView('Top');
  }
  function up(e: PE<HTMLDivElement>) {
    if (lift(e)) return;
    const g = held.current;
    if (!g || e.pointerId !== g.pointerId) return;
    const pt = local(e),
      pulled = g.wasMoved || gap(g.start, pt) > 6;
    clear();
    if (e.pointerType !== 'mouse') pointAt(undefined);
    if (g.handle) {
      // Escape during the drag already put the part back.
      if (op && pulled) return settle(op, pt);
      const under = pulled ? undefined : hit(pt, bp.pieces);
      if (under && under.id !== selected) select(under.id);
      return;
    }
    if (g.orbit && pulled) return;
    if (g.button) {
      if (g.button === 2 && !pulled) activate('select');
      return;
    }
    if (control) {
      if (pulled) return;
      const target = lineAt(pt);
      if (!target) return warn('Pick a rope or the red wire.');
      if (props.cutting) props.cut({ id: target.line.id, kind: target.wire ? 'cord' : 'rope' });
      else select(target.line.id);
      return;
    }
    if (fitting || g.socket !== undefined) {
      const at = socket(pt);
      if (!at) return warn('Choose a timber or the ground.');
      const a = g.socket !== undefined ? sockets[1 - g.socket] : pending.brace;
      if (!a) {
        setPending({ brace: at });
        return;
      }
      if (g.socket !== undefined && !pulled) return;
      const result = attachBrace(bp, a, at, thickness, g.socket !== undefined ? timber : undefined);
      if (result.reason) return warn(result.reason);
      if (edit(result.bp, g.socket !== undefined ? selected : result.bp.pieces.at(-1)?.id)) {
        setPending({});
        pointAt(undefined);
      }
      return;
    }
    if (tool === 'signal') {
      const p = frame.signalHit(pt, bp.pieces, !!timber);
      if (!timber) {
        if (!p || !triggers(p.gear?.kind)) return warn('Start with a plate, trip line, lever or contact switch.');
        activate('signal', p.id);
        return;
      }
      const f = lineAt(pt);
      const to = p?.gear ? { to: p.id } : f ? { to: f.line.id, line: true as const } : undefined;
      if (!to) return warn('Choose a mechanism or the middle of a rope.');
      if (edit(signal(bp, timber, to), timber.id)) activate('select', timber.id);
      return;
    }
    if (tool === 'route') {
      const points = [...(g.stroke ?? (pulled ? [floor(g.start)] : [])), floor(pt)];
      if (!pathFits(points, yard)) return warn('Keep the path inside the test area.');
      const stroke: V3[] = [];
      for (const p of points) {
        const prev = stroke.at(-1) ?? props.route.at(-1) ?? scout;
        if (Math.hypot(p[0] - prev[0], p[2] - prev[2]) > .05) stroke.push(p);
      }
      if (stroke.length) props.addStroke(stroke);
      return;
    }
    if (tool === 'entry') {
      const at = stake(pt), loc: V3 = [at[0], 0, at[2]];
      if (!yard && !inRect(area, loc[0], loc[2], 0.01)) return warn('Choose a spot inside the grid.');
      const spot = yard && clearStart(testSite(bp, yard), loc);
      const issue = yard ? (spot && spot[0] === loc[0] && spot[2] === loc[2] ? null : 'Pick clear ground for the raider. That spot is blocked, raised or in water.') : scoutError(bp, loc);
      if (issue) return warn(issue);
      props.placeScout(loc);
      activate('select');
      return;
    }
    if (tool === 'spikes') {
      const p = hit(pt, bp.pieces);
      if (pulled) return;
      if (!p) return warn('Pick a side of a part.');
      if (!canSpike(p)) return warn(p.round ? 'Square the stone first. Spikes need a flat side.' : 'Spikes fit posts, logs, beams, braces, decks, panels and stones.');
      const face = frame.faceAt(pt, p), on = !((p.spikes ?? 0) & (1 << face));
      if (edit(spikeFace(bp, [p.id], face, on).bp))
        props.message(`Spikes ${on ? 'on' : 'off'} the ${faceNames(p)[face].toLowerCase()} of ${pieceLabel(p.id, p)}.${on ? ' Tap again to take them off.' : ''}`);
      return;
    }
    if (tool === 'erase') {
      const id = g.part?.id ?? g.line?.id;
      if (g.wire && g.line) {
        const linked = groupAt(bp, g.line);
        edit({ ...bp, fastenings: bp.fastenings.map((f) => (linked.includes(f) ? { ...f, rig: undefined } : f)) }, g.line.id);
      } else if (id) remove(id);
      return;
    }
    if (tool === 'joint') {
      const j = jointsAt.map((j) => ({ j, d: Math.min(gap(j.at, pt), gap(tag(j.at), pt)) }))
        .filter((q) => q.d < 22).sort((a, b) => a.d - b.d)[0]?.j;
      if (!j) return warn('Pick a contact square where two pieces touch.');
      const choices = jointOptions(j.stone);
      const next = choices[(choices.indexOf(jointValue(j.tie)) + 1) % choices.length];
      edit(join(bp, j, next), j.a);
      return;
    }
    if (g.grip && focus) {
      if (!pulled) {
        // The end of the chosen rope covers the join it is tied to.
        const under = hit(pt, bp.pieces.filter(isJoin));
        if (under) select(under.id);
        return;
      }
      const end = g.grip === 'a' || g.grip === 'b';
      const k: Hold | undefined = end ? tieAt(pt, focus.f.id) : near(pt);
      if (!k) return warn(end ? 'Drop this knot onto a part or another rope.' : 'Drop this knot onto a different point on a part.');
      const tied = k.line ? splitLine(bp, k.line) : { bp, knot: k };
      if (typeof tied === 'string') return warn(tied);
      if (edit(setLine(tied.bp, room, rehang(tied.bp, focus.f, g.grip, tied.knot)), selected) && k.line) props.message(joinedUp);
      return;
    }
    if (g.stake !== undefined && focus?.wire) {
      const ends = [...focus.wire] as [V3, V3];
      ends[g.stake] = stake(pt);
      edit(linkWire(bp, groupAt(bp, focus.f), ...ends), selected);
      return;
    }
    if (tool === 'select') {
      if (g.part && pulled) {
        const next = movePart(g, pt);
        props.apply(next, g.part.id);
        if (next.marks.length) props.message(connection(next.marks, next.bp, undefined, true));
      } else if (!pulled) select(g.line?.id ?? g.part?.id, g.extend);
      return;
    }
    if (stockTool) {
      place(pt);
      return;
    }
    if ((tool === 'wire' && !focus) || (tool === 'pulley' && !focus)) {
      const line = lineAt(pt)?.line;
      if (!line) return warn('Choose the rope first.');
      if (tool === 'wire') wireOn(line);
      else select(line.id);
      return;
    }
    if (tool === 'link' && focus?.wire) {
      const to = lineAt(pt)?.line;
      if (!to || to === focus.f) return warn('Choose another rope to share this wire.');
      if (to.rig?.wire) return warn('Unlink its current wire first.');
      if (edit(linkWire(bp, [to], ...focus.wire), selected)) activate('select', selected);
      return;
    }
    if (wireMode) {
      const start = pending.stake ?? (pulled ? stake(g.start) : undefined);
      if (!start) {
        setPending({ stake: stake(pt) });
        return;
      }
      if (edit(linkWire(bp, groupAt(bp, wireMode.f), start, stake(pt)), selected)) {
        activate('select', selected);
      }
      return;
    }
    if (tool === 'pulley' && focus) {
      const k = near(pt);
      if (!k) return warn('Choose a point on a support or a moving load.');
      if (edit(setLine(bp, room, addPulley(focus.f, k)), selected)) activate('select', selected);
      return;
    }
    if (lineTool) {
      const there = pulled ? undefined : tapped(pt);
      if (there) return activate('select', there.id);
      const a = pending.knot ?? g.knot;
      if (!a) return warn('Start the rope on a part or another rope.');
      if (!pending.knot && !pulled) {
        setPending({ knot: a });
        return;
      }
      const b = tieAt(pt, a.line?.id);
      if (!b || b.id === a.id && !b.line) {
        setPending({ knot: a });
        return warn('Finish the rope on a different part or rope.');
      }
      // Each end that lands on a rope puts a join there first.
      let draft = bp;
      const ends: Knot[] = [];
      for (const k of [a, b]) {
        const tied = k.line ? splitLine(draft, k.line) : { bp: draft, knot: k };
        if (typeof tied === 'string') return warn(tied);
        draft = tied.bp;
        ends.push(tied.knot);
      }
      const f = connect(draft, ends[0], ends[1]);
      f.cable!.material = tool === 'chain' ? 'chain' : 'rope';
      if (edit(setLine(draft, room, f), f.id)) {
        setPending({});
        if (a.line || b.line) props.message(joinedUp);
      }
    }
  }
  const start = pending.stake ?? (wireMode && drag?.wasMoved ? stake(drag.start) : undefined);
  const aimed = cursor && !drag ? tapped(cursor) : undefined;
  const target = cursor && knot ? screenKnot(knot) : cursor;
  const preview =
    focus && drag?.grip && cursor && moved
      ? focus.ends.map((p, i) => (knots(focus.f)[i].end === drag.grip ? target! : p))
      : focus && tool==='pulley' && target
        ? [focus.ends.at(-2)!,target,focus.ends.at(-1)!]
        : undefined;
  const wirePreview =
    focus?.ground && drag?.stake !== undefined && cursor
      ? focus.ground.map((p, i) => (drag.stake === i ? screen(stake(cursor)) : p))
      : undefined;
  // Keep the line in draft coordinates even while the test runs in a translated yard.
  const ground = yard ?? site?.yard;
  const onGrid = ([x, , z]: V3) => bench0.screen([x, ground ? landAt(ground, x, z) : 0, z]);
  const scoutAt = onGrid(scout);
  const way = [scoutAt, ...props.route.map(onGrid), ...(drag?.stroke ?? []).map(onGrid)];
  if (tool === 'route' && cursor && !drag?.button) way.push(onGrid(floor(cursor)));
  return (
    <div className="bench-viewport">
      <div className="bench-readouts">
        {props.yardTools}
        {doing && op && (
          <span className={'draft-read transform-read' + (doing.change.reason ? ' bad' : '')}>
            <b>{doing.text}{op.typed && <i> [{op.typed}]</i>}</b>
            {doing.change.reason ? <small>{doing.change.reason}</small>
              : !op.handle && <small>X, Y or Z picks an axis · type a number · Enter keeps it · Esc cancels</small>}
          </span>
        )}
        {!ghost && (typeof brace === 'string' || moving?.reason) && (
          <span className="draft-read bad">{typeof brace === 'string' ? brace : moving?.reason}</span>
        )}
        {!invalid && joined && marks.length > 0 && <span className="draft-read join-read">{connection(marks, joined, ghost)}</span>}
        {ghost && (invalid || (!yard?.conflict && !marks.length)) && (
          <span className={'draft-read' + (invalid ? ' bad' : '')}>
            {typeof proposal === 'string'
              ? proposal
              : yardError ? 'Yard · ' + yardError
              : archCost ? archCost.pieces.length + ' stones · ' + (props.village ? priceText(priceOf(archCost)) : cost(archCost) + ' credits')
              : fitting
                ? sizeOf(ghost)[0].toFixed(2) + ' m · ' + (pieceCost(ghost) + 2 * FASTEN_COST.iron) + ' credits with iron'
                : centre(ghost).map(fixed).join('  ·  ') + ' m'}
          </span>
        )}
      </div>
      <div
        className="design-field"
        ref={host}
        role="application"
        aria-label="Construction grid"
        data-view={view.view}
        data-tool={tool}
        data-scale={frame.scale}
        data-origin={JSON.stringify(screen([0, 0, 0]))}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={e => { lift(e); clear(); }}
        onLostPointerCapture={e => { if (!two.current) clear(); }}
        onPointerLeave={() => {
          if (!held.current && !op) pointAt(undefined);
        }}
        onContextMenu={(e) => e.preventDefault()}
        onWheel={(e) =>
          e.shiftKey && !film
            ? props.lift(-0.25 * Math.sign(e.deltaY || e.deltaX))
            : zoom(view.zoom * Math.exp(-e.deltaY * 0.0014))
        }
      >
        {props.yard && <YardLayer space={frame} yard={props.yard}/>}
        <Grid space={bench0} view={view.view} plane={plane} area={area} />
        <DesignScene
          space={frame}
          heat={heat}
          trial={trial}
          bp={(ghost?.gear?.drop || ghost?.gear?.endHeight || ghost?.gear?.sections) && proposal && typeof proposal !== 'string'
            ? {...display,pieces:proposal.pieces.slice(0,-1)} : display}
          routes={moving || doing ? linesAt(display, null, 0, undefined, yard) : routes}
          ghosts={ghosts}
          moving={editingSocket}
          selected={selected}
          film={film}
          invalid={invalid}
        />
        <svg className="design-overlay" aria-hidden="true">
          {!film && [...display.pieces,...ghosts].map(p=>{
            if(p.gear?.kind!=='bow'||(view.view==='Front'&&p.yaw%180===0))return null;
            const dip=Math.tan(boltAngle(p.gear));
            const at=(x:number,z:number)=>screen(add(centre(p),rot(pieceQ(p),[x,.43-dip*z-.00425*(z-.5)**2,z])));
            const end=dip?Math.min(7,(-dip+Math.sqrt(dip*dip+.017*(p.y+.43)))/.0085):7;
            return <g className="bolt-lane" key={'bolt-'+p.id}>
              <polyline points={dots(Array.from({length:10},(_,i)=>at(0,.5+(end-.5)*i/9)))}/>
              <polyline points={dots([at(-.19,1.5),at(0,1.9),at(.19,1.5)])}/>
            </g>;
          })}
          {!film &&
            path &&
            trial?.trails &&
            props.ids.map((id) => {
              const p = bp.pieces.find((p) => p.id === id),
                trail = trial.trails?.get(id);
              if (!p || !trail || trail.length < 2) return null;
              return (
                <g key={id} className="motion-path">
                  {trail.map(({ at, q }, i) => {
                    const turn = horizontalLog(p) ? qmul(q, qinv(ZUP)) : q;
                    return (
                      <polygon key={i} points={frame.outline(p, at, turn)} opacity={0.25 + (0.65 * (i + 1)) / trail.length} />
                    );
                  })}
                  <polyline points={dots(trail.map((v) => screen(v.at)))} />
                </g>
              );
            })}
          {film && props.failure && film.tick >= props.failure.tick && film.tick - props.failure.tick <= 42 && (
            <g
              className="fault-pointer"
              transform={'translate(' + screen(props.failure.pos).x + ' ' + screen(props.failure.pos).y + ')' +
                (screen(props.failure.pos).y < 48 ? ' rotate(180)' : '')}
            >
              <path d="M-10 -41 L0 -36 L10 -41 L0 -23 Z" />
            </g>
          )}
          {!film &&
            display.pieces.flatMap((p) =>
              (p.gear?.cords ?? []).map((c) => {
                const a = cordStart(p),
                  b = cordEnd(c, display.pieces, display.fastenings);
                if (!b) return null;
                const via = c.via ? add(a, c.via) : null;
                return (
                  <g className="signal-route" key={p.id + '-' + c.to}>
                    <polyline points={dots([a, ...(via ? [via] : []), b].map(screen))} />
                    {[a, ...(via ? [via] : []), b].map((v, i) => (
                      <circle key={i} cx={screen(v).x} cy={screen(v).y} r={4} />
                    ))}
                  </g>
                );
              }),
            )}
          {spikeOn && cursor && canSpike(spikeOn) && (
            <polygon className="spike-face" points={hull(frame.facePlan(spikeOn, frame.faceAt(cursor, spikeOn)))} />
          )}
          {!film && tool === 'signal' && timber && cursor && (
            <polyline className="bench-stencil" points={dots([screen(centre(timber)), cordTarget ? screen(centre(cordTarget)) : cursor])} />
          )}
          {cursor && cordTarget && (
            <g className="cord-target">
              <polygon className="part-rim" points={frame.outline(cordTarget)}/>
              <text x={Math.max(85, Math.min(cursor.x, dim.w-85))} y={cursor.y>64 ? cursor.y-27 : cursor.y+44} textAnchor="middle">
                {pieceLabel(cordTarget.id,cordTarget)}
              </text>
            </g>
          )}
          {!film && coach?.outline && <polygon points={frame.outline(coach.outline)} className="bench-stencil" />}
          {!film && coach?.path && (
            <g className="bench-hint">
              <polyline className="bench-stencil" points={dots(coach.path.map(screen))} />
              {coach.path.map((p, i) => {
                const at = screen(p);
                return (
                  <path
                    key={i}
                    transform={'translate(' + at.x + ' ' + at.y + ')'}
                    d="M -12 -4 V -12 H -4 M 4 -12 H 12 V -4 M 12 4 V 12 H 4 M -4 12 H -12 V 4"
                  />
                );
              })}
            </g>
          )}
          {!film &&
            !stockTool &&
            display.pieces
              .filter((p) => props.ids.includes(p.id) || p.id === limit)
              .map((p) => (
                <polygon key={p.id} className={'part-rim' + (limit === p.id ? ' invalid' : '')} points={frame.outline(p)} />
              ))}
          {!film &&
            props.reflection?.copy.map((p) => (
              <polygon
                key={p.id}
                className={'bench-stencil' + (props.reflection?.issue ? ' invalid' : '')}
                points={frame.outline(p)}
              />
            ))}
          {!film &&
            sockets.length === 2 &&
            sockets.map((k, i) => (
              <circle key={i} r={8} cx={screenKnot(k).x} cy={screenKnot(k).y} className="bench-eye active" />
            ))}
          {fromBrace && <circle r={7} cx={screenKnot(fromBrace).x} cy={screenKnot(fromBrace).y} className="bench-eye active" />}
          {fromBrace && cursor && (
            <line {...line(screenKnot(fromBrace), toBrace ? screenKnot(toBrace) : cursor)} className="tie-draft" />
          )}
          {limit &&
            jointsAt
              .filter((j) => j.tie?.id === limit)
              .map((j) => <circle key={limit} cx={j.at.x} cy={j.at.y} r={11} fill="none" stroke="#ff564a" strokeWidth={4} />)}
          {!showAll && yard?.conflict?.map(i => (
            <polygon key={'level-'+i} className="part-rim invalid yard-level" points={frame.outline(display.pieces[i])} />
          ))}
          {ghosts.map(p => <polygon key={p.id} className={'part-rim' + (invalid ? ' invalid' : '')} points={frame.outline(p)} />)}
          {!invalid && marks.map(({at, host}) => {
            const {x, y} = screen(at);
            return (
              <g key={host.id} data-join={host.id} transform={'translate(' + x + ' ' + y + ')'}>
                <circle r="9" fill="#312419" stroke="#ffca61" strokeWidth="2"/>
                <path d="M -5 0 H 5 M 0 -5 V 5" stroke="#fff4cb" strokeWidth="2.5"/>
              </g>
            );
          })}
          {lines.map((l) => {
            const active = l === focus;
            const lit = lineTool && !film;
            const over = lit && l.f === aimed;
            const cord = l.ground?.[0];
            return (
              <g key={l.f.id} data-cable={l.f.id} data-linked={!!cord}>
                {lit &&
                  l.segments.map(([a, b], i) => (
                    <line key={i} {...line(screen(a), screen(b))} className={'rope-glow' + (over ? ' over' : '')} />
                  ))}
                {(active || lit || limit === l.f.id || tool === 'wire' || tool === 'link' || tool === 'pulley' || props.cutting) &&
                  l.segments.map(([a, b], i) => (
                    <line
                      key={i}
                      {...line(screen(a), screen(b))}
                      stroke={limit === l.f.id ? '#ff574e' : active ? '#ffcf76' : '#ecd1a1'}
                      strokeWidth={limit === l.f.id ? 5 : active ? 3 : 2}
                      strokeLinecap="round"
                    />
                  ))}
                {cord && l.ground && (
                  <>
                    {view.view === 'Top' && (
                      <line {...line(l.ends[0], cord)} stroke="#f6ae60" strokeWidth="1.8" opacity={0.95} strokeDasharray="4 4" />
                    )}
                    <polyline points={dots(l.ground)} className="red-wire" />
                    {l.ground.map((d, i) => (
                      <circle key={i} cx={d.x} cy={d.y} className="stake" r={active ? 6 : 4} />
                    ))}
                  </>
                )}
                {!!active &&
                  !film &&
                  l.ends.map((p, i) => i && i<l.ends.length-1 ?
                    <g key={i} data-pulley={i}>
                      <circle className="bench-eye active" cx={p.x} cy={p.y} r={11} />
                      <text x={p.x} y={p.y} dy=".35em" textAnchor="middle" fill="#fff2ce" fontSize={14} fontWeight="bold">{i}</text>
                    </g> : <circle className="bench-eye active" key={i} cx={p.x} cy={p.y} r={7} />)}
              </g>
            );
          })}
          {!film &&
            tool === 'joint' &&
            jointsAt.map((j) => (
              <g key={j.a + j.b} pointerEvents="auto" data-label={(j.b==='ground'?'Ground · ':'')+jointHelp[jointValue(j.tie)].name}
                aria-description={jointHint(jointValue(j.tie),j.b==='ground')+' Tap to change it.'} transform={'translate(' + tag(j.at).x + ' ' + tag(j.at).y + ')'}>
                <line x1={j.at.x - tag(j.at).x} y1={j.at.y - tag(j.at).y} stroke="#ffdc93" strokeWidth="2" />
                <rect
                  x={-11}
                  y={-11}
                  width={22}
                  height={22}
                  fill={j.tie ? '#e1b469' : '#182b31'}
                  stroke="#ffdc93"
                  strokeWidth="2"
                />
                <text y={5} fontSize={15} fontWeight="bold" textAnchor="middle" fill={j.tie ? '#291e12' : '#ffffed'}>
                  {j.tie ? jointHelp[jointValue(j.tie)].name[0] : '+'}
                </text>
              </g>
            ))}
          {!film &&
            cableMode &&
            snap &&
            frame.grips(allowed).map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={4} className="bench-eye" />)}
          {from && cursor && target && <line {...line(screenKnot(from), target)} className="tie-draft" />}
          {from && <circle {...{ cx: screenKnot(from).x, cy: screenKnot(from).y }} r={7} className="bench-eye active" />}
          {knot && target && !aimed && <circle cx={target.x} cy={target.y} className="bench-eye active" r={7} />}
          {preview && <polyline points={dots(preview)} className="tie-draft" />}
          {wirePreview && <polyline points={dots(wirePreview)} className="red-wire" />}
          {wireMode && cursor && <circle cx={screen(stake(cursor)).x} cy={screen(stake(cursor)).y} r={5} className="stake" />}
          {start && <circle cx={screen(start).x} cy={screen(start).y} className="stake" r={6} />}
          {start && cursor && <line {...line(screen(start), screen(stake(cursor)))} className="red-wire" />}
          {doing && hub && doing.guides.map(({ axis: i, dir }) => (
            <line key={i} className="axis-guide" data-axis={i} {...line(screen(sub(hub, dir.map((n) => n * 40) as V3)), screen(add(hub, dir.map((n) => n * 40) as V3)))} />
          ))}
          {grips.map((h) => {
            const n = h.line.at(-1)!, a = h.line[0];
            const turn = (Math.atan2(n.y - a.y, n.x - a.x) * 180) / Math.PI;
            return (
              <g key={h.kind + h.axis} className={h === hot ? 'part-handle hot' : 'part-handle'} data-kind={h.kind} data-axis={h.axis} data-x={h.at.x} data-y={h.at.y}>
                {h.kind !== 'size' && <polyline className="handle-edge" points={dots(h.line)} />}
                {h.kind !== 'size' && <polyline points={dots(h.line)} />}
                {h.kind === 'move' && <path d="M 7 0 L -9 -7 L -9 7 Z" transform={'translate(' + n.x + ' ' + n.y + ') rotate(' + turn + ')'} />}
                {h.kind === 'size' && <rect x={h.at.x - 6} y={h.at.y - 6} width={12} height={12} />}
                {h.kind === 'move' && <text x={n.x + (n.x - a.x) * 0.22} y={n.y + (n.y - a.y) * 0.22} dy=".35em" textAnchor="middle">{'XYZ'[h.axis]}</text>}
              </g>
            );
          })}
          {axis === 1 && way.length > 1 && <RaiderPath points={way} />}
          {!film && axis === 1 && (
            <g className="scout-start" transform={'translate(' + scoutAt.x + ' ' + scoutAt.y + ')'}>
              <path d="M -7 1 L 0 -9 L 7 1 L 0 -2 Z" fill="#ffad79" stroke="#391f18" />
              <text y="16" textAnchor="middle">
                Raider
              </text>
            </g>
          )}
        </svg>
        {props.guide && props.guide.target>=0 && props.guide.points.map((point,i)=>{
          const at=screen(point), active=i===props.guide!.target;
          return <button type="button" key={i} className="bench-mark" disabled={!active}
            aria-label={'Place point '+(i+1)} style={{left:at.x,top:at.y}}
            onPointerDown={e=>e.stopPropagation()} onPointerUp={e=>e.stopPropagation()}
            onClick={props.guide!.place}>{props.guide!.points.length>1 ? i+1 : '+'}</button>;
        })}
        {props.pickArea && props.yard && <div className="yard-pick" onPointerDown={e=>{
          e.stopPropagation();
          if (e.button!==0) return;
          const r=e.currentTarget.getBoundingClientRect();
          const [x,,z]=world({x:e.clientX-r.left,y:e.clientY-r.top});
          props.pickArea!({x:x+props.yard!.centre.x,z:z+props.yard!.centre.z});
        }} onPointerUp={e=>e.stopPropagation()} onPointerMove={e=>e.stopPropagation()}/>}
      </div>
      <div className="designer-stress">
        {heat && <StressScale mode={heat} set={showLoad} />}
        <div className="bench-row">
          <button className="btn" aria-pressed={!!heat} onClick={() => showLoad(heat ? undefined : 'live')}>
            <Icon n="stress" size={18} /> Stress
          </button>
          {!film && props.ids.length > 0 && tool === 'select' && (
            <button
              className="btn"
              aria-description="Show where the selected part should travel after the frame settles and releases."
              aria-pressed={path}
              onClick={() => showPath(!path)}
            >
              Path
            </button>
          )}
          {props.corner}
        </div>
        {targets && !film && (
          <small>
            {!trial
              ? 'Testing…'
              : Array.from(trial.trails?.values() ?? []).some((t) => t.length > 1)
                ? 'After release'
                : 'No travel'}
          </small>
        )}
      </div>
      <div className="bench-zoom" role="group" aria-label="Grid controls">
        <BenchHelp/>
        <button className="btn" aria-label="Zoom out" onClick={() => zoom(view.zoom / 1.2)}>
          −
        </button>
        <button className="btn" aria-label="Fit design" title="Fit design" onClick={fitBoard}>
          <Icon n="fit" size={20} />
        </button>
        <button className="btn" aria-label="Zoom in" onClick={() => zoom(view.zoom * 1.2)}>
          +
        </button>
        <button
          className="btn"
          aria-label="Pan"
          aria-pressed={tool === 'pan'}
          onClick={() => activate(tool === 'pan' ? 'select' : 'pan')}
        >
          <BuildIcon n="pan" size={22} /> Pan
        </button>
      </div>
    </div>
  );
}
