'use client';
import {indexOf as replayIndex} from '../recording.ts';
import {weightOfGear} from '../../sim/fittings.ts';
import { bridgeHoist } from '../hoist.ts';
import { SaveTrap } from './TrapPlans.tsx';
import { Ropes } from './Ropes.tsx';
import { toRoad } from '../campaign/navigation.ts';
import { ABBEY, carts, chapter } from '../../sim/campaign.ts';
import { timeOf } from '../../sim/tune.ts';
import { humanName, namesIn } from '../names.ts';
import { moodletsAt, signs, type MoodIcon } from '../moodlets.ts';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { attackCost, defenseCost } from '../siege.ts';
import { cost, isBow, isTrap, isKind, label, pieceLabel, type EngineType, type UnitKind } from '../../sim/model.ts';
import { fellShort } from '../../sim/goals.ts';
import { CHALLENGES } from '../../sim/scenarios.ts';
import { type AgentState, type BodyMeta, type SimEvent } from '../../sim/tune.ts';
import { AgainButtons } from './Again.tsx';
import { again, jump, saveFilm, shoot } from '../actions.ts';
import { Highlights } from './Camera.tsx';
import { canFilm } from '../share.ts';
import { alive, ammoSpentAt, ropeReleased, diff, frameAt, noteAt, rootId, deeds, isFailure, logsSpent, hpAt, summarize, placeAt, windAt, type Recording } from '../recording.ts';
import { summarizeEvents } from '../../sim/simulator.ts';
import { treatment } from '../trials.ts';
import { kegs, MANY, squadOf } from '../squad.ts';
import { clockAt, coarse, keep, modeOf, order, player, small, useGame } from '../store.ts';
import { about, clock, firsts, isDown, raidersAt, starsOf, trapEvents, whyFell, type Step } from '../story.ts';
import { focusSelected, onScreen } from '../view/camera.tsx';
import { level, grade } from '../../sim/veterans.ts';
import { Stamina, windOfBand } from './Bands.tsx';
import { flip, useHud } from './hud.ts';
import { usePhone, B, Kbd, Rank, Seg, usePick, useTick } from './bits.tsx';
import { Icon, Star, UnitIcon } from './icons.tsx';
import { attributedInjuries, engineAt, hitSource, injuriesAt, sourceName } from '../condition.ts';
import { steamAt } from '../../sim/steam.ts';
import { EngineCondition, PersonCondition, GrapplerTools, SteamGauge } from './Condition.tsx';
import { entryOf } from '../guide/entries.ts';
import { takerOf } from '../guide/faces.ts';
import { canRead, openGuide } from '../guide/open.tsx';
import { fittingPicture, guidePicture } from '../portraits.ts';
import { About, Budget } from './Build.tsx';
import { Versus } from './Lab.tsx';
import { EV, eventIcon, toneOf, SquadControls } from './Run.tsx';

