// The pages of the field guide. To add an object: write its entry here and a demo with the same id in demos.ts.
// tests/guide.test.ts fails when an object in the game has no page, or a page has no working demo.
// [click|tap] in the text shows the first word with a mouse and the second on a touch screen.
// Numbers that could change belong in `facts`, where they are read from the game's own tables.
import { hint, type Own } from '../keys.ts';
import { BUILDS, buildCost, CRENEL, partStock } from '../../sim/fortifications.ts';
import { HEIGHTS, OVER } from '../../sim/storeys.ts';
import { REPAIR } from '../../sim/defenders.ts';
import { HOME_BALLISTA, KIT, RAID_VOLLEY } from '../../sim/engine-throw.ts';
import { handsOf, isTower, LOWEST, TALLEST, towerBuild, TWO, type TowerType } from '../../sim/belfry.ts';
import { FAN } from '../../sim/volley.ts';
import { MOVE, SWING } from '../../sim/engine-roll.ts';
import { HANDS, ROCKS, TOUGH } from '../../sim/engines.ts';
import { BELFRY, CALL, HOOK, INFERNAL_MELEE, SOULS } from '../../sim/infernalStats.ts';
import { INFERNAL_RIDERS, isStairs, MOAT, ROOF, HIGHEST, riseShare, GARRISON, ARCH, FASTEN_COST, SPEC, UNIT_KINDS, hireCount, UNIT_SPEC, type BuildingKind, type EngineSpec, type EngineType, type FastenKind, type Kind, type RaiderType, type UnitKind, pieceCost, trapCapacity } from '../../sim/model.ts';
import { GREAT, MOAT_MAX, TOP } from '../../sim/ladders.ts';
import { CAPTAIN_RADIUS } from '../../sim/morale.ts';
import { DRIVE, LASTS, NEAR, REST, SPRINT } from '../../sim/wind.ts';
import { chopTime } from '../../sim/raiders.ts';
import type { Body } from '../../sim/sim.ts';
import { ENGINE, HZ, LADDER, TUNE } from '../../sim/tune.ts';
import { STEP, type Shape } from '../../sim/formations.ts';
import { FEED, fitGear, fittings, hardwareCost, weightOfGear, withGear, type Fitting } from '../../sim/fittings.ts';
import { lineRating } from '../../sim/cablePhysics.ts';
import { CHOICE, XP, grade } from '../../sim/veterans.ts';
import { bodyShape } from '../../sim/roster.ts';
import { FUSE } from '../../sim/fuse.ts';
import { LIFE } from '../../sim/smoke.ts';
import { CALLS, SNARE_REARM_COST } from '../../sim/survival.ts';
import { HELP, HOUSE_UPGRADE, ARMS, BASE, HOLD, LINE, PRICE, trainingPrice, SITE, lockOf, priceText } from '../../sim/village.ts';
import { TROOP_COST, bodyCost, engineCost } from '../../sim/armies.ts';
import { unlockAfter } from '../../sim/unlocks.ts';
import { gripOf, limpOf, type Scar } from '../../sim/wounds.ts';
import { ENEMIES, RAIDERS } from '../story.ts';
import { RIDER, powerOf, worthText } from './power.ts';
import { bodyStats, combatStats } from './combatProfiles.ts';

export type Fact = [label: string, value: string];
export interface Uses { label: string; /** what wears it out */ note: string; /** does it hurt your own side */ own: string; safe: boolean }
interface Text {
  /** what it is, in a sentence or two */
  what: string;
  how: string[]; steps: string[]; good: string[]; bad: string[];
  know: { text: string; source: string; url: string };
  uses?: Uses; also?: string[];
}
export interface Entry extends Text { id: string; name: string; icon: string; group: string; facts: Fact[] }

/** Groups in reading order, with the headings their pages use for steps, good and bad. */
export const GROUPS = {
  build: { name: 'Building pieces', heads: ['Set it up', 'Good for', 'What beats it'] },
  fasten: { name: 'Fastenings', heads: ['Set it up', 'Good for', 'What beats it'] },
  gates: { name: 'Gates and bridges', heads: ['Set it up', 'Good for', 'What beats it'] },
  village: { name: 'The village', heads: ['Set it up', 'Good for', 'What beats it'] },
  engines: { name: 'Your engines', heads: ['Set it up', 'Good for', 'What beats it'] },
  traps: { name: 'Traps', heads: ['Set it up', 'Good for', 'What beats it'] },
  mechanisms: { name: 'Trap designer', heads: ['Set it up', 'Good for', 'Common mistakes'] },
  people: { name: 'Your people', heads: ['Put them to work', 'Good for', 'What beats them'] },
  raiders: { name: 'Raiders', heads: ['What they do', 'Watch out for', 'How to stop them'] },
  siege: { name: 'Raider engines', heads: ['What it does', 'Watch out for', 'How to stop it'] },
  lead: { name: 'Leading your people', heads: ['How to do it', 'Good for', 'Watch out for'] },
  nerve: { name: 'Wounds and morale', heads: ['What you will see', 'Make it work for you', 'Good to know'] },
} as const;
export type Group = keyof typeof GROUPS;

// ---- numbers, straight from the game ----
const PI = Math.PI, WOOD = 600, STONE = 2100; // kg in a cubic metre, checked against the simulation by the test
/** kg */
export function weight(k: Kind): number {
  const s = SPEC[k], [x, y, z] = s.size; if (s.mat === 'engine') return ENGINE[k as EngineType].mass; if (s.mass) return s.mass;
  if (s.shape === 'log') return PI * (y > x ? x / 2 : y / 2) ** 2 * Math.max(x, y) * WOOD;
  if (s.shape === 'wedge') return (ARCH.outerChord * (1 + ARCH.taper)) / 2 * y * z * STONE;
  return x * y * z * (s.mat === 'stone' ? STONE : WOOD);
}
const n = (v: number) => String(+v.toFixed(1)), kg = (v: number) => (v >= 1000 ? `${n(v / 1000)} tonnes` : `${v >= 100 ? Math.round(v / 10) * 10 : Math.round(v)} kg`), m = (v: number) => `${n(v)} m`, sec = (v: number) => `${n(v)} s`, price = (v: number) => `${v} ${v === 1 ? 'credit' : 'credits'}`;
const pull = (k: FastenKind, limit: number = TUNE[k].limit) => `${n(limit / TUNE.gravity / 1000)} tonnes`;
const size = (k: Kind) => { const [x, y, z] = SPEC[k].size; return isFlat(k) ? `${n(x)} by ${m(z)}` : SPEC[k].shape === 'log' ? m(Math.max(x, y)) + ' long' : `${n(x)} by ${n(y)} by ${m(z)}`; };
/** How long one axeman needs for a fresh piece. */
const chop = (kind: 'log' | 'gate') => `about ${Math.round(chopTime({ kind, dims: SPEC.post.size, wear: 0 } as unknown as Body) / TUNE.chopRate)} s`;
const bad = (part: Scar['part']): Scar => ({ part, how: 'cut' });
const isFlat = (k: Kind) => SPEC[k].mat === 'trap' && k !== 'logroll' || k === 'plank' || k === 'bridge';

// ---- one helper for each sort of object ----
const all: Entry[] = [];
const add = (group: Group, id: string, name: string, icon: string, facts: Fact[], t: Text) => {
  const power = powerOf(id), rider = RIDER[id];
  if (power) {
    facts.push(['Power score', power.power.toLocaleString('en-US')]);
    if (power.worth !== null) facts.push(['Power score / cost', worthText(power.worth)]);
  } else if (rider) {
    facts.push(['Power score', 'Counted with the ' + UNIT_SPEC[rider].name.toLowerCase()]);
  }
  all.push({ id, name, icon, group, facts, ...t });
};
/** What it takes to have this in the Long Siege. */
const long = (k: Kind | UnitKind): Fact[] => { const i = lockOf(k, []); return k === 'bridge' || k === 'villager' ? [] : [...(unlockAfter(k)?[['In Survival','After wave '+unlockAfter(k)] as Fact]:[]), ['In the Long Siege', k === 'longbow' ? priceText(trainingPrice(k)) + ' per pair' : priceText(PRICE[k])], ...(i ? [['Unlocked by', i.name] as Fact] : [])]; };
const piece = (group: Group, k: Kind, more: Fact[], t: Text) => add(group, k, SPEC[k].name, k, [['Cost', price(SPEC[k].cost)], ...(SPEC[k].mat === 'trap' || isStairs(k) ? [] : [['Weight', kg(weight(k))] as Fact]), ['Size', size(k)], ...more, ...long(k)], t);
const unit = (k: UnitKind, more: Fact[], t: Text) => { const away = !UNIT_KINDS.includes(k) && !unlockAfter(k); add('people', k, UNIT_SPEC[k].name, k, [['Cost', !away ? price(UNIT_SPEC[k].cost * hireCount(k)) + (k === 'longbow' ? ' per pair' : '') : k === 'villager' ? `${BASE.grow} food, by themselves` : priceText(PRICE[k])], ...bodyStats(k), ...more, ...(away ? [...long(k).slice(1), ['Found in', 'The Long Siege'] as Fact] : long(k))], t); };
const house = (k: BuildingKind, more: Fact[], t: Text) => { const s = SITE[k]; add('village', k, SPEC[k].name, k, [...long(k).map(([a, b]): Fact => [a === 'In the Long Siege' ? 'Cost' : a, b]), ['Goes up in', sec(s.build)], ['Workers', s.hands ? String(s.hands) : 'None'], ...(s.makes ? [['Brings in', `${s.rate} ${s.makes} a second`] as Fact] : []), ...more, ['Found in', 'The Long Siege']], t); };
const raider = (k: RaiderType, more: Fact[], t: Text) => add('raiders', k === 'ladder' ? 'ladderman' : k,
  RAIDERS[k].name, k === 'crew' ? 'people' : k, [
    ['Wave cost', `${TROOP_COST[k]} points` + (k === 'dornak' || k === 'infernalGolem' ? ' with riders' : '')],
    ...bodyStats(k),
    ['Kill XP', k === 'dornak' ? `${bodyCost(k)} for the mount, ${bodyCost('bowman')} per rider` : k === 'infernalGolem' ? `${bodyCost(k)} for the Golem, ${bodyCost('imp')} per Imp` : String(bodyCost(k))],
    ...more,
  ], t);
/** Something about each height of a siege tower, from the lowest up: "40, 53 or 66". */
const each = (k: TowerType, of: (storeys: number) => number | string) => { const a = Array.from({ length: TALLEST[k] - LOWEST[k] + 1 }, (_, i) => of(LOWEST[k] + i)); return `${a.slice(0, -1).join(', ')} or ${a.at(-1)}`; };
const towerCrew = (k: TowerType) => k === 'tower' ? each(k, n => handsOf(k, n)) : `A siege giant, two from ${TWO} storeys, and ${GARRISON} orc archers`;
const walls = (k: TowerType) => `${towerBuild(k).rise[0]} to ${m(+towerBuild(k, TALLEST[k]).rise[1].toFixed(1))}`;
const siege = (k: EngineSpec['type'], id: string, more: Fact[], t: Text) => add('siege', id, k === 'ballista' ? 'Raider ballista' : k === 'volley' ? 'Raider volley cart' : ENEMIES[k].name, k, [
  ['Weight', kg(ENGINE[k].mass)],
  ['Crew', isTower(k) ? towerCrew(k) : k === 'ballista' || k === 'volley' ? '2 in Survival, 1 in The Long Siege' : String(HANDS[k])],
  ['With crew', isTower(k) ? `${each(k, n => engineCost(k, false, n))} points` : k === 'ballista' || k === 'volley' ? `${engineCost(k,false)} points in Survival, ${engineCost(k,true)} in The Long Siege` : `${engineCost(k,false)} points`],
  ['Breaks after', `${isTower(k) ? each(k, n => Math.ceil(towerBuild(k, n).tough)) : Math.ceil(TOUGH[k])} hits of a 60 kg stone`], ...more,
], t);
const reach = (k: { min: number; max: number }) => `${k.min} to ${m(k.max)}`;

// ---- building pieces ----
const strong = (limit: number): Fact => ['Hard to break', limit === TUNE.splitLog ? 'Same as a log' : `${n(limit / TUNE.splitLog)} times a log`];
piece('build', 'post', [], {
  what: 'An upright log, tied to the ground. A row of them is the quickest wall you can build.',
  how: ['A post is held by the rope at its foot and by whatever it is tied to. A hard hit near the top pulls on that rope like a lever, and when the rope goes the post falls.', 'Doubling the diameter gives an axe four times as much wood to cut. A thick post still falls if a giant tears its only rope loose. Give it an iron foot or tie it to a brace.'],
  steps: ['Pick Post. [Click the ground to set one, or drag to set a row.|Tap the ground, or drag the dashed grip for a row, then press Place.]', 'Keep the gaps small. Posts in a dragged row stand close enough that nobody fits through.', 'Lay a beam across the tops, or lean a brace against the back.'],
  good: ['A first wall when credits are short', 'Legs for a deck, so archers stand high', 'A frame on both sides of a gate'],
  bad: ['Axemen. They chop through a fresh post in seconds', 'Fire, which climbs from post to post', 'Heavy stones, when nothing holds the top'], also: ['beam', 'brace', 'axeman'],
  know: { text: 'At Holme beach in Norfolk, 55 oak posts were set in a ring from trees felled in the spring of 2049 BC. Wet peat kept them until the sea uncovered them about 4,000 years later.', source: 'Lynn Museum, Seahenge', url: 'https://artsandculture.google.com/story/seahenge-lynn-museum/pwVhBxecshzaMQ?hl=en' },
});
piece('build', 'beam', [], {
  what: 'A log that lies across the tops of posts and ties them into one frame.',
  how: ['When one post is hit, the beam hands part of the blow to its neighbours. The load is shared by every foot instead of one.', 'In the demo the same stone hits both sides. The pair joined by a beam stands. The post on its own goes over.'],
  steps: ['Set two or more posts first.', 'Pick Beam and point at the top of a post. The beam settles across it. [Drag across the posts to lay a whole row.|Press Place when it looks right.]', 'Wood ties itself with rope where it touches. Pick Fasten to change a joint to iron.'],
  good: ['Making a row of posts act as one wall', 'Carrying a deck', 'Crossing a narrow moat'],
  bad: ['Axes and fire, like all wood', 'A weak joint. The beam can only share what its ropes can hold'], also: ['post', 'plank', 'rope'],
  know: { text: 'Westminster Hall in London still stands under the hammer-beam roof that Richard II ordered in 1393. It covers a hall 20 metres wide without a single pillar in the way.', source: 'UK Parliament', url: 'https://www.parliament.uk/about/living-heritage/building/palace/westminsterhall/architecture/the-hammer-beam-roof-/' },
});
piece('build', 'brace', [], {
  what: 'A slanted log that leans against a post or a wall and stops it from tipping.',
  how: ['A wall falls by leaning. A brace turns that lean into a push along the log and down into the ground, where there is plenty of strength.', 'In our tests a braced post stood up to a stone about three times heavier than the one that felled a lone post.'],
  steps: ['Pick Brace and point at the side of the post or wall you want to hold up.', 'Put it on the inside, the side the wall would fall toward. Turn the view to get behind the wall.', 'Use Tilt [({tilt})|] for a steeper or flatter slant, and Turn [({turn})|] to face it the other way.'],
  good: ['Tall posts and thin walls', 'The frame of a gate that a ram will visit', 'The cheapest strength in the yard'],
  bad: ['Axemen on the inside of the wall', 'Blows from the side it does not face'], also: ['post', 'ram', 'stone'],
  know: { text: 'Props could also bring a castle down. At Rochester in 1215, King John’s miners held up the undermined keep with timber, then burned the props with the fat of forty pigs. A whole corner fell.', source: 'English Heritage, Rochester Castle', url: 'https://www.english-heritage.org.uk/visit/places/rochester-castle/history/' },
});
piece('build', 'plank', [], {
  what: 'Flat boards that make a floor. People and engines can stand on them.',
  how: ['A deck lies on beams and is tied to them. From up there archers see over the wall and their arrows reach a little farther.', 'Everything on a deck rests on the posts below. If those go, the floor and the people on it come down together.', 'Cut thicker, a board or a block takes longer to chop. Each blow deepens the notch. When little wood is left behind it, the rest gives way.'],
  steps: ['Build four posts with two beams across them.', 'Pick Deck and point at the beams. [Drag to fill the platform.|Press Place, then add the next board beside it.]', 'Pick a person or an engine and point at the deck to put them on top.'],
  good: ['Archers, who shoot farther and over shields from above', 'Rock piles at the front edge', 'A walkway behind a stone wall'],
  bad: ['Axemen at the legs', 'Fire underneath', 'The kick of a mangonel on a light frame'], also: ['archer', 'rocks', 'beam'],
  know: { text: 'Castles had wooden fighting decks too. When an attack was expected, carpenters hung galleries called hourds from the tops of the walls. You can see rebuilt ones at Carcassonne in France.', source: 'Smithsonian Magazine', url: 'https://www.smithsonianmag.com/history/the-origin-story-balcony-180951755/' },
});
piece('build', 'stone', [strong(TUNE.splitStone)], {
  what: 'A cut block. Stones stay put because they are heavy and because they grip each other.',
  how: ['Axes do nothing to stone and fire does not spread through it. A wall one stone thick shrugs off blows that would fell a post.', 'Trolls and rams can knock out a weak mortar joint. Tie each stone to its neighbours so they share the blow. Set dry, the stones can shift. The bottom courses are held down by the weight above, so the top course is always the weakest.', 'One course is a step, not a wall. People climb over it, so build at least two high. Rubble you leave lying in a gap gets dragged aside.'],
  steps: ['Pick Stone. [Click for one, or drag a rectangle for a whole course.|Tap the ground, or drag the dashed grip for a course, then press Place.]', 'Point at a stone to set the next one square on top of it, or choose how wide and how high and place a whole wall.', 'Choose Dry or Mortar before you place them, or select a stone later and change it.'],
  good: ['Walls where axemen are coming', 'A fire break. A gap of one metre stops flames', 'Height, once it is wide enough'],
  bad: ['Trebuchets', 'Boulders at the top course', 'Rain, which makes stone slippery'], also: ['mortar', 'block', 'trebuchet'],
  know: { text: 'The broch of Mousa in Shetland is a round tower of stones laid without any mortar. It is thought to have been built around 300 BC and still stands about 13 metres high.', source: 'Historic Environment Scotland', url: 'https://www.historicenvironment.scot/visit/all/mousa-broch/' },
});
piece('build', 'block', [strong(TUNE.splitBlock)], {
  what: 'The heaviest piece you can buy. One great stone weighs as much as three ordinary ones.',
  how: ['Weight is grip. A stone that knocks small blocks flying only nudges a great stone, and it takes a much harder blow to crack one.', 'A great stone has nearly twice the section to crack as a regular stone. In the demo both stacks are hit by the same boulder. The small stones break and scatter. The great stones stay.'],
  steps: ['Pick Great stone and set it where the worst blows will land.', 'Use great stones for the bottom course, or for the corners, and fill in with ordinary stone.', 'Add mortar if the wall will be more than two high.'],
  good: ['The spot an enemy engine keeps hitting', 'The foot of an arch', 'A weight on top of something that must not lift'],
  bad: ['Trebuchets, in the end', 'Your purse'], also: ['stone', 'trebuchet', 'mortar'],
  know: { text: 'The walls of Mycenae in Greece are made of boulders so large that later Greeks decided people could not have moved them. They said one-eyed giants, the Cyclopes, had done it.', source: 'Livius, Cyclopean walls', url: 'https://www.livius.org/articles/objects/cyclopean-walls/' },
});
piece('build', 'wedge', [strong(TUNE.splitBlock)], {
  what: 'A stone cut wider at the top than at the bottom. Seven of them make an arch.',
  how: ['Because each one is a wedge, it cannot drop out of the ring. The stones on both sides pinch it tighter the harder it is pushed down.', 'The weakness is a missing neighbour. In the demo one stone is knocked out of line and the whole arch follows.'],
  steps: ['Use the Arch tool. It places all seven at the right slant and adds the mortar.', 'To mend a broken arch, remove what is left of it and set a new one.'],
  good: ['Weight pressing down from above', 'Openings wider than one beam'],
  bad: ['A heavy blow from the side', 'A foot that slides outward'], also: ['arch', 'mortar'],
  know: { text: 'The Roman builders of the Pont du Gard in France cut marks into the arch stones for their level and position. The blocks are not interchangeable, which may be why. The arches have no mortar.', source: 'Electrum Magazine', url: 'https://www.electrummagazine.com/2018/12/pont-du-gard-why-did-roman-engineers-number-the-stones/' },
});
piece('build', 'merlon', [], {
  what: SPEC.merlon.blurb, how: ['Archers keep behind it between shots and shoot over the top. It covers what it hides: a taller or wider one covers more, and arrows from the side go past it.', 'Set it on the front edge of the deck and leave half a metre behind it to stand on. A broken tie can leave it loose.'],
  steps: ['Pick Crenels to place a whole row at the edge of a deck.', 'Select one shield to move it or change its ties.'],
  good: ['Cover on a narrow walk', 'Arrows from the front'], bad: ['Fire', 'A heavy stone to the front'], also: ['crenels', 'plank'],
  know: all.find(e => e.id === 'plank')!.know,
});
const HIDES_FACT = { text: 'Besiegers and defenders both feared fire. A siege tower might be covered in animal skins soaked in water, or in metal plates, so that it would not burn.', source: 'World History Encyclopedia', url: 'https://www.worldhistory.org/article/1230/siege-warfare-in-medieval-europe' };
piece('build', 'roof', [['Sizes', `1×1 to ${ROOF.wide}×${ROOF.deep} m`], ['In slate', `Twice as strong, at ${ROOF.slate} times the price and weight`]], {
  what: 'A ridged roof on posts. It keeps off arrows, tipped rocks and anything that dives out of the sky, for whoever stands under it.',
  how: ['Bats, harpies and the rest cannot come down on people under a roof. The sides are open, so what flies low or lands beside it still can get at them, and so can anybody on foot.', 'Wet hides seldom catch fire. Slate never does, but the posts under it are wood and still burn.', 'Slate takes twice the blow that hides do. A mangonel breaks hides from anywhere, but slate only with its longest throws. A stone from a catapult or a trebuchet goes straight through either, and the pieces come down on whoever is there.', 'It turns see-through when somebody under it is hidden from you, and whenever you have people selected.'],
  steps: ['Pick Roof and choose the covering, how wide and how deep.', '[Click|Aim] at the ground for a roof on four posts of its own. At a floor its posts stand on the boards. Point at a post or a beam, or choose Roof only, to lay it on what stands there.', '[Drag for a row of them.|Place the next one beside it. They line up.]', 'To pick somebody under it, [click|tap] on them as if the roof were not there. [Click|Tap] any other part of the roof to select the roof.'],
  good: ['Archers and masons when there are bats or harpies about', 'Crews and people waiting behind the wall', 'Bowmen who shoot down from a height'], bad: ['Stones from catapults and trebuchets', 'Axes and fire at the posts', 'An engine of yours that throws high. It hits the roof over it'], also: ['hoarding', 'post', 'harpy'],
  know: HIDES_FACT,
});
const WALL_PARTS = BUILDS.timberWall.parts;
add('build', 'timberWall', 'Timber wall', 'timberWall', [['Pieces', String(WALL_PARTS.length)], ['Before ties', price(buildCost('timberWall'))], ['Weight', kg(WALL_PARTS.reduce((sum, part) => sum + weight(part[0]) * riseShare(partStock(part)), 0))]], {
  what: BUILDS.timberWall.line,
  how: ['The beam spreads a blow along every post under it. Braces behind push back when the front is struck.', 'Every piece takes hits on its own. Losing the support below can bring down everything above.'],
  steps: ['Press where it begins and drag along level ground to where it ends. Turn it so the braces face your side.', 'Tie the timber with rope or iron.', 'Add a walkway on top to give archers a place to stand. It gets a second row of posts behind and a floor as deep as two people. Timber shields along its front edge give them cover.'],
  good: ['Building a long wall fast', 'Holding back a crowd'], bad: ['Fire', 'Axemen'], also: ['post', 'brace', 'beam'], know: all.find(e => e.id === 'post')!.know,
});
add('build', 'crenels', 'Crenels', 'crenels', [['Length', '2 m for a click, or as long as you drag it'], ['Height', `${CRENEL.high} m`], ['Before ties', `${price(buildCost('crenels'))} for 2 m in wood`]], {
  what: BUILDS.crenels.line,
  how: ['Archers crouch behind the row between shots and rise to shoot over it. There are no gaps for an arrow to come through. Arrows from the side still go past the end.', 'In wood it is light and cheap, but it burns. In stone it does not burn and is set in mortar.', 'Every piece takes hits on its own. Losing the floor below brings down what stands on it.'],
  steps: ['Pick Crenels and choose wood or stone.', '[Click|Tap] the top of a wall or a floor. The row goes to the nearest edge and never hangs over the end.', '[Drag along the edge for a longer row.|Pull the dashed grip for a longer row.] It closes up with the next row or the corner.', 'Leave half a metre of floor behind it. With no room to step back, nobody can hide there.'],
  good: ['Sheltering archers on a wall', 'Arrows from the front'], bad: ['A heavy stone to the front', 'Fire, when it is of wood'], also: ['merlon', 'timberWall', 'archer'],
  know: all.find(e => e.id === 'stone')!.know,
});
add('build', 'platform', 'Platform', 'platform', [['Sizes', 'From 2×2 m, as large as you drag it'], ['Floor at', HEIGHTS.map(h => `${+(h + OVER).toFixed(1)} m`).join(' or ')], ['Before ties', `${price(buildCost('platform'))} for 3×3 m in wood`], ['Highest floor', `about ${Math.floor(HIGHEST - 1.1)} m`]], {
  what: BUILDS.platform.line,
  how: ['It is built of ordinary pieces: posts, beams, boards, shields and stairs, or stone pillars, stone beams and slate. You can take any of them away, move them, and build on with whatever you like.', 'In stone it does not burn and axes cannot touch it. It costs more, and stone cannot stand on a wooden floor. Wood on stone is fine.', 'Everything above hangs on the posts below. Three floors high is a lot of weight to come down when a corner is knocked away.', 'People find their way up and down by themselves, also over several floors. Raiders do as well, once they are at the foot of the stairs.'],
  steps: ['Pick Platform and choose wood or stone, how high the floor is, walls or an open space below it, battlements and stairs.', '[Press at one corner and drag to the opposite one.|Drag from corner to corner, then press Place.] The price moves along with it.', 'Drag on top of the floor for the next one. It lines up with the posts below, and can be smaller, so that a terrace is left in front.', 'Turn it to have the stairs on another side. Without room beside the platform they go up through a hole in the floor.', 'Open View and choose a level under Floors to hide everything above it. You can build there, select people or send them there. Choose All to see the whole castle.'],
  good: ['Several rows of archers over one gate', 'A last place to hold when the wall is lost', 'Raising engines and lookouts'], bad: ['Heavy stones at the pillars', 'Fire and axes, when it is of wood', 'Raiders who find the stairs unguarded'], also: ['stairs', 'post', 'crenels', 'roof'],
  know: all.find(e => e.id === 'plank')!.know,
});
add('build', 'hoarding', 'Hoarding', 'hoarding', [['Sizes', `1×2 to ${ROOF.wide}×${ROOF.deep} m`], ['Before ties', `${price(buildCost('hoarding'))} for 2×2 m`], ['Weight', kg(BUILDS.hoarding.parts.reduce((sum, part) => sum + weight(part[0]) * riseShare(partStock(part)), 0))]], {
  what: BUILDS.hoarding.line,
  how: ['Boards a metre high hide whoever stands behind them, and the roof stops what comes from above. The gap between the two is for bows.', 'It hangs out over the front, so a guard with a pile of rocks can heave them over the boards on to whoever is at the foot of the wall.', 'It is held down by the wall and by posts behind it. When either goes, the whole gallery goes.'],
  steps: ['Build a wall about two metres high or more.', 'Pick Hoarding, choose the size and the covering, and point at the top of the wall or near the edge of a floor. It moves along to where it fits. Turn it if it hangs out on the wrong side.', 'Put archers behind the boards, or a rock pile at the front with a guard behind it.', 'Lean a flight of stairs against the back, so that others can get up to it.'],
  good: ['Raiders at the foot of the wall', 'Archers under fire', 'Bats and harpies'], bad: ['A stone from a mangonel or a catapult', 'Fire at the posts behind it', 'A wall that is knocked away under it'], also: ['roof', 'rocks', 'archer'],
  know: all.find(e => e.id === 'plank')!.know,
});
add('build', 'arch', 'Arch', 'arch', [['Cost', price(ARCH.n * SPEC.wedge.cost)], ['Weight', kg(ARCH.n * weight('wedge'))], ['Opening', `${m(ARCH.inner * 2)} wide`], ['Stones', String(ARCH.n)]], {
  what: 'A stone arch on level feet. Raise it on piers or join several arches into a vaulted roof.',
  how: ['Weight on an arch does not bend it. Each stone passes the push to the next, round the curve and down into the two feet.', 'In the demo the arch carries a great stone, then a 120 kg boulder lands on that. Nothing moves. A hard hit from the side is another matter.'],
  steps: ['Find level ground, or two piers of the same height.', 'Choose the opening width and pier height, then aim at the middle. Each ring uses seven mortared stones.', 'Choose Vaulted roof and set the depth to shelter troops from falling shots. Keep the ends clear for access. A heavy hit can break the stones or bring a pier down.'],
  good: ['A doorway in a stone wall', 'Holding up a high stone walk', 'A gap your guard can fill alone'],
  bad: ['Boulders that strike it side on', 'Feet with nothing beside them', 'It is an open door. Somebody has to hold it'], also: ['wedge', 'block', 'guard'],
  know: { text: 'The Zhaozhou Bridge in China crosses its river in a single 37 metre stone arch. Li Chun finished it in the year 605, and it is still there.', source: 'American Society of Civil Engineers', url: 'https://www.asce.org/about-civil-engineering/history-and-heritage/historic-landmarks/zhaozhou-bridge' },
});

