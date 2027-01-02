'use client';
// The review, first the part that helps next time: a few things to change, the yard with the trouble marked on it, and the battle as a picture.
import { WaveCredits } from './WaveCredits.tsx';
import { useMemo, type ReactNode } from 'react';
import { ABBEY, carts, chapter } from '../../sim/campaign.ts';
import { fellShort } from '../../sim/goals.ts';
import { scoreKey } from '../../sim/armies.ts';
import { timeOf } from '../../sim/tune.ts';
import { jump, saveFilm, playReel } from '../actions.ts';
import { debrief, type Lesson } from '../debrief.ts';
import { entryOf } from '../guide/entries.ts';
import { takerOf } from '../guide/faces.ts';
import { canRead, openGuide } from '../guide/open.tsx';
import { namesIn } from '../names.ts';
import { ammoSpentAt, type Recording } from '../recording.ts';
import { guidePicture } from '../portraits.ts';
import { canFilm } from '../share.ts';
import { clockAt, modeOf } from '../store.ts';
import { clock, firsts, starsOf, type Step } from '../story.ts';
import { trapRead, type TrapRun } from '../trapRead.ts';
import { Budget } from './Build.tsx';
import { Bars, Columns, No, Trend, Yard } from './Charts.tsx';
import { B, Meter, usePick } from './bits.tsx';
import { Icon, Star, UnitIcon } from './icons.tsx';
import { Versus } from './Lab.tsx';
import { EV, toneOf } from './Run.tsx';

export const when = (tick: number) => { const t = clockAt(tick); return t < 0 ? 'start' : t >= 180 ? clock(t) : t.toFixed(1); };
const StepRow = ({ s, lead, r, no, icon, tone }: { r: Recording; s: Step; lead?: string; no?: number; icon?: string; tone?: string }) => <button type="button" className="step" onClick={() => jump(s)}>{no ? <No>{no}</No> : <Icon n={icon ?? EV[s.icon] ?? 'dot'} size={20} className={tone ?? toneOf({ type: s.icon })} />}<span>{lead && <small>{lead}</small>}{namesIn(s.text, r, true)}</span><i className="num">{when(s.tick)}</i></button>;

/** Drawn on the woodcut sheet. Everything else has a painted picture. */
const CUT = new Set(['broken', 'fasten', 'fire', 'coin', 'bell', 'target']);
function Advice({ l, no }: { l: Lesson; no: number }) {
  const read = l.page && canRead(), go = l.at ? () => jump(l.at!) : read ? () => openGuide(l.page) : null, words = <><No>{no}</No>{CUT.has(l.icon) ? <Icon n={l.icon} size={38} /> : <UnitIcon n={l.icon} size={38} />}<span><b>{l.head}</b><small>{l.text}</small></span></>;
  return <li>{go ? <button type="button" className="lesson" data-go={l.at ? 'moment' : 'page'} onClick={go}>{words}<em><Icon n={l.at ? 'eye' : 'book'} size={20} />{l.at ? 'Show' : 'How'}</em></button> : <div className="lesson">{words}</div>}</li>;
}
const Stat = ({ name, n, of }: { name: string; n: number; of: number }) => <div><dt>{name}</dt><dd><b className="num">{n}</b> <span>of {of}</span></dd><Meter v={of ? n / of : 0} tone="" label={name} /></div>;
/** The films of this siege, out of the way of the advice. */
function Films({ collapse }: { collapse: boolean }) {
  const { cinema, filming, set } = usePick('cinema', 'filming', 'set'), can = canFilm();
  return <section className="films"><h3>Watch it again</h3><div>
    <span><button type="button" className="btn" disabled={filming} onClick={() => playReel()}><Icon n="film" size={18} /> Highlights</button>{can && <B n="lower" label="Save the highlights as a video" disabled={filming} go={() => playReel(true)} />}</span>
    {collapse && <span><button type="button" className="btn" aria-pressed={cinema} onClick={() => set({ cinema: !cinema })}><Icon n="broken" size={18} /> Collapse</button>{can && <B n="lower" label="Save the collapse as a video" disabled={filming} go={saveFilm} />}</span>}
  </div></section>;
}

