'use client';
// The review, run against run: what changed in the castle, what came of it, and how the last few runs went.
import { useMemo, useState, type ReactNode } from 'react';
import { MEASURES, bestOf, changes, compare, entries, part, sameSiege, stoppedBy, valueOf, outOf, type Entry, type Line, type Measure, type Row } from '../attempts.ts';
import { stopper } from '../debrief.ts';
import { fittingPicture } from '../portraits.ts';
import type { Recording } from '../recording.ts';
import { keep, modeOf } from '../store.ts';
import { clock } from '../story.ts';
import { Columns } from './Charts.tsx';
import { Progress } from './Debrief.tsx';
import { B, usePick } from './bits.tsx';
import { Icon, Star, UnitIcon } from './icons.tsx';

const many = (n: number, one: string, more = one + 's') => `${n} ${n === 1 ? one : more}`;
/** What came of a run in a word or two. A yard without a bell to take is neither held nor lost. */
const Outcome = ({ l, bell }: { l: Line; bell: boolean }) => <>{bell && <span>{l.won ? 'held' : 'lost'}</span>}{l.stars > 0 && <span className="stars" role="img" aria-label={many(l.stars, 'star')}>{[1, 2, 3].map(i => <Star key={i} on={i <= l.stars} size={14} />)}</span>}</>;

/** Two bars with their numbers: the other run pale, this one dark. */
function Pair({ a, b, top, side, ofA, ofB }: { a: number; b: number; top: number; side: string; ofA?: number | null; ofB?: number | null }) {
  const apart = ofA !== ofB, bar = (n: number, of: number | null | undefined, now: boolean) => <span className="two-bar" data-now={now}><span className="bed"><i className={side} style={{ width: `${n / top * 100}%` }} /></span><b className="num">{n}{apart && of ? <small> of {of}</small> : null}</b></span>;
  return <span className="pair" data-wide={apart}>{bar(a, ofA, false)}{bar(b, ofB, true)}</span>;
}
const Verdict = ({ x }: { x: Row }) => <em className={x.better === null ? x.say === 'Same' ? 'dim' : '' : x.better ? 'good' : 'bad'}>{x.better !== null && <Icon n={x.better ? 'check' : 'warn'} size={16} />}{x.say}{x.better !== null && <span className="sr-only">, {x.better ? 'better' : 'worse'}</span>}</em>;

function Changed({ a, b, own }: { a: Entry; b: Entry; own: boolean }) {
  const c = useMemo(() => changes(a, b), [a, b]), rules = a.rec && b.rec && a.rec.rules !== b.rec.rules ? b.rec.rules ?? 'Usual rules' : null, [all, setAll] = useState(false); if (!c && !rules) return null;
  const parts = c?.parts ?? [], shown = all ? parts : parts.slice(0, 6), rest = [c?.moved && `${many(c.moved, 'thing')} moved`, own && c?.altered && `${many(c.altered, 'piece')} altered`].filter(Boolean).join(', ');
  return <div className="changed"><h4>{own ? 'What you changed' : 'What was different'}</h4>
    {shown.length > 0 && <ul>{shown.map(x => { const p = part(x.key, Math.abs(x.by)); return <li key={x.key} data-less={x.by < 0}>{p.gear ? <img src={fittingPicture(p.face)} alt="" width={24} height={24} onError={e => { e.currentTarget.style.visibility = 'hidden'; }} /> : p.face === 'fasten' ? <Icon n="fasten" size={22} /> : <UnitIcon n={p.face} size={24} />}<span><b className="num">{x.by > 0 ? '+' : '−'}{Math.abs(x.by)}</b> {p.name.toLowerCase()}</span></li>; })}
      {parts.length > shown.length && <li><button type="button" className="btn" onClick={() => setAll(true)}>{parts.length - shown.length} more</button></li>}</ul>}
    {(rest || (c && !parts.length)) && <p className="dim">{rest ? `${rest}.` : c!.moved === null ? 'The same pieces and people.' : 'Nothing. It was the same castle.'}</p>}
    {rules && <p className="dim">Rules: {rules}.</p>}
  </div>;
}

/** This run against another one: what came of it, and what was changed. The heading is the key to the bars. */
function Against({ a, b, say, bell, sandbox, own, children }: { a: Entry; b: Entry; say: (x: Entry) => string; bell: boolean; sandbox: boolean; own: boolean; children: ReactNode }) {
  const { watch } = usePick('watch'), rows = compare(a.line, b.line, sandbox), by = stoppedBy(a.line, b.line), shown = by.slice(0, 6), top = Math.max(1, ...by.map(x => Math.max(x.a, x.b))), fair = sameSiege(a.line, b.line);
  return <section className="against"><h3 className="legend"><span><i />{say(a)} <Outcome l={a.line} bell={bell} /></span> <small>against</small> <span data-now><i />{say(b)} <Outcome l={b.line} bell={bell} /></span></h3>{children}
    <ul className="rows">{rows.map(x => { const m = MEASURES[x.key], of = x.ofA === x.ofB ? x.ofA : null; return <li key={x.key}><span className="what">{m.name}{of ? <small> of {of}</small> : null}</span><Verdict x={x} /><Pair a={x.a} b={x.b} top={x.top} side={m.side} ofA={x.ofA} ofB={x.ofB} /></li>; })}</ul>
    {!fair && own && <p className="dim">The raid was not the same, so more or fewer says less about the castle.</p>}
    {(!a.line.tally || !b.line.tally) && <p className="dim">{say(a.line.tally ? b : a)} is from before kills and losses were written down.</p>}
    <Changed key={a.line.n} a={a} b={b} own={own} />
    {shown.length > 0 && <><h4>What stopped the raiders</h4><ul className="rows weapons">{shown.map(x => { const s = stopper(x.key, (a.line.tally!.built[x.key] ?? 0) <= 1 && (b.line.tally!.built[x.key] ?? 0) <= 1 && !!(a.line.tally!.built[x.key] || b.line.tally!.built[x.key])); return <li key={x.key}><UnitIcon n={s.face} size={30} /><span className="what">{s.name}</span><Pair a={x.a} b={x.b} top={top} side="home" /></li>; })}</ul>{by.length > shown.length && <p className="dim">{by.slice(6).map(x => `${stopper(x.key).name} ${x.a} and ${x.b}`).join(', ')}.</p>}</>}
    {a.rec && a.rec !== b.rec && <button type="button" className="btn" onClick={() => watch(a.rec!)}><Icon n="play" size={18} /> Watch {say(a).toLowerCase()}</button>}
  </section>;
}

