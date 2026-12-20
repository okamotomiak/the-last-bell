'use client';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Blueprint, Scenario } from '../../sim/model.ts';
import Scene from '../Scene.tsx';
import { useGame } from '../store.ts';
import { lessonCue, lessonStart, LESSONS, stages, type Lesson, type WorkshopState, type Cue } from '../trapLessons.ts';
import { RiggingView } from '../view/Rigging.tsx';
import { SuspensionView } from '../view/SuspensionView.tsx';
import { exitRopes, RopeWorkshop, useDrawing } from './RopeWorkshop.tsx';
import { SaveTrap } from './TrapPlans.tsx';
import { usePick } from './bits.tsx';
import { Inspector, Dock, Tip, Adjust } from './Build.tsx';
import { orbit, projection } from './rigProjection.ts';
import { WALL } from '../editing.ts';
import { Toast } from './Guide.tsx';
import './trapSchool.css';

const kinds = Object.keys(LESSONS) as Lesson[];
const seenKey = 'last-bell.trap-lessons.v2';
function finished(): Lesson[] {
  try {
    const seen = JSON.parse(localStorage.getItem(seenKey) ?? '[]');
    return kinds.filter((k) => Array.isArray(seen) && seen.includes(k));
  } catch {
    return [];
  }
}
type School = { site: Scenario; leave: () => void };

export function TrapSchool({ site, leave }: School) {
  const [kind, choose] = useState<Lesson>('swing');
  const [attempt, restart] = useState(0);
  const [seen, setSeen] = useState(finished);
  const mark = useCallback(() => {
    const saved = new Set(finished());
    saved.add(kind);
    setSeen([...saved]);
    try {
      localStorage.setItem(seenKey, JSON.stringify([...saved]));
    } catch {
      /* Practice also works without storage. */
    }
  }, [kind]);
  function start(k: Lesson) {
    choose(k);
    restart((n) => n + 1);
  }
  const { undo, redo, past, future } = usePick('undo', 'redo', 'past', 'future');
  const drawing = useDrawing();
  const exit = useCallback(() => {
    exitRopes();
    leave();
  }, [leave]);
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        e.key !== 'Escape' ||
        drawing ||
        e.defaultPrevented ||
        e.repeat ||
        (e.target as HTMLElement).matches('input,select,textarea')
      )
        return;
      e.preventDefault();
      exit();
    }
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [drawing, exit]);
  return (
    <main className="shell trap-school" data-screen="play" data-phase="build" data-panel="false" aria-label="Trap lessons">
      <header className="school-head">
        <h1>Trap lessons</h1>
        <select aria-label="Choose trap lesson" value={kind} onChange={(e) => start(e.target.value as Lesson)}>
          {kinds.map((k, i) => (
            <option key={k} value={k}>
              {i + 1}. {LESSONS[k][0]}
              {seen.includes(k) ? ' ✓' : ''}
            </option>
          ))}
        </select>
        {!drawing && (
          <>
            <button className="btn" data-school-undo disabled={!past.length} onClick={undo}>
              Undo
            </button>
            <button className="btn" disabled={!future.length} onClick={redo}>
              Redo
            </button>
          </>
        )}
        <button className="btn" data-school-restart onClick={() => start(kind)}>
          Restart
        </button>
        <button className="btn" onClick={exit}>
          Exit lesson
        </button>
      </header>
      <Exercise key={attempt} {...{ site, kind, mark, start, exit }} />
      <Toast />
    </main>
  );
}

