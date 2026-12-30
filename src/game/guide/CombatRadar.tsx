import { useState } from 'react';
import { combatAxes, combatProfiles, type CombatId } from './combatProfiles.ts';
import { entryOf } from './entries.ts';

const options = [
  ['people', 'Your people'], ['mechanisms', 'Animals'], ['raiders', 'Raiders'],
].map(([group, name]) => ({
  name, ids: (Object.keys(combatProfiles) as CombatId[]).filter(id => entryOf(id).group === group)
    .sort((a, b) => entryOf(a).name.localeCompare(entryOf(b).name, 'en')),
}));
const point = (index: number, fraction: number) => {
  const angle = index * Math.PI * 2 / 5;
  const radius = Math.min(1, fraction) * 76;
  return { x: 180 + Math.sin(angle) * radius, y: 114 - Math.cos(angle) * radius };
};
const polygon = (axes: ReturnType<typeof combatAxes>, ring?: number) => axes.map(({ ratio }, i) => {
  const { x, y } = point(i, ring ?? ratio);
  return `${x},${y}`;
}).join(' ');

export function CombatRadar({ unit }: { unit: CombatId }) {
  const [compare, setCompare] = useState<CombatId | ''>('');
  const axes = combatAxes(combatProfiles[unit]);
  const other = compare && combatAxes(combatProfiles[compare]);
  const name = entryOf(unit).name;
  return <figure className="combat-radar" aria-label="Base combat stats on fixed scales. Farther out means higher.">
    <div className={other ? 'radar-plot comparing' : 'radar-plot'}>
      <svg viewBox="0 0 360 218" aria-hidden="true">
        <g stroke="var(--rule)" fill="none">
          {[1, .8, .6, .4, .2].map(r => <polygon key={r} points={polygon(axes, r)} fill="#cea052" fillOpacity=".07" />)}
          {axes.map(({ label }, i) => {
            const { x, y } = point(i, 1);
            return <line key={label} x1="180" y1="114" x2={x} y2={y} />;
          })}
        </g>
        <polygon points={polygon(axes)} stroke="#93380f" strokeWidth="2.5" fill="#de681f" fillOpacity=".55" />
        {other && <polygon points={polygon(other)} stroke="#125b62" strokeWidth="2.5" strokeDasharray="5 3" fill="#177e83" fillOpacity=".16" />}
        {axes.map(({ label, ratio }, i) => {
          const { x, y } = point(i, ratio);
          return <circle key={label} cx={x} cy={y} r="3.5" fill="#ffe6a0" stroke="#792906" strokeWidth="2" />;
        })}
        {other && other.map(({ label, ratio }, i) => {
          const { x, y } = point(i, ratio);
          return <rect key={label} x={x-3} y={y-3} width="6" height="6" fill="#125b62" stroke="#fff4d2" />;
        })}
      </svg>
      {axes.map(({ label, value }, i) => <div key={label}>
        {label}
        <strong aria-label={`${name} ${value}`}>{value}</strong>
        {other && <strong aria-label={`${entryOf(compare).name} ${other[i].value}`}>{other[i].value}</strong>}
      </div>)}
    </div>
    <figcaption>
      <b>{name}</b>
      <select aria-label={`Compare ${name} with another unit`} value={compare} onChange={e => setCompare(e.target.value as CombatId | '')}>
        <option value="">{compare ? 'Clear comparison' : 'Compare with…'}</option>
        {options.map(({ name, ids }) => <optgroup key={name} label={name}>
          {ids.filter(id => id !== unit).map(id => <option key={id} value={id}>{entryOf(id).name}</option>)}
        </optgroup>)}
      </select>
    </figcaption>
  </figure>;
}
