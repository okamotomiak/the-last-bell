// Winch pressure belongs to the individual dwarf. Record only withdrawals. Both
// the simulation and the inspector can reconstruct any intervening tick exactly.
import { HZ, type SimEvent } from './tune.ts';
import type { Person, Units } from './units.ts';

export const BOILER = { capacity: 100, ignition: 6, perMetre: 3, pause: 1.5, perSecond: 8 } as const;
export const steamCost = (metres: number) => BOILER.ignition + Math.round(Math.max(0, metres) * BOILER.perMetre);

export const BURST_COST = 6;
/** Fraction of a swing by which a dwarf has completed his flip or roll. */
export const SPIN_END = .56;
export interface Swing {
  move: 'tuck' | 'roll' | 'bank';
  side: 1 | -1;
  /** Flight and powered part of the flight, in ticks. */
  ticks: number;
  release: number;
  linked: boolean;
  burst?: boolean;
  paired?: boolean;
}

export interface SteamUse {
  swing?: Swing;
  remaining: number;
  cost: number;
  metres: number;
  action: 'travel' | 'climb' | 'drop' | 'attack' | 'plant' | 'escape' | 'brace' | 'circle';
}

function pressure(remaining: number, elapsed: number) {
  const seconds = Math.max(0, elapsed / HZ - BOILER.pause);
  return Math.min(BOILER.capacity, remaining + BOILER.perSecond * seconds);
}

export function steamLeft(u: Person, tick: number) {
  return pressure(Number(u.mem.steam ?? BOILER.capacity), tick - Number(u.mem.steamTick ?? tick));
}

/** Pass only events at or before the playhead. A worker can be several seconds ahead. */
export function steamAt(events: readonly SimEvent[], id: string, tick: number) {
  const e = events.findLast(e => e.tick <= tick && e.id === id && e.steam);
  return e?.steam ? pressure(e.steam.remaining, tick - e.tick) : BOILER.capacity;
}

export function canPull(us: Units, u: Person, metres: number, reserve = 0) {
  return steamLeft(u, us.sim.tick) >= steamCost(metres) + reserve;
}

/** Call once at launch, after all clearance and flight checks. The same line
 * can carry him from a low approach to a climb without paying ignition twice. */
export function spendSteam(us: Units, u: Person, metres: number, action: SteamUse['action'], swing?: Swing) {
  const t = us.sim.tick, cost = steamCost(metres) + (swing?.burst ? BURST_COST : 0), remaining = steamLeft(u, t) - cost;
  if (!(remaining >= 0)) return false;
  u.mem.steam = remaining;
  u.mem.steamTick = t;
  us.sim.emit('steam', u.id, '', us.at(u), { steam: { remaining, cost, metres, action, swing } });
  return true;
}