/** What to change, where it went wrong, and how much was left. The children are what only some kinds of siege have. */
export function NextTime({ r, children }: { r: Recording; children?: ReactNode }) {
  const { sid, sv, log } = usePick('sid', 'sv', 'log'), m = modeOf(sid), won = !!r.result?.won, d = debrief(r), t = d.totals, wave = m === 'survival' ? log.find(x => x.n === r.n)?.wave : undefined, h = wave ? sv?.history[wave - 1] : undefined, taker = takerOf(r), risen = won ? r.events.findLast(e => e.raised)?.observed : undefined;
  const stars = m === 'challenge' && !r.scenario.convoy ? <ul className="wants">{starsOf(r).map((x, i) => <li key={i} data-got={x.got}><Star on={x.got} size={18} /> {x.text}</li>)}</ul> : null, broke = useMemo(() => !!firsts(r).broke, [r]);
  const road = r.scenario.convoy && r.result ? <p className={won ? 'good' : 'dim'}>{carts(r.scenario, timeOf(r.result.tick)).cleared} of {r.scenario.convoy} carts made it through. {won ? (sid === ABBEY ? 'The monks have joined you.' : chapter(sid) === 4 ? 'The Thornwild lies ahead.' : 'The next stretch of road is open.') : 'Rebuild to try this crossing again.'}</p> : null;
  return <>
    {won && stars}
    {won && road}
    {h?.won && (sv && sv.history.at(-1) === h && (sv.lastReset?.count || sv.ammoSpent)
      ? <WaveCredits sv={sv} earned={h.earned}/>
      : <p className="earned"><Icon n="coin" size={18} /><b className="num">+{h.earned}</b> credits earned</p>)}
    {risen && <p className="earned"><Icon n="star" size={18} /> {risen}</p>}
    {d.lessons.length > 0 ? <ol className="lessons">{d.lessons.map((l, i) => <Advice key={l.key} l={l} no={i + 1} />)}</ol> : r.result && <p>{won ? 'Nothing to change. The castle did its work.' : 'Nothing stands out. Look at the battle to see how it went.'}</p>}
    {!won && road}
    <dl className="stats"><Stat name="Raiders stopped" n={t.raid.down + t.raid.fled} of={t.raid.all} />{t.home.all > 0 && <Stat name="People lost" n={t.home.down} of={t.home.all} />}{t.castle.all > 0 && <Stat name="Pieces down" n={t.castle.gone} of={t.castle.all} />}</dl>
    <Yard r={r} p={d.plan} lessons={d.lessons} />
    {!won && stars && <section><h3>Stars</h3>{stars}</section>}
    {m === 'challenge' && <Budget s={r.scenario} bp={r.blueprint} />}
    {m === 'simulator' && <Versus />}
    {children}
    {taker && canRead() && !d.lessons.some(l => l.page === taker) && <button type="button" className="btn" onClick={() => openGuide(taker)}><img className="face" src={guidePicture(taker) ?? undefined} alt="" width={26} height={26} /> How to stop the {entryOf(taker).name.toLowerCase()}</button>}
    <Films collapse={broke} />
  </>;
}

const many = (n: number, one: string) => `${n} ${n === 1 ? one : one + 's'}`;
/** What each trap did: the ones that came down too soon first, then the ones that worked, the best of them on top. */
function Traps({ r, runs }: { r: Recording; runs: TrapRun[] }) {
  const early = runs.filter(t => t.state === 'early'), off = runs.filter(t => t.state === 'off').sort((a, b) => b.downed + b.wrecked - a.downed - a.wrecked || b.hurt - a.hurt), idle = runs.length - early.length - off.length, top = off.slice(0, 5); if (!runs.length) return null;
  const did = (t: TrapRun) => [t.wrecked && `wrecked ${many(t.wrecked, 'engine')}`, t.downed && `stopped ${many(t.downed, 'raider')}`, !t.downed && t.hurt && `hurt ${many(t.hurt, 'raider')}`].filter(Boolean).join(' and ') || 'hit nobody', at = (t: TrapRun, text: string): Step => ({ tick: t.at!.tick, id: t.at!.id, pos: t.at!.pos, text, icon: t.at!.type });
  return <><h3>Your traps</h3>
    {early.length + off.length > 0 && <ol className="traps chain">{early.map(t => <li key={t.key}><StepRow r={r} s={at(t, `${t.at!.observed}${t.at!.inferred ? `. ${t.at!.inferred.replace(/ \(.*\)$/, '')}` : ''}`)} lead={`${t.name} came down too soon`} icon="warn" tone="bad" /></li>)}
      {top.map(t => <li key={t.key}><StepRow r={r} s={at(t, `${t.name} ${did(t)}`)} lead="Went off as planned" icon="check" tone="good" /></li>)}</ol>}
    {off.length > top.length && <p className="dim">{many(off.length - top.length, 'more trap')} went off.</p>}
    {idle > 0 && <p className="dim">{idle === runs.length ? (idle === 1 ? 'Your trap was' : `None of your ${idle} traps were`) : idle === 1 ? '1 trap was' : `${idle} traps were`} {idle === runs.length && idle > 1 ? '' : 'never '}set off.</p>}
  </>;
}

