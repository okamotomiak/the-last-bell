// The enemy commander's part of the field guide: what its pages are, and the raid a commander would send at a castle.
// The raid is worked out by the game's own rules, so the planner never says anything the game would not do. Pure: tests/guide-commander.test.ts.
import { ARRIVES, LAST_WAVE, TROOP_COST, engineCost, waveBudget, type Army } from '../../sim/armies.ts';
import { DUO_FROM, DUOS, STYLE, counter, duoOf, scout, styleOf, traits, values, type Asset, type Castle, type Machine, type Orders, type Style } from '../../sim/commander.ts';
import type { Blueprint } from '../../sim/model.ts';
import type { Intel } from '../../sim/scouting.ts';
import { newSurvival, survivalScenario, type SurvivalState } from '../../sim/survival.ts';
import { commanderPortrait } from '../portraits.ts';
import { INFERNAL } from '../../sim/roster.ts';
import { commandSays, infernalLeaders } from '../story.ts';

export interface Topic { id: string; name: string; /** a picture under /ui */ face: string; /** one line, on the front page and for the search */ line: string }
export const TOPICS: readonly Topic[] = [
  { id: 'plan', name: 'Plan a raid', face: 'commanders/classic-engineer', line: 'Set up a castle and see whom the enemy commander would send against it.' },
  { id: 'fits', name: 'Who hurts which castle', face: 'build/gate', line: 'Which raiders do most harm to timber, stone, open ground, archers and traps.' },
  { id: 'waves', name: 'Who arrives when', face: 'units/footman', line: 'The wave in which each raider first comes, in Survival and The Long Siege.' },
  { id: 'six', name: 'The six commanders', face: 'commanders/classic-engineer', line: 'How each commander thinks, how to tell who leads the raid, and how to answer.' },
  { id: 'learns', name: 'How they learn', face: 'build/watchtower', line: 'What the scouts see, what a commander remembers, and when it is forgotten.' },
  { id: 'field', name: 'On the field', face: 'units/axeman', line: 'How raiders choose the way in, and what a captain does for them.' },
  { id: 'outwit', name: 'How to outwit them', face: 'units/guard', line: 'What to build, when to build it, and where the commander is blind.' },
].map(t => ({ ...t, id: `commander-${t.id}`, face: `/ui/${t.face}.webp` }));
export const COMMANDER = 'The enemy commander';
export const topicOf = (id: string) => TOPICS.find(t => t.id === id) ?? null;

/** One of them, and several. */
export const NAMES: Partial<Record<Asset, readonly [string, string]>> = {
  imp: ['Imp', 'Imps'], hellhound: ['Hellhound', 'Hellhounds'], cinderborn: ['Cinderborn', 'Cinderborn'], chainFiend: ['Chain Fiend', 'Chain Fiends'], gargoyle: ['Gargoyle', 'Gargoyles'],
  succubus: ['Succubus', 'Succubi'], hellsmith: ['Hellsmith', 'Hellsmiths'], infernalGolem: ['Infernal Golem', 'Infernal Golems'], soulReaper: ['Soul Reaper', 'Soul Reapers'], pitLord: ['Pit Lord', 'Pit Lords'],
  footman: ['Footman', 'Footmen'], axeman: ['Axeman', 'Axemen'], shield: ['Shield bearer', 'Shield bearers'], ladder: ['Ladder carrier', 'Ladder carriers'], bowman: ['Bowman', 'Bowmen'], orcbow: ['Orc archer', 'Orc archers'], captain: ['Captain', 'Captains'], blackKnight: ['Black knight', 'Black knights'], torch: ['Torchbearer', 'Torchbearers'],
  sapper: ['Sapper', 'Sappers'], stealthGrappler: ['Grappler', 'Grapplers'], mountedArcher: ['Mounted archer', 'Mounted archers'], batSwarm: ['Bat swarm', 'Bat swarms'], dornak: ['Dornak', 'Dornaks'],
  orc: ['Orc', 'Orcs'], warg: ['Warg', 'Wargs'], troll: ['Troll', 'Trolls'], golem: ['Forest golem', 'Forest golems'], powderGoblin: ['Powder goblin', 'Powder goblins'], harpy: ['Harpy', 'Harpies'], necromancer: ['Necromancer', 'Necromancers'], siegeGiant: ['Siege giant', 'Siege giants'], wyvern: ['Wyvern', 'Wyverns'],
  catapult: ['Catapult', 'Catapults'], ballista: ['Ballista', 'Ballistas'], volley: ['Volley cart', 'Volley carts'], ram: ['Ram', 'Rams'], trebuchet: ['Trebuchet', 'Trebuchets'], tower: ['Siege tower', 'Siege towers'], bastion: ['Stone siege tower', 'Stone siege towers'],
};
export const called = (k: Asset, n: number) => NAMES[k]![n === 1 ? 0 : 1];
export const isEngine = (k: Asset): k is Machine => !Object.hasOwn(TROOP_COST, k);
export const priceOf = (k: Asset) => (isEngine(k) ? engineCost(k, false) : TROOP_COST[k]);
/** "a, b and c" */
export const list = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0] ?? '');

