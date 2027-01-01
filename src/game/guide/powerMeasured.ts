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
  /** share won of 5,040 duels, eight for each pair, four with either of them in the yard first, a draw counting half */
  duels: { archer: 0.475, guard: 0.611, mason: 0.123, longbow: 0.409, crossbow: 0.684, knight: 0.739, pikeman: 0.293, griffinKnight: 0.745, vanguard: 0.652, demolitionist: 0.355, footman: 0.279, axeman: 0.271, shield: 0.471, ladder: 0.323, bowman: 0.445, captain: 0.429, blackKnight: 0.727, torch: 0.307, crew: 0.186, dornak: 0.886, sapper: 0.255, stealthGrappler: 0.514, mountedArcher: 0.723, batSwarm: 0.198, orc: 0.393, orcbow: 0.495, warg: 0.487, troll: 0.787, golem: 0.852, powderGoblin: 0.052, siegeGiant: 0.823, necromancer: 0.291, harpy: 0.9, wyvern: 0.868, zombie: 0.209, zombear: 0.743,
    /** measured on December 30, 2026, after the rest: 288 duels, always on the castle's side, the only one he fights on */
    /** the Infernal Host, 2 duels a pair, an older measurement */
    imp: 0.283, hellhound: 0.372, cinderborn: 0.067, chainFiend: 0.659, gargoyle: 0.592, succubus: 0.528, hellsmith: 0.533, infernalGolem: 0.917, soulReaper: 0.644, pitLord: 0.867,
    mountainMage: 0.755 },
};
