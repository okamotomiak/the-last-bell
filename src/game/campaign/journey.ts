import { ABBEY, ACT_ONE, CAMPAIGN, FORGE, HOLD, actEnds, chapter, orderBy, orderOf, required, sites, slotOf, story, visited } from '../../sim/campaign.ts';
import { UNIT_SPEC, type Scenario } from '../../sim/model.ts';

export const JOURNEY_KEY = 'edrun:act1:v1';
export type Checkpoint = 'map' | 'before' | 'yard' | 'after' | 'complete';
export interface Journey {
  version: 2;
  /** The furthest defense won, by its place in the story. */
  wins: number;
  /** Defenses that joined the road behind a column that had already passed. Open, but not yet held. */
  missed?: number[];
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
  version: 2,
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
  n === 5
    ? j.abbey
    : n === HOLD
      ? !!j.hold
      : n === FORGE
        ? !!j.forge
        : orderOf(n) > 0 && orderOf(n) <= j.wins && !j.missed?.includes(n);
export const defenses = (j: Journey) => j.wins - (j.missed?.length ?? 0);
/** The road ahead. At its end, the defenses that were passed over are what is left to do. */
export const nextStop = (j: Journey) =>
  j.wins < story.length ? slotOf(j.wins + 1) : (j.missed?.[0] ?? slotOf(story.length));
export function visit(j: Journey, n: number): Journey {
  if (!visited(n) || !reached(j, n)) return j;
  return {
    ...j,
    stop: n,
    screen: 'after',
    page: 0,
    line: 0,
    ...(n === HOLD ? { hold: true } : { forge: true }),
    begun: [...new Set([...j.begun, n])],
  };
}
// The story as it was before the three later defenses.
const FIRST = ['postern', 'mill', 'fields', 'ford', 'wolf', 'stair', 'moor', 'bridge', 'ash', 'camp', 'gates', 'tower'];
/** Where a save from the shorter story stands now. Nobody loses a defense or has to walk back for a new one. */
function lengthen(wins: number) {
  const now = wins ? orderBy('edrun-' + FIRST[wins - 1]) : 0;
  const passed = story.slice(0, now).filter((id) => !FIRST.includes(id.slice(6)));
  return { wins: now, missed: passed.map(chapter) };
}
export function readJourney(data: unknown): Journey {
  const raw = data as Omit<Partial<Journey>, 'version'> & { version?: number };
  const j = firstJourney();
  const old = raw?.version === 1;
  if (!old && raw?.version !== 2) return j;
  if (!Number.isInteger(raw.wins) || raw.wins! < 0 || raw.wins! > (old ? FIRST : story).length) return j;
  const { wins, missed } = old ? lengthen(raw.wins!) : { wins: raw.wins!, missed: raw.missed };
  j.wins = wins;
  if (Array.isArray(missed)) {
    const open = sites.map((_, i) => i + 1).filter((n) => missed.includes(n) && orderOf(n) > 0 && orderOf(n) < wins);
    if (open.length) j.missed = open.sort((a, b) => orderOf(a) - orderOf(b));
  }
  j.abbey = j.wins >= required(5) && raw.abbey === true;
  if (j.wins >= required(HOLD) && raw.hold === true) j.hold = true;
  if (j.wins >= required(FORGE) && raw.forge === true) j.forge = true;
  j.stop = reached(j, raw.stop!) ? raw.stop! : nextStop(j);
  j.begun = Array.isArray(raw.begun) ? [...new Set(raw.begun.filter((n) => reached(j, n)))] : [];
  if (
    raw.screen === 'before' ||
    (raw.screen === 'yard' && !visited(j.stop)) ||
    (raw.screen === 'after' && held(j, j.stop)) ||
    (raw.screen === 'complete' && actEnds(j.wins))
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
  const { journal: _, missed, ...progress } = j;
  const left = missed?.filter((m) => m !== n);
  return {
    ...progress,
    ...(left?.length ? { missed: left } : {}),
    stop: n,
    wins: Math.max(j.wins, orderOf(n)),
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
  const order = orderOf(chapter(id));
  const mangonel = !!j.hold && order > required(HOLD) && !s.allowed.includes('mangonel');
  const tollUpgrade = !!j.forge && order > required(FORGE);
  if (mangonel || tollUpgrade) {
    const key = id + mangonel + tollUpgrade;
    if (!blessed.has(key))
      blessed.set(key, { ...s, allowed: mangonel ? [...s.allowed, 'mangonel'] : s.allowed, tollUpgrade });
    return blessed.get(key)!;
  }
  if (!j.abbey || !(id === ACT_ONE[2] || id === ACT_ONE[4])) return s;
  if (!blessed.has(id)) blessed.set(id, { ...s, budget: s.budget! + bonus });
  return blessed.get(id)!;
}
