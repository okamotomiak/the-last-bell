// Winch pressure belongs to the individual dwarf. Record only withdrawals. Both
// the simulation and the inspector can reconstruct any intervening tick exactly.
import { HZ, type SimEvent } from './tune.ts';
import type { Person, Units } from './units.ts';
import { mods, GAIN, type Career } from './veterans.ts';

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
  /** What his boiler holds and how fast it fills, where levels have made that better than BOILER. */
  most?: number;
  rate?: number;
  cost: number;
  metres: number;
  action: 'travel' | 'climb' | 'drop' | 'attack' | 'plant' | 'escape' | 'brace' | 'circle';
}

/** The boiler of a dwarf with these levels behind him. */
export function boiler(kind: string, career?: Career) {
  const m = mods(kind, career);
  return { most: BOILER.capacity + GAIN.tank * m.tank, rate: +(BOILER.perSecond * (1 + GAIN.boil * m.boil)).toFixed(3) };
}

function pressure(remaining: number, elapsed: number, most: number = BOILER.capacity, rate: number = BOILER.perSecond) {
  const seconds = Math.max(0, elapsed / HZ - BOILER.pause);
  return Math.min(most, remaining + rate * seconds);
}

export function steamLeft(u: Person, tick: number) {
  const { most, rate } = boiler(u.type, u.career);
  return pressure(Number(u.mem.steam ?? most), tick - Number(u.mem.steamTick ?? tick), most, rate);
}

/** Pass only events at or before the playhead. A worker can be several seconds ahead. */
export function steamAt(events: readonly SimEvent[], id: string, tick: number, full: number = BOILER.capacity) {
  const e = events.findLast(e => e.tick <= tick && e.id === id && e.steam);
  return e?.steam ? pressure(e.steam.remaining, tick - e.tick, e.steam.most, e.steam.rate) : full;
}

export function canPull(us: Units, u: Person, metres: number, reserve = 0) {
  return steamLeft(u, us.sim.tick) >= steamCost(metres) + reserve;
}

/** Call once at launch, after all clearance and flight checks. The same line
 * can carry him from a low approach to a climb without paying ignition twice. */
export function spendSteam(us: Units, u: Person, metres: number, action: SteamUse['action'], swing?: Swing) {
  const t = us.sim.tick, cost = steamCost(metres) + (swing?.burst ? BURST_COST : 0), remaining = steamLeft(u, t) - cost;
  if (!(remaining >= 0)) return false;
  const { most, rate } = boiler(u.type, u.career);
  u.mem.steam = remaining;
  u.mem.steamTick = t;
  us.sim.emit('steam', u.id, '', us.at(u), { steam: { remaining, cost, metres, action, swing, ...(most !== BOILER.capacity && { most }), ...(rate !== BOILER.perSecond && { rate }) } });
  return true;
}
