// Achievements of a survival siege. They pay points for the score once per siege and change nothing else. What earns them is read in src/game/feats.ts.
import type { Army } from './armies.ts';

export interface Feat { id: string; name: string; text: string; points: number; /** the only armies that bring what it takes, all of them when left out */ armies?: readonly Army[] }
export const FEATS = [
  { id: 'trap5', name: 'Well laid', text: 'Stop 5 raiders with one trap in one wave.', points: 50 },
  { id: 'trap10', name: 'Death trap', text: 'Stop 10 raiders with one trap in one wave.', points: 100 },
  { id: 'trap20', name: 'Nobody gets past', text: 'Stop 20 raiders with one trap in one wave.', points: 200 },
  { id: 'trapHalf', name: 'Let the traps work', text: 'Hold wave 5 or later with at least 10 raiders and half of all who fell stopped by traps.', points: 100 },
  { id: 'trapBig', name: 'Big game', text: 'Bring down a giant beast with a trap, such as a troll, a Dornak or a Pit Lord.', points: 100 },
  { id: 'trapEngine', name: 'Timber', text: 'Wreck an engine with a trap.', points: 100, armies: ['classic', 'fantasy'] },
  { id: 'drown', name: 'Deep water', text: 'Drown 5 raiders in one wave.', points: 50 },
  { id: 'blow', name: 'All at once', text: 'Bring down 3 raiders within 2 seconds with one trap or engine.', points: 75 },
  { id: 'engine5', name: 'Good aim', text: 'Bring down 5 raiders with one engine in one wave.', points: 50 },
  { id: 'engine10', name: 'Master of engines', text: 'Bring down 10 raiders with one engine in one wave.', points: 100 },
  { id: 'hero5', name: 'Champion', text: 'One defender brings down 5 raiders in one wave.', points: 25 },
  { id: 'hero10', name: 'Living legend', text: 'One defender brings down 10 raiders in one wave.', points: 75 },
  { id: 'captain', name: 'Without a head', text: 'Bring down a captain.', points: 50, armies: ['classic'] },
  { id: 'pitLord', name: 'Dethroned', text: 'Bring down a Pit Lord.', points: 75, armies: ['infernal'] },
  { id: 'belfry', name: 'Everybody off', text: 'Break the belfry of an Infernal Golem with Imps still in it.', points: 75, armies: ['infernal'] },
  { id: 'chain', name: 'Off the hook', text: 'A vanguard cuts the chain of a Chain Fiend.', points: 50, armies: ['infernal'] },
  { id: 'thread', name: 'By a thread', text: 'Hold a wave after a raider began to ring the bell.', points: 50 },
  { id: 'noBow', name: 'Cold steel', text: 'Hold wave 5 or later with no archers of any kind in your castle.', points: 150 },
  { id: 'unhurt', name: 'Everyone home', text: 'Hold wave 5 or later without losing a defender.', points: 75 },
  { id: 'untouched', name: 'Not a scratch', text: 'Hold wave 8 or later without losing a defender or a single piece.', points: 150 },
  { id: 'company', name: 'Loyal company', text: 'Hold the first 5 waves without losing a defender.', points: 100 },
] as const satisfies readonly Feat[];
export type FeatId = typeof FEATS[number]['id'];
/** Which wave earned each. */
export type Feats = Partial<Record<FeatId, number>>;

/** The ones that can be earned against this army. */
export const featsFor = (army: Army = 'classic'): readonly Feat[] => FEATS.filter((f: Feat) => f.armies?.includes(army) ?? true);
export const featPoints = (f: Feats = {}) => FEATS.reduce((n, x) => n + (f[x.id] ? x.points : 0), 0);
/** From a save. Anything unknown, or earned in a wave not fought yet, is left out. */
export function readFeats(raw: unknown, fought: number): Feats | undefined {
  if (!raw || typeof raw !== 'object') return; const out: Feats = {};
  for (const { id } of FEATS) { const n = (raw as Feats)[id]; if (Number.isInteger(n) && n! > 0 && n! <= fought) out[id] = n; }
  return Object.keys(out).length ? out : undefined;
}
