'use client';
import { DIALS, PRESETS, compareRuns } from '../../sim/simulator.ts';
import { CREW, ENEMY, LIMIT, SIEGE0, TROOPS, headcount, type Siege } from '../siege.ts';
import { useGame, type Slot } from '../store.ts';
import { ENEMIES, RAIDERS, runSummary } from '../story.ts';
import { B, Check, Count, Seg, Slide, usePick } from './bits.tsx';
import { Icon } from './icons.tsx';
import { keep } from '../store.ts';

const setDials = (dials: Record<string, number>) => { useGame.setState({ dials }); keep('dials', dials); };
const sameDials = (a: Record<string, number>, b: Record<string, number>) => DIALS.every(d => (a[d.key] ?? d.def) === (b[d.key] ?? d.def));
export const dialWords = (v: Record<string, number>) => PRESETS.find(p => sameDials(p.values, v))?.name ?? (DIALS.filter(d => (v[d.key] ?? d.def) !== d.def).slice(0, 3).map(d => `${d.label} ${+(v[d.key]).toFixed(2)}${d.unit && d.unit !== '×' ? ` ${d.unit}` : d.unit}`).join(', ') || 'Usual rules');
const Slots = () => { const { slot, lab, set } = usePick('slot', 'lab', 'set'); return <Seg<Slot> label="Next run is kept as" value={slot} of={(['a', 'b'] as const).map(k => [k, `Run ${k.toUpperCase()}${lab[k] ? ' ✓' : ''}`] as const)} go={k => set({ slot: k })} />; };
export function Dials() {
  const dials = useGame(g => g.dials);
  return (
    <>
      <p className="dim">Run the same castle twice with different rules, then compare.</p><Slots />
      <h3>Presets</h3><div className="chips">{PRESETS.map(p => <button type="button" key={p.name} className="btn" title={p.description} aria-pressed={sameDials(p.values, dials)} onClick={() => setDials(p.values)}>{p.name}</button>)}</div>
      {(['World', 'Materials', 'Crowd'] as const).map(g => <details key={g} open={g === 'World'} className="fold"><summary>{g}</summary>{DIALS.filter(d => d.group === g).map(d => <Slide key={d.key} label={d.label} value={dials[d.key] ?? d.def} min={d.min} max={d.max} step={d.step} unit={d.unit} help={d.help} go={v => setDials({ ...useGame.getState().dials, [d.key]: v })} />)}</details>)}
    </>
  );
}
const FAR: Record<string, readonly (readonly [-1 | 0 | 1, string])[]> = { all: [[-1, 'Left'], [0, 'Middle'], [1, 'Right']] };
export function SiegeEditor({ sky = true }: { sky?: boolean }) {
  const { siege: x, setSiege: put } = usePick('siege', 'setSiege'), n = headcount(x), room = LIMIT.people - n, w = x.weather, st = x.stones, stone = (p: Partial<NonNullable<Siege['stones']>>) => put({ stones: { ...st!, ...p } });
  return (
    <>
      <div className="row"><span className="dim">{n} of {LIMIT.people} people</span><button type="button" className="btn" onClick={() => put(SIEGE0)}>Defaults</button></div>
      <details className="fold" open><summary>Raiders</summary>{TROOPS.map(t => <Count key={t} icon={t} label={`${RAIDERS[t].many[0].toUpperCase()}${RAIDERS[t].many.slice(1)}`} value={x.people[t]} max={x.people[t] + Math.max(0, room)} go={v => put({ people: { ...x.people, [t]: v } })} />)}
        <div className="row"><span>Waves</span><Seg label="Waves" value={x.waves} of={[[1, '1'], [2, '2'], [3, '3']]} go={waves => put({ waves })} /></div>{x.waves > 1 && <Slide label="Time between waves" value={x.gap} min={4} max={30} step={1} unit="s" go={gap => put({ gap })} />}</details>
      <details className="fold" open><summary>Engines</summary>{x.engines.map((e, i) => <div key={i} className="engine"><Icon n={e.type} size={22} /><span>{ENEMIES[e.type].name}</span><Seg label={`Place of ${ENEMIES[e.type].name}`} value={e.at} of={FAR.all} go={at => put({ engines: x.engines.map((o, j) => (j === i ? { ...o, at } : o)) })} /><B n="close" label={`Remove ${ENEMIES[e.type].name}`} go={() => put({ engines: x.engines.filter((_, j) => j !== i) })} /></div>)}
        <div className="chips">{ENEMY.map(t => <button type="button" key={t} className="btn" title={ENEMIES[t].line} disabled={x.engines.length >= LIMIT.engines || room < CREW[t]} onClick={() => put({ engines: [...x.engines, { type: t, at: ([0, -1, 1] as const).find(at => !x.engines.some(e => e.type === t && e.at === at)) ?? 0 }] })}>+ {ENEMIES[t].name}</button>)}</div>{x.engines.length >= LIMIT.engines && <p className="dim">Five engines is as many as the yard can take.</p>}</details>
      <details className="fold"><summary>Ground{sky ? ' and weather' : ''}</summary>
        <div className="row"><span>Rock</span><Seg label="Rock" value={x.shape} of={[['open', 'None'], ['mouth', 'A gap'], ['stair', 'A stair']]} go={shape => put({ shape })} /></div><Check on={x.moat} go={moat => put({ moat })}>A moat in front</Check><Check on={x.large} go={large => put({ large })}>Larger courtyard</Check>
        {sky && <><Slide label="Rain" value={w.rain} min={0} max={1} step={0.1} go={rain => put({ weather: { ...w, rain } })} /><Slide label="Wind to the right" value={w.wind[0]} min={-15} max={15} step={1} unit="m/s" go={v => put({ weather: { ...w, wind: [v, w.wind[1]] } })} /><Slide label="Wind from the bell" value={w.wind[1]} min={-15} max={15} step={1} unit="m/s" go={v => put({ weather: { ...w, wind: [w.wind[0], v] } })} /></>}
        <div className="chips" role="group" aria-label="Light">{([['dawn', 'Dawn'], ['day', 'Day'], ['dusk', 'Dusk'], ['night', 'Night'], ['storm', 'Storm']] as const).map(([k, name]) => <button type="button" key={k} className="btn" aria-pressed={w.sky === k} onClick={() => put({ weather: { ...w, sky: k } })}>{name}</button>)}</div></details>
      <details className="fold"><summary>Ending</summary><Check on={x.bell} go={bell => put({ bell })}>The bell can be lost</Check><Slide label="Length" value={x.duration} min={10} max={120} step={5} unit="s" go={duration => put({ duration })} /></details>
      {st && <details className="fold" open><summary>Stones from nowhere</summary><p className="dim">From your older sandbox. New sieges use engines.</p><Slide label="Boulders" value={st.count} min={0} max={8} step={1} go={count => stone({ count })} /><Slide label="Mass" value={st.mass} min={20} max={600} step={10} unit="kg" go={mass => stone({ mass })} /><Slide label="Speed" value={st.speed} min={8} max={30} step={1} unit="m/s" go={speed => stone({ speed })} /><Slide label="First lands" value={st.first} min={3} max={30} step={1} unit="s" go={first => stone({ first })} /><Slide label="Time between" value={st.gap} min={1} max={12} step={1} unit="s" go={gap => stone({ gap })} /><Slide label="Aim left or right" value={st.aim} min={-7} max={7} step={0.5} unit="m" go={aim => stone({ aim })} /><Slide label="Aim height" value={st.height} min={0.2} max={3} step={0.1} unit="m" go={height => stone({ height })} /></details>}
    </>
  );
}
/** Run A and Run B side by side, and the next one in a tap. */
export function Versus() {
  const { lab, slot, watch, rec } = usePick('lab', 'slot', 'watch', 'rec'), { a, b } = lab, other: Slot = slot === 'a' ? 'b' : 'a', c = a && b ? compareRuns(runSummary(a.rec, 'Run A'), runSummary(b.rec, 'Run B')) : null;
  const rerun = (values: Record<string, number>) => { const g = useGame.getState(); setDials(values); g.set({ slot: other }); g.build(); g.start(); };
  return (
    <section>
      <div className="two">{(['a', 'b'] as const).map(k => { const x = lab[k]; return <button type="button" key={k} className="btn" disabled={!x} aria-pressed={!!x && x.rec === rec} onClick={() => x && watch(x.rec)}><b>Run {k.toUpperCase()}</b><small>{x ? dialWords(x.dials) : 'Not run yet'}</small></button>; })}</div>
      {c && <><p className="sentence">{c.sentence}</p><table className="versus"><thead><tr><th /><th>A</th><th>B</th></tr></thead><tbody>{c.rows.map(r => <tr key={r.label}><th>{r.label}</th><td data-better={r.better === 'a'}>{r.a}</td><td data-better={r.better === 'b'}>{r.b}</td></tr>)}</tbody></table></>}
      <h3>Same castle, as Run {other.toUpperCase()}</h3><div className="chips">{PRESETS.filter(p => !lab[slot] || !sameDials(p.values, lab[slot]!.dials)).map(p => <button type="button" key={p.name} className="btn" title={p.description} onClick={() => rerun(p.values)}>{p.name}</button>)}</div>
    </section>
  );
}
