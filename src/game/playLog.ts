// What is kept of every battle a person fights, for balancing the game later. Each one is a save of its own, play:<when>, and nothing in the game reads it. Pure.
import type { Blueprint, Scenario } from '../sim/model.ts';
import { cost } from '../sim/model.ts';
import { rebuildBill, type SurvivalState } from '../sim/survival.ts';
import { timeOf, type Command } from '../sim/tune.ts';
import { tallyOf, type Tally } from './attempts.ts';
import { hurters } from './debrief.ts';
import { headTick, type Recording } from './recording.ts';

export interface Play {
  v: 1;
  /** when it ended, or was last heard of */ at: string;
  /** the commit the game was made from. The same castle does better or worse under other rules */ build: string;
  mode: string; yard: string; map: string; level?: string; army?: string; merciless?: true;
  /** fought again from the wave that was lost */ practice?: true;
  /** the same for every wave of one siege */ seed: number;
  wave?: number;
  /** `left` is a battle the player walked out of, or closed the game on */ end: 'held' | 'lost' | 'left'; reason: string;
  /** seconds of battle, in the time of the game */ seconds: number;
  /** seconds by the player's own clock, breaks and replays included: in the yard before it, and from the start to the end of it */ spent: { yard: number; battle: number };
  /** Survival: what was left over when the battle began, what it cost and paid, what is there after it, and the price of the Rebuild button, which stops where the money does */
  credits?: { before: number; ammo: number; earned: number; after: number; rebuild: number };
  /** what the castle and its people were worth */ worth: number;
  people: { before: number; after?: number };
  tally?: Tally;
  /** what did the harm, the worst first: how many people, and pieces in words */ harm?: { who: string; people: number; also?: string }[];
  /** how often each order was given */ orders: Record<string, number>;
  /** Survival: everything it takes to fight this battle again, see tools/play-log.ts */ start?: SurvivalState;
  /** the other yards: the castle alone */ castle?: Blueprint;
  commands?: { tick: number; cmd: Command }[];
}
export interface Told {
  now: Date; build: string; mode: string; level?: string; army?: string; map?: string; merciless?: boolean; practice?: boolean; wave?: number; yard: number; battle: number; /** walked out of, even if it was as good as over: how */ left?: string; /** if it has been counted already */ tally?: Tally;
  /** the siege as it went into the battle, and as it came out */ before?: SurvivalState | null; after?: SurvivalState | null;
}
export const PLAY = 'play:';
/** One key for each battle, and in order of time. */
export const playKey = (now: Date) => PLAY + now.toISOString().replace(/[:.]/g, '-');
const whole = (n: number) => Math.round(n);

export function playOf(r: Recording, t: Told): Play {
  const sc: Scenario = r.scenario, end = r.result?.tick ?? headTick(r), { before: was, after: is } = t, h = is && was && is.history.length > was.history.length ? is.history.at(-1) : undefined, orders: Record<string, number> = {};
  for (const c of r.commands) orders[c.cmd.type] = (orders[c.cmd.type] ?? 0) + 1;
  // the numbers below are read from the whole recording. A battle that cannot be counted is still worth keeping
  let tally: Tally | undefined, harm: Play['harm']; if (r.frames.length) try { tally = t.tally ?? tallyOf(r); harm = hurters(r).map(b => ({ who: b.key, people: b.n, also: b.also })); } catch (e) { console.error('No numbers for this battle', e); }
  return {
    v: 1, at: t.now.toISOString(), build: t.build, mode: t.mode, yard: sc.id, map: was?.map ?? t.map ?? 'yard', level: was?.difficulty ?? t.level, army: was?.army ?? t.army,
    ...((was?.merciless || t.merciless) && { merciless: true as const }), ...((was?.practice || t.practice) && { practice: true as const }), seed: was?.seed ?? sc.seed, wave: was?.wave ?? t.wave,
    end: t.left || !r.result ? 'left' : r.result.won ? 'held' : 'lost', reason: t.left ?? r.result?.reason ?? 'The player left', seconds: +Math.max(0, timeOf(end)).toFixed(1), spent: { yard: whole(t.yard), battle: whole(t.battle) },
    ...(was && { credits: { before: whole(was.credits), ammo: r.ammoSpent ?? 0, earned: h?.earned ?? 0, after: whole((is ?? was).credits), rebuild: is && !is.over ? rebuildBill(is).total : 0 } }),
    worth: whole(cost(r.blueprint)), people: { before: r.blueprint.units?.length ?? 0, ...(is && { after: is.blueprint.units.length }) }, tally, harm, orders,
    ...(was ? { start: was } : t.mode !== 'long' && { castle: r.blueprint }), ...(t.mode !== 'long' && { commands: r.commands.filter(c => c.tick <= end) }),
  };
}
