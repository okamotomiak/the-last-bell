import { GROUNDS, groundOf, type Ground, type SurvivalMap } from '../../sim/survivalMaps.ts';

/** The yard from above, turned the way the camera first shows it, with the bell at the back and raiders in front. Drawn from the same boxes the battle uses. */
function Plan({ of }: { of: Ground }) {
  return <svg viewBox="-14 -11 28 37" aria-hidden="true">
    <rect x="-14" y="-11" width="28" height="37" fill="#5c6b42" />
    {of.moats?.().map((m, i) => <rect key={i} x={m.x0} y={m.z0} width={m.x1 - m.x0} height={m.z1 - m.z0} fill="#4a8fae" />)}
    {of.terrain().map(({ c, h, as }, i) => as === 'tree' ? <circle key={i} cx={c[0]} cy={c[2]} r="1.2" fill="#2f4a26" />
      : <rect key={i} x={c[0] - h[0]} y={c[2] - h[2]} width={2 * h[0]} height={2 * h[2]} rx=".4" fill={h[1] < 1.1 ? '#c9b98f' : '#8b8880'} />)}
    <path d="M-2.4 24.4 0 22 2.4 24.4" fill="none" stroke="#e0785a" strokeWidth=".9" />
    <circle cx="0" cy="-7" r="1.5" fill="#eab965" />
  </svg>;
}
export function MapPicker({ map, choose }: { map: SurvivalMap; choose: (value: SurvivalMap) => void }) {
  return <fieldset className="army-picker map-picker">
    <legend>Map</legend>
    <div>{GROUNDS.map(g => <button key={g.id} type="button" aria-pressed={map === g.id} onClick={() => choose(g.id)}><Plan of={g} />{g.name}</button>)}</div>
    <p aria-live="polite">{groundOf(map).note}</p>
  </fieldset>;
}
