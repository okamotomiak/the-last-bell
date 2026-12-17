'use client';
// The field guide: a list of everything in the game, a page about each, and a small real siege that shows it at work.
// The words are in entries.ts, the sieges in demos.ts. The picture is the same 3D view the game uses.
import { useEffect, useRef, useState } from 'react';
import { SETTLE, tickOf } from '../../sim/tune.ts';
import type { FromWorker, ToWorker } from '../../sim/worker.ts';
import { headTick, newRecording, type Recording } from '../recording.ts';
import { coarse, player, useGame } from '../store.ts';
import { calm } from '../view/live.ts';
import { meaning, typing } from '../keys.ts';
import { B, Seg, usePick, useTick } from '../ui/bits.tsx';
import { Icon } from '../ui/icons.tsx';
import { DEMOS } from './demos.ts';
import { ENTRIES, GROUPS, entryOf, words, type Group } from './entries.ts';
import { closeGuide, openGuide, view } from './open.tsx';

type Mode = 'still' | 'play';
/** A second after the end, so the last thing that happened can be seen. */
const REST = 1300;
let runs = 0;

const jump = (tick: number, playing: boolean) => { player.cursor = tick; player.jumped++; useGame.setState({ playing, speed: 1 }); };
const reset = () => useGame.setState(g => ({ home: g.home + 1 }));
const start = (id: string, mode: Mode) => jump(mode === 'play' ? SETTLE - 20 : tickOf(DEMOS[id].near?.[2] ?? 0), mode === 'play');
/** Where the camera stands for each view. */
const look = (id: string, mode: Mode) => { const d = DEMOS[id]; [view.eye, view.at] = (mode === 'still' && d.near) || [d.eye, d.at]; };

