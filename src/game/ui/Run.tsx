'use client';
import { BattleCalls, RoadOrders } from '../campaign/BattleCalls.tsx';
import { CARD_TIME, cardOf, cardType, newcomer } from '../campaign/lessons.ts';
import { carts } from '../../sim/campaign.ts';
import { humanName, namesIn, rosterLabel } from '../names.ts';
import { fellShort, goalOf, taskText } from '../../sim/goals.ts';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import * as THREE from 'three';
import { treatment } from '../trials.ts';
import { WORTH } from '../../sim/demolition.ts';
import { canMove, charge, chooseAll, hurry, kegs, MANY, placing as placeNext, squadOf, stay, strikeAt, toldLast } from '../squad.ts';
import { BandBar, FormBar } from './Bands.tsx';
import { label, pieceLabel, type Fighter, type UnitKind } from '../../sim/model.ts';
import { HZ, SETTLE, tickOf, timeOf, type EvType } from '../../sim/tune.ts';
import { playReel, canOrder, command, helpers, jump, leap, orderLimits, rush, seek, SPEEDS, step, toggle } from '../actions.ts';
import { CameraButtons } from './Camera.tsx';
import { alive, creditsAt, capLeader, headTick, isFailure, type Recording } from '../recording.ts';
import { clockAt, coarse, order, player, small, useGame } from '../store.ts';
import { RAIDERS, clock, coming, isDown, isFoe, marksOf, nextWave, raidRanks, runsOf, threatAt } from '../story.ts';
import { noteOn, trapRead, type Cause } from '../trapRead.ts';
import { fresh } from '../feats.ts';
import { usePhone, B, Kbd, Meter, useKey, usePick, useTick } from './bits.tsx';
import { Adjust, Tip } from './Build.tsx';
import { Cards, Squad } from './Touch.tsx';
import { live } from '../view/live.ts';
import { Icon, ResultBell, UnitIcon } from './icons.tsx';

export const EV: Partial<Record<EvType, string>> = {
  split: 'broken', fracture: 'broken', release: 'fasten', burnt: 'fire', ignite: 'fire', doused: 'oil', shift: 'lower', 'bell-detached': 'bell', 'bell-fell': 'bell', impact: 'stone', fall: 'lower', recover: 'raise', reroute: 'turn', blocked: 'close', breach: 'gate', mine: 'hammer', chop: 'axeman', trip: 'fasten', docked: 'tower', 'ladder-up': 'ladder', 'ladder-down': 'ladder', climb: 'ladder',
  'capture-start': 'bell', 'capture-lost': 'hold', captured: 'bell', retreat: 'fall', win: 'check', lose: 'close', down: 'people', rank: 'star', hurt: 'people', repair: 'repair', trap: 'caltrops', order: 'captain', wave: 'captain', built: 'hammer', raised: 'hammer', learnt: 'research', born: 'villager', refused: 'close', salvage: 'erase', hide: 'house', sally: 'sally', gate: 'gate', fired: 'catapult', wrecked: 'broken', muster: 'people', manned: 'crew', drop: 'rocks', splash: 'oil', dodge: 'turn',
};
/** With the recording at hand, a trap that let go on purpose is told apart from something that broke. */
export const eventIcon = (e: import('../../sim/tune.ts').SimEvent, r?: Recording) => {
  const device = e.device;
  return r && !device && trapRead(r).cause(e) === 'meant' ? 'caltrops' : device === 'alarm' ? 'bell' : device === 'trip' ? 'caltrops' :
    device === 'bolt' ? 'crossbow' : device === 'water' || device === 'slick' ? 'oil' :
    device === 'move' || device === 'stop' ? 'gate' : device === 'jam' ? 'warn' :
    device === 'cut' || e.rope === 'paid' ? 'fasten' : EV[e.type] ?? 'dot';
};
export const toneOf = (e: { type: EvType }, cause?: Cause | null) => cause === 'meant' ? 'good' : cause === 'spent' ? 'dim' : (['split', 'fracture', 'release', 'burnt', 'bell-detached', 'bell-fell', 'lose', 'captured', 'breach', 'mine'].includes(e.type) ? 'bad' : ['win', 'capture-lost', 'repair', 'part', 'down', 'retreat'].includes(e.type) ? 'good' : ['impact', 'ignite', 'chop', 'capture-start', 'climb', 'docked', 'ladder-up'].includes(e.type) ? 'warm' : 'dim');

