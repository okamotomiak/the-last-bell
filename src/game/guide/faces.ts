// The raiders the front page of the field guide begins with: who is coming, who is in the yard, or who was just here.
import type { Scenario } from '../../sim/model.ts';
import { alive, type Recording } from '../recording.ts';
import { raidersAt } from '../story.ts';
import { PAGES } from './find.ts';

export interface Faces { title: string; ids: string[]; /** the one who took the bell */ taker?: string }
/** A raider or an engine as the game knows it, to the id of its page. */
export const pageOf = (type: string, engine = false) => (engine && type === 'ballista' ? 'bolt' : engine && type === 'volley' ? 'raidVolley' : !engine && type === 'ladder' ? 'ladderman' : type);
const FOE = new Set(PAGES.filter(e => e.group === 'raiders' || e.group === 'siege').map(e => e.id));
const tidy = (ids: string[]) => [...new Set(ids)].filter(id => FOE.has(id));

/** Whose hands were on the bell when it was lost. */
export function takerOf(r: Recording): string | undefined {
  if (!r.result || r.result.won) return; const id = r.events.findLast(e => e.type === 'captured')?.id, b = id && r.bodies.find(x => x?.id === id);
  const page = b && b.type ? pageOf(b.type) : undefined; return page && FOE.has(page) ? page : undefined;
}
export function faces(r: Recording | null, phase: string, s: Scenario, tick: number): Faces | null {
  if (!r) { // nobody can say who comes in a secret siege, and the guide does not tell either
    if (s.secret) return null; const ids = tidy([...s.groups.map(g => pageOf(g.type ?? 'footman')), ...(s.engines ?? []).map(e => pageOf(e.type, true))]);
    return ids.length ? { title: 'Coming next', ids } : null;
  }
  const review = phase === 'review', taker = review ? takerOf(r) : undefined, raid = r.bodies.filter(b => b?.side === 'raid' && b.type);
  const here = review ? raid.filter(b => b.kind === 'unit') : raidersAt(r, tick), engines = raid.filter(b => b.kind === 'engine' && (review || alive(b, tick)));
  const ids = tidy([...(taker ? [taker] : []), ...here.map(b => pageOf(b.type!)), ...engines.map(b => pageOf(b.type!, true))]); return ids.length ? { title: review ? 'Who you just faced' : 'In the yard now', ids, taker } : null;
}
