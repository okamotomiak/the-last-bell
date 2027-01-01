// What each test in the Trap designer did to the raiders, so that one build can be compared with the next.
import type { Blueprint, V3 } from '../sim/model.ts';
import { HZ } from '../sim/tune.ts';
import { testLimit, type Opponent, type TestWind } from './designerTest.ts';
import type { Recording } from './recording.ts';
import type { ResetBill } from '../sim/trapRestoration.ts';

export interface RunScore {
  raiders: number;
  /** out of the fight, for good */
  out: number;
  /** wounded, but still in it */
  hurt: number;
  /** only knocked off their feet */
  knocked: number;
  /** every wound on every raider. It tells runs apart against one big enemy. */
  wounds: number;
  /** seconds until the first was out of the fight */
  first?: number;
  /** how long the test ran, in seconds */
  ran: number;
}
export interface TestRun {
  n: number;
  opponent: Opponent;
  /** runs with the same key met the same enemy in the same way, so they can be compared */
  key: string;
  bp: Blueprint;
  score: RunScore;
  /** the player cut a line or worked a mechanism by hand */
  helped?: boolean;
  /** what it would cost to set the trap up again after this */
  reset?: ResetBill;
}
export const KEPT = 30;

export function scoreOf(rec: Recording, end: number): RunScore {
  const raiders = new Set(rec.bodies.filter((b) => b?.kind === 'unit' && b.side === 'raid' && !b.animal).map((b) => b.id));
  const out = new Set<string>(), hurt = new Set<string>(), fell = new Set<string>();
  let first: number | undefined, wounds = 0;
  for (const e of rec.events) {
    if (!e.id || e.tick > end || !raiders.has(e.id)) continue;
    if (e.type === 'down') { out.add(e.id); first ??= e.tick / HZ; }
    else if (e.type === 'hurt') hurt.add(e.id);
    else if (e.type === 'fall') fell.add(e.id);
  }
  for (const w of rec.wounds ?? []) if (!w.old && w.part !== 'shield' && w.tick <= end && raiders.has(w.id)) { wounds++; hurt.add(w.id); }
  const alive = [...hurt].filter((id) => !out.has(id));
  return { raiders: raiders.size, out: out.size, hurt: alive.length, knocked: [...fell].filter((id) => !out.has(id) && !hurt.has(id)).length, wounds, first, ran: end / HZ };
}
export const runKey = (opponent: Opponent, start: V3, route: readonly V3[], wind: TestWind, yard?: unknown) => JSON.stringify([opponent, start, route, wind, yard ?? null]);
export const finished = (s: RunScore) => s.ran * HZ >= testLimit;
/** A test stopped before anything could happen says nothing about the trap. */
export const counts = (s: RunScore) => s.raiders > 0 && (s.ran >= 3 || s.out + s.hurt + s.knocked > 0);

/** Above 0 when a did more harm than b. Defeats count first, then the wounded, the knocked down, and single wounds. */
export function better(a: RunScore, b: RunScore): number {
  return a.out - b.out || a.hurt - b.hurt || a.knocked - b.knocked || a.wounds - b.wounds;
}
export const comparable = (runs: readonly TestRun[], key: string) => runs.filter((r) => r.key === key);
/** The run that did the most harm. Of equals the earliest one counts. */
export const bestOf = (runs: readonly TestRun[]) => runs.reduce<TestRun | undefined>((top, r) => (!top || better(r.score, top.score) > 0 ? r : top), undefined);

const some = (n: number, what: string) => `${Math.abs(n)} ${n > 0 ? 'more' : 'fewer'} ${what}`;
/** How this run did next to an earlier one. A run that is still going can only be ahead, not behind. */
export function verdict(now: RunScore, was: TestRun, live = false): { text: string; mood: 'better' | 'worse' | 'same' } {
  const d = better(now, was.score), name = 'run ' + was.n;
  if (live && d <= 0) return { mood: 'same', text: d ? `Not up to ${name} yet.` : `Level with ${name} so far.` };
  if (!d) return { mood: 'same', text: `Did as much harm as ${name}.` };
  const [out, hurt, knocked, wounds] = [now.out - was.score.out, now.hurt - was.score.hurt, now.knocked - was.score.knocked, now.wounds - was.score.wounds];
  const why = out ? some(out, 'out of the fight') : hurt ? some(hurt, 'hurt') : knocked ? some(knocked, 'knocked down') : some(wounds, Math.abs(wounds) === 1 ? 'wound' : 'wounds');
  return { mood: d > 0 ? 'better' : 'worse', text: `${d > 0 ? 'Better' : 'Worse'} than ${name}: ${why}.` };
}

/** What was changed in the build between two runs, in a few words. */
export function changes(from: Blueprint, to: Blueprint): string {
  if (from === to) return 'Same build';
  const list = <T extends { id: string }>(a: readonly T[], b: readonly T[], one: string, many: string) => {
    const old = new Map(a.map((p) => [p.id, JSON.stringify(p)])), now = new Set(b.map((p) => p.id));
    const added = b.filter((p) => !old.has(p.id)).length, gone = a.filter((p) => !now.has(p.id)).length;
    const changed = b.filter((p) => old.has(p.id) && old.get(p.id) !== JSON.stringify(p)).length;
    return ([[added, 'added'], [gone, 'removed'], [changed, 'changed']] as const).filter(([n]) => n).map(([n, did]) => `${n} ${n === 1 ? one : many} ${did}`);
  };
  const ropes = (bp: Blueprint) => bp.fastenings.filter((f) => f.cable), fixed = (bp: Blueprint) => bp.fastenings.filter((f) => !f.cable);
  const all = [...list(from.pieces, to.pieces, 'part', 'parts'), ...list(ropes(from), ropes(to), 'rope', 'ropes'), ...list(fixed(from), fixed(to), 'joint', 'joints')];
  return all.length ? all.join(', ') : 'Same build';
}
