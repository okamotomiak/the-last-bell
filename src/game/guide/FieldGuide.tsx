'use client';
// The field guide: a front page with pictures, a list that can be searched, a chart of what beats what, and a page about
// everything in the game with a small real siege that shows it at work. Finding pages is in find.ts.
// The words are in entries.ts, the sieges in demos.ts. The picture is the same 3D view the game uses.
import { useEffect, useMemo, useRef, useState } from 'react';
import { SETTLE, tickOf } from '../../sim/tune.ts';
import type { FromWorker, ToWorker } from '../../sim/worker.ts';
import { headTick, newRecording, type Recording } from '../recording.ts';
import { coarse, player, useGame } from '../store.ts';
import { calm } from '../view/live.ts';
import { meaning, typing } from '../keys.ts';
import { B, Seg, usePick, useTick } from '../ui/bits.tsx';
import { Icon } from '../ui/icons.tsx';
import { DEMOS } from './demos.ts';
import { ENTRIES, GROUPS, entryOf, words, type Entry, type Group } from './entries.ts';
import { ANSWERS, FOES, PAGES, POWER, SHELVES, TAGS, mark, search, setOf, tagged, type Tag } from './find.ts';
import { closeup } from '../view/closeup.ts';
import { MODELS, modelOf, modelView } from './models.ts';
import { cost } from '../../sim/model.ts';
import { EXAMPLES } from '../mechanismPlans.ts';
import { guidePicture } from '../portraits.ts';
import { COMMANDER, TOPICS, topicOf, topicPortrait, type Plan, type Topic } from './commander.ts';
import { CommanderPage, useRaidPlan } from './Commander.tsx';
import { PowerCard, PowerPage } from './Power.tsx';
import { powerOf } from './power.ts';
import { benchShut, closeGuide, now, openGuide, tryExample, view } from './open.tsx';

type Mode = 'still' | 'model' | 'play';
/** A second after the end, so the last thing that happened can be seen. */
const REST = 1300;
let runs = 0;

const jump = (tick: number, playing: boolean) => { player.cursor = tick; player.jumped++; useGame.setState({ playing, speed: 1 }); };
const reset = () => useGame.setState(g => ({ home: g.home + 1 }));
const start = (id: string, mode: Mode) => (mode === 'model' ? jump(SETTLE, !calm()) : jump(mode === 'play' ? SETTLE - 20 : tickOf(DEMOS[id].near?.[2] ?? 0), mode === 'play'));
/** Where the camera stands for each view. */
const look = (id: string, mode: Mode) => { const d = DEMOS[id], m = mode === 'model' ? modelView(id) : null; [view.eye, view.at] = m ? [m.eye, m.at] : (mode === 'still' && d.near) || [d.eye, d.at]; view.model = closeup.on = !!m; };
/** What is in the picture: the demo of a page, or its model. */
const key = (id: string, mode: Mode) => (mode === 'model' ? `${id} model` : id);
/** Puts a recording in the picture, with the camera where this view begins. */
const present = (id: string, mode: Mode, rec: Recording) => { look(id, mode); useGame.setState({ rec, phase: 'review', sel: null }); start(id, mode); };

