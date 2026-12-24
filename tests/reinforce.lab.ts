// A yard to try the reinforcements in: pieces, home people, and a log of what happened.
import { RAPIER, D, yard, Simulation } from './people.lab.ts';
import type { Blueprint, Scenario, UnitKind } from '../src/sim/model.ts';
import type { SimEvent } from '../src/sim/tune.ts';
import type { Put } from './designs.ts';
export { RAPIER, D };
export type Man = [UnitKind, number, number, number?];
export const TOWER = () => D('timber', [['post', -1, 2], ['post', 1, 2], ['post', -1, 4], ['post', 1, 4], ['beam', 0, 2, 0], ['beam', 0, 4, 0], ['plank', -.9, 3, 90], ['plank', 0, 3, 90], ['plank', .9, 3, 90]] as Put[], 'iron') as Blueprint;
export function stage(bp: Blueprint | null, men: Man[] = [], o: Partial<Scenario> = {}) {
  const plan = bp ?? D('timber', []) as Blueprint; plan.units = men.map(([kind, x, z, y = 0], i) => ({ id: `${kind}-${i + 1}`, kind, x, y, z, yaw: 0 }));
  const s = new Simulation(RAPIER, plan, yard([], { duration: 400, units: ['guard', 'archer', 'mason', 'knight'], ...o })), log: SimEvent[] = [], shots = new Map<number, { what?: string; by: string }>();
  /** Runs for so many ticks, or until `each` says so. */
  const step = (n: number, each?: () => unknown) => { for (let i = 0; i < n; i++) { s.step(); const d = s.drain(); log.push(...d.events); for (const k of d.shots) shots.set(k.id, k); if (each?.()) return true; } return false; };
  step(100); const us = s.units;
  return { s, us, log, shots, step, free: () => s.free(), said: (re: RegExp) => log.filter(e => re.test(e.observed)).length, of: (t: string) => us.list.filter(u => u.type === t && !u.b.gone),
    told: () => us.list.filter(u => !u.b.gone).map(u => `${u.id} ${u.state} ${u.reason} ${u.x.toFixed(1)},${us.feet(u).toFixed(1)},${u.z.toFixed(1)} hp ${u.hp} ${u.mem.step ?? ''}`).join('\n') };
}
