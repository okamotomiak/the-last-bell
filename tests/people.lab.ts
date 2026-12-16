// Yards and tracing for the people tests.
import { D, row } from './designs.ts';
import { RAPIER, run } from './lab.ts';
import { SCENARIOS } from './yards.ts';
import { KINDS, UNIT_KINDS, type Blueprint, type Group, type Scenario, type UnitKind } from '../src/sim/model.ts';
import { Simulation, timeOf } from '../src/sim/sim.ts';
export { RAPIER, run, D, row, Simulation, timeOf };
/** The timber yard: rock shoulders, one mouth 6.8 m wide at z -2 in front of the bell at z -6.6. */
export const yard = (groups: Group[], o: Partial<Scenario> = {}): Scenario => ({ ...SCENARIOS.timber, impacts: [], groups, duration: 60, allowed: KINDS, units: UNIT_KINDS, ...o });
export const stones = (courses: number, z = -2.4) => Array.from({ length: courses }, () => row('stone', 13, -3.12, 0.52, z, 90)).flat();
export const posts = (z = -2.4) => row('post', 9, -3.1, 0.775, z);
export const man = (bp: Blueprint, kind: UnitKind, x: number, z: number, y = 0, yaw = 0) => { bp.units.push({ id: `${kind}-${bp.units.filter(u => u.kind === kind).length + 1}`, kind, x, y, z, yaw }); return bp; };
/** A printable map of where everyone has been. */
export const where = (sim: Simulation) => sim.units.list.filter(u => !u.b.gone).map(u => `${u.id} ${u.state} (${u.x.toFixed(1)},${u.z.toFixed(1)}) ${u.reason}`).join('\n');
