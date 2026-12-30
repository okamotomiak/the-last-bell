// Siege towers come in heights: two to four storeys in wood, three to six in stone and iron. The rules and the drawing share these measures.
// An engine without a number of storeys has the size they all had before there was a choice, so old battles and saves keep theirs.
import { GALLERY, RISE, SHOVE } from './bastion-plan.ts';
import { GARRISON, HANDS, type EngineType, type V3 } from './model.ts';
import { ENGINE, SEATS } from './tune.ts';

export type TowerType = 'tower' | 'bastion';
export interface Build {
  storeys: number; dims: V3; mass: number;
  /** what the storeys over the first size add to its height */ rises: number;
  /** the floor the raiders cross from, and the hinge of the ramp: up and ahead */ deck: number; hinge: readonly [number, number]; ramp: number;
  /** the walls its ramp reaches */ rise: readonly [number, number];
  /** who pushes it: men, or giants for the stone one, and where they stand */ hands: number; spots: V3[];
  /** price over that of the first size, without those who push it */ extra: number;
  /** hits it stands, as TOUGH in engines.ts */ tough: number;
}
/** What one storey more adds to its height, and to its width and length. */
export const STOREY = { tower: { up: 1.465, wide: .15 * 1.465, long: .12 * 1.465, mass: 850, price: 9, tough: 1 }, bastion: { up: 1.79, wide: .1 * 1.79, long: .076 * 1.79, mass: 3000, price: 12, tough: 2 } } as const;
export const LOWEST = { tower: 2, bastion: 3 } as const, TALLEST = { tower: 4, bastion: 6 } as const;
/** From this many storeys on it takes two giants. They push at one beam, a twin wheel stands beside each of the four, and all of that is wider than the walls. */
export const TWO = 5, BEAM = { y: 2.72, out: 2.42 };
const RAMPS = [2.05, 2.15, 2.25], TOUGHNESS = { tower: 5.5, bastion: 12 };
/** Nobody stands under the wheels: two at the bar and two with poles, four at the bar and two with poles, four at the bar and two on either side. */
const PUSHERS: [number, number][][] = [[], [[.6, -1.89], [-.6, -1.89], [1.36, -1.89], [-1.36, -1.89], [.9, -2.64], [-.9, -2.64]], [[.6, -1.98], [-.6, -1.98], [1.36, -1.98], [-1.36, -1.98], [2.01, .22], [-2.01, .22], [2.01, -1.12], [-2.01, -1.12]]];

export const isTower = (t?: string): t is TowerType => t === 'tower' || t === 'bastion';
/** A height there is, or the first size when none is given. */
export const heightOf = (type: TowerType, storeys?: number) => Number.isFinite(storeys) ? Math.min(TALLEST[type], Math.max(LOWEST[type], Math.round(storeys!))) : LOWEST[type];
const made = new Map<string, Build>();
export function towerBuild(type: TowerType, storeys?: number): Build {
  const n = heightOf(type, storeys), key = type + n, old = made.get(key); if (old) return old;
  const k = n - LOWEST[type], S = STOREY[type], D = k * S.up, [w, h, d] = ENGINE[type].dims, stone = type === 'bastion', pair = stone && n >= TWO;
  const dims: V3 = [w + k * S.wide + (pair ? .7 : 0), h + D, d + k * S.long], y = -dims[1] / 2, hinge = stone ? [4.3324 + D, 1.5] as const : [3.62 + D, 1.2] as const;
  const spots: V3[] = stone ? pair ? [1, -1].map(s => [s * 1.42, y, -3.58 - .068 * k]) : [[SHOVE[0] + .08 * k, y, SHOVE[1] - .09 * k]] : k ? PUSHERS[k].map(([x, z]) => [x, y, z]) : SEATS('tower', 'raid');
  const b: Build = { storeys: n, dims, mass: ENGINE[type].mass + k * S.mass, rises: D, deck: stone ? GALLERY + D : 3.55 + D, hinge, ramp: stone ? 2.45 : RAMPS[k], rise: stone ? [RISE[0] + D, RISE[1] + D] : [2 + D, 4.6 + D], hands: spots.length, spots, extra: k * S.price, tough: TOUGHNESS[type] + k * S.tough };
  made.set(key, b); return b;
}
/** Hands an engine takes, whatever it is. */
export const handsOf = (type: EngineType, storeys?: number) => isTower(type) ? towerBuild(type, storeys).hands : HANDS[type];
/** Everybody who comes with it. */
export const comingWith = (type: EngineType, storeys?: number) => handsOf(type, storeys) + (type === 'bastion' ? GARRISON : 0);

/** How much higher than they counted the wall may turn out to be. */
const SPARE = .2;
/** The lowest one whose ramp comes down on a wall this high, or the tallest when none does. Before anybody has seen the wall they bring the first size. */
export function storeysFor(type: TowerType, wall?: number): number {
  let n: number = LOWEST[type]; if (!wall) return n;
  while (n < TALLEST[type] && towerBuild(type, n).rise[1] < wall + SPARE) n++;
  return n;
}
/** Whether any of them gets over it. */
export const reaches = (type: TowerType, wall?: number) => !wall || towerBuild(type, TALLEST[type]).rise[1] >= wall;
/** The heights of the towers a raid brings, as far as they are not the first size: for whoever sets it up. */
export const tallFor = (type: EngineType, wall?: number): { storeys?: number } => { if (!isTower(type)) return {}; const n = storeysFor(type, wall); return n > LOWEST[type] ? { storeys: n } : {}; };