// ---- fastenings ----
const knot = (k: FastenKind, name: string, more: Fact[], t: Text) => add('fasten', k, name, 'fasten', [['Cost', `${price(FASTEN_COST[k])} a joint`], ['Lets go at', pull(k)], ...more], t);
knot('rope', 'Rope', [['Joins', 'Timber, stone or ground']], {
  what: 'The tie every log starts with. Cheap, and it gives a little before it breaks.',
  how: ['A rope joint holds two pieces at the spot where they touch. Pull hard enough and it lets go, and the log is loose.', 'In the demo two posts take the same light hit. One is tied at the foot and stays. The other was never tied.'],
  steps: ['To span a gap, choose Fasten, then Draw ropes. In The Long Siege, pause and choose Ropes. Tap a dot on each part. Drag either knot to move it or turn off Snap for a finer adjustment.', 'In Trap Designer, choose Rope or Chain. Chain costs more and holds a heavier load. Switch on Stress and check Peak after a test to see where the load was highest.', 'To join ropes or chains in Trap Designer, drop an end anywhere along another one. They share the load there, so the stretch they both hang from pulls hardest. Each stretch can snap by itself.', 'Select the rope and choose Add pulley, then pick a third part. Add tripwire lets you draw both ends on the top grid. A linked rope lets out extra length when a raider crosses. The knots stay attached.', 'Use Test release to try a cut on a copy of your build. Save trap blueprint keeps the whole connected assembly under Plans.', 'Just build. New wood ties itself with rope where it touches wood or the ground.', 'To tie or untie by hand, pick Fasten [({fasten})|] and [click|tap] a joint. Each [click|tap] steps through rope, iron and none.', 'Square marks on a joint mean rope. A hollow ring means nothing holds it.', 'Select a timber and choose Show stress. Red marks a part at risk. Try a brace under the free end.', 'Under Ropes & releases, choose the joint. During the siege a guard or mason can cut its cord or pull its lever. A mason can strengthen a reachable joint once.', 'For an automatic release, place a tripwire or set a pressure plate for the combined weight of raiders. A breakaway rope lets go at the load you choose. A pulley can move a gate or drawbridge if its stone falls far enough.'],
  good: ['Light walls and decks', 'Spreading your credits over more joints'],
  bad: ['Heavy blows near the top of a tall post', 'Axes and fire, which take the log itself'], also: ['iron', 'mason', 'post'],
  know: { text: 'The oldest piece of string we know of is a scrap of twisted bark fibre from a cave in France. It is more than 41,000 years old and was probably made by Neanderthals.', source: 'Scientific Reports', url: 'https://www.nature.com/articles/s41598-020-61839-w' },
});
knot('iron', 'Iron', [['Joins', 'Wood to wood or ground']], {
  what: 'An iron strap in place of a rope. It holds more than twice as much.',
  how: ['With iron at its foot a post stands up to a blow that would tear a rope apart.', 'Iron is stronger than the wood it holds. Hit it harder still and the strap stays where it is while the log splits.'],
  steps: ['Choose Iron before you place new wood, next to the Turn button.', 'Or select a log and switch “Tied with” to Iron. The button shows the extra cost.', 'Or pick Fasten [({fasten})|] and [click|tap] a joint until you see a cross.'],
  good: ['The foot of each post in the front wall', 'The frame beside a gate', 'A deck that carries an engine'],
  bad: ['Axes and fire. Iron does not protect the wood', 'Very heavy stones, which split the log'], also: ['rope', 'brace', 'mangonel'],
  know: { text: 'When the Roman army left its fort at Inchtuthil in Scotland, it buried about 875,000 iron nails in a pit, seven tonnes of them, rather than carry them home.', source: 'Australian National University Classics Museum', url: 'https://slll.cass.anu.edu.au/classics-museum/catalogue/objects/five-roman-nails-201214' },
});
knot('mortar', 'Mortar', [['Joins', 'Stone to stone or ground']], {
  what: 'Mortar binds stones together and spreads the load across their joints.',
  how: ['Mortar holds best when the stones press together. A hard blow can crack a joint at once. A steady pull can tear it open over time.', 'One exposed seam can be quicker to break than the block. Join the courses above and below as well as the sides. An intact row can carry part of a damaged vault. If the stones hang by their edges, watch for more to fall.'],
  steps: ['Choose Mortar before you place new stone, next to the Turn button. The Arch tool always uses it.', 'Or select a stone and switch “Set” to Mortar. The button shows the cost.', 'Or pick Fasten [({fasten})|] and [click|tap] a joint between two stones.'],
  good: ['The top course of any wall', 'Tall, thin walls', 'Rainy yards, where dry stone slips'],
  bad: ['Trebuchet stones, which crack it', 'It cannot join stone to wood'], also: ['stone', 'arch', 'trebuchet'],
  know: { text: 'About 1,500 years ago builders in China began to stir sticky rice soup into their lime mortar. The starch made it denser and stronger, and some of their tombs and walls have survived earthquakes.', source: 'American Chemical Society, EurekAlert', url: 'https://www.eurekalert.org/news-releases/581654' },
});

// ---- gates and bridges ----
piece('gates', 'gate', [['Opens in', '2.2 s']], {
  what: 'A wooden door that slides straight up when you say so, and down again.',
  how: ['It has its own frame and needs no rope. While it is shut it is a wall. While it is up, anybody can walk through, friend or raider.', 'A stone or log lying in the doorway stops it from closing. People do not.'],
  steps: ['Leave a gap in your wall one gate wide, with a strong post on each side.', 'Open Plans, choose Place beside Gate and point at the gap. Turn it [with {turn}|] so it lines up with the wall.', 'During the siege use the order Open gates [({order5})|]. The same button shuts them.'],
  good: ['Letting guards out to wreck an engine', 'Choosing where the raiders gather', 'Shutting the door behind the first few'],
  bad: ['Rams. A gate lasts about seven swings', 'Axemen', 'Fire', 'Forgetting to close it'], also: ['ram', 'guard', 'bridge'],
  know: { text: 'Chepstow Castle in Wales keeps the oldest castle doors in Europe. Tree rings show the wood was cut no later than the 1190s. The outside was covered in iron plates against fire and rams.', source: 'Cadw, Chepstow Castle', url: 'https://cadw.gov.wales/more-about-chepstow-castle' },
});
piece('gates', 'bridge', [['Moves in', '2.8 s']], {
  what: 'A deck across a moat that you can lift. It starts raised.',
  how: ['Lowered, it is the easy way over, and raiders will take it. Raised, it leaves them at the water’s edge.', 'Lift it while they are on it and they go in. Nobody in this yard can swim in armour, only the zombie bear can swim at all. In the demo a footman finds that out.'],
  steps: ['You need water: a yard with a moat, or a Moat you dug yourself, one row wide.', 'Pick Drawbridge and point at your own bank. The hinge goes on your side, the free end over the water. Turn it [with {turn}|] if it faces the wrong way.', 'During the siege use Open gates [({order5})|] to lower it, and again to raise it.'],
  good: ['Sallies across the moat', 'Luring raiders to one spot, then lifting it', 'Keeping rams and towers away from the wall'],
  bad: ['Ladder carriers, who lay a ladder over a narrow moat', 'Axemen and fire, once they reach it'], also: ['gate', 'ladder', 'guard'],
  know: { text: 'At Caerlaverock Castle in Scotland the oak from the moat bridges survived because it stayed wet. Its tree rings told historians when the castle was built, around 1270, and dated an older castle nearby.', source: 'Dendrochronicle', url: 'https://dendrochronicle.co.uk/castle-wood-at-caerlaverock/' },
});

piece('gates', 'stairs', [['Reaches', '0.8 to 4 m']], {
  what: 'A wooden flight up to a deck or a high wall. With it your soldiers are no longer stuck where you put them.',
  how: ['In the Long Siege and in Survival soldiers can be sent about while the siege runs. They find the stairs themselves and walk round to them.', 'Raiders climb them as well. In the demo the archer goes up and has the better view.'],
  steps: ['Pick Stairs and point at a wall or the edge of a deck, or at the ground beside it. They turn to face it and take as many steps as it needs.', 'Choose Set steps for a height of your own. On stairs that stand already you can change the steps, or fit them again after the wall has grown.', '[Click|Tap] a soldier during the siege, then [right click|tap] the deck. A green ring shows where they will stand.', 'A red cross tells you why they cannot go, for example when there is no way up.'],
  good: ['Moving archers to the side that is under attack', 'Bringing wounded people down', 'The inner side of your wall'],
  bad: ['The outside, where raiders can use them', 'Axes and fire, which cut off whoever is up there'], also: ['block', 'plank', 'ladder'],
  know: { text: 'People often say castle stairs turn clockwise so that defenders had room to swing a sword. Historians have traced the story to writers of the last century or so, and plenty of castles have stairs that turn the other way.', source: 'Newcastle Castle', url: 'https://www.newcastlecastle.co.uk/castle-blog/spiral-stairs' },
});

// ---- the village ----
house('farm', [], {
  what: 'Beds of grain and greens. The farm feeds everyone, and food is what brings new people in.',
  how: ['Up to two villagers hoe the beds. They give the farm extra attention when food runs low.', 'Food pays for soldiers as well. When a house has a free place, a new villager also asks for a little food before they move in.'],
  steps: ['Pick Farm under Village and set it on open ground.', 'Wait for it to go up. Villagers without work walk over by themselves.', 'Select the farm to send more people there, or fewer.'],
  good: ['Your first building. Nothing grows without people', 'Paying for archers, guards and knights', 'Crop rotation, an idea that adds a third'],
  bad: ['Torchbearers. A farm in front of your wall is the first thing they reach', 'Hiding. Nobody works while raiders are inside'], also: ['house', 'villager', 'torch'],
  know: { text: 'Medieval ploughs always turned the soil the same way and slowly piled it into long ridges. Some of those curving ridges still show under English pasture that was never ploughed again.', source: 'Historic England, Field Systems', url: 'https://historicengland.org.uk/images-books/publications/iha-field-systems/heag204-field-systems' },
});
house('lumber', [], {
  what: 'A shed with a saw. Two villagers turn logs into the wood that nearly everything needs.',
  how: ['The wood counts once it is set down on a stockpile, so keep one close by.', 'The stores hold only so much. When the wood count says it is full, the work stops, so build something or add a stockpile.'],
  steps: ['You start with one beside the bell.', 'Pick Woodcutters under Village for a second one once you want a longer wall.', 'Work out Frame saws in a workshop for a third more wood.'],
  good: ['Posts, beams and houses', 'Keeping up with repairs after a bad wave', 'A second shed when a timber wall is your plan'],
  bad: ['Fire. It is a wooden shed full of wood', 'Torchbearers and axemen who get round the wall'], also: ['post', 'pile', 'farm'],
  know: { text: 'Cut a hazel or ash to the stump and it grows back as straight poles. At Bradfield Woods in Suffolk people have harvested wood this way since at least 1252, and they still do.', source: 'Suffolk Wildlife Trust', url: 'https://www.suffolkwildlifetrust.org/node/425' },
});
house('quarry', [], {
  what: 'A yard with a hoist where two villagers cut blocks.',
  how: ['Stone comes in here and nowhere else. You begin with a small pile, enough for a few ideas and no more.', 'Raiders’ spent boulders are cleared away and add nothing, so every wall of stone starts in this yard.'],
  steps: ['Build one early. Stone is slow, and the best ideas ask for it.', 'Work out Stonecutting in a workshop, or the blocks have no use in a wall.', 'Add a second yard before you start a long stone wall.'],
  good: ['Stone walls, gates and engines', 'Guards and knights, who need iron and stone', 'Most of the ideas in the Walls and Engines branches'],
  bad: ['Raiders with torches', 'Starting too late. Trebuchets do not wait for your stone'], also: ['stone', 'study', 'store'],
  know: { text: 'The Hills and Holes at Barnack are what a medieval quarry leaves behind. Stone from these pits built Peterborough and Ely cathedrals. The dips are now a nature reserve full of wild flowers.', source: 'Historic England, Mines and Quarries', url: 'https://historicengland.org.uk/images-books/publications/iha-preindustrial-mines-quarries/heag223-pre-industrial-mines-and-quarries' },
});
house('house', [['Room for', `${BASE.house} people`], ['Upgrade', `+${HOUSE_UPGRADE.places} for ${priceText(HOUSE_UPGRADE.price)}`]], {
  what: 'A small timber house with a thatched roof. More houses mean more people.',
  how: [`The bell yard has room for ${BASE.room} people, and each house adds ${BASE.house}. Soldiers count too.`, `When there is a free place and ${BASE.grow} food to spare, someone new moves in every ${BASE.every} seconds. They stop coming while raiders are inside.`],
  steps: ['Watch the people count at the top. When it turns orange the village is full.', 'Set a house on open ground behind the wall.', 'Select a finished house and choose Upgrade once. Lofts adds another place even after the upgrade.', 'Make sure there is food, or the beds stay empty.'],
  good: ['More hands for farms and yards', 'More soldiers, since each one starts as a villager', 'Lofts, an idea that adds a place to every house'],
  bad: ['Fire. Thatch burns fast', 'Houses without farms. People will not come to an empty table'], also: ['villager', 'farm', 'torch'],
  know: { text: 'At Wharram Percy in Yorkshire people lived in the same village for about 600 years. Then sheep took the place of the fields and the houses were left. You can still walk over their outlines in the grass.', source: 'English Heritage, Wharram Percy', url: 'https://www.english-heritage.org.uk/visit/places/wharram-percy-deserted-medieval-village/history' },
});
house('pile', [['Room for', `${BASE.pile} of each`], ['One armful', `${BASE.load}`], ['Raiders grab', `${BASE.grab} at a time`]], {
  what: 'A paved corner where your wood, stone and food lie. Nothing you make counts until somebody sets it down here.',
  how: ['A villager works until they have an armful, carries it to the nearest stockpile or storehouse, and walks back. A short walk means more trips.', 'What you own is spread over all your stockpiles. When one burns, its share burns with it, bit by bit, so putting the fire out saves the rest.', `Raiders who find a stockpile with no soldier near take an armful and run for the road. Bring them down and you get it back.`, `With no stockpile at all, goods go to the bell, where only ${BASE.bare} of each will fit.`],
  steps: ['You start with one beside the bell.', 'Select a workplace to see how far it has to carry.', 'Pick Stockpile under Village and put a second one between your farms and yards.'],
  good: ['Farms and yards far from the bell', 'Room for more without stone', 'Not losing everything to one torch'],
  bad: ['Torchbearers', 'Standing outside the wall, or where no soldier can see it'], also: ['lumber', 'store', 'torch'],
  know: { text: 'However thick its walls, a castle was weak when its stores ran low. Keeping it supplied was steady work, even though most castles never faced a siege at all.', source: 'Cambridge University Press, Victualling of castles', url: 'https://www.cambridge.org/core/books/abs/soldiers-nobles-and-gentlemen/victualling-of-castles/69F491826F70AFC78D29573EF9A434DD' },
});
house('barracks', [['Archer, mason', sec(ARMS.archer!)], ['Guard', sec(ARMS.guard!)], ['Crossbow', sec(ARMS.crossbow!)], ['Knight', sec(ARMS.knight!)], ['Can wait', `${LINE} orders`]], {
  what: 'A squat stone hall where villagers put on gear and come out as soldiers.',
  how: ['You pay when you order. The villager with the least to do walks over, goes in, and comes out armed. They are gone from the fields for good, unless you send them back to work.', 'One person at a time gets ready here. A second barracks gets two ready at once.', 'Orders go on while raiders are in the yard. If the villager on the way falls, the next one goes.', 'Call an order off and you get everything back. If the barracks falls, you get back whatever was still waiting.'],
  steps: ['Pick Barracks under Units and set it inside your wall.', 'Select it and order someone, or press a soldier under Units.', '[Right click|Tap] the ground or a wall top while it is selected to plant the flag. New soldiers gather there.'],
  good: ['Filling a gap in the middle of a wave', 'Archers who walk straight up to the wall', 'Sending people from a safe corner'],
  bad: ['An empty village. Every soldier is one pair of hands fewer', 'Raiders at the door. It can be pulled down like any house'], also: ['villager', 'stairs', 'archer'],
  know: { text: 'In a Roman fortress eight soldiers shared two small rooms. They slept in one, and kept their kit and cooked in the other.', source: 'English Heritage, Roman legionary', url: 'https://www.english-heritage.org.uk/members-area/kids/roman-england/roman-legionary/' },
});
house('store', [['Adds room for', `${BASE.store} of each`]], {
  what: 'A big barn that keeps more wood, stone and food.',
  how: [`It has room for ${BASE.store} of each, on top of what your stockpiles hold. Villagers also carry goods here when it is closer. When everything is full, the work stops until you spend something.`, 'Some later ideas and a few large repairs cost more than people expect, so the extra room pays off after the first ten minutes.'],
  steps: ['Build it when a count at the top says it is full.', 'Nobody has to work here. It helps as soon as it stands.'],
  good: ['Saving for knights, mangonels and great stones', 'A cushion for repairs after a large wave'],
  bad: ['Burning down. Its share of your goods burns with it', 'Building it too early, when a farm would do more'], also: ['lumber', 'quarry', 'farm'],
  know: { text: 'The Great Barn at Harmondsworth near London was built in 1425 to 1427. Tree rings show that its timbers were felled in the spring of 1426. It is nearly 60 metres long, and the poet John Betjeman called it the Cathedral of Middlesex.', source: 'English Heritage, Harmondsworth Barn', url: 'https://www.english-heritage.org.uk/visit/places/harmondsworth-barn/history/' },
});
house('study', [], {
  what: 'A workshop with a round roof where two villagers work out new ideas.',
  how: ['Open Ideas and choose one. You pay at once, and the work goes on while the siege does.', 'Only one idea is worked out at a time. A second workshop makes it go faster, because all the people in them share the same idea.', 'If you stop early, you get back the part that was not used. Villagers find other work while the workshop is idle.'],
  steps: ['Build a workshop after your first farm and a wall.', 'Open Ideas [({ideas})|] and pick something from one of the five branches.', 'Follow a branch to the end for its best piece, such as knights or the mangonel.'],
  good: ['Stone, traps, engines and better soldiers', 'Small steady gains such as Frame saws and Crop rotation'],
  bad: ['Nobody at work. The idea waits until someone comes', 'Torchbearers. Keep it close to the bell'], also: ['quarry', 'knight', 'mangonel'],
  know: { text: 'Around 1230 Villard de Honnecourt filled a book of drawings with church plans, a war engine and a wheel meant to turn for ever. Clever people had long argued about such a wheel, he wrote. It never worked.', source: 'Museo Galileo, Florence', url: 'https://mostre.museogalileo.it/motoperpetuo/en/before-leonardo/perpetual-motion-in-the-middle-ages.html' },
});
house('healer', [['Reaches', '14 m']], {
  what: 'A quiet house with a herb garden. The healer gets your wounded back on their feet.',
  how: ['Wounds close by themselves when no raider is near, but slowly. Within reach of a healer they close about five times as fast.', 'As health comes back the wounds go too, so a limping guard walks straight again.'],
  steps: ['Work out Healer in the Village branch of Ideas.', 'Build it near where your soldiers stand. A villager comes to work when someone nearby is hurt.', 'Use Fall back between waves to bring the wounded closer.'],
  good: ['Keeping the same guards for many waves', 'Knights, who are dear to replace'],
  bad: ['Being too far from the fight', 'Raiders inside the wall. The healer hides like everyone else'], also: ['wounds', 'guard', 'knight'],
  know: { text: 'At the ruins of Soutra hospital in Scotland, diggers found seeds of hemlock, henbane and opium poppy together. Some researchers think monks mixed them to put people to sleep before an operation.', source: 'The Scotsman', url: 'https://www.scotsman.com/whats-on/arts-and-entertainment/medical-mysteries-of-scotlands-medieval-hospital-unearthed-596193' },
});