const when = (tick: number) => { const t = clockAt(tick); return t < 0 ? 'start' : t >= 180 ? clock(t) : t.toFixed(1); };
const StepRow = ({ s, lead, r }: { r: Recording; s: Step; lead?: string }) => <button type="button" className="step" onClick={() => jump(s)}><Icon n={EV[s.icon] ?? 'dot'} size={20} className={toneOf({ type: s.icon })} /><span>{lead && <small>{lead}</small>}{namesIn(s.text, r)}{s.why && <small>Likely cause: {namesIn(s.why, r)}</small>}</span><i className="num">{when(s.tick)}</i></button>;
const nextOf = (sid: string) => (CHALLENGES.includes(sid) ? CHALLENGES[CHALLENGES.indexOf(sid) + 1] : undefined);
function SandboxCredits({ r }: { r: Recording }) {
  const a = attackCost(r.scenario), d = defenseCost(r.blueprint);
  return <section className="tally">
    <h3>Credits at the start</h3>
    <dl>
      <div><dt>Attackers</dt><dd>{a.total}</dd><dd className="dim">Troops {a.troops} · Engines &amp; crew {a.engines}</dd></div>
      <div><dt>Defenders</dt><dd>{d.total}</dd><dd className="dim">Troops {d.troops} · Construction {d.construction}</dd></div>
    </dl>
  </section>;
}
/** After a loss, straight to the page about whoever took the bell, or to everyone who was here. */
function Learn({ r }: { r: Recording }) {
  const id = useMemo(() => takerOf(r), [r]), src = id && guidePicture(id); if (!canRead()) return null;
  return <button type="button" className="btn learn" onClick={() => openGuide(id)}>{src ? <img className="face" src={src} alt="" width={26} height={26} /> : <Icon n="book" size={18} />} {id ? `How to stop the ${entryOf(id).name.toLowerCase()}` : 'Field guide: who you just faced'}</button>;
}
function Why({ r }: { r: Recording }) {
  const { sid, set, cinema, sv, filming, log } = usePick('sid', 'set', 'cinema', 'sv', 'filming', 'log'), m = modeOf(sid), won = !!r.result?.won, chain = useMemo(() => whyFell(r), [r]), first = useMemo(() => firsts(r), [r]), next = nextOf(sid);
  const wave = m === 'survival' ? log.find(line => line.n === r.n)?.wave : undefined;
  const h = wave ? sv?.history[wave - 1] : undefined;
  const ammo = m === 'survival' && r.scenario.supply && r.result
    ? r.ammoSpent ?? ammoSpentAt(r, r.result.tick) : undefined;
  const stars = m === 'challenge' && !r.scenario.convoy ? <ul className="wants">{starsOf(r).map((x, i) => <li key={i} data-got={x.got}><Star on={x.got} size={18} /> {x.text}</li>)}</ul> : null;
  return (
    <>
      <Highlights />{canFilm() && <Highlights save />}
      {m === 'sandbox' && <SandboxCredits r={r} />}
      {m === 'challenge' && <Budget s={r.scenario} bp={r.blueprint} />}
      {r.scenario.convoy && r.result && <p className={won?'good':'dim'}>{carts(r.scenario,timeOf(r.result.tick)).cleared} of {r.scenario.convoy} carts made it through. {won?(sid===ABBEY?'The monks have joined you.':chapter(sid)===4?'The Thornwild lies ahead.':'The next stretch of road is open.'):'Rebuild to try this crossing again.'}</p>}
      {won && stars}
      {ammo !== undefined && <p className="earned" title="Credits paid for new ammo packs this wave. Unused rounds carry over.">
        <Icon n="coin" size={18} /> Ammo cost · <b className="num">{ammo}</b> {ammo === 1 ? 'credit' : 'credits'}
      </p>}
      {h?.won && <p className="earned"><Icon n="coin" size={18} /><b className="num">+{h.earned}</b> credits. {h.down} down, {h.wrecked} wrecked, {h.lost} {h.lost === 1 ? 'piece' : 'pieces'} lost.</p>}
      {m === 'simulator' && <Versus />}
      {chain.length > 0 ? <><h3>{fellShort(r.result?.reason) ? 'What was missing' : 'Why it was lost'}</h3><ol className="chain">{chain.map((s, i) => <li key={i}><StepRow r={r} s={s} /></li>)}</ol></> : <><h3>{won ? 'What gave way' : 'What happened first'}</h3>{first.broke ? <StepRow r={r} s={first.broke} lead="Broke first" /> : <p className="dim">Nothing broke.</p>}{first.moved && <StepRow r={r} s={first.moved} lead="Moved first" />}</>}
      {!won && r.result && <Learn r={r} />}
      {!won && stars && <><h3>Stars</h3>{stars}</>}
      {first.broke && <button type="button" className="btn" aria-pressed={cinema} onClick={() => set({ cinema: !cinema })}><Icon n="film" size={18} /> Film of the biggest collapse</button>}{first.broke && canFilm() && <button type="button" className="btn" disabled={filming} onClick={saveFilm}><Icon n="lower" size={18} /> {filming ? 'Filming the collapse' : 'Save the film as a video'}</button>}
      {won && (next||r.scenario.convoy) && <button type="button" className="btn" data-again onClick={again}>Run it again <Kbd k="again" /></button>}
    </>
  );
}
const CASTLE = (e: SimEvent) => !!e.masonry || isFailure(e) || ['impact', 'bell-fell', 'burnt', 'ignite', 'doused', 'breach', 'repair', 'gate', 'docked', 'chop', 'mine'].includes(e.type), RAID = (r: Recording) => { const raid = new Set(r.bodies.filter(b => b?.side === 'raid').map(b => b.id)); return (e: SimEvent) => raid.has(e.id); };
type Filter = 'traps' | 'castle' | 'raiders' | 'all' | 'picked';
function Events({ r }: { r: Recording }) {
  useTick();
  const traps = useMemo(() => trapEvents(r), [r]);
  const initial = traps.length && r.blueprint.pieces.some(p => p.assembly || p.gear) ? 'traps' : 'castle';
  const sel = useGame(g => g.sel), [f, setF] = useState<Filter>(initial), [more, setMore] = useState(1);
  const c = player.cursor, root = sel && rootId(sel), kind = (f === 'picked' && !sel) || (f === 'traps' && !traps.length) ? initial : f;
  const list = useMemo(() => {
    if (kind === 'traps') return traps;
    const test = kind === 'castle' ? CASTLE : kind === 'raiders' ? RAID(r) : kind === 'all' ? () => true :
      (e: SimEvent) => e.id === sel || rootId(e.id) === root || e.other === sel;
    const end = r.result?.tick ?? Infinity;
    return r.events.filter(e => e.type !== 'spawn' && !((e.type === 'mine' || e.type === 'skid' || e.type === 'cable') && !e.observed) && e.tick <= end + 2 && test(e));
  }, [r, kind, sel, root, traps]);
  useEffect(() => setMore(1), [list]);
  return (
    <>
      <div className="event-filters"><b>Filter</b><Seg<Filter> label="Show events" value={kind} of={[['castle', 'Castle'], ...(traps.length ? [['traps', 'Traps'] as const] : []), ['raiders', 'Raiders'], ['all', 'All'], ...(sel ? [['picked', 'Selected'] as const] : [])]} go={setF} /></div>
      <ol className="events">{list.slice(0, more * 150).map((e, i) => <li key={i}><button type="button" className="step" data-late={e.tick > c} title={e.contacts.length ? `In contact: ${e.contacts.map(label).join(', ')}` : undefined} onClick={() => jump(e)}><Icon n={eventIcon(e)} size={18} className={toneOf(e)} /><span>{namesIn(e.observed, r)}</span><i className="num">{when(e.tick)}</i></button></li>)}{!list.length && <li className="dim">Nothing here.</li>}</ol>
      {list.length > more * 150 && <button type="button" className="btn" onClick={() => setMore(more + 1)}>Show more</button>}
    </>
  );
}
const DOING: Partial<Record<AgentState, string>> = { seek: 'Heading for the bell', wait: 'Waiting for a way in', capture: 'Holding the bell', fallen: 'Knocked over', recovering: 'Getting up', hesitate: 'Hesitating', regroup: 'Regrouping', retreat: 'Running away', breach: 'Breaking in', muster: 'Gathering', ladder: 'Carrying a ladder', climb: 'Climbing', push: 'Pushing an engine', crew: 'Working an engine', fight: 'Fighting', shoot: 'Shooting', down: 'Out of the fight', guard: 'On guard', sally: 'Out in the yard', repair: 'Repairing', return: 'Going back', dodge: 'Getting out of the way', work: 'At work', hide: 'Hiding' };
/** What the raiders are thinking at this moment, grouped by reason. */
function Minds({ r }: { r: Recording }) {
  useTick(); const { sel, set } = usePick('sel', 'set'), c = player.cursor, groups = new Map<string, string[]>(); for (const b of raidersAt(r, c)) { const n = noteAt(r, b.id, c); if (!n) continue; const k = `${b.type === 'dornak' ? 'The Dornak' : DOING[n.state] ?? 'Waiting'}|${n.reason.replace(/,.*$| \d+[a-z]*\b/g, '')}`; groups.set(k, [...(groups.get(k) ?? []), b.id]); }
  return <><p className="dim">At {clock(clockAt(c))}. Pick a group to see one raider and the way they mean to go. Press again for the next.</p>{groups.size ? <ol className="events">{[...groups].sort((a, b) => b[1].length - a[1].length).map(([k, ids]) => { const [state, why] = k.split('|'), i = ids.indexOf(sel ?? ''); return <li key={k}><button type="button" className="step plan-row" aria-pressed={i >= 0} onClick={() => { set({ sel: ids[(i + 1) % ids.length] }); focusSelected(); }}><b className="num many">{ids.length}</b><span>{state}{why.toLowerCase() !== state.toLowerCase() && <small>{why}</small>}</span><Icon n="next" size={16} /></button></li>; })}</ol> : <p className="dim">No raiders in the yard at this moment.</p>}</>;
}
function Runs({ r }: { r: Recording }) {
  const { runs, best, log, watch, note, sid, set } = usePick('runs', 'best', 'log', 'watch', 'note', 'sid', 'set'), others = runs.filter(x => x !== r && x.scenario.id === r.scenario.id), [pick, setPick] = useState(0), other = others[others.length - 1 - pick] ?? others.at(-1), say = (x: Recording) => `${x.n ? `Run ${x.n}` : 'Earlier run'}${x === best ? ', best' : ''}`;
  const m = modeOf(sid), a = other && summarize(other), b = summarize(r), d = other ? diff(other.blueprint, r.blueprint) : [], ea = other && summarizeEvents(other.events), eb = summarizeEvents(r.events), rows: [string, string, string][] = a && ea ? [...(other.rules || r.rules ? [['Rules', other.rules ?? 'Usual rules', r.rules ?? 'Usual rules'] as [string, string, string]] : []), ...(!r.scenario.objective && !other.scenario.objective ? [] : [['Bell held', a.won ? 'Yes' : 'No', b.won ? 'Yes' : 'No'] as [string, string, string]]), ['People down', `${ea.down}`, `${eb.down}`], ['Pieces broken', `${ea.split + ea.burnt}`, `${eb.split + eb.burnt}`], ['Cost', `${a.cost}`, `${b.cost}`], ['First break', a.firstFail === null ? 'None' : clock(a.firstFail), b.firstFail === null ? 'None' : clock(b.firstFail)], ['Lasted', clock(a.survived), clock(b.survived)]] : [];
  return (
    <>
      {other ? <section><h3>Compare with</h3><div className="chips">{others.slice().reverse().map((x, i) => <button type="button" key={x.id + i} className="btn" aria-pressed={x === other} onClick={() => setPick(i)}>{say(x)}</button>)}</div>
        <table className="versus"><thead><tr><th /><th>{say(other)}</th><th>This run</th></tr></thead><tbody>{rows.map(x => <tr key={x[0]}><th>{x[0]}</th><td>{x[1]}</td><td>{x[2]}</td></tr>)}</tbody></table>
        <p className="dim">{d.length ? `Changed: ${d.slice(0, 6).join(', ')}${d.length > 6 ? ` and ${d.length - 6} more` : ''}.` : 'The same castle.'}</p><button type="button" className="btn" onClick={() => watch(other)}><Icon n="play" size={18} /> Watch {say(other).toLowerCase()}</button></section> : <p className="dim">Run this yard again to compare two attempts.</p>}
      <h3>Your notes</h3><textarea key={sid} defaultValue={note} maxLength={2000} rows={3} placeholder="What to try next" aria-label="Notes for this yard" onBlur={e => { set({ note: e.target.value }); keep(`note:${sid}`, e.target.value); }} />
      {log.length > 0 && <><h3>History</h3><ol className="log">{log.slice().reverse().map(x => { const rec = runs.find(y => y.n === x.n); return <li key={x.n}><b className="num">{x.n}</b><span>{x.wave ? `Wave ${x.wave}. ` : ''}{x.won ? 'Held' : x.reason}<small>{m === 'long' ? `Held for ${clock(x.seconds)}` : `${x.cost} credits, ${x.seconds} s`}{x.ammoSpent !== undefined && ` · Ammo ${x.ammoSpent} ${x.ammoSpent === 1 ? 'credit' : 'credits'}`}{x.stars ? `, ${x.stars} ${x.stars === 1 ? 'star' : 'stars'}` : ''}</small></span>{rec && rec !== r && <B n="play" label={`Watch run ${x.n}`} go={() => watch(rec)} />}</li>; })}</ol></>}
    </>
  );
}
function BridgeOrder({r, deck, tick}: {r: Recording; deck: string; tick: number}) {
  const rig = useMemo(() => bridgeHoist(r.blueprint, deck), [r.blueprint, deck, r.blueprint.fastenings, r.blueprint.pieces]);
  if (!rig) return null;
  const index = replayIndex(r);
  const cut = (id: string) => ropeReleased(index.ties.get(id), -Infinity, tick);
  if (cut(rig.axle.id) || cut(rig.haul.id) || index.liveSlot(rig.weight.id, tick) == null)
    return <small>Bridge hoist broken</small>;
  const lower = rig.lower && !cut(rig.lower.line.id) ? rig.lower : undefined;
  const action = lower ?? rig.raise;
  if (cut(action.line.id)) return <small>Counterweight released · spent this raid</small>;
  const id = action.lever.id;
  const body = r.bodies[index.liveSlot(id, tick) ?? -1];
  if (!body || body.fitting?.inactive) return <small>Bridge lever unavailable</small>;
  const event = index.mechanismAt(body,tick);
  const motion = event?.mechanism ?? body.fitting?.motion;
  const busy = event?.device === 'walk';
  if (motion?.used || motion?.cuts?.includes('line:' + action.line.id))
    return <small>Bridge lever disconnected</small>;
  return <section className="rig-controls">
    <button type="button" className="btn" onClick={() => order({type:'lever', id, cancel:busy})}>
      {busy ? 'Cancel lever order' : lower ? 'Lower bridge' : 'Raise bridge'}
    </button>
    <small>{busy ? 'Defender on the way' : event?.type === 'refused' ? 'No free guard or mason can reach the lever.'
      : lower ? 'Send a guard or mason to release the deck.' : 'Drop the counterweight to pull the deck up. One lift per raid.'}</small>
  </section>;
}

