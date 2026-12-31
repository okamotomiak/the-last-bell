// A wave is held, and whoever reached a new level in it throws up his weapon for a moment under a label that says so. Read from the
// recording at one tick, so a replay, a pause and a jump show the same.
import { since, type Recording } from '../recording.ts';

/** In ticks, from the moment the wave is won. All of it fits into what is still recorded after a battle. */
export const CHEER = { after: 14, apart: 26, all: 170 } as const;

/** Who is honoured at this moment, and since when. */
export function honoured(r: Recording, tick: number): { ids: readonly string[]; at: number } | null {
  for (let i = since(r.events, tick + 1) - 1; i >= 0 && tick - r.events[i].tick < CHEER.after + CHEER.apart + CHEER.all; i--) {
    const e = r.events[i]; if (e.raised && e.tick <= tick) return { ids: e.raised, at: e.tick };
  }
  return null;
}
/** How far somebody is through it, 0 to 1. Undefined before and after. They do not all start at once. */
export function cheering(r: Recording, id: string, slot: number, tick: number): number | undefined {
  const h = honoured(r, tick); if (!h || !h.ids.includes(id)) return undefined;
  const u = (tick - h.at - CHEER.after - (slot * 11) % CHEER.apart) / CHEER.all;
  return u >= 0 && u <= 1 ? u : undefined;
}