// ---- your engines ----
const worked = 'Put a guard or a mason close beside it, within 2.5 metres. Archers will not work it.';
piece('engines', 'ballista', [['Range', reach(HOME_BALLISTA)], ['Shoots every', sec(HOME_BALLISTA.cad)], ['Turns', `${HOME_BALLISTA.arc}° each way`], ['Bolt', kg(HOME_BALLISTA.mass)]], {
  what: 'A giant crossbow on a stand. It sends a heavy bolt in a flat, fast line that goes through everyone in the way.',
  how: ['The crew turns the bow 30° per second before drawing the string. They aim where the target should be once the bow is drawn, and shoot at that spot even if it goes somewhere else.', 'The bolt flies almost straight, and the stock tips only 15° up or down. The crew has to see the target, so behind a wall it is no use until it stands higher than the wall.', 'It needs a person at the winch. If that person is hurt or called away, it stops.'],
  steps: ['Pick Ballista and set it on the ground, on stone or on a deck with a clear view. Select it to see its reach drawn on the ground.', 'Turn it [with {turn}|] to face the raiders’ engines.', worked, 'In the siege, use Focus [({order1})|] and [click|tap] the engine you want gone.'],
  good: ['Catapults and their crews', 'A ram or tower on its way in'],
  bad: ['A wall in front of it', 'Anything outside its fan', 'An archer’s arrow at its crew'], also: ['mangonel', 'catapult', 'guard'],
  know: { text: 'An inventory of Windsor Castle from 1330 lists a great ballista called Lady Gunilda. Her name is the best guess for where the English word gun comes from.', source: 'Online Etymology Dictionary', url: 'https://www.etymonline.com/word/gun' },
});
piece('engines', 'mangonel', [['Range', reach(KIT.mangonel!)], ['Throws every', sec(KIT.mangonel!.cad)], ['Turns', `${KIT.mangonel!.arc}° each way`], ['Stone', kg(KIT.mangonel!.mass)]], {
  what: 'A throwing arm that lobs a stone high over your own wall.',
  how: [`The crew turns the arm ${KIT.mangonel!.turn}° per second. Once winding begins, a new Focus order applies to the next stone.`, 'The arm always throws at about 45°, and the crew pulls harder to throw further. It can work from behind a low wall, but a tall one close in front of it stops the stone.', 'Somebody on your side has to see the target, such as an archer up high. The first stones land wide. The crew watches them come down and corrects.', 'Each throw kicks backward. On the ground that is harmless. On a light deck it shakes the joints loose.'],
  steps: ['Pick Mangonel and set it behind your wall. Select it to see the fan it can reach, and the ring close by that it cannot.', 'Turn it [with {turn}|] toward the engines.', worked, 'Use Focus [({order1})|] to choose its target.'],
  good: ['Engines that stand still', 'Groups waiting outside the wall'],
  bad: ['Anyone who gets close. It cannot shoot near its own feet', 'A weak deck under it', 'Someone walking alone. The stone comes down behind them', 'Raiders see a stone coming and step aside'], also: ['ballista', 'catapult', 'iron'],
  know: { text: 'A song from the siege of Toulouse in 1218 says the stone thrower that killed the crusade leader Simon de Montfort was worked by noblewomen, girls and wives of the town.', source: 'Medievalists.net', url: 'https://www.medievalists.net/2015/06/hero-or-villain-two-views-on-simon-de-montfort-crusade-leader/' },
});
piece('engines', 'volley', [['Range', reach(KIT.volley!)], ['Shoots every', sec(KIT.volley!.cad)], ['Turns', `${KIT.volley!.arc}° each way`], ['Bolts', String(FAN.bows)]], {
  what: 'Ten crossbows on a cart, all let off with one lever.',
  how: [`The cart turns ${KIT.volley!.turn}° per second. All ten bows keep their aim once winding starts.`, 'The crew wait until a crowd is close. Then the bows go off one after another, in less than a second. A bolt goes straight through a shield, and through the first person into the next.', 'Whoever is hit is thrown down and stays down for four seconds. The others around them stop and duck. A charge at a broken gate ends right there.', 'Then somebody has to wind all ten back with the windlass and lay in new bolts. That takes a quarter of a minute. The cart starts the siege wound and loaded.', 'It only shoots at people and animals. Bolts do nothing to an engine or a wall.'],
  steps: ['Pick Volley cart and set it behind a gap or a gate, with open ground in front of it. Select it to see its reach.', 'Turn it [with {turn}|] to face the way they will come. It covers a narrow strip.', worked, 'Keep fighters close by for the time it takes to wind.'],
  good: ['A charge at a broken gate or a gap', 'Shield bearers'],
  bad: ['A wall in front of it', 'One raider alone. Most of the bolts miss', 'Engines, and big beasts that need heavier blows', 'A second group that comes while it is being wound'], also: ['crossbow', 'ballista', 'shield'],
  know: { text: 'Around the year 950 the Chinese writer Tao Gu described war crossbows that were joined together. When one trigger was released, as many as twelve of them went off.', source: 'Wikipedia, History of crossbows', url: 'https://en.wikipedia.org/wiki/History_of_crossbows' },
});
piece('engines', 'rocks', [['Weight per rock', kg(ROCKS.mass)], ['Between rocks', sec(ROCKS.gap / HZ)]], {
  what: 'A heap of rocks on the edge of a wall, waiting for someone to push them over.',
  how: [`A guard who stands beside it tips one rock at a time onto raiders at the foot of the wall. The fall does the work, so the pile must be at least ${m(ROCKS.drop)} above them.`, 'Raiders look up. Some will jump aside, and even a miss stops an axeman in the middle of his work.'],
  steps: ['Build a deck or a stone wall with standing room behind the edge.', 'Pick Rock pile and set it right at the front edge.', 'Put a guard close behind it. He does the rest by himself.'],
  good: ['Axemen at your posts', 'Whoever gathers at a gate', 'The foot of a ladder'],
  bad: ['Arrows at the guard', 'Running out. The pile is not refilled during a siege'],
  uses: { label: `${ROCKS.n} rocks`, note: 'The guard tips one rock with each push.', own: 'A rolling rock can knock down your own people too.', safe: false }, also: ['guard', 'plank', 'axeman'],
  know: { text: 'King Pyrrhus of Epirus, whose costly wins gave us the phrase Pyrrhic victory, died in a street fight at Argos in 272 BC after a woman threw a roof tile at him from above.', source: 'World History Encyclopedia', url: 'https://www.worldhistory.org/pyrrhus/' },
});

// ---- traps ----
const lay = (name: string) => `Pick ${name} and point at open ground. Traps can go outside the build area, anywhere up to where the raiders come in.`;
const unlit = 'Only raiders set it off. Your own people can cross it.';
piece('traps', 'caltrops', [['Wound', '1 HP, once per raider'], ['Slows to', '40% speed']], {
  what: 'A scatter of iron spikes. However one falls, a point sticks up.',
  how: ['The first patch a raider steps on hurts his foot and leaves him limping. Every patch slows him to less than half speed while he is on it, but no other patch wounds him again.', 'They seldom kill, however many you lay. They hold people still in front of your archers.'],
  steps: [lay('Caltrops'), 'Look where the raiders will walk and cover the whole way. They go round if there is room.', 'Put archers where they can see the spot.', 'To put spikes on a log, a wall or a deck instead, open the Trap designer, choose Spikes and pick a side of the part. Anyone thrown onto them, or hit with them, is hurt far worse.'],
  good: ['Slowing a rush', 'The ground in front of a gate', 'Making archers count twice'],
  bad: ['Room to walk round, once they have seen it', 'Rams and towers roll straight over'],
  uses: { label: `Wears out after ${trapCapacity('caltrops')} raiders`, note: 'Unused spikes carry over in Survival. Replace the missing ones for up to 5 credits.', own: unlit, safe: true }, also: ['archer', 'wounds', 'pit'],
  know: { text: 'Archaeologists at Jamestown in Virginia have dug up seven iron caltrops from the early 1600s. Settlers had carried the old trap across the Atlantic.', source: 'Historic Jamestowne', url: 'https://historicjamestowne.org/collections/artifacts/caltrops/' },
});
piece('traps', 'pit', [['Wound', 'Out of the fight']], {
  what: 'A deep hole full of sharpened stakes, under a lid of sticks. Raiders notice it only when one of them steps on it.',
  how: ['The first raider drops onto the stakes and is gone for good. So is the second. After that the hole is full and the rest walk across.', 'Once it has caught somebody the others know where it is. If there is another way, they take it.'],
  steps: [lay('Covered pit'), 'Use it where the way is narrow, between rocks or in front of a gap.', 'Set two in a row, one behind the other, to catch the ones who feel safe.'],
  good: ['The strongest raiders. Health does not matter', 'A narrow path', 'The first two through a broken gate'],
  bad: ['Open ground, where they walk round it', 'A crowd. Only two fit'],
  uses: { label: `Holds ${trapCapacity('pit')} raiders`, note: 'In Survival, clearing the pit costs 6 credits per occupied space.', own: unlit, safe: true }, also: ['caltrops', 'snare', 'captain'],
  know: { text: 'Beside the Roman fort at Rough Castle in Scotland you can still see rows of pits dug as traps. Each hid a sharpened stake under brushwood. Soldiers called them lilies, for their shape.', source: 'Historic Environment Scotland', url: 'https://www.historicenvironment.scot/visit/all/antonine-wall-rough-castle/history-and-stories/' },
});
piece('traps', 'moat', [['Depth', m(MOAT.depth)]], {
  what: 'A square of deep water, two metres across. Sections side by side join up into one moat.',
  how: ['A Dornak can wade across. Siege giants, trolls, golems and Pit Lords that fall in climb back onto the bank they came from. They are vulnerable while getting out. Rams and towers stop at the bank. Nobody digs a tunnel under it.', `Raiders without a ladder fetch bundles of brushwood from the back or the sides of the field, whichever is nearer, and throw them in. ${trapCapacity('moat')} ordinary bundles fill one section. A troll or a Pit Lord carries two bundles’ worth at once and a siege giant carries four.`, 'While they fill it, shield bearers stand in front of them, and rams and towers wait for a way wide enough. Zombies fetch nothing. They walk in, and their bodies fill it.', 'Aim at the first crossing. If the line backs up, raiders at the rear fetch more brushwood to widen it.'],
  steps: ['Pick Moat and point at level ground inside the build area. Drag to dig a row, or a wider block.', 'Dig right up to the rock or the edge on both sides. They walk round any gap.', 'Put archers where they can see the bank.', 'To get your own people over, lay a Drawbridge across it.'],
  good: ['Rams and siege towers', 'Sappers', 'Holding a crowd in front of your archers', 'Two rows, too wide for a ladder, a warg or a Hellhound'],
  bad: ['Ladder carriers, who lay a ladder over a single row', 'Brushwood, when nobody shoots at those who bring it', 'Anything that flies', 'Zombie bears, which swim', 'Wargs and Hellhounds, which leap over a single row', 'A Dornak, which wades through with its riders dry'],
  uses: { label: `${trapCapacity('moat')} bundles to fill`, note: 'Bundles stay in the moat. Dig them out between waves in Survival or at any time in The Long Siege for up to half the original cost.', own: 'Your ordinary troops drown if they fall in.', safe: false }, also: ['bridge', 'ladderman', 'archer'],
  know: { text: 'At the siege of Jerusalem in 1099 heralds offered a silver penny to anyone who threw three large stones into the ditch, so that a siege tower could be rolled up to the wall.', source: 'HistoryNet, First Crusade: Siege of Jerusalem', url: 'https://www.historynet.com/first-crusade-siege-of-jerusalem.htm' },
});
piece('traps', 'snare', [['Wound', 'None'], ['Holds for', '8 s']], {
  what: 'A loop of rope on the ground that closes round one ankle.',
  how: ['The raider is stuck to the spot for eight seconds. The snare does not hurt him at all. What you do with those seconds is up to you.', 'In the demo one archer has time to finish a footman who could not get away.'],
  steps: [lay('Snare'), 'It is small, so put it in a gap or right in front of something they want.', 'Make sure an archer or a guard can reach that spot.'],
  good: ['A single dangerous raider, such as a captain', 'The cheapest trap there is', 'Gaps one person wide'],
  bad: ['Nobody nearby to use the time', 'Groups. The rest keep walking'],
  uses: { label: 'Catches one raider', note: `Rearming in Survival costs ${price(SNARE_REARM_COST)}.`, own: unlit, safe: true }, also: ['archer', 'caltrops', 'captain'],
  know: { text: 'In the 1380s the French count Gaston Phébus wrote a famous hunting book with a section on snares and traps. He did not like them much, and thought them less noble than the chase.', source: 'The Morgan Library & Museum', url: 'https://www.themorgan.org/exhibitions/illuminating-the-medieval-hunt' },
});
piece('traps', 'oil', [['Burns for', '14 s'], ['Burn', '1 HP every 1.2 s'], ['Unlit', '1 raider in 3 slips']], {
  what: 'A slick of oil. A fire arrow turns it into a wall of flame.',
  how: ['Lit, it burns everyone who stands in it and frightens those nearby. Unlit, it does little: about one raider in three loses their feet on the way across.', 'Archers light it themselves when the order Fire arrows is on and a raider is in the oil or beside it.'],
  steps: [lay('Oil'), 'Keep it well away from your own posts. It sets wood alight too.', 'Place an archer who can see it.', 'In the siege, give the order Fire arrows [({order4})|] when they come close.'],
  good: ['A crowd in one place', 'Breaking their nerve', 'Ground they have to stop on, such as before a gate'],
  bad: ['Rain, which puts the flames out early', 'Wood of your own beside it', 'No archer in sight', 'Slowing a rush without fire. Caltrops do that better'],
  uses: { label: 'Works again and again, until lit', note: 'Slipping never uses it up. Replacing burned oil in Survival costs 7 credits.', own: 'Burning oil hurts anyone in it, your own people as well.', safe: false }, also: ['archer', 'morale', 'post'],
  know: { text: 'Hot sand was a weapon too. When Alexander the Great attacked Tyre in 332 BC, the defenders heated sand in bronze and iron shields until it glowed and tipped it on his men. It slid under their armour.', source: 'Diodorus Siculus, book 17, University of Chicago', url: 'https://penelope.uchicago.edu/Thayer/E/Roman/Texts/Diodorus_Siculus/17C*.html' },
});
piece('traps', 'logroll', [['Logs', '3'], ['Trip line', '1.6 m in front']], {
  what: 'Mount the rack on a wall edge for manual release. Ground racks also have a trip line.',
  how: ['Faster, heavier logs hit harder. A log falling from a wall can strike on the way down. A glancing hit does less damage.', 'People do not stop the logs. They roll through a crowd until a wall or rising ground stops them. Each rack can hurt the same person only once.'],
  steps: ['For your own design, open Designer. Place a deck and individual stones. Tie each end to a support. Link one rope to a tripwire to tip it, or link both to let the deck drop. Test it before you save.', 'Open Plans, choose Place beside Log roll and aim it at a wall face or the edge of a deck. Rest both hooks on level timber or stone.', 'Leave a path behind the rack. Select it during battle and choose Release. The nearest available guard or mason walks over and pulls the cord.', 'Cancel release to call them back. If the wall falls, the logs fall too.', 'On open ground, turn the trip line [with {turn}|] toward the raiders. Keep your people clear.'],
  good: ['A tight group in a narrow way', 'A first shock, with archers ready behind it', 'Breaking their nerve early'],
  bad: ['Anyone who comes from the side', 'Your own wall in front of it'],
  uses: { label: 'Used once', note: 'All three logs go together.', own: 'The logs crush anyone in the way, your own people as well.', safe: false }, also: ['morale', 'archer', 'oil'],
  know: { text: 'Rolling things downhill is very old. In 401 BC, Xenophon’s Greek army was held up on a mountain road by tribesmen who rolled boulders down on it all night, some as big as a cartload.', source: 'Xenophon, Anabasis, Perseus Digital Library', url: 'https://cts.perseids.org/read/greekLit/tlg0032/tlg006/perseus-eng2/4.2.1-4.2.8' },
});

