// Taken from the simulation, not worked out: how often shots hit, and who wins one against one. Written by scripts/power-measured.mjs.
import type { Scored } from './power.ts';

export type Shooter = 'archer' | 'longbow' | 'bowman' | 'mounted';
export const MEASURED: { on: string; hits: Record<Shooter, number>; aim: Record<Shooter, readonly (readonly [metres: number, hits: number])[]>; duels: Partial<Record<Scored, number>> } = {
  on: 'December 30 and 31, 2026',
  /** at 15 metres, on somebody of ordinary build who stands still */
  hits: { archer: 0.41, bowman: 0.289, mounted: 0.184, longbow: 0.218 },
  aim: {
    archer: [[4, 0.997], [6, 0.903], [8, 0.768], [10, 0.646], [12, 0.539], [14, 0.448], [16, 0.371], [18, 0.308], [20, 0.261], [22, 0.22], [24, 0.183]],
    bowman: [[4, 0.995], [6, 0.87], [8, 0.701], [10, 0.552], [12, 0.429], [14, 0.327], [16, 0.252], [18, 0.192], [20, 0.147], [22, 0.112], [24, 0.088]],
    mounted: [[4, 0.925], [6, 0.721], [8, 0.543], [10, 0.399], [12, 0.296], [14, 0.215], [16, 0.158], [18, 0.116], [20, 0.088], [22, 0.071], [24, 0.057]],
    longbow: [[4, 0.997], [6, 0.903], [8, 0.768], [10, 0.646], [12, 0.539], [14, 0.234], [16, 0.196], [18, 0.154], [20, 0.123], [22, 0.099], [24, 0.081]],
  },
  /** Mean win share against all 45 other fighters. Every opponent has equal weight, draws count half.
   * 5,040 previous duels (8 per pair) plus 810 with the Infernal Host (2 per pair), half each way. */
  duels: { archer: 0.447, guard: 0.603, mason: 0.135, longbow: 0.407, crossbow: 0.637, knight: 0.742, pikeman: 0.289, griffinKnight: 0.735, vanguard: 0.629, demolitionist: 0.332, footman: 0.278, axeman: 0.261, shield: 0.439, ladder: 0.335, bowman: 0.424, captain: 0.394, blackKnight: 0.715, torch: 0.289, crew: 0.161, dornak: 0.889, sapper: 0.237, stealthGrappler: 0.456, mountedArcher: 0.724, batSwarm: 0.193, orc: 0.344, orcbow: 0.474, warg: 0.446, troll: 0.757, golem: 0.851, powderGoblin: 0.057, siegeGiant: 0.801, necromancer: 0.287, harpy: 0.9, wyvern: 0.842, zombie: 0.174, zombear: 0.744, imp: 0.283, hellhound: 0.372, cinderborn: 0.067, chainFiend: 0.639, gargoyle: 0.722, succubus: 0.528, hellsmith: 0.533, infernalGolem: 0.917, soulReaper: 0.644, pitLord: 0.867 },
};