// Project a patch of ground as the player orbits. The canvas alone handles input.
function Patch({ zone: [x, z, width, depth], selecting }: { zone: NonNullable<Cue['zone']>; selecting: boolean }) {
  const ref = useRef<SVGPolygonElement>(null);
  useEffect(() => {
    let raf: number;
    const update = () => {
      raf = requestAnimationFrame(update);
      const poly = ref.current,
        svg = poly?.ownerSVGElement;
      if (!poly || !svg || !orbit()) return;
      const { screen } = projection('yard', svg.clientWidth, svg.clientHeight, { centre: [0, 0, 0], scale: 1 });
      const corners = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]
        .map(([i, j]) => {
          const point = screen([x + (i * width) / 2, selecting ? 1.8 : 0.04, z + (j * depth) / 2]);
          return point.x.toFixed(1) + ',' + point.y.toFixed(1);
        })
        .join(' ');
      if (poly.getAttribute('points') !== corners) poly.setAttribute('points', corners);
    };
    update();
    return () => cancelAnimationFrame(raf);
  }, [x, z, width, depth, selecting]);
  return (
    <svg className="lesson-patch" aria-hidden="true">
      <polygon data-plot ref={ref} />
    </svg>
  );
}
function Exercise({
  site,
  kind,
  mark,
  start,
  exit,
}: {
  site: Scenario;
  kind: Lesson;
  mark: () => void;
  start: (kind: Lesson) => void;
  exit: () => void;
}) {
  const g = usePick('bp', 'tool', 'wall', 'sel', 'fastenWith', 'pending');
  const [ready, show] = useState(false);
  const [work, observe] = useState<WorkshopState>();
  const [passed, pass] = useState<{ bp: Blueprint; host: string }>();
  const [saved, name] = useState('');
  const drawing = useDrawing();
  useLayoutEffect(() => {
    exitRopes();
    const game = useGame.getState();
    game.set({
      bp: lessonStart(kind, site),
      past: [],
      future: [],
      tool: 'select',
      wall: WALL,
      yaw: 0,
      roll: null,
      lift: 0,
      fastenWith: 'rope',
      snap: true,
      sel: null,
      stand: '',
      squad: [],
      pending: false,
      tag: null,
      hint: null,
      toast: null,
      home: game.home + 1,
    });
    show(true);
  }, [site, kind]);
  useLayoutEffect(() => {
    if (!drawing) observe(undefined);
  }, [drawing]);
  const current = ready ? lessonCue(kind, site, g, drawing ? work : undefined) : undefined;
  // A premature gravity test hides the construction controls until the player returns.
  const cue =
    drawing && work?.trial && current && !current.success && !current.release && current.step < stages(kind)
      ? {
          ...current,
          title: 'Return to your build',
          text: 'Choose Back to build to finish the trap before testing.',
          target: '[data-rig="done"]',
          path: undefined,
        }
      : current;
  const done = passed?.bp === g.bp;
  useEffect(() => {
    if (!cue?.success || done) return;
    const line = g.bp.fastenings.find((f) => f.id === cue.release);
    if (line) {
      pass({ bp: g.bp, host: g.bp.pieces.find((p) => p.kind === 'beam')?.id ?? line.a });
      name('');
      mark();
    }
  }, [cue?.success, cue?.release, done, g.bp, mark]);
  const target = done ? undefined : cue?.target;
  useEffect(() => {
    if (!target) return;
    const el = document.querySelector<HTMLElement>('.trap-school ' + target);
    if (!el) return;
    el.classList.add('teaching');
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return () => el.classList.remove('teaching');
  }, [target, kind, drawing, g.sel, g.tool]);
  if (!cue) return null;
  const next = kinds[kinds.indexOf(kind) + 1],
    total = stages(kind);
  return (
    <>
      <aside className="lesson-card" data-lesson={kind} data-complete={done}>
        <div className="lesson-id">
          <img src={'/ui/icons/' + LESSONS[kind][1] + '.webp'} alt="" />
          <div>
            <small>
              Lesson {kinds.indexOf(kind) + 1} of {kinds.length}
            </small>
            <h2>{LESSONS[kind][0]}</h2>
          </div>
        </div>
        <progress max={total} value={done ? total : cue.step - 0.5} aria-label="Lesson progress" />
        <div className="instruction" role="status">
          <small>{done ? 'Test passed' : 'Step ' + cue.step + ' of ' + total}</small>
          <h3>{done ? 'Lesson complete' : cue.title}</h3>
          <p>{done ? LESSONS[kind][2] : cue.text}</p>
        </div>
        {done && passed ? (
          <div className="lesson-finish">
            {saved ? <p role="status">Saved “{saved}” in Plans.</p> : <SaveTrap id={passed.host} bp={g.bp} onSaved={name} />}
            <button className="go" onClick={() => (next ? start(next) : exit())}>
              {next ? 'Next · ' + LESSONS[next][0] : 'Finish lessons'}
            </button>
          </div>
        ) : (
          <p className="lesson-note">
            {drawing
              ? 'Drag to connect parts, or select the two ends separately. Undo reverses your last edit.'
              : 'Practice yard · Your other builds are safe. Save a working trap to use it in a siege.'}
          </p>
        )}
      </aside>
      <div className="stage" data-practice={kind}>
        <Scene scenario={site}>
          <RiggingView />
          <SuspensionView />
        </Scene>
        {!drawing && (
          <>
            {cue.zone && <Patch zone={cue.zone} selecting={g.tool === 'select'} />}
            <Inspector />
            <div className="above">
              <Tip />
              <Adjust />
            </div>
          </>
        )}
        <RopeWorkshop observe={observe} path={cue.path} />
      </div>
      <Dock />
    </>
  );
}
