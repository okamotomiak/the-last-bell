import { useRef, useState } from 'react';
import { BEAR } from '../../sim/bearCombat.ts';
import { guidePicture } from '../portraits.ts';
import { bearMatchups, bearStats } from './bearStats.ts';
import { entryOf } from './entries.ts';
import { statIcons } from './statIcons.ts';
import { CombatRadar } from './CombatRadar.tsx';

function CombatNumbers() {
  const [active, setActive] = useState<string>();
  // The game blurs buttons before click. Remember the open tip at touch-down.
  const tappedOpen = useRef(false);
  const values = { ...bearStats, 'Damage against a braced target': `${BEAR.bracedDamage} HP` };
  return <div className="bear-numbers">
    <div className="guide-stat-grid" role="group" aria-label="Combat stats">
      {(Object.keys(statIcons) as (keyof typeof statIcons)[]).map(label =>
        <button type="button" key={label} aria-label={`${label}, ${values[label]}`}
          onPointerDown={e => { tappedOpen.current = e.pointerType !== 'mouse' && active === label; }}
          onPointerEnter={e => { if (e.pointerType === 'mouse') setActive(label); }}
          onPointerLeave={e => { if (e.pointerType === 'mouse') setActive(undefined); }}
          onFocus={e => { if (e.currentTarget.matches(':focus-visible')) setActive(label); }}
          onBlur={() => setActive(undefined)}
          onClick={e => {
            if (e.detail && tappedOpen.current) {
              setActive(undefined);
            } else {
              e.currentTarget.focus({ preventScroll: true });
              setActive(label);
            }
          }}>
          <img src={statIcons[label]} alt="" width={36} height={36} />
          {values[label]}
          {active === label && <span role="tooltip">{label}</span>}
        </button>)}
    </div>
    <p>Values are for a healthy bear’s normal swipe. A running charge can pin a target for two bites.</p>
  </div>;
}

function Matchups({ go }: { go: (id: string) => void }) {
  const [selected, select] = useState<string>();
  const units = bearMatchups.flatMap(group => group.units);
  const choice = units.find(unit => unit.id === selected);
  return <div className="bear-matchups">
    {bearMatchups.map(({ title, side, units }) => <div key={side} className={side} role="group" aria-label={title}>
      <h4>{title}</h4>
      {units.map(({ id, reason }) => <button key={id} type="button" aria-label={entryOf(id).name}
        aria-expanded={selected === id} aria-describedby={`bear-match-${id}`}
        onClick={() => select(selected === id ? undefined : id)}>
        <img src={guidePicture(id)!} alt="" width={48} height={48} />
        <span role="tooltip" id={`bear-match-${id}`}><b>{entryOf(id).name}</b> · {reason}</span>
      </button>)}
    </div>)}
    {choice && <div className="bear-match-note">
      <button type="button" onClick={() => go(choice.id)}>{entryOf(choice.id).name} →</button> {choice.reason}
    </div>}
  </div>;
}

export function BearCombatPanel({ go }: { go: (id: string) => void }) {
  const [radar, showRadar] = useState(true);
  return <section className="bear-combat" aria-label="Bear in combat">
    <div className="bear-heading">
      <h3>In combat</h3>
      <div role="group" aria-label="View combat stats">
        <button type="button" aria-pressed={radar} onClick={() => showRadar(true)}>Radar</button>
        <button type="button" aria-pressed={!radar} onClick={() => showRadar(false)}>Stats</button>
      </div>
    </div>
    {radar ? <CombatRadar unit="bear" /> : <CombatNumbers />}
    <Matchups go={go} />
  </section>;
}
