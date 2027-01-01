'use client';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { defenderCount, UNIT_SPEC, type Fighter } from '../../sim/model.ts';
import { heightOf, isTower, LOWEST, TALLEST, towerBuild } from '../../sim/belfry.ts';
import { COMPANIES, INFERNAL } from '../../sim/roster.ts';
import { pickTool } from '../actions.ts';
import { isUnitTool } from '../editing.ts';
import { DIALS, PRESETS, compareRuns } from '../../sim/simulator.ts';
import { findLocations, locationName, siteOf, type Location } from '../sandboxMaps.ts';
import { bodies, enginePrice, tallness, ENEMY, LIMIT, SIEGE0, MAX_SECONDS, TROOPS, headcount, heads, maxGap, setWaves, type Siege } from '../siege.ts';
import { keep, useGame, type Slot } from '../store.ts';
import { ENEMIES, RAIDERS, dialWords, runSummary, sameDials } from '../story.ts';
import { B, Check, Count, Seg, Slide, usePick } from './bits.tsx';
import { Icon, UnitIcon } from './icons.tsx';

const setDials = (dials: Record<string, number>) => { useGame.setState({ dials }); keep('dials', dials); };
/** How many storeys a siege tower has, the walls its ramp reaches and what it costs with everybody who comes with it. */
function TowerHeight({ e, room, go }: { e: Siege['engines'][number]; room: number; go: (storeys: number) => void }) {
  if (!isTower(e.type)) return null;
  const type = e.type, now = heightOf(type, e.storeys), [from, to] = towerBuild(type, now).rise;
  const fits = Array.from({ length: TALLEST[type] - LOWEST[type] + 1 }, (_, i) => LOWEST[type] + i).filter(n => n <= now || bodies(type, n) - bodies(type, now) <= room);
  return <div className="tower-height"><div className="row"><span>Storeys</span><Seg label={`Storeys of ${ENEMIES[type].name}`} value={now} of={fits.map(n => [n, String(n)] as const)} go={go} /></div>
    <p className="dim">For walls of {from.toFixed(1)} to {to.toFixed(1)} m. <b className="num">{enginePrice(type, now)}</b> credits with everybody.</p></div>;
}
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
const minutes = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** When the later waves come, and a warning if the player has since made the battle too short for them. */
const arrivals = (x: Siege) => {
  const at = Array.from({ length: x.waves - 1 }, (_, i) => (i + 1) * x.gap);
  return `${at.length > 1 ? 'Later waves come' : 'The second wave comes'} at ${at.map(minutes).join(' and ')}. ${at.at(-1)! >= x.duration ? `The battle ends at ${minutes(x.duration)}, so raise Length under Ending.` : `The battle lasts ${minutes(x.duration)}.`}`;
};
const FAR: Record<string, readonly (readonly [-1 | 0 | 1, string])[]> = { all: [[-1, 'Left'], [0, 'Middle'], [1, 'Right']] };
function LocationPicker({ current, choose }: { current: Location; choose: (id: Location) => void }) {
  const id = useId(), input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState<string | null>(null);
  const [cursor, setCursor] = useState<Location | null>(null);
  const open = query !== null;
  const groups = open ? findLocations(query) : [];
  const matches = groups.flatMap(group => group.maps);
  const index = Math.max(0, matches.findIndex(m => m.id === cursor));
  const active = matches[index]?.id;
  const optionId = (key: Location) => id + '-' + key;

  useLayoutEffect(() => {
    if (active) document.getElementById(id + '-' + active)?.scrollIntoView({ block: 'nearest' });
  }, [id, active, query]);

  function select(map: Location) {
    input.current?.blur();
    if (map !== current) choose(map);
  }
  return <div className="siege-location">
    <label htmlFor={id}>Location</label>
    <input id={id} ref={input} type="search" role="combobox" placeholder="Search maps…" autoComplete="off"
      aria-expanded={open} aria-autocomplete="list" aria-controls={open ? id + '-list' : undefined}
      aria-activedescendant={active && optionId(active)}
      value={query ?? locationName(current)}
      onFocus={() => { setQuery(''); setCursor(current); }}
      onBlur={() => setQuery(null)}
      onChange={e => { setQuery(e.target.value); setCursor(null); }}
      onKeyDown={e => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === 'Escape') { e.preventDefault(); e.currentTarget.blur(); }
        if (e.key === 'Enter') { e.preventDefault(); if (active) select(active); }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          const step = e.key === 'ArrowDown' ? 1 : -1;
          if (matches.length) setCursor(matches[(index + step + matches.length) % matches.length].id);
        }
      }} />
    {open && <div className="map-results scroll" onMouseDown={e => e.preventDefault()}>
      <div id={id + '-list'} role="listbox" aria-label="Maps">
        {groups.map(({ label, maps }) => <div key={label} role="group" aria-label={label}>
          <h3>{label}</h3>
          {maps.map(({ id: key, name }) => <div key={key} role="option" id={optionId(key)}
            aria-selected={key === active} aria-current={key === current} onClick={() => select(key)}>{name}</div>)}
        </div>)}
      </div>
      {!matches.length && <p role="status">No matching maps</p>}
    </div>}
  </div>;
}
const hostGroup = COMPANIES.findIndex(c => c.kinds === INFERNAL);
export function SiegeEditor({ sky = true }: { sky?: boolean }) {
  const { siege: x, setSiege: put, editGround, setLocation, clearMap, set } = usePick('siege', 'setSiege', 'editGround', 'setLocation', 'clearMap', 'set'), n = headcount(x), room = LIMIT.people - n, w = x.weather, st = x.stones, stone = (p: Partial<NonNullable<Siege['stones']>>) => put({ stones: { ...st!, ...p } });
  const { bp, tool } = usePick('bp','tool');
  const [team,setTeam] = useState(0), [groups,setGroups] = useState([x.location === 'infernal' ? hostGroup : 1, 0]);
  const castle = siteOf(x.location)?.field.fixed;
  const defending = team===1, company = groups[team];
  const count = (t:Fighter) => defending ? bp.units.filter(u=>u.kind===t).length : x.people[t];
  return (
    <>
      <LocationPicker current={x.location ?? 'yard'} choose={location => {
        if (location === 'infernal') setGroups(prev => [hostGroup, prev[1]]);
        void setLocation(location);
      }} />
      <div className="map-tools"><button type="button" className="btn" onClick={() => set({ dialog: 'drafts' })} title="Save this map, or load one you saved">Save or load</button><button type="button" className="btn" onClick={clearMap} title={x.location ? 'Remove all defenses, soldiers and engines. Keep the terrain.' : 'Remove the castle, every soldier on both sides, the engines, rocks and moat'}>Clear map</button></div>
      <div className="sandbox-roster">
        <Seg label="Team" value={team} of={[[0,<><span className="team-diamond" aria-hidden="true"/> Attackers</>],[1,<><span className="team-circle" aria-hidden="true"/> Defenders</>]]} go={next => {
          setTeam(next);
          if (!next && isUnitTool(tool)) pickTool('select');
        }} />
        <div className="row">
          {defending ? <span className="num">{defenderCount(bp.units)} / {LIMIT.people} with riders</span> :
            <><span className="num">{n} / {LIMIT.people} with crew</span><button type="button" className="btn" disabled={!n}
              onClick={() => put({ people: Object.fromEntries(TROOPS.map(t=>[t,0])) as Siege['people'], engines:[] })} title="Remove all attacking troops and siege engines">Clear army</button></>}
        </div>
        <span className="dim">{defending ? 'Pick a defender, then click in the yard.' : 'Shift-click + or − for 5 at once. Double-click a number to type it.'}</span>
        <div className="companies" role="group" aria-label="Troop group">
          {COMPANIES.map(({name,kinds},i)=>{
            const total = kinds.reduce((sum:number,t)=>sum+count(t),0);
            return <button type="button" key={name} className="btn" aria-pressed={company===i}
              onClick={()=>setGroups(prev=>prev.map((c,j)=>team===j?i:c))}>
              {name}{total>0 && <b className="num">{total}</b>}
            </button>;
          })}
        </div>
        {!defending && company === hostGroup && x.location !== 'infernal' &&
          <button type="button" className="btn wide" onClick={() => setLocation('infernal')}
            title="Open the Infernal Host map with all ten attackers and a garrison. Undo returns to your yard.">
            <UnitIcon n="pitLord" size={26}/>Load example battle
          </button>}
        {COMPANIES[company].kinds.map(t=>{
          const a=RAIDERS[t], spec=UNIT_SPEC[t];
          const badge=<UnitIcon n={t} size={26} />;
          return defending ? <button type="button" className="btn place-defender" key={t} aria-label={'Place '+spec.name}
            title={spec.blurb} aria-pressed={tool===t} onClick={()=>pickTool(tool===t?'select':t)}>
            {badge}<span>{spec.name}</span><b className="num">{count(t)||'+'}</b>
          </button> :
            <Count key={t} shiftStep={5} icon={t} badge={badge} label={a.many[0].toUpperCase()+a.many.slice(1)} value={x.people[t]}
              max={x.people[t]+Math.floor(Math.max(0,room)/heads(t))} go={v=>put({people:{...x.people,[t]:v}})} />;
        })}
      </div>
      {!defending && <><details className="fold" open><summary>Attack timing</summary>
        <div className="row"><span>Waves</span><Seg label="Waves" value={x.waves} of={[[1, '1'], [2, '2'], [3, '3']]} go={waves => put(setWaves(x, { waves }))} /></div>{x.waves > 1 && <Slide label="Time between waves" value={x.gap} min={4} max={maxGap(x.waves)} step={1} unit="s" help={arrivals(x)} go={gap => put(setWaves(x, { gap }))} />}</details>
      <details className="fold" open><summary>Engines</summary>{x.engines.map((e, i) => <div key={i} className="engine"><Icon n={e.type} size={22} /><span>{ENEMIES[e.type].name}</span><Seg label={`Place of ${ENEMIES[e.type].name}`} value={e.at} of={FAR.all} go={at => put({ engines: x.engines.map((o, j) => (j === i ? { ...o, at } : o)) })} /><B n="close" label={`Remove ${ENEMIES[e.type].name}`} go={() => put({ engines: x.engines.filter((_, j) => j !== i) })} />{isTower(e.type) && <TowerHeight e={e} room={room} go={storeys => put({ engines: x.engines.map((o, j) => (j === i ? { type: o.type, at: o.at, ...tallness(o.type, storeys) } : o)) })} />}</div>)}
        <div className="chips">{ENEMY.map(t => <button type="button" key={t} className="btn" title={ENEMIES[t].line} disabled={x.engines.length >= LIMIT.engines || room < bodies(t)} onClick={() => put({ engines: [...x.engines, { type: t, at: ([0, -1, 1] as const).find(at => !x.engines.some(e => e.at === at)) ?? 0 }] })}>+ {ENEMIES[t].name}</button>)}</div>{x.engines.length >= LIMIT.engines && <p className="dim">Five engines is as many as the yard can take.</p>}</details>
      <button type="button" className="btn" onClick={() => put(SIEGE0)}>Restore siege defaults</button></>}
      <details className="fold"><summary>{castle ? 'Castle' : 'Ground'}{sky ? ' and weather' : ''}</summary>
        {x.location ? <p className="dim">{castle ? 'The walls can fall in battle. Edit the gates, traps and garrison here.' : 'Build your own defenses on this battlefield.'} Choose Your yard to shape the ground.</p> : <>
        <div className="row wrap"><span>Rock</span><Seg label="Rock" value={x.shape} of={[['open', 'None'], ['mouth', 'A gap'], ['stair', 'A stair'], ['custom', 'Custom']]} go={shape => (shape === 'custom' ? editGround() : put({ shape }))} /></div>
        {x.shape === 'custom' && <div className="row"><span className="dim">{x.rocks.length} {x.rocks.length === 1 ? 'rock' : 'rocks'}</span><button type="button" className="btn" onClick={editGround}>Edit ground</button></div>}<Check on={x.moat} go={moat => put({ moat })}>A moat in front</Check><Check on={x.large} go={large => put({ large })}>Larger courtyard</Check></>}
        {sky && <><Slide label="Rain" value={w.rain} min={0} max={1} step={0.1} go={rain => put({ weather: { ...w, rain } })} /><Slide label="Wind to the right" value={w.wind[0]} min={-15} max={15} step={1} unit="m/s" go={v => put({ weather: { ...w, wind: [v, w.wind[1]] } })} /><Slide label="Wind from the bell" value={w.wind[1]} min={-15} max={15} step={1} unit="m/s" go={v => put({ weather: { ...w, wind: [w.wind[0], v] } })} /></>}
        <div className="chips" role="group" aria-label="Light">{([['dawn', 'Dawn'], ['day', 'Day'], ['dusk', 'Dusk'], ['night', 'Night'], ['storm', 'Storm']] as const).map(([k, name]) => <button type="button" key={k} className="btn" aria-pressed={w.sky === k} onClick={() => put({ weather: { ...w, sky: k } })}>{name}</button>)}</div></details>
      <details className="fold"><summary>Ending</summary><Check on={x.bell} go={bell => put({ bell })}>The bell can be lost</Check><Slide label="Length" value={x.duration} min={10} max={MAX_SECONDS} step={5} unit="s" go={duration => put({ duration })} /></details>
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
      {c && <><p className="sentence">{c.sentence}</p><table className="versus"><thead><tr><th /><th>A</th><th>B</th></tr></thead><tbody>{c.rows.filter(r => r.label !== 'Outcome' || a?.rec.scenario.objective || b?.rec.scenario.objective).map(r => <tr key={r.label}><th>{r.label}</th><td data-better={r.better === 'a'}>{r.a}</td><td data-better={r.better === 'b'}>{r.b}</td></tr>)}</tbody></table></>}
      <h3>Same castle, as Run {other.toUpperCase()}</h3><div className="chips">{PRESETS.filter(p => !lab[slot] || !sameDials(p.values, lab[slot]!.dials)).map(p => <button type="button" key={p.name} className="btn" title={p.description} onClick={() => rerun(p.values)}>{p.name}</button>)}</div>
    </section>
  );
}
