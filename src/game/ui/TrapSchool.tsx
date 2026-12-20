'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Blueprint, Scenario } from '../../sim/model.ts';
import Scene from '../Scene.tsx';
import { useGame } from '../store.ts';
import { lessonFor, LESSONS, releaseLine, type Lesson } from '../trapLessons.ts';
import { RiggingView } from '../view/Rigging.tsx';
import { SuspensionView } from '../view/SuspensionView.tsx';
import { Bench } from './RopeWorkshop.tsx';
import { SaveTrap } from './TrapPlans.tsx';
import { Icon } from './icons.tsx';
import { Toast } from './Guide.tsx';
import './trapSchool.css';

const kinds = Object.keys(LESSONS) as Lesson[];
const seenKey = 'last-bell.trap-lessons.v1';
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
  return (
    <main className="trap-school" aria-label="Trap lessons">
      <header className="school-head">
        <h1>
          <Icon n="fasten" size={26} />
          Trap lessons
        </h1>
        <select aria-label="Choose trap lesson" value={kind} onChange={(e) => start(e.target.value as Lesson)}>
          {kinds.map((k) => (
            <option key={k} value={k}>
              {LESSONS[k][0]}
              {seen.includes(k) ? ' ✓' : ''}
            </option>
          ))}
        </select>
        <button type="button" className="btn" onClick={() => start(kind)}>
          Restart
        </button>
        <button type="button" className="btn" onClick={leave}>
          Exit lesson
        </button>
      </header>
      <Exercise key={attempt} {...{ site, kind, leave, mark, start }} />
      <Toast />
    </main>
  );
}

function Exercise({
  site,
  kind,
  leave,
  mark,
  start,
}: School & { kind: Lesson; mark: () => void; start: (k: Lesson) => void }) {
  const lesson = useMemo(() => lessonFor(kind, site), [kind, site]);
  const [history, remember] = useState<Blueprint[]>([]);
  const [done, finish] = useState(false);
  const [free, experiment] = useState(false);
  const [saved, name] = useState('');
  const [hint, warn] = useState(false);
  const rail = useRef<HTMLElement>(null);
  const index = history.length;
  const action = lesson.steps[index];
  const current = history.at(-1) ?? lesson.start;
  const step = lesson.stages.indexOf(action.stage) + 1;
  const preview = !index && kind !== 'pulley';
  const show = preview ? lesson.example : current;
  const f = releaseLine(current);
  const edited = useGame((g) => free && g.bp !== current);
  const tested = useCallback(() => {
    finish(true);
    mark();
  }, [mark]);
  const reset = () => useGame.getState().set({ bp: current, past: [], future: [], home: useGame.getState().home + 1 });
  // The regular scene and the editor read the same blueprint. No auto-save
  // runs here. Free experiments have their own temporary undo history.
  useLayoutEffect(() => {
    reset();
  }, [lesson]);
  useLayoutEffect(() => {
    if (free) return;
    const g = useGame.getState();
    if (g.bp !== show) g.set({ bp: show });
    warn(false);
    rail.current?.scrollTo(0, 0);
    const button = document.querySelector<HTMLElement>('.trap-school [data-tour-step]');
    button?.focus({ preventScroll: true });
  }, [index, free, show]);
  function advance() {
    if (done || free || action.test) return;
    remember([...history, action.change?.(current) ?? current]);
  }
  function back() {
    if (free) {
      reset();
      experiment(false);
      return;
    }
    finish(false);
    name('');
    remember(history.slice(0, -1));
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const el = e.target as HTMLElement;
      if (el.matches('input,select,textarea')) return;
      if (e.key === 'Escape' && !free) {
        e.preventDefault();
        leave();
      }
      if (free || done) return;
      if (e.key === 'ArrowLeft' && index) {
        e.preventDefault();
        back();
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        document.querySelector<HTMLButtonElement>('.trap-school [data-tour-step]')?.click();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const next = kinds[(kinds.indexOf(kind) + 1) % kinds.length];
  return (
    <>
      <aside className="lesson-card scroll" ref={rail}>
        <div className="lesson-copy" aria-live="polite" aria-atomic="true">
          <p className="lesson-count">
            {free ? 'Free practice' : done ? 'Lesson complete' : 'Step ' + step + ' of ' + lesson.stages.length}
          </p>
          <div className="lesson-bars" aria-hidden>
            {lesson.stages.map((title, i) => (
              <i key={title} data-state={done || i + 1 < step ? 'done' : i + 1 === step ? 'current' : ''} />
            ))}
          </div>
          <h2>{free ? 'Make it yours' : done ? LESSONS[kind][0] : action.stage}</h2>
          {!index && !free && <p className="lesson-aim">{LESSONS[kind][1]}</p>}
          <p>
            {free
              ? edited
                ? 'Design changed. Select a rope to test it or save a new plan.'
                : 'Choose Top grid and drag one end of the dashed tripwire. The other end stays put.'
              : done
                ? lesson.result
                : action.text}
          </p>
        </div>
        {!free && !done && (
          <div className="lesson-helper">
            <button className="btn" type="button" disabled={!index} onClick={back}>
              Back
            </button>
            <small>{action.point ? 'Tap the gold ring' : action.test ? 'Watch the release' : 'Choose the gold button'}</small>
          </div>
        )}
        {!free && done && f && (
          <div className="lesson-finish">
            {saved ? (
              <p role="status">Saved “{saved}”. Open Plans in the building bar to use it.</p>
            ) : (
              <SaveTrap id={f.a} bp={current} onSaved={name} />
            )}
            <button className="btn" type="button" onClick={() => experiment(true)}>
              Try changes
            </button>
            <button className="go" type="button" onClick={() => start(next)}>
              Next · {LESSONS[next][0]}
            </button>
          </div>
        )}
        {free && <small>Save changes before returning if you want to keep them.</small>}
        {free && (
          <button className="btn" type="button" onClick={back}>
            Return to lesson
          </button>
        )}
        {!index && !free && <small className="lesson-safe">Practice is free. Your yard stays as you left it.</small>}
        {hint && !done && !free && <small className="lesson-nudge">{action.label} · Follow the gold mark.</small>}
      </aside>
      <div
        className="stage"
        onClick={(e) => {
          if ((e.target as Element).closest('svg.rope-board') && !free) warn(true);
        }}
      >
        <Scene scenario={site}>
          <RiggingView />
          <SuspensionView />
        </Scene>
        {free ? (
          <Bench key="free" initial={f?.id} done={back} />
        ) : (
          <Bench
            key={index}
            initial={f?.id}
            guide={{ action, advance, tested, preview, angle: kind === 'grate' || kind === 'pulley' ? 'front' : 'side' }}
          />
        )}
      </div>
    </>
  );
}
