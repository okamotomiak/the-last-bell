import { useState } from 'react';
import { BEAR } from '../../sim/bearCombat.ts';
import { guidePicture } from '../portraits.ts';
import { bearAxes, bearMatchups, bearStats } from './bearStats.ts';
import { entryOf } from './entries.ts';

const point = (index: number, fraction: number) => {
  const angle = index * Math.PI * 2 / bearAxes.length;
  const radius = Math.min(1, fraction) * 76;
  return { x: 180 + Math.sin(angle) * radius, y: 114 - Math.cos(angle) * radius };
};
const polygon = (ring?: number) => bearAxes.map(({ ratio }, i) => {
  const { x, y } = point(i, ring ?? ratio);
  return `${x},${y}`;
}).join(' ');

function Radar() {
  return <figure className="bear-radar" aria-label="Base combat stats. Farther out means higher. See Stats for the scale.">
    <svg viewBox="0 0 360 218" aria-hidden="true">
      <g stroke="var(--rule)" fill="none">
        {[1, .8, .6, .4, .2].map(r => <polygon key={r} points={polygon(r)} fill="#cea052" fillOpacity=".07" />)}
        {bearAxes.map(({ label }, i) => {
          const { x, y } = point(i, 1);
          return <line key={label} x1="180" y1="114" x2={x} y2={y} />;
        })}
      </g>
      <polygon points={polygon()} stroke="#93380f" strokeWidth="2.5" fill="#de681f" fillOpacity=".55" />
      {bearAxes.map(({ label, ratio }, i) => {
        const { x, y } = point(i, ratio);
        return <circle key={label} cx={x} cy={y} r="4" fill="#ffe6a0" stroke="#792906" strokeWidth="2" />;
      })}
    </svg>
    {bearAxes.map(({ label, value }) => <div key={label}>{label}<strong>{value}</strong></div>)}
  </figure>;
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
    {radar ? <Radar /> : <div className="bear-numbers">
      <dl>
        {(['Speed', 'Range', 'Attack interval', 'Damage'] as const).map(label =>
          <div key={label}><dt>{label}</dt><dd>{bearStats[label]}</dd></div>)}
        <div><dt>Against a braced target</dt><dd>{BEAR.bracedDamage} HP</dd></div>
      </dl>
      <p>Values are for a healthy bear’s normal swipe. A running charge can pin a target for two bites.</p>
      <p><b>Radar scale</b> · The outer ring marks 12 HP, 5 m/s, 3 m of reach, 2 swipes per second and 4 damage.</p>
    </div>}
    <Matchups go={go} />
  </section>;
}