// ---- the Trap designer: every trigger, device and line, with an example trap from mechanismPlans.ts ----
/** A page about something under Mechanisms. Its name there comes first in the facts when the page is called something else. */
function gear(k: Fitting, name: string, icon: string, facts: Fact[], text: Text) {
  const p = withGear({ id: 'plank-1', kind: 'plank', x: 0, y: 0, z: 0, yaw: 0 }, k);
  const after = unlockAfter(k), idea = lockOf(k, []);
  if (after) facts.push(['In Survival', 'After wave ' + after]);
  if (idea) facts.push(['In the Long Siege', 'Research ' + idea.name]);
  add('mechanisms', k, name, icon, [['Cost', price(pieceCost(p))], ['Weight', kg(weightOfGear(p))], ...facts], text);
}
const spent = 'Once each raid', reset = 'In Survival you can reset the trap between waves.';
gear('trip', 'Trip line', 'trap', [['Set off by', 'Any raider, ram or siege tower']], {
  what: 'A low line across the path. The first raider over it pulls every cord you have tied to it.',
  how: ['The line does nothing by itself. It is a trigger. Trigger cords run from it to whatever should happen: a rope that lets go, a crossbow, a gate, a cask, a bell.', 'It goes off for any raider, however light. If you want to let small ones pass, use a pressure plate. Your own people can step over it.', 'The trap needs a moment to move. In the example the line lies about a metre and a half in front of the spot where the log hits.'],
  steps: ['Build the part that does the damage first. Here it is a log on two ropes, pulled back and held by two more. Hold it above head height, or raiders see it and walk round.', 'Under Mechanisms choose Trip line and put it across the path, on the side the raiders come from.', 'Under Tools choose Cord. [Click|Tap] the trip line, then each rope that should let go.', 'Press Test with raider. If the trap comes down behind the raider, move the line further out. If it comes down in front, move it closer.'],
  good: ['A narrow way in, where nobody can walk round it', 'Setting off several things with one step', 'Swinging logs and falling loads'],
  bad: ['Leaving out the cord. A line with no cord does nothing', 'Putting the line right under the load, so it falls behind the raider', 'Leaving room at the ends to walk past'], also: ['signal', 'wire', 'plate', 'rope'],
  uses: { label: spent, note: `The first one over it sets it off. ${reset}`, own: 'The falling part hits anyone who stands there.', safe: false },
  know: { text: 'Spring-guns were set off by a tripped string in the same way. In the 18th century they guarded graveyards against body snatchers. Setting one to harm people has been against the law in England since 1827.', source: 'Wikipedia, Spring-gun', url: 'https://en.wikipedia.org/wiki/Spring-gun' },
});
gear('plate', 'Pressure plate', 'trap', [['Goes off at', `${fitGear('plate').threshold} kg, or what you choose`]], {
  what: 'A board that feels weight. It goes off only when enough stands on it, so you choose who sets off the trap.',
  how: ['Trip load is the weight that sets it off. All raiders on it count together. Your own people do not count.', `A footman weighs about 80 kg and a troll close to 300 kg. At ${fitGear('plate').threshold} kg one footman is enough. At 250 kg a single footman walks over it and nothing happens.`, 'When it goes off it pulls all of its cords at the same moment.'],
  steps: ['Under Mechanisms choose Plate and lay it flat where raiders will step.', 'Select it and set Trip load.', 'Choose Cord, then the plate, then each rope or device it should work. The example has two cords, one for each rope that holds up the deck.', 'Test with a raider, then with a squad or a troll, to see who sets it off.'],
  good: ['Keeping a trap for the heavy ones', 'A path where raiders walk in a file', 'Dropping a load that hangs from more than one rope'],
  bad: ['A trip load of more than one raider weighs, when you want to stop a scout', 'Tying only one of two ropes, so the deck tips and hangs there', 'A plate so small that they step past it'], also: ['alarm', 'trip', 'signal', 'plank'],
  uses: { label: spent, note: `It goes off at the first load that is heavy enough. ${reset}`, own: 'The stones fall on anyone who stands there.', safe: false },
  know: { text: 'Nearly 2,000 years ago Hero of Alexandria described a machine that sold holy water. A coin fell on a pan, its weight tipped a lever, and the lever opened a valve until the coin slid off.', source: 'Wikipedia, Hero of Alexandria', url: 'https://en.wikipedia.org/wiki/Hero_of_Alexandria' },
});
gear('lever', 'Lever', 'fasten', [['Pulled by', 'A guard or a mason']], {
  what: 'A trigger for your own people. The trap waits until you say so.',
  how: ['In a raid you pick the lever and call somebody. The nearest guard or mason who can walk there goes and pulls it.', 'Give them time. They walk to it first, and then need a moment to pull.', 'In a test run nobody has to walk. Pause and press the button that pulls it.'],
  steps: ['Build the load on its ropes. The example is the same deck of stones as on the page about the pressure plate.', 'Under Mechanisms choose Lever. Put it behind your line, where you can see the path and raiders cannot reach it.', 'Choose Cord, then the lever, then every rope it should let go.', 'Press Test with raider, wait until the raider is under the deck, pause, and press Pull lever.'],
  good: ['Waiting until the whole crowd is under the load', 'Saving water or oil for the right moment', 'Places where your own people walk too'],
  bad: ['A lever out in front, where nobody can get to it alive', 'Having archers only. They do not pull levers', 'Calling somebody when the raiders are already past'], also: ['guard', 'mason', 'plate', 'water', 'plank'],
  uses: { label: spent, note: `One pull lets go of everything on its cords. ${reset}`, own: 'You choose the moment, so you can wait until your people are clear.', safe: true },
  know: { text: 'Archimedes wrote down the law of the lever in the third century BC. Two weights balance when their distances from the turning point are in the opposite ratio to the weights.', source: 'Encyclopedia.com, Archimedes and the Simple Machines That Moved the World', url: 'https://encyclopedia.com/science/encyclopedias-almanacs-transcripts-and-maps/archimedes-and-simple-machines-moved-world' },
});
gear('contact', 'Contact switch', 'trap', [['Set off by', 'A moving gate or cart']], {
  what: 'A small switch that goes off when a gate or a cart runs into it. It lets one machine start the next.',
  how: ['Raiders do not set it off. Only the moving part of a rail gate or a wheel cart does.', 'A cart needs time to get there, so the distance is a delay you can choose. In the example the trip line lets the cart go, and the crossbow at the side shoots about a second and a half later, just as the raider walks past it.', 'Its cords then work like those of any other trigger.'],
  steps: ['Place a Wheel cart, and a Trip line with a cord to the cart. That starts the chain.', 'Put the Contact at the far end of the track, at the height of the cart, just before the end stop.', 'Run a Cord from the contact to the next device.', 'Test, and move the contact along the track until the timing is right.'],
  good: ['A delay between the trigger and the blow', 'Traps that go off one after another', 'Ringing a bell when a gate has opened all the way'],
  bad: ['Placing it past the end stop, where the cart never arrives', 'Placing it too high or too low, so the cart passes it', 'Expecting a raider to press it'], also: ['cart', 'slide', 'bow', 'signal'],
  uses: { label: spent, note: `It goes off at the first touch. ${reset}`, own: 'The bolt hits whoever is in its way.', safe: false },
  know: { text: 'Machines in which each step sets off the next are named after the cartoonist Rube Goldberg. His name went into the dictionary in 1966 as a word for doing something simple in a very roundabout way.', source: 'Wikipedia, Rube Goldberg machine', url: 'https://en.wikipedia.org/wiki/Rube_Goldberg_machine' },
});
add('mechanisms', 'signal', 'Trigger cord', 'rope', [['Cost', '1 credit each'], ['Runs from', 'A trigger'], ['Runs to', 'A rope or a device'], ['Holds up', 'Nothing']], {
  what: 'The thin cord that joins a trigger to what it sets off. Without one, no trap goes off.',
  how: ['A cord always starts at a trigger: a trip line, a pressure plate, a lever or a contact switch.', 'It ends at a rope or chain, which then lets go, or at a device: a gate, a cart, a crossbow, a cask or the alarm.', 'One trigger can have many cords. In the example one step swings the log, rings the bell and looses the bolt together.', 'A cord carries no weight. Fire can burn through it, and a falling part can cut it.'],
  steps: ['Place the trigger and the thing it should work.', 'Under Tools choose Cord, [click|tap] the trigger, then [click|tap] the rope or device.', 'Do it again from the same trigger for each further thing.', 'If the cord runs through the danger, select the trigger and use Reroute to lead it round.'],
  good: ['Making one step do several things', 'Hiding the working parts far from the trigger', 'Letting go of two ropes at the same moment'],
  bad: ['Using a rope where you need a cord. A rope pulls, a cord only gives the signal', 'Leading a cord through burning oil', 'Starting at the device. The trigger comes first'], also: ['trip', 'plate', 'lever', 'contact', 'rope'],
  know: { text: 'Hero of Alexandria built a mechanical play almost ten minutes long. It ran by itself on ropes, knots and simple machines, with no one to help it along.', source: 'Wikipedia, Hero of Alexandria', url: 'https://en.wikipedia.org/wiki/Hero_of_Alexandria' },
});
gear('bow', 'Fixed crossbow', 'archer', [['Settings', 'Fire bolt, Aim low']], {
  what: 'A crossbow on a stand that shoots by itself when its cord is pulled. It shoots straight ahead, once.',
  how: ['Nobody aims it. It shoots along its guide, so turn it until it points down the path.', 'A second bow from the side makes it hard to be in the wrong place. The example has one straight ahead and one at the side.', 'Fire bolt lights wood or spilled oil. Aim low sends the bolt into the ground about five metres away, which is what you want for oil.'],
  steps: ['Under Mechanisms choose Crossbow and place it behind the spot you want to hit.', 'Turn it toward the path. Top view shows best where it points.', 'Put a Trip line where the raider should stand when the bolt comes, and run a Cord from the line to each bow.', 'Test. A miss usually means that the line is not where the bolts cross.'],
  good: ['A narrow path, with the bow at its end', 'Hurting trolls and other big raiders', 'Lighting oil, with Fire bolt and Aim low'],
  bad: ['Expecting a second shot in the same raid', 'Turning it at your own people. The bolt does not care', 'A wall, a post or a shield bearer in the way'], also: ['pitch', 'trip', 'crossbow', 'shield'],
  uses: { label: 'One shot each raid', note: `The bolt is loaded again for free when the trap is reset.`, own: 'The bolt hits whoever is in its way.', safe: false },
  know: { text: 'The historian Sima Qian wrote around 94 BC that craftsmen set crossbows to shoot anyone who broke into the tomb of the First Emperor of China. The tomb itself has never been opened, so nobody has found them.', source: 'Discover Magazine, The Booby Traps of Qin Shi Huang’s Tomb', url: 'https://www.discovermagazine.com/the-booby-traps-of-qin-shi-huangs-tomb-fact-fiction-or-something-even-better-44580' },
});
gear('slide', 'Rail gate', 'gate', [['Slides', 'Up, left or right'], ['Settings', 'Rail, end stop, winch, latch']], {
  what: 'A heavy panel on rails. It slides up like a castle gate, or sideways, and takes away whatever it was holding.',
  how: ['Rail sets which way it goes and End stop how far. The winch moves it and the latch keeps it open.', 'With a cord it opens when the trigger goes off, and stays open for the rest of the raid. Without one it opens on your order, or together with the other gates if you turn on Follow gate orders.', 'In the example the gate is a prop. A heavy deck leans on it, on a hinge at its foot. When the gate slides out sideways, the deck comes down across the path.', 'It moves about a metre and a half in a second, so put the trip line well out in front. In the example it is four metres.'],
  steps: ['Under Mechanisms choose Rail gate. Make it as high and wide as you need under Settings.', 'Choose Up, Left or Right, and set the End stop so that it clears the opening.', 'Place what it should hold back or hold up. The two may touch but not overlap.', 'Run a Cord from a trigger to the gate and test it. If something is in its way, it stops there.'],
  good: ['Holding dogs or a bear in a pen', 'Holding up a wall that should fall', 'A gate of your own size'],
  bad: ['An end stop so short that the gate stays under the load', 'Something in the way of the rail. The gate stops and jams', 'Leaving out the latch, so it closes again by itself'], also: ['gate', 'dog', 'bear', 'contact', 'hinge'],
  uses: { label: spent, note: `A gate opened by a trigger stays open. ${reset}`, own: 'What it lets go falls on anyone.', safe: false },
  know: { text: 'A portcullis was lifted with a winch and chains or ropes, but a single guard could drop it in a moment. Castles with two of them could shut attackers in between. Monk Bar in York and the Tower of London still have working ones.', source: 'Wikipedia, Portcullis', url: 'https://en.wikipedia.org/wiki/Portcullis' },
});
gear('cart', 'Wheel cart', 'tower', [['Runs', 'Downhill on its track'], ['Settings', 'Track, rail drop, end stop, armor']], {
  what: 'A flat cart on a track. Raise one end and it runs downhill, with whatever you have put on it.',
  how: ['Rail drop raises the start above the end. The more drop, the faster it goes. The posts under the track come with it.', 'A trigger cord holds the brake. Without a cord it rolls off as soon as the raid begins.', 'Weight helps. In the example there is a stone on the bed, and the cart knocks a footman flat. He may well get up again, so have somebody ready.'],
  steps: ['Under Mechanisms choose Wheel cart. Set Track for its length and Rail drop for the height of the start.', 'Turn it so that the track crosses the path or runs along it.', 'Put a stone on the bed if you like. Top view helps you to set it in the middle.', 'Add a Trip line and a Cord to the cart, and test. The cart needs about a second to pick up speed, so put the line two or three metres out.'],
  good: ['Knocking down a file of raiders on a narrow path', 'Setting off a contact switch after a delay', 'Carrying a load to where it should fall'],
  bad: ['No cord, so it is gone before the raiders come', 'Too little drop', 'Taking away the posts under the track'], also: ['contact', 'trip', 'stone', 'logroll'],
  uses: { label: spent, note: `It runs once and stays at the end stop. ${reset}`, own: 'It runs down anyone on the track.', safe: false },
  know: { text: 'From about 600 BC the Greeks hauled boats overland at Corinth on wheeled carts that ran in grooves cut in the stone. The track was between six and eight and a half kilometres long and was used for some 650 years.', source: 'Wikipedia, Diolkos', url: 'https://en.wikipedia.org/wiki/Diolkos' },
});
gear('pitch', 'Oil cask', 'oil', [['Spills', 'A slick of oil'], ['Lit by', 'A fire bolt or any flame']], {
  what: 'A barrel of oil. Tip it, light it, and the ground burns.',
  how: ['Choose Sealed and On side to roll oil down a slope. A sealed cask only spills when it breaks.', 'A cord gives the open cask a tipping stand. When it is pulled, the cask falls forward and spills in front of itself.', 'It does not burn until something lights it. Until then about one raider in three slips on it and falls.', 'The example has two trip lines. The first spills both casks. The second, a metre on, sends a burning bolt from the side into the oil.'],
  steps: ['Under Mechanisms choose Oil cask. Turn it so that it falls toward the path, and leave room in front.', 'Add a Trip line and a Cord to each cask.', 'Place a Crossbow to one side, about five metres off. Turn on Fire bolt and Aim low.', 'Give the bow a trip line of its own, a little nearer to the bell, so the oil is on the ground before the flame arrives.'],
  good: ['A crowd in a narrow place', 'Closing a gap with fire for a while'],
  bad: ['The flame coming before the oil', 'Wooden posts of your own beside it. They burn too', 'No room in front, so the cask cannot tip over'], also: ['oil', 'bow', 'water', 'trip'],
  uses: { label: spent, note: `It spills once. ${reset}`, own: 'The fire burns your people and your timber as well.', safe: false },
  know: { text: 'In the fourth century BC Aeneas the Tactician told defenders to pour pitch on the enemy’s shelters and drop tow and sulphur after it. For fires of their own he advised vinegar.', source: 'Aeneas Tacticus, How to Survive Under Siege, chapters 33 to 35', url: 'https://www.aeneastacticus.net/public_html/x_33to35.htm' },
});
gear('water', 'Water cask', 'pit', [['Puts out', 'Fire within about 3 m']], {
  what: 'A barrel of water that puts out every fire close to where it spills.',
  how: ['Choose Sealed and On side to roll water to a fire. A sealed cask only spills when it breaks.', 'An open cask tips on a cord like the oil cask, or breaks when something hits it. Both spill the water.', 'All the water comes at once. What burns within about three metres goes out: timber, casks and burning oil.', 'In the example the oil trap sets the fence behind it on fire. A lever tips two water casks and saves it. Let the test run without the lever and the whole fence burns.'],
  steps: ['Under Mechanisms choose Water cask. Put it about a metre and a half behind the timber you want to save.', 'Turn it so that it falls toward the fire. It is a metre tall, so leave more than that in front.', 'Give it a Lever, not a trip line, so that you choose when.', 'Test with a squad, let the fence catch fire, then pause and pull the lever.'],
  good: ['Oil traps near your own walls', 'Wooden gates and towers when torchbearers come', 'Putting out burning oil, so your people can go on'],
  bad: ['Tipping it before anything burns. The water is gone', 'Too close to the wall, so it leans there and does not spill', 'Too far away. A fire five metres off burns on'], also: ['pitch', 'lever', 'torch', 'post'],
  uses: { label: spent, note: `It spills once. ${reset}`, own: 'Water hurts nobody.', safe: true },
  know: { text: 'The holes above a castle gate were used more often for pouring water on fires than for pouring anything on people. Boiling oil was hardly ever used, because it cost too much.', source: 'English Heritage, 10 Things You Might Not Know About Sieges', url: 'https://www.english-heritage.org.uk/visit/inspire-me/10-things-sieges/' },
});
gear('smokePot', 'Smoke pot', 'pit', [['Smoke lasts', `About ${LIFE} seconds`], ['Hides', 'About 3 m all round, 2.5 m high']], {
  what: 'A clay pot that breaks and lets out a cloud of smoke. Nobody can aim through it, on either side.',
  how: ['It needs no cord. It breaks when it falls about a metre, or when something heavy lands on it.', 'The cloud spreads, drifts with the wind and thins out. While it hangs there, archers and siege crews hold their fire at people behind it.', 'Raider engines still shoot at your walls. They know where those are. From high up you can look over the smoke.', 'In the example the trip line drops a stone on the pot beside the path.'],
  steps: ['Under Mechanisms choose Smoke pot and set it beside the path.', 'Hang a Stone above it on a Rope, about two metres up.', 'Add a Trip line and a Cord from it to the rope. For your own moment use a Lever instead.', 'Test it and watch where the wind takes the smoke.'],
  good: ['Bringing your people across open ground under fire', 'Shielding a tower from a ballista for a few seconds', 'Fighting hand to hand where their archers cannot help'],
  bad: ['Smoke in front of your own archers. They stop shooting too', 'Breaking it too early. It is gone in a few seconds', 'A drop of less than a metre, so the pot stays whole'], also: ['archer', 'ballista', 'lever', 'stone'],
  uses: { label: spent, note: `A pot breaks once. ${reset}`, own: 'Smoke hurts nobody, but it hides targets from your people too.', safe: true },
  know: { text: 'When the Romans dug tunnels under the walls of Ambracia in 189 BC, the defenders filled the tunnels with poisonous smoke. It is the first time anyone is known to have used gas against Roman siege tunnels.', source: 'Wikipedia, Ambracia', url: 'https://en.wikipedia.org/wiki/Ambracia' },
});
gear('brazier', 'Brazier', 'torch', [['Lights', 'What it touches when it tips or lands hard'], ['Put out by', 'A water cask close by']], {
  what: 'An iron basket of hot coals. Upright it is harmless. Tip it or drop it and it sets fire to what it lands on.',
  how: ['It needs no cord of its own. Hang it on a rope and let the rope go, or put it where something will knock it over.', 'It lights oil on the ground, timber and powder barrels. On bare ground nothing catches.', 'Water that spills within about two metres cools the coals for good.', 'In the example one trip line tips an oil cask and lets go of the brazier. The oil is quicker, so the coals fall into it.'],
  steps: ['Under Mechanisms choose Brazier and hang it from a beam on a Rope, above head height.', 'Place an Oil cask so that it spills below it.', 'Add a Trip line with one Cord to the cask and one to the rope.', 'Test with a squad. If the coals land on somebody or on the cask, hang the brazier further to the side.'],
  good: ['Lighting oil without a crossbow', 'Setting off a powder barrel', 'Fire without anyone near it, at the pull of a lever'],
  bad: ['Standing it where your own people or parts may knock it over', 'Hanging it from timber right above the oil if you want to keep the timber', 'A water cask that spills beside it first'], also: ['pitch', 'powderKeg', 'water', 'rope'],
  uses: { label: spent, note: `The coals fall once. ${reset}`, own: 'The fire burns your people and your timber as well.', safe: false },
  know: { text: 'The word curfew comes from the Old French for cover fire. William the Conqueror had a bell rung at eight in the evening, and at its sound every light and fire had to be covered.', source: 'Wikipedia, Curfew', url: 'https://en.wikipedia.org/wiki/Curfew' },
});
gear('powderKeg', 'Powder barrel', 'oil', [['Fuse', `${FUSE} seconds after it catches fire`], ['Lit by', 'A fire bolt or any flame']], {
  what: 'A small barrel of black powder. Set it alight and it blows up three seconds later.',
  how: ['It needs no cord. Any fire that reaches it lights the fuse: a burning bolt, a brazier or burning oil.', 'The blast is the same as that of the demolition dwarf. It throws people down, breaks walls and is worst right beside the barrel. Four metres away you are safe.', 'Water that spills beside it in time puts the fuse out.', 'In the example the line is about four metres in front of the barrel, so the raiders reach it just as it goes off.'],
  steps: ['Under Mechanisms choose Powder barrel and put it beside the path.', 'Place a Crossbow about four and a half metres to one side, pointing at it. Turn on Fire bolt and Aim low.', 'Put a Trip line well out in front and run a Cord from it to the bow.', 'Test with a squad. If it goes off behind them, move the line further out.'],
  good: ['A crowd in a narrow place', 'Raiders packed together at a gate', 'Knocking out a siege engine that comes close'],
  bad: ['Standing it against your own wall or tower', 'A trip line right beside it. They are past before the fuse burns down', 'Your own people within four metres'], also: ['bow', 'brazier', 'water', 'demolitionist'],
  uses: { label: spent, note: `It blows up once. ${reset}`, own: 'The blast hits your people and your walls as well.', safe: false },
  know: { text: 'On the evening of 4 November 1605 Guy Fawkes was found guarding 36 barrels of gunpowder under the House of Lords in London. It was enough to leave nothing of the building but rubble.', source: 'Wikipedia, Gunpowder Plot', url: 'https://en.wikipedia.org/wiki/Gunpowder_Plot' },
});
gear('alarm', 'Alarm bell', 'bell', [['Does', 'Rings and raises a red flag']], {
  what: 'A bell with a red flag. It hurts nobody. It tells you that something has reached a place you cannot watch.',
  how: ['Any trigger can ring it. The flag stays up, so you can see later that it has gone off.', 'With a pressure plate you decide what is worth a bell. The example rings at 250 kg. A single soldier crosses in silence, a troll rings it and gets two bolts as well.', 'The plate feels all raiders on it together, so a tight crowd of soldiers can ring it too.'],
  steps: ['Under Mechanisms choose Alarm and put it where you will see the flag.', 'Add a trigger on the path. For big raiders use a Plate and raise Trip load.', 'Run a Cord from the trigger to the alarm, and further cords to anything else.', 'Test with a soldier and then with a troll.'],
  good: ['A second way in, behind the hill', 'Telling a troll from a scout', 'Learning whether a trap has gone off'],
  bad: ['Expecting it to stop anyone', 'A trip load so low that the first scout uses it up', 'Forgetting that it rings only once'], also: ['plate', 'signal', 'bow', 'troll'],
  uses: { label: spent, note: `It rings once and the flag stays up. ${reset}`, own: 'It hurts nobody.', safe: true },
  know: { text: 'The floors of Nijō Castle in Kyoto chirp like birds when somebody walks on them. The story says they were made to warn of intruders, but the sound comes from nails rubbing in their clamps and was probably never planned.', source: 'Wikipedia, Nightingale floor', url: 'https://en.wikipedia.org/wiki/Nightingale_floor' },
});
add('mechanisms', 'wire', 'Tripwire', 'trap', [['Cost', price(FASTEN_COST.rope) + ' for each rope on it'], ['Works on', 'Ropes and chains'], ['Setting', 'Let out']], {
  what: 'A red wire that is tied to a rope. When a raider crosses it, the rope gets longer. It does not come off.',
  how: ['Let out is how much rope is added when the wire trips. Both ends of the rope stay tied, so the load drops and then hangs.', 'A trip line with a cord does it the other way. There the rope lets go for good.', 'One wire can work several ropes. In the example it lets out both ropes of the platform, so it comes down level.'],
  steps: ['Hang the load on its ropes first.', 'Under Tools choose Tripwire, [click|tap] a rope, then set the two ends of the wire across the path. Top view is best.', 'Select the rope and set Let out. It should be at least as long as the drop.', 'Press Link another rope for each further rope that should go with it.'],
  good: ['Dropping a deck level, on all of its ropes at once', 'A load that should stay on its ropes', 'Ropes only. For a crossbow or a gate use a trip line'],
  bad: ['Let out too short, so the load stops above their heads', 'Linking one rope of two, so it tips', 'Looking for a cord. A tripwire needs none'], also: ['trip', 'rope', 'plank', 'pulley'],
  uses: { label: spent, note: `One crossing lets out every rope on the wire. ${reset}`, own: 'The load falls on anyone under it.', safe: false },
  know: { text: 'Hunters have long set deadfalls, a heavy slab or log propped up by a small stick with bait on it. The animal moves the stick and brings the weight down on itself.', source: 'Texas Beyond History, Trapping', url: 'https://www.texasbeyondhistory.net/kids/hunting/trap.html' },
});
add('mechanisms', 'chain', 'Chain', 'mortar', [['Holds', pull('rope', lineRating('chain'))], ['A rope holds', pull('rope')], ['Cost', '1.5 credits a metre']], {
  what: 'An iron line for the loads a rope cannot hold.',
  how: ['A chain holds two and a half times as much as a rope. It costs more, and you pay by the metre.', 'It ties, runs over pulleys and lets go on a cord just as a rope does.', 'The great stone in the example weighs about two tonnes. Try it: select the chain, press Rope, and test. The rope snaps before anyone comes.'],
  steps: ['Build two posts and lay a Beam across them. Join the beam to both.', 'Under Tools choose Chain, [click|tap] the underside of the beam, then the top of the stone.', 'Put a Trip line just in front and run a Cord from it to the chain.', 'Test, pause, and select the chain. It shows how hard it is pulled.'],
  good: ['Great stones and loaded decks', 'A load that swings, which pulls much harder than one that hangs still', 'Ropes that keep turning red under Stress'],
  bad: ['A strong chain on a weak beam. Then the beam breaks', 'Chains everywhere, when most ropes are strong enough', 'A long drop onto a chain. The jerk can break it'], also: ['rope', 'pulley', 'block', 'signal'],
  uses: { label: spent, note: `The cord opens the catch. The chain itself is not spent. ${reset}`, own: 'The stone falls on anyone under it.', safe: false },
  know: { text: 'Constantinople closed its harbour, the Golden Horn, with a great iron chain across the water. Pieces of such chains can still be seen in the museums of Istanbul.', source: 'The Byzantine Legacy, Chain of the Golden Horn', url: 'https://www.thebyzantinelegacy.com/chain' },
});
add('mechanisms', 'pulley', 'Pulley', 'rope', [['Cost', 'Free, you pay for the rope'], ['Goes on', 'Any rope or chain'], ['Mounts on', 'Posts, beams and decks']], {
  what: 'A wheel that a rope runs over, so it can turn a corner. You pull in one place and something moves in another.',
  how: ['The rope keeps one length. When one side gets shorter, the other gets longer.', 'In the example the stone hangs over the path, but its rope runs up over two wheels and down to a low post at the side. That is where it is held, away from the raiders.', 'A pulley on something that moves goes along with it.'],
  steps: ['Tie the rope first, from the load to the place where it should be held.', 'Under Tools choose Pulley, [click|tap] the rope, then the point on the beam where it should turn. Do it once for each corner.', 'Drag the numbered wheels to move them.', 'Add a trigger and a Cord to the rope. Test, and look at the pull on the rope.'],
  good: ['Holding a load from the side', 'A counterweight that lifts a bridge or a gate', 'Keeping the catch out of reach'],
  bad: ['Choosing Pulley before there is a rope', 'A post that is too thin. The rope pulls on it from both sides', 'Forgetting that slack on one side is used up by the other'], also: ['tackle', 'rope', 'chain', 'bridge', 'signal'],
  uses: { label: spent, note: `The rope lets go once. ${reset}`, own: 'The stone falls on anyone under it.', safe: false },
  know: { text: 'The story goes that Archimedes sat on the beach and pulled a loaded ship out of the water by himself, with a set of pulleys, to show the king what they can do.', source: 'Encyclopedia.com, Archimedes and the Simple Machines That Moved the World', url: 'https://encyclopedia.com/science/encyclopedias-almanacs-transcripts-and-maps/archimedes-and-simple-machines-moved-world' },
});
add('mechanisms', 'tackle', 'Block and tackle', 'rope', [['Single whip', '1 to 1'], ['Gun tackle', '2 to 1'], ['Luff tackle', '3 to 1'], ['Twofold purchase', '4 to 1'], ['Gyn tackle', '5 to 1']], {
  what: 'One rope that runs back and forth between wheels on a beam and wheels on the load. A small weight can then lift a great one.',
  how: ['Count the ropes that pull up on the load. Each carries an equal share, so three ropes let you lift three times your counterweight.', 'You pay for it in distance. With three ropes the counterweight has to fall three metres to lift the load by one.', 'A wheel on the beam only turns the rope round. A wheel on the load moves with it and adds two ropes.', 'The example is a luff tackle: two wheels on the beam, one on the load, and the end of the rope tied to the load.'],
  steps: ['Tie a Rope from the load to the counterweight. For an even number of ropes, tie it to the beam instead of the load.', 'Under Tools choose Pulley, [click|tap] the rope, then the beam. That is the first wheel.', 'Add the next wheel on the load and the one after it on the beam. Go on like this and end on the beam.', 'Select the rope. The designer tells you what you have built and how strong it is.', 'Lessons in the Trap designer has six pulley systems to build, step by step or alone.'],
  good: ['Lifting a gate or a great stone with a small counterweight', 'Holding a heavy load with a light catch', 'Slow, steady lifts'],
  bad: ['Too little height. The counterweight reaches the ground before the load is up', 'Ropes that pull sideways instead of up', 'A counterweight right beside the load. They knock together', 'A thin beam. It carries the load and the pull as well'], also: ['pulley', 'rope', 'chain', 'block'],
  uses: { label: spent, note: `The catch lets go once. ${reset}`, own: 'Both stones hit anyone under them.', safe: false },
  know: { text: 'Vitruvius, who built for the Roman emperor Augustus, named his cranes after their wheels. One with three was a trispastos. One with five, two below and three above, was a pentaspastos.', source: 'Vitruvius, On Architecture, book 10', url: 'https://penelope.uchicago.edu/Thayer/E/Roman/Texts/Vitruvius/10*.html' },
});
add('mechanisms', 'hinge', 'Hinge and swivel', 'gate', [['Cost', price(FASTEN_COST.iron)], ['Hinge', 'Swings up and down'], ['Swivel', 'Turns every way']], {
  what: 'Joints that hold two parts together and still let them move. They turn a plain deck into a falling wall or a drawbridge.',
  how: ['An iron bracket holds an angle. A hinge lets the part swing like a door on one axle. A swivel lets it turn in every direction, so a log hung from one can swing in from a corner. Select a connected part to set the hinge stops or limit each swivel axis. Free rotation removes the stops, but the ground and nearby parts can still get in the way.', 'In the example a deck stands almost upright on a hinge at its foot. A rope holds it back. When the rope lets go, the whole deck slams down on the path.', 'A deck on a hinge always falls the way it leans, so it is easy to aim.'],
  steps: ['Place a Deck and set Tilt, so that it leans over the path.', 'Under Tools choose Join and [click|tap] the square where the deck meets the ground, until it says Hinge.', 'Set a Post behind it and tie a Rope from the post to the top of the deck.', 'Add a Trip line and run a Cord from it to the rope. Test, and move the line until the deck lands on the raider.', 'Lessons in the Trap designer has three swivel traps to build, step by step or alone.'],
  good: ['Falling walls and drawbridges', 'Shelves that drop their stones', 'Aiming a heavy blow'],
  bad: ['An iron bracket where you want a hinge. Nothing moves', 'A swivel for a platform. It flops over sideways unless ropes hold it', 'A swivel arm that should sweep flat but droops. Turn off Free rotation, set X and Y to 0° and Z to 180°', 'A deck that stands straight up. Lean it, or it may stay there'], also: ['iron', 'plank', 'bridge', 'rope'],
  uses: { label: spent, note: `The deck falls once. ${reset}`, own: 'It crushes anyone under it.', safe: false },
  know: { text: 'A door found under a car park in Zürich is about 5,000 years old, one of the oldest in Europe. Its hinges are still in good shape.', source: 'CBS News, Swiss archaeologists unearth 5,000-year-old door', url: 'https://www.cbsnews.com/news/swiss-archaeologists-unearth-5000-year-old-door' },
});
gear('ring', 'Joined ropes', 'rope', [['Joins', 'Ropes and chains'], ['Each stretch', 'Can snap by itself']], {
  what: 'A rope tied to the middle of another rope. One rope can fork and hold a load in two places.',
  how: ['Ropes that meet at a join share the load. The stretch they all hang from pulls hardest, so make that one a chain if the load is heavy.', 'When the first stretch lets go, everything below it comes loose. In the example one rope forks to both ends of the log, so the trip line needs only one cord. On the page about the trip line, the same log has two ropes and needs two.', 'If one of the other stretches snaps, the rest still hold.'],
  steps: ['Tie the first Rope as usual. In the example it runs from the post at the back to one end of the log.', 'Choose Rope again. Start at the other end of the log and drop the second end anywhere along the first rope. A join appears there.', 'Put a Trip line in front and run a Cord from it to the stretch between the post and the join.', 'Test, then switch on Stress to see which stretch pulls hardest.'],
  good: ['Letting go of a long load with one cord', 'Holding a deck or a log at both ends from one post', 'A chain above and ropes below'],
  bad: ['Leading the cord to a stretch below the join. Then only one end comes loose', 'One thin rope above two heavy loads', 'Tying it right at the end of the rope. Tie to the part instead'], also: ['rope', 'chain', 'signal', 'trip'],
  uses: { label: spent, note: `The first stretch lets go once. ${reset}`, own: 'The log hits anyone who stands there.', safe: false },
  know: { text: 'The Inca kept their tax lists and store counts on cords. Knotted strings hung from a main cord, and more strings were tied on to those, sometimes four deep.', source: 'Smarthistory, The Inka khipu', url: 'https://smarthistory.org/?p=62478' },
});
add('mechanisms', 'sand', SPEC.sand.name, 'sand', [['Cost', price(SPEC.sand.cost)], ['A new stone', price(SPEC.stone.cost)], ['Size', size('sand')], ...long('sand')], {
  what: 'A low heap of sand to put under a hanging weight. The stone lands softly and stays whole, so you do not have to buy a new one.',
  how: ['Hard ground stops a stone almost at once, and a stone that falls from half a metre or more cracks. Sand gives way. It stops the stone over a hand’s breadth instead, so the force is much smaller.', 'It has a limit. A stone that falls flat is safe from about six metres, and one that falls at an angle from about three. A log or a deck lands more softly too.', 'Raiders get no help from it. The stone hits them before it reaches the sand, and it hurts them as much as before. They wade through the bed and take no notice of it.', 'Each landing throws some sand out. A very hard one counts double. When most of it is gone, the bed is thin and stones may crack again.'],
  steps: ['Choose Sand bed next to the stones, in the Trap designer or in the yard.', 'Put it on the ground right under the weight. Top view helps you to set it in the middle.', 'Test the trap and look at where the stone comes down. If it swings or bounces off a raider, put a second bed there.', 'After a raid pick the bed to see how many landings are left, and top it up. In The Long Siege the Repair button does it.'],
  good: ['Stones that drop onto a path', 'Counterweights that come down hard', 'Traps that go off in every raid'],
  bad: ['Putting it beside the place where the stone lands', 'A drop from a very high wall', 'Never topping it up', 'Expecting it to stop raiders'], also: ['stone', 'chain', 'wire', 'plate'],
  uses: { label: `${trapCapacity('sand')} landings`, note: 'It stays where it is after the raid. Topping up costs less than a new bed, and less than a stone.', own: 'It hurts nobody.', safe: true },
  know: { text: 'Physicists dropped a steel ball into a box of tiny glass beads and measured how it stopped. One part of the force depends on how fast the ball is going, the other on how deep it is. The sand in this game follows the same rule.', source: 'H. Katsuragi and D. J. Durian, Unified force law for granular impact cratering', url: 'https://arxiv.org/abs/cond-mat/0703072' },
});
add('mechanisms', 'spikes', 'Spikes', 'caltrops', [['Cost', '3 credits a square metre'], ['Fit on', 'Posts, logs, decks, walls and stones'], ['Hurt', 'More, the faster they hit']], {
  what: 'Iron points on any side of a part. They go with it wherever it falls or swings.',
  how: ['Raiders see spikes that stand still. They go round them, or hack the part to pieces when it shuts the only way in. If they can do neither, they pick their way over after a while and get one wound each.', 'Speed does the damage. One who is hit by a falling deck with spikes under it can die at once.', 'The example is a deck so thin that it would only knock a footman over. With spikes underneath it kills. Take them off and test it again to see the difference.', 'They make a part no heavier, so the ropes hold as before.'],
  steps: ['Build the part that falls or swings, and test it once without spikes.', 'Under Tools choose Spikes and [click|tap] the side that will hit the raider. Pick it again to take them off.', 'You can also select a part and pick its sides by name. That is the easy way to reach the bottom of a deck.', 'Test again. The report says who was driven onto the spikes.'],
  good: ['Under a falling deck', 'On the front of a swinging log', 'Making a light load do the work of a heavy one'],
  bad: ['Putting them on the wrong side. Points that look away do nothing', 'Expecting a spiked log on the ground to wound anyone who can walk round it', 'Round stones and parts on rails. They hold no spikes'], also: ['plank', 'beam', 'trip', 'hinge', 'caltrops'],
  uses: { label: 'Works again and again', note: 'The points stay on the part for as long as it is whole. When it breaks, each half keeps its own.', own: 'Your people step round standing spikes, but a falling part drives them into anyone.', safe: false },
  know: { text: 'At Alesia in 52 BC Caesar’s men sank stakes a foot long in the ground in front of their lines, with iron hooks fixed to them. The soldiers called them spurs.', source: 'Caesar, Gallic War, Perseus Digital Library', url: 'https://cts.perseids.org/read/latinLit/phi0448/phi001/perseus-eng2/7.71-7.80' },
});
function animalReset(kind: 'dog' | 'bear') {
  const cost = hardwareCost({ kind });
  return `Each released ${kind} costs ${FEED[kind]} to feed if it survives or runs off, or ${cost} to replace if it dies. Pay in credits in Survival and food in the Long Siege. Animals left in the pen cost nothing.`;
}
gear('bear', 'Bear', 'troll', [...Object.entries(combatStats('bear')), ['Works', 'Until it falls or runs off']], {
  what: 'A brown bear in a pen. Slow, heavy and on nobody’s side.',
  how: ['It stays in its pen until something opens or breaks it. Then it goes for the nearest person it can reach.', 'When nobody is near it runs away. So do not open the pen too early.', 'It goes for your people as gladly as for theirs.'],
  steps: ['Open Plans and choose Bear pen, or open the example above. It comes with walls, a gate and a trip line.', 'Turn the gate toward the raiders and put the line where they will walk.', 'To build your own, look for Wild animals under Mechanisms. Close the pen on every side with posts and use a Rail gate as the door.', 'Run a Cord from the trigger to the gate and test with a squad.'],
  good: ['A squad that has just come through a gap', 'A yard where your own people stay on the walls', 'Buying time when the wall is down'],
  bad: ['Guards beside the gate', 'A pen of thin posts with a gap in it', 'Letting it out when nobody is near. It runs away'], also: ['dog', 'slide', 'trip', 'zombear'],
  uses: { label: spent, note: animalReset('bear'), own: 'It attacks your people too.', safe: false },
  know: { text: 'Bears have lived at Český Krumlov castle in Bohemia since the 16th century. The first written record of them in the moat, four of them, is from 1707, and there are bears in it today.', source: 'Amusing Planet, The Bear Moat of Český Krumlov Castle', url: 'https://www.amusingplanet.com/2017/02/the-bear-moat-of-cesky-krumlov-castle.html' },
});
gear('dog', 'War dogs', 'warg', [...Object.entries(combatStats('dog')), ['Works', 'Until it falls or runs off']], {
  what: 'A fast, lightly built hound in a pen. One dog is a gamble. Two or more are a pack.',
  how: ['A dog stays in its pen until something opens it or breaks it. Alone, it goes for the nearest person it can reach, on either side, and runs away when nobody is near.', 'Two or more loose dogs close together hunt as a pack. They go for beasts first and spare your people.', 'Four dogs can get the better of a troll, and about half the time of a siege giant. Expect to lose some of them.'],
  steps: ['Open Plans and choose War dog kennel for three dogs, or War dog pen for one. Both come with a gate and a tripwire.', 'Point the gate toward the raiders, with the tripwire where they will walk.', 'To build your own, open the Trap designer and look under Wild animals. Close the pen on every side.'],
  good: ['Wargs, trolls and siege giants', 'A crowd that has just come through a gap', 'Two dogs or more, let out together'],
  bad: ['A single dog near your own people', 'A pen with a gap in it', 'Keeping dogs apart, so they never form a pack'], also: ['bear', 'slide', 'warg', 'troll', 'siegeGiant'],
  uses: { label: spent, note: animalReset('dog'), own: 'A lone dog bites either side. A pack leaves your people alone.', safe: false },
  know: { text: 'War dogs are first recorded around 600 BC, when Alyattes of Lydia sent them against the Cimmerians. They killed some of the invaders and drove others away.', source: 'Wikipedia, Dogs in warfare', url: 'https://en.wikipedia.org/wiki/Dogs_in_warfare' },
});

