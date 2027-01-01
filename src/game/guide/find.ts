// Finding a page in the field guide: the order of the pages, the smaller sets and filters for raiders, the search, and the chart
// of what beats what. Pure, so tests/guide.test.ts can check that the chart says what the pages say.
import { INFERNAL, isInfernalKind } from '../../sim/roster.ts';
import { armyName } from '../../sim/armies.ts';
import { COMMANDER, TOPICS, type Topic } from './commander.ts';
import { ENTRIES, GROUPS, entryOf, type Entry, type Group } from './entries.ts';

/** The page of charts, Power.tsx. */
export const POWER: Topic = { id: 'power', name: 'Power charts', face: '/ui/units/knight.webp', line: 'Compare strength, cost, duels and accuracy.' };

/** The raiders in smaller sets, in reading order. The test fails when one is left out. */
export const SETS: [name: string, ids: string[]][] = [
  ['Rank and file', ['footman', 'axeman', 'shield', 'blackKnight', 'ladderman', 'crew', 'torch', 'orc', 'zombie']],
  ['Shooters and leaders', ['bowman', 'orcbow', 'mountedArcher', 'captain', 'necromancer']],
  ['Diggers, climbers, blasters', ['sapper', 'stealthGrappler', 'powderGoblin']],
  ['Giants and beasts', ['troll', 'siegeGiant', 'golem', 'dornak', 'warg', 'zombear']],
  ['In the air', ['batSwarm', 'harpy', 'wyvern']],
  [armyName.infernal, [...INFERNAL]],
];
export const setOf = (id: string) => SETS.find(s => s[1].includes(id))?.[0];

/** What raiders can be filtered by. Somebody who marches in two armies has both. */
export const TAGS = {
  classic: { name: armyName.classic, ids: ['footman', 'axeman', 'shield', 'ladderman', 'crew', 'torch', 'bowman', 'mountedArcher', 'captain', 'blackKnight', 'sapper', 'stealthGrappler', 'dornak', 'batSwarm'] },
  fantasy: { name: armyName.fantasy, ids: ['footman', 'shield', 'orc', 'orcbow', 'necromancer', 'powderGoblin', 'troll', 'siegeGiant', 'golem', 'warg', 'harpy', 'wyvern'] },
  infernal: { name: armyName.infernal, ids: [...INFERNAL] },
  zombies: { name: 'Zombies', ids: ['zombie', 'zombear'] },
  walls: { name: 'Breaks walls', ids: ['axeman', 'orc', 'sapper', 'powderGoblin', 'troll', 'siegeGiant', 'golem', 'dornak', 'imp', 'cinderborn', 'hellsmith', 'infernalGolem'] },
  climbs: { name: 'Gets over walls', ids: ['ladderman', 'zombie', 'stealthGrappler', 'warg', 'zombear', 'infernalGolem'] },
  flies: { name: 'Flies', ids: ['batSwarm', 'harpy', 'wyvern', 'gargoyle'] },
} as const satisfies Record<string, { name: string; ids: string[] }>;
export type Tag = keyof typeof TAGS;
export const tagged = (id: string, tag: Tag | null) => !tag || (TAGS[tag].ids as readonly string[]).includes(id);

export interface Shelf { group: Group; name: string; count: number; sets: { name?: string; pages: Entry[] }[] }
/** Every group with its pages, as the list and the front page show them. */
export const SHELVES: Shelf[] = (Object.keys(GROUPS) as Group[]).map(group => {
  const pages = ENTRIES.filter(e => e.group === group);
  return { group, name: GROUPS[group].name, count: pages.length, sets: group === 'raiders' ? SETS.map(([name, ids]) => ({ name, pages: ids.map(entryOf) })) : [{ pages }] };
});
/** The same order for the arrows. */
export const PAGES: Entry[] = SHELVES.flatMap(s => s.sets.flatMap(x => x.pages));

