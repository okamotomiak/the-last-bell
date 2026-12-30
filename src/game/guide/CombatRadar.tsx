import { useState } from 'react';
import { combatAxes, combatProfiles, type CombatId } from './combatProfiles.ts';
import { entryOf } from './entries.ts';

const options = [
  ['people', 'Your people'], ['mechanisms', 'Animals'], ['raiders', 'Raiders'],
].map(([group, name]) => ({
  name, ids: (Object.keys(combatProfiles) as CombatId[]).filter(id => entryOf(id).group === group)
    .sort((a, b) => entryOf(a).name.localeCompare(entryOf(b).name, 'en')),
}));
type Axes = ReturnType<typeof combatAxes>;
const cx = 180, cy = 124;
const point = (axes: Axes, index: number, fraction: number) => {
  const angle = index * Math.PI * 2 / axes.length;
  const radius = Math.min(1, fraction) * 78;
  return { x: cx + Math.sin(angle) * radius, y: cy - Math.cos(angle) * radius };
};
const ring = (axes: Axes, radius: number) => axes.map((_, i) => {
  const { x, y } = point(axes, i, radius);
  return `${x},${y}`;
}).join(' ');

function Profile({ axes, compare = false }: { axes: Axes; compare?: boolean }) {
  // Open the outline at an unavailable stat. A missing score or rate is
  // neither a measured zero nor a point interpolated from adjacent stats.
  const gap = axes.findIndex(a => a.ratio === null);
  const dots = axes.flatMap((_, n) => {
    const i = (gap + 1 + n) % axes.length;
    const { ratio, label } = axes[i];
    return ratio === null ? [] : [{ ...point(axes, i, ratio), label }];
  });
  const path = dots.map(({ x, y }, n) => `${n ? 'L' : 'M'}${x},${y}`).join(' ');
  return <>
    <path d={path + (gap < 0 ? 'Z' : `L${cx},${cy}Z`)} fill={compare ? '#177e83' : '#de681f'} fillOpacity={compare ? .16 : .55} />
    <path d={path + (gap < 0 ? 'Z' : '')} fill="none" stroke={compare ? '#125b62' : '#93380f'}
      strokeWidth="2.5" strokeDasharray={compare ? '5 3' : undefined} />
    {dots.map(({ label, x, y }) => compare
      ? <rect key={label} x={x-3} y={y-3} width="6" height="6" fill="#125b62" stroke="#fff4d2" />
      : <circle key={label} cx={x} cy={y} r="3.5" fill="#ffe6a0" stroke="#792906" strokeWidth="2" />)}
  </>;
}

export function CombatRadar({ unit }: { unit: CombatId }) {
  const [compare, setCompare] = useState<CombatId | ''>('');
  const axes = combatAxes(combatProfiles[unit]);
  const other = compare && combatAxes(combatProfiles[compare]);
  const name = entryOf(unit).name;
  return <figure className="combat-radar" aria-label="Base combat stats on fixed scales. Farther out means higher.">
    <div className={other ? 'radar-plot comparing' : 'radar-plot'}>
      <svg viewBox={`0 0 ${2 * cx} ${2 * cy}`} aria-hidden="true">
        <g stroke="var(--rule)" fill="none">
          {[1, .8, .6, .4, .2].map(r => <polygon key={r} points={ring(axes, r)} fill="#cea052" fillOpacity=".07" />)}
          {axes.map(({ label }, i) => {
            const { x, y } = point(axes, i, 1);
            return <line key={label} x1={cx} y1={cy} x2={x} y2={y} />;
          })}
        </g>
        <Profile axes={axes} />
        {other && <Profile axes={other} compare />}
      </svg>
      {axes.map(({ label, value }, i) => <div key={label}>
        {label}
        <strong aria-label={`${name} ${label} ${value}`}>{value}</strong>
        {other && <strong aria-label={`${entryOf(compare).name} ${label} ${other[i].value}`}>{other[i].value}</strong>}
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
