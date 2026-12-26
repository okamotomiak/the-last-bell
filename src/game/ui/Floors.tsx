'use client';
// Which floors of the castle are shown. It is only there once a castle has a floor to look under.
import { floorsOf } from '../floors.ts';
import { camOf, useGame } from '../store.ts';
import { usePick } from './bits.tsx';

export function Floors() {
  const { bp, up, set } = usePick('bp', 'up', 'set'), cam = useGame(camOf), n = floorsOf(bp).length; if (!n || cam !== 'free') return null;
  const now = up === null || up >= n ? null : up, floor = (to: number | null, text: string, label: string) => <button key={text} type="button" className="btn" aria-pressed={now === to} aria-label={label} title={label} onClick={() => set({ up: to })}>{text}</button>;
  return <div className="panel floors" role="toolbar" aria-label="Floors shown"><small>Floors</small>{floor(null, 'All', 'Show the whole castle')}{Array.from({ length: n }, (_, i) => n - 1 - i).map(i => floor(i, i ? `${i}` : 'Ground', i ? `Show nothing above floor ${i}` : 'Show only the ground floor'))}</div>;
}
