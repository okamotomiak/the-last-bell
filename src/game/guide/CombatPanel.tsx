import { useRef, useState } from 'react';
import { guidePicture } from '../portraits.ts';
import { entryOf, type Entry } from './entries.ts';
import { type Measure, type ScoreFacts } from './entryStats.ts';
import { attackNotes, hasProfile } from './combatProfiles.ts';
import { PowerCard } from './Power.tsx';
import { CombatRadar } from './CombatRadar.tsx';
import { matchups } from './matchups.ts';

export function StatStrip({ values, primary = false }: { values: Measure[]; primary?: boolean }) {
  const [active, setActive] = useState<string>();
  // The game blurs buttons before click. Remember the open tip at touch-down.
  const tappedOpen = useRef(false);
  if (!values.length) return null;
  return <div className={primary ? 'guide-stat-grid entry-stats' : 'guide-stat-grid'} data-count={values.length}
    role="group" aria-label={primary ? 'Key facts' : 'Combat stats'}>
    {values.map(({ label, image, value }) =>
      <button type="button" key={label} aria-label={label + ', ' + value}
        onPointerDown={e => { tappedOpen.current = e.pointerType !== 'mouse' && active === label; }}
        onPointerEnter={e => { if (e.pointerType === 'mouse') setActive(label); }}
        onPointerLeave={e => { if (e.pointerType === 'mouse') setActive(undefined); }}
        onFocus={e => { if (e.currentTarget.matches(':focus-visible')) setActive(label); }}
        onBlur={() => setActive(undefined)}
        onClick={e => {
          if (e.detail && tappedOpen.current) setActive(undefined);
          else {
            e.currentTarget.focus({ preventScroll: true });
            setActive(label);
          }
        }}>
        <img src={image} alt="" width={36} height={36} />
        <span>{value}</span>
        {active === label && <span role="tooltip">{label}</span>}
      </button>)}
  </div>;
}

function Matchups({ id, go }: { id: string; go: (id: string) => void }) {
  const [selected, select] = useState<string>();
  const groups = matchups(id);
  const choice = groups.flatMap(group => group.units).find(unit => unit.id === selected);
  if (!groups.length) return null;
  return <div className="entry-matchups" data-groups={groups.length}>
    {groups.map(({ title, side, units }) => <div key={side} className={side} role="group" aria-label={title}>
      <h4>{title}</h4>
      {units.map(({ id, reason }) => <button key={id} type="button" aria-label={entryOf(id).name}
        aria-expanded={selected === id} aria-describedby={'match-' + id}
        onClick={() => select(selected === id ? undefined : id)}>
        <img src={guidePicture(id)!} alt="" width={48} height={48} />
        <span role="tooltip" id={'match-' + id}><b>{entryOf(id).name}</b> · {reason}</span>
      </button>)}
    </div>)}
    {choice && <div className="entry-match-note">
      <button type="button" onClick={() => go(choice.id)}>{entryOf(choice.id).name} →</button> {choice.reason}
    </div>}
  </div>;
}

export function CombatPanel({ entry, stats, power, go }: { entry: Entry; stats: Measure[]; power?: ScoreFacts; go: (id: string) => void }) {
  const { id, name } = entry;
  const [radar, showRadar] = useState(true);
  const comparable = hasProfile(id);
  return <>
    {comparable ? <section className="entry-combat" aria-label={name + ' in combat'}>
      <div className="entry-heading">
        <h3>In combat</h3>
        <div role="group" aria-label="View combat stats">
          <button type="button" aria-pressed={radar} onClick={() => showRadar(true)}>Radar</button>
          <button type="button" aria-pressed={!radar} onClick={() => showRadar(false)}>Stats</button>
        </div>
      </div>
      {/* Keep the comparison when checking the exact interval on the Stats tab. */}
      <div hidden={!radar}><CombatRadar unit={id} /></div>
      {!radar && <div className="entry-numbers">
        <StatStrip values={stats} />
        {attackNotes[id] && <p>{attackNotes[id]}</p>}
      </div>}
    </section> : <StatStrip values={stats} />}
    <Matchups id={id} go={go} />
    {power && <PowerCard id={id} {...power} showScore={!radar} go={go} />}
  </>;
}
