// The third star of a challenge. Holding the bell and spending little are the same everywhere, this one is the yard's own.
import { type Blueprint, type Box, type Kind, type UnitKind } from './model.ts';
import { usedUp } from './trapWork.ts';
import { timeOf, type SimEvent } from './tune.ts';

export type Goal =
  | { type: 'frame' }
  /** no more than n of your pieces split, snap or burn. What a trap has used up is not lost, it did its work */
  | { type: 'whole'; n: number }
  | { type: 'pieces'; n: number; many: string }
  | { type: 'down'; n: number }
  | { type: 'wreck'; n: number }
  | { type: 'trapped'; n: number }
  | { type: 'lost'; n: number }
  /** brought down by something built, not by a defender's hand or a stumble into the water */
  | { type: 'machine'; n: number }
  | { type: 'within'; s: number }
  | { type: 'without'; kind: Kind | UnitKind; many: string };
/** What the goals look at, so the simulation keeps nothing else. */
export const TELLING = new Set<SimEvent['type']>(['split', 'fracture', 'burnt', 'down', 'wrecked', 'trap', 'hurt', /* and what shows that a trap went off */ 'release', 'order', 'fired', 'splash']);
/** Somebody burned in oil that was laid or spilled. That is oil at work as much as a slip is. */
const burned = (e: SimEvent) => (e.type === 'hurt' || e.type === 'down') && /^(oil|slick)-/.test(e.other ?? '');

export function goalText(g: Goal = { type: 'frame' }): string {
  switch (g.type) {
    case 'frame': return 'Keep the bell frame whole';
    case 'whole': return g.n ? `Lose no more than ${g.n} pieces` : 'Let nothing you built break';
    case 'pieces': return `Use ${g.n} ${g.many} or fewer`;
    case 'down': return `Bring down ${g.n} raiders`;
    case 'wreck': return g.n > 1 ? `Wreck ${g.n} of their engines` : 'Wreck their engine';
    case 'trapped': return `Catch ${g.n} raiders in traps`;
    case 'machine': return `Let your traps bring down ${g.n} raiders`;
    case 'lost': return g.n ? `Lose no more than ${g.n} defenders` : 'Lose no defender';
    case 'within': return `Drive them off within ${g.s} seconds`;
    case 'without': return `Use no ${g.many}`;
  }
}
/** Why a yard with a task of its own was lost although the bell still stands. */
export const shortOf = (g: Goal, now = '0') => g.type === 'machine' ? `The bell stands, but your traps brought down ${now} of the ${g.n} they had to` : 'The bell stands, but their engine does too';
/** The bell was held, the yard's own task was not done. */
export const fellShort = (reason = '') => reason.startsWith('The bell stands, but');
/** What winning takes, in one line. */
export const taskText = (must?: Goal) => must ? `Hold the bell and ${goalText(must)[0].toLowerCase()}${goalText(must).slice(1)}` : 'Hold the bell';
/** Only asked once the bell was held. `now` is what the player sees beside the goal afterwards. */
export function goalOf(g: Goal = { type: 'frame' }, bp: Blueprint, events: SimEvent[], tick: number, frameIntact: boolean, terrain: Box[] = []): { got: boolean; now?: string } {
  const mine = new Set([...bp.pieces, ...bp.units].map(x => x.id)), own = (id: string) => mine.has(id) || mine.has(/^[a-zA-Z]+-\d+/.exec(id)?.[0] ?? id);
  const n = (type: SimEvent['type'][], ours: boolean, who = (e: SimEvent) => e.id) => new Set(events.filter(e => e.tick <= tick && type.includes(e.type) && own(who(e)) === ours).map(who)).size;
  const most = (v: number, max: number) => ({ got: v <= max, now: String(v) }), least = (v: number, min: number) => ({ got: v >= min, now: String(v) });
  switch (g.type) {
    case 'frame': return { got: frameIntact };
    case 'whole': { const { spent } = usedUp(bp, terrain, events), root = (id: string) => /^[a-zA-Z]+-\d+/.exec(id)?.[0] ?? id; return most(new Set(events.filter(e => e.tick <= tick && ['split', 'fracture', 'burnt'].includes(e.type) && own(e.id) && e.tick < (spent.get(root(e.id)) ?? Infinity)).map(e => e.id)).size, g.n); }
    case 'pieces': return most(bp.pieces.filter(p => !p.fixed).length, g.n);
    case 'down': return least(n(['down'], false), g.n);
    case 'wreck': return least(n(['wrecked'], false), g.n);
    case 'trapped': return least(new Set(events.filter(e => e.tick <= tick && (e.type === 'trap' || burned(e))).map(e => e.type === 'trap' ? e.other ?? e.id : e.id).filter(id => !own(id))).size, g.n);
    case 'machine': { const crew = new Set(bp.units.map(u => u.id)); return least(new Set(events.filter(e => e.tick <= tick && e.type === 'down' && !own(e.id) && !!e.other && e.other !== 'water' && !crew.has(e.other)).map(e => e.id)).size, g.n); }
    case 'lost': return most(n(['down'], true), g.n);
    case 'within': { const s = timeOf(tick); return { got: s <= g.s, now: `${s.toFixed(1)} s` }; }
    case 'without': return { got: ![...bp.pieces, ...bp.units].some(x => x.kind === g.kind) };
  }
}
