import { ABBEY, ACT_ONE, CAMPAIGN, chapter, sites, orderOf, required, slotOf, story } from '../../sim/campaign.ts';
import { UNIT_SPEC, type Scenario } from '../../sim/model.ts';

export const JOURNEY_KEY = 'edrun:act1:v1';
export type Checkpoint = 'map' | 'before' | 'yard' | 'after' | 'complete';
export interface Journey {
  version: 1;
  wins: number;
  abbey: boolean;
  hold?: boolean;
  forge?: boolean;
  stop: number;
  screen: Checkpoint;
  page: number;
  line?: number;
  muted?: boolean;
  journal?: boolean;
  begun: number[];
}
export const firstJourney = (): Journey => ({
  version: 1,
  wins: 0,
  abbey: false,
  stop: 1,
  screen: 'map',
  page: 0,
  begun: [],
});
export const reached = (j: Journey, n: number) =>
  Number.isInteger(n) && n >= 1 && n <= sites.length && j.wins >= required(n);
export const held = (j: Journey, n: number) =>
  n === 5 ? j.abbey : n === 14 ? !!j.hold : n === 15 ? !!j.forge : orderOf(n) > 0 && orderOf(n) <= j.wins;
export const nextStop = (j: Journey) => slotOf(Math.min(story.length, j.wins + 1));
export function visit(j: Journey, n: number): Journey {
  if ((n !== 14 && n !== 15) || !reached(j, n)) return j;
  return {
    ...j,
    stop: n,
    screen: 'after',
    page: 0,
    line: 0,
    ...(n === 14 ? { hold: true } : { forge: true }),
    begun: [...new Set([...j.begun, n])],
  };
}
export function readJourney(data: unknown): Journey {
  const raw = data as Partial<Journey>;
  const j = firstJourney();
  if (raw?.version !== 1 || !Number.isInteger(raw.wins) || raw.wins! < 0 || raw.wins! > story.length) return j;
  j.wins = raw.wins!;
  j.abbey = j.wins >= 2 && raw.abbey === true;
  if (j.wins >= 6 && raw.hold === true) j.hold = true;
  if (j.wins >= 9 && raw.forge === true) j.forge = true;
  j.stop = reached(j, raw.stop!) ? raw.stop! : nextStop(j);
  j.begun = Array.isArray(raw.begun) ? [...new Set(raw.begun.filter((n) => reached(j, n)))] : [];
  if (
    raw.screen === 'before' ||
    (raw.screen === 'yard' && j.stop < 14) ||
    (raw.screen === 'after' && held(j, j.stop)) ||
    (raw.screen === 'complete' && [4, 8, 12].includes(j.wins))
  )
    j.screen = raw.screen;
  if (Number.isSafeInteger(raw.page) && raw.page! >= 0) j.page = raw.page!;
  if (Number.isSafeInteger(raw.line) && raw.line! >= 0) j.line = raw.line;
  if (typeof raw.muted === 'boolean') j.muted = raw.muted;
  if (raw.journal && (j.screen === 'before' || j.screen === 'after')) j.journal = true;
  return j;
}
// Replaying, skipping a line and winning the same defense twice never grant progress.
export function victory(j: Journey, id: string): Journey {
  const n = chapter(id);
  if (!reached(j, n) || held(j, n)) return j;
  const { journal: _, ...progress } = j;
  return {
    ...progress,
    stop: n,
    wins: id === ABBEY ? j.wins : orderOf(n),
    abbey: j.abbey || id === ABBEY,
    screen: 'after',
    page: 0,
    line: 0,
  };
}
export const bonus = UNIT_SPEC.archer.cost;
const blessed = new Map<string, Scenario>();
export function campaignYard(id: string, j: Journey) {
  const s = CAMPAIGN[id];
  if (orderOf(chapter(id)) >= 7 && (j.hold || j.forge)) {
    const key = id + !!j.hold + !!j.forge;
    if (!blessed.has(key))
      blessed.set(key, {
        ...s,
        allowed: j.hold ? [...s.allowed, 'mangonel'] : s.allowed,
        tollUpgrade: j.forge && orderOf(chapter(id)) >= 10,
      });
    return blessed.get(key)!;
  }
  if (!j.abbey || !(id === ACT_ONE[2] || id === ACT_ONE[3])) return s;
  if (!blessed.has(id)) blessed.set(id, { ...s, budget: s.budget! + bonus });
  return blessed.get(id)!;
}