type Threat = Intel['threat'];
export interface Plan { castle: Castle; wave: number; army: Exclude<Army, 'zombies'>; style: Style; /** what stopped the last raid */ by?: Threat; /** the side that held best */ side?: 'left' | 'right'; merciless: boolean; /** two raids died in the same gap */ deadly: boolean }
const castle = (c: Partial<Castle>): Castle => ({ wood: 0, stone: 0, high: 0, gates: 0, traps: 0, bows: 0, blades: 0, engines: 0, crowd: Math.min(1, c.bows ?? 0), ...c });
export const CASTLES = {
  'Timber fort': castle({ wood: 34, high: 2.2, bows: 4, blades: 3 }), 'High stone keep': castle({ stone: 38, high: 4.6, bows: 4, blades: 3, gates: 1 }), 'Open yard': castle({ blades: 9 }),
  'Crowd of archers': castle({ wood: 14, stone: 6, high: 2.4, bows: 10, blades: 1, crowd: 10 }), 'Trap yard': castle({ wood: 6, high: 1.6, bows: 3, blades: 2, traps: 10 }),
} as const;
export function topicPortrait(topic: Topic, p: Plan) {
  if (topic.id === 'commander-plan' || topic.id === 'commander-six') return commanderPortrait(p.army, p.style);
  return topic.face;
}

export const START: Plan = { castle: CASTLES['High stone keep'], wave: 10, army: 'classic', style: 'engineer', merciless: false, deadly: true };
/** The first and last wave the planner shows. Nobody has scouted before the first raid. */
export const FROM = 2, TO = 30;
/** These never lead first, and outside Classic the second warlord comes with wave 6. */
export const LATE: readonly Style[] = ['pair', 'wary', 'trickster'];
export const earliest = (p: Pick<Plan, 'army' | 'style'>) => (p.army !== 'classic' && LATE.includes(p.style) ? 6 : FROM);
/** The castle as scouts would see it. */
export const castleOf = (bp: Pick<Blueprint, 'pieces' | 'units'>): Castle | null => { const c = scout(bp.pieces, bp.units); return c.wood + c.stone + c.traps + c.bows + c.blades + c.engines + c.gates ? c : null; };

export interface Score { k: Asset; all: number; /** against this castle, 1 is ordinary */ fit: number; taste: number; answer: number }
export interface Raid {
  men: { k: Asset; n: number; /** in the standard wave */ usual: number }[]; missing: { k: Asset; usual: number }[]; says: string[];
  budget: number; spent: { engines: number; special: number; ranks: number };
  scores: Score[]; /** the one who trusts two weighs pairs from wave 8 */ pairs?: { a: Asset; b: Asset; fit: number }[];
  flank: { k: Asset; side: string }[]; feint?: { side: string; men: { k: Asset; n: number }[] };
}
const RANKS: Asset[] = ['footman', 'axeman', 'shield', 'ladder', 'bowman', 'orcbow', 'orc', 'warg', 'captain', 'imp', 'hellhound', 'chainFiend', 'hellsmith'];
const count = (s: SurvivalState) => { const sc = survivalScenario(s), n = new Map<Asset, number>(); for (const g of sc.groups) n.set(g.type!, (n.get(g.type!) ?? 0) + g.count); for (const e of sc.engines ?? []) n.set(e.type, (n.get(e.type) ?? 0) + 1); return { sc, n }; };

