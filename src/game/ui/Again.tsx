'use client';
import { armyName, type Army } from '../../sim/armies.ts';
import { usePick } from './bits.tsx';

type Mode = 'survival' | 'long';
/** What a lost siege can go back to: the first wave, and the wave that broke it. Null where nothing was written down. */
export function useAgain(mode: Mode, seed: number | undefined, over = true) {
  const { early, brink } = usePick('early', 'brink'), of = (l: typeof early) => mode === 'survival' ? l.survival && { seed: l.survival.seed, wave: l.survival.wave } : l.long && { seed: l.long.village.seed, wave: l.long.village.wave + 1 };
  const a = of(early), b = of(brink);
  return { first: over && !!a && a.seed === seed, wave: over && b && b.seed === seed && b.wave > 1 ? b.wave : null };
}
/** The ways back, beside whatever else a card offers. */
export function AgainButtons({ mode, seed, over }: { mode: Mode; seed: number | undefined; over?: boolean }) {
  const { retry } = usePick('retry'), { first, wave } = useAgain(mode, seed, over);
  return <>{first && <button type="button" className="btn" title="Start over with the castle, people and stores that went into the first wave" onClick={() => retry(mode)}>Retry from wave 1</button>}
    {wave && <button type="button" className="btn" title="Go back to just before this wave. Practice does not count for your best." onClick={() => retry(mode, true)}>Practice wave {wave}</button>}</>;
}
/** The same two, across the top of a menu. */
export function AgainCards({ mode, seed, place, army, merciless, level }: { mode: Mode; seed: number | undefined; place: string; army?: Army; merciless?: true; level?: string }) {
  const { retry } = usePick('retry'), { first, wave } = useAgain(mode, seed), yard = mode === 'long' ? 'village' : 'castle';
  return <>{first && <button type="button" className="go wide" onClick={() => retry(mode)}>Retry from wave 1<small>{place}, {armyName[army ?? 'classic']}, {merciless ? 'No mercy, ' : ''}{level}, with the {yard} that met the first wave</small></button>}
    {wave && <button type="button" className="btn wide" onClick={() => retry(mode, true)}>Practice wave {wave}<small>Go back to just before the wave you lost. Does not count for your best.</small></button>}</>;
}