// ---- your people ----
unit('longbow', [['High volleys', 'From 14 m']], {
  what: 'Longbowmen come in pairs and loose together, sending a rain of arrows over walls and into the ranks behind them.',
  how: ['They aim for groups. Falling arrows scatter and do poorly against plate, but near misses shake the line and can startle horses.', 'Inside 14 m they aim straight at anyone in view. They can still lob arrows over a low wall if there is room for the shot.'],
  steps: ['Place a pair side by side under open sky. Turn to change their facing or drag to place a row of pairs. Each soldier needs a defender slot and can move independently.', 'Use Focus [({order1})|] to pick a target. Hold fire [({order8})|] saves arrows until you give the order to shoot again.'],
  good: ['Crowded approaches', 'Raiders behind a wall', 'Light cavalry'],
  bad: ['Stone vaults and roofs', 'Plate armour', 'A fight at close quarters'], also: ['archer', 'shield', 'arch'],
  know: { text: 'More than a hundred longbows and thousands of arrows survived in the wreck of the Mary Rose, an English warship that sank in 1545.', source: 'Mary Rose Museum', url: 'https://maryrose.org/meet-the-crew/the-archer-royal' },
});
unit('archer', [], {
  what: 'Your long arm. Archers pick their own targets. They aim ahead of the ones that move, but they have to guess how fast.',
  how: ['They need to see what they shoot at. They target climbers, axemen, ladder carriers and engine crews. They save captains for last. About 8% of arrow hits find a gap in plate.', 'From a deck they see more, shoot farther and can drop arrows over a shield. Rain shortens their range.', 'They shoot about once every three seconds. A row of archers alone will not stop a crowd, so slow it down for them.'],
  steps: ['Pick Archer and point at the ground, a deck or the top of a wall.', 'Give them something solid in front, chest high or more, with room to stand behind it. They hide there between shots.', 'Select an archer or an engine, on either side, to see how far they shoot. The color fades where they miss more often.', 'Use Hold fire [({order8})|] to save arrows and bolts. Choose Resume fire when the enemy gets close.', 'Use Focus [({order1})|] to choose a target and Fire arrows [({order4})|] against oil and wooden engines.'],
  good: ['Anyone slowed down by a trap', 'Engine crews, who have no cover', 'Climbers on a ladder'],
  bad: ['Shield bearers coming straight at them', 'Bowmen', 'Anyone who reaches them'], also: ['plank', 'caltrops', 'shield'],
  know: { text: 'On Henry VIII’s ship the Mary Rose, divers found an archer with a twisted spine and worn finger bones. Boys began to train with the longbow at about seven, and it shaped their bodies.', source: 'Mary Rose Museum', url: 'https://maryrose.org/meet-the-crew/the-archer-royal' },
});
unit('guard', [], {
  what: 'Your strong arm. A guard holds one spot and fights whoever comes to it.',
  how: ['Guards carry a shield that stops arrows from the front. They push ladders off the wall, tip rock piles and work your engines without being told.', 'A guard standing in the ring at the bell stops raiders from taking it, for as long as he stands.'],
  steps: ['Pick Guard and place him where somebody has to hold: a gate, a gap, the top of a wall.', 'Keep one near the bell.', 'In the siege, Sally out [({order3})|] sends guards to wreck an engine. Fall back [({order2})|] brings everyone to the bell.'],
  good: ['Gaps one or two people wide', 'Walls where ladders will come', 'Working a ballista or mangonel'],
  bad: ['Being outnumbered in the open', 'Axemen, whose blows are heavy', 'Falling stones'], also: ['ladder', 'rocks', 'gate'],
  know: { text: 'Real garrisons were small. Harlech Castle in Wales began with 36 people, ten of them crossbowmen. In 1294 and 1295 it still held out through a long siege.', source: 'World History Encyclopedia', url: 'https://www.worldhistory.org/Harlech_Castle/' },
});
unit('mason', [['Ties a joint in', sec(REPAIR / HZ)]], {
  what: 'The one who keeps the wall up. A mason braces what is being hit, fills gaps with what has fallen, ties broken joints and puts out fires.',
  how: ['Masons look for work by themselves. What is being hit gets a prop first, and then holds half again as much. Repairs come after that.', 'When a piece has fallen and raiders can come through, a mason drags timber or stone from nearby into the gap. Axes and many hands still get it out again.', 'In Survival, every mason who lived through the wave takes a tenth off the price of rebuilding what fell, up to three of them.', 'They are careful people. They leave when a raider comes near and return when it is quiet.'],
  steps: ['Pick Mason and place him behind the wall, near the part that will be hit.', 'Leave him a clear path along the back.', 'One mason can also work a ballista or a mangonel if no guard is free.'],
  good: ['Long sieges', 'Wooden castles, where fire is coming', 'Walls that an engine or an axe keeps working on'],
  bad: ['Raiders inside the wall', 'A gap with a crowd already coming through it'], also: ['rope', 'post', 'catapult'],
  know: { text: 'Building a castle took an army. In 1296 the men in charge of Beaumaris in Wales wrote that they needed 400 masons, 200 quarrymen and 2,000 labourers to go on.', source: 'Castles of Wales, the letter of 1296', url: 'https://castlewales.com/beau3.html' },
});

unit('crossbow', [], {
  what: 'A soldier with a heavy bow on a wooden stock and a tall shield that stands by itself. One shot does the work of three arrows.',
  how: ['The bolt goes straight through a shield and hits three times as hard as an arrow. One is enough for a footman, two for a captain or a shield bearer.', 'Then he kneels behind his shield and winds the string back with a crank. That takes about three times as long as an archer needs.', 'The shield stops nearly every arrow from straight ahead. It does nothing against arrows from the side, against blades, or while he walks with it on his back.'],
  steps: ['In Survival, hold wave 10. In The Long Siege, research Better arrows and then Crossbows.', 'Set them high on a deck or behind a wall, with a clear view of the road.', 'Use Focus on a shield bearer or a captain.'],
  good: ['Shield bearers and captains', 'Crews hiding behind a ram', 'Bowmen straight ahead of him'], bad: ['A fast rush of many footmen', 'Arrows from the side', 'Rain, which shortens every bow', 'Being caught up close'], also: ['archer', 'shield', 'captain'],
  know: { text: 'In 1139 a council of the Church in Rome forbade the “murderous art” of crossbowmen and archers against other Christians. Armies went on hiring them all the same.', source: 'Papal Encyclicals Online, Second Lateran Council, canon 29', url: 'https://www.papalencyclicals.net/councils/ecum10.htm' },
});
unit('knight', [['Plate armour', 'Stops most arrows and all thrown knives']], {
  what: 'Plate armour, a long sword and years of practice.',
  how: ['A knight takes far more hits than a guard and strikes harder. One can hold a gap that would need three guards.', 'Most arrows and all thrown knives glance off the plate, so enemy bowmen look for someone else to shoot at. Crossbow and ballista bolts, axes, stones and fire still get through.', 'When an enemy parries the sword at close range, the knight can follow with a kick that knocks them down.', 'Like a guard they can sally out, push ladders off the wall and work an engine.'],
  steps: ['In Survival, hold wave 5. In The Long Siege, research Padded coats and then Knights.', 'Stand them in the gap you could not close.', 'Keep a healer within reach, since a new knight is very dear.'],
  good: ['The last gap before the bell', 'Meeting axemen at the foot of the wall'], bad: ['Boulders, which do not care about armour', 'Being surrounded far from help'], also: ['guard', 'healer', 'captain'],
  know: { text: 'William Marshal made his name in tournaments, where a beaten knight had to buy himself free. As an old man he reckoned he had beaten about 500 knights. He went on to govern England for a boy king.', source: 'World History Encyclopedia', url: 'https://www.worldhistory.org/Sir_William_Marshal/' },
});
unit('pikeman', [], {
  what: 'A soldier with a pike almost four metres long. Two ranks of them can stop a charge.',
  how: ['Pikemen plant their feet and turn to whatever comes straight at them. Horses, wargs and anything that runs at the points gets hurt the most.', 'A pike is slow to turn. From the side, or right up close, it is only a long stick.'],
  steps: ['In Survival, hold wave 6. In The Long Siege, research Pike drill.', 'Set two or three side by side across a gate or a gap, and a second rank just behind them.', 'In a siege, select several and press Pike wall. They form two ranks and hold them. Press Group to give them a number, so you can call them back at once.', 'Put a guard on each flank.'],
  good: ['A straight lane with walls on both sides', 'Horses, wargs, trolls and the Dornak'], bad: ['Bowmen, who never come within reach', 'Anyone who gets round the side', 'Boulders'], also: ['guard', 'warg', 'mountedArcher'],
  know: { text: 'In 1391 the lord of Milan ordered that a pike must be at least ten feet long. Pikes went on growing after that.', source: 'Wikipedia, Pike (weapon)', url: 'https://en.wikipedia.org/wiki/Pike_(weapon)' },
});
unit('griffinKnight', [['Flies to', 'Raiders, or wherever you send them']], {
  what: 'An elf knight on a griffin, with a spear as long as a pike. They land on raiders, knock them flat and spear them where they lie.',
  how: ['Without orders they go after raiders by themselves. The griffin drops on the thickest crowd with its whole weight. Raiders underneath are hurt. Everyone within three steps is thrown back and lies stunned for three seconds. It needs ten seconds before it can stun again.', 'Then they ride round and spear those who are down, whoever knocked them over. That kills most raiders at one thrust. Against somebody on his feet the same spear does much less.', 'During a battle, select the knight and then [right click|tap] the ground or a deck, or a raider to attack that one. They fly there, and you can send them on in mid flight. Sent to the ground they hunt around that place. Sent to a deck they stay on it.', 'When nobody is left to go for they fly back to their post. If there are only raiders too heavy to knock down, they look for a tower or a high deck that has been lost, and hold it.', 'The griffin and its rider are two bodies. If the griffin falls, the knight fights on foot. If the knight falls, the griffin lands and leaves the fight.'],
  steps: ['In Survival, hold wave 9. In The Long Siege, research High eyrie.', 'Place them in the open, where the wings have room.', 'Leave clear deck on top of your towers. They will not land on your own people, or on a giant.'],
  good: ['Breaking up a crowd of raiders', 'Finishing raiders who are down', 'Towers that are cut off'], bad: ['Bowmen, while they are coming in to land', 'More raiders than it can land on at once', 'Giants and golems, which are too heavy to land on'], also: ['platform', 'knight', 'griffin'],
  know: { text: 'Greek and Roman writers believed that griffins lived in Central Asia, where they guarded gold. One-eyed people on horses were said to come and steal it.', source: 'Wikipedia, Griffin', url: 'https://en.wikipedia.org/wiki/Griffin' },
});
unit('vanguard', [['Cable reach', '14 m'], ['Steam', '100 points'], ['Refill', '8 per second'], ['Hunts', 'Trolls, giants, golems, Pit Lords, Dornaks, zombie bears, wyverns on the ground']], {
  what: 'A dwarf in heavy plate with two axes and a steam engine on his back. The bigger the enemy, the better he likes it.',
  how: ['Left to himself, he looks for a safe deck or wall above the fighting. A tall post beside the road gives him a way to swing behind a giant. He saves steam to get back up after the blow and waits there until he can make another run.', 'He needs a clear way to the shoulders, within 14 metres. From above he can dive straight at them. On the ground he fires both cables, skids up to the giant, leaps and brings both axes down with his whole weight. That is as hard as a small boulder. It can take an arm or a leg off a troll, and two such blows on the same limb take it off a golem.', 'More often than not he goes for the neck of a troll, a siege giant or a golem. He swings past its shoulder or runs round it first. Once behind it he fires into its back, climbs to the neck and hacks with one axe and then the other. If it turns to face him he has to break off. The giant cannot walk or strike while he hangs there. It reaches back over its shoulders for him, stoops and rears up. Every time it rears it may throw him off, about one time in five, and half as often once it has lost an arm. A troll loses its head after 6 blows, a siege giant after 8 and a golem after 12. A cut neck stays cut, so the next vanguard goes on where the last one was thrown off.', 'On a Dornak he goes for the bowmen first. The cables take him up its side to the rail of the platform. He hooks both axes over it, climbs across and fights them up there. About half the blows that land knock a bowman over the rail. They defend themselves with their knives, one may kick him off as he climbs in, and every few seconds the Dornak rears up and may shake him off, about one time in four. When nobody is left on its back, the Dornak walks home. He goes for its body once no bowmen are left up there, or while another vanguard is among them.', 'The Infernal Host has two giants for him. On a Pit Lord he goes for the neck, which takes 8 blows. On an Infernal Golem he strikes the belfry, and when it breaks the Imps in it tumble out. If a Chain Fiend hooks him, he cuts the chain about half the time.', 'He kicks off, turns over backwards and lands clear of it, if he can behind its back. Select him to see his steam. He can fire again as long as he has enough. Each pull costs 6 points plus 3 per metre. After a second and a half without a pull, the boiler recovers 8 points a second. If he has nowhere to climb, he keeps clear of the big ones while the boiler fills.', 'Two free vanguards can hunt together. One pulls the face down while the other goes round the back. With three, one on each flank pins a wrist while the third takes the neck. Each partner holding tight multiplies the odds of staying on by 1.8. A giant can still swat the attacker or throw him off. A broken line loses its pull at once.', 'A siege giant fights the cables. Until somebody goes for its neck, it wrenches at them every three seconds. It tears loose about one time in four from one cable and one time in six from two. If it throws the dwarf off its neck, every cable comes loose. Each partner then has an even chance of being pulled off his feet. He flies in along his own cable and lands close to the giant.', 'Against a standing golem, one or two pin the ankles and another circles it on a cable. Leave room for a full turn on level ground. The loop can break a stone leg and bring it crashing down, but it can slip free or fight on from the ground.', 'During a battle, select him and press a wall or a tower. Where there are no stairs he hooks on to the edge, from up to 17 metres away, and the winches take him up the wall. From up there he jumps at giants, and he comes back by himself.', 'His cables are for getting about as well. Give him a long move past gates, posts or trees. He aims high, lets go and can fire again in midair. To turn during a swing, [right click|tap] a new spot on the ground. He needs steam, another high anchor and room to land. Otherwise he lands first and follows the new order from there. In open country he hooks the ground, skids and runs on. He goes up and down walls that way too when the stairs are a long way round. If a breast wall is in the way he climbs on to it and ropes down from its outer edge. Sent to the far side of a wall with no way through, he goes up on it and down again, one wall after another. He walks when raiders are close by or something is in the way.'],
  steps: ['In Survival, hold wave 11. In The Long Siege, research Knights and then Steam cable gear.', 'Place him on a deck beside the road. Set a tall post a few metres farther out and leave room to land on the far side.', 'For a team attack, space two or three vanguards along the same approach. Leave them free to move. They choose their own jobs.', 'Keep him for the big ones. Leave crowds to the guards.'],
  good: ['Golems, one limb after another, or the whole head', 'The necks of trolls and siege giants', 'The neck of a Pit Lord', 'The belfry of an Infernal Golem', 'The bowmen on the back of a Dornak', 'Posts that no stairs lead to'], bad: ['Crowds of small raiders, while the boiler fills', 'Bowmen, when he stands on the ground', 'Roofs and trees between him and the giant'], also: ['golem', 'troll', 'siegeGiant', 'knight'],
  know: { text: 'Steam has moved things for a long time. Hero of Alexandria described a hollow ball that spun round on two jets of steam almost 2,000 years ago. It did no work at all.', source: 'Wikipedia, Aeolipile', url: 'https://en.wikipedia.org/wiki/Aeolipile' },
});
unit('demolitionist', [['Cable reach', '9 m'], ['Fuse', '3 s'], ['Blast', '3.8 m wide each way'], ['Barrels', 'One each wave']], {
  what: 'The vanguard’s cousin. He has left his axes at home and brought a barrel of black powder.',
  how: ['He climbs out of reach of foot soldiers when he can. He keeps the barrel until you give the order.', 'Select him during a battle and [right click|tap] a raider, a giant or a siege engine. He runs to within reach, fires his two cables and lets them pull him in. He lands beside it, sets the barrel down with the fuse burning, turns round, hooks his cables into the ground or a wall and is dragged clear. Three seconds after he let go of it the barrel goes up.', 'On longer ways he travels by cable with the barrel in his arms. Like the vanguard, he can turn during a swing if you [right click|tap] a new spot near another high anchor. Select him to see his steam. Each pull costs 6 points plus 3 per metre. He keeps enough for his escape before he lights the fuse.', 'Place barrel [({keg})|] sends him to any spot you click, with no enemy there: open ground in the raiders’ way, or the foot of a wall. The dashed ring shows how far the blast reaches. Right click or Esc calls it off.', 'He waits until you pick a target. If he is close to something worth a barrel he does not decide for you.', 'Beside it hardly anything small survives. A catapult, a ram or a siege tower is wrecked, a stone siege tower is badly cracked, a troll goes down or nearly so, and a golem may lose a leg. The blast does not care whose side anybody is on. Your own people and your own walls are hurt as well.', 'A troll, a siege giant or a golem that sees the barrel in time goes up to it. The troll kicks it, the golem knocks it away with its fist, and the siege giant picks it up and throws it, all of them toward your castle. A Pit Lord strikes it away with his axe and an Infernal Golem with its fist. That happens about half the time when the barrel lies before its eyes, and seldom when it lies behind its back.', 'An arrow only wounds him. Fire is another matter: while he carries the barrel, any burn sets it off where he stands.', 'Without his barrel he fights with a hand axe, and not very well. He gets a new barrel when the next wave comes.'],
  steps: ['In Survival, hold wave 12. In The Long Siege, research Steam cable gear and then Black powder.', 'Place him where he has a clear way to the road the raiders take.', 'Send him while the target is still well away from your walls, so that a barrel that is thrown back falls short.', 'Go for a giant from behind, or while it is busy with somebody else.'],
  good: ['Rams, catapults and siege towers', 'A crowd that has bunched up', 'Trolls and siege giants that look the other way'], bad: ['Fire arrows and torches', 'Giants that see the barrel in time', 'Your own people standing too close'], also: ['vanguard', 'siegeGiant', 'powderGoblin', 'ram'],
  know: { text: 'A petard was a small bomb of black powder that was fixed to a gate to blow it in. The saying “hoist with his own petard” is about the engineer who was too slow to get away from it.', source: 'Wikipedia, Petard', url: 'https://en.wikipedia.org/wiki/Petard' },
});
unit('mountainMage', [['Throws', '18 m'], ['Rock', '30 kg'], ['Strength', '100 points'], ['Comes back', '7 per second'], ['New rocks', 'From natural ground or a rock pile']], {
  what: 'A dwarf who listens to the mountain. He breaks rocks out of the ground, punches or kicks them at raiders, and stops a catapult’s stone in the air.',
  how: ['Left to himself, he throws at whoever comes within 18 metres. The ground cracks, a rock jumps out of it and he sends it off with his fist. It knocks most raiders flat. A troll or a giant only feels a knock.', 'When a stone from an engine comes his way he drops what he is doing, brings it to a stop before him, holds it for a moment and hurls it back at whoever sent it. The heavy stone of a trebuchet takes two mages standing close together. One alone pushes it aside.', 'He also throws what lies about. A fallen stone within 5 metres of him rises out of the rubble and flies at whoever is coming. The heavier it is, the more strength it takes and the more people it knocks about where it bursts. Up to 340 kilos he can do alone. For anything from 200 kilos up a second mage nearby lends a hand, and then it flies further and harder. A whole block of a wall takes two. He never pulls out a whole stone that is still part of a wall, but a broken piece at its open end or loose on top is his to throw.', 'When a siege giant throws a handful of broken stone at people near him, he stops the pieces in the air and lets them down.', 'Small stones of up to 30 kilos he throws two or three at a time.', 'Every move takes strength, and a heavy stone takes more than a light one. A rock out of the ground takes 18. To stop a stone in the air takes 1 for every 5 kilos: 24 for a catapult’s stone of 120 kilos. To push it aside takes half as much. Every piece of a handful counts by itself, so ten of 25 kilos take ten times as much as one. If he has too little left he stops as many as he can and lets the rest through. To raise and throw a fallen stone takes 17 at 100 kilos and 46 at 340. Two mages share the cost. It returns once he has rested for a second and a half. Select him to see how much is left. While an engine or a siege giant of theirs can still throw, he keeps some back for it.', 'New rocks come only out of natural ground. On a stone wall or a paved court he can still stop stones and throw what has fallen near him, but for rocks of his own he needs a rock pile within 2.8 metres. Each one he takes is gone from the pile.', 'On a wooden deck he can do nothing at all.'],
  steps: ['In Survival, hold wave 13. In The Long Siege, research Steam cable gear and then Song of the deep stone.', 'Place him on open ground behind your front line. On top of a stone wall, set a rock pile beside him.', 'Set two of them side by side where trebuchets are coming.', 'Put guards in front of him. Up close he has only his fists.'],
  good: ['Catapults, whose own stones come back to them', 'Small groups of raiders in the open', 'Keeping stones off one part of the wall', 'Broken stone from a siege giant', 'A yard full of rubble'], bad: ['Arrows and bolts, which are too small and quick for him to stop', 'A rush of four or more', 'Several engines at once, which wear him out', 'Stone walls without a rock pile beside him', 'Wooden platforms'], also: ['catapult', 'trebuchet', 'siegeGiant', 'guard'],
  know: { text: 'People do throw stones as heavy as a grown man. At a Swiss festival the strongest compete with the Unspunnen stone, which weighs 83.5 kilos. The best throws go about four metres.', source: 'Wikipedia, Steinstossen', url: 'https://en.wikipedia.org/wiki/Steinstossen' },
});
unit('villager', [], {
  what: 'The people you are doing this for. They farm, saw, cut stone, think and heal.',
  how: [
    'Villagers choose jobs as supplies and needs change. With practice they gain up to three ranks in a trade, each worth 4% more work. Their traits give each of them a small advantage.',
    'When raiders get inside, villagers take cover. If the bell is threatened, one or two healthy volunteers try to defend it. Between attacks, neighbours can help the badly wounded to safety and give first aid.',
    'Spare hands mend damaged structures between raids at the normal price, keeping wood and stone in reserve. A skilled refugee can join after a raid if you have a spare bed and 8 food beyond your reserve.',
  ],
  steps: [
    'Open Village at the population count. Pick a villager to see their history and skills. Prefer gives first pick when work is available. Never rules a job out. Reset to Auto clears personal orders.',
    'Use the plus and minus on any workplace to set its limit. Under Work area, drag or mark two corners to keep jobs inside a part of the yard.',
    'Under Orders, choose Shelter to call everyone in or Rally to post volunteers at the bell. Choose Auto to stand them down. Set repairs to Manual or refugees to Ask if you want to decide each time.',
    'Select a soldier and choose Back to village work to return them to their old trade.',
  ],
  good: ['Everything that pays for your defence'], bad: ['Hiring too many soldiers. Then nobody is left in the fields', 'A wall with a hole in it, since work stops each time someone gets in'], also: ['house', 'farm', 'torch'],
  know: { text: 'After the Black Death workers were scarce and asked for better pay. In 1351 an English law fixed their wages and ordered stocks built in every town for those who refused. Wages rose anyway.', source: 'Statute of Labourers, Fordham University', url: 'https://sourcebooks.web.fordham.edu/seth/statute-labourers.asp' },
});