/** Who comes, and why: a Survival wave on Normal, led by a commander of this kind. */
export function plan(p: Plan): Raid {
  const { army, style, by, side, merciless } = p, wave = Math.max(p.wave, earliest(p)), classic = army === 'classic', leads = classic ? (LATE.includes(style) ? 2 : 1) : 1 + Math.floor((wave - 1) / 5); let seed = 1; while (styleOf(seed, leads) !== style) seed++;
  const other = side && (side === 'left' ? 'right' : 'left'), base: SurvivalState = { ...newSurvival('normal', seed, army, merciless), wave }, s: SurvivalState = { ...base, scouted: p.castle };
  if (classic) s.rival = { n: leads, ...(by && { by }), ...(side && { side }) };
  const graves = style === 'wary' && p.deadly ? [{ x: -6, z: 0, times: 2, quiet: 0 }] : undefined;
  if (graves || style === 'trickster' || (!classic && (by || wave > 5))) s.intel = { returns: {}, best: army === 'infernal' ? 'imp' : 'footman', threat: by ?? 'walls', side: other ?? 'left', waves: wave - 1, ...(!by && { fresh: true as const }), ...(graves && { graves }) };
  const { sc, n } = count(s), usual = count({ ...base, merciless: undefined }).n, met = (Object.entries(ARRIVES[army]) as [Asset, readonly [number, number]][]).filter(([k, w]) => w[0] <= wave && !['captain', 'golem', 'dornak'].includes(k)).map(x => x[0]);
  const orders: Orders = { n: wave, army, seed, chief: leads, castle: p.castle, intel: s.intel, threat: classic ? by : undefined, ranks: Object.fromEntries(met.map(k => [k, 1])), special: [] }, worth = values(orders), duo = duoOf(orders), t = traits(p.castle)!;
  const likes = duo ? { [duo.a]: 1.8, [duo.b]: 1.8 } as Partial<Record<Asset, number>> : STYLE[style].likes;
  const scores = met.map((k): Score => { const all = worth(k), taste = likes[k] ?? 1, answer = by && counter(by, army) === k ? 1.7 : 1; return { k, all, taste, answer, fit: all / taste / answer / 1.05 }; }).sort((a, b) => b.all - a.all);
  const men = [...n].map(([k, m]) => ({ k, n: m, usual: usual.get(k) ?? 0 })).sort((a, b) => priceOf(b.k) * b.n - priceOf(a.k) * a.n), sum = (f: (k: Asset) => boolean) => men.filter(m => f(m.k)).reduce((x, m) => x + priceOf(m.k) * m.n, 0);
  return {
    men, missing: [...usual].filter(([k]) => !n.has(k)).map(([k, m]) => ({ k, usual: m })), says: commandSays(s), scores, budget: waveBudget(wave, 'normal', false),
    spent: { engines: sum(isEngine), special: sum(k => !isEngine(k) && !RANKS.includes(k)), ranks: sum(k => RANKS.includes(k)) },
    pairs: duo && wave >= DUO_FROM && wave !== LAST_WAVE ? DUOS[army].filter(d => met.includes(d.a) && met.includes(d.b)).map(d => ({ a: d.a, b: d.b, fit: d.fit(t) })).sort((a, b) => b.fit - a.fit) : undefined,
    flank: sc.feint ? [] : [...new Set(sc.groups.filter(g => g.from).map(g => `${g.type}|${g.from}`))].map(x => { const [k, from] = x.split('|'); return { k: k as Asset, side: from }; }),
    feint: sc.feint && { side: sc.feint.side, men: sc.groups.filter(g => g.from === sc.feint!.side).map(g => ({ k: g.type!, n: g.count })) },
  };
}
/** How well a raider does against a castle for its price, before anybody's taste or memory. */
export const fitOf = (c: Castle, k: Asset) => values({ n: 9, army: 'classic', seed: 1, chief: 1, castle: c, ranks: {}, special: [] })(k) / (STYLE[styleOf(1, 1)].likes[k] ?? 1) / 1.05;
export const FITS: { name: string; of: Asset[] }[] = [
  { name: 'Foot soldiers', of: ['footman', 'axeman', 'shield', 'ladder', 'bowman', 'orcbow', 'orc', 'warg'] }, { name: 'Specialists and beasts', of: ['sapper', 'stealthGrappler', 'mountedArcher', 'batSwarm', 'troll', 'powderGoblin', 'harpy', 'necromancer', 'siegeGiant', 'wyvern'] }, { name: 'Engines', of: ['catapult', 'ballista', 'volley', 'ram', 'trebuchet', 'tower', 'bastion'] },
  { name: 'Infernal Host', of: [...INFERNAL] },
];
export interface Leader { style: Style; name: string; /** as the word from the road puts it */ heard: string; what: string; likes: Asset[]; answer: string }
export const LEADERS: Leader[] = [
  { style: 'engineer', name: 'The Engineer', heard: 'would rather break a wall than climb it', what: `Spends ${Math.round(100 * (STYLE.engineer.engines - 1))}% more on engines, and likes people who dig and blast.`, likes: ['sapper', 'powderGoblin', 'siegeGiant', 'shield'], answer: 'Keep a ballista or a mangonel for the engines, and a second line behind the wall.' },
  { style: 'rider', name: 'The Rider', heard: 'strikes fast and likes a way round', what: `Spends ${Math.round(100 * (1 - STYLE.rider.engines))}% less on engines. In Survival, fast raiders are sent to your weaker side.`, likes: ['mountedArcher', 'warg', 'stealthGrappler', 'harpy'], answer: 'Make both sides about as strong, and leave no wall without somebody watching it.' },
  { style: 'butcher', name: 'The Butcher', heard: 'believes in numbers', what: `Spends ${Math.round(100 * (1 - STYLE.butcher.engines))}% less on engines and more on the crowd.`, likes: ['footman', 'axeman', 'orc', 'ram'], answer: 'Caltrops, log rolls and stones do most where people stand close together.' },
  { style: 'pair', name: 'The Matchmaker', heard: 'puts all their faith in two kinds of fighter', what: `From wave ${DUO_FROM}, nine tenths of the money goes on two kinds of raider that cover for each other. After a clear loss they bring another pair.`, likes: ['shield', 'axeman', 'troll', 'orcbow'], answer: 'Find out which half protects the other, and take that one down first.' },
  { style: 'wary', name: 'The Wary One', heard: 'never forgets where their people died', what: 'After two raids that died in one place, nobody goes there again, even if it stands wide open. They make another way in.', likes: ['ladder', 'axeman', 'sapper', 'orc'], answer: 'Do not live off one trapped gap. Watch the walls beside it as well.' },
  { style: 'trickster', name: 'The Trickster', heard: 'likes you to look the wrong way', what: 'A loud attack comes first, where raids got furthest before. The real one comes 26 seconds later from the other side.', likes: ['ladder', 'axeman', 'mountedArcher', 'warg'], answer: 'Hold a few fighters back on the quiet side for the first 26 seconds.' },
];
const infernalAdvice: Partial<Record<Style, Pick<Leader, 'what' | 'answer'>>> = {
  engineer: { what: 'Uses hammer blows and blasts to open a gap, then throws Imps over the rest.', answer: 'Cover archers with a roof. Shoot the Cinderborn before it reaches the wall.' },
  rider: { what: 'Sends Hellhounds along the ground and Gargoyles over the walls.', answer: 'Put guards between the hounds and your archers. Roof the firing deck.' },
  butcher: { what: 'Sends Imps in numbers and uses heavy fighters to keep the way open.', answer: 'Trap narrow gaps. Keep a ballista ready for the Pit Lord.' },
};
export function leaderOf(style: Style, army: Plan['army'] = 'classic'): Leader {
  const base = LEADERS.find(l => l.style === style)!;
  if (army !== 'infernal') return base;
  const likes = style === 'pair' ? DUOS.infernal.flatMap(({ a, b }) => [a, b]) : INFERNAL.filter(k => (STYLE[style].likes[k] ?? 0) > 1);
  return { ...base, ...infernalAdvice[style], name: infernalLeaders[style], likes, heard: style === 'pair' ? 'put all their faith in two kinds of fighter' : base.heard };
}
