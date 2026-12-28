// Defences for the castles that come already built: ones that hold and ones that look right and fail.
import { CASTLES } from '../src/sim/challenges/castles.ts';
import { nextId, restY, surfaceAt, type Blueprint, type Piece, type Scenario, type Unit } from '../src/sim/model.ts';
import { row, type Put, type PutUnit } from '../src/sim/layout.ts';
import { tickOf, type Command } from '../src/sim/tune.ts';

/** Adds traps and people to a castle. */
export function man(s: Scenario, traps: Put[], people: PutUnit[]): Blueprint {
  const pieces = s.starter.pieces.filter(p => p.fixed), units: Unit[] = [];
  for (const [kind, x, z, yaw = 0] of traps) { if (kind === 'arch') continue; const p: Piece = { id: nextId(kind, pieces), kind, x, y: 0, z, yaw }; p.y = restY(p, pieces, s.terrain); pieces.push(p); }
  for (const [kind, x, z, yaw = 0] of people) units.push({ id: nextId(kind, units), kind, x, y: surfaceAt(x, z, pieces, s.terrain), z, yaw });
  return { ...s.starter, pieces, units };
}
export interface Plan { bp: Blueprint; script?: { tick: number; cmd: Command }[] }
const { narrows: N, lantern: L } = CASTLES, at = (t: number, ...cmds: Command[]) => cmds.map(cmd => ({ tick: tickOf(t), cmd })), fire = at(6, { type: 'fire', on: true });
const line = (kind: PutUnit[0], xs: number[], z: number): PutUnit[] => xs.map(x => [kind, x, z]), own = (s: Scenario): PutUnit[] => s.starter.units.map(u => [u.kind, u.x, u.z]);
const wide = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => +(a + ((b - a) * i) / (n - 1)).toFixed(2));

// Everybody has to come up the last staircase, so nearly all the money stands at its head: bows along the edge, guards beside
// the top step and round the bell. Nobody is left on the wall or in the lower streets, where they fall a few at a time.
const hillWatch = [
  ...line('archer', [0.7, -7, -5.9, -4.8, -3.7, 1.8], -28),
  ...own(L).filter(([kind]) => kind === 'guard'),
  ...line('guard', [-9.8, -11.6, -12.4], -27.6), ...line('guard', [-10, -9.2, -10.8], -28.6), ...line('guard', [-1.5, 0, 1.5], -29.6),
];

// Three bows beside the timber patch, and everybody else at the head of the one broad stair. The oil is never lit: slippery oil trips
// raiders for the whole siege, burning oil is gone in eleven seconds.
const gapOil: Put[] = [...row('oil', 2, -5.2, 1.85, 2.4), ...row('oil', 2, -5.2, 1.85, -2.4), ...row('oil', 2, 6.4, 1.85, 2.6)];
const stairWatch = [
  ...line('archer', [-9.5, -8, -0.9], -1.2), ...line('archer', [-3.2, -4.2, -5.2, 3.2, 4.2, 5.2], -15.3),
  ...own(N).filter(([kind]) => kind === 'guard'), ...line('guard', [-0.7, 0.7], -16.2), ...line('guard', [-2.1, 2.1, 0], -17),
];

export const CASTLE_PLANS: Record<string, Record<string, Plan>> = {
  narrows: {
    starter: { bp: N.starter },
    none: { bp: man(N, [], []) },
    patch: { bp: man(N, [...row('caltrops', 3, -5.8, 1.62, -2.6), ...row('caltrops', 2, -1.6, 1.62, -9.4), ...row('pit', 3, -5.4, 1.3, -4.2)], [...own(N), ...line('archer', [-3.4, -2.6, 2.6, 3.4], -15.3), ...line('archer', [-10.6, -7.2, -0.1], -1.6), ...line('guard', [-0.7, 0.7], -16.2)]) },
    best: { bp: man(N, [...gapOil, ...row('caltrops', 2, -0.8, 1.62, -9.4)], stairWatch) },
    // the same oil set alight at once: it burns out in seconds and takes the timber patch with it, and the bows on the wall are cut off. Two fights in three are lost
    burnt: { bp: man(N, [...gapOil, ...row('caltrops', 2, -0.8, 1.62, -9.4), ['logroll', 0, -7.3]], [...own(N), ...line('archer', [-10.6, -7.2, -0.1], -1.6), ...line('guard', [-0.7, 0.7], -16.2)]), script: fire },
    wallonly: { bp: man(N, [], [...own(N), ...line('archer', [...wide(-18.4, -14.8, 5), ...wide(-10.8, -7.6, 4), ...wide(13.8, 18.6, 6)].map(x => x + 0.31), -2), ...line('archer', [-0.2, 1.1], -1.6)]) },
    stairsonly: { bp: man(N, [...row('pit', 3, -1.3, 1.3, -9.2), ...row('caltrops', 3, -1.6, 1.62, -7.6)], [...line('guard', [-2, -1.2, -0.4, 0.4, 1.2, 2], -15.2), ...line('archer', [-6, -5, -4, -3, 3, 4, 5, 6], -15.2)]) },
    gatetraps: { bp: man(N, [...row('pit', 4, 5.5, 1.3, 2.6), ...row('caltrops', 3, 5.8, 1.62, 4), ...row('caltrops', 3, 5.8, 1.62, -2)], [...own(N), ...line('archer', [1.1, 14.1, 15.4, 17.4], -1.6)]) },
  },
  lantern: {
    starter: { bp: L.starter },
    none: { bp: man(L, [], []) },
    best: { bp: man(L, [...row('caltrops', 2, -10, 1.62, -8.4), ['pit', -10.2, -9.6], ...row('caltrops', 2, 6.6, 1.62, -12), ['caltrops', 8, -17.4], ['caltrops', -4, -25.4], ['pit', -2.4, -25.2], ['pit', -1.1, -25.2]], hillWatch) },
    wallonly: { bp: man(L, [], [...own(L), ...line('archer', [...wide(-17.6, -11.6, 9), ...wide(11.6, 17.6, 9)], -1.9)]) },
    toponly: { bp: man(L, [['caltrops', -4, -25.4], ['pit', -2.4, -25.2]], [...line('guard', [-9.2, -10, -10.8, -11.6], -27.4), ...line('archer', wide(-7, 8, 12), -27.6)]) },
    gate: { bp: man(L, [...row('oil', 2, -0.95, 1.85, 2.8), ...row('oil', 2, -0.95, 1.85, -2.2), ...row('caltrops', 3, -1.6, 1.62, -4.2), ['logroll', 0, -6.4]], [...own(L), ...line('archer', [-15, -14, 14, 15], -1.8), ...line('archer', wide(-6, 6, 6), -11.2)]), script: fire },
  },
};
