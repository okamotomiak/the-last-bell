// Where the moving parts, the ropes and the hands of a siege tower are, at every height it is built in. The models come from art/siege-towers, and from
// art/bastion for the first one of stone. The rules' own measures are in src/sim/belfry.ts. Metres from its middle on the ground, ahead being +z.
import { BEAM, towerBuild, LOWEST, TWO, type Build, type TowerType } from '../../sim/belfry.ts';
import { loftOf, widens } from '../../sim/bastion-plan.ts';

export interface TowerLook {
  type: TowerType; build: Build; /** how much higher than the first size */ D: number; /** the name of its model */ model: string;
  /** side, up and ahead. The tallest wooden one has a third pair in the middle */ wheel: readonly [number, number, number]; hinge: readonly [number, number]; ramp: number;
  /** the lean of the ramp when it is up */ up: number;
  /** where a chain is held on a post, and on the ramp */ post: readonly [number, number, number]; eye: readonly [number, number, number];
  /** how far it tips once the front wheels are gone */ sinks: number;
  /** the bar at the back: how high, how far back, half as long as it is */ bar: readonly [number, number, number]; /** the bars at its sides, and how far they stick out */ sides: readonly number[]; out: number;
  /** the tips of the two masts */ mast: readonly [number, number, number];
  /** how far back the ladder is at a height, for every metre up how much nearer, and the top of its poles */ ladder: { foot: number; lean: number; top: number };
  /** two giants */ two: boolean; /** the ladder at the back of the stone one is so much further back than on the first */ back: number; /** steps inside */ steps: number;
}
const BRACED = 1.13, FOOT = .62;
function wooden(b: Build): TowerLook {
  const k = b.storeys - LOWEST.tower, D = b.rises, wide = .075 * D, long = .06 * D, deck = b.deck, side = (y: number) => .97 + wide * Math.max(0, deck - y) / (deck - FOOT) + .012 * (deck - y), end = (y: number) => 1.07 + long * Math.max(0, deck - y) / (deck - FOOT) + .012 * (deck - y);
  const foot = -end(FOOT) - .4, head = -end(deck) - .125, lean = (head - foot) / (deck + .85 - .16);
  return { type: 'tower', build: b, D, model: k ? `tower-${b.storeys}` : 'tower', wheel: [1.19 + wide + .02 * k, [.4, .47, .5][k], [.792, .86, 1.1][k]], hinge: b.hinge, ramp: b.ramp, up: -86 * Math.PI / 180, post: [side(deck) - .02, deck + .86, end(deck) + .02], eye: [.7, .05, b.ramp - .28],
    sinks: [.164, .16, .03][k], bar: [1.08, -BRACED - long - (k ? .17 : 0), [1, 1.72, 1.8][k]], sides: k > 1 ? [.72, -.62] : [], out: 2.32, mast: [side(deck + 2.45) - .03, deck + 2.45, -end(deck + 2.45) + .06], ladder: { foot: foot - .16 * lean, lean, top: deck + .85 }, two: false, back: 0, steps: 0 };
}
function stone(b: Build): TowerLook {
  const D = b.rises, wide = .05 * D, long = .038 * D, two = b.storeys >= TWO;
  return { type: 'bastion', build: b, D, model: D ? `bastion-${b.storeys}` : 'bastion', wheel: [1.6 + wide, .7424, .87 + long], hinge: b.hinge, ramp: b.ramp, up: -.7505, post: [1.185, 6.842 + D, 1.325], eye: [.77, .06, 2.23], sinks: .13,
    bar: [BEAM.y, -1.66 - long, BEAM.out], sides: [], out: 0, mast: [0, 0, 0], ladder: { foot: 0, lean: 0, top: 0 }, two, back: widens(D), steps: loftOf(D) };
}
const known = new Map<Build, TowerLook>();
export function towerLook(type: TowerType, storeys?: number): TowerLook { const b = towerBuild(type, storeys); let l = known.get(b); if (!l) known.set(b, l = type === 'tower' ? wooden(b) : stone(b)); return l; }
/** Every model there is. */
export const TOWER_MODELS: readonly (readonly [TowerType, number])[] = [['tower', 2], ['tower', 3], ['tower', 4], ['bastion', 3], ['bastion', 4], ['bastion', 5], ['bastion', 6]];
