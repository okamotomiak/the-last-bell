import { ABBEY, ACT_ONE, CAMPAIGN, chapter, routes } from '../../sim/campaign.ts';
import { UNIT_SPEC, type Scenario } from '../../sim/model.ts';

export const JOURNEY_KEY = 'edrun:act1:v1';
export type Checkpoint = 'map' | 'before' | 'yard' | 'after' | 'complete';
export interface Journey {
  version: 1;
  wins: number;
  abbey: boolean;
  stop: number;
  screen: Checkpoint;
  page: number;
  begun: number[];
}
export const firstJourney = (): Journey => ({ version: 1, wins: 0, abbey: false, stop: 1, screen: 'map', page: 0, begun: [] });
export const reached = (j: Journey, n: number) =>
  Number.isInteger(n) && n >= 1 && n <= routes.length && (n === 5 ? j.wins >= 2 : n <= j.wins + 1);
export const held = (j: Journey, n: number) => (n === 5 ? j.abbey : n > 0 && n <= j.wins);
export const nextStop = (j: Journey) => Math.min(ACT_ONE.length, j.wins + 1);
export function readJourney(data: unknown): Journey {
  const raw = data as Partial<Journey>;
  const j = firstJourney();
  if (raw?.version !== 1 || !Number.isInteger(raw.wins) || raw.wins! < 0 || raw.wins! > ACT_ONE.length) return j;
  j.wins = raw.wins!;
  j.abbey = j.wins >= 2 && raw.abbey === true;
  j.stop = reached(j, raw.stop!) ? raw.stop! : nextStop(j);
  j.begun = Array.isArray(raw.begun) ? [...new Set(raw.begun.filter((n) => reached(j, n)))] : [];
  if (
    raw.screen === 'before' ||
    raw.screen === 'yard' ||
    (raw.screen === 'after' && held(j, j.stop)) ||
    (raw.screen === 'complete' && j.wins === 4)
  )
    j.screen = raw.screen;
  if (Number.isSafeInteger(raw.page) && raw.page! >= 0) j.page = raw.page!;
  return j;
}
// Replaying, skipping a line and winning the same defense twice never grant progress.
export function victory(j: Journey, id: string): Journey {
  const n = chapter(id);
  if (!reached(j, n) || held(j, n)) return j;
  return { ...j, stop: n, wins: id === ABBEY ? j.wins : n, abbey: j.abbey || id === ABBEY, screen: 'after', page: 0 };
}
export const bonus = UNIT_SPEC.archer.cost;
const blessed = new Map<string, Scenario>();
export function campaignYard(id: string, j: Journey) {
  const s = CAMPAIGN[id];
  if (!j.abbey || !(id === ACT_ONE[2] || id === ACT_ONE[3])) return s;
  if (!blessed.has(id)) blessed.set(id, { ...s, budget: s.budget! + bonus });
  return blessed.get(id)!;
}
