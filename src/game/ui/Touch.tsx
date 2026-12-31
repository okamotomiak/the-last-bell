'use client';
// Controls that are only there for fingers: the grips of a waiting piece, the thumb pads and the cards of the soldiers. See docs/mobile-controls.md.
import { useEffect, useRef, type ReactNode } from 'react';
import { GRID } from '../editing.ts';
import { chooseBand, useBands, useLiving } from '../bands.ts';
import type { Recording } from '../recording.ts';
import { RAIDERS } from '../story.ts';
import { charge, choose, MANY, soldiers, squadOf, stay, toldLast } from '../squad.ts';
import { player, useGame } from '../store.ts';
import type { Fighter, UnitKind } from '../../sim/model.ts';
import { cancelPending, gripsNow, nudgePending, placePending, turnPending } from '../view/editor.tsx';
import { live } from '../view/live.ts';
import { steamAt } from '../../sim/steam.ts';
import { mightAt } from '../../sim/craft.ts';
import { windOf } from '../../sim/wind.ts';
import { FormBar, windOfBand } from './Bands.tsx';
import { B, Meter, usePick, useTick } from './bits.tsx';
import { GrapplerTools, SteamGauge, MightGauge } from './Condition.tsx';
import { flip, useHud } from './hud.ts';
import { BuildIcon, Icon, UnitIcon } from './icons.tsx';

