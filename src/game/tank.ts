// What levels have made of somebody at one moment of a recording. The worker may be seconds ahead of the picture.
import { boiler, steamAt } from '../sim/steam.ts';
import type { Career } from '../sim/veterans.ts';
import type { Recording } from './recording.ts';

/** Their career as far as it has got. Undefined where nobody earns levels. */
export function careerAt(r: Recording, id: string, tick: number): Career | undefined {
  const from = r.blueprint.units.find(u => u.id === id)?.career, got = r.events.findLast(e => e.type === 'rank' && e.id === id && e.tick <= tick && e.promotion)?.promotion;
  const chose = r.commands.findLast(c => c.cmd.type === 'promote' && c.cmd.id === id && c.tick <= tick)?.cmd;
  if (!from && !got) return undefined;
  const spec = from?.spec ?? (chose?.type === 'promote' && (chose.path === 0 || chose.path === 1) ? chose.path : undefined);
  return { kills: 0, assists: 0, repairs: 0, orcs: 0, giants: 0, dead: 0, shots: 0, fires: 0, ...from, xp: got?.xp ?? from?.xp ?? 0, ...(spec !== undefined && { spec }) };
}
/** Steam left in a dwarf's boiler, and what it holds when it is full. */
export function tankOf(r: Recording, id: string, kind: string, tick: number) {
  const { most } = boiler(kind, careerAt(r, id, tick));
  return { most, value: Math.min(most, steamAt(r.events, id, tick, most)) };
}