/** Runs a demo from start to end in its own worker and shows it when it is complete. Returns the page the picture belongs to. */
function useDemo(id: string, mode: Mode) {
  const worker = useRef<Worker | null>(null), now = useRef(mode), [shown, setShown] = useState(''), [bad, setBad] = useState(false); useEffect(() => { now.current = mode; }, [mode]);
  useEffect(() => () => { worker.current?.terminate(); worker.current = null; }, []);
  useEffect(() => {
    setBad(false); const d = DEMOS[id], end = tickOf(d.end), w = (worker.current ??= new Worker(new URL('../../sim/worker.ts', import.meta.url), { type: 'module' })), run = --runs, r: Recording = newRecording(run, d.blueprint, d.scenario), say = (m: ToWorker) => w.postMessage(m); let live = true;
    const broken = () => { if (!live) return; setBad(true); worker.current?.terminate(); worker.current = null; };
    w.onerror = broken; w.onmessage = (e: MessageEvent<FromWorker>) => {
      const m = e.data; if (!live || m.t === 'saved' || m.run !== run) return; if (m.t === 'error') return broken();
      for (const b of m.bodies) r.bodies[b.slot] = b;
      r.frames.push(...m.frames); r.events.push(...m.events); r.notes.push(...m.notes); r.aims.push(...m.aims); r.shots.push(...m.shots); r.wounds!.push(...m.wounds); r.moods!.push(...m.moods); r.commands.push(...m.commands); r.result = m.result;
      if (!m.ended && m.tick < end) return; r.ended = true; look(id, now.current); useGame.setState({ rec: r, phase: 'review', sel: null }); start(id, now.current); setShown(id);
    };
    say({ t: 'start', run, blueprint: d.blueprint, scenario: d.scenario, options: d.options }); say({ t: 'advance', run, to: end }); return () => { live = false; };
  }, [id]);
  return { shown, bad };
}
function Progress() { useTick(); const r = useGame.getState().rec, p = r ? (player.cursor - SETTLE) / Math.max(1, headTick(r) - SETTLE) : 0; return <div className="g-line" aria-hidden><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, p))})` }} /></div>; }

function Picture({ id, name }: { id: string; name: string }) {
  const [mode, setMode] = useState<Mode>('still'), { shown, bad } = useDemo(id, mode), { playing, rec, sel } = usePick('playing', 'rec', 'sel');
  useEffect(() => { if (sel) useGame.setState({ sel: null }); }, [sel]); // a press on the picture picks nothing here
  // plays again after a rest, unless motion is unwelcome or the player paused it
  useEffect(() => { if (mode !== 'play' || playing || !rec || player.cursor < headTick(rec) - 1 || calm()) return; const t = setTimeout(() => start(id, 'play'), REST); return () => clearTimeout(t); }, [mode, playing, rec, id]);
  const go = (m: Mode) => { setMode(m); if (shown === id) { look(id, m); reset(); start(id, m); } }, over = () => !!rec && player.cursor >= headTick(rec) - 1;
  return (
    <section className="g-view" aria-label={`${name} in the yard`}>
      {(!shown || bad) && <div className="g-cover" role="status">{bad ? 'This demo could not run here. The page below still tells you everything.' : 'Setting it up'}</div>}
      <div className="g-tools">
        <Seg label="What the picture shows" value={mode} of={[['still', 'Up close'], ['play', <><Icon key="i" n="play" size={18} />See it work</>]]} go={go} />
        {mode === 'play' && <><B n={playing ? 'pause' : 'play'} label={playing ? 'Pause' : 'Play'} go={() => (playing ? useGame.setState({ playing: false }) : over() ? start(id, 'play') : useGame.setState({ playing: true }))} /><B n="turn" label="From the start" go={() => start(id, 'play')} /></>}
        <B n="home" label="Reset the view" k="yard" go={reset} />
      </div>
      {mode === 'play' && <Progress />}
    </section>
  );
}

export default function FieldGuide() {
  const id = entryOf(useGame(g => g.guide)).id, e = entryOf(id), at = ENTRIES.indexOf(e), g = GROUPS[e.group as Group], foe = e.group === 'raiders' || e.group === 'siege', [list, setList] = useState(false), page = useRef<HTMLElement>(null), title = useRef<HTMLHeadingElement>(null), nav = useRef<HTMLElement>(null), touch = coarse(), own = useGame(q => q.own), say = (t: string) => words(t, touch, own);
  const by = (n: number) => ENTRIES[(at + n + ENTRIES.length) % ENTRIES.length], go = (to: string) => { openGuide(to); setList(false); };
  useEffect(() => { page.current?.scrollTo(0, 0); title.current?.focus({ preventScroll: true }); }, [id]);
  useEffect(() => { const n = nav.current, b = n?.querySelector<HTMLElement>('[aria-current]'); if (n && b && (b.offsetTop < n.scrollTop + 40 || b.offsetTop + b.offsetHeight > n.scrollTop + n.clientHeight)) n.scrollTop = b.offsetTop - n.clientHeight / 2; }, [id, list]);
  useEffect(() => { // heard before the yard's own keys
    const key = (k: KeyboardEvent) => {
      const el = k.target as HTMLElement, g = useGame.getState(); if (k.metaKey || k.ctrlKey || k.altKey || g.dialog || typing(el) || (k.key !== 'Escape' && el.matches('input, [role=slider]'))) return; const id = meaning(k, 'build', g.own, g.single), did = k.key === 'ArrowRight' ? () => go(by(1).id) : k.key === 'ArrowLeft' ? () => go(by(-1).id) : k.key === 'Escape' ? () => (list ? setList(false) : closeGuide()) : id === 'yard' ? reset : id === 'focus' ? () => {} : null;
      if (!did) return; k.stopPropagation(); if (k.key.startsWith('Arrow')) k.preventDefault(); did();
    };
    window.addEventListener('keydown', key, true); return () => window.removeEventListener('keydown', key, true);
  });
  return (
    <div className="guide">
      <header className="g-top"><B n="back" label="Close the field guide" go={closeGuide} /><h1>Field guide</h1>
        <div className="g-turn"><B n="menu" label="All pages" text="All pages" on={list} go={() => setList(!list)} className="g-all" /><B n="back" label={`Previous page: ${by(-1).name}`} k="Left arrow" go={() => go(by(-1).id)} /><span className="num" aria-hidden>{at + 1} / {ENTRIES.length}</span><B n="next" label={`Next page: ${by(1).name}`} k="Right arrow" go={() => go(by(1).id)} /></div>
      </header>
      <nav ref={nav} className="g-list scroll" data-open={list} aria-label="Pages">
        {(Object.keys(GROUPS) as Group[]).map(k => <section key={k}><h2>{GROUPS[k].name}</h2><ul>{ENTRIES.filter(x => x.group === k).map(x => <li key={x.id}><button type="button" aria-current={x.id === id ? 'page' : undefined} onClick={() => go(x.id)}><Icon n={x.icon} size={24} />{x.name}</button></li>)}</ul></section>)}
      </nav>
      {list && <button type="button" className="g-shade" aria-label="Close the list" onClick={() => setList(false)} />}
      <Picture id={id} name={e.name} />
      <article ref={page} className="g-page scroll" aria-labelledby="g-name" tabIndex={-1}>
        <header><Icon n={e.icon} size={46} /><div><p>{g.name}</p><h2 id="g-name" ref={title} tabIndex={-1}>{e.name}</h2></div></header>
        <p className="g-lead">{say(e.what)}</p>
        {e.uses && <div className="g-uses"><p data-often={!/once/i.test(e.uses.label)}><b>{e.uses.label}</b>{e.uses.note}</p><p data-safe={e.uses.safe}><b>{e.uses.safe ? 'Safe for your people' : 'Can hurt your people'}</b>{e.uses.own}</p></div>}
        <dl className="g-facts">{e.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <h3>How it works</h3>{e.how.map(t => <p key={t}>{say(t)}</p>)}
        <h3>{g.heads[0]}</h3><ol>{e.steps.map(t => <li key={t}>{say(t)}</li>)}</ol>
        <div className="g-two"><section data-bad={foe || undefined}><h3>{g.heads[1]}</h3><ul>{e.good.map(t => <li key={t}>{say(t)}</li>)}</ul></section><section data-bad={!foe || undefined}><h3>{g.heads[2]}</h3><ul>{e.bad.map(t => <li key={t}>{say(t)}</li>)}</ul></section></div>
        <aside className="g-know"><h3>Did you know?</h3><p>{e.know.text}</p><a href={e.know.url} target="_blank" rel="noopener noreferrer">Source: {e.know.source}</a></aside>
        {e.also && <nav className="g-also" aria-label="Related pages"><h3>See also</h3><div>{e.also.map(entryOf).map(x => <button type="button" key={x.id} onClick={() => go(x.id)}><Icon n={x.icon} size={20} />{x.name}</button>)}</div></nav>}
      </article>
    </div>
  );
}