// ---- raiders ----
raider('imp', [['Army', 'Infernal Host']], {
  what: RAIDERS.imp.line,
  how: ['Look for the domed brow and the pick. An Imp can bring down a timber support under a much larger fighter.', 'A Golem can throw an Imp right onto a platform.', 'At a moat Imps fetch brushwood and run with the bundles over their heads. Each bundle counts as much as a man’s.'],
  steps: ['It races for a gap.', 'If posts bar the way it sets to work with its pick.'],
  good: ['Thin timber posts', 'Platforms without a guard'],
  bad: ['An archer with a clear shot', 'A guard at the landing', 'Caltrops across the gap'], also: ['post', 'infernalGolem', 'caltrops'],
  know: { text: 'The Imp tucks its knees up like the little crouching demon in this Japanese carving. It has one ear free to listen for the bell.', source: 'The Met, Netsuke of Ōni on Vadra', url: 'https://www.metmuseum.org/art/collection/search/59634' },
});
raider('hellhound', [['Army', 'Infernal Host']], {
  what: RAIDERS.hellhound.line,
  how: ['The loose chain trails behind the hound. The moment it sits, look for the fighter in its path.', 'Leave room for a second rank to hit it when it lands.', 'It leaps over a single row of moat as a warg does. Two rows side by side are too wide for it.'],
  steps: ['It closes the distance on foot.', 'It sits, springs forward and bites.'],
  good: ['A lone archer on open ground', 'A gap straight through to the back rank'],
  bad: ['A guard in front', 'A pikeman in the second rank', 'A snare on the approach'], also: ['snare', 'pikeman', 'chainFiend'],
  know: { text: 'A Saxon hunting collar with gold letters gave the hound its collar. Look for the gap where the master’s name once was.', source: 'The Met, Collar for a Hunting Dog', url: 'https://www.metmuseum.org/art/collection/search/23194' },
});
raider('cinderborn', [['Army', 'Infernal Host'], ['Fuse', sec(INFERNAL_MELEE.cinderborn.ticks / HZ)]], {
  what: RAIDERS.cinderborn.line,
  how: ['One Cinderborn gets one blast. Spread the line so it cannot strike several fighters at once.', 'Keep a second wall well back from the first.', 'Fire lights its fuse. A fire arrow or a burning post can set it off long before it gets to your people.'],
  steps: ['The Cinderborn runs up to a crowd or a barrier.', 'The fuse catches. The blast hits hardest near the middle.'],
  good: ['Guards packed together at a gate', 'A single thin wall'],
  bad: ['Archers on a clear approach', 'A crossbow covering the gate'], also: ['powderGoblin', 'guard', 'crossbow'],
  know: { text: 'The holes in an incense burner let fragrant smoke out. They gave the Cinderborn its little vents for the fire inside.', source: 'The Met, Incense Burner', url: 'https://www.metmuseum.org/art/collection/search/452378' },
});
raider('chainFiend', [['Army', 'Infernal Host'], ['Hook range', m(HOOK.range)], ['Windup', sec(HOOK.ticks / HZ)]], {
  what: RAIDERS.chainFiend.line,
  how: ['The hook needs a clear line. Archers in the open are favourite targets.', 'Watch where the chain ends. A waiting Hellhound can pounce on the fighter it pulls out of line.', 'About half the time a dwarven vanguard on the hook cuts himself loose with his axe. The Fiend then needs twice as long before it can throw again.'],
  steps: ['The Fiend plants its heels and throws the hook.', 'The chain pulls the victim towards the Fiend.'],
  good: ['A guard holding a narrow gap', 'A lone archer within reach'],
  bad: ['Archers and crossbows beyond the hook’s reach', 'A solid wall between the Fiend and its prey', 'A dwarven vanguard, who can cut the chain'], also: ['hellhound', 'archer', 'crossbow', 'vanguard'],
  know: { text: 'The hanging chains in Maxence Burgel’s executioner study suggested a jailer who could throw a hook and haul a prisoner in.', source: 'Maxence Burgel, Hell executioner', url: 'https://www.artstation.com/artwork/balBXo' },
});
raider('gargoyle', [['Army', 'Infernal Host']], {
  what: RAIDERS.gargoyle.line,
  how: ['It comes in over walls and ground traps. Watch the sky above your bowmen.', 'Cover the place they stand and leave another shooter with a clear view of the approach.'],
  steps: ['It looks for an exposed target from above.', 'It folds into a dive and strikes.'],
  good: ['Open archery decks', 'Caltrops laid across the ground below'],
  bad: ['A crossbow with a clear shot', 'A roof over the deck'], also: ['plank', 'archer', 'crossbow'],
  know: { text: 'A carved grotesque in the Met collection helped shape the Gargoyle’s face. Imagine looking up at a stone head and seeing it move.', source: 'The Met, Head of a Grotesque', url: 'https://www.metmuseum.org/art/collection/search/463614' },
});
raider('succubus', [['Army', 'Infernal Host'], ['Call range', m(CALL.range)], ['Spell', sec(CALL.spell / HZ)]], {
  what: RAIDERS.succubus.line,
  how: ['A single fighter answers the call. On open ground they can leave a hole in the line.', 'Break the line of sight or cover that fighter with another.', 'Dwarves are stubborn. The call holds them for half as long.'],
  steps: ['The Succubus gives a false salute.', 'The chosen fighter stops attacking and turns to her.'],
  good: ['A lone guard at the gate', 'A shooter nobody else can cover'],
  bad: ['Archers firing from beyond her call', 'Longbowmen far back in the yard'], also: ['guard', 'longbow', 'chainFiend'],
  know: { text: 'The siren in the Met collection suggested how a creature could draw someone into danger with a gesture.', source: 'The Met, Siren', url: 'https://www.metmuseum.org/art/collection/search/210103' },
});
raider('hellsmith', [['Army', 'Infernal Host']], {
  what: RAIDERS.hellsmith.line,
  how: ['Look for the hammer beside an Infernal Golem. The smith can mend a damaged belfry while it still stands.', 'Once the belfry breaks, the smith cannot put the riders back.', 'Fire does a smith no harm. Use bolts, blades and stones instead.'],
  steps: ['The Hellsmith checks for a damaged carriage nearby.', 'Away from repairs the hammer turns on your defences.'],
  good: ['A Golem under fire', 'An unguarded wall', 'Burning oil and pitch'],
  bad: ['Archers picking off the smith first', 'A crossbow firing down the lane'], also: ['infernalGolem', 'archer', 'stone'],
  know: { text: 'Armourers shaped metal with hammers small enough to work a tight curve. A surviving armourer’s hammer inspired the Hellsmith’s tool.', source: 'The Met, Armorer’s Hammer', url: 'https://www.metmuseum.org/art/collection/search/35893' },
});
raider('infernalGolem', [['Army', 'Infernal Host'], ['Carries', `${INFERNAL_RIDERS} Imps`], ['Throw', `${BELFRY.min} to ${m(BELFRY.max)}`], ['Belfry', `${BELFRY.hp} HP`]], {
  what: RAIDERS.infernalGolem.line,
  how: ['Watch the carriage on its back. Each rider is a real Imp that fights where it lands.', 'Hits high on the Golem can break the carriage. The remaining Imps spill out beside it.', 'Flames do nothing to the Golem itself, but they eat at the wooden belfry.', 'A dwarven vanguard leaps straight at the belfry. Two good blows break it. To bring down the Golem afterwards takes more than one dwarf.', 'If the Golem sees a demolitionist’s barrel in time, it knocks it back with its fist. It leaves the barrel alone while it reaches for an Imp.', 'In a moat it does not drown. It climbs back onto the bank it came from. Nobody should stand close when it falls.'],
  steps: ['It looks for an occupied platform and reaches back for a rider.', 'It hurls the Imp in an arc. A roof can catch the throw.', 'Its fists smash stone and set timber alight even after it runs out of riders.'],
  good: ['Open archery decks behind tall walls', 'A single layer of posts'],
  bad: ['A ballista or mangonel facing the approach', 'A covered platform', 'A guard beside the archers'], also: ['imp', 'hellsmith', 'ballista', 'vanguard'],
  know: { text: 'A howdah is a seat or carriage carried on the back of an animal. The Golem’s passengers get a much shorter ride.', source: 'Howdah', url: 'https://en.wikipedia.org/wiki/Howdah' },
});
raider('soulReaper', [['Army', 'Infernal Host'], ['Soul reach', m(SOULS.range)], ['Lantern', `${SOULS.max} souls`]], {
  what: RAIDERS.soulReaper.line,
  how: ['A death on either side can heal the nearest Reaper. Each soul restores up to one point of health.', 'Count the lit windows. Once the lantern fills, the Reaper gets no more healing.'],
  steps: ['A fighter falls within reach.', 'A window in the lantern lights up and the Reaper recovers.'],
  good: ['A crowd of fragile Imps', 'Guards already fighting at close quarters'],
  bad: ['Archers hitting the Reaper before the first death', 'A crossbow covering the approach'], also: ['imp', 'archer', 'crossbow'],
  know: { text: 'Martin Schongauer drew a hanging incense burner like a tiny Gothic building. Its arches inspired the windows of the soul lantern.', source: 'The Met, The Censer', url: 'https://www.metmuseum.org/art/collection/search/336167' },
});
raider('pitLord', [['Army', 'Infernal Host']], {
  what: RAIDERS.pitLord.line,
  how: ['The Pit Lord walks among the troops he rallies. He can fight in the ranks even when another demon commands the wave.', 'Watch for the royal seal on the ground where his axe comes down.', 'Fire does not hurt him. He walks through burning oil.', 'A dwarven vanguard climbs onto his neck and hacks at it from behind. Eight blows bring him down. Send two, because he shakes them off and one alone seldom lasts.', 'A bear or a pack of war dogs can bring him down too.', 'If he sees a demolitionist’s barrel in time, he knocks it back with his axe.', 'At a moat he carries two bundles’ worth of brushwood at once. If he falls in, he climbs back out. He can crush people when he falls.'],
  steps: ['He closes on a wall or a defender.', 'A heavy blow lands and leaves a scorched seal.'],
  good: ['A single guard in his way', 'A crowd of raiders to rally', 'Burning oil and pitch'],
  bad: ['Ballista bolts down the length of the approach', 'A mangonel firing while he is still far away', 'Two dwarven vanguards at his neck'], also: ['ballista', 'mangonel', 'soulReaper', 'vanguard'],
  know: { text: 'A French parade helmet inspired the Pit Lord’s crown. A helmet made for display could tell a crowd who was in charge from far away.', source: 'The Met, Parade Helmet', url: 'https://www.metmuseum.org/art/collection/search/26539' },
});
raider('zombie', [['Army', 'Zombie horde'], ['Morale', 'Never retreats']], {
  what: 'Watch where the crowd is thickest. That is where they heap up and climb.',
  how: ['Choose Zombie horde in Survival or The Long Siege. Every wave comes on foot, without ladders or engines.', 'No wall is too high if there are enough of them. A higher wall takes a bigger heap and more time.', 'Some lose their grip on the way up and take others down with them.'],
  steps: ['The first few throw themselves against the wall.', 'The rest pile on top, and the heap grows higher and wider.', 'Many climb at once, over backs and shoulders, and tumble into the yard.'],
  good: ['A crowd at the foot of the wall', 'An empty landing behind it'],
  bad: ['Hit the foot of the heap. Everyone above comes down with it', 'Build higher to win time', 'Leave a guard inside to catch the ones that get over'], also: ['rocks', 'archer', 'guard'],
  know: { text: 'The zombie has roots in Haitian folklore. Here in the bell yard the dead share a curious talent for climbing.', source: 'University of Arizona, Haitian Origins', url: 'https://experts.arizona.edu/en/publications/haitian-origins/' },
});
raider('zombear', [['Army', 'Zombie horde'], ['Climbs', 'Any wall'], ['Swims', 'Slowly'], ['Morale', 'Never retreats']], {
  what: 'A dead bear, much faster than the dead who walk. It hunts people and forgets the bell.',
  how: ['Zombie bears join the Zombie horde from wave four, a few at a time.', 'It runs at the nearest person it can get to, on the ground, on a wall or up a tower. People indoors are safe from it.', 'It only goes for the bell when there is nobody left to hunt.', 'A moat slows it down but does not stop it. It takes a bridge if one is close, and it can climb a wall straight out of the water.'],
  steps: ['It sinks its claws into the wall and goes straight up.', 'If its prey is up there it runs along the top. If not, it climbs down inside, head first.', 'It bites and swipes, and knocks people off their feet.'],
  good: ['A high wall with nobody behind it', 'Archers left alone on a tower'],
  bad: ['Shoot it on the open ground, because it has little health for its size', 'Strike it on the wall. It can lose its grip, and the fall hurts it', 'Keep guards or a knight beside your archers', 'Shoot it in the moat. It swims across, but only at a third of its speed, and it cannot bite anybody from the water'], also: ['zombie', 'guard', 'snare'],
  know: { text: 'Living bears climb too. American black bears go up trees to feed, to escape enemies and even to sleep through the winter.', source: 'Wikipedia, American black bear', url: 'https://en.wikipedia.org/wiki/American_black_bear' },
});
raider('orc', [['Army', 'Fantasy']], {
  what: 'A quick fighter with tusks and an axe. Human soldiers follow close behind.',
  how: ['Orcs join the footmen in the second Fantasy wave. If they find a way in, they take it.', 'An orc can kick a soldier off a wall. A shield braced toward the orc can stop the kick.', 'Close every path and they turn their axes on your timber.'],
  steps: ['Look for the crest on the helmet.', 'Watch the axe bite into the post.', 'Once a gap opens, the whole band can use it.'],
  good: ['A single row of posts', 'An isolated guard'],
  bad: ['Slow the front rank with caltrops', 'Cover the gap with archers'], also: ['footman', 'troll', 'caltrops'],
  know: { text: 'The Old English poem Beowulf lists creatures called orcneas in the same line as elves and giants.', source: 'Beowulf, line 112', url: 'https://faculty.gordonstate.edu/cperkowski/1501/Beowulf.pdf#page=20' },
});
raider('warg', [['Army', 'Fantasy'], ['Leap', 'Half a post']], {
  what: 'A long-legged pack hunter. Look for the dark mane bounding ahead of the orcs.',
  how: ['Wargs get to your wall before the footmen. They can leap a metre of stone, a moat one section wide, or spring at a defender.', 'A full wooden post stops them. Watch for a gap when a troll reaches the wall.', 'A war dog beats a warg about one time in four, a bear three times in four. The more life one has left, the better its chances.', 'Dogs do better together. Loose near each other they form a pack that hunts beasts first and spares your people. Two beat a warg about half the time, three about seven times in ten.'],
  steps: ['The warg runs up to the stones.', 'It tucks its paws under its belly.', 'It lands on the far side and keeps running.'],
  good: ['A low wall with room to land', 'Archers left alone in the open'],
  bad: ['Build higher than half a post', 'Dig the moat two sections wide', 'Keep a guard between the pack and the bell', 'Let out two war dogs or more'], also: ['post', 'orc', 'troll', 'dog'],
  know: { text: 'Wargs are creatures of fantasy. Their real cousins, grey wolves, share an ancestor with the dogs in our homes.', source: 'Animal Diversity Web, Canis lupus', url: 'https://www.animaldiversity.org/accounts/Canis_lupus/' },
});
raider('orcbow', [['Army', 'Fantasy']], {
  what: 'An orc with a bow. It hangs back and picks off your people who have no cover.',
  how: ['Orc archers join Fantasy in wave four.', 'Where your people must stand on what you built, it looks for anyone standing in the open: on a bare pile, a deck with nothing in front, or the ground.', 'Someone with solid cover in front shows only to shoot. Any timber or stone will do, and the bigger it is the fewer arrows find them.'],
  steps: ['It stops 7 to 17 metres away.', 'It shoots your archers first.', 'When the way to the bell is open it comes too.'],
  good: ['Archers on a bare pile of stones', 'A deck with no shields'],
  bad: ['Tall cover along the wall walk', 'Your own archers, who outshoot it from behind cover'], also: ['bowman', 'merlon', 'archer'],
  know: { text: 'Medieval crossbowmen and archers, above all at sieges, sheltered behind a pavise, a shield big enough to cover the whole body. They crouched behind it to reload.', source: 'Wikipedia, Pavise', url: 'https://en.wikipedia.org/wiki/Pavise' },
});
const standingHeight = (k: RaiderType) => { const { hh, r } = bodyShape(k); return m(2 * (hh + r)); };
raider('troll', [['Army', 'Fantasy'], ['Height', standingHeight('troll')]], {
  what: 'One sweep of the club can send several defenders flying. Knights take less damage and land closer.',
  how: ['Trolls join Fantasy in wave six.', 'A troll can smash thin posts in a single swing. Against a thick trunk, it may pull the ropes loose. It needs repeated blows to crack stone.', 'A pack of war dogs hunts a troll first, and it goes to the death. Two dogs win about one time in four, four win more often than not.', 'A troll who falls onto a rank of pikes knocks it open.'],
  steps: ['Watch the shoulders turn as the club comes up.', 'Each blow takes a big bite out of the post.', 'The troll steps through when the timber gives way.'],
  good: ['Timber walls without a second line', 'Defenders bunched together'],
  bad: ['Catch the troll in a snare', 'Use Focus while your archers have a clear shot', 'Let out a pack of four war dogs', 'A dwarven vanguard, who can take an arm or a leg off', 'A demolitionist’s barrel, set down behind its back so that it does not kick it away'], also: ['orc', 'snare', 'archer', 'dog'],
  know: { text: 'In Norwegian tales the first sunlight can turn a troll to stone. The trolls in this yard walk in broad daylight.', source: 'Visit Norway, Mythical Norway', url: 'https://www.visitnorway.com/typically-norwegian/mythical-norway/' },
});
raider('golem', [['Army', 'Fantasy'], ['Height', standingHeight('golem')]], {
  what: 'A guardian of moss and stone, woken by the war. It is slow, and very hard to stop.',
  how: ['A golem joins Fantasy in wave nine of Survival and wave eight of The Long Siege, and comes back every few waves after that.', 'It sweeps an arm through everyone in front of it and hits walls, gates and towers with the same blow.', 'Its carved runes burn bright before each attack. When it lifts both fists, the ground is about to jump.'],
  steps: ['The runes flare and both arms go up. Get your people away from its feet.', 'The slam knocks down everyone close by and shakes loose whatever is nearby and badly held.', 'Cracks spread as it takes damage. A hard enough hit makes it stagger, and the slam is lost.', 'About two solid hits from a siege engine on the same arm or leg, or one very heavy load, break it off. With one arm its reach is shorter and there is no slam. Without a leg it crashes down and drags itself on by its fists.'],
  good: ['Arrows and swords alone, which hardly mark it', 'Guards packed tightly behind a gate'],
  bad: ['Two dwarven vanguards. Every second blow on the same limb takes it off', 'Several mangonels and ballistas firing at it together', 'A heavy trap, such as a swinging log or a falling load, that catches an arm or a leg', 'Slowing it with two or three walls while the engines reload', 'Stone tied with mortar, which lasts longer than timber'], also: ['troll', 'mangonel', 'ballista', 'mortar'],
  know: { text: 'In Jewish folklore a golem is a figure of clay brought to life with sacred words. The word appears once in the Hebrew Bible, for something still unfinished.', source: 'Encyclopaedia Britannica, Golem', url: 'https://www.britannica.com/topic/golem-Jewish-folklore' },
});
raider('dornak', [['Army', 'Classic'], ['Platform rail', '2.94 m'], ['Carries', '3 bowmen']], {
  what: 'A huge, gentle plant eater, driven to war with a platform of bowmen on its back.',
  how: ['A Dornak joins Classic every third wave from wave nine in Survival and The Long Siege. From wave 24 they come in pairs.', 'It walks to the wall or gate the raiders want open and breaks it with head and tusks. Its riders shoot all the way.', 'Once it is through, it kneels and the riders climb down to fight on foot.', 'A moat does not stop it. If there is no dry way, it wades across slowly and the riders stay dry.', 'Arrows and bolts bounce off its brow, its shoulders, its spine and the platform. Its throat, belly and legs are softer.', 'It defends itself on every side: tusks in front, both forefeet on a crowd, and its tail behind.'],
  steps: ['It shifts its weight back and drops its head. The ram lands a moment later.', 'When it rears up on its hind legs, get away from its feet. The stomp throws down everyone close by. It also rears to shake off a vanguard who fights on its back.', 'Its tail curls to one side before it whips round.', 'Shoot the riders before it can let them down. When the last one falls the Dornak calms down and walks home, and counts as beaten.', 'Leave it alone then. If you hurt it badly on its way out, it charges whoever did it, once.', 'If it dies with riders aboard they jump clear. Keep your people away from the side it falls to.'],
  good: ['Timber walls with nothing behind them', 'Defenders standing right behind the gate', 'Archers who aim at its scales instead of its riders'],
  bad: ['Archers on high decks who can see its riders', 'Stones, ballista bolts and heavy traps', 'Fire', 'A second wall, which costs it time', 'Dwarven vanguards, who climb on to its back and throw the bowmen off'], also: ['bowman', 'archer', 'ballista', 'vanguard'],
  know: { text: 'Real armies feared being rammed by elephants. Some old Indian forts still have gates set with iron spikes to keep war elephants from pushing them in.', source: 'Wikipedia, War elephant', url: 'https://en.wikipedia.org/wiki/War_elephant' },
});
raider('footman', [], {
  what: 'The ordinary raider. He is quick, he has no special tool, and he wants the bell.',
  how: [`Footmen look for any way in and take it. A lone footman takes ${TUNE.capture} seconds to ring the bell, or ${HOLD} in The Long Siege. Two ringing together take half the time, three take a third, down to one second. Raiders busy fighting cannot help. Stop every ringer to reset their progress.`, 'When there is no way in they gather near the weakest spot, out of the line of fire, and rush when somebody else has made a hole.'],
  steps: ['They run for the bell by the safest short way.', 'They push through gaps and shove your people aside.', 'They pick up work that is free, such as a ladder or an empty place at an engine.'],
  good: ['Any gap as wide as a person', 'A gate you left open', 'The moment a wall comes down'],
  bad: ['A closed wall and a guard at the bell', 'Caltrops, pits and log rolls', 'Archers, when the way is long'], also: ['guard', 'caltrops', 'captain'],
  know: { text: 'Near Courtrai in 1302, Flemish townsmen on foot beat an army of French knights. They took hundreds of golden spurs from the fallen and hung them in a church.', source: 'EBSCO Research Starters', url: 'https://www.ebsco.com/research-starters/military-history-and-science/battle-courtrai' },
});
raider('axeman', [['Fresh post', chop('log')], ['Gate', chop('gate')]], {
  what: 'A raider with an axe for your wood. Posts, beams, braces, decks and gates are all firewood to him.',
  how: ['He picks the one piece that opens the best way in and stands there until it falls. Several axemen work faster on the same piece.', 'A near miss from a rock or an arrow in the arm makes him lose time. Stone he leaves alone.'],
  steps: ['He walks to the wooden piece he has chosen.', 'He chops until it gives way. Damaged wood goes sooner.', 'The others come through the hole.'],
  good: ['A wooden wall without archers in sight', 'One post that holds up a whole deck', 'The moment he stops walking. That is your chance'],
  bad: ['Stone where the path is shortest', 'Rocks from above', 'Archers. They shoot axemen at the wood first'], also: ['stone', 'rocks', 'post'],
  know: { text: 'The emperors in Constantinople kept a guard of northerners known for their axes. One of them seems to have scratched his name, Halfdan, in runes on a parapet inside Hagia Sophia.', source: 'University of Notre Dame, Medieval Studies', url: 'https://sites.nd.edu/manuscript-studies/2020/06/05/varangian-guards-and-their-traces-in-istanbul-runic-inscriptions-in-hagia-sophia/' },
});
raider('shield', [], {
  what: 'A slow, sturdy raider behind a tall curved shield. Six or more of them lock shields and march in as one block, a testudo.',
  how: ['He walks ahead of somebody who needs cover and takes the arrows for both of them. Every arrow he catches stays in his shield.', 'The shield guards his front. Once an arrow comes at him he turns the shield toward the archer. Arrows from a second archer off to one side, or from behind, still get past it.', 'With archers about, six or more halt just before arrow range and lock shields: a wall in front, shields out to the sides and a roof overhead. Then they walk in step. Axemen, a captain and others shelter in the middle.', 'Something heavy knocks a hole in the block, and so does a pit or a snare. The others close the gap after a moment. When too many fall at once, or fewer than five bearers are left, it breaks apart.', 'The block opens by itself at a narrow gap, at the wall and when your guards reach it.'],
  steps: ['On his own he picks a friend to cover. Axemen at work come first, then ladder carriers and the crews of siege engines.', 'He walks in front of him toward your wall.', 'He fights like the rest when he gets there.'],
  good: ['Archers wasting arrows on the block', 'An axeman walking in safely under the shields'],
  bad: ['Stones, logs and heavy traps, which knock down two at a time', 'Bolts, which go straight through a shield', 'Pits, snares and caltrops in the path of the block', 'Archers high above it or behind it, where the shields leave gaps'], also: ['mangonel', 'ballista', 'pit'],
  know: { text: 'Medieval crossbowmen used a shield as tall as a person, called a pavise. It had a prop at the back, so it stood by itself while they reloaded behind it.', source: 'The Metropolitan Museum of Art', url: 'https://www.metmuseum.org/art/collection/search/23333' },
});
raider('ladder', [['Wall height', `up to ${m(TOP)}, or ${m(GREAT)} at a great castle`], ['Moat width', `up to ${m(MOAT_MAX)}`]], {
  what: 'A raider who carries a ladder. Two together carry it faster.',
  how: ['He looks for a wall that the ladder can top, with somewhere to climb down behind. Once it is up, everyone uses it.', 'A ladder can also lie flat across a narrow moat as a bridge.', 'If there is another wall behind, some of them take their ladder over with them and use it again.', 'A hole in the wall does not stop him. He puts his ladder up beside it, so that they do not all have to squeeze through one place.'],
  steps: ['He carries the ladder to the wall he has chosen.', 'He raises it against the top. This takes a few seconds.', 'He climbs, and the others follow.'],
  good: ['Stone walls with nobody on top', 'Low decks', 'A narrow moat'],
  bad: ['A guard on the wall, who pushes the ladder off', 'Archers while he is carrying or climbing', 'A wall too high for the ladder'], also: ['ladder', 'guard', 'stone'],
  know: { text: 'One night in March 1314, about thirty men climbed the north face of Edinburgh’s castle rock and went over the wall on rope ladders. Their guide knew the way because he used to slip out to meet his sweetheart.', source: 'Edinburgh Castle', url: 'https://blog.edinburghcastle.scot/750-years-of-robert-the-bruce/' },
});
raider('bowman', [['Army', 'Classic']], {
  what: 'A raider who stays back and shoots at your people.',
  how: ['He stops well back, at a spot from which he can see one of your people. Once the way in opens, he looks for a reachable wall or platform with a clear shot. He prefers exposed targets and shoots at knights when nobody else is in sight.', 'He has little health and does not like a close fight. Left alone, he slowly empties your walls.'],
  steps: ['He finds a spot 7 to 17 metres away.', 'He shoots again and again, at your archers first.', 'When the way to the bell is open he comes too.'],
  good: ['Archers who stand in the open', 'The person who works your engine'],
  bad: ['Your own archers, from higher up', 'Posts or stone in front of your people', 'Guards, whose shields stop his arrows'], also: ['archer', 'guard', 'shield'],
  know: { text: 'Richard the Lionheart was killed by one shot. In 1199 he was walking outside the small castle of Châlus without his mail when a crossbow bolt hit his shoulder. The wound went bad and he died days later.', source: 'History Hit', url: 'https://www.historyhit.com/how-did-richard-the-lionheart-die/' },
});
raider('captain', [['Plate armour', 'Stops most arrows and all thrown knives'], ['Steadies', 'other raiders within ' + CAPTAIN_RADIUS + ' m']], {
  what: 'The leader. He keeps the others brave and decides where they break in.',
  how: ['Raiders close to him are only half as easily frightened, and they calm down faster. Once steady, they feel Inspired and attack a little faster and more accurately.', 'When he falls, everyone around him takes a fright at once. That is often enough to send them running.'],
  steps: ['He stays behind the front line.', 'He picks the spot where the wall should be opened.', 'The others gather there and go in as soon as it opens.'],
  good: ['A raid that does not run when it should', 'Many raiders who all go to one place'],
  bad: ['Focus crossbowmen on him', 'Ballista bolts or a guard in close combat', 'A pit or a snare on his way'], also: ['morale', 'crossbow', 'snare'],
  know: { text: 'At Orléans in 1429, Joan of Arc was hit by an arrow in the fighting. She had the wound dressed and went back to her soldiers. The siege was over within days.', source: 'History.com', url: 'https://www.history.com/this-day-in-history/joan-of-arc-relieves-orleans' },
});
raider('blackKnight', [['Plate armour', 'Stops most arrows and all thrown knives']], {
  what: 'A raider in full plate who fights with a long sword in both hands. He is the match of your own knights.',
  how: ['He hits as hard as a knight and is just as hard to bring down. Guards alone rarely hold him for long.', 'Most arrows and all thrown knives glance off his plate. Crossbow bolts go through it, and so do blows and fire.', 'All that iron is heavy. He walks slower than the others and is out of breath sooner.'],
  steps: ['He walks at the wall with the rest and looks for a way in.', 'He goes for whoever stands in the gap, sword low by his hip.', 'Knocked over, he needs a moment to get up again. That is the time to strike.'],
  good: ['A gap held by one or two guards', 'Archers with nobody in front of them'],
  bad: ['A knight of your own, or two guards at once', 'Crossbows and ballistas', 'Rocks and heavy stones, pits and snares'], also: ['knight', 'crossbow', 'captain'],
  know: { text: 'Around 1410 the Italian master Fiore dei Liberi wrote a picture book of fighting for the lord of Ferrara. It starts with wrestling and daggers and goes on to the long sword, in armour and without.', source: 'Medievalists.net', url: 'https://www.medievalists.net/2025/03/medieval-sword-fighting-fiore-dei-liberi/' },
});
raider('crew', [], {
  what: 'The people who wind, load and push the engines.',
  how: ['An engine is only as good as its crew. With half of them gone it works at half speed, and with nobody it stands still.', 'They are lightly armed and have no cover while they work. If their engine is lost they pick up the fight like footmen.'],
  steps: ['They walk to their places at the engine.', 'They wind and load, or push.', 'Spare raiders may take an empty place.'],
  good: ['An engine that starts again. Somebody has taken over'],
  bad: ['Archers in range. This is the cheapest way to stop a catapult', 'Guards on a sally', 'Fire arrows, which also burn the engine'], also: ['catapult', 'archer', 'guard'],
  know: { text: 'Engineer is a war word. In the Middle Ages an engineer was the person who built or worked the siege engines.', source: 'Middle English Dictionary, University of Michigan', url: 'https://quod.lib.umich.edu/m/middle-english-dictionary/dictionary/MED13814' },
});

