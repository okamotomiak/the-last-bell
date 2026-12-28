interface Shown<M extends string> { id: M; name: string; note: string }
/** Pictures of the grounds from above, taken in the game by scripts/map-pictures.mjs: the bell at the top, raiders from below. */
export function MapPicker<M extends string>({ grounds, folder = '', map, choose }: { grounds: readonly Shown<M>[]; folder?: string; map: M; choose: (value: M) => void }) {
  return <fieldset className="army-picker map-picker">
    <legend>Map <small>· Choose your army and difficulty below ↓</small></legend>
    <div>{grounds.map(g => <button key={g.id} type="button" aria-pressed={map === g.id} onClick={() => choose(g.id)}><img src={`/ui/maps/${folder}${g.id}.webp`} width="100" height="120" alt="" />{g.name}</button>)}</div>
    <p aria-live="polite">{grounds.find(g => g.id === map)?.note}</p>
  </fieldset>;
}