/** The story of one piece or person, up to where the replay stands. */
export function Picked({ children }: { children?: ReactNode }) {
  const tight = usePhone(), card = useHud(h => h.card);
  useTick(); const { sel, rec: r, set, phase, isolate, panel } = usePick('sel', 'rec', 'set', 'phase', 'isolate', 'panel');
  const [expanded, expand] = useState<string | null>(null);
  useEffect(() => expand(null), [r, phase, sel]);
  // on a small screen the card goes where it does not cover who was tapped
  const away = useMemo(() => { const m = small() && r?.bodies.find(x => x?.id === sel), p = m && placeAt(r!, m.slot, frameAt(r!, player.cursor)), at = p && onScreen(p); return !!at && (innerWidth > innerHeight ? at[0] < 0.5 : at[1] > 0.45); }, [sel, r]);
  if (!sel || !r) return null; const squad = phase === 'run' ? squadOf(useGame.getState()) : [];
  if (tight && squad.length && !(card && squad.length === 1)) return null; // the panel under the thumb says it all, see ui/Touch.tsx
  if (squad.length > 1) { const n = new Map<string, number>(); for (const i of squad) { const k = i.split('-')[0]; n.set(k, (n.get(k) ?? 0) + 1); } return (
    <aside className="panel inspect picked vellum" data-away={away} aria-label="Selected soldiers"><header><Icon n="people" /><b>{squad.length} soldiers</b><B n="close" label="Let them go" k="Esc" go={() => set({ sel: null })} /></header><p>{[...n].map(([k, v]) => `${v} ${v === 1 ? k : MANY[k as UnitKind] ?? k}`).join(', ')}</p><Stamina v={windOfBand(r, squad, player.cursor)} /><Squad kinds={[...n.keys()]} many /></aside>); }
  if (phase === 'review' && panel && expanded !== sel && !isolate) {
    return <button type="button" className="btn panel tab inspect-tab" onClick={() => expand(sel)}>
      <Icon n="eye" size={20} /> Inspect {namesIn(pieceLabel(sel, r.blueprint.pieces.find(p => p.id === sel)), r)}
    </button>;
  }
  const c = player.cursor, root = rootId(sel), mine = r.events.filter(e => e.type !== 'spawn' && (e.id === sel || rootId(e.id) === root || e.other === sel)), past = mine.filter(e => e.tick <= c), b = r.bodies[replayIndex(r).liveSlot(sel,c)??-1]??r.bodies.find(x => x?.id === sel) ?? r.bodies.find(x => x && rootId(x.id) === root), person = b?.kind === 'unit'; let line: ReactNode, why: string | undefined;
  const career = person && b.side==='home' ? past.findLast(e=>e.id===b.id && e.promotion)?.promotion ?? r.blueprint.units.find(u=>u.id===b.id)?.career : undefined;
  const name = person ? humanName({...b,career}) : null;
  const stats = b?.type && (person || b.kind === 'engine' || (isKind(b.type) && isTrap(b.type)))
    ? deeds(r, b.id, phase === 'review' && !person ? Infinity : c) : null;
  const fatal = person && past.findLast(e => e.type === 'down' && e.id === b.id);
  const killer = fatal && fatal.other && hitSource(r, fatal.other);
  const fitting=b?.fitting,g=fitting?.gear,evt=b&&g&&replayIndex(r).mechanismAt(b,c);
  const motion=evt?.mechanism??fitting?.motion;
  const official=g&&b&&phase==='run'&&!r.result&&alive(b,c)&&!fitting?.inactive&&!motion?.used;
  const raised=(motion?.want ?? motion?.at ?? 0) > 0;
  const rack = b?.kind === 'trap' && b.type === 'logroll' && b.id === sel;
  const status = rack ? mine.findLast(e => e.id === sel && e.rack && (phase === 'run' || e.tick <= c)) : undefined;
  const assigned = status?.rack === 'walking' || status?.rack === 'pulling';
  const empty = status?.rack === 'spent' || status?.rack === 'lost' || (rack && logsSpent(r, b.slot, c));
  if(g&&b&&alive(b,c))line=fitting?.inactive?'Awaiting restoration':evt?.observed??(motion?.used?'Spent this raid':'Ready');
  else if (rack) line = status?.observed ?? (empty ? 'Logs released' : b.cord !== undefined ? 'Wall rack ready. A guard or mason must reach the pull cord.' : 'Trip line armed. You can also send a guard or mason.');
  else if (person) { const n = noteAt(r, sel, c); line = isDown(r, sel, c) ? (killer ? <span>Killed by {sourceName(killer)}</span> : 'Out of the fight') : (b.animal || b.type === 'dornak') && n ? n.reason : n ? (b.type === 'villager' && n.state === 'guard' ? n.reason : DOING[n.state] ?? n.reason) : 'Not in the yard yet'; why = n && !isDown(r, sel, c) && n.reason !== line ? n.reason : undefined; if (why && typeof line === 'string' && why.startsWith(line)) { line = why; why = undefined; } }
  else { const broke = past.find(e => rootId(e.id) === root && ((isFailure(e) && e.type !== 'shift') || e.type === 'burnt' || e.type === 'wrecked')), parts = r.bodies.filter(x => x && rootId(x.id) === root && alive(x, c)).length, e = broke ?? past.findLast(x => x.inferred && rootId(x.id) === root); line = b?.kind === 'building' && !broke ? about(b.type!)!.line : broke ? { release: 'The wood is whole, the fastening gave way', split: `Wood split, now in ${parts} parts`, fracture: `Stone broken, now in ${parts} parts`, burnt: 'Burnt through', wrecked: 'Wrecked' }[broke.type as string] ?? broke.observed : b?.kind === 'boulder' ? 'A thrown stone' : past.findLast(x => (x.type === 'ignite' || x.type === 'doused') && rootId(x.id) === root)?.type === 'ignite' ? 'On fire' : past.some(x => x.type === 'shift') ? 'Whole, but moved' : 'Whole and in place'; why = e?.inferred && `${broke ? 'Likely cause: ' : ''}${e.inferred}`; }
  return (
    <aside className="panel inspect picked vellum" data-away={away} aria-label="Selected">
      <header>{b?.animal ? <img src={'/ui/icons/shop-'+b.animal+'.webp'} width={36} height={36} alt="" /> : g ? <img src={fittingPicture(g.kind)} width={28} height={28} alt="" /> : <UnitIcon size={28} n={person ? (b!.type ?? 'guard') : root.replace(/^frame-|-\d+$/g, '')} />}<b className={name ? 'folk-name' : undefined}>{name ?? pieceLabel(sel,fitting??r.blueprint.pieces.find(p=>p.id===sel))}</b>{phase === 'run' && <B n="eye" label="Look closer" k="focus" go={focusSelected} />}{person && <B n="film" label="Follow this one" k="follow" go={() => shoot('follow')} />}<B n="close" label="Close" go={() => { if (tight && card) return flip('card'); const back = phase === 'run' ? useGame.getState().squad.find(i => i !== sel && r.bodies.some(x => x?.id === i && alive(x, c))) : undefined; set({ sel: tight ? back ?? null : null, isolate: false }); }} /></header>
      {person && b.side && r.scenario.id==='sandbox' && <strong>{b.side==='home'?'Defender':'Attacker'}</strong>}
      {person && stats && b.born <= c && <div className="combat-count">
        <span className="dim">{name ? label(sel) : 'Battle record'}</span>
        <strong>Kills <span className="num">{stats.downed.length}</span></strong>
      </div>}
      {b?.kind === 'engine' && b.type ? (b.born <= c
        ? <EngineCondition key={b.id} type={b.type as EngineType} {...engineAt(r, b, c)} />
        : <p>Not in the yard yet</p>) : <p>{typeof line === 'string' ? namesIn(line, r) : line}</p>}
      {b && !person && <SaveTrap key={'save-' + root} id={root} bp={r.blueprint} />}
      {phase === 'run' && !r.result && b?.type === 'plank' && !g && alive(b,c) && <BridgeOrder r={r} deck={sel} tick={c} />}
      {!b?.animal && <Ropes key={'ropes-' + root} id={root} />}
      {fitting&&g&&<small className="dim">{weightOfGear({...fitting,motion})} kg{g.kind==='plate'?' · Trips at '+g.threshold+' kg':''}{motion?.used?' · Spent this raid':''}{motion?.jam?' · '+motion.jam:''}</small>}
      {official&&g?.kind==='lever'&&<button type="button" className="btn" onClick={()=>order({type:'lever',id:sel,cancel:evt?.device==='walk'})}>{evt?.device==='walk'?'Cancel lever order':'Send guard or mason'}</button>}
      {official&&g?.kind==='slide'&&<button type="button" className="btn" onClick={()=>order({type:'gate',id:sel,open:!raised})}>{raised?'Shut this gate':'Open this gate'}</button>}
      {rack && !empty && phase === 'run' && !r.result && alive(b, c) &&
        <button type="button" className="btn" onClick={() => order({ type: 'releaseLogs', id: sel, cancel: assigned })}>
          <Icon n={assigned ? 'close' : 'logroll'} size={20} />{assigned ? 'Cancel release' : 'Release'}
        </button>}
      {why && <p className="dim">{namesIn(why, r)}</p>}
      {person && (b.type === 'vanguard' || b.type === 'demolitionist') && b.born <= c && !isDown(r, b.id, c) &&
        <SteamGauge value={steamAt(past, b.id, c)} />}
      {person && b.type === 'stealthGrappler' && b.born <= c && <GrapplerTools r={r} id={b.id} tick={c} />}
      {person && b.born <= c && <Shape key={b.id} r={r} b={b} />}
      {squad.length === 1 && b!.type === 'demolitionist' && !isDown(r, sel, c) && <p className="dim">{kegs(useGame.getState()).length ? `He has his barrel. ${coarse() ? 'Tap' : 'Right click'} a raider or a siege engine, and he swings over and sets it down there. With Place barrel you pick any spot, such as the foot of a wall. It hurts your own people and walls as well.` : 'His barrel is used up. He gets a new one with the next wave.'}</p>}
      {squad.length === 1 && <Squad kinds={[b!.type!]} />}
      {!g && !b?.animal && b?.type && <About id={b.side === 'raid' || b.type==='ladder' ? ({ ladder: 'ladderman', ballista: 'bolt', volley: 'raidVolley' }[b.type as string] ?? b.type) : b.type} />}{stats && b && <Tally r={r} d={person && phase === 'review' ? deeds(r, b.id, Infinity) : stats} review={phase === 'review'} folk={person} />}{children}
      {phase === 'review' && <><ol className="events">{mine.filter(e => e.observed).slice(0, 40).map((e, i) => <li key={i}><button type="button" className="step" data-late={e.tick > c} onClick={() => { const keepSel = sel; jump(e); set({ sel: keepSel }); }}><span>{namesIn(e.observed, r)}</span><i className="num">{when(e.tick)}</i></button></li>)}</ol><div className="tools"><B n="eye" label="Look closer" k="focus" go={focusSelected} /><button type="button" className="btn" aria-pressed={isolate} onClick={() => set({ isolate: !isolate })}>Only what it touched</button></div></>}
    </aside>
  );
}
/** What soldiers can be told, and quick ways to take more of them along. */
function Squad({ kinds, many }: { kinds: string[]; many?: boolean }) {
  return <><p className="dim">{coarse() ? 'Tap ground or a wall to move, or a raider to attack.' : 'Right click ground or a wall to move, or a raider to attack.'}{!coarse() && ' Drag a box to select more.'}{!coarse() && many && ' Right drag lays out their front.'}</p>
    {treatment(2) && <SquadControls kinds={kinds} />}</>;
}
/** "3 × Shield bearer, 1 × Axeman", or the names when there are only one or two. */
const roll = (ids: string[]) => { if (ids.length < 3) return ids.map(label).join(', '); const n = new Map<string, number>(); for (const id of ids) { const k = label(id).replace(/ \d+\w*$/, ''); n.set(k, (n.get(k) ?? 0) + 1); } return [...n].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v} × ${k}`).join(', '); };
/** What it did to the other side: the whole siege in a review, so far while it runs. */
function Tally({ r, d, review, folk }: { r: Recording; d: ReturnType<typeof deeds>; review: boolean; folk: boolean }) {
  const rows: [string, number, string][] = [['Kills', d.downed.length, roll(d.downed)], ['Wounded', d.hurt.length, roll(d.hurt)], ['Wrecked', d.wrecked.length, roll(d.wrecked)], ['Parts knocked off', d.parts.length, d.parts.map(x => `${label(x.id)}: ${x.what}`).join(', ')], ['Damaged', d.damaged.length, roll(d.damaged)], ['Broke', d.broke.length, roll(d.broke)], ['Set alight', d.lit.length, roll(d.lit)], [folk ? 'Hit their own side' : 'Hit its own side', d.own.length, roll(d.own)]], got = rows.filter(x => x[1]);
  if (!got.length && !d.shots) return null;
  return <section className="tally"><h3>{review ? 'Full battle totals' : folk ? 'What they did' : 'What it did'}</h3><dl>{d.shots > 0 && <div><dt>Shots</dt><dd>{d.shots}</dd></div>}{got.map(([k, n, who]) => <div key={k}><dt>{k}</dt><dd>{n}</dd><dd className="dim">{namesIn(who, r)}</dd></div>)}</dl>{!got.length && <p className="dim">{review ? 'Nothing hit.' : 'Nothing hit yet.'}</p>}</section>;
}
function MoodSymbol({ icon }: { icon: MoodIcon }) {
  const [column, row] = signs[icon];
  return <span className="mood-symbol" aria-hidden="true" data-mood={icon}
    style={{ backgroundPosition: `${column * 100 / 4}% ${row * 100 / 3}%` }} />;
}

/** Current thoughts share the diagram's wounds and the replay cursor. */
function Shape({ r, b }: { r: Recording; b: BodyMeta }) {
  const c = player.cursor, out = isDown(r, b.id, c), hp = out ? 0 : hpAt(r, b.slot, c);
  const list = injuriesAt(r, b.id, c), attributed = attributedInjuries(r, list);
  if (b.animal) return <>
    <PersonCondition type={b.type} animal={b.animal} id={b.id} hp={hp} out={out} list={attributed} bow={false} />
    <p className="dim">Wild animal · Attacks either side. Runs away if nobody is in reach.</p>
  </>;
  const thoughts = moodletsAt(r, b, c, list);
  const soldier = r.blueprint.units.find(u=>u.id===b.id);
  const earned = r.events.findLast(e=>e.type==='rank' && e.id===b.id && e.tick<=c && e.promotion);
  const xp = earned?.promotion?.xp ?? soldier?.career?.xp;
  const held = r.events.findLast(e => e.type === 'rank' && e.id === b.id && e.tick <= c)?.power ?? r.blueprint.units.find(u => u.id === b.id)?.held;
  return <>
    {b.side === 'home' && (xp!==undefined ? <p className="warm">Level {level(xp)} · {grade(level(xp))}</p> : <Rank held={held} kind={b.type as UnitKind} />)}
    {thoughts.length > 0 && <ul className="moodlets" aria-label="Moodlets">
      {thoughts.map(m => <li key={m.icon}><MoodSymbol icon={m.icon} />
        <span><strong className={m.tone}>{m.title}</strong> {m.text}</span></li>)}
    </ul>}
    <PersonCondition type={b.type} id={b.nameId ?? b.id} hp={hp} out={out} list={attributed} bow={isBow(b.type)}
      describesLeg={thoughts.some(t => t.icon === 'limp' || t.icon === 'legs')} />
    {!out && <Stamina v={windAt(r, b, c)} />}
  </>;
}
type Tab = 'why' | 'events' | 'minds' | 'runs';
export function Review() {
  const { rec: r, panel, set, build, sid, sv, open } = usePick('rec', 'panel', 'set', 'build', 'sid', 'sv', 'open'), [tab, setTab] = useState<Tab>('why'), body = useRef<HTMLDivElement>(null); useEffect(() => { body.current?.scrollTo(0, 0); }, [tab, r]); if (!r) return null;
  const m = modeOf(sid), next = nextOf(sid), won = !!r.result?.won, title = won ? (r.scenario.convoy?r.result!.reason:r.scenario.objective ? 'The bell still stands' : 'Run complete') : r.result ? (fellShort(r.result.reason) ? 'Held, but not won' : 'The bell is lost') : 'Stopped early', paid = cost(r.blueprint);
  if (!panel) return <B n="scroll" label="Open the review" text="Why" className="panel tab right" go={() => set({ panel: true })} />;
  return (
    <aside className="panel review vellum" aria-label="Review">
      <header><div aria-live="polite"><h2 className={won ? 'good' : 'bad'}>{title}</h2><p className="dim">{won ? (m === 'challenge' ? `You held with ${paid} credits.` : r.scenario.objective ? `${r.result!.reason === title ? 'You held it' : r.result!.reason}, after ${clock(clockAt(r.result!.tick))}.` : `The siege ran its full ${r.scenario.duration} seconds.`) : `${r.result?.reason ?? 'Stopped'} · ${clock(clockAt(r.result?.tick ?? 0))}.`}</p></div><B n="close" label="Hide this panel" go={() => set({ panel: false })} /></header>
      <Seg<Tab> label="Review" value={tab} of={[['why', 'Why'], ['events', 'Events'], ['minds', 'Raider plans'], ['runs', 'Runs']]} go={setTab} />
      <div ref={body} className="scroll body">{tab === 'why' ? <Why r={r} /> : tab === 'events' ? <Events r={r} /> : tab === 'minds' ? <Minds r={r} /> : <Runs r={r} />}</div>
      <footer>{won && r.scenario.convoy?<><button type="button" className="go" onClick={()=>toRoad(true)}>Continue story</button><button type="button" className="btn" onClick={build}>Rebuild <Kbd k="rebuild" /></button></>:won && next ? <><button type="button" className="go" onClick={() => void open(next)}>Next challenge</button><button type="button" className="btn" onClick={build}>Rebuild <Kbd k="rebuild" /></button></> : <><button type="button" className="go" onClick={build}>{m === 'long' || (m === 'survival' && sv?.over) ? 'New siege' : m === 'survival' ? 'To the yard' : 'Rebuild'} <Kbd k="rebuild" /></button>{m === 'long' ? <AgainButtons mode="long" seed={r.scenario.seed} /> : m === 'survival' && <AgainButtons mode="survival" seed={sv?.seed} over={!!sv?.over} />}{m !== 'survival' && m !== 'long' && <button type="button" className="btn" data-again onClick={again}>Try again <Kbd k="again" /></button>}</>}</footer>
    </aside>
  );
}