raider('torch', [['Found in', 'The Long Siege']], {
  what: 'A raider with a burning brand who has no interest in your bell.',
  how: ['They run for farms, houses and wooden walls and set them alight, then look for the next thing.', 'A thicker log or block takes longer to burn through. Fire spreads between wooden things that stand close together. A burning building brings in nothing, and in the end it is gone.'],
  steps: ['They come from the third wave on, a few at a time.', 'They go for whatever burns and can be reached.', 'Once something is alight they move on.'],
  good: ['Buildings outside the wall', 'Houses packed tightly together'], bad: ['Archers with a clear view of the road', 'A stone wall, and gaps of a metre or more between buildings', 'Masons, who put fires out'], also: ['farm', 'mason', 'archer'],
  know: { text: 'Burning the countryside was a plan, not an accident. In the autumn of 1355 the Black Prince rode from Bordeaux to Narbonne and back. His men burned some 500 castles, towns and villages in two months.', source: 'Warfare History Network', url: 'https://warfarehistorynetwork.com/?p=12641' },
});

// ---- reinforcements ----
raider('sapper', [['Army', 'Classic'], ['Looks for', 'Walls first, then the post that carries the most'], ['Digs', 'About 10 seconds in the open']], {
  what: 'A miner with a pick. He digs a hole, tunnels under your wall and brings it down.',
  how: ['A sapper stops about five metres from your wall and digs. Until he is down in the hole, anyone can shoot him. After that no arrow reaches him.', 'A ridge of earth creeps from the hole to the foot of the wall. There he props up the ground, burns the props and crawls back out. Stones sink into the pit. Posts lose their footings and can fall whole. A brace anchored beyond the pit can hold them up.', 'Several sappers spread out along your walls, so expect more than one tunnel. They leave gates alone as long as there is a wall to dig at.', 'With no wall in the way he goes under the post with the most weight on it. If another wall still keeps him from the bell, he digs again, as often as it takes. Once the way is open he uses his pick.'],
  steps: ['Look for the little flame on his helmet.', 'He digs in one place. Shoot him now.', 'The ridge shows where he will come out under your wall.', 'Smoke means the props are burning. You have about five seconds.', 'To go in after him, right click the hole with soldiers selected.'],
  good: ['A wall that no archer can see over', 'A castle with no mason and no mangonel', 'A deck on four thin posts'],
  bad: ['Archers with a view of the ground before the wall', 'Your own soldiers, up to three in one hole. Nobody digs while they fight down there, and if every sapper dies the wall stands. Those posted beside a hole go in unasked. Archers, masons and anyone holding a barrel stay out', 'A mason, who fills in the hole when no raider is near. Everyone inside is buried, so he waits while your own are in there', 'A crewed mangonel, which aims at the hole. Any heavy stone that lands on it caves it in', 'A moat. Nobody digs under water'], also: ['mason', 'mangonel', 'archer'],
  know: { text: 'In 1215 King John had a tunnel dug under a tower of Rochester Castle. He sent for forty of the fattest pigs, whose fat fed the fire that brought it down.', source: 'Wikipedia, Rochester Castle', url: 'https://en.wikipedia.org/wiki/Rochester_Castle' },
});
raider('stealthGrappler', [['Army', 'Classic'], ['Carries', 'One hook, three knives'], ['Climbs', 'Where nobody stands watch']], {
  what: 'A masked climber who crawls through the grass and comes over the wall on a rope.',
  how: ['Nobody shoots at a grappler who lies low, unless they come close.', 'They pick a stretch of wall that nobody is guarding, throw a hook and climb hand over hand. On top they throw three knives, and then they fight with a short blade.', 'A rope that already hangs there will do for up to three of them, one above the other, and they keep their own hooks for the next wall. The rest spread out along the wall and throw a second one.', 'Each carries one smoke bomb. With bowmen in sight it goes off where they climb in over the wall, and with a swordsman on top of them it covers their retreat.', 'With their knives gone they drop down inside. Four stones is as deep as they jump, and lower walls or ledges on the way make several small drops of a big one. From a higher wall they let a rope down inside. Two walls with a narrow gap between them do not stop them either. They leap from one to the next. From there they open a shut gate for the others, or run for the bell. Where pikes or blades hold a stair they look for another way up.', 'Where every way down is deeper than that, they climb back down the rope.'],
  steps: ['Watch for something dark in the grass.', 'The hook swings twice and flies.', 'On the wall the knives come out, one after another.'],
  good: ['A long wall with one guard on it', 'Archers with their backs turned'],
  bad: ['Stand a guard on every stretch of wall. They cut the rope, and everybody on it falls', 'Build the wall five stones high, with no ledge inside', 'Hit them on the rope. The fall does the rest'], also: ['ladderman', 'guard', 'archer'],
  know: { text: 'The grappling hook is about as old as the Roman navy. It was invented around 260 BC, to catch hold of enemy ships.', source: 'Wikipedia, Grappling hook', url: 'https://en.wikipedia.org/wiki/Grappling_hook' },
});
raider('mountedArcher', [['Army', 'Classic'], ['Needs', 'Open ground to turn in']], {
  what: 'An archer on a fast bay horse. She never stops, and she never comes close.',
  how: ['She rides wide circles in front of your walls and shoots from the saddle.', 'The faster the horse goes, the wider your shots fly. A horse that has to stop makes her an easy target.', 'The horse and the rider are two bodies. Without its rider the horse runs home. Without her horse she fights on foot, like any bowman.'],
  steps: ['The horse canters out to one side.', 'She turns in the saddle, draws and shoots.', 'Then she comes round again.'],
  good: ['Archers in the open', 'A flat field with nothing on it'],
  bad: ['Pits, stakes and walls on the field. Narrow ground stops the horse', 'Aim at the horse. It is the bigger target', 'Merlons and shields for your archers'], also: ['bowman', 'pit', 'pikeman'],
  know: { text: 'Riders from Parthia would pretend to flee at full gallop, then turn round in the saddle and shoot whoever came after them. People still call it a Parthian shot.', source: 'Wikipedia, Parthian shot', url: 'https://en.wikipedia.org/wiki/Parthian_shot' },
});
raider('batSwarm', [['Army', 'Classic'], ['In a swarm', '5 bats'], ['Harm', 'Next to none']], {
  what: 'Five bats that fly in the faces of your archers. They hardly bite, but nobody can aim.',
  how: ['Bats go for archers and crossbows who stand close together. While they flutter about, every shot goes wide and takes longer.', 'After a while they have had enough and fly away. Each bat falls to one hit.'],
  steps: ['They come in high, over the wall.', 'They circle the heads of your archers.', 'The next group of raiders uses the time to cross the field.'],
  good: ['Six archers on one deck', 'The moment before a charge'],
  bad: ['Spread your archers over two or three places', 'Keep a guard beside them. Swords work well on bats'], also: ['archer', 'crossbow', 'harpy'],
  know: { text: 'Vampire bats can run. They bound along on their folded wings, which are much stronger than their legs.', source: 'Wikipedia, Common vampire bat', url: 'https://en.wikipedia.org/wiki/Common_vampire_bat' },
});
raider('powderGoblin', [['Army', 'Fantasy'], ['Fuse', 'One second'], ['Blast', 'Reaches both sides']], {
  what: 'A goblin with a keg of powder on its back and no plan for afterwards.',
  how: ['It runs at the thickest crowd it can find, stops to light the fuse, then dives at them as the keg blows up.', 'Shut out, it goes for the weakest spot in your wall. How the wall is built decides the rest. One keg can break a gate or a thin fence. Thick posts may survive the blast but fall when the fastenings give way. Loose stones can fly. Mortar holds more of the wall together, so it usually takes a second keg. A wall two stones thick holds longest.', 'A ready-made castle cracks too. It takes about three to five kegs in the same place to bring a tower down, where a demolitionist needs two or three barrels.', 'They keep clear of each other while a fuse burns, and the next one aims for the cracks.', 'Any hit while the fuse burns puts it out. If the goblin falls on the way, the keg stays quiet.'],
  steps: ['Small, fast and leaning forward.', 'It stops and a spark appears.', 'One second later everyone near it is on the ground.'],
  good: ['Guards packed into a gate', 'Gates and timber fences', 'Stone that is already cracked', 'A row of pikes, shoulder to shoulder'],
  bad: ['Shoot it early. It has little health', 'Hit it once while the fuse burns', 'Leave a step of space between your people', 'Mend cracked stone before the next one comes'], also: ['archer', 'pikeman', 'caltrops'],
  know: { text: 'A petard was a small bomb for blowing in gates. To be hoist with your own petard means to be lifted into the air by your own bomb. Shakespeare used it in Hamlet.', source: 'Wikipedia, Petard', url: 'https://en.wikipedia.org/wiki/Petard' },
});
raider('siegeGiant', [['Army', 'Fantasy'], ['Throws', 'Whatever stone is lying about'], ['Club', 'Any fallen post or beam']], {
  what: 'A mountain of a man who tidies up your rubble by throwing it at you.',
  how: ['It looks for loose stones on the field. It squats, hugs one to its chest, stands up and hurls it at the nearest wall.', 'Where three or more of your people stand close together, it may crush the stone in its hands instead and throw the pieces at them. They knock people down and wound them, but hardly mark a wall. A shield held towards it keeps the wound off.', 'About one in three arrives with a stone already in its arms.', 'If a fallen post or beam lies nearer, it picks that up instead and keeps it as a club. The club breaks a wall about twice as fast as its fists do. Heavy blows can split the timber in its hands, especially if it is thin or already cracked. When two or more of your people stand close, one sweep of it sends them all flying.', 'With empty hands it pounds the wall. If pulling out a thick log is quicker, it tears the ropes loose and can take the log for a club. Iron feet and chains force it to hit the wood.', 'A pack of war dogs can pull it down. Two manage it about one time in five, four about half the time.', 'When it goes down it can come down on your people. A wall of pikes is open there until they are back on their feet.'],
  steps: ['It walks to a fallen stone.', 'It lifts in stages: knees, lap, chest, and up.', 'The stone flies like one from a catapult.', 'If it squeezes the stone until it cracks, turns side on and lifts a knee, the pieces are coming at your people.'],
  good: ['A field full of broken wall', 'Tall walls with no braces', 'People standing shoulder to shoulder'],
  bad: ['Hurt it while it lifts. It drops the stone. Once it is crushing one, only a harder hit will do', 'Spread your people out, or keep them behind a parapet', 'Clear the rubble and fallen timber between waves', 'Fire. It drops a club that burns', 'Ballista bolts and mangonel stones', 'A pack of four war dogs, about half the time', 'A dwarven vanguard on his cables', 'A demolitionist’s barrel, if it does not see it in time to throw it back', 'A mountain mage among your people. He stops the broken stone in the air'], also: ['catapult', 'brace', 'troll', 'mountainMage'],
  know: { text: 'The basalt columns of the Giant’s Causeway in Northern Ireland fit together so neatly that people said a giant, Finn McCool, had built them.', source: 'Wikipedia, Giant', url: 'https://en.wikipedia.org/wiki/Giant' },
});
raider('necromancer', [['Army', 'Fantasy'], ['Raises', 'Each of the fallen once']], {
  what: 'An old man with a cracked bell on his staff. When he rings it, the fallen get up again.',
  how: ['He walks behind the others and stops where people have fallen. He rings for three seconds, and those nearby rise as zombies, whichever side they were on.', 'Nobody rises twice. Any hit while he rings breaks it off.'],
  steps: ['He stays out of the fight.', 'He plants the staff and the bell swings.', 'The dead get up and walk for him.'],
  good: ['Long fights in one spot', 'Your own fallen guards, close to the gate'],
  bad: ['Focus on him. He has little health', 'Hit him while he rings', 'Fight in more than one place, so the fallen lie far apart'], also: ['zombie', 'archer', 'captain'],
  know: { text: 'The oldest story of someone calling up the dead is in Homer’s Odyssey. Odysseus digs a pit, pours in blood and waits for the ghosts to come and drink.', source: 'Wikipedia, Necromancy', url: 'https://en.wikipedia.org/wiki/Necromancy' },
});
raider('harpy', [['Army', 'Fantasy'], ['Takes', 'Somebody who stands alone']], {
  what: 'Half woman, half bird of prey. She picks up whoever stands alone and flies off with them.',
  how: ['She hunts archers before anybody else. She circles, looking for one with nobody next to them. She dives, takes hold with both feet and carries them out of the castle.', 'If she is hit hard enough or killed, she lets go. A giant eagle can take her captive back, and it fights her if she has none.'],
  steps: ['She circles high over the wall.', 'She folds her wings and drops.', 'She climbs away slowly, because people are heavy.'],
  good: ['One archer on one tower', 'A sentry at the far end of a wall'],
  bad: ['Post people in pairs. She leaves pairs alone', 'Shoot while she is carrying someone and slow'], also: ['archer', 'giantEagle', 'batSwarm'],
  know: { text: 'The name means snatcher. In ancient Greece, when somebody vanished without a trace, people said that the harpies had carried them off.', source: 'Wikipedia, Harpy', url: 'https://en.wikipedia.org/wiki/Harpy' },
});
raider('wyvern', [['Army', 'Fantasy'], ['Lands beside', 'Your engines']], {
  what: 'A two-legged dragon that goes for your engines before anybody else.',
  how: ['It flies in over the wall to a ballista or a mangonel, on the ground or up on a tower. It lands beside the engine, or on top of it if there is no room. It cannot hurt anyone until it stands on its own feet.', 'It tears at the engine until it breaks, and sweeps away whoever stands close with its wings. Then it flies to the next engine. It hunts people once no engine is left.', 'Where three or more people stand close together it glides in low and goes through them like a horse at the gallop, up to eight at a time, and up again. It does less harm than a relief knight. It comes at a wall of pikes from the side or from behind, and turns away if the points are set against it in time. Then it lands beside those who are left.'],
  steps: ['A long shadow crosses the yard.', 'It lands beside an engine and folds its wings.', 'The crew runs, or wishes it had.'],
  good: ['A lone ballista with space around it', 'A crew without guards'],
  bad: ['Call the eagles. Two of them usually bring it down', 'Stand four people or more close around an engine. It will not land in a crowd, and has to fight them first', 'Guards and pikes once it is down. Archers behind the pikes hurt it most', 'A cliff or a wall close behind and beside your people. It needs a clear run to come in low', 'Ballista bolts while it flies in'], also: ['giantEagle', 'ballista', 'mangonel', 'pikeman'],
  know: { text: 'Count the legs. In heraldry a dragon has four, and a wyvern has only two, along with its wings and a pointed tail.', source: 'Wikipedia, Wyvern', url: 'https://en.wikipedia.org/wiki/Wyvern' },
});

// ---- help from outside, and mounts ----
const helper = (k: RaiderType, more: Fact[], t: Text) => add('people', k, RAIDERS[k].name, k, [
  ...bodyStats(k), ...more,
  // Roster bookkeeping, separate from the price of a reinforcement call.
  ['Wave cost', `${TROOP_COST[k]} points`], ['Kill XP', String(bodyCost(k))],
], t);
const calling = (who: 'horn' | 'eagle'): Fact[] => [['In Survival', `${price(CALLS[who].price)}, for one battle`], ['In the Long Siege', `${priceText(HELP[who].price)}, again after ${HELP[who].rest} s`]];
helper('reliefCavalry', [...calling('horn'), ['Plate armour', 'Stops most arrows and all thrown knives']], {
  what: 'Blow the horn, and six knights gallop in from behind the raiders.',
  how: ['They look for raiders on their own and charge again and again, at least seven seconds from one blow to the next. After each charge they ride on through, get clear and turn round.', 'Two lances in five break on the man they hit. A knight whose lance has broken keeps charging with the sword, which hurts a little less.', 'If raiders close in all round a knight, he fights where he is until there is a gap to ride out through. When a raider reaches your bell, the nearest three knights go for him first.', 'In the saddle only charging tires them. The more tired they are, the longer they wait between charges. They get their breath back when no raider is near. A knight who has lost the horse tires like any other knight.', 'They start far outside the field, so they arrive at full speed. The lance throws its man and knocks down those beside him.', 'Most arrows and all thrown knives glance off their plate, but not off the horse. Bowmen shoot at the horse instead.', 'They always come from behind the raiders, never inside your walls. If the way in there is blocked, or no raider can be reached on horseback, nobody comes and the horn is not used up.'],
  steps: ['Buy a relief horn before a wave in Survival. In The Long Siege, research Knights.', 'Keep the open end of the field clear. The more open ground they have, the more they can charge.', 'Wait until the raiders are bunched up in front of your wall, then press Blow the horn.'],
  good: ['A crowd in the open', 'Engines with their crews'], bad: ['Pits and walls in their path', 'Pikes, and a narrow lane'], also: ['knight', 'warhorse', 'captain'],
  know: { text: 'Vienna was saved by riders in 1683. About 18,000 horsemen came down the hills at once, the largest cavalry charge in history.', source: 'Wikipedia, Battle of Vienna', url: 'https://en.wikipedia.org/wiki/Battle_of_Vienna' },
});
helper('giantEagle', calling('eagle'), {
  what: 'Two eagles, one wave. They come when called and stay until the wave is over.',
  how: ['If a harpy has carried somebody off, an eagle takes them back and sets them down on their feet.', 'They go for a wyvern together, one from the front and one from behind. The two of them usually win, but it may cost you one or both. If one falls, the other fights on alone, and then it is an even fight. One eagle is enough for a harpy most times.', 'Otherwise they circle over the raiders and strike at anyone without cover, engine crews first, then bowmen, each at a different one. Shield bearers, trolls and anything bigger they strike only when nobody else is left in the open.', 'They fly home when the last raider of the wave is gone. In The Long Siege they also leave when the next wave comes.'],
  steps: ['Buy an eagle call before a wave in Survival. In The Long Siege, research High eyrie.', 'Save it for a wyvern or a harpy, or for a catapult you cannot reach.', 'Press Call the eagles.'],
  good: ['A wyvern in the air', 'Bringing back a captive', 'Catapult crews in the open'], bad: ['Bowmen', 'Crews under a roof, like the ones in a ram'], also: ['harpy', 'wyvern', 'crew', 'griffinKnight'],
  know: { text: 'A golden eagle in a dive can reach 240 to 320 kilometres an hour. That is as fast as a racing car.', source: 'Wikipedia, Golden eagle', url: 'https://en.wikipedia.org/wiki/Golden_eagle' },
});
helper('warhorse', [['Carries', 'A relief knight']], {
  what: 'The grey horse under a relief knight. It is trained to run at people.',
  how: ['It gathers speed over open ground and hits hardest at a gallop.', 'If its knight falls it carries on for a bit and then leaves. If the horse falls, the knight gets up and fights on foot.'],
  steps: ['It comes galloping from beyond the field.', 'It rides through the raiders and out the other side.', 'It turns round and does it again, as long as there is room.'],
  good: ['Open ground'], bad: ['Pikes', 'Pits, snares and spikes'], also: ['reliefCavalry', 'pikeman', 'pit'],
  know: { text: 'Knights did not ride giants. The Museum of London looked at bones, pictures and old texts, and most warhorses turned out to be 14 to 15 hands high, the size of a large pony.', source: 'Wikipedia, Destrier', url: 'https://en.wikipedia.org/wiki/Destrier' },
});
helper('bayHorse', [['Carries', 'A mounted archer']], {
  what: 'The brown horse under a mounted archer. It holds its line while she shoots.',
  how: ['It canters in wide circles and needs open ground to do it.', 'If she falls it goes home. If the horse falls, she lands beside it and fights on foot.'],
  steps: ['It keeps its distance from your walls.', 'It holds a steady line while she shoots.', 'It turns wide and comes back.'],
  good: ['A flat, empty field'], bad: ['Anything built on that field', 'Archers who aim at the horse'], also: ['mountedArcher', 'pit', 'snare'],
  know: { text: 'A Mongol warrior took three to five horses to war and changed between them. His horse came when he whistled and followed him about like a dog.', source: 'Wikipedia, Mongol horse', url: 'https://en.wikipedia.org/wiki/Mongol_horse' },
});
helper('griffin', [['Carries', 'A griffin knight']], {
  what: 'Eagle in front, lion behind. It carries a griffin knight over the walls and down on to the raiders.',
  how: ['It jumps off with its hind legs, beats up over the wall and comes down with its claws out.', 'It needs level ground to land, and lands on raiders but never on your own people. If somebody takes a tower first, it turns back.'],
  steps: ['It crouches and leaps.', 'It tucks in its claws and flies.', 'It flares its wings and lands on all four feet.'],
  good: ['Reaching a tower with no way up'], bad: ['Arrows while it lands', 'A crowded deck'], also: ['griffinKnight', 'platform', 'bowman'],
  know: { text: 'A golden breastplate from a Scythian king’s grave shows griffins attacking a horse. Greek goldsmiths probably made it.', source: 'Wikipedia, Griffin', url: 'https://en.wikipedia.org/wiki/Griffin' },
});

