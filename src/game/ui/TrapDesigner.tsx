'use client';
import { PlanPreview } from './PlanPreview.tsx';
import { cuttingList } from '../assembly.ts';
import { starterPlans } from '../starterPlans.ts';
import { buildArea, clearStart, nearbyFit, outsideError, pathFits, testSite, workCentre, yardFit, type Centre } from '../designYard.ts';
import { useMemo, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { meaning, typing, onControl } from '../keys.ts';
import { brushPart, shiftParts, tiltPart, turnPart, mirror, pasteParts, type PartClipboard, type Change } from '../workshopEdits.ts';
import type { Grip } from './partHandles.ts';
import { ArchControls } from './ArchControls.tsx';
import { canTilt, cost, pieceLabel, sizeOf, type Blueprint, type Piece, type V3 } from '../../sim/model.ts';
import { HZ, SETTLE } from '../../sim/tune.ts';
import { mechanismLock, unlockAfter } from '../../sim/unlocks.ts';
import { forecast, buildLock, lockOf, constructionIssue, priceOf, priceText, tieLock } from '../../sim/village.ts';
import { coarse, modeOf, useGame } from '../store.ts';
import { purse } from '../preview.ts';
import { Cost } from './Long.tsx';
import { ropeReleased, ropeVersions, indexOf, firstFailure } from '../recording.ts';
import { bench, blank, canOpen, designPlan, openDesign, scoutError, parts, timberParts, mechanismParts, type Stock } from '../designer.ts';
import { LESSONS, lessonCue, type Lesson } from '../trapLessons.ts';
import { TACKLES, isTackle, tackleCue, tackleIds, tacklePlan, tackleStart, tackleSteps, type Tackle } from '../tackles.ts';
import { FOLK, INFERNAL, isInfernalKind } from '../../sim/roster.ts';
import { SWIVELS, isSwivelTrap, raiderFor, swivelCue, swivelIds, swivelPlan, swivelStart, swivelSteps, type SwivelTrap } from '../swivels.ts';
import { testLimit, type TestWind, type Opponent } from '../designerTest.ts';
import { exitDesigner, type DesignRequest } from '../designMode.ts';
import { openFromBench } from '../guide/open.tsx';
import { EXAMPLES } from '../mechanismPlans.ts';
import { removePiece } from '../editing.ts';
import { isJoin, lengthOf, tidyJoins, untieJoin } from '../ropeEditor.ts';
import { alike } from '../groups.ts';
import { deleteTrapPlan, planIssue, validTrapPlan, loadTrapPlans, saveTrapPlan, type TrapPlan } from '../trapPlans.ts';

import { armPlan } from './TrapPlans.tsx';
import { TackleArt } from './TackleArt.tsx';
import { SwivelArt } from './SwivelArt.tsx';
import { RunCompare, RunList } from './TestRuns.tsx';
import { counts, KEPT, runKey, scoreOf, type TestRun } from '../testRuns.ts';
import { exitRopes } from './RopeWorkshop.tsx';
import { usePhone } from './bits.tsx';
import { BuildIcon, CategorySymbol, Icon, UnitIcon } from './icons.tsx';
import { DesignBoard, type Brush, type Tool, type Pending, type BenchCommand } from './DesignBoard.tsx';
import { labels, NumberStep, Selection, StockControls, ToolChoice } from './DesignTools.tsx';
import { isUnder, lookFrom, viewpoint, type Viewpoint } from './designerSpace.ts';
import { useDesignTest } from './useDesignTest.ts';
import './trapDesigner.css';

import { animal, cartBrake, cordId, fittingTools, liquid, pruneCords } from '../../sim/fittings.ts';
const views: Viewpoint[] = ['Front', 'Side', 'Top', 'Angle'];
const tools: Tool[] = ['select', 'joint', 'erase', 'rope', 'chain', 'pulley', 'wire', 'signal', 'spikes'];
// Keep the two casks together and leave the animals in their own row.
const devices = fittingTools.filter(k => !animal(k)).sort((a, b) => Number(liquid(a)) - Number(liquid(b)));
const defaults: Brush = { stock: 'post', yaw: 0, postHeight: 2.4, roll: 45, foot: true };
const spawn: V3 = [0, 0, 4.5];
type Panel = 'wind' | 'here' | 'files' | 'name' | 'lessons' | 'tackle' | 'runs' | 'discard' | 'delete';
type Draft = { bp: Blueprint; progress?: number; selected?: string; group?: string[] };
const countLabel = (n: number, noun: string) => n + ' ' + noun + (n === 1 ? '' : 's');

const windSpeed = (w: TestWind) => Math.round(Math.hypot(...w) * 10) / 10;
const windLabel = (w: TestWind) => windSpeed(w) ? windSpeed(w) + ' m/s' : 'Calm';

function WindSettings({ wind, yard, change, close }: {
  wind: TestWind; yard?: TestWind; change: (value: TestWind) => void; close: () => void;
}) {
  const speeds: [string, TestWind][] = [['Calm', [0, 0]], ['Crosswind', [6, 0]], ['Gale', [0, -15]]];
  if (yard) speeds.push(['Match yard', yard]);
  const axes = [['West', 'East'], ['Toward bell', 'Toward raiders']];
  return <div className="test-wind">
    <div className="wind-heading">
      <span aria-hidden="true" className="wind-dial">
        <svg width="34" height="34" viewBox="0 0 32 32" fill="#ffe0a3">
          {windSpeed(wind)
            ? <path transform={`rotate(${Math.atan2(wind[1], wind[0]) * 180 / Math.PI} 16 16)`} d="M2 14h18l-6-7 2-2 14 11-14 11-2-2 6-7H2z" />
            : <circle cx="16" cy="16" r="3" />}
        </svg>
      </span>
      <div><strong>{windLabel(wind)}</strong><small>Direction on the grid</small></div>
    </div>
    <div className="wind-presets">{speeds.map(([label, value]) =>
      <button key={label} type="button" className="btn" onClick={() => change(value)}>{label}</button>)}</div>
    {axes.map(([low, high], axis) => <label key={low}>
      <span>{low}<b>{Math.abs(+wind[axis].toFixed(1))} m/s {wind[axis] < 0 ? (axis ? '↑' : '←') : wind[axis] > 0 ? (axis ? '↓' : '→') : ''}</b>{high}</span>
      <input type="range" aria-label={low + ' to ' + high} min={-15} max={15} step={0.5} value={wind[axis]}
        onChange={e => change(axis ? [wind[0], +e.target.value] : [+e.target.value, wind[1]])} />
    </label>)}
    <small>Wind pushes timber and hanging loads. It also affects shots, smoke and fire. These settings apply only to tests.</small>
    <button type="button" className="btn bench-strong" onClick={close}>Done</button>
  </div>;
}

function Sheet({ children, title, close }: { children: ReactNode; title: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="bench-sheet vellum"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="bench-row">
        <h2>{title}</h2>
        <button className="btn" aria-label="Close" onClick={close}>
          <Icon n="close" size={19} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
// Keep the paging control outside the scrolling tools so it cannot cover a tap.
function ToolStrip({ children, label }: { children: ReactNode; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [direction, point] = useState(0);
  useEffect(() => {
    const parent = box.current!, rail = parent.firstElementChild as HTMLElement;
    const measure = () => {
      const max = rail.scrollWidth - rail.clientWidth;
      const room = parent.clientWidth - rail.clientWidth;
      point(max <= room + 1 ? 0 : rail.scrollLeft >= max - 1 ? -1 : 1);
    };
    const resize = new ResizeObserver(measure);
    const observe = () => {
      resize.disconnect();
      resize.observe(rail);
      for (const child of rail.children) resize.observe(child);
      measure();
    };
    const changes = new MutationObserver(observe);
    changes.observe(rail, {childList: true});
    rail.addEventListener('scroll', measure);
    observe();
    return () => {
      changes.disconnect();
      resize.disconnect();
      rail.removeEventListener('scroll', measure);
    };
  }, []);
  return <div className="bench-strip" ref={box}>
    {children}
    {!!direction && <button type="button" className="btn" aria-label={`${direction > 0 ? 'More' : 'First'} ${label}`} onClick={() => {
      const rail = box.current!.firstElementChild!;
      rail.scrollLeft = direction < 0 ? 0 : rail.scrollLeft + rail.clientWidth * .8;
    }}><Icon n={direction > 0 ? 'next' : 'back'} size={20} /></button>}
  </div>;
}

export default function TrapDesigner({ request }: { request: DesignRequest }) {
  const [initial] = useState(() => request.aside?.bp ?? (request.plan ? openDesign(request.plan) : blank()));
  const startError = typeof initial === 'string' ? initial : '';
  const [{ bp, selected, group, progress = 0 }, set] = useState<Draft>(() => ({ bp: typeof initial === 'string' ? blank() : initial }));
  const undoStack = useRef<Draft[]>(request.aside?.undo ?? []),
    redoStack = useRef<Draft[]>(request.aside?.redo ?? []);
  const [saved, remember] = useState<{ bp: Blueprint; plan: TrapPlan } | undefined>(
    request.aside ? request.aside.saved : !startError && request.plan ? { bp, plan: request.plan } : undefined,
  );
  const [name, rename] = useState(startError ? '' : (request.aside?.name ?? request.plan?.name ?? '')),
    [plans, catalog] = useState<TrapPlan[]>([]);
  const [busy, lock] = useState(false),
    [replace, overwrite] = useState(false),
    [autoPlace, placeNext] = useState(false);
  const [lesson, guide] = useState<Lesson | Tackle | SwivelTrap>();
  /** the pulley system or swivel trap whose page is open under Lessons */
  const [study, look] = useState<Tackle | SwivelTrap>('whip');
  const [panel, show] = useState<Panel | undefined>(request.lesson ? 'lessons' : undefined);
  const starters = useMemo(starterPlans, []);
  const [tracing,trace] = useState<TrapPlan>();
  const [target,aim] = useState(-1);
  const list = useMemo(() => tracing ? (isTackle(lesson) ? tackleSteps(lesson) : isSwivelTrap(lesson) ? swivelSteps(lesson) : cuttingList(tracing)) : [], [tracing, lesson]);
  const step = list[progress];
  const [personal, showPersonal] = useState(false);
  const [details, inspect] = useState(false);
  /** On a phone the parts fold away, so the drawing gets the width of the screen. */
  const tight = usePhone(), [shut, fold] = useState(false);
  const rack = useRef<HTMLElement>(null);
  const [deleting, askDelete] = useState('');
  const after = useRef<() => void>(() => {});
  const [tool, pick] = useState<Tool>('select'),
    [pending, setPending] = useState<Pending>({});
  const lastMaterial = useRef<Tool>(defaults.stock);
  const [brush, configure] = useState<Brush>(defaults),
    [snap, latch] = useState(true),
    [autoJoin, setAutoJoin] = useState(true),
    [autoDetach, setAutoDetach] = useState(false);
  const [view, camera] = useState(() => viewpoint(request.example ? 'Angle' : request.aside?.view ?? 'Front')),
    [plane, depth] = useState(0);
  const [limit, markLimit] = useState<string>();
  const [multi, addMore] = useState(false);
  const [clipboard, storeParts] = useState<PartClipboard>();
  const [mirrorAt, reflectAt] = useState<number>();
  const commands = useRef<BenchCommand | null>(null);
  const modal = useRef<((e: KeyboardEvent, fresh: boolean) => boolean) | null>(null);
  // Small screens start with the arrows alone, so a thumb has room.
  const [grips, hold] = useState<Grip[]>(() => (typeof matchMedia === 'function' && matchMedia('(max-width: 860px), (max-height: 570px)').matches ? ['move'] : ['move', 'turn']));
  const [fit, refit] = useState(!request.example && (request.plan || request.aside) ? 1 : 0),
    [scout, setScout] = useState<V3>(spawn);
  // Test settings stay with this draft, outside the blueprint and its edit history.
  const [strokes, setStrokes] = useState<V3[][]>([]);
  const route = useMemo(() => strokes.flat(), [strokes]);
  const drawing = tool === 'route';
  const undoStroke = () => setStrokes(prev => prev.slice(0, -1));
  const [opponent, send] = useState<Opponent>('scout');
  const host = isInfernalKind(opponent) ? FOLK[opponent].name : undefined;
  const [cutting, scissors] = useState(false),
    [withScout, arrive] = useState(true);
  const [note, say] = useState({ text: startError, bad: !!startError });
  const message = useCallback((text: string, bad = false) => say({ text, bad }), []);
  const warn = useCallback((s: string) => message(s, true), [message]);
  useEffect(() => {
    if (note.text) {
      const timer = setTimeout(() => say({ text: '', bad: false }), 3900);
      return () => clearTimeout(timer);
    }
  }, [note]);
  const test = useDesignTest(warn),
    { film } = test,
    testing = !!film || test.busy;
  const finished = !!film && film.end >= testLimit;
  /** every test since this plan was opened, and what the running one is up against */
  const [runs, keepRuns] = useState<TestRun[]>(request.aside?.runs ?? []);
  const [against, face] = useState<Pick<TestRun, 'opponent' | 'key'>>();
  const now = useMemo((): TestRun | undefined => film && against && { ...against, n: (runs.at(-1)?.n ?? 0) + 1, bp, score: scoreOf(film.rec, film.end), ...(film.helped && { helped: true }), ...(film.reset && { reset: film.reset }) },
    [film?.rec, film?.end, film?.helped, film?.reset, against, runs, bp]);
  /** Writes down the test that is about to end. */
  function keep() {
    if (now && counts(now.score)) keepRuns([...runs, now].slice(-KEPT));
  }
  const [mechanisms, switchRack] = useState(!!request.aside?.mechanisms);
  const stock = tool === 'arch' || parts.some((k) => k === tool);
  const part = bp.pieces.find((p) => p.id === selected);
  const ids = part ? [part.id, ...(group ?? []).filter((id) => id !== part.id && bp.pieces.some((p) => p.id === id))] : [];
  const reflection = mirrorAt !== undefined && ids.length && !testing ? mirror(bp, ids, mirrorAt) : undefined;
  const rope = bp.fastenings.find((q) => q.id === selected && q.cable);
  const windowAtTick =
    film && rope
      ? ropeVersions(film.rec.blueprint, film.rec.cableEdits).find(
          (q) => q.f.id === rope.id && q.from <= film.tick && q.until > film.tick,
        )
      : undefined;
  const version = windowAtTick?.f ?? rope;
  const cut = !!(film && rope && ropeReleased(indexOf(film.rec).ties.get(rope.id), windowAtTick?.from ?? -Infinity, film.tick));
  const cables = bp.fastenings.filter((f) => f.cable);
  const lineName = (id?: string) => {
    const i = cables.findIndex((f) => f.id === id);
    return i < 0 ? '' : (cables[i].cable?.material === 'chain' ? 'Chain ' : 'Rope ') + (i + 1);
  };
  const built = bp.pieces.length > 0,
    dirty = saved ? saved.bp !== bp : built;
  const supplies = useGame((g) => (g.screen === 'play' ? g.ledger : null));
  const yardBP=useGame(g=>g.screen==='play' ? g.bp : null);
  const scenario=useGame(g=>g.scenario);
  const yardSc=useMemo(()=>yardBP ? scenario() : undefined,[yardBP,scenario]);
  // A trap trial is won with a design of your own first. Saved plans always work, the ready-made ones come after.
  const sealed=useGame(g=>!!yardSc?.must && !g.progress[yardSc.id]);
  const [centre,setCentre]=useState<Centre>();
  const [choosing,chooseArea]=useState(false);
  const [yardVisible,setYardVisible]=useState(false);
  const [testWind, setTestWind] = useState<TestWind>();
  const yardWind = supplies ? forecast(supplies.seed, supplies.time).wind : yardSc?.weather?.wind;
  const wind: TestWind = film?.rec.scenario.weather?.wind ?? testWind ?? (yardVisible && !lesson ? yardWind : undefined) ?? [0, 0];
  const gravityLabel = windSpeed(wind) ? 'Gravity + wind' : 'Gravity only';
  const showYard=!!(yardVisible && centre && yardSc && !lesson && !testing);
  const fitHere=useMemo(()=>showYard && built ?
    yardFit(bp,yardBP!,yardSc!,centre!,supplies ?? undefined,name.trim() || 'Workshop trap') : null,
    [showYard,bp,built,yardBP,yardSc,centre,supplies,name]);
  const floor=fitHere?.floor ?? 0;
  const yard=useMemo(()=>showYard ? {sc:yardSc!,bp:yardBP!,centre:centre!,floor,conflict:fitHere?.conflict} : undefined,
    [showYard, yardSc,yardBP,centre,floor,fitHere?.conflict]);
  const area=useMemo(()=>buildArea(yard),[yard]);
  const price = supplies && priceOf(bp);
  const wallet = useGame((g) => (modeOf(g.sid) === 'survival' ? g.sv : null));
  const have = yardSc && !lesson ? purse(yardBP!, yardSc, wallet) : undefined;
  function switchYard() {
    if (!yardSc) return;
    chooseArea(false);
    setYardVisible(!yardVisible);
    if(!centre) {
      setCentre(workCentre(yardSc));
      camera(viewpoint('Top',.52));
    }
    message('');
  }
  function findFit() {
    if (!yard) return;
    const spot = nearbyFit(bp, yard, supplies ?? undefined);
    if (!spot) return warn('No nearby fit found. Use Set area or move a highlighted part.');
    setCentre(spot);
    message('Preview moved to level ground. Choose Place here to build.');
  }
  function placeHere() {
    if (!yard || !built) return;
    const g=useGame.getState();
    const result=yardFit(bp,g.bp,g.scenario(),yard.centre,g.ledger ?? undefined,name.trim() || 'Workshop trap');
    show(undefined);
    if(result.error) return warn(result.error);
    const original=g.bp;
    g.edit(base=>base===original ? result.next : base);
    if (useGame.getState().bp===original) return warn(useGame.getState().toast || 'This yard cannot accept that trap right now.');
    exitRopes();
    g.set({tool:'select',sel:null,wall:{...g.wall,plan:undefined}});
    exitDesigner();
  }
  const assist = autoJoin && !lesson && !tracing;
  const detach = autoDetach && !lesson && !tracing;
  const binding = assist && supplies && tieLock('iron', supplies.known) ? 'rope' : 'iron';
  const wave = yardSc?.survivalWave;
  const waveIssue = mechanismLock(bp.pieces, wave);
  const issue = waveIssue ?? (supplies && constructionIssue(bp, supplies));
  const need = issue?.startsWith('Needs ') ? issue + ' · Unlock in Ideas' : issue;
  const blockedByProgress = !!waveIssue || issue?.startsWith('Needs ');
  // Unchecking Fix foot affects only future placements. Existing feet can be changed with Join.
  const ironFeet =
    supplies &&
    issue &&
    buildLock(bp, supplies.known)?.id === 'iron' &&
    bp.fastenings.some((f) => f.kind === 'iron' && f.b === 'ground');
  useEffect(() => {
    if (!dirty) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [dirty]);
  const coach = !lesson || step ? undefined : isTackle(lesson) ? tackleCue(lesson, bp, { film }) : isSwivelTrap(lesson) ? swivelCue(lesson, bp, { film }) : lessonCue(lesson, bp, { view: view.view, plane, tool, snap, selected, brush, film, scout, withScout });
  const palette = coach?.focus && [...parts, ...tools].some((t) => t === coach.focus);
  const adjust = ['postHeight', 'foot', 'turn', 'link'].includes(coach?.focus ?? '');
  const cue = coach?.focus; useEffect(() => { if (palette || adjust) fold(false); }, [cue, palette, adjust]);
  const tabName = stock ? (tool === 'post' ? 'Post height' : 'Settings') : rope ? lineName(rope.id) : part ? 'Adjust' : 'Inspect';
  useEffect(() => {
    const panel = rack.current;
    if (!panel) return;
    // On a tall screen the settings sit below the entire tool palette.
    const paletteVisible = panel.querySelector<HTMLElement>('.bench-parts')?.offsetHeight;
    if (details && !testing && paletteVisible && (tool === 'pitch' || tool === 'water' || (tool === 'select' && liquid(part?.gear?.kind)))) {
      panel.querySelector('.bench-detail')?.scrollIntoView({ block: 'start' });
      return;
    }
    panel.scrollTop = tool === 'arch' && details && paletteVisible ? panel.scrollHeight : 0;
  }, [details, selected, tool, testing, progress, brush.arch?.depth]);
  function changeView(v: Viewpoint) {
    if (drawing && v !== 'Top') pick('select');
    chooseArea(false);
    if (v !== view.view) {
      camera(viewpoint(v, v === 'Top' ? 0.75 : 1));
      depth(0);
    } else if (isUnder(view)) camera(lookFrom(view, false));
  }
  function lookUnder() {
    if (drawing) pick('select');
    chooseArea(false);
    if (view.view !== 'Angle') depth(0);
    camera(lookFrom(view, !isUnder(view)));
  }
  const tapped = useRef({ id: '', at: 0 });
  function select(id?: string, extend = false) {
    markLimit(undefined);
    reflectAt(undefined);
    const more = !!id && extend && bp.pieces.some((p) => p.id === id);
    // The second Shift-click in a row brings in everything of that sort.
    const now = performance.now(),
      twice = more && tapped.current.id === id && now - tapped.current.at < 400;
    tapped.current = { id: more ? id : '', at: twice ? 0 : now };
    const list = twice ? [...new Set([id, ...alike(id, bp.pieces), ...ids])] : more ? (ids.includes(id) ? ids.filter((k) => k !== id) : [id, ...ids]) : undefined;
    set((current) => ({ ...current, selected: more ? list?.[0] : id, group: list }));
    inspect(!!id && tool === 'select' && !more);
  }
  const everything = bp.pieces.length > 0 && ids.length === bp.pieces.length;
  function selectAll() {
    if (testing || !bp.pieces.length) return;
    const all = bp.pieces.map((p) => p.id);
    activate('select');
    set((current) => ({ ...current, selected: everything ? undefined : all[0], group: everything ? undefined : all }));
    inspect(false);
  }
  function activate(t: Tool, id?: string) {
    chooseArea(false);
    const f = id ?? (t === 'wire' || t === 'pulley' ? rope?.id : undefined);
    if (t === 'arch' || parts.some(k => k === t)) {
      lastMaterial.current = t;
      switchRack(mechanismParts.some(k => k === t));
      const stock = t === 'arch' ? 'wedge' : t as Stock;
      configure({ ...brush, stock, tilt: t === brush.stock ? brush.tilt : undefined,
        lean: t === brush.stock ? brush.lean : undefined, lift: 0 });
    }
    pick(t);
    markLimit(undefined);
    reflectAt(undefined);
    addMore(false);
    setPending({});
    message('');
    const next = f ?? (t === 'select' ? selected : undefined);
    set((current) => ({ ...current, selected: next, group: next === selected ? group : undefined }));
    inspect(t === 'arch' || t === 'pitch' || t === 'water' || (t === 'select' && !!next));
    if (t === 'entry' || t === 'route' || (t === 'wire' && f)) changeView('Top');
  }
  function placeMark() {
    if (!step || target < 0) return;
    if (target + 1 < step.targets.length) return aim(target + 1);
    if (!edit(step.build(bp), undefined, true)) return;
    aim(-1);
    if (progress + 1 === list.length) {
      trace(undefined);
      message(lesson ? '' : 'Assembly complete. Select any part to change it, or test your build.');
    }
  }
  function edit(change: Blueprint | string, id?: string, fromList = false) {
    if (typeof change === 'string') {
      warn(change);
      return false;
    }
    if (testing) return false;
    const next = change === bp || fromList ? change : tidyJoins(change);
    // Tidying a rope join can fold the chosen rope into its other half.
    if (next !== change && ![...next.pieces, ...next.fastenings].some((q) => q.id === id)) id = undefined;
    const outside = next !== bp && !fromList && outsideError(bp, next, yard);
    if (outside) {
      warn(outside);
      return false;
    }
    if (next !== bp) {
      if (!fromList) trace(undefined);
      undoStack.current.push({ bp, selected, group, progress });
      if (undoStack.current.length > 120) undoStack.current.shift();
      redoStack.current = [];
    }
    const remaining = next.fastenings;
    const freed =
      id &&
      bp.pieces.some((p) => p.id === id) &&
      bp.fastenings.some((f) => !f.cable && (f.a === id || f.b === id) && !remaining.some((n) => n.id === f.id));
    const tidy = next.pieces.some((p) => p.gear?.cords?.length) ? { ...next, pieces: pruneCords(next.pieces, next.fastenings) } : next;
    set({ bp: tidy, progress: fromList ? progress + 1 : 0, selected: id, group: tool === 'arch' && id && !fromList ? tidy.pieces.slice(bp.pieces.length).map(p => p.id)
      : id && ids.includes(id) ? ids : undefined });
    markLimit(undefined);
    reflectAt(undefined);
    if (freed) warn('A joint came loose. Use Join to fasten touching parts again, or Undo.');
    else message('');
    return true;
  }
  function apply(change: Change, id?: string) {
    if (change.bp !== bp) edit(change.bp, id);
    markLimit(change.limit);
    if (change.reason) warn(change.reason);
  }
  function copyParts() {
    if (!ids.length) return warn(coarse() ? 'Select a part first.' : 'Select a part first. Shift-click to add more.');
    storeParts({ source: bp, ids });
    message('Copied ' + countLabel(ids.length, 'part') + '. Press Ctrl+V or ⌘V to paste.');
  }
  function paste(clip = clipboard) {
    if (!clip) return warn('Copy parts first with Ctrl+C or ⌘C.');
    const result = pasteParts(bp, clip, view.view === 'Side', yard);
    if (typeof result === 'string') return warn(result);
    if (!edit(result.bp, result.ids[0])) return;
    set((current) => ({ ...current, group: result.ids }));
    pick('select');
    setPending({});
    addMore(false);
    chooseArea(false);
    inspect(false);
    const count = result.ids.length;
    const behind = (view.view === 'Side' && result.delta[0]) || (view.view === 'Front' && result.delta[2]);
    if (behind) changeView('Angle');
    refit((i) => i + 1);
    message('Pasted ' + countLabel(count, 'part') + '.' +
      (result.outside ? ' Links to unselected parts were left out.' : '') +
      ' Drag to move.');
  }
  function duplicate() {
    if (!reflection || reflection.issue) return;
    const copies = reflection.copy.map((p) => p.id);
    if (
      edit({ ...bp, pieces: [...bp.pieces, ...reflection.copy], fastenings: [...bp.fastenings, ...reflection.links] }, copies[0])
    )
      set((d) => ({ ...d, group: copies }));
  }
  function undo(redo = false) {
    if (testing) return;
    const target = (redo ? redoStack : undoStack).current.pop();
    if (!target) return;
    (redo ? undoStack : redoStack).current.push({ bp, selected, group, progress });
    inspect(false);
    set(target);
    aim(-1);
    markLimit(undefined);
    reflectAt(undefined);
    setPending({});
    pick('select');
    message('');
  }
  function remove(id: string) {
    if (bp.pieces.some((p) => p.id === id)) edit((ids.includes(id) ? ids : [id]).reduce((draft, k) => isJoin(draft.pieces.find((p) => p.id === k)) ? untieJoin(draft, k) : removePiece(k)(draft), bp));
    else edit({ ...bp, fastenings: bp.fastenings.filter((f) => f.id !== id) });
    setPending({});
    if (tool !== 'erase') pick('select');
    inspect(false);
  }
  function copy(p: Piece) {
    if (ids.length > 1 && ids.includes(p.id) && !tracing) {
      const clip = { source: bp, ids };
      storeParts(clip);
      return paste(clip);
    }
    if (p.gear?.kind === 'ring') return warn('Tie a rope to another rope to make a join.');
    const k = p.gear?.kind ?? (p.sawn ? 'sawn' : (p.kind as Stock));
    activate(k);
    configure({
      ...brush,
      stock: k,
      ...(p.gear && { settings: { ...brush.settings, [k]: { ...p.gear, cords: undefined } } }),
      postHeight: k === 'post' ? sizeOf(p)[1] : brush.postHeight,
      cuts: { ...brush.cuts, [k]: [...sizeOf(p)] },
      rim: p.rim && [...p.rim],
      round: !!p.round,
      spikes: { ...brush.spikes, [k]: p.spikes },
      manual: k === 'brace',
      lift: 0,
      yaw: p.yaw,
      roll: k === 'brace' ? p.roll ?? 45 : brush.roll,
      tilt: k === 'brace' ? undefined : p.roll,
      lean: p.pitch,
      foot: bp.fastenings.some((f) => f.a === p.id && f.b === 'ground'),
    });
  }
  function restore(plan?: TrapPlan, lesson?: Lesson | Tackle | SwivelTrap, initialView: Viewpoint = 'Front') {
    switchRack(false);
    const next = plan ? openDesign(plan) : blank();
    if (typeof next === 'string') {
      warn(next);
      return;
    }
    test.stop();
    guide(lesson);
    trace(undefined);
    aim(-1);
    chooseArea(false);
    if(lesson) setYardVisible(false);
    inspect(false);
    set({ bp: next });
    markLimit(undefined);
    reflectAt(undefined);
    addMore(false);
    undoStack.current = [];
    keepRuns([]);
    redoStack.current = [];
    rename(plan?.name ?? '');
    remember(plan ? { plan, bp: next } : undefined);
    message('');
    pick('select');
    lastMaterial.current = defaults.stock;
    configure(defaults);
    setPending({});
    camera(viewpoint(initialView));
    depth(0);
    setScout(spawn);
    setStrokes([]);
    latch(true);
    arrive(true);
    send('scout');
    show(undefined);
    if (plan) refit((i) => i + 1);
  }
  function leave(action: () => void) {
    if (!dirty) {
      action();
      return;
    }
    after.current = action;
    show('discard');
  }
  /** Starts empty with a list of steps, and puts the plan together one part at a time. */
  function assemble(p: TrapPlan) {
    restore(undefined, undefined, 'Angle');
    setYardVisible(false);
    trace(p);
    rename(p.name);
    refit((i) => i + 1);
  }
  /** A pulley lesson. The frame and the stones stand ready, and the player ropes them up with the steps or alone. */
  function beginTackle(id: Tackle, steps: boolean) {
    restore(undefined, id);
    set({ bp: tackleStart(id) });
    if (steps) trace(tacklePlan(id));
    refit((i) => i + 1);
  }
  /** A swivel trap. The timber stands ready, and the raider already has his path through it. */
  function beginSwivel(id: SwivelTrap, steps: boolean) {
    restore(undefined, id, 'Angle');
    set({ bp: swivelStart(id) });
    const { start, path } = raiderFor(id);
    setScout(start);
    setStrokes([path]);
    if (steps) trace(swivelPlan(id));
    refit((i) => i + 1);
  }
  // An example from the field guide. The design that was on the bench is asked about first.
  const asked = useRef(false);
  useEffect(() => {
    if (!request.example || asked.current) return;
    asked.current = true;
    const { plan, opponent: against, build } = request.example;
    leave(() => {
      if (build) assemble(plan);
      else restore(plan, undefined, 'Angle');
      send(against);
    });
  });
  /** Reads about the mechanisms in the field guide. This design comes back when the guide closes. */
  function readGuide() {
    const page = tool !== 'select' && EXAMPLES[tool] ? tool : part?.gear?.kind ?? (part?.spikes ? 'spikes' : 'trip');
    if (!openFromBench(page, { bp, saved, name, undo: undoStack.current, redo: redoStack.current, mechanisms, view: view.view, runs }))
      warn('The field guide cannot be opened right now.');
  }
  function back() {
    leave(exitDesigner);
  }
  async function shelf() {
    const library = await loadTrapPlans();
    catalog(library);
    showPersonal(panel === 'delete' || (!!saved && library.some(p => p.name === saved.plan.name)));
    show('files');
  }
  function blocked(plan: TrapPlan) {
    return yardSc && planIssue(plan, yardSc, supplies);
  }
  async function place(plan: TrapPlan) {
    const reason = blocked(plan);
    if (reason) return warn(reason);
    lock(true);
    try {
      exitRopes();
      await armPlan(plan);
      exitDesigner();
    } catch {
      warn('Could not open the yard. Your plan is in Plans.');
    } finally {
      lock(false);
    }
  }
  function namePlan(thenPlace = false) {
    message('');
    if (thenPlace && saved?.bp === bp) return void place(saved.plan);
    placeNext(thenPlace);
    overwrite(false);
    show('name');
  }
  async function save() {
    if (busy || !name.trim()) return;
    const plan = {...designPlan(bp, name),resetAfterRaid:true as const};
    if (!validTrapPlan(plan)) {
      warn('This design cannot be saved. Check the pieces, rope ends and joints.');
      return;
    }
    const check = openDesign(plan);
    if (typeof check === 'string') {
      warn(check);
      return;
    }
    lock(true);
    try {
      if (!replace && (await loadTrapPlans()).some((q) => q.name.toLowerCase() === plan.name.toLowerCase())) {
        overwrite(true);
        return;
      }
      if (!(await saveTrapPlan(plan))) {
        warn('Could not save. Reload the game and try again.');
        return;
      }
      remember({ bp, plan });
      rename(plan.name);
      show(undefined);
      message('Saved “' + plan.name + '” in Plans.');
      if (autoPlace) await place(plan);
    } catch {
      warn('The browser could not write to storage. Your draft is still here.');
    } finally {
      lock(false);
    }
  }
  function run(raider = withScout) {
    if (!built || test.busy) return;
    chooseArea(false);
    // With the yard shown the test runs in it, so its rock, water, walls and people all count. Cost and banned materials don't.
    const place = yard ?? film?.site?.yard;
    const clash = place && yardFit(bp, place.bp, { ...place.sc, survivalWave: undefined, village: undefined, allowed: bench.allowed, budget: null, stoneSupply: Infinity }, place.centre).error;
    if (clash) return warn(clash + '. Move the trap, or hide the yard to test on open ground.');
    if (!place && outsideError(blank(), bp)) return warn('Part of this trap is past the open grid. Show the yard to test it there, or move it back.');
    const site = place && testSite(bp, place);
    if (raider && !pathFits(route, place)) {
      activate('route');
      return warn('The path extends outside this test area. Undo a stroke or clear the path.');
    }
    let start = scout;
    if (site && raider) {
      const spot = clearStart(site, scout);
      if (spot && (spot[0] !== scout[0] || spot[2] !== scout[2])) {
        setScout((start = spot));
        message('The raider starts on the nearest clear ground.');
      }
    }
    const issue = raider && (site ? (clearStart(site, start) ? null : 'No clear ground near the raider start. Pick another spot with Raider start.') : scoutError(bp, start));
    if (issue) {
      if (testing) { keep(); test.stop(); }
      activate('entry');
      warn(issue);
      return;
    }
    activate('select');
    arrive(raider);
    scissors(false);
    keep();
    face(raider ? { opponent, key: runKey(opponent, start, route, wind, place?.centre) } : undefined);
    test.start(bp, wind, raider ? start : undefined, opponent, site, raider ? route : undefined);
  }
  function stop() {
    keep();
    test.stop();
    scissors(false);
    message('');
    activate('select');
  }
  /** Puts the build of an earlier run back on the bench. Undo returns to the one that was there. */
  function rebuild(run: TestRun) {
    if (testing) stop();
    show(undefined);
    if (run.bp === bp) return message('This is the build of run ' + run.n + '.');
    trace(undefined);
    undoStack.current.push({ bp, selected, group, progress });
    redoStack.current = [];
    activate('select');
    set({ bp: run.bp });
    message('Back to the build of run ' + run.n + '.');
  }
  function cancel() {
    if (tracing && !panel && !testing) return target < 0 ? trace(undefined) : aim(-1);
    if (choosing && !panel) return chooseArea(false);
    if (panel) {
      close();
    } else if (mirrorAt !== undefined) {
      reflectAt(undefined);
    } else if (cutting) {
      scissors(false);
      message('');
    } else if (testing) stop();
    else if (tool !== 'select' || selected) {
      activate('select');
      select();
    } else back();
  }
  function lift(amount: number) {
    if (stock) configure({ ...brush, lift: +((brush.lift ?? 0) + amount).toFixed(3) });
    else if (part) apply(shiftParts(bp, ids, [0, amount, 0], detach), part.id);
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (panel || typing(e.target as HTMLElement) || e.altKey) return;
      const k = e.key.toLowerCase(),
        g = useGame.getState(),
        action = meaning(e, 'build', g.own, g.single);
      if (tracing && !testing && !e.metaKey && !e.ctrlKey && k !== 'escape') return;
      if (!testing && modal.current?.(e, g.single)) return e.preventDefault();
      const hand: Record<string, Tool> = {
        select: 'select',
        post: 'post',
        beam: 'sawn',
        stone: 'stone',
        fasten: 'joint',
        erase: 'erase',
        last: lastMaterial.current,
      };
      if (k === 'escape') cancel();
      else if (e.metaKey || e.ctrlKey) {
        if (drawing && (k === 'z' || k === 'y')) {
          if (k === 'z' && !e.shiftKey) undoStroke();
        } else if (k === 'z' || k === 'y') undo(k === 'y' || e.shiftKey);
        else if (k === 'a') selectAll();
        else if (!testing && !tracing && !e.shiftKey && (k === 'c' || k === 'v')) {
          if (k === 'c' && window.getSelection()?.toString()) return;
          if (!e.repeat) {
            if (k === 'c') copyParts();
            else paste();
          }
        }
        else return;
      } else if (drawing && k === 'backspace') undoStroke();
      else if (drawing && k === 'enter' && !onControl(e.target as HTMLElement)) activate('select');
      else if (e.code === 'Space' && !onControl(e.target as HTMLElement)) film ? test.play(!test.playing) : run(drawing || withScout);
      else if (film && (k === 'arrowleft' || k === 'arrowright')) test.seek(film.tick + (k === 'arrowleft' ? -1 : 1));
      else if (testing && !['yard', 'focus', 'back', 'left', 'right', 'ahead'].includes(action ?? '')) return;
      else if (action && hand[action]) activate(hand[action]);
      else if (action === 'away') {
        activate('select');
        select();
      } else if (action === 'turn') {
        const direction = e.shiftKey ? -90 : 90;
        if (stock) configure({ ...brush, yaw: (brush.yaw + direction + 360) % 360 });
        else if (part) apply(turnPart(bp, { ...part, yaw: (part.yaw + direction + 360) % 360 }), part.id);
      } else if (action === 'tilt') {
        const tilt = (roll: number) => Math.max(-90, Math.min(90, roll + (e.shiftKey ? -5 : 5)));
        if (stock && tool === 'brace') configure({ ...brush, manual: true, roll: tilt(brush.roll) });
        else if (tool === 'wedge' || (stock && tool !== 'arch' && canTilt(brushPart(bp, brush)))) configure({ ...brush, tilt: tilt(brush.tilt ?? 0) });
        else if (!stock && part && canTilt(part)) apply(tiltPart(bp, part, tilt(part.roll ?? 0)), part.id);
      } else if (action === 'remove' && selected) remove(selected);
      else if (action === 'copy' && part && !part.tree) { if (!e.repeat) copy(part); }
      else if (action === 'snap') latch(!snap);
      else if (action === 'raise' || action === 'lower') lift((e.shiftKey ? 0.05 : 0.25) * (action === 'raise' ? 1 : -1));
      else if ((e.key === 'Enter' && onControl(e.target as HTMLElement)) || !commands.current?.(action ?? e.key, e.shiftKey))
        return;
      e.preventDefault();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const frameHint = assist ? 'Aim at the top or side. Gold marks show where parts will join.' : undefined;
  const tips: Partial<Record<Tool, string>> = {
    post: assist && !brush.cuts?.post && (view.view === 'Front' || view.view === 'Side')
      ? (coarse() ? 'Tap' : 'Click') + ' below a raised deck to fit a post, or above to stack it.' : frameHint,
    arch: 'Set width and pier height in Settings. Pick Vaulted roof for a covered passage.',
    plank: frameHint, sawn: frameHint, merlon: frameHint,
    select: rope
      ? 'Drag a gold knot to reattach it. Move red stakes in Top view.'
      : part
        ? ids.length > 1
          ? coarse() ? ids.length + ' selected. Drag to move.' : ids.length + ' selected. Drag to move. Copy with Ctrl+C or ⌘C. Paste with Ctrl+V or ⌘V.'
          : coarse() ? 'Drag the arrows to move it. The buttons above switch to turning and resizing.' : 'G to move, R to rotate, S to resize. Shift-click to add parts. Shift-double-click for similar parts.'
        : 'Pick a part to move it, or a rope to change its knots and slack.',
    brace: brush.manual
      ? undefined
      : pending.brace
        ? 'Pick the other support or the ground. Both ends fasten automatically.'
        : 'Choose a brace end on timber or the ground.',
    chain: pending.knot ? 'Choose a second attachment.' : 'Chain takes heavier loads. Pick a point on each part.',
    rope: pending.knot
      ? 'Finish on another part. Change view if a knot is hidden.'
      : 'Drag between two parts, or tap one point on each. Tap a glowing rope to change it.',
    wire: !rope
      ? 'Pick the rope that should go slack.'
      : pending.stake
        ? 'Set the second end across the raider’s path.'
        : 'Draw the wire on the ground. Drag across the path or tap both ends.',
    signal: part
      ? 'Now pick a mechanism or a rope. Adjust the cord from the trigger.'
      : 'Pick a plate, lever, trip line or contact switch first.',
    link: 'Pick the second rope. Both will let out slack on the same crossing.',
    pulley: rope ? 'Add a wheel before the last knot. Mount it on a load to move with it.' : 'Choose the rope to run through the wheel.',
    joint: 'Tap a square to cycle joints. + Unattached · I Iron Bracket · S Swivel Joint · H Hinge · R Rope Binding · M Mortar',
    spikes: 'Pick the side of a part that should have spikes. Pick it again to take them off. Under shows the bottom.',
    erase: 'Pick a part, rope or wire to remove. Undo restores it.',
    entry: route.length ? 'Pick a new start for the path on clear ground.' : 'Place the raider on the grid. He walks toward the bell beyond the far edge.',
    route: 'Tap turns or drag from the raider. After the last point, raiders choose their own way.',
    pan: 'Drag the grid to pan. Pick Select when you’re ready to edit.',
  };
  const visible =
    film?.rec.events.filter(
      (e) =>
        e.tick <= film.tick &&
        (e.device || e.rope === 'paid' || ['release', 'split', 'shatter', 'hurt', 'down', 'fall', 'fracture'].includes(e.type)),
    ) ?? [];
  const recent = visible.at(-1);
  const first = film ? firstFailure(film.rec) : null;
  const failure = first && first.type !== 'shift' ? first : undefined;
  function testHint() {
    if (finished && film.tick === film.end) return 'Test finished. Rewind to review or restart to try again.';
    if (cutting) return 'Pick a red wire to release slack, or a rope to sever it.';
    if (recent?.observed) return recent.observed;
    if (film && film.tick < SETTLE && bp.pieces.some(p => p.gear?.drop && !cartBrake(p.id, bp.pieces)))
      return 'Cargo settling. The cart will roll downhill automatically.';
    if (finished) return 'Reviewing the test. Restart to try again.';
    if (withScout) return 'Gravity starts first. The raider enters as the parts settle.';
    return gravityLabel + (cables.length ? '. Pause and cut any line.' : '. Pause to inspect the motion.');
  }
  const hint = testing
    ? testHint()
    : step ? (target < 0 ? 'Choose ' + (step.tool === 'rails' ? 'Fit rails' : labels[step.tool]) + ' to start this step.' :
      step.targets.length > 1 ? (target ? 'Pick the second end.' : 'Pick the first end.') : 'Place on the brass marker.')
    : (tips[tool] ??
      (view.view === 'Top' || view.view === 'Angle'
        ? 'Set the part on the ground or stack it on another piece.'
        : (coarse() ? 'Tap' : 'Click') + ' to place. Change depth to build in front or behind.'));
  const close = () => {
    if (busy) return;
    show(undefined);
  };
  const toolButton = (t: Tool) => {
    const kind = t === 'arch' ? 'wedge' : t;
    const after = unlockAfter(kind);
    const idea = supplies && lockOf(kind, supplies.known);
    const requirement = wave && wave <= after ? 'After wave ' + after : idea ? 'Needs ' + idea.name : undefined;
    return <ToolChoice key={t} requirement={lesson ? undefined : requirement} t={t} mark={coach?.focus === t} tool={tool} choose={() => { activate(t); if (t !== 'select') fold(true); }} />;
  };
  return (
    <main
      className="trap-designer"
      role="dialog"
      aria-modal="true"
      data-lesson={lesson}
      data-guide={coach?.focus}
      data-phone={tight}
      data-shut={(tight && shut && !step) || undefined}
      aria-label="Trap designer"
    >
      <header className="bench-head">
        <button className="btn" aria-label="Leave designer" onClick={back}>
          <Icon n="back" size={20} />
          <span>Back</span>
        </button>
        <h1>{isTackle(lesson) ? TACKLES[lesson].name : isSwivelTrap(lesson) ? SWIVELS[lesson].name : lesson ? LESSONS[lesson][0] : 'Trap designer'}</h1>
        <span className="draft-title">
          {saved?.plan.name ?? 'New plan'}
          {dirty ? ' *' : ''}
        </span>
        {price && supplies ? (
          <div className="bench-price bench-materials" title={priceText(price)}>
            <Cost p={price} have={supplies.stock} size={17} />
          </div>
        ) : (
          <b
            className="bench-price"
            data-over={have != null && cost(bp) > have}
            title={have == null ? 'Cost to place in a credit yard' : `This trap costs ${cost(bp)} credits. You have ${have} to spend.`}
          >
            <span>{cost(bp)}</span>
            {have != null && ' of ' + have} credits{have === null && ', no limit'}
          </b>
        )}
        <div className="bench-row">
          <button className="btn" disabled={testing} onClick={() => show('lessons')}>
            Lessons
          </button>
          <button className="btn" disabled={testing} onClick={() => void shelf()}>
            <CategorySymbol name="Plans" />
            Plans
          </button>
          <button className="btn" disabled={testing || !built || busy} onClick={() => namePlan()}>
            Save
          </button>
          <button
            className="btn bench-strong"
            aria-label="Place in yard"
            aria-description={need ? need + ' You can still save and test.' : undefined}
            title={need ?? undefined}
            disabled={testing || !built || busy || blockedByProgress}
            onClick={() => namePlan(true)}
          >
            <span>
              Place<span className="bench-location"> in yard</span>
            </span>
          </button>
        </div>
      </header>
      <section className="bench-main">
        <ToolStrip label="view tools"><div className="bench-top">
          <div className="bench-row">
            {views.map((v) => (
              <button
                key={v}
                className="btn"
                data-focus={coach?.focus === v || undefined}
                aria-pressed={view.view === v && !isUnder(view)}
                onClick={() => changeView(v)}
              >
                {v}
              </button>
            ))}
            <button className="btn" aria-pressed={isUnder(view)} onClick={lookUnder}>
              Under
            </button>
          </div>
          {!testing && view.view !== 'Top' && view.view !== 'Angle' && (
            <NumberStep
              label={view.view === 'Side' ? 'Across' : 'Depth'}
              value={plane}
              min={view.view === 'Side' ? area.x0 : area.z0}
              max={view.view === 'Side' ? area.x1 : area.z1}
              change={depth}
            />
          )}
          {!testing && (
            <div className="bench-row bench-grips" role="group" aria-label="Handles">
              {([['move', 'Move', 'grip-move'], ['turn', 'Rotate', 'turn'], ['size', 'Resize', 'grip-size']] as const).map(([k, text, icon]) => (
                <button key={k} className="btn" aria-label={text + ' handles'} aria-pressed={grips.includes(k)}
                  onClick={() => hold(grips.includes(k) ? grips.filter((q) => q !== k) : [...grips, k])}>
                  <BuildIcon n={icon} size={27} />
                </button>
              ))}
            </div>
          )}
          {!testing && (
            <button className="btn bench-snap" aria-pressed={snap} onClick={() => latch(!snap)}>
              <BuildIcon n="snap" size={25} />
              Snap
            </button>
          )}
        </div></ToolStrip>
        <DesignBoard
          autoJoin={assist ? binding : undefined}
          autoDetach={detach}
          village={!!supplies}
          message={message}
          corner={!testing && <>
            {bp.pieces.length > 1 && (
              <button className="btn bench-all" aria-pressed={everything} title="Ctrl or Cmd and A" onClick={selectAll}>
                Select all
              </button>
            )}
            {!tracing && part && <button className="btn" aria-keyshortcuts="Control+c Meta+c" onClick={copyParts}>Copy</button>}
            {!tracing && clipboard && <button className="btn" aria-keyshortcuts="Control+v Meta+v" onClick={() => paste()}>Paste</button>}
          </>}
          guide={step && !testing ? {parts:tracing!.pieces, preview:target>=0 ? step.preview : undefined,
            points:step.targets, target, place:placeMark} : undefined}
          yard={yard}
          yardTools={yardSc && !lesson && !testing && !tracing && <div className="yard-tools">
            <button type="button" className="btn" aria-pressed={showYard} onClick={switchYard}>
              {showYard ? 'Hide yard' : 'Show yard'}
            </button>
            {yard && <>
              <button className="btn" aria-pressed={choosing} onClick={()=>chooseArea(!choosing)}>
                {choosing ? 'Cancel' : 'Set area'}
              </button>
              {!choosing && <button className="btn" disabled={!built || !!fitHere?.error}
                aria-description={fitHere?.error ?? undefined} onClick={()=>show('here')}>Place here</button>}
              {!choosing && fitHere?.conflict && <button type="button" className="btn bench-strong" onClick={findFit}>Find a fit</button>}
              <span className="yard-caption" role="status" data-blocked={!!fitHere?.error && !choosing}>
                {choosing ? 'Tap the new centre of your grid' : fitHere?.error ||
                  (built ? 'Fits here' : 'Faded objects belong to the yard')}
              </span>
            </>}
          </div>}
          pickArea={yard && choosing ? pt=>{
            setCentre(workCentre(yard.sc,pt));
            chooseArea(false);
            camera(viewpoint('Top',.65));
          } : undefined}
          {...{
            bp,
            coach,
            film,
            failure,
            tool,
            brush,
            selected,
            ids,
            multi,
            limit,
            reflection,
            apply,
            commands,
            modal,
            grips,
            copy,
            lift,
            pending,
            setPending,
            select,
            warn,
            edit,
            remove,
            activate,
            view,
            camera,
            changeView,
            plane,
            snap,
            scout,
            cutting,
            fit,
          }}
          route={testing && !withScout ? [] : route}
          addStroke={(points) => {
            setStrokes(prev => [...prev, points]);
            arrive(true);
            message('');
          }}
          placeScout={(at) => {
            setScout(at);
            arrive(true);
          }}
          cut={(s) => {
            test.cut(s);
            scissors(false);
          }}
        />
        <div
          className="bench-status"
          role="status"
          data-warn={note.bad || !!test.blocked || undefined}
          data-success={coach?.done || undefined}
        >
          {!testing && !drawing && !lesson && !tracing && (
            <>
              <label className="bench-check bench-auto">
                <input type="checkbox" checked={autoJoin} onChange={e => {
                  setAutoJoin(e.target.checked);
                  message(e.target.checked ? 'New timber joints will fasten automatically.' : 'Place loose parts. Use Join to fasten them by hand.');
                }} />
                Auto join
              </label>
              <label className="bench-check bench-auto" title="Lift a fixed piece or move it away from a joint. Selected parts stay joined to each other.">
                <input type="checkbox" checked={autoDetach} onChange={e => {
                  setAutoDetach(e.target.checked);
                  message(e.target.checked ? 'Move apart to release joints. Ropes and joints within your selection stay attached.' : 'Joints will hold when you move parts.');
                }} />
                Auto detach
              </label>
            </>
          )}
          {coach && (
            <strong aria-label={'Step ' + coach.step + ' of ' + coach.total}>
              {coach.done ? 'Success' : coach.step + ' / ' + coach.total}
            </strong>
          )}
          <span>
            {note.text || (cutting ? hint : test.blocked || coach?.message || hint)}
            {!testing && need && !note.text && <span className="bench-need"> · {need}</span>}
          </span>
          {coach?.done && isTackle(lesson) && (
            <button className="btn bench-strong" aria-label="Next pulley system" onClick={() => { look(tackleIds[(tackleIds.indexOf(lesson) + 1) % tackleIds.length]); show('tackle'); }}>
              Next
            </button>
          )}
          {coach?.done && isSwivelTrap(lesson) && (
            <button className="btn bench-strong" aria-label="Next swivel trap" onClick={() => { look(swivelIds[(swivelIds.indexOf(lesson) + 1) % swivelIds.length]); show('tackle'); }}>
              Next
            </button>
          )}
          {coach ? (
            <button
              className="btn"
              aria-label={coach.done ? 'Keep design' : 'End lesson'}
              aria-description="End the lesson and keep your build."
              onClick={() => {
                guide(undefined);
                if (testing) stop();
              }}
            >
              {coach.done ? 'Keep design' : <Icon n="close" size={18} />}
            </button>
          ) : (
            <b>
              {countLabel(bp.pieces.length, 'part')} · {countLabel(cables.length, 'rope')}
            </b>
          )}
        </div>
        <ToolStrip label="test tools"><footer className="bench-foot" data-test={testing || undefined}>
          {testing ? (
            <>
              <button className="btn bench-strong test-edit" onClick={stop}>
                <Icon n="back" size={17} />
                Edit
              </button>
              {film ? (
                <>
                  <button
                    className="btn"
                    aria-label={test.playing ? 'Pause test' : 'Play test'}
                    onClick={() => test.play(!test.playing)}
                  >
                    <Icon n={test.playing ? 'pause' : 'play'} size={22} />
                  </button>
                  <button className="btn" aria-label="Forward one frame" title="Forward one frame" onClick={() => test.step()}>
                    <Icon n="frameNext" size={22} /><span className="bench-wide">Frame</span>
                  </button>
                  <button className="btn" aria-label="Change test speed" onClick={() => test.rate(test.speed === 1 ? 0.25 : 1)}>
                    {test.speed === 1 ? '1×' : '¼×'}
                  </button>
                  <b className="bench-clock">{(film.tick / HZ).toFixed(1)} s</b>
                  <input
                    className="test-time"
                    aria-label="Rewind test"
                    type="range"
                    min={0}
                    step={1}
                    max={film.end}
                    value={film.tick}
                    onChange={(e) => test.seek(+e.target.value)}
                  />
                  {film.end !== film.tick ? (
                    <button className="btn" onClick={() => test.seek(film.end)}>
                      Live
                    </button>
                  ) : (
                    <button
                      className="btn"
                      disabled={!cables.length || finished}
                      aria-description={
                        finished
                          ? 'Test finished. Restart to try another cut.'
                          : !cables.length
                            ? 'Add a rope to cut first'
                            : 'Pause and cut a rope or tripwire'
                      }
                      aria-pressed={cutting}
                      onClick={() => {
                        test.play(false);
                        scissors(!cutting);
                      }}
                    >
                      Cut
                    </button>
                  )}
                  <button className="btn" onClick={() => run()}>
                    Restart
                  </button>
                </>
              ) : (
                <span>Starting the test…</span>
              )}
            </>
          ) : drawing ? (
            <>
              <button className="btn" disabled={!route.length} onClick={undoStroke}>
                <Icon n="undo" size={20} /> Undo stroke
              </button>
              <button className="btn" disabled={!route.length} onClick={() => setStrokes([])}>Clear path</button>
              <span className="bench-spacer" />
              <button className="btn" aria-label="Done drawing" onClick={() => activate('select')}>Done</button>
              <button className="btn bench-strong" aria-label="Test with raider" disabled={!built} onClick={() => run(true)}>
                <Icon n="play" size={21} /> Test
              </button>
            </>
          ) : (
            <>
              <button className="btn" aria-label="Undo" disabled={!undoStack.current.length} onClick={() => undo()}>
                <Icon n="undo" size={20} />
              </button>
              <button className="btn" aria-label="Redo" disabled={!redoStack.current.length} onClick={() => undo(true)}>
                <Icon n="redo" size={20} />
              </button>
              <button className="btn" disabled={!built} onClick={() => leave(() => restore())}>
                Clear
              </button>
              <span className="bench-spacer" />
              {tight && !step && ([[false, 'Parts'], [true, tabName]] as const).map(([k, text]) => (
                <button key={text} className="btn bench-fold" aria-expanded={!shut && details === k} data-focus={(shut || details !== k) && (k ? adjust : palette) || undefined}
                  onClick={() => { fold(!shut && details === k); inspect(k); }}>
                  {text}
                </button>
              ))}
              {runs.length > 0 && !step && <button type="button" className="btn" aria-label="Compare test runs" aria-haspopup="dialog" onClick={() => show('runs')}>
                Runs · {runs.length}
              </button>}
              <button type="button" className="btn wind-control" onClick={() => show('wind')}
                aria-label={'Test wind, ' + windLabel(wind)} aria-haspopup="dialog">
                Wind{windSpeed(wind) ? ' · ' + windLabel(wind) : <span className="bench-wide"> · Calm</span>}
              </button>
              <select
                className="opponent"
                aria-label="Test enemy"
                value={opponent}
                onChange={(e) => send(e.target.value as Opponent)}
              >
                <option value="scout">Soldier</option>
                <option value="squad">Squad</option>
                <option value="zombies">Zombies</option>
                <option value="troll">Troll</option>
                <option value="golem">Golem</option>
                <option value="dornak">Dornak</option>
                <option value="zombear">Zombie bear</option>
                <optgroup label="Infernal Host">
                  {INFERNAL.map(kind => <option key={kind} value={kind}>{FOLK[kind].name}</option>)}
                </optgroup>
              </select>
              <button className="btn" aria-label="Raider start" aria-pressed={tool === 'entry'} onClick={() => activate('entry')}>
                <UnitIcon n={host ? opponent : 'footman'} size={22} />
                <span>
                  Raider<span className="bench-wide"> start</span>
                </span>
              </button>
              {!step && <button className="btn" aria-label={route.length ? 'Edit path' : 'Draw path'}
                aria-description="Guide test raiders through your traps." onClick={() => { activate('route'); fold(true); }}>
                <Icon n="paths" size={21} />
                <span><span className="bench-wide">{route.length ? 'Edit ' : 'Draw '}</span>path</span>
              </button>}
              <button className="btn" aria-label={gravityLabel} disabled={!built} onClick={() => run(false)}>
                {windSpeed(wind) ? gravityLabel : <>Gravity <span className="bench-wide">only</span></>}
              </button>
              <button className="btn bench-strong" aria-label="Test with raider" disabled={!built} onClick={() => run(true)}>
                <Icon n="play" size={21} />
                Test <span className="bench-wide">{opponent === 'scout' || host ? 'with raider' : opponent}</span>
              </button>
            </>
          )}
        </footer></ToolStrip>
      </section>
      <aside
        ref={rack}
        className="bench-rack"
        aria-label="Workshop"
        data-detail={(details && !testing) || undefined}
        data-test={testing || undefined}
      >
        {!testing && step && (
          <section className="cut-list">
            <b>{tracing!.name} · {progress + 1} / {list.length}</b>
            <div aria-live="polite">{step.detail}</div>
            {step.tool === 'rails'
              ? <button className="btn" aria-pressed={target>=0} onClick={()=>aim(0)}>Fit rails</button>
              : <ToolChoice t={step.tool} mark={target<0} tool={target>=0 ? step.tool : 'select'} choose={()=>aim(0)}/>}
            <small>{target<0 ? 'Select the tool. The plan sets the measurements.' : hint}</small>
            <button className="btn" onClick={()=>trace(undefined)}>Continue freehand</button>
            <ol start={progress+2}>
              {list.slice(progress+1).map((q,n)=><li key={n}>{q.tool==='rails'?'Fit rails':labels[q.tool]}</li>)}
            </ol>
          </section>
        )}
        {!testing && !step && (
          <div className="bench-tabs">
            <button
              className="btn"
              data-focus={(details && palette) || undefined}
              aria-pressed={!details}
              onClick={() => inspect(false)}
            >
              Parts &amp; tools
            </button>
            <button
              className="btn"
              data-focus={(!details && adjust) || undefined}
              aria-pressed={details}
              onClick={() => inspect(true)}
            >
              {tabName}
            </button>
          </div>
        )}
        {!testing && !step && (
          <>
            <div className="bench-row part-tabs">
              <button
                type="button"
                className="btn"
                aria-pressed={!mechanisms}
                onClick={() => {
                  switchRack(false);
                  activate('select');
                }}
              >
                Materials
              </button>
              <button
                type="button"
                className="btn"
                aria-pressed={mechanisms}
                onClick={() => {
                  switchRack(true);
                  activate('select');
                }}
              >
                Mechanisms
              </button>
            </div>
            {mechanisms && !lesson && <button type="button" className="btn bench-guide" onClick={readGuide}><Icon n="book" size={18} />How these work</button>}
            <div className="bench-parts" data-pairs={mechanisms || undefined}>
              {(mechanisms ? devices : timberParts).map(t => toolButton(t === 'wedge' ? 'arch' : t))}
            </div>
            {mechanisms && <><h2>Wild animals</h2><div className="bench-parts" data-pairs>{toolButton('dog')}{toolButton('bear')}</div>
              <small className="animal-note">Keep them penned. They attack either side.</small></>}
            <h2>Tools</h2>
            <div className="bench-tools">{tools.map(toolButton)}</div>
          </>
        )}
        {testing && (
          <>
            <h2>Test run</h2>
            <p>
              {withScout ? (opponent === 'scout' ? 'One raider' : host ?? opponent[0].toUpperCase() + opponent.slice(1)) : gravityLabel}{' '}
              · {testLimit / HZ} s{withScout && route.length > 0 && ' · Drawn path'}
              {windSpeed(wind) > 0 && <> · Wind {windLabel(wind)}</>}
            </p>
            <small>
              {finished
                ? 'Test finished. Rewind to review or restart to try again.'
                : (cables.length ? 'Pause to cut a line. ' : '') +
                  'Rewind to inspect the motion. Edit restores your original build.'}
            </small>
            {now && <RunCompare now={now} runs={runs} live={!finished} village={!!supplies} open={() => { test.play(false); show('runs'); }} />}
            {failure && (
              <div className="bench-stack">
                <button
                  type="button"
                  className="btn first-failure"
                  onClick={() => {
                    test.seek(failure.tick - 30);
                    select(failure.tie ?? failure.id);
                  }}
                >
                  First failure · {(failure.tick / HZ).toFixed(2)} s
                </button>
                <small>{failure.inferred ?? failure.observed}</small>
              </div>
            )}
            {film &&
              film.tick === film.end &&
              !finished &&
              bp.pieces.map((p) => {
                const g = p.gear;
                if (p.kind === 'gate') return (
                  <div className="bench-row" key={p.id}>
                    {(['open', 'close'] as const).map(kind => (
                      <button key={kind} className="btn" onClick={() => test.cut({kind, id:p.id})}>
                        {kind === 'open' ? 'Open' : 'Shut'} {pieceLabel(p.id,p)}
                      </button>
                    ))}
                  </div>
                );
                if (!g || !['lever', 'slide', 'cart', 'contact', 'plate', 'trip'].includes(g.kind)) return null;
                const used = film.rec.events.findLast((e) => e.id === p.id && e.mechanism)?.mechanism;
                if (used?.used || (g.drop && !cartBrake(p.id, bp.pieces))) return null;
                const name = pieceLabel(p.id, p);
                return (
                  <div key={p.id} className="bench-stack">
                    {g.kind === 'slide' ? (
                      <div className="bench-row">
                        {(['open', 'close'] as const).map((kind) => (
                          <button key={kind} className="btn" onClick={() => test.cut({ kind, id: p.id })}>
                            {kind === 'open' ? 'Open' : 'Shut'} {name}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <button type="button" className="btn" onClick={() => test.cut({ kind: 'test', id: p.id })}>
                        {g.kind === 'lever' ? 'Pull ' : g.drop ? 'Release ' : g.kind === 'cart' ? 'Roll ' : 'Test '}
                        {name}
                      </button>
                    )}
                    {g.cords
                      ?.filter((c) => !used?.cuts?.includes(cordId(c)))
                      .map((c) => (
                        <button
                          type="button"
                          className="btn"
                          key={cordId(c)}
                          onClick={() => test.cut({ kind: 'sever', id: p.id, target: cordId(c) })}
                        >
                          Cut cord to{' '}
                          {c.line
                            ? 'rope'
                            : pieceLabel(
                                c.to,
                                bp.pieces.find((q) => q.id === c.to),
                              )}
                        </button>
                      ))}
                  </div>
                );
              })}
            <div className="bench-log">
              {visible.slice(-7).map((e, i) => (
                <button
                  key={i}
                  className="btn"
                  onClick={() => {
                    test.seek(e.tick);
                    if (e.tie) select(e.tie);
                  }}
                >
                  <small>{(e.tick / HZ).toFixed(2)} s</small>
                  {e.rope === 'paid' ? lineName(e.tie) + ' · ' + e.observed : e.observed}
                </button>
              ))}
            </div>
          </>
        )}
        <section className="bench-detail vellum" hidden={!!step && !testing}>
          {rope && !stock && (
            <div className="bench-data">
              <BuildIcon n={version?.cable?.material === 'chain' ? 'chain' : 'rope'} size={25} />
              <b>{lineName(rope.id)}</b>
              {!cut && version && <small>{lengthOf(bp.pieces, version).toFixed(2)} m</small>}
              <span>{cut ? 'Severed' : version?.rig?.wire ? 'Linked to wire' : rope.rig?.wire ? 'Slack released' : 'Tied'}</span>
            </div>
          )}
          {reflection && mirrorAt !== undefined && (
            <div className="bench-stack mirror-options">
              <NumberStep label="Mirror at" min={-10} max={10} value={mirrorAt} change={reflectAt as (v: number) => void} />
              <small>
                {reflection.issue ||
                  countLabel(reflection.copy.length, 'part') + ' · ' + countLabel(reflection.links.length, 'joint')}
              </small>
              {!!reflection.outside && (
                <small>{countLabel(reflection.outside, 'link')} outside selection. Reattach after copying.</small>
              )}
              <div className="bench-row">
                <button className="btn" disabled={!!reflection.issue} onClick={duplicate}>
                  Make copy
                </button>
                <button className="btn" onClick={() => reflectAt(undefined)}>
                  Cancel
                </button>
              </div>
            </div>
          )}
          {tool === 'arch' ? (
            <div className="bench-stack">
              <ArchControls size={brush.arch} change={arch => configure({ ...brush, arch })} />
              <button className="btn" onClick={() => configure({ ...brush, yaw: (brush.yaw + 90) % 360 })}>
                <BuildIcon n="turn" size={22} /> Turn · {brush.yaw}°
              </button>
              <small>Both feet need level ground or matching supports. Use Join to change the mortar.</small>
            </div>
          ) : stock ? (
            <StockControls
              footKind={binding}
              brush={brush}
              set={(b) => {
                configure(b);
                if (b.manual !== brush.manual) setPending({});
              }}
            />
          ) : cut ? (
            <small>Rewind to inspect this rope before it broke.</small>
          ) : (
            <Selection
              autoDetach={detach}
              {...{ bp, film, edit, activate, remove, copy, ids, multi, addMore, apply, area }}
              reflect={() => reflectAt(mirrorAt === undefined ? 0 : undefined)}
              piece={part}
              rope={version}
              step={snap ? 0.25 : 0.05}
            />
          )}
        </section>
      </aside>
      {panel && (
        <Sheet
          close={close}
          title={
            {
              wind: 'Test wind',
              here: 'Place at this spot?',
              name: 'Save plan',
              files: 'Plans',
              discard: 'Leave this draft?',
              delete: 'Delete plan?',
              runs: 'Test runs',
              lessons: 'Trap lessons',
              tackle: isTackle(study) ? TACKLES[study].name : SWIVELS[study].name,
            }[panel]
          }
        >
          {panel === 'wind' && <WindSettings wind={wind} yard={yardWind} change={setTestWind} close={close} />}
          {panel === 'here' && <>
            <p>Build {countLabel(bp.pieces.length,'part')} in {yardSc?.name} for {price ? priceText(price) : cost(bp)+' credits'}.</p>
            {dirty && <p>This places the trap once. To keep a reusable plan, cancel and choose Save first.</p>}
            {fitHere?.error && <p role="alert">{fitHere.error}</p>}
            <div className="bench-row">
              <button className="btn" onClick={close}>Cancel</button>
              <button className="btn bench-strong" disabled={!fitHere || !!fitHere.error} onClick={placeHere}>Build here</button>
            </div>
          </>}
          {panel === 'name' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              <label>
                Plan name
                <input
                  autoFocus
                  type="text"
                  maxLength={40}
                  value={name}
                  aria-label="Plan name"
                  placeholder="Give your design a name"
                  onChange={(e) => {
                    rename(e.target.value);
                    overwrite(false);
                  }}
                />
              </label>
              <p>
                {replace
                  ? 'A plan with that name already exists. Replace it?'
                  : countLabel(bp.pieces.length, 'part') + ', ' + countLabel(cables.length, 'rope') + '. Saved on this device.'}
              </p>
              {issue && (
                <p className="bad">
                  {need}{!need?.endsWith('.') && '.'} You can still save and test{autoPlace ? ' or preview in the yard' : ''}.
                  {ironFeet && ' Use Join to change the feet from Iron Bracket to Rope Binding. Test the weaker joints again.'}
                </p>
              )}
              <div className="bench-row">
                <button type="button" className="btn" onClick={close}>
                  Cancel
                </button>
                <button className="btn bench-strong" disabled={!name.trim() || busy}>
                  {replace ? 'Replace' : autoPlace ? (need ? 'Save & preview' : 'Save & place') : 'Save plan'}
                </button>
              </div>
            </form>
          )}
          {panel === 'files' && (
            <>
              <div className="bench-row bench-library">
                <button className="btn" aria-pressed={!personal} onClick={() => showPersonal(false)}>Starter plans</button>
                <button className="btn" aria-pressed={personal} onClick={() => showPersonal(true)}>Your plans ({plans.length})</button>
              </div>
              {!personal && <p>Build a plan step by step, edit a complete copy, or place it in the yard.</p>}
              {!personal && sealed && <p>Win this yard once with a trap of your own to open these. Your saved plans work here at any time.</p>}
              {!personal && starters.map(({plan:p, hint, icon, woodcut}) => {
                const reason = sealed ? 'Opens after your first win here' : blocked(p);
                return <div className="bench-file bench-starter" key={p.name}>
                  <BuildIcon n={woodcut ?? icon} size={46} />
                  <div>
                    <b>{p.name}</b>
                    <small>{hint}</small>
                    <small className="bench-quote">{reason || (supplies ? priceText(priceOf(p)) : cost(p) + ' credits')}</small>
                  </div>
                  <button className="btn" aria-label={'Build ' + p.name} disabled={sealed} title="Start empty and assemble one part at a time"
                    onClick={()=>leave(()=>assemble(p))}>Build</button>
                  <button className="btn" aria-label={'Edit ' + p.name} disabled={sealed} onClick={() => leave(() => restore(structuredClone(p), undefined, 'Angle'))}>Edit</button>
                  <button className="btn bench-strong" aria-label={'Place ' + p.name} disabled={busy || !!reason}
                    onClick={() => leave(() => void place(structuredClone(p)))}>Place</button>
                </div>;
              })}
              {personal && !plans.length && <p>Edit a starter or build from scratch. Save your design to keep a copy here.</p>}
              {personal && plans.map((p) => (
                <div className="bench-file" key={p.name}>
                  <PlanPreview plan={p} />
                  <div>
                    <b>{p.name}</b>
                    <small>
                      {blocked(p) || (countLabel(p.pieces.length, 'part') + ' · ' + countLabel(p.fastenings.filter((f) => f.cable).length, 'rope'))}
                    </small>
                  </div>
                  {canOpen(p) && (
                    <button className="btn" onClick={() => leave(() => restore(p))}>
                      Edit
                    </button>
                  )}
                  <button className="btn" disabled={busy || !!blocked(p)} onClick={() => leave(() => void place(p))}>
                    Place
                  </button>
                  <button
                    className="btn"
                    aria-label={'Delete ' + p.name}
                    onClick={() => {
                      askDelete(p.name);
                      show('delete');
                    }}
                  >
                    <Icon n="erase" size={19} />
                  </button>
                </div>
              ))}
              <button className="btn bench-blank" onClick={() => leave(() => restore())}>New design</button>
            </>
          )}
          {panel === 'discard' && (
            <>
              <p>Your latest changes haven’t been saved.</p>
              <div className="bench-row">
                <button className="btn" onClick={close}>
                  Keep editing
                </button>
                <button
                  className="btn"
                  onClick={() => {
                    show(undefined);
                    after.current();
                  }}
                >
                  Discard changes
                </button>
              </div>
            </>
          )}
          {panel === 'delete' && (
            <>
              <p>Remove “{deleting}” from this device?</p>
              <div className="bench-row">
                <button className="btn" onClick={() => void shelf()}>
                  Cancel
                </button>
                <button
                  className="btn"
                  onClick={async () => {
                    if (await deleteTrapPlan(deleting)) {
                      if (saved?.plan.name === deleting) remember(undefined);
                      void shelf();
                    } else warn('Could not delete the plan.');
                  }}
                >
                  Delete
                </button>
              </div>
            </>
          )}
          {panel === 'runs' && <RunList runs={runs} village={!!supplies} now={now && counts(now.score) ? now : undefined} use={rebuild} />}
          {panel === 'lessons' && (
            <>
              <p>
                Start with an empty grid. Follow the gold outlines with the regular tools, then test your build. You can stop the
                lesson and keep your design at any time.
              </p>
              <div className="bench-lessons">
                {(Object.keys(LESSONS) as Lesson[]).map((k) => {
                  const [label, icon, tip] = LESSONS[k];
                  return (
                    <button className="btn" key={k} aria-label={label} onClick={() => leave(() => restore(undefined, k))}>
                      <BuildIcon n={icon} size={50} />
                      <span>
                        <b>{label}</b>
                        <small>{tip}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
              <h3>Pulley systems</h3>
              <p>Count the ropes that pull up on the load. That is how many times stronger the pull gets.</p>
              <div className="bench-lessons tackle-list">
                {tackleIds.map((k) => (
                  <button className="btn" key={k} aria-label={TACKLES[k].name} onClick={() => { look(k); show('tackle'); }}>
                    <TackleArt id={k} small />
                    <span>
                      <b>{TACKLES[k].name}</b>
                      <em>{TACKLES[k].ratio} to 1</em>
                      <small>{TACKLES[k].tip}</small>
                    </span>
                  </button>
                ))}
              </div>
              <h3>Swivel traps</h3>
              <p>A hinge swings on one line. A swivel turns any way the ropes pull it, until you set limits.</p>
              <div className="bench-lessons tackle-list">
                {swivelIds.map((k) => (
                  <button className="btn" key={k} aria-label={SWIVELS[k].name} onClick={() => { look(k); show('tackle'); }}>
                    <SwivelArt id={k} small />
                    <span>
                      <b>{SWIVELS[k].name}</b>
                      <small>{SWIVELS[k].tip}</small>
                    </span>
                  </button>
                ))}
              </div>
              <button className="btn free-build" onClick={readGuide}><Icon n="book" size={18} />How every mechanism works, with example traps</button>
              <button className="btn free-build" onClick={close}>
                {lesson ? 'Resume lesson' : built ? 'Keep editing' : 'Free build'}
              </button>
            </>
          )}
          {panel === 'tackle' && (() => {
            const t = isTackle(study) ? TACKLES[study] : SWIVELS[study];
            const begin = (steps: boolean) => (isTackle(study) ? beginTackle(study, steps) : beginSwivel(study, steps));
            const start = (steps: boolean) => (coach?.done ? begin(steps) : leave(() => begin(steps)));
            return <div className="tackle-page">
              {isTackle(study) ? <TackleArt id={study} /> : <SwivelArt id={study} />}
              <div>
                {isTackle(study) && <b className="tackle-ratio">{TACKLES[study].ratio} to 1</b>}
                <p>{t.what}</p>
                <p>{t.why}</p>
                <p><b>Good for: </b>{t.use}</p>
              </div>
              <p className="tackle-task">{isTackle(study)
                ? <>The frame and both stones stand ready. You add the {TACKLES[study].ropes.length > 1 ? 'ropes' : 'rope'} and the wheels. Then a raider trips the line, the small stone drops and you see what it lifts.</>
                : <>The timber stands ready. You add the {SWIVELS[study].swivels.length > 1 ? 'swivels' : 'swivel'}, the rope that holds it back and the trip line. Then a raider walks into it.</>}</p>
              <button className="btn bench-strong" onClick={() => start(true)}>Build it step by step</button>
              <button className="btn" onClick={() => start(false)}>Try it alone</button>
              <button className="btn" onClick={() => show('lessons')}>All lessons</button>
            </div>;
          })()}
          {note.bad && <p role="alert">{note.text}</p>}
        </Sheet>
      )}
    </main>
  );
}