/** Two marks beside a waiting piece: one moves it, the other draws it out. The fingers are handled in view/editor.tsx, so these only show where. */
export function Grips() {
  const pending = useGame(g => g.pending), move = useRef<HTMLElement>(null), far = useRef<HTMLElement>(null);
  useEffect(() => {
    let on = 0; const draw = () => { on = requestAnimationFrame(draw); const g = gripsNow(); for (const [el, at] of [[move.current, g?.move], [far.current, g?.stretch]] as const) if (el) { el.style.visibility = at ? 'visible' : 'hidden'; if (at) { const r = el.parentElement!.getBoundingClientRect(); el.style.transform = `translate(${at[0] - r.left}px,${at[1] - r.top}px)`; } } };
    if (pending) draw(); return () => cancelAnimationFrame(on);
  }, [pending]);
  return pending ? <div className="grips" aria-hidden><i ref={move}><Icon n="grip-move" size={26} /></i><i ref={far} className="far"><Icon n="grip-size" size={24} /></i></div> : null;
}
/** A button that goes on while it is held down. */
function Hold({ n, label, go }: { n: string; label: string; go: () => void }) {
  const t = useRef<ReturnType<typeof setTimeout>>(undefined), stop = () => clearTimeout(t.current); useEffect(() => stop, []);
  const again = () => { go(); t.current = setTimeout(again, 90); };
  return <button type="button" className={`btn ico at-${n}`} aria-label={label} onPointerDown={() => { stop(); t.current = setTimeout(again, 380); }} onPointerUp={stop} onPointerCancel={stop} onPointerLeave={stop} onClick={go}><Icon n={n} size={22} /></button>;
}
/** Under the thumbs while a piece is in hand: small steps on the left, everything else on the right. */
export function Hand({ children }: { children?: ReactNode }) {
  const { pending, tool, snap } = usePick('pending', 'tool', 'snap'), { options, drawer } = useHud(), step = snap ? GRID : .05, go = (x: number, z: number) => () => nudgePending(x * step, z * step);
  return <div className="thumbs">
    <div className="walk" role="group" aria-label="Small steps">{([['away', 'away', 0, 1], ['back', 'left', -1, 0], ['next', 'right', 1, 0], ['closer', 'closer', 0, -1]] as const).map(([n, w, x, z]) => <Hold key={w} n={n} label={`Move ${w}`} go={go(x, z)} />)}</div>
    <div className="cluster">
      <button type="button" className="btn ico in-hand" aria-label="Choose another piece" aria-expanded={drawer} onClick={() => flip('drawer')}><BuildIcon n={tool} size={30} /></button>
      <B n="gear" label="Settings of this piece" on={options} go={() => flip('options')} />{children}
      <B n="close" label="Put it away" go={() => { cancelPending(); useGame.getState().set({ tool: 'select' }); }} />
      <B n="turn" label="Turn" go={() => turnPending()} disabled={!pending} />
      <button type="button" className="go place" disabled={!pending} onClick={placePending}>Place</button>
    </div>
  </div>;
}
/** One card for each kind of soldier. A tap adds them to the others who are selected, a second one lets them go. */
export function Cards({ r, tick }: { r: Recording; tick: number }) {
  useBands(); const bands = useLiving(r, tick), g = useGame.getState(), all = soldiers(r), picked = squadOf(g), on = new Set(picked), kinds = new Map<string, string[]>(); for (const b of all) kinds.set(b.type!, [...(kinds.get(b.type!) ?? []), b.id]); if (!all.length) return null;
  const tap = (ids: string[]) => { const now = ids.every(i => on.has(i)) ? picked.filter(i => !ids.includes(i)) : [...picked, ...ids.filter(i => !on.has(i))]; if (now.length) choose(now); else g.set({ sel: null, squad: [] }); };
  const wind = (ids: string[]) => { const v = windOfBand(r, ids, tick); return v === null ? null : <Meter v={v} tone={{ fresh: 'good', winded: 'warm', spent: 'bad' }[windOf(v)]} label="Stamina" />; };
  return <div className="troop-cards" role="group" aria-label="Your soldiers">
    {kinds.size > 1 && <button type="button" className="btn troop" aria-pressed={picked.length === all.length} aria-label={`Everyone, ${all.length}`} onClick={() => picked.length === all.length ? g.set({ sel: null, squad: [] }) : choose(all.map(b => b.id))}><b>All</b><span className="num">{all.length}</span></button>}
    {[...kinds].map(([k, ids]) => { const n = ids.filter(i => on.has(i)).length, name = MANY[k as UnitKind] ?? RAIDERS[k as Fighter]?.many ?? k; return <button type="button" key={k} className="btn troop" data-some={n > 0 && n < ids.length} aria-pressed={n === ids.length} aria-label={`${ids.length} ${name}`} onClick={() => tap(ids)}><UnitIcon n={k} size={34} /><span className="num">{n && n < ids.length ? `${n}/` : ''}{ids.length}</span>{wind(ids)}</button>; })}
    {bands.map(b => <button type="button" key={b.n} className="btn troop" aria-pressed={b.ids.length === picked.length && b.ids.every(i => on.has(i))} aria-label={`Group ${b.n}, ${b.ids.length}`} onClick={() => chooseBand(b.n)}><b className="num">{b.n}</b><span className="num">{b.ids.length}</span>{wind(b.ids)}</button>)}
  </div>;
}
/** What the selected soldiers can be told, under the right thumb. */
export function Squad() {
  useTick(); const charging = useGame(g => g.charging), forms = useHud(h => h.forms), g = useGame.getState(), ids = squadOf(g), kinds = [...new Set(ids.map(i => i.split('-')[0]))]; if (!ids.length) return null;
  const held = !!g.rec && ids.every(i => { const c = toldLast(g.rec!, i, player.cursor); return c?.type === 'stay' && !!c.hold; }), one = MANY[kinds[0] as UnitKind] ?? RAIDERS[kinds[0] as Fighter]?.many ?? kinds[0];
  return <>
    {forms && ids.length > 1 && <div className="panel form-sheet"><FormBar /></div>}
    <div className="panel told" role="group" aria-label="Selected squad">
      <header><b><span className="num">{ids.length}</span> {kinds.length > 1 ? 'soldiers' : ids.length > 1 ? one : kinds[0]}</b><B n="close" label="Let them go" go={() => g.set({ sel: null, squad: [] })} /></header>
      {ids.length === 1 && g.rec && (kinds[0] === 'vanguard' || kinds[0] === 'demolitionist') &&
        <SteamGauge value={steamAt(g.rec.events, ids[0], player.cursor)} />}
      {ids.length === 1 && g.rec && kinds[0] === 'mountainMage' && <MightGauge value={mightAt(g.rec.events, ids[0], player.cursor)} />}
      {ids.length === 1 && g.rec && kinds[0] === 'stealthGrappler' && <GrapplerTools r={g.rec} id={ids[0]} tick={player.cursor} />}
      <button type="button" className="cmd" aria-pressed={charging} onClick={charge}><Icon n="sally" size={22} /><span>{charging ? 'Pick a place' : 'Attack-move'}</span></button>
      <button type="button" className="cmd" aria-pressed={held} onClick={() => stay(true)}><Icon n="hold" size={22} /><span>Hold</span></button>
      <button type="button" className="cmd" onClick={() => stay()}><Icon n="pause" size={22} /><span>Stop</span></button>
      {ids.length > 1 ? <button type="button" className="cmd" aria-pressed={forms} onClick={() => flip('forms')}><Icon n="group" size={22} /><span>Formation</span></button>
        : <button type="button" className="cmd" onClick={() => flip('card')}><Icon n="eye" size={22} /><span>Details</span></button>}
    </div>
  </>;
}
/** Turning and tilting with buttons, for whoever finds two fingers awkward. */
export const Swing = () => <div className="swing" role="group" aria-label="Turn the view">{([['turn-left', '↺', 'Turn the view left', .4, 0], ['turn-right', '↻', 'Turn the view right', -.4, 0], ['steep', '⤒', 'Look from higher up', 0, 45], ['flat', '⤓', 'Look from lower down', 0, -45]] as const).map(([k, c, label, turn, tilt]) => <button type="button" key={k} className="btn" aria-label={label} title={label} onClick={() => { live.pinch.turn += turn; live.pinch.tilt += tilt; }}><span aria-hidden>{c}</span></button>)}<button type="button" className="btn" aria-label="Look closer" title="Look closer" onClick={() => { live.pinch.k *= .75; }}><span aria-hidden>+</span></button><button type="button" className="btn" aria-label="Look from further away" title="Look from further away" onClick={() => { live.pinch.k /= .75; }}><span aria-hidden>−</span></button></div>;