/** Shows the model of a page, or runs its demo from start to end in a worker and shows it when it is complete. Returns what is in the picture. */
function useDemo(id: string, mode: Mode) {
  const worker = useRef<Worker | null>(null), now = useRef(mode), ran = useRef<{ id: string; rec: Recording } | null>(null), [shown, setShown] = useState(''), [bad, setBad] = useState(false), model = mode === 'model'; useEffect(() => { now.current = mode; }, [mode]);
  useEffect(() => () => { worker.current?.terminate(); worker.current = null; view.model = closeup.on = false; }, []);
  useEffect(() => {
    setBad(false); if (model) { present(id, 'model', modelOf(id)); reset(); setShown(key(id, 'model')); return; }
    if (ran.current?.id === id) { present(id, now.current, ran.current.rec); setShown(id); return; }
    const d = DEMOS[id], end = tickOf(d.end), w = (worker.current ??= new Worker(new URL('../../sim/worker.ts', import.meta.url), { type: 'module' })), run = --runs, r: Recording = newRecording(run, d.blueprint, d.scenario), say = (m: ToWorker) => w.postMessage(m); let live = true;
    const broken = () => { if (!live) return; setBad(true); worker.current?.terminate(); worker.current = null; };
    w.onerror = broken; w.onmessage = (e: MessageEvent<FromWorker>) => {
      const m = e.data; if (!live || m.t === 'saved' || m.run !== run) return; if (m.t === 'error') return broken();
      for (const b of m.bodies) r.bodies[b.slot] = b;
      r.frames.push(...m.frames); r.events.push(...m.events); r.notes.push(...m.notes); r.aims.push(...m.aims); r.shots.push(...m.shots); r.wounds!.push(...m.wounds); r.moods!.push(...m.moods); r.winds?.push(...m.winds); r.commands.push(...m.commands); r.result = m.result;
      if (!m.ended && m.tick < end) return; r.ended = true; ran.current = { id, rec: r }; present(id, now.current, r); setShown(id);
    };
    say({ t: 'start', run, blueprint: d.blueprint, scenario: d.scenario, options: d.options }); say({ t: 'advance', run, to: end }); return () => { live = false; };
  }, [id, model]);
  return { shown, bad };
}
function Progress() { useTick(); const r = useGame.getState().rec, p = r ? (player.cursor - SETTLE) / Math.max(1, headTick(r) - SETTLE) : 0; return <div className="g-line" aria-hidden><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, p))})` }} /></div>; }

function Picture({ id, name }: { id: string; name: string }) {
  const [want, setMode] = useState<Mode>('still'), has = MODELS.has(id), mode = want === 'model' && !has ? 'still' : want, { shown, bad } = useDemo(id, mode), { playing, rec, sel } = usePick('playing', 'rec', 'sel');
  useEffect(() => { if (sel) useGame.setState({ sel: null }); }, [sel]); // a press on the picture picks nothing here
  // plays again after a rest, unless motion is unwelcome or the player paused it
  useEffect(() => { if (mode !== 'play' || playing || !rec || player.cursor < headTick(rec) - 1 || calm()) return; const t = setTimeout(() => start(id, 'play'), REST); return () => clearTimeout(t); }, [mode, playing, rec, id]);
  useEffect(() => { if (mode !== 'model' || playing || !rec || player.cursor < headTick(rec) - 1 || calm()) return; start(id, 'model'); }, [mode, playing, rec, id]);
  const go = (m: Mode) => { setMode(m); if (shown === key(id, m)) { look(id, m); reset(); start(id, m); } }, over = () => !!rec && player.cursor >= headTick(rec) - 1;
  return (
    <section className="g-view" aria-label={`${name} in the yard`}>
      {(!shown || bad) && <div className="g-cover" role="status">{bad ? 'This demo could not run here. The page below still tells you everything.' : 'Setting it up'}</div>}
      <div className="g-tools">
        <Seg label="What the picture shows" value={mode} of={[['still', 'Up close'], ...(has ? [['model', 'Full model'] as const] : []), ['play', <><Icon key="i" n="play" size={18} />See it work</>]]} go={go} />
        {mode === 'play' && <><B n={playing ? 'pause' : 'play'} label={playing ? 'Pause' : 'Play'} go={() => (playing ? useGame.setState({ playing: false }) : over() ? start(id, 'play') : useGame.setState({ playing: true }))} /><B n="turn" label="From the start" go={() => start(id, 'play')} /></>}
        <B n="fit" label="Reset the view" k="yard" go={reset} />
      </div>
      {mode === 'play' && <Progress />}
      {mode === 'model' && <p className="g-hint">{coarse() ? 'Drag to turn it. Use two fingers to come closer or move it.' : 'Drag to turn it, scroll to come closer, right-drag to move it.'}</p>}
    </section>
  );
}


/** The picture of a page, or its icon while there is none. */
function Face({ e, size, plan }: { e: Entry | Topic; size: number; plan?: Plan }) { if ('face' in e) return <img className="g-face" src={plan ? topicPortrait(e, plan) : e.face} alt="" width={size} height={size} loading="lazy" />; const src = guidePicture(e.id); return src ? <img className="g-face" src={src} alt="" width={size} height={size} loading="lazy" /> : <Icon n={e.icon} size={size} />; }
const CHART = 'chart', isPage = (id: string) => ENTRIES.some(e => e.id === id), nameOf = (id: string) => (id === CHART ? 'What beats what' : id === POWER.id ? POWER.name : topicOf(id)?.name ?? (isPage(id) ? entryOf(id).name : 'Front page'));
type Go = (to: string, spot?: string) => void;
const HAS = { example: 'g-example', stop: 'g-stop', how: 'g-how', steps: 'g-steps', good: 'g-good', bad: 'g-bad', power: 'g-power', also: 'g-also' } as const;

function Tags({ tag, set }: { tag: Tag | null; set: (t: Tag | null) => void }) {
  return <div className="g-tags" role="group" aria-label="Show only some raiders">{(Object.keys(TAGS) as Tag[]).map(t => <button type="button" key={t} aria-pressed={tag === t} onClick={() => set(tag === t ? null : t)}>{TAGS[t].name}</button>)}</div>;
}
/** The front page: who is coming, then a card for every page. */
function Front({ go, tag, setTag, plan }: { go: Go; plan: Plan; tag: Tag | null; setTag: (t: Tag | null) => void }) {
  const f = now.faces, head = useRef<HTMLHeadingElement>(null); useEffect(() => { head.current?.focus({ preventScroll: true }); }, []);
  const card = (e: Entry, note?: string) => <li key={e.id}><button type="button" className="g-card" data-page={e.id} onClick={() => go(e.id, note ? 'stop' : undefined)}><Face e={e} size={72} /><b>{e.name}</b>{note && <small>{note}</small>}</button></li>;
  return (
    <article className="g-page g-wide scroll" aria-labelledby="g-name" tabIndex={-1}>
      <h2 id="g-name" ref={head} tabIndex={-1} className="sr-only">Front page</h2>
      {f && <section className="g-now"><h3>{f.title}</h3><p>Open one to see how to stop it.</p><ul className="g-cards">{f.ids.map(id => card(entryOf(id), id === f.taker ? 'Took the bell' : 'How to stop it'))}</ul></section>}
      <button type="button" className="g-tochart" onClick={() => go(CHART)}><Icon n="shield" size={30} /><span><b>What beats what</b>Every raider against everything you can build, on one page</span></button>
      <button type="button" className="g-tochart" onClick={() => go(POWER.id)}><Icon n="research" size={30} /><span><b>{POWER.name}</b>{POWER.line}</span></button>
      <section id="g-shelf-commander"><h3>{COMMANDER}</h3><p>Who leads the raiders, what they know of your castle, and whom they would send.</p><ul className="g-cards">{TOPICS.map(t => <li key={t.id}><button type="button" className="g-card" data-page={t.id} onClick={() => go(t.id)}><Face e={t} plan={plan} size={72} /><b>{t.name}</b></button></li>)}</ul></section>
      {SHELVES.map(s => <section key={s.group} id={`g-shelf-${s.group}`}><h3>{s.name} <small>{s.count}</small></h3>{s.group === 'raiders' && <Tags tag={tag} set={setTag} />}
        {s.sets.map((x, i) => { const list = x.pages.filter(e => s.group !== 'raiders' || tagged(e.id, tag)); return list.length > 0 && <div key={i}>{x.name && <h4>{x.name}</h4>}<ul className="g-cards">{list.map(e => card(e))}</ul></div>; })}</section>)}
    </article>
  );
}
/** Raiders down the side, defences across the top. A square opens the raider's page where it says how to stop it. */
function Chart({ go, tag, setTag }: { go: Go; tag: Tag | null; setTag: (t: Tag | null) => void }) {
  const head = useRef<HTMLHeadingElement>(null); useEffect(() => { head.current?.focus({ preventScroll: true }); }, []);
  const tops = Object.keys(ANSWERS).map(entryOf), rows = FOES.filter(e => tagged(e.id, tag));
  return (
    <article className="g-page g-wide g-chartpage scroll" aria-labelledby="g-name" tabIndex={-1}>
      <h2 id="g-name" ref={head} tabIndex={-1}>What beats what</h2>
      <p className="g-key"><span><i data-mark="stops" aria-hidden /> Works well</span><span><i data-mark="wasted" aria-hidden /> Wasted, or in danger</span><span>Empty: neither. Press a square to read why.</span></p>
      <Tags tag={tag} set={setTag} />
      <div className="g-table scroll" tabIndex={0} role="region" aria-label="Matchups, scroll horizontally for more units"><table><thead><tr><th scope="col"><span>Raider</span> <span className="g-across" aria-hidden>↔</span></th>{tops.map(e => <th scope="col" key={e.id}><button type="button" onClick={() => go(e.id)}><Face e={e} size={40} /><span>{e.name}</span></button></th>)}</tr></thead>
        <tbody>{rows.map(r => <tr key={r.id}><th scope="row"><button type="button" onClick={() => go(r.id, 'stop')}><Face e={r} size={34} /><span>{r.name}</span></button></th>{tops.map(a => { const m = mark(r.id, a.id); return <td key={a.id}>{m && <button type="button" data-mark={m} aria-label={`${a.name} against ${r.name}: ${m === 'stops' ? 'works well' : 'wasted, or in danger'}`} title={`${a.name} against ${r.name}`} onClick={() => go(r.id, m === 'stops' ? 'stop' : 'good')} />}</td>; })}</tr>)}</tbody></table></div>
    </article>
  );
}
/** The example trap of a page about the Trap designer: the same one the picture shows. */
function Example({ id }: { id: string }) {
  const { plan, hint, opponent } = EXAMPLES[id], shut = benchShut(), open = (build?: boolean) => tryExample({ plan: structuredClone(plan), opponent, build });
  return <section className="g-example" id="g-example"><h3>Example: {plan.name}</h3><p>{hint}</p>
    <div><button type="button" onClick={() => open()} disabled={!!shut}><b>Open it</b>See every part, change it and test it</button><button type="button" onClick={() => open(true)} disabled={!!shut}><b>Build it step by step</b>Start empty, one part at a time</button></div>
    <small>{shut ?? `${plan.pieces.length} parts, ${cost(plan)} credits. Opens in the Trap designer. Your yard is not changed.`}</small></section>;
}
/** The words about one thing. For raiders, how to stop them comes first. */
function Words({ e, go, spot }: { e: Entry; go: Go; spot: { current: string | undefined } }) {
  const id = e.id, g = GROUPS[e.group as Group], foe = e.group === 'raiders' || e.group === 'siege', touch = coarse(), own = useGame(q => q.own), say = (t: string) => words(t, touch, own), page = useRef<HTMLElement>(null), title = useRef<HTMLHeadingElement>(null);
  const jumpTo = (to: string, soft = true) => page.current?.querySelector(`#${to}`)?.scrollIntoView({ block: 'start', behavior: soft && !calm() ? 'smooth' : 'auto' });
  useEffect(() => { page.current?.scrollTo(0, 0); title.current?.focus({ preventScroll: true }); const to = spot.current as keyof typeof HAS | undefined; spot.current = undefined; if (to && !(to === 'stop' && foe)) jumpTo(HAS[to], false); }, [id]); // eslint-disable-line
  const parts: [string, string][] = [...(foe ? [[HAS.stop, g.heads[2]] as [string, string]] : []), ...(EXAMPLES[id] ? [[HAS.example, 'Example trap'] as [string, string]] : []), [HAS.how, 'How it works'], [HAS.steps, g.heads[0]], [HAS.good, g.heads[1]], ...(foe ? [] : [[HAS.bad, g.heads[2]] as [string, string]]), ...(powerOf(id) ? [[HAS.power, 'Power score'] as [string, string]] : []), ...(e.also ? [[HAS.also, 'See also'] as [string, string]] : [])];
  return (
    <article ref={page} className="g-page scroll" aria-labelledby="g-name" tabIndex={-1}>
      <header><Face e={e} size={64} /><div><p>{setOf(id) ?? g.name}</p><h2 id="g-name" ref={title} tabIndex={-1}>{e.name}</h2></div></header>
      <p className="g-lead">{say(e.what)}</p>
      <nav className="g-jump" aria-label="On this page">{parts.map(([to, name]) => <button type="button" key={to} onClick={() => jumpTo(to)}>{name}</button>)}</nav>
      {EXAMPLES[id] && <Example id={id} />}
      {foe && <section className="g-answer" id={HAS.stop}><h3>{g.heads[2]}</h3><ul>{e.bad.map(t => <li key={t}>{say(t)}</li>)}</ul></section>}
      {e.uses && <div className="g-uses"><p data-often={!/once/i.test(e.uses.label)}><b>{e.uses.label}</b>{e.uses.note}</p><p data-safe={e.uses.safe}><b>{e.uses.safe ? 'Safe for your people' : 'Can hurt your people'}</b>{e.uses.own}</p></div>}
      <dl className="g-facts">{e.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <h3 id={HAS.how}>How it works</h3>{e.how.map(t => <p key={t}>{say(t)}</p>)}
      <h3 id={HAS.steps}>{g.heads[0]}</h3><ol>{e.steps.map(t => <li key={t}>{say(t)}</li>)}</ol>
      <div className={foe ? 'g-two g-one' : 'g-two'}><section id={HAS.good} data-bad={foe || undefined}><h3>{g.heads[1]}</h3><ul>{e.good.map(t => <li key={t}>{say(t)}</li>)}</ul></section>{!foe && <section id={HAS.bad} data-bad><h3>{g.heads[2]}</h3><ul>{e.bad.map(t => <li key={t}>{say(t)}</li>)}</ul></section>}</div>
      <PowerCard id={id} go={go} />
      <aside className="g-know"><h3>Did you know?</h3><p>{e.know.text}</p><a href={e.know.url} target="_blank" rel="noopener noreferrer">Source: {e.know.source}</a></aside>
      {e.also && <nav className="g-also" id={HAS.also} aria-label="Related pages"><h3>See also</h3><div>{e.also.map(entryOf).map(x => <button type="button" key={x.id} onClick={() => go(x.id)}><Face e={x} size={28} />{x.name}</button>)}</div></nav>}
    </article>
  );
}