function Counter({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return <button type="button" className={`counter ${className ?? ''}`} title={title}
    onClick={() => useGame.getState().say(title)}>{children}</button>;
}

/** Tells of an achievement the moment it is earned on screen. The siege is worked out ahead of that. */
function useFeats(r: Recording | null) {
  const sv = useGame(g => g.sv), told = useRef({ id: -1, ids: new Set<string>() }), n = r?.events.length ?? 0, list = useMemo(() => r && sv && r.scenario.id === 'survival' ? fresh(r, sv) : [], [r, sv, n]); // eslint-disable-line react-hooks/exhaustive-deps
  if (r && told.current.id !== r.id) told.current = { id: r.id, ids: new Set() };
  const due = list.filter(f => f.tick <= player.cursor && !told.current.ids.has(f.feat.id)).map(f => f.feat), key = due.map(f => f.id).join();
  useEffect(() => { if (!key) return; for (const f of due) told.current.ids.add(f.id); useGame.getState().say(`${due.length > 1 ? 'Achievements' : 'Achievement'}: ${due.map(f => f.name).join(', ')} · +${due.reduce((s, f) => s + f.points, 0)} score`); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}
/** Top bar during a siege: time, raiders, bell, and the one thing to watch. */
export function Status() {
  useTick(); const r = useGame(g => g.rec), last = useRef({ text: '', at: 0 }); useFeats(r); if (!r) return null; const c = player.cursor, t = timeOf(c), L = capLeader(r, c), over = r.result && c >= r.result.tick ? r.result : null, th = threatAt(r, c), now = performance.now();
  const { active, waiting } = raidRanks(r, c);
  const horde = r.scenario.id === 'survival' && r.scenario.groups.some(g => g.type === 'zombie');
  if (th.spatial) last.current = { text: '', at: 0 };
  else if (th.text !== last.current.text && (now - last.current.at > 700 || th.level === 2)) last.current = { text: th.text, at: now };
  return (
    <div className="status">
      {r.scenario.supply && <Counter title="Credits left to buy ammunition"><Icon n="coin" size={18}/><b className="num">{creditsAt(r, c)}</b> credits</Counter>}
      <Counter className="time" title="Time left to defend the bell"><Icon n="clock" size={18} /><b className="num">{t < 0 ? 'Ready' : Math.ceil(Math.max(0, r.scenario.duration - t))}</b>{t >= 0 && <><small>s</small><span> left</span></>}</Counter>
      {r.scenario.id==='edrun-ash'?<p className="cart-count" title="At least four of six villagers must reach the carts"><b className="num">{r.events.filter(e=>e.type==='delivered'&&e.tick<=c).length}/6</b> safe · need 4</p>:r.scenario.convoy&&<p className="cart-count" title="Carts that have reached safety"><b className="num">{carts(r.scenario,over?timeOf(over.tick):t).cleared}/{r.scenario.convoy}</b> carts</p>}
      {r.scenario.must && <p className="cart-count" title={taskText(r.scenario.must)}>{r.scenario.must.type === 'machine' ? <><b className="num">{goalOf(r.scenario.must, r.blueprint, r.events, c, true).now}/{r.scenario.must.n}</b> by traps</> : <>{goalOf(r.scenario.must, r.blueprint, r.events, c, true).got ? 'Ram broken' : 'Break the ram'}</>}</p>}
      {horde || (r.scenario.id === 'survival' && waiting > 0) ? <Counter title={`${active + waiting} ${horde ? 'zombies' : 'raiders'} left, ${active} active and ${waiting} waiting`}><Icon n="people" size={18} /><b className="num">{active}</b><span>active</span>{waiting > 0 && <><b className="num warm">+{waiting}</b><span>waiting</span></>}</Counter>
        : <Counter title="Raiders left, including engine crews and reinforcements"><Icon n="people" size={18} /><b className="num">{active + waiting}</b><span>raiders left</span></Counter>}
      {r.scenario.objective && <div className={`bellbox ${over ? (over.won ? 'good' : 'bad') : L ? 'bad' : 'good'}`}><Icon n="bell" size={18} />{L && !over ? <Meter v={L.p} tone="bad" label="Raiders taking the bell" /> : <span>{over ? (over.won || fellShort(over.reason) ? 'Held' : 'Lost') : 'Safe'}</span>}</div>}
      <p className={!over && (th.spatial || !last.current.text) ? 'sr-only' : `threat l${over ? 0 : th.level}`} aria-live="polite">{over ? (over.won ? 'It is over. You held.' : `${over.reason}`) : namesIn(th.spatial ? th.text : last.current.text, r, true)}</p>
    </div>
  );
}
export function SquadControls({ kinds }: { kinds: string[] }) {
  const charging = useGame(g => g.charging), g = useGame.getState(), ids = squadOf(g), held = ids.length > 0 && !!g.rec && ids.every(i => { const c = toldLast(g.rec!, i, player.cursor); return c?.type === 'stay' && !!c.hold; });
  // The same destination list can be used with Tab, by touch, or by mouse.
  const send = () => {
    const menu = document.querySelector<HTMLDetailsElement>('.top details:has(.choose)');
    if (menu) { menu.open = true; menu.querySelector('select')?.focus(); }
  };
  return (
    <div role="group" aria-label="Selected squad" className={treatment(2) ? 'squad-wheel' : 'squad-strip'}>
      <button type="button" className="btn" aria-pressed={charging} title="Then pick a place. They fight whoever they meet on the way" onClick={charge}><Icon n="sally" size={18} /> {charging ? 'Now pick a place' : 'Attack-move'}<Kbd k="charge" /></button>
      <button type="button" className="btn" title="Those on the way run, and again they walk. It costs stamina" onClick={hurry}><Icon n="run" size={18} /> Run<Kbd k="run" /></button>
      <button type="button" className="btn" title="Stop where they are" onClick={() => stay()}><Icon n="pause" size={18} /> Stop<Kbd k="stop" /></button>
      <button type="button" className="btn" aria-pressed={held} title="Stay on the spot and fight only who comes within reach" onClick={() => stay(true)}><Icon n="hold" size={18} /> Hold position<Kbd k="stay" /></button>
      <button type="button" className="btn" onClick={send}><Icon n="target" size={18} /> Move to…</button>
      <button type="button" className="btn" onClick={() => chooseAll()}>Everyone</button>
      <button type="button" className="btn" onClick={() => useGame.getState().set({ sel: null, squad: [] })}>Deselect</button>
      <div>{kinds.map(k => <button type="button" key={k} className="btn" onClick={() => chooseAll(k)}>All {MANY[k as UnitKind] ?? RAIDERS[k as Fighter]?.many ?? k}</button>)}</div>
      {treatment(2) && <i aria-hidden><UnitIcon n={kinds.length === 1 ? kinds[0] : 'people'} size={34} /></i>}
    </div>);
}
const Cmd = ({ i, n, text, on, title, reason, state }: { i: number; n: string; text: string; on?: boolean; title: string; reason?: string; state?: string }) =>
  <button type="button" className="cmd" aria-pressed={on} data-order={i} disabled={!!reason} title={reason || title} onClick={() => command(i)}>
    <UnitIcon n={n} size={23} /><span>{text}</span><Kbd k={`order${i}`} />
    {(reason || state) && <small>{reason || state}</small>}
  </button>;
/** Orders under the right thumb. Only the ones that can do something. */
export function Orders() {
  const tight = usePhone();
  useTick(); const { rec: r, orders: o, aiming, placing, sel } = usePick('rec', 'orders', 'aiming', 'placing', 'sel'), bp = useGame(g => g.bp), known = useGame(g => g.ledger?.known), can = useMemo(() => (r ? canOrder() : null), [r, r?.bodies.length, bp, known]); // eslint-disable-line
  if (!r || !can || r.result) return null; const c = player.cursor;
  const squad = squadOf(useGame.getState());
  const limits = orderLimits();
  const targetName = (id: string) => humanName({ id })?.split(' ')[0] ?? label(id);
  const marks = aiming ? r.bodies.filter(b => b?.side === 'raid' && alive(b, c) && (b.kind === 'engine' || b.type === 'captain') && !isDown(r, b.id, c)).slice(0, 5) : [], gone = o.target && (isDown(r, o.target, c) || !r.bodies.some(b => b?.id === o.target && alive(b, c))), mine = sel && isFoe(r, sel) && sel !== o.target ? sel : null, all = can.gates.every(id=>o.open.includes(id));
  const powder = kegs(useGame.getState()), worth = powder.length ? r.bodies.filter(b => b?.side === 'raid' && alive(b, c) && (b.kind === 'engine' || b.kind === 'unit' && !!WORTH[b.type ?? '']) && !isDown(r, b.id, c)).sort((a, b) => WORTH[b.type!] - WORTH[a.type!]).slice(0, 5) : [];
  return (
    <div className="orders" role="toolbar" aria-label="Orders">
      {aiming && <div className="panel aim" role="status"><p>Tap a raider or an engine</p>{marks.map(b => <button type="button" key={b.id} className="btn" onClick={() => order({ type: 'target', id: b.id })}>{rosterLabel(b)}</button>)}</div>}
      {r.scenario.roadOrders && <RoadOrders r={r}/>}
      {can.gates.length > 1 && <div className="gates">{can.gates.map(id => <button type="button" key={id} className="btn" aria-pressed={o.open.includes(id)} onClick={() => order({ type: 'gate', id, open: !o.open.includes(id) })}>{pieceLabel(id,bp.pieces.find(p=>p.id===id))} {o.open.includes(id) ? 'open' : 'shut'}</button>)}</div>}
      {canMove(useGame.getState()) && (tight ? <Cards r={r} tick={c} /> : <BandBar r={r} tick={c} />)}
      {powder.length > 0 && <div className="panel aim" role="status"><p>{placing ? `${coarse() ? 'Tap' : 'Click'} the spot for the barrel` : 'Pick a target for the barrel'}</p><button type="button" className="btn" aria-pressed={placing} title={placing ? 'Keep the barrel' : 'He sets it down where you click, with nobody there as well'} onClick={placeNext}>{placing ? 'Cancel' : 'Place barrel'}<Kbd k="keg" /></button>{!placing && worth.map(b => <button type="button" key={b.id} className="btn" onClick={() => strikeAt(b.id)}>{rosterLabel(b)}</button>)}</div>}
      {tight && squad.length > 0 && <Squad />}{!tight && squad.length > 0 && !treatment(2) && <SquadControls kinds={[...new Set(squad.map(id => id.split('-')[0]))]} />}
      {!tight && squad.length > 1 && <FormBar />}
      {(!tight || !squad.length) && <div className="cmds" aria-label="Whole army">
        {can.target && <Cmd i={1} n="target" text={aiming ? 'Cancel' : o.target && !gone ? `On ${targetName(o.target)}` : mine ? `Focus ${targetName(mine)}` : 'Focus'} on={aiming || (!!o.target && !gone)} title="Everyone who can shoots at one target" />}
        {can.stance && <Cmd i={2} reason={limits[2]} state={o.stance === 'hold' ? 'Holding' : 'Falling back'} n={o.stance === 'hold' ? 'fall' : 'hold'} text={o.stance === 'hold' ? 'Fall back' : 'Hold'} on={o.stance === 'back'} title={o.stance === 'hold' ? 'Bring everyone in around the bell' : 'Send everyone back to their posts'} />}
        {can.sally && <Cmd i={3} reason={limits[3]} n={o.sally ? 'hold' : 'sally'} text={o.sally ? 'Return' : 'Sally out'} on={o.sally} title={o.sally ? 'Call melee troops back' : 'Send melee troops out to fight attackers and wreck engines'} />}
        {can.holdFire && <Cmd i={8} reason={limits[8]} n="archer" text={o.holdFire ? 'Resume fire' : 'Hold fire'} on={o.holdFire} state={o.holdFire ? 'Fire held' : undefined} title={o.holdFire ? 'Let all archers and crossbowmen shoot again' : 'Stop all archers and crossbowmen shooting to save ammunition'} />}
        {can.fire && <Cmd i={4} reason={limits[4]} n="fire" text={o.fire ? 'Fire on' : 'Fire arrows'} on={o.fire} title="Archers light their arrows" />}
        {can.gates.length > 0 && <Cmd i={5} n="gate" text={all ? 'Shut gates' : 'Open gates'} on={can.gates.some(id=>o.open.includes(id))} title={all ? 'Shut every gate and raise every bridge' : 'Open every gate and lower every bridge'} />}
        {helpers().map(h => <Cmd key={h.who} i={h.i} n={h.who === 'horn' ? 'reliefCavalry' : 'giantEagle'} text={h.who === 'horn' ? 'Blow the horn' : 'Call the eagles'} reason={h.reason} state={h.state} title={RAIDERS[h.who === 'horn' ? 'reliefCavalry' : 'giantEagle'].line} />)}
      </div>}
    </div>
  );
}
/** Only there while more raiders are due and nobody has to be watched. */
function Rush() {
  useTick(); const { rec: r, rush: to, ledger } = usePick('rec', 'rush', 'ledger'), on = to !== null; if (!r || !on && !nextWave(r, player.cursor, ledger)) return null;
  return <B n="next" label={on ? 'Stop skipping ahead' : 'Skip to the next wave'} text={small() ? undefined : on ? 'Skipping' : 'Next wave'} on={on} k="rush" go={rush} className="rush" />;
}
export function Transport({ frames }: { frames?: boolean }) {
  const { playing, speed, set } = usePick('playing', 'speed', 'set'), slow = useKey('slower'), fast = useKey('faster'), keys = [slow && `${slow} slower`, fast && `${fast} faster`].filter(Boolean).join(', ');
  return <div className="transport" role="toolbar" aria-label="Playback"><B n={playing ? 'pause' : 'play'} label={playing ? 'Pause' : 'Play'} k="Space" go={toggle} className="main" />{small() ? <button type="button" className="btn num" aria-label={`Speed ${speed}, change`} onClick={() => set({ speed: SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] })}>{speed === 0.25 ? '¼' : speed}×</button> : ([[0.25, '¼'], [1, '1'], [2, '2'], [4, '4']] as const).map(([v, name]) => <button type="button" key={v} className="btn num" aria-pressed={speed === v} aria-label={`Speed ${name}`} title={`Speed ${name}${keys && ` (${keys})`}`} onClick={() => set({ speed: v })}>{name}×</button>)}{!frames && <Rush />}{frames && <span className="frames"><B n="frameBack" label="Back one frame" k="frameback" go={() => step(-1)} /><B n="frameNext" label="Forward one frame" k="framenext" go={() => step(1)} /><span className="leaps"><B n="back" label="Previous event" text="Previous event" k="eventback" go={() => leap(-1)} /><B n="next" label="Next event" text="Next event" k="eventnext" go={() => leap(1)} /></span></span>}<CameraButtons /></div>;
}
export function Timeline({ r, scrub }: { r: Recording; scrub?: boolean }) {
  useTick(); const bar = useRef<HTMLDivElement>(null), drag = useRef(false), set = useGame(g => g.set), s = r.scenario, start = timeOf(r.frames[0]?.tick ?? 0), end = r.ended ? timeOf(headTick(r)) : s.duration, at = (t: number) => `${Math.max(0, Math.min(1, (t - start) / (end - start))) * 100}%`, n = r.events.length;
  const marks = useMemo(() => runsOf(marksOf(r).filter(e => scrub || e.tick <= player.cursor), r.events, e => eventIcon(e, r) + toneOf(e, trapRead(r).cause(e)), (end - start) * HZ / 9), [r, n, end, scrub, scrub || Math.floor(player.cursor / 30)]), waves = useMemo(() => { const m = new Map<number, string[]>(); for (const c of coming(s)) if (c.t <= end) m.set(c.t, [...(m.get(c.t) ?? []), c.text]); return [...m]; }, [s, end]);
  type Mark = typeof marks[number]['e'];
  const [hover, hoverMark] = useState<Mark | null>(null), [picked, pick] = useState<Mark | null>(null);
  const active = scrub && (hover ?? (picked && Math.abs(player.cursor - picked.tick) <= HZ ? picked : null));
  useEffect(() => { hoverMark(null); pick(null); }, [r, scrub]);
  useEffect(() => {
    live.replayMark = active ? active.pos : null;
    return () => { live.replayMark = null; };
  }, [active]);
  const go = (x: number) => { const b = bar.current!.getBoundingClientRect(); seek(tickOf(start + Math.max(0, Math.min(1, (x - b.left) / b.width)) * (end - start))); }, now = timeOf(player.cursor);
  /** The bar has the keyboard: a second at a time, ten with Page Up and Down or Shift, and either end. */
  const key = (e: KeyboardEvent) => {
    const far = e.shiftKey ? 10 : 1, by = { ArrowLeft: -far, ArrowDown: -far, ArrowRight: far, ArrowUp: far, PageDown: -10, PageUp: 10 }[e.key], to = e.key === 'Home' ? 0 : e.key === 'End' ? headTick(r) : by && player.cursor + by * HZ; if (to === undefined || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault(); e.stopPropagation(); set({ playing: false, cinema: false }); seek(to);
  };
  return (
    <div ref={bar} onKeyDown={scrub ? key : undefined} className="line" data-scrub={scrub} {...(scrub ? { role: 'slider', tabIndex: 0, 'aria-label': 'Replay position', 'aria-valuemin': Math.round(start), 'aria-valuemax': Math.round(end), 'aria-valuenow': Math.round(now), 'aria-valuetext': clock(clockAt(player.cursor)) } : { 'aria-hidden': true })}
      onPointerDown={e => { if (!scrub || (e.target as HTMLElement).closest('button')) return; drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); set({ playing: false, cinema: false }); go(e.clientX); }} onPointerMove={e => { if (drag.current) go(e.clientX); }} onPointerUp={() => { drag.current = false; }} onPointerCancel={() => { drag.current = false; }}>
      <div className="track"><i style={{ width: at(now) }} /></div>{waves.map(([t, text]) => <u key={t} style={{ left: at(t) }} title={`${Math.round(t)} s: ${text.join(', ')}`} />)}
      {marks.map(({ e, at: inside, n: many }, i) => <button type="button" key={i} tabIndex={scrub ? 0 : -1} className={`mark ${toneOf(e, trapRead(r).cause(e))}`} data-lit={!!active && inside.includes(active)} onPointerEnter={() => hoverMark(e)} onPointerLeave={() => hoverMark(null)} onFocus={event => { if (event.currentTarget.matches(':focus-visible')) hoverMark(e); }} onBlur={() => hoverMark(null)} style={{ left: at(timeOf(e.tick)) }} aria-label={`${namesIn(e.observed, r)} at ${clock(clockAt(e.tick))}${many > 1 ? `, ${many} like it` : ''}`} disabled={!scrub} onClick={() => { const to = inside[(inside.indexOf(picked!) + 1) % inside.length]; hoverMark(null); pick(to); jump(to); }}><Icon n={eventIcon(e, r)} size={18} />{many > 1 && <sub className="num">{many}</sub>}</button>)}
      {active && <>
        <span className="signal" style={{ left: at(timeOf(active.tick)) }} />
        <div className="event-key" style={{ right: `clamp(0px, calc(100% - ${at(timeOf(active.tick))} - 9rem), max(0px, 100% - 18rem))` }}>
          <b><Icon n={eventIcon(active, r)} size={18} /> {clock(clockAt(active.tick))}</b> {namesIn(active.observed, r)}{noteOn(trapRead(r).cause(active)) && <> ({noteOn(trapRead(r).cause(active))!.toLowerCase()})</>}
          <div><Icon n="fire" size={16} /> Fire <Icon n="fasten" size={16} /> Joint <Icon n="caltrops" size={16} /> Trap <Icon n="bell" size={16} /> Capture</div>
        </div>
      </>}
      <b className="head" style={{ left: at(now) }} />{scrub && <output className="num now" style={{ left: at(now) }}>{clock(clockAt(player.cursor))}</output>}
    </div>
  );
}
/** Inside the canvas: says when the thing to watch is out of sight. */
export function Lookout() {
  const V = useMemo(() => new THREE.Vector3(), []), next = useRef(0);
  useFrame(({ camera, clock: k }) => {
    if (k.elapsedTime < next.current) return; next.current = k.elapsedTime + 0.4; const g = useGame.getState(), r = g.phase === 'run' ? g.rec : null; let hint: typeof g.hint = null;
    if (r && !r.result) { const th = threatAt(r, player.cursor); if (th.level === 2 && th.pos) { V.set(...th.pos).project(camera); const behind = V.z > 1; if (behind || Math.abs(V.x) > 0.97 || Math.abs(V.y) > 0.97) hint = { text: namesIn(th.text, r, true), pos: th.pos, right: behind ? V.x < 0 : V.x > 0 }; } }
    if (g.hint?.text !== hint?.text || g.hint?.right !== hint?.right) g.set({ hint });
  }); return null;
}
export function Hint() { const { hint, phase } = usePick('hint', 'phase'), x = useKey('threat'); return hint && phase === 'run' ? <button type="button" className="panel hint" data-right={hint.right} onClick={() => { player.focus = hint.pos; useGame.setState({ hint: null }); }}><Icon n={hint.right ? 'next' : 'back'} size={20} /><span>{hint.text}<small>{coarse() ? 'Tap to look' : `Click to look${x ? `, or press ${x}` : ''}`}</small></span></button> : null; }
/** The simulation is slower than the clock on weak devices. Say so instead of seeming stuck. */
export function Catching() { useTick(); const n = useRef(0), g = useGame.getState(), r = g.rec; n.current = r && g.playing && !r.ended && player.cursor >= headTick(r) - 0.5 ? n.current + 1 : 0; return n.current > 5 ? <p className="panel catching" role="status">{r!.frames.length ? 'Catching up' : 'Getting the yard ready'}</p> : null; }
export function Run() {
  useTick(); const { rec: r, review, meet, news, seen, skipping, patient, set, tool } = usePick('rec', 'review', 'meet', 'news', 'seen', 'skipping', 'patient', 'set', 'tool'), c = player.cursor, over = r?.result && c >= r.result.tick ? r.result : null;
  useEffect(() => { let lock: { release(): Promise<void> } | undefined, off = false; void (navigator as { wakeLock?: { request(t: 'screen'): Promise<typeof lock & object> } }).wakeLock?.request('screen').then(l => { if (off) void l.release(); else lock = l; }).catch(() => {}); return () => { off = true; void lock?.release().catch(() => {}); }; }, []);
  // each new kind of raider or engine is introduced once. In the campaign a card is left up for a while before the next one takes its place.
  const at = useRef(-Infinity), free = !news || (!!cardType(news) && (!r?.scenario.convoy || c - at.current > CARD_TIME || c < at.current)), fresh = r && !over && free ? newcomer(r, c, seen) : undefined;
  useEffect(() => { if (fresh) { at.current = player.cursor; meet(cardOf(useGame.getState().rec!.scenario, fresh.type!)); } }, [fresh, meet]);
  return <><Hint />{r?.scenario.convoy&&!over&&!skipping&&<BattleCalls r={r} cursor={c}/>}{skipping && !over ? <div className="panel catching skip" role="status"><Icon n="next" size={18} /><span>{patient ? 'No way in' : 'No way in, skipping ahead'}</span><button type="button" className="btn" onClick={() => set({ patient: !patient })}>{patient ? 'Skip ahead' : 'Watch it'}</button></div> : <Catching />}<div className="above run">{over ? <div className="panel verdict rise" role="status">{r!.scenario.objective && <ResultBell won={over.won} />}<p className={over.won ? 'good' : 'bad'}>{over.won ? (r!.scenario.convoy ? over.reason : r!.scenario.objective ? 'The bell still stands' : 'Run complete') : r!.scenario.id==='edrun-ash' ? over.reason : 'The bell is lost'}</p><button type="button" className="go" onClick={review}>{over.won ? 'See how it went' : 'See why'}</button><B n="film" label="Watch the highlights" text="Highlights" go={() => { review(); playReel(); }} /></div> : tool !== 'select' ? <><Tip /><Adjust /></> : <Orders />}</div></>;
}
export const breaks = (r: Recording, tick: number) => r.events.filter(e => e.tick <= tick && isFailure(e) && e.type !== 'shift').length;
