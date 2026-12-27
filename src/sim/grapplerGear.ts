import type { Shot, SimEvent } from './tune.ts';

export const KNIVES = 3;

/** Replay updates can repeat a projectile when it hits. Count each launch once. */
export function gearAt(shots: readonly Shot[], events: readonly SimEvent[], id: string, tick: number) {
  const knives = new Set<number>();
  let hook = 1;
  for (const s of shots) {
    if (s.by !== id || s.born > tick) continue;
    if (s.what === 'knife') knives.add(s.id);
    if (s.what === 'hook') hook = 0;
  }
  const smoke = events.some(e => e.smokeBomb && e.id === id && e.tick <= tick) ? 0 : 1;
  return { knives: Math.max(0, KNIVES - knives.size), hook, smoke };
}