// ---- search ----
/** Other words people may type. */
const ALSO: Record<string, string> = {
  imp: 'saboteur thief clappers', hellhound: 'hound dog tracker', cinderborn: 'fuse bomb explosion', chainFiend: 'jailer winch hook',
  gargoyle: 'stained glass statue', succubus: 'enchantress charm', hellsmith: 'blacksmith hammer repair', infernalGolem: 'imp thrower belfry carriage', soulReaper: 'scythe lantern', pitLord: 'boss axe',
  plank: 'floor platform walkway', roof: 'shelter cover slate hides tiles canopy shed', platform: 'floor storey level deck castle elevated raised upper tower keep multi', hoarding: 'hourd gallery brattice roof machicolation shelter', stone: 'wall', timberWall: 'fence palisade', gate: 'door', bridge: 'moat', stairs: 'ladder up', caltrops: 'spikes', pit: 'hole trench', moat: 'ditch water dig fascine brushwood', oil: 'burn flame', crossbow: 'crossbowman', guard: 'soldier swordsman',
  longbow: 'longbowman longbowmen rain of arrows plunging fire volley archers indirect', archer: 'bow bowman', shield: 'shield wall testudo', troll: 'ogre giant', siegeGiant: 'ogre giant', dornak: 'elephant mammoth beast', wyvern: 'dragon', warg: 'wolf', bolt: 'enemy ballista', raidVolley: 'enemy crossbow cart multi shot bolts', tower: 'belfry', bastion: 'belfry giant orc archers fantasy', ladderman: 'ladder bearer',
  tackle: 'luff gun gyn whip purchase pulley sheave hoist crane lift counterweight mechanical advantage', volley: 'crossbow cart multi shot organ rack bolts engine', dog: 'hound kennel pet animal', bear: 'animal pen', trip: 'trigger mechanism', plate: 'pressure trigger weight mechanism', lever: 'trigger handle switch mechanism', contact: 'trigger mechanism delay chain reaction', signal: 'link connect wire', bow: 'automatic arrow trap mechanism', slide: 'sliding door portcullis winch mechanism', cart: 'wagon track rail mechanism', pitch: 'barrel burn flame mechanism', water: 'barrel fire douse mechanism', smokePot: 'smoke bomb screen cloud fog hide clay mechanism', brazier: 'fire basket coals burn flame mechanism', powderKeg: 'gunpowder keg bomb explosive explosion barrel mechanism', alarm: 'warning mechanism', wire: 'red wire let out', chain: 'iron line heavy', pulley: 'wheel counterweight hoist', hinge: 'pivot joint drawbridge swing', ring: 'rope join knot fork split tie branch', sand: 'soft landing cushion base weight stone break repair drop', spikes: 'points iron nails sharp studded', formations: 'group squad band pike wall line wedge square move', promotions: 'level up rank xp experience veteran training', healer: 'heal wounded', mason: 'repair builder', stealthGrappler: 'ninja hook', zombear: 'undead bear', batSwarm: 'bats',
};
const plain = (t: string) => t.toLowerCase().replace(/\[([^\]|]*)\|[^\]]*\]/g, '$1').replace(/\(?\{\w+\}\)?/g, '').replace(/[’']/g, '').replace(/\s+/g, ' ');
const INDEX: { e: Entry | Topic; name: string; also: string; lines: (readonly [string, string])[] }[] = [...PAGES.map(e => ({ e, name: plain(e.name), also: plain(`${isInfernalKind(e.id) ? 'infernal host demons hell' : ''} ${ALSO[e.id] ?? ''} ${GROUPS[e.group as Group].name}`), lines: [e.what, ...e.how, ...e.good, ...e.bad, ...e.steps].map(t => [t, plain(t)] as const) })),
  { e: POWER, name: plain(POWER.name), also: 'score cost value strength stats statistics compare rankings graphs numbers balance damage toughness attack price shots distance', lines: [[POWER.line, plain(POWER.line)]] },
  ...TOPICS.map(e => ({ e, name: plain(e.name), also: plain(`${COMMANDER} captain ai scouts strategy plan`), lines: [[e.line, plain(e.line)] as const] }))];
export interface Hit { page: Entry | Topic; /** the line it was found in, when the name does not say why it is here */ line?: string }
/** Pages that hold every word typed: names first, then other words for them, then what the pages say. */
export function search(typed: string): Hit[] {
  const q = plain(typed).trim(), all = q.split(' ').filter(Boolean); if (!all.length) return [];
  // the start of a word, so that "ram" does not find "frame"
  const starts = (t: string, w: string) => ` ${t.replace(/[^a-z0-9]+/g, ' ')}`.includes(` ${w}`), out: (Hit & { score: number })[] = [];
  for (const { e, name, also, lines } of INDEX) {
    if (!all.every(w => starts(name, w) || starts(also, w) || lines.some(l => starts(l[1], w)))) continue;
    const inName = all.every(w => starts(name, w)), near = all.every(w => starts(name, w) || starts(also, w)), n = lines.filter(l => all.some(w => starts(l[1], w))).length;
    const line = near ? undefined : (lines.find(l => all.every(w => starts(l[1], w))) ?? lines.find(l => all.some(w => starts(l[1], w))))?.[0];
    out.push({ page: e, line, score: name === q ? 1000 : inName ? (name.startsWith(q) ? 500 : 400) : near ? 200 : Math.min(n, 9) });
  }
  return out.sort((a, b) => b.score - a.score).map(({ page, line }) => ({ page, line }));
}

// ---- what beats what ----
/** The defences across the top, and the words that name them on a raider's page. */
export const ANSWERS: Record<string, RegExp> = {
  longbow: /longbow|rain of arrows/i, archer: /archer|arrow|shoot|focus/i, crossbow: /crossbow|bolt/i, guard: /guard|sally|sword|defender/i, pikeman: /pike/i, vanguard: /vanguard/i, demolitionist: /demolitionist|barrel/i, mountainMage: /mountain mage/i, mason: /mason|mend/i, dog: /dog/i, ballista: /ballista|bolt/i, mangonel: /mangonel|stones/i,
  rocks: /rocks/i, caltrops: /caltrops/i, pit: /pit/i, snare: /snare/i, logroll: /log/i, oil: /fire/i, stone: /stone|wall/i,
};
type Row = [stops: string, wasted?: string];
/** For each raider, what stops it and what is wasted on it. An empty square means neither. */
const CHART: Record<string, Row> = {
  footman: ['archer guard caltrops pit logroll'], axeman: ['archer rocks stone'], shield: ['crossbow ballista mangonel caltrops pit snare logroll', 'archer'], ladderman: ['archer guard'], crew: ['archer guard'], torch: ['archer mason stone'], orc: ['archer caltrops'], zombie: ['guard'],
  bowman: ['archer guard stone'], orcbow: ['archer'], mountedArcher: ['pit stone'], captain: ['crossbow guard ballista pit snare'], blackKnight: ['crossbow knight ballista pit snare rocks'], necromancer: ['archer'],
  sapper: ['archer mason mangonel'], stealthGrappler: ['guard'], powderGoblin: ['archer mason', 'guard pikeman'],
  troll: ['archer dog snare vanguard demolitionist', 'guard'], siegeGiant: ['dog ballista mangonel oil vanguard demolitionist mountainMage'], golem: ['ballista mangonel logroll stone vanguard', 'archer guard'], dornak: ['archer ballista mangonel oil vanguard', 'guard'], warg: ['guard dog'], zombear: ['archer guard'],
  batSwarm: ['guard', 'archer'], harpy: ['archer'], wyvern: ['guard pikeman ballista'],
  imp: ['archer guard caltrops'], hellhound: ['guard pikeman snare'], cinderborn: ['archer crossbow', 'guard'], chainFiend: ['archer crossbow vanguard'],
  gargoyle: ['crossbow', 'caltrops'], succubus: ['archer longbow'], hellsmith: ['archer crossbow'], infernalGolem: ['ballista mangonel'],
  soulReaper: ['archer crossbow'], pitLord: ['ballista mangonel vanguard', 'guard'],
  catapult: ['archer guard ballista mangonel stone demolitionist mountainMage'], trebuchet: ['archer guard demolitionist mountainMage'], bolt: ['archer ballista stone'], raidVolley: ['mangonel guard stone'], ram: ['archer guard ballista mangonel stone demolitionist'], tower: ['archer guard demolitionist'], bastion: ['dog ballista mangonel stone'], ladder: ['archer guard rocks stone'],
};
export type Mark = 'stops' | 'wasted';
export const mark = (raider: string, answer: string): Mark | null => { const [yes, no] = CHART[raider] ?? ['']; return yes.split(' ').includes(answer) ? 'stops' : no?.split(' ').includes(answer) ? 'wasted' : null; };
export const FOES = PAGES.filter(e => e.group === 'raiders' || e.group === 'siege');
