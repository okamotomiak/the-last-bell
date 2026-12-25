import { GROUNDS, groundOf, type SurvivalMap } from '../../sim/survivalMaps.ts';

/** Pictures of the grounds from above, taken in the game by scripts/map-pictures.mjs: the bell at the top, raiders from below. */
export function MapPicker({ map, choose }: { map: SurvivalMap; choose: (value: SurvivalMap) => void }) {
  return <fieldset className="army-picker map-picker">
    <legend>Map</legend>
    <div>{GROUNDS.map(g => <button key={g.id} type="button" aria-pressed={map === g.id} onClick={() => choose(g.id)}><img src={`/ui/maps/${g.id}.webp`} width="100" height="120" alt="" />{g.name}</button>)}</div>
    <p aria-live="polite">{groundOf(map).note}</p>
  </fieldset>;
}