// ---- raider engines ----
const thrown = (k: 'catapult' | 'trebuchet' | 'ballista'): Fact[] => [['Range', reach(KIT[k]!)], ['Shoots every', sec(KIT[k]!.cad)], [k === 'ballista' ? 'Bolt' : 'Stone', kg(KIT[k]!.mass)]];
siege('catapult', 'catapult', thrown('catapult'), {
  what: 'The common stone thrower. It makes your wall a bad place to stand on.',
  how: ['It throws lighter stones at the people on your wall, the thickest group first. They knock people down more than they kill. It also goes for the roofs and timber shields they stand behind. The rest go at the wall, about every fourth stone, or every second if there is no cover to break.', 'When a siege tower is on its way, it clears the place where the ramp will come down, and stops once the tower is there.', 'Each throw at the same spot improves the crew’s aim. Stones can still stray, especially from far away. If nothing gives way, the crew looks for something weaker.', 'The ring shows where the crew is aiming and how soon the stone will arrive.'],
  steps: [`It turns ${KIT.catapult!.turn}° per second toward a group or its cover.`, 'Once the crew starts winding, the aim is fixed.', 'It throws, corrects, and throws again.'],
  good: ['People who stand close together', 'Hoardings, roofs and timber shields', 'Tall posts with nothing behind them'],
  bad: ['Archers at the crew', 'Your ballista or mangonel', 'A sally by two guards', 'People who stand apart', 'A demolitionist’s barrel', 'A dwarven mountain mage, who sends its stones back'], also: ['crew', 'ballista', 'hoarding'],
  know: { text: 'The Greek writer Diodorus says the catapult was invented in Syracuse around 399 BC. The ruler Dionysius had gathered the best craftsmen he could find, with high pay, prizes and dinners at his own table.', source: 'Diodorus Siculus, book 14, University of Chicago', url: 'https://penelope.uchicago.edu/Thayer/E/Roman/Texts/Diodorus_Siculus/14D*.html' },
});
siege('trebuchet', 'trebuchet', thrown('trebuchet'), {
  what: 'The biggest thrower of all. A falling weight swings a long arm and a stone heavier than four men.',
  how: ['It breaks the cover first: hoardings, roofs, timber shields and battlements. When none is left, all trebuchets pound one stretch of wall until it gives way, and widen the gap from there.', 'It stands far behind the camp, where no archer on a wall can reach it. Send people out to wreck it, or hold on until the raid is over.', 'It is not accurate. Each stone weighs a little more or less, and that alone moves the landing by metres. Where one does land, mortar cracks and blocks break.', 'Some throw burning wood and tar instead of a stone. It comes apart in the air and sets light to timber. They leave it at home when it rains.'],
  steps: ['It stands out of reach of your archers.', `It turns ${KIT.trebuchet!.turn}° per second. The aim is fixed as soon as the crew starts raising the weight.`, 'The stone comes in from high up, and everyone near it feels it land.'],
  good: ['Hoardings and roofs, which take the first stones', 'People standing near the place it aims at', 'Tall mortared walls that tip as one'],
  bad: ['Guards on a sally while it reloads', 'Patience: it misses more than it hits', 'A second wall behind the first', 'Stone and slate where burning loads come down', 'A demolitionist’s barrel, if he can get close to it', 'Two mountain mages side by side, who stop its stones'], also: ['block', 'guard', 'mortar'],
  know: { text: 'At Stirling in 1304, Edward I had a giant trebuchet built and named it the War Wolf. The castle wanted to surrender, and he made them wait until he had tried it out.', source: 'Historic Environment Scotland', url: 'https://blog.historicenvironment.scot/2024/04/the-war-wolf-at-stirling-castle/' },
});
siege('ballista', 'bolt', thrown('ballista'), {
  what: 'The raiders’ own giant crossbow. Flat, quick and very accurate.',
  how: ['A bolt can split a thin log in one shot. It may lodge in thicker timber and weaken it for the next shot. A glancing hit does less damage.', 'It needs a clear line. What it cannot see, it cannot hit.'],
  steps: ['It turns up to 90° either way at 30° per second.', 'Once the crew starts drawing, the aim stays fixed. Move out of the line of fire.'],
  good: ['Single posts that carry a lot', 'Your people on an open deck'],
  bad: ['One arrow at the one who works it', 'Great stones in the line of fire', 'Your own ballista, which can shoot back'], also: ['ballista', 'block', 'archer'],
  know: { text: 'The Roman engineer Vitruvius wrote that the two rope springs of a ballista had to be tuned by ear. If both gave the same note when struck, it would shoot straight.', source: 'Vitruvius, On Architecture, book 10', url: 'https://lexundria.com/vitr/10.12/mg' },
});
siege('volley', 'raidVolley', [['Range', reach(RAID_VOLLEY)], ['Shoots every', sec(RAID_VOLLEY.cad)], ['Bolts', String(FAN.bows)]], {
  what: 'The raiders’ volley cart. They nail spiked boards and hides to the front, so arrows do not reach the wheels or the windlass.',
  how: ['It shoots at people and nothing else, up on a wall too, and picks the place where most of them stand together. It shoots from farther off than your archers can.', 'Whoever is hit goes down. Everybody close by keeps their head down for a few seconds, and that is when the others put up their ladders.', 'It comes in wave eleven of Survival and wave twelve of The Long Siege.'],
  steps: [`It turns ${RAID_VOLLEY.turn}° per second. Once the crew starts winding, move out of its line of fire.`, 'All ten bows go off within a second.', 'It takes fifteen seconds to wind the next volley.'],
  good: ['Archers shoulder to shoulder', 'Your people in front of the wall'],
  bad: ['People who stand apart', 'A wall or timber shields in front of you. A bolt does not go through them', 'A mangonel, if the cart stands within its reach', 'A sally while it is being wound'], also: ['volley', 'mangonel', 'merlon'],
  know: { text: 'Around 1480 Leonardo da Vinci drew a large wheel that turned and shot four crossbows, one after another.', source: 'Getty Images, caption of the drawing', url: 'https://gettyimages.ca/detail/news-photo/large-wheel-which-is-resolved-and-fires-four-crossbows-in-news-photo/624168506' },
});
siege('ram', 'ram', [['Speed', `${m(MOVE.ram.speed)}/s`], ['Swings every', sec(SWING)]], {
  what: 'A tree trunk with an iron head, slung under a roof on wheels.',
  how: ['It rolls up to a gate or a wall and beats on it. The roof keeps arrows off the people who push.', 'If the crew falls, a captain can call replacements from farther away. Crew, footmen, axemen, orcs and shield bearers each count as one. Under arrow fire, shield bearers keep covering the pushers unless the ram needs them to move.', 'Two hands get it rolling at half power. Four give it full speed and force. A troll counts as two. A siege giant sets down its log or stone and pushes alone at full power.', 'Raiders may leave thick timber or masonry to fetch the ram if that would open the way sooner.', 'A gate takes about seven hits. A stock post takes about three. A thick one can last as long as the gate. If the way is barred with stone, watch for cracks in the mortar.', 'Stones break what they hit. Its roof shelters the crew, so once that is off your archers can reach them. Without its beam it cannot batter at all.'],
  steps: ['Four people push it toward your gate.', 'It stops at the barrier and starts to swing.', 'Everyone else waits close by for the door to break.', 'Once there is a way in, they back off and go on to the next gate or the wall beside it, for as long as others are still fighting.', 'If another wall still shuts off the bell, they make the hole wide enough for the ram, roll through and start on that one.'],
  good: ['A gate with a clear road in front', 'A wooden wall without braces'],
  bad: ['Thick stonework with strong mortar', 'A ballista or a mangonel while it rolls', 'A sally, or fire arrows', 'A moat', 'A demolitionist’s barrel against its side'], also: ['gate', 'brace', 'ballista'],
  know: { text: 'On an Assyrian carving of the siege of Lachish in 701 BC, defenders throw torches at a battering ram. One of the crew leans out with a long ladle and pours water on it to keep it from burning.', source: 'British Museum, the Lachish reliefs', url: 'https://www.britishmuseum.org/collection/object/W_1856-0909-14_1' },
});
siege('tower', 'tower', [['Speed', `${m(MOVE.tower.speed)}/s`], ['Storeys', each('tower', String)], ['Wall height', walls('tower')]], {
  what: 'A wooden tower on wheels, taller than your wall, with a ramp at the top.',
  how: ['It rolls up, drops the ramp on your wall, and raiders walk across as if on a street. A ladder can be pushed off. A tower cannot.', 'The first one has two storeys. Once their scouts have seen how high your wall is, they bring one that fits it, up to four storeys. A taller one costs them more and needs more people to push it: four, six or eight.', 'While it rolls, the raiders’ engines shoot at whoever stands where the ramp will come down. They stop when it arrives. That is the moment to send your guards there.', 'It is slow and heavy, and it is all wood. Still, only about one fire arrow in ten takes hold. The fire starts where it hit and spreads slowly, and the crew keep pushing while one of them beats it out.', 'Stones break what they hit. Knock the top off and the ramp goes with it, so it can no longer reach your wall. Hit it low and it loses two wheels and half its speed.'],
  steps: ['Four to eight people push it toward a wall of the right height.', 'It stops close and lowers the ramp.', 'Raiders climb inside and come over the top one after another.', 'The tower stays where it is. If there is another wall behind, its crew climb over and go at that one with hammers. Timber soon gives way. Stone holds them for minutes.'],
  good: ['A long stone wall with nobody on it', 'A flat road right up to the wall'],
  bad: ['A moat, or a ditch of rubble', 'Archers at the ones who push, so nobody is left to beat out a fire', 'Fire arrows from many archers at once', 'Guards at the place where the ramp lands', 'A wall higher than it can reach', 'A demolitionist’s barrel at its foot'], also: ['ladder', 'guard', 'archer'],
  know: { text: 'Demetrius brought a siege tower more than 30 metres high against Rhodes in 305 BC, and failed. The people of Rhodes sold what he left behind and used the money for a giant statue, the Colossus.', source: 'National Geographic', url: 'https://www.nationalgeographic.com/history/history-magazine/article/colossus-of-rhodes-ancient-greece-statue' },
});
siege('bastion', 'bastion', [['Speed', `${m(MOVE.bastion.speed)}/s`], ['Storeys', each('bastion', String)], ['Wall height', walls('bastion')], ['Fire arrows', 'About 1 in 100 takes hold']], {
  what: 'The great siege tower of the Fantasy army. Its walls are stone, archers ride inside, and a siege giant pushes it.',
  how: ['It is bigger than the wooden tower, takes more than twice the beating and reaches higher walls. Six orc archers stand under its roof and shoot over the parapet all the way.', 'It has three storeys, and up to six once they know how high your wall is. From five storeys on it takes two siege giants. If one falls, the other goes on at half the pace.', 'Fire is nearly useless. Hardly any fire arrow takes hold on the stone, and if one does, the fire creeps along slowly.', 'Everything depends on whoever pushes it. When nobody is left to push, the tower stands still, until another siege giant takes his place, or a troll, who is slower. The archers go on shooting from where it stopped.', 'The giant is too big for the way through. Once the ramp is down he lets go and fights in front of the wall, with his club or with stones.'],
  steps: ['A siege giant leans into the back of it and pushes. It is slower than a wooden tower.', 'The archers shoot at whoever they can see on your wall.', 'The ramp comes down on the wall, and raiders climb up inside and walk across.', 'When the archers have nobody left to shoot at, they come over the ramp as well.'],
  good: ['A high wall that a wooden tower cannot reach', 'Archers on a wall without cover', 'A castle that counts on fire'],
  bad: ['Anything that brings the giant down: a ballista, a mangonel, dogs', 'Heavy stones at the front wheels. It then goes at half its speed', 'Stones at the roof. The ramp goes with it', 'A moat, or a ditch of rubble'], also: ['siegeGiant', 'tower', 'ballista'],
  know: { text: 'At Masada, in the war of 66 to 73, the Romans raised a tower about 27 metres high and covered all of it with iron. The darts and stones that flew from it soon drove the defenders off their wall.', source: 'Josephus, The Jewish War, book 7', url: 'https://lexundria.com/j_bj/7.309/wst' },
});
add('siege', 'ladder', 'Ladder', 'ladder', [['Length', m(LADDER.length)], ['Wall height', `up to ${m(TOP)}, or ${m(GREAT)} at a great castle`], ['Moat width', `up to ${m(MOAT_MAX)}`]], {
  what: 'The simplest siege engine. It turns any low wall into a staircase.',
  how: ['Once it leans on the wall, anyone can climb it, one behind the other. It stays until somebody pushes it away or it burns.', 'Pushing works even when it is full. In the demo two raiders are on it when the guard gives it a shove.'],
  steps: ['Ladder carriers bring it and set it up.', 'Raiders climb while others wait at the foot.', 'Laid flat, it makes a footbridge over a narrow moat.'],
  good: ['The part of the wall where nobody stands', 'A second ladder while you deal with the first'],
  bad: ['One guard on top, close to where it lands', 'Archers along the wall', 'Rocks for the people at the foot', 'One more course of stone'], also: ['ladderman', 'guard', 'rocks'],
  know: { text: 'When the Plataeans planned to break out through the enemy’s siege wall in 428 BC, they counted its layers of bricks to work out how long their ladders had to be. Many people counted, in case some got it wrong.', source: 'Thucydides, book 3, Perseus Digital Library', url: 'https://cts.perseids.org/read/greekLit/tlg0003/tlg001/1st1K-eng1/3.20.1-3.20.4' },
});

// ---- what you can tell them ----
const shapes = Object.keys(STEP) as Shape[];
add('lead', 'formations', 'Groups and formations', 'group', [['Shapes', String(shapes.length)], ['Needs', 'Two or more soldiers'], ['Groups', 'Up to 9'], ['Works in', 'The Long Siege, Survival and the Sandbox'], ['Pike wall ranks', m(STEP.wall[1]) + ' apart']], {
  what: 'Put soldiers in a group, move them with one order, and choose the shape they stand in.',
  how: ['Everyone in a formation has a place of their own. They walk there side by side, face the same way and close up when somebody falls. After a fight they come back to their place.', 'Pikes and big shields take the front, then swords, then bows. Masons stay at the back.', 'A wall and a square hold their ground and let the enemy come. The others step out to meet them.'],
  steps: ['Select several soldiers. [Drag a box around them, or double click one to take everyone of that kind.|Tap one, then use the buttons on the card to take more of them.]', '[Press Ctrl and a number, and they are that group. The number alone selects them again.|Press Group and they keep a number. Its button selects them again.]', 'Choose a shape, or press Next formation [({shape})|]. The small picture shows where people will stand.', '[Right click|Tap] the ground to send them there, or a raider to attack. [Drag with the right button to draw how wide the front should be. Hold Shift to give them several orders in a row.|Use the plus and minus buttons to change how wide they stand.]', 'Press Attack-move [({charge})|] before you pick the place, and they fight whoever they meet on the way. Stop [({stop})|] halts them, and Hold position [({stay})|] keeps them on the spot whoever comes near.'],
  good: ['Wall: two close ranks that hold a gap. With pikemen it is a pike wall', 'Line: one long rank for a wide front', 'Column: a narrow way or a gate', 'Wedge: pushing into a crowd', 'Square: raiders on every side', 'Loose: boulders and arrows, which then hit fewer people'],
  bad: ['Powder goblins love a close rank. Spread out when one comes', 'Turn the front toward the enemy. A wall is weak from behind', 'Narrow ground makes the ranks shorter and deeper'], also: ['pikeman', 'guard', 'powderGoblin', 'promotions'],
  know: { text: 'At Falkirk in 1298 William Wallace drew up his Scottish spearmen in a ring called a schiltron, behind stakes and ropes. It took archers and horsemen working together to break it.', source: 'Wikipedia, Schiltron', url: 'https://en.wikipedia.org/wiki/Schiltron' },
});
add('lead', 'promotions', 'Promotions', 'star', [['First promotion', `${XP[1]} XP`], ['Specialty', `Level ${CHOICE}, at ${XP[CHOICE - 1]} XP`], ['Highest level', `${XP.length}, at ${XP.at(-1)} XP`], ['Ranks', [...new Set(XP.map((_, i) => grade(i + 1)))].slice(1).join(', ')], ['Works in', 'The Long Siege and Survival']], {
  what: 'Soldiers who live through a fight learn from it. Each new level makes them better by itself, and once in their life you choose a specialty for them.',
  how: ['XP comes from what somebody does: bringing raiders down, helping with it, and repairs for a mason. Bigger raiders give more, and their pages say how much.', 'Levels 2 to 5 come without asking. An archer aims better, then shoots farther, then faster. Guards, knights and pikemen also last longer before they tire, and dwarves get more steam.', `At level ${CHOICE} you choose one of two specialties, and it is for good. An archer becomes a Marksman or takes up Volley. Each has a price: a Marksman shoots slower, and Volley is less accurate.`, `The levels after that suit the specialty. Level ${XP.length} brings an ability nobody else has.`],
  steps: ['Open Company between waves, or while the Long Siege is paused.', 'Whoever can choose a specialty is at the top of the list.', 'Read what both do and what they cost, then choose one. The panel goes on to the next defender.'],
  good: ['Keeping a few people alive for a long time', 'Archers with a view of the whole field, who earn quickly', 'A guard who holds the gate every wave'],
  bad: ['A soldier who falls takes everything learned along', 'A specialty waits until you choose it, and so do the levels after it. Look before each wave'], also: ['archer', 'guard', 'mason', 'formations'],
  know: { text: 'A knight took years to make. A boy could start as a page at seven or ten, became a squire at about fourteen, and was made a knight between eighteen and twenty-one.', source: 'World History Encyclopedia', url: 'https://www.worldhistory.org/article/1240/how-to-become-a-medieval-knight' },
});

// ---- wounds and morale ----
add('nerve', 'wounds', 'Wounds', 'people', [['One bad leg', `${100 * limpOf([bad('legL')])}% speed`], ['Two bad legs', `${100 * limpOf([bad('legL'), bad('legR')])}% speed`], ['Bad sword arm', `${gripOf([bad('armR')], false)} times slower`]], {
  what: 'Every hit lands somewhere. Where it lands changes what that person can still do.',
  how: ['A leg wound makes someone limp. An arm wound makes blows slower, and a bow harder to draw. Enough hits and they are out of the fight.', 'It works the same way for both sides.'],
  steps: ['[Click|Tap] anyone during a siege to see their wounds and how brave they feel.', 'An arrow caught on a shield is counted there, and costs nothing.', 'Caltrops always hit a leg.'],
  good: ['Slow them with caltrops, then shoot', 'A limping axeman takes longer to reach your wall', 'Rest your own wounded behind the line'],
  bad: ['In Survival your people keep their wounds until you pay to heal them', 'In the Long Siege wounds heal slowly, and faster near a healer. In all other yards everyone starts fresh'], also: ['caltrops', 'archer', 'morale'],
  know: { text: 'In 1403 the future Henry V, aged sixteen, was hit in the face by an arrow that went in about 15 centimetres. The surgeon John Bradmore designed a special tool to draw out the head, and the prince lived.', source: 'Folger Shakespeare Library', url: 'https://www.folger.edu/blogs/shakespeare-and-beyond/saving-prince-henry/' },
});
add('nerve', 'morale', 'Morale', 'hold', [['A captain steadies', 'within ' + CAPTAIN_RADIUS + ' m'], ['Your people', 'keep their nerve']], {
  what: 'Select someone to see their moodlets. A wound, a close call or a nearby fire can change how they feel. Frighten raiders enough and they turn and run.',
  how: ['Wounds, falls and close calls shake a fighter’s nerve. Worried fighters attack a little slower and miss more often. Scared fighters also hesitate before attacking. Nearby flames can scare them too.', 'Some fighters duck, some regroup with a nearby ally and others press on. Wounds and isolation make a retreat more likely. Zombies feel no fear. Whoever flees can still be caught: [right click|tap] him with soldiers selected and they run him down. Your own people have nowhere to run, so they fight on: only fire close by puts them off, and tiredness.'],
  steps: ['The first raiders turn round while others still come on.', 'Watch for raiders who regroup and come back. Another shock can send them running for good.', 'A nearby captain helps raiders recover. Once Inspired, they attack faster and aim better. Fear takes away that bonus.'],
  good: ['Let many things happen at once: a log roll, then arrows', 'Take out the captain first', 'Light the oil when they are close together'],
  bad: ['You do not have to kill everyone. In most yards driving them off wins as well', 'One frightening moment does more than a slow trickle'], also: ['captain', 'logroll', 'oil'],
  know: { text: 'At Hastings in 1066 a rumour went round that Duke William was dead, and his men began to run. He pushed back his helmet to show his face, and they turned and fought on.', source: 'English Heritage', url: 'https://www.english-heritage.org.uk/learn/1066-and-the-norman-conquest/what-happened-battle-hastings/' },
});
add('nerve', 'tiring', 'Tiring', 'hold', [['Pikeman', `${LASTS.pikeman} s with one raider close`], ['Guard', `${LASTS.guard} s`], ['Knight', `${LASTS.knight} s`], ['Relief knight', `${Math.round(DRIVE * 100)}% for each charge, on foot like a knight`], ['Full rest', `${REST} s away from raiders`]], {
  what: 'Raiders lose heart, but your own people never run. What wears them down is raiders close by. A thin line gives way under steady pressure, and a deep one lasts.',
  how: ['Stamina falls while raiders are within ' + NEAR.close + ' m, and faster with two or three at once. Below half they are winded: slower, and they miss a little more. Below a quarter they are spent. Then they strike far slower, miss often and leave themselves open, and a spent pikeman cannot stop a charge.', 'They get their breath back with no raider within ' + NEAR.rest + ' m. A wall or a shut gate between them counts as away. Shooting, repairs and walking cost nothing. In a formation the back ranks catch their breath behind the front, slowly.', `[Double right click where they should go, or press Run ({run}) when they are on the way|Tap twice where they should go], and they run there, ${Math.round((SPRINT.pace - 1) * 100)}% faster. That empties their stamina in ${Math.round(1 / SPRINT.cost)} s, for archers too, and once they are spent they walk the rest. Giants never run.`],
  steps: ['Select somebody. The ring at their feet empties as they tire. It goes from green to yellow to red.', 'A group shows the same as a small bar on its button.', '[Click|Tap] one person to read their stamina.'],
  good: ['Stand pikes three or four deep where most raiders come', 'Pull a tired group back before the bar is red, once a fresh one stands in the gap', 'Slow the raid with traps and arrows so that fewer reach the line at once'],
  bad: ['Knights hit hardest and tire soonest', 'One or two ranks in a gap hold a small raid, not a long one', 'Whoever runs to a fight arrives tired', 'Raiders do not tire this way. Break their morale instead', 'In the Long Siege everyone lasts twice as long, and in the challenges nobody tires'], also: ['pikeman', 'formations', 'morale'],
  know: { text: 'In 2011 researchers put people in copies of 15th century armour on a treadmill. Walking and running took more than twice as much energy as without it, partly because the legs carry their own share of the steel.', source: 'University of Leeds', url: 'https://www.leeds.ac.uk/news/article/2259/heavy-metal-hardens-battle' },
});

export const ENTRIES: readonly Entry[] = all;
/** The fasten tool opens the first kind of joint. */
export const entryOf = (id: string) => all.find(e => e.id === (id === 'fasten' ? 'rope' : /* the short stairs of older castles */ id === 'steps' ? 'stairs' : id)) ?? all[0];
/** Picks the words for a mouse or for a finger. */
export const words = (t: string, touch: boolean, own: Own = {}) => t.replace(/\[([^\]|]*)\|([^\]]*)\]/g, (_, a: string, b: string) => (touch ? b : a))
  .replace(/\(\{(\w+)\}\)|with \{(\w+)\}/g, (all, a?: string, b?: string) => { const k = hint(a ?? b, own); return k ? all.replace(/\{\w+\}/, k) : ''; }).replace(/ {2,}/g, ' ').replace(/ ([,.])/g, '$1');