export default function FieldGuide() {
  const raid = useRaidPlan();
  const at = useGame(g => g.guide), id = at === 'fasten' ? 'rope' : at, paged = isPage(id), e = paged ? entryOf(id) : null, topic = topicOf(id), row: readonly { id: string; name: string }[] = topic ? TOPICS : PAGES, single = useGame(g => g.single);
  const [list, setList] = useState(false), [typed, setTyped] = useState(''), [tag, setTag] = useState<Tag | null>(null), [open, setOpen] = useState<ReadonlySet<string>>(new Set()), [past, setPast] = useState<string[]>([]);
  const nav = useRef<HTMLElement>(null), box = useRef<HTMLInputElement>(null), spot = useRef<string | undefined>(undefined), hits = useMemo(() => search(typed), [typed]);
  const turns = !!(e ?? topic), n = turns ? row.findIndex(x => x.id === id) : -1, by = (d: number) => row[(n + d + row.length) % row.length];
  const show = (to: string) => { openGuide(to); setList(false); }, go: Go = (to, s) => { if (to === id) return setList(false); spot.current = s; setPast(p => [...p.slice(-49), id]); show(to); }, back = () => { const to = past.at(-1); if (to === undefined) return; setPast(p => p.slice(0, -1)); show(to); };
  /** Opens or closes a group in the list. */
  const turn = (g: string) => setOpen(o => { const x = new Set(o); if (!x.delete(g)) x.add(g); return x; });
  /** To the front page, at one group. */
  const shelf = (g: string) => { go(''); setTimeout(() => document.getElementById(`g-shelf-${g}`)?.scrollIntoView({ block: 'start' }), 30); };
  useEffect(() => { if (topic) setOpen(new Set(['commander'])); if (e) { setOpen(o => (o.has(e.group) && o.size === 1 ? o : new Set([e.group]))); if (!tagged(e.id, tag) && e.group === 'raiders') setTag(null); } }, [id]); // eslint-disable-line
  useEffect(() => { if (typed) return; const n = nav.current, b = n?.querySelector<HTMLElement>('li [aria-current]'); if (n && b && (b.offsetTop < n.scrollTop + 100 || b.offsetTop + b.offsetHeight > n.scrollTop + n.clientHeight)) n.scrollTop = b.offsetTop - n.clientHeight / 2; }, [id, list, open, typed]);
  useEffect(() => { if (typed) nav.current?.scrollTo(0, 0); }, [typed]);
  useEffect(() => { // heard before the yard's own keys
    const pressed = (k: KeyboardEvent) => {
      const el = k.target as HTMLElement, g = useGame.getState(); if (k.metaKey || k.ctrlKey || k.altKey || g.dialog) return;
      if (el === box.current) { if (k.key === 'Escape') { k.stopPropagation(); if (typed) setTyped(''); else el.blur(); } return; }
      if (typing(el) || (k.key !== 'Escape' && el.matches('input, [role=slider]'))) return; const m = meaning(k, 'build', g.own, g.single);
      const did = k.key === 'ArrowRight' && turns ? () => go(by(1).id) : k.key === 'ArrowLeft' && turns ? () => go(by(-1).id) : k.key === 'Backspace' ? back : k.key === '/' && single ? () => { setList(true); setTimeout(() => box.current?.focus()); } : k.key === 'Escape' ? () => (list ? setList(false) : closeGuide()) : m === 'yard' ? reset : m === 'focus' ? () => {} : null;
      if (!did) return; k.stopPropagation(); if (k.key.startsWith('Arrow') || k.key === '/' || k.key === 'Backspace') k.preventDefault(); did();
    };
    window.addEventListener('keydown', pressed, true); return () => window.removeEventListener('keydown', pressed, true);
  });
  const line = (x: Entry | Topic, says?: string) => <li key={x.id}><button type="button" aria-current={x.id === id ? 'page' : undefined} onClick={() => go(x.id)}><Face e={x} plan={raid.p} size={30} /><span>{x.name}{says && <small>{words(says, coarse(), useGame.getState().own)}</small>}</span></button></li>;
  const set = e && setOf(e.id);
  return (
    <div className="guide">
      <header className="g-top"><B n="close" label="Close the field guide" k="Esc" go={closeGuide} />{past.length > 0 && <B n="history" label={`Back to ${nameOf(past.at(-1)!)}`} text="Back" k="Backspace" go={back} className="g-back" />}
        <h1><button type="button" onClick={() => go('')} aria-label="Field guide, front page">Field guide</button></h1>
        <nav className="g-trail" aria-label="Where you are">{e ? <><button type="button" onClick={() => shelf(e.group)}>{GROUPS[e.group as Group].name}</button>{set && <span>{set}</span>}<b aria-current="page">{e.name}</b></> : topic ? <><button type="button" onClick={() => shelf('commander')}>{COMMANDER}</button><b aria-current="page">{topic.name}</b></> : (id === CHART || id === POWER.id) && <b aria-current="page">{nameOf(id)}</b>}</nav>
        <div className="g-turn"><B n="menu" label="All pages" text="Find a page" on={list} go={() => setList(!list)} className="g-all" />{turns && <><B n="back" label={`Previous page: ${by(-1).name}`} text={by(-1).name} k="Left arrow" go={() => go(by(-1).id)} className="g-step" /><B n="next" label={`Next page: ${by(1).name}`} text={by(1).name} k="Right arrow" go={() => go(by(1).id)} className="g-step g-next" /></>}</div>
      </header>
      <nav ref={nav} className="g-list scroll" data-open={list} aria-label="Pages">
        <form role="search" className="g-find" onSubmit={k => { k.preventDefault(); if (hits[0]) { go(hits[0].page.id); setTyped(''); } }}><input ref={box} type="search" value={typed} onChange={k => setTyped(k.target.value)} placeholder={`Search ${PAGES.length + TOPICS.length + 1} pages`} aria-label="Search the field guide" autoComplete="off" enterKeyHint="go" /></form>
        {typed.trim() ? <div className="g-hits"><p role="status">{hits.length ? `${hits.length} ${hits.length === 1 ? 'page' : 'pages'}` : 'Nothing found. Try another word.'}</p><ul>{hits.map(h => line(h.page, h.line))}</ul></div> : <>
          <ul className="g-first"><li><button type="button" aria-current={!turns && id !== CHART && id !== POWER.id ? 'page' : undefined} onClick={() => go('')}><Icon n="home" size={24} /><span>Front page</span></button></li><li><button type="button" aria-current={id === CHART ? 'page' : undefined} onClick={() => go(CHART)}><Icon n="shield" size={24} /><span>What beats what</span></button></li><li><button type="button" aria-current={id === POWER.id ? 'page' : undefined} onClick={() => go(POWER.id)}><Icon n="research" size={24} /><span>{POWER.name}</span></button></li></ul>
          <section><h2><button type="button" aria-expanded={open.has('commander')} onClick={() => turn('commander')}><i aria-hidden /><span>{COMMANDER}</span><small>{TOPICS.length}</small></button></h2>{open.has('commander') && <ul>{TOPICS.map(t => line(t))}</ul>}</section>
          {SHELVES.map(s => { const on = open.has(s.group); return <section key={s.group}><h2><button type="button" aria-expanded={on} onClick={() => turn(s.group)}><i aria-hidden /><span>{s.name}</span><small>{s.count}</small></button></h2>
            {on && <>{s.group === 'raiders' && <Tags tag={tag} set={setTag} />}{s.sets.map((x, i) => { const pages = x.pages.filter(p => s.group !== 'raiders' || tagged(p.id, tag)); return pages.length > 0 && <div key={i}>{x.name && <h3>{x.name}</h3>}<ul>{pages.map(p => line(p))}</ul></div>; })}</>}</section>; })}</>}
      </nav>
      {list && <button type="button" className="g-shade" aria-label="Close the list" onClick={() => setList(false)} />}
      {e ? <><Picture id={e.id} name={e.name} /><Words e={e} go={go} spot={spot} /></> : topic ? <CommanderPage {...raid} id={topic.id} go={go} /> : id === CHART ? <Chart go={go} tag={tag} setTag={setTag} /> : id === POWER.id ? <PowerPage go={go} /> : <Front plan={raid.p} go={go} tag={tag} setTag={setTag} />}
    </div>
  );
}
