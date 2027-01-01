// The whole model of a unit for its page in the field guide: it stands alone on open ground, to be turned and looked at up close.
// Made up by hand like the scenes of the gallery, so nothing has to be simulated. A new unit needs a line in SIZE when it is not about as tall and wide as a man.
import { CALM, type EngineType, type RaiderType, type Scenario, type UnitKind, type V3 } from '../../sim/model.ts';
import { DECK, POSTS } from '../../sim/dornak.ts';
import { bodyShape } from '../../sim/roster.ts';
import { MOUNTS, SEAT, SEATED, rides } from '../../sim/saddle.ts';
import { SCENARIOS } from '../../sim/scenarios.ts';
import { ANIM, ENGINE, LADDER } from '../../sim/tune.ts';
import type { Recording } from '../recording.ts';
import { Show } from '../view/show.ts';
import { ENTRIES } from './entries.ts';

type Folk = UnitKind | RaiderType;
/** One yard for all of them, so that going from one model to the next does not build the ground again. */
const YARD: Scenario = { ...SCENARIOS.sandbox, id: 'guide-model', name: 'Field guide', weather: CALM, terrain: [], groups: [], impacts: [] };
/** Seconds one recording lasts before it begins again. */
const LONG = 120;
/** Pages of engines whose name in the game is another one, and whose side they are on. */
const ENGINES: Record<string, [EngineType, 'home' | 'raid']> = { ballista: ['ballista', 'home'], mangonel: ['mangonel', 'home'], volley: ['volley', 'home'], rocks: ['rocks', 'home'], catapult: ['catapult', 'raid'], trebuchet: ['trebuchet', 'raid'], bolt: ['ballista', 'raid'], raidVolley: ['volley', 'raid'], ram: ['ram', 'raid'], tower: ['tower', 'raid'], bastion: ['bastion', 'raid'] };
/** Who is shown in the air, and how high their middle is lifted. */
const ALOFT: Record<string, number> = { batSwarm: 1.1, gargoyle: .9, harpy: .9, giantEagle: 1.6 };
/** How high the model reaches above the ground, how wide it is with everything it carries, and for one in the air how high its lowest part hangs, in metres. */
const SIZE: Record<string, [high: number, wide: number, low?: number]> = {
  imp: [1.3, 1.1], hellhound: [1.2, 2.3], cinderborn: [1.3, 1], chainFiend: [2.65, 2.2], gargoyle: [2.85, 2.5, .8],
  succubus: [2.1, 2.2], hellsmith: [2.2, 1.8], infernalGolem: [7.2, 4.1], soulReaper: [2.85, 1.9], pitLord: [4.2, 4.5],
  pikeman: [4, 1.6], crossbow: [2.1, 1.8], griffinKnight: [2.7, 3.1], vanguard: [1.7, 1.5], demolitionist: [1.6, 1.4], mountainMage: [1.6, 1.4], reliefCavalry: [3.9, 3], warhorse: [2.3, 2.9], bayHorse: [2.2, 2.7], griffin: [2.3, 3.1], giantEagle: [3.4, 3.2, 1.2],
  orc: [2.1, 1.6], axeman: [2.2, 1.5], captain: [2.9, 1.6], blackKnight: [2.6, 1.6], troll: [3.6, 2.6], golem: [5, 4], siegeGiant: [4.3, 3], dornak: [4.6, 5.6], warg: [1.4, 2.3], zombear: [1.5, 2.4], mountedArcher: [2.8, 2.8], batSwarm: [2.9, 2.2, .5], powderGoblin: [1.4, 1.1], harpy: [2.9, 2.6, .9], wyvern: [1.9, 5],
  dog: [.9, 1.3], ballista: [2.3, 2.4], mangonel: [2, 2.8], volley: [2.8, 3.2], rocks: [1.1, 1.5], catapult: [2.4, 3.2], trebuchet: [6.4, 5], bolt: [1.6, 2.2], raidVolley: [2.8, 3.4], ram: [2.6, 3.8], tower: [6.8, 4], bastion: [8.9, 5.4], ladder: [5.3, 1],
};
const MAN: (typeof SIZE)[string] = [2, 1.3];

/** Pages that have a model: everybody, every engine, the dogs and the ladder. */
export const MODELS: ReadonlySet<string> = new Set(ENTRIES.filter(e => ['people', 'raiders', 'siege', 'engines'].includes(e.group) || e.id === 'dog').map(e => e.id));

function build(id: string): Recording {
  const g = new Show(YARD), side = ENTRIES.find(e => e.id === id)!.group === 'people' ? 'home' as const : 'raid' as const;
  const stand = (type: Folk, x = 0, y = 0, z = 0, code = 0, yaw = 0) => { const { r, hh } = bodyShape(type); return g.body('unit', type, side, [r, hh, r], [x, y + r + hh, z], yaw, code ? (_, a) => { a[8] = code; } : undefined); };
  if (id in ENGINES) { const [type, whose] = ENGINES[id]; g.body('engine', type, whose, ENGINE[type].dims, [0, ENGINE[type].dims[1] / 2, 0], 0); }
  else if (id === 'ladder') g.body('ladder', 'ladder', 'raid', [LADDER.width, LADDER.length, LADDER.thick], [0, LADDER.length / 2, 0], 0);
  else if (id === 'dog') g.body('unit', 'warg', 'home', [.25, .25, .25], [0, .5, 0], 0, undefined, { animal: 'dog' });
  else if (id === 'batSwarm') ([[0, 0, 0], [.8, .5, -.3], [-.8, .35, .2], [.35, -.45, .5], [-.4, .9, -.5]] as V3[]).forEach(([x, y, z]) => stand('batSwarm', x, y + ALOFT.batSwarm, z, ANIM.wall + .6));
  else {
    const type = (id === 'ladderman' ? 'ladder' : id) as Folk;
    if (rides(type)) { const mount = MOUNTS[type]; stand(type, 0, SEAT[mount], 0, SEATED.ride); stand(mount); }
    else { stand(type, 0, ALOFT[id] ?? 0, 0, id in ALOFT ? ANIM.wall + .6 : 0); if (type === 'dornak') POSTS.forEach(([x, z], i) => stand('bowman', x, DECK, z, 0, 30 * (i - 1))); }
  }
  return Object.assign(g.make(LONG), { scenario: YARD });
}
const made = new Map<string, Recording>();
export const modelOf = (id: string): Recording => { let r = made.get(id); if (!r) made.set(id, (r = build(id))); return r; };

/** Where the camera stands to have all of it in the picture, a little to one side of its face. */
export function modelView(id: string): { eye: V3; at: V3 } {
  const [high, wide, low = 0] = SIZE[id] ?? MAN, at: V3 = [0, low + (high - low) * .46, 0], far = Math.max((high - low) * 1.75, wide * 1.55) + wide * .3;
  return { at, eye: [at[0] + far * .5, at[1] + far * .2, at[2] + far * .84] };
}
