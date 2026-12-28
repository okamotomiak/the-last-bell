// What the film music should feel like. It hears only what has already happened on the screen, so it never gives an ending away,
// and a battle sounds the same live, in a replay and in a saved film.
import { HZ, SETTLE } from '../sim/tune.ts';
import { indexOf, since, type Recording } from './recording.ts';
import { LOSS } from './view/director.ts';

export type Mood = 'calm' | 'hope' | 'fierce' | 'dark' | 'victory' | 'defeat';
/** How many seconds each piece of public/music/film runs before it comes round again. All of them keep one beat, two seconds to a bar. */
export const LOOP: Record<Mood, number> = { calm: 60, hope: 72, fierce: 72, dark: 64, victory: 56, defeat: 48 };
export const LEVEL: Record<Mood, number> = { calm: .42, hope: .62, fierce: .64, dark: .58, victory: .72, defeat: .55 };
/** Seconds of silence that a decoder may leave in front, and how long one piece takes to give way to the next. */
export const LEAD = .2, FADE = 1.6;
/** A piece is heard for at least so many seconds. An ending does not wait. */
const HOLD = 8;

export function moodAt(r: Recording, tick: number): Mood {
  const ix = indexOf(r), res = r.result; if (res && tick >= res.tick && r.scenario.objective) return res.won ? 'victory' : 'defeat';
  const worth = (type?: string) => LOSS[type ?? ''] ?? 2, all = { home: 0, raid: 0 }, lost = { home: 0, raid: 0 }; let help = false, dread = false, ringing = false, busy = false;
  for (const b of r.bodies) if (b?.kind === 'unit' && b.side && b.born <= tick) { all[b.side] += worth(b.type); if (b.born > SETTLE && b.born > tick - 8 * HZ && worth(b.type) > 4) { if (b.side === 'home') help = true; else dread = true; } }
  for (let i = since(r.events, tick - 12 * HZ); i < r.events.length && r.events[i].tick <= tick; i++) {
    const e = r.events[i]; if (e.type === 'down') { const b = r.bodies[ix.slot.get(e.id) ?? -1]; if (b?.kind === 'unit' && b.side) lost[b.side] += worth(b.type); }
    if (e.tick > tick - 5 * HZ && (e.type === 'down' || e.type === 'hurt' || e.type === 'fired' || e.type === 'breach' || e.type === 'impact')) busy = true;
  }
  for (let i = r.events.length - 1; i >= 0; i--) { const e = r.events[i]; if (e.tick <= tick && (e.type === 'capture-start' || e.type === 'capture-lost' || e.type === 'captured')) { ringing = e.type !== 'capture-lost'; break; } }
  if (ringing) return 'dark';
  const lead = lost.raid / Math.max(1, all.raid) - lost.home / Math.max(1, all.home);
  if (lead < -.12) return 'dark'; if (help || lead > .15) return 'hope'; if (dread) return 'dark';
  const x = ix.exchanges, n = since(x, tick - 5 * HZ); return busy || n < x.length && x[n].tick <= tick ? 'fierce' : 'calm';
}

/** One change of the music, in seconds of listening. from: where in the piece it comes in. */
export interface Cue { mood: Mood; at: number; from: number }
/** Decides when the music really changes. Its clock is that of the listener, not of the battle. */
export class Conductor {
  private now: Cue | null = null; private heard: Partial<Record<Mood, number>> = {};
  /** the ending has been reached */
  get over() { return this.now?.mood === 'victory' || this.now?.mood === 'defeat'; }
  hear(mood: Mood, at: number): Cue | null {
    if (this.now && (mood === this.now.mood || at - this.now.at < HOLD && mood !== 'victory' && mood !== 'defeat')) return null;
    // the bar goes on where it was, and a piece that comes back does not begin at its beginning again
    const n = this.heard[mood] = (this.heard[mood] ?? -1) + 1; return this.now = { mood, at, from: (n * 24 + at % 2) % LOOP[mood] };
  }
}