/** The siege as a picture: how many stood, what stopped the raiders and what hurt you. */
export function BattleView({ r }: { r: Recording }) {
  const { sid } = usePick('sid'), won = !!r.result?.won, d = debrief(r), first = useMemo(() => firsts(r), [r]), traps = trapRead(r).runs, ammo = modeOf(sid) === 'survival' && r.scenario.supply && r.result ? r.ammoSpent ?? ammoSpentAt(r, r.result.tick) : 0, marks = d.battle.marks;
  return <>
    {d.battle.late && <p className="dim">The last part of a long siege.</p>}
    <Trend r={r} b={d.battle} />
    <Traps r={r} runs={traps} />
    {marks.length > 0 ? <><h3>{fellShort(r.result?.reason) ? 'What was missing' : 'How it was lost'}</h3><ol className="chain">{marks.map(m => <li key={m.no}><StepRow r={r} s={m.step} no={m.no} /></li>)}</ol></>
      : (first.other || traps.some(t => t.at)) && <><h3>{traps.some(t => t.at) ? 'What else broke' : 'What broke'}</h3>{first.other ? <ol className="chain"><li><StepRow r={r} s={first.other} lead="Broke first" /></li></ol> : <p className="dim">Nothing.</p>}</>}
    <h3>Raiders stopped by</h3><Bars rows={d.stoppers} side="home" none="Nobody carried a weapon, and no trap was set." />
    <h3>Your people lost to</h3><Bars rows={d.hurters} side="raid" none="Nothing. Nobody was lost and nothing was broken." />
    {ammo > 0 && <p className="dim" title="Credits paid for new ammo packs this wave. Unused rounds carry over.">New ammo cost {ammo} {ammo === 1 ? 'credit' : 'credits'}.</p>}
  </>;
}

/** Wave by wave in a survival siege, and how long each Long Siege was held. */
export function Progress({ r }: { r: Recording }) {
  const { sid, sv, log, bests } = usePick('sid', 'sv', 'log', 'bests'), m = modeOf(sid);
  if (m === 'survival' && sv?.history.length) {
    const past = sv.history, here = log.find(x => x.n === r.n)?.wave ?? past.length, of = (n: (h: typeof past[number]) => number | null, what: string) => past.slice(-24).map(h => { const v = n(h); return { key: h.wave, label: `${h.wave}`, n: v, now: h.wave === here, title: `Wave ${h.wave}: ${v ?? 'unknown'} ${what}` }; }), best = bests[scoreKey(sv.difficulty, sv.army, sv.merciless, sv.map)]?.wave, held = past.filter(h => h.won).length;
    return <section className="progress"><h3>Wave by wave</h3><Columns of={of(h => h.fell ?? null, 'of your people lost')} side="home" label="People lost" /><Columns of={of(h => h.lost, 'pieces lost')} side="plain" label="Castle pieces lost" />
      <p className="dim">You held {held} {held === 1 ? 'wave' : 'waves'}.{best !== undefined && best > held ? ` Your best is ${best}.` : best === held && held ? ' That is your best.' : ''}</p></section>;
  }
  const last = log.slice(-12); if (last.length < 2) return null; const won = last.filter(x => x.won).length;
  return <section className="progress"><h3>Siege by siege</h3><Columns of={last.map(x => ({ key: x.n, label: x.won ? '★' : `${x.n}`, n: x.seconds, now: x.n === r.n, title: `Run ${x.n}: ${x.won ? 'held' : 'lost'} after ${clock(x.seconds)}, ${x.cost} credits` }))} side="plain" label="Seconds the bell stood" /><p className="dim">{won ? `You held ${won} of the last ${last.length}. A star marks each.` : `Not held yet in ${last.length} runs.`}</p></section>;
}
