'use client';
// Buttons for groups of soldiers and for the formations they stand in.
import { places, SHAPES, usualWidth, widens, type Shape } from '../../sim/formations.ts';
import { bandName, bandOf, chooseBand, drillOf, formUp, regroupSoldiers, SHAPE, shapeName, useBands, useLiving, wheelAbout, widen } from '../bands.ts';
import { indexOf, windAt, type Recording } from '../recording.ts';
import { windOf } from '../../sim/wind.ts';
import { squadOf } from '../squad.ts';
import { useGame } from '../store.ts';
import { Kbd, Meter, useKey } from './bits.tsx';
import { Icon } from './icons.tsx';

/** The shape itself, drawn from the places people really take. The front is at the top. */
function Glyph({ shape }: { shape: Shape }) {
  const all = places(shape, shape === 'wedge' ? 6 : shape === 'line' ? 5 : 8), x = all.map(p => -p.left), y = all.map(p => -p.ahead), mid = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2, size = Math.max(...x) - Math.min(...x), k = 17 / Math.max(3.4, size, Math.max(...y) - Math.min(...y));
  return <svg aria-hidden viewBox="0 0 22 22" width={22} height={22} fill="currentColor">{all.map((_, i) => <circle key={i} cx={+(11 + (x[i] - mid(x)) * k).toFixed(2)} cy={+(11 + (y[i] - mid(y)) * k).toFixed(2)} r={1.75} />)}</svg>;
}
/** How much wind a group has left between them. Null when nobody in it tires from fighting. */
export function windOfBand(r: Recording, ids: readonly string[], tick: number) {
  const slot = indexOf(r).slot, all = ids.flatMap(id => { const b = r.bodies[slot.get(id) ?? -1], v = b && windAt(r, b, tick); return typeof v === 'number' ? [v] : []; });
  return all.length ? all.reduce((a, v) => a + v, 0) / all.length : null;
}
const WIND_WORD = { fresh: ['Fresh', 'good'], winded: ['Winded', 'warm'], spent: ['Spent', 'bad'] } as const;
/** Stamina in words and as a bar, for one soldier or the average of several. */
export function Stamina({ v }: { v: number | null }) {
  if (v === null) return null; const [word, tone] = WIND_WORD[windOf(v)];
  return <div className="wind"><span>Stamina <b className={tone}>{Math.round(v * 100)}%</b> {word}</span><Meter v={v} tone={tone} label="Stamina" /></div>;
}
/** One button for each group, there as long as somebody in it stands. */
export function BandBar({ r, tick }: { r: Recording; tick: number }) {
  const list = useLiving(r, tick), sel = useGame(g => g.sel), squad = useGame(g => g.squad); if (!list.length) return null; const now = sel && bandOf(squadOf({ phase: 'run', sid: useGame.getState().sid, rec: r, sel, squad }), list);
  return <div className="bands" role="group" aria-label="Groups">{list.map(b => { const kinds = [...new Set(b.ids.map(i => i.split('-')[0]))], name = bandName(b.ids, r), wind = windOfBand(r, b.ids, tick); return (
    <button type="button" key={b.n} className="btn" aria-pressed={now === b} title={`Group ${b.n}: ${b.ids.length} ${name}${b.drill ? `, ${shapeName(b.drill.shape, kinds).toLowerCase()}` : ''} (Shift ${b.n}). Press twice to look at them`} aria-label={`Group ${b.n}, ${b.ids.length} ${name}`} onClick={() => chooseBand(b.n)}>
      <b className="num">{b.n}</b><Icon n={kinds.length === 1 ? kinds[0] : 'people'} size={20} /><span className="num">{b.ids.length}</span>{wind !== null && <Meter v={wind} tone={WIND_WORD[windOf(wind)][1]} label={`Stamina of group ${b.n}`} />}</button>); })}</div>;
}
/** Group, the formations, and turning or widening the one they are in. */
export function FormBar() {
  useBands(); const g = useGame.getState(), ids = squadOf(g), turnKey = useKey('shape'); if (ids.length < 2) return null; const band = bandOf(ids), d = drillOf(ids), kinds = [...new Set(ids.map(i => i.split('-')[0]))], wide = d && widens(d.shape) ? Math.min(ids.length, d.wide ?? usualWidth(d.shape, ids.length)) : 0;
  return <div className="forms" role="group" aria-label="Formation">
    <button type="button" className="btn" aria-pressed={!!band} onClick={regroupSoldiers} title={band ? `Take group ${band.n} apart` : 'Keep them together as a group with a number'}><Icon n={band ? 'ungroup' : 'group'} size={18} /> {band ? `Ungroup ${band.n}` : 'Group'}<Kbd k="band" /></button>
    {SHAPES.map(s => <button type="button" key={s} className="btn form" aria-pressed={d?.shape === s} aria-label={shapeName(s, kinds)} title={SHAPE[s].line} onClick={() => formUp(s)}><Glyph shape={s} /><span>{shapeName(s, kinds)}</span></button>)}
    {d && <><button type="button" className="btn" aria-label="Turn the formation left" title="Turn left" onClick={() => wheelAbout(Math.PI / 4)}><span aria-hidden>↺</span></button><button type="button" className="btn" aria-label="Turn the formation right" title={`Turn right${turnKey ? `. Shift ${turnKey} turns left` : ''}`} onClick={() => wheelAbout(-Math.PI / 4)}><span aria-hidden>↻</span></button></>}
    {wide > 0 && <><button type="button" className="btn" disabled={wide <= 1} aria-label="Narrower" title="Narrower and deeper" onClick={() => widen(-1)}>−</button><span className="num abreast" title="How many stand side by side">{wide} wide</span><button type="button" className="btn" disabled={wide >= ids.length} aria-label="Wider" title="Wider and thinner" onClick={() => widen(1)}>+</button></>}
  </div>;
}