/** The last few runs, one small chart for each thing worth following. What never changed is left out. */
function Trends({ all, now, sandbox, say }: { all: Entry[]; now: Entry; sandbox: boolean; say: (x: Entry) => string }) {
  const at = all.indexOf(now), last = all.slice(Math.max(0, Math.min(at - 5, all.length - 6))).slice(0, 6); if (last.length < 3) return null;
  const lost = last.some(x => !x.line.won), shown = (['raid', 'home', 'castle', 'cost', 'foe', 'seconds'] as Measure[]).filter(m => { const v = last.map(x => valueOf(x.line, m)), known = v.filter(x => x !== null); return known.length > 1 && known.some(x => x) && (m === 'foe' ? sandbox && new Set(v).size > 1 : m !== 'seconds' || (lost && new Set(v).size > 1)); });
  return <section className="progress trends"><h3>The last {last.length} runs</h3><div>{shown.map(m => <Columns key={m} side={MEASURES[m].side} label={MEASURES[m].name} of={last.map(x => { const n = valueOf(x.line, m), of = outOf(x.line, m); return { key: x.line.n, label: `${x.line.n}`, n, now: x === now, title: `${say(x)}: ${n === null ? 'unknown' : `${n}${of ? ` of ${of}` : ''}`}` }; })} />)}</div></section>;
}

export function Runs({ r }: { r: Recording }) {
  const { runs, log, watch, note, sid, set } = usePick('runs', 'log', 'watch', 'note', 'sid', 'set'), m = modeOf(sid), all = useMemo(() => entries(log, runs, r), [log, runs, r]), now = all.find(x => x.rec === r)!, [pick, setPick] = useState<number | null>(null);
  const best = m === 'challenge' && !r.scenario.convoy ? bestOf(all) : null, waves = new Map<number, number>(); for (const x of all) if (x.line.wave) waves.set(x.line.wave, (waves.get(x.line.wave) ?? 0) + 1);
  const say = (x: Entry) => x.line.wave ? `Wave ${x.line.wave}${waves.get(x.line.wave)! > 1 ? `, run ${x.line.n}` : ''}` : x.line.n ? `Run ${x.line.n}` : 'Earlier run', others = m === 'long' ? [] : all.filter(x => x !== now).reverse(), before = others.find(x => x.line.n < now.line.n) ?? others[0], other = others.find(x => x.line.n === pick) ?? before;
  const chips = others.filter((x, i) => i < 4 || x === best || x === other), bell = r.scenario.objective, sandbox = m === 'sandbox';
  const told = (x: Entry) => { const l = x.line, t = l.tally; return [t && `${t.raid[0]} of ${t.raid[1]} raiders stopped`, t && t.home[1] > 0 && `${many(t.home[0], 'person', 'people')} lost`, m === 'long' ? `held for ${clock(l.seconds)}` : `${l.cost} credits`, l.ammoSpent !== undefined && `${l.ammoSpent} on ammo`].filter(Boolean).join(', '); };
  return <>
    {other ? <Against a={other} b={now} say={say} bell={bell} sandbox={sandbox} own={m !== 'survival'}>
      {others.length > 1 && <div className="chips" role="group" aria-label="Compare with">{chips.map(x => <button type="button" key={x.line.n} className="btn" aria-pressed={x === other} onClick={() => setPick(x.line.n)}>{say(x)}{x === best && ', best'}</button>)}</div>}
    </Against> : m !== 'long' && <p className="dim">Run this yard again and the two are compared here: what you changed, what it cost and what stopped the raiders.</p>}
    {m === 'survival' || m === 'long' ? <Progress r={r} /> : <Trends all={all} now={now} sandbox={sandbox} say={say} />}
    <h3>Your notes</h3><textarea key={sid} defaultValue={note} maxLength={2000} rows={3} placeholder="What to try next" aria-label="Notes for this yard" onBlur={e => { set({ note: e.target.value }); keep(`note:${sid}`, e.target.value); }} />
    {log.length > 0 && <details className="fold"><summary>Every run so far</summary><ol className="log">{all.slice().reverse().map(x => <li key={x.line.n}><b className="num">{x.line.n || ''}</b><span>{x.line.wave ? `Wave ${x.line.wave}. ` : ''}{x.line.won ? (bell ? 'Held' : 'Run complete') : x.line.reason}{x.line.stars > 0 && <> <Outcome l={x.line} bell={false} /></>}<small>{told(x)}</small></span>
      {x !== now && x !== other && others.length > 0 && <button type="button" className="btn" onClick={e => { setPick(x.line.n); e.currentTarget.closest('.body')?.scrollTo(0, 0); }}>Compare</button>}{x.rec && x !== now && <B n="play" label={`Watch ${say(x).toLowerCase()}`} go={() => watch(x.rec!)} />}</li>)}</ol></details>}
  </>;
}
