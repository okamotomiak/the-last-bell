'use client';
import { floorsOf } from '../floors.ts';
import { camOf, useGame } from '../store.ts';
import { usePick } from './bits.tsx';

/** In View, offer a cutaway only when there is a floor to look under. */
export function Floors() {
  const { bp, up, set } = usePick('bp', 'up', 'set'), cam = useGame(camOf);
  const n = floorsOf(bp).length;
  if (!n || cam !== 'free') return null;

  const now = up === null || up >= n ? null : up;
  const floor = (to: number | null, text: string, label: string) => (
    <button key={text} type="button" className="btn" aria-pressed={now === to} aria-label={label} title={label} onClick={() => set({ up: to })}>{text}</button>
  );
  return (
    <div className="view-floors" role="group" aria-label="Floors shown">
      <span>Floors</span>
      <div>
        {floor(null, 'All', 'Show the whole castle')}
        {floor(0, 'Ground', 'Show only the ground floor')}
        {Array.from({ length: n - 1 }, (_, i) => floor(i + 1, String(i + 1), `Show nothing above floor ${i + 1}`))}
      </div>
    </div>
  );
}
