// The third star of a challenge. Holding the bell and spending little are the same everywhere, this one is the yard's own.
import { type Blueprint, type Kind, type UnitKind } from './model.ts';
import { timeOf, type SimEvent } from './tune.ts';

export type Goal =
  | { type: 'frame' }
  /** no more than n of your pieces split, snap or burn */
  | { type: 'whole'; n: number }
  | { type: 'pieces'; n: number; many: string }
  | { type: 'down'; n: number }
  | { type: 'wreck'; n: number }
  | { type: 'trapped'; n: number }
  | { type: 'lost'; n: number }
  | { type: 'within'; s: number }
  | { type: 'without'; kind: Kind | UnitKind; many: string };
/** What the goals look at, so the simulation keeps nothing else. */
export const TELLING = new Set<SimEvent['type']>(['split', 'fracture', 'burnt', 'down', 'wrecked', 'trap']);

export function goalText(g: Goal = { type: 'frame' }): string {
  switch (g.type) {
    case 'frame': return 'Keep the bell frame whole';
    case 'whole': return g.n ? `Lose no more than ${g.n} pieces` : 'Let nothing you built break';
    case 'pieces': return `Use ${g.n} ${g.many} or fewer`;
    case 'down': return `Bring down ${g.n} raiders`;
    case 'wreck': return g.n > 1 ? `Wreck ${g.n} of their engines` : 'Wreck their engine';
    case 'trapped': return `Catch ${g.n} raiders in traps`;
    case 'lost': return g.n ? `Lose no more than ${g.n} defenders` : 'Lose no defender';
    case 'within': return `Drive them off within ${g.s} seconds`;
    case 'without': return `Use no ${g.many}`;
  }
}
/** Only asked once the bell was held. `now` is what the player sees beside the goal afterwards. */
export function goalOf(g: Goal = { type: 'frame' }, bp: Blueprint, events: SimEvent[], tick: number, frameIntact: boolean): { got: boolean; now?: string } {
  const mine = new Set([...bp.pieces, ...bp.units].map(x => x.id)), own = (id: string) => mine.has(id) || mine.has(/^[a-z]+-\d+/.exec(id)?.[0] ?? id);
  const n = (type: SimEvent['type'][], ours: boolean, who = (e: SimEvent) => e.id) => new Set(events.filter(e => e.tick <= tick && type.includes(e.type) && own(who(e)) === ours).map(who)).size;
  const most = (v: number, max: number) => ({ got: v <= max, now: String(v) }), least = (v: number, min: number) => ({ got: v >= min, now: String(v) });
  switch (g.type) {
    case 'frame': return { got: frameIntact };
    case 'whole': return most(n(['split', 'fracture', 'burnt'], true), g.n);
    case 'pieces': return most(bp.pieces.filter(p => !p.fixed).length, g.n);
    case 'down': return least(n(['down'], false), g.n);
    case 'wreck': return least(n(['wrecked'], false), g.n);
    case 'trapped': return least(n(['trap'], false, e => e.other ?? e.id), g.n);
    case 'lost': return most(n(['down'], true), g.n);
    case 'within': { const s = timeOf(tick); return { got: s <= g.s, now: `${s.toFixed(1)} s` }; }
    case 'without': return { got: ![...bp.pieces, ...bp.units].some(x => x.kind === g.kind) };
  }
}
