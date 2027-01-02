// Everything the animation room (?animations) can show: who there is, and what each of them can do by himself.
// The moves are the staged scenes of ?gallery, drawn by the same painter as a battle. A new unit needs a line in ACTORS, and lines in `own` for what only he can do.
// Everybody can also be seen in a battle that the real rules fight out, see fights.ts.
import { CRAFT, CRAFTS, HIT, RISES } from '../../sim/craft.ts';
import { INFERNAL_MELEE } from '../../sim/infernalStats.ts';
import type { Fighter, RaiderType, Scenario, UnitKind, V3 } from '../../sim/model.ts';
import { CALM } from '../../sim/model.ts';
import { FOLK, baseSpeed, bodyShape, isInfernalKind, isRaiderKind } from '../../sim/roster.ts';
import { SCENARIOS } from '../../sim/scenarios.ts';
import { ANIM, HZ, TUNE, tickOf } from '../../sim/tune.ts';
import { REEL, REELS } from '../../sim/vanguard.ts';
import type { Recording } from '../recording.ts';
import { infernalMove, wild, zombears } from './beastScene.ts';
import { crewScene } from './crewScene.ts';
import { dornakScene } from './dornakScene.ts';
import { fighterScene } from './fighterScene.ts';
import { golemScene } from './golemScene.ts';
import { limbScene } from './limbScene.ts';
import { reinforceScene } from './reinforceScene.ts';
import { Show, tip, type Anim } from './show.ts';

export interface Move {
  id: string; name: string;
  /** the heading it stands under */ group: string;
  /** the seconds of the scene that are shown, over and over */ from: number; to: number;
  make: () => Show;
}
export interface Actor {
  id: string; name: string;
  /** the heading it stands under */ group: string;
  /** what bodies of it are called in a recording, to follow it with the camera */ type: string;
  /** how tall it is, in metres */ tall: number;
}

/** One yard for all of them, so that going from one move to the next does not build the ground again. */
export const ROOM: Scenario = { ...SCENARIOS.sandbox, id: 'animation-room', name: 'Animations', weather: CALM, terrain: [], groups: [], impacts: [], /* out of the way of the camera */ bell: [0, -30, 0] };

const M = 'Moving', F = 'Fighting', W = 'Working', H = 'Hurt and falling';
const NAMES: Record<string, string> = {
  archer: 'Archer', longbow: 'Longbowman', guard: 'Guard', mason: 'Mason', crossbow: 'Crossbowman', knight: 'Knight', pikeman: 'Pikeman', griffinKnight: 'Griffin knight',
  vanguard: 'Dwarven Vanguard', demolitionist: 'Dwarven Demolitionist', mountainMage: 'Dwarven Mountain Mage', villager: 'Villager', shield: 'Shield bearer', ladder: 'Ladder carrier',
  dog: 'War dog', bear: 'Brown bear', crew: 'Siege crew', golem: 'Forest golem',
};
const TALL: Record<string, number> = { dog: .9, bear: 1.5, wyvern: 2, batSwarm: 1.6, griffinKnight: 2.7, mountedArcher: 2.7, reliefCavalry: 2.9, warhorse: 2.1, bayHorse: 2, griffin: 2, dornak: 4.4, giantEagle: 1.8, harpy: 1.9, infernalGolem: 6.4, pitLord: 4, siegeGiant: 4.2, golem: 4.8, troll: 3.5 };
const GROUPS: [string, string[]][] = [
  ['Castle', ['archer', 'longbow', 'crossbow', 'guard', 'knight', 'pikeman', 'mason', 'villager', 'griffinKnight', 'reliefCavalry', 'vanguard', 'demolitionist', 'mountainMage', 'dog', 'bear', 'giantEagle']],
  ['Raiders', ['footman', 'axeman', 'shield', 'ladder', 'bowman', 'captain', 'blackKnight', 'torch', 'crew', 'sapper', 'stealthGrappler', 'mountedArcher']],
  ['Fantasy', ['orc', 'orcbow', 'troll', 'warg', 'golem', 'siegeGiant', 'dornak', 'powderGoblin', 'necromancer', 'harpy', 'wyvern', 'batSwarm', 'zombie', 'zombear']],
  ['Infernal Host', ['imp', 'hellhound', 'cinderborn', 'chainFiend', 'gargoyle', 'succubus', 'hellsmith', 'infernalGolem', 'soulReaper', 'pitLord']],
  ['Mounts', ['warhorse', 'bayHorse', 'griffin']],
];
const ENGINES: [string, string, string][] = [['catapult', 'Catapult', 'catapult'], ['trebuchet', 'Trebuchet', 'trebuchet'], ['ballista', 'Ballista', 'ballista'], ['mangonel', 'Mangonel', 'mangonel'], ['volley', 'Volley cart', 'volley'], ['ram', 'Ram', 'ram'], ['tower', 'Siege tower', 'tower'], ['bastion', 'Stone siege tower', 'bastion']];
const tallOf = (id: string) => { if (TALL[id]) return TALL[id]; const { r, hh } = bodyShape(id as Fighter); return 2 * (r + hh) + .1; };
export const ACTORS: readonly Actor[] = [
  ...GROUPS.flatMap(([group, ids]) => ids.map((id): Actor => ({ id, group, name: NAMES[id] ?? FOLK[id as RaiderType].name, type: id === 'dog' || id === 'bear' ? 'warg' : id, tall: tallOf(id) }))),
  ...ENGINES.map(([id, name, type]): Actor => ({ id: `${id}Engine`, name, group: 'Engines and crews', type, tall: id === 'bastion' ? 7 : id === 'tower' ? 5.5 : id === 'trebuchet' ? 4.5 : 2.4 })),
];
export const actorOf = (id: string) => ACTORS.find(a => a.id === id);

const HOME = new Set(GROUPS[0][1]), BOWS = new Set(['archer', 'longbow', 'bowman', 'orcbow']), DWARFS = new Set(['vanguard', 'demolitionist', 'mountainMage']);
/** Those who stand and fight on two legs like a man, and do a man's work. */
const FOOT = new Set(['archer', 'longbow', 'crossbow', 'guard', 'knight', 'pikeman', 'mason', 'villager', 'vanguard', 'demolitionist', 'mountainMage', 'footman', 'axeman', 'shield', 'ladder', 'bowman', 'captain', 'blackKnight', 'torch', 'crew', 'orc', 'orcbow', 'sapper', 'stealthGrappler', 'necromancer', 'powderGoblin', 'troll', 'zombie', 'siegeGiant']);
/** On foot, and nothing of a man's work means something else on them: see DOES, REEL, CRAFT and CLUBS. */
const PLAIN = new Set(['archer', 'longbow', 'guard', 'knight', 'mason', 'villager', 'footman', 'axeman', 'shield', 'ladder', 'bowman', 'captain', 'blackKnight', 'torch', 'crew', 'orc', 'orcbow']);

const show = () => new Show(ROOM), sideOf = (id: string) => (HOME.has(id) ? 'home' as const : 'raid' as const), smooth = (u: number) => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };
/** One body of a kind, its soles on the ground. */
function alone(id: string, f?: Anim, yaw = 0, g = show()) { const { r, hh } = bodyShape(id as Fighter); return { g, who: g.body('unit', id as RaiderType | UnitKind, sideOf(id), [r, hh, r], [0, r + hh, 0], yaw, f) }; }
/** Does one thing over and over, `every` ticks each. rest: ticks of standing in between. */
const does = (id: string, code: number, every: number, rest = 0) => () => alone(id, (t, a) => { const n = t * HZ; if (n < 0) return; const k = n % (every + rest); if (k < every) a[8] = code + Math.min(.995, k / every); }).g;
/** The mage at work on a stone, which goes where the real one would. */
const stone = (k: 'heave' | 'hurl' | 'catch' | 'hold' | 'lower' | 'aside') => () => {
  const g = does('mountainMage', CRAFT[k], CRAFTS[k], k === 'hold' ? 0 : 30)(), goes = CRAFTS[k] * HIT, ROUND = CRAFTS[k] + (k === 'hold' ? 0 : 30), R = .36, NEAR = 1.15, HIGH = 1.35;
  for (let i = 0; i < 4; i++) g.body('boulder', undefined, 'home', [R, R, R], [0, 0, 0], 0, (t, a) => { // another one each time round
    const n = Math.min(ROUND, Math.max(0, t * HZ - i * ROUND)), s = (n - goes) / HZ; let p: V3;
    if (k === 'heave') p = s < 0 ? [0, -.5 + (HIGH + .5) * smooth(n / RISES), NEAR] : [0, HIGH + 2 * s - 4.9 * s * s, NEAR + 15 * s];
    else if (k === 'hurl') p = s < 0 ? [0, HIGH, NEAR - .5 * smooth(n / goes)] : [0, HIGH + 2 * s - 4.9 * s * s, NEAR - .5 + 15 * s];
    else if (k === 'catch') p = s < 0 ? [0, HIGH - s * 1.5, NEAR - s * 11] : [0, HIGH, NEAR];
    else if (k === 'hold') p = [0, HIGH + .06 * Math.sin(t * 2.2), NEAR];
    else if (k === 'lower') p = [0, R + (HIGH - R) * (1 - smooth(n / goes)), NEAR];
    else p = s < 0 ? [0, HIGH - s, 1.5 - s * 13] : [s * 9, HIGH + s - 4.9 * s * s, 1.5 - s * 8];
    if (p[1] < (k === 'heave' && s < 0 ? -1 : R)) p[1] = R; [a[0], a[1], a[2]] = p;
  }, { born: i ? tickOf(i * ROUND / HZ) : 0, died: tickOf((i + 1) * ROUND / HZ) }); return g;
};
/** Goes past at so many metres a second. */
const goes = (id: string, v: number, code = 0) => () => alone(id, (t, a) => { a[2] += Math.max(-1, t) * v - v * 2; a[8] = code; }).g;
/** Struck dead at one second. back: thrown on his back, otherwise he drops on his face. */
const dies = (id: string, how: 'cut' | 'arrow' | 'blow', back: boolean) => () => {
  const { r, hh } = bodyShape(id as Fighter), { g, who } = alone(id, (t, a) => {
    const s = t - 1; if (s < 0) return; const lie = smooth(s / .65) * Math.PI / 2; tip(a, [1, 0, 0], back ? -lie : lie); a[1] = r + hh * Math.cos(lie); a[2] += (back ? -1 : 1) * hh * .6 * Math.sin(lie); a[8] = ANIM.down; a[9] = 0;
  });
  g.wound(1, who, 'body', how, { last: true, yaw: back ? Math.PI : 0 }); g.at(1, 'down', who, [0, r + hh, 0]); return g;
};
/** Walks on with a wound. */
const limps = (id: string, part: 'legL' | 'armR' | 'body') => () => { const { g, who } = alone(id, (t, a) => { a[2] += Math.max(0, t) * .8 - 2; a[9] = .5; }); g.wound(-1, who, part, part === 'body' ? 'arrow' : 'cut'); return g; };
/** Up a ladder against a wall, hand over hand, at the pace of a battle. */
const climbs = (id: string) => () => {
  const g = show(), high = 3, n = g.pieces.length; for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) g.put('stone', (i - 1.5) * .91, 1, 0, { y: .25 + j * .502 }); g.tie('mortar', g.pieces.slice(n).map(p => p.id));
  g.body('ladder', 'ladder', sideOf(id), [.55, 4.2, .1], [0, 2.05, .48], 0, (_, a) => tip(a, [1, 0, 0], .06)); return alone(id, (t, a) => { const up = Math.max(0, t) * 1.1 % high; a[1] += up + .1; a[2] += .05 + up * .04; a[8] = ANIM.climb + Math.min(.995, up * .8 % 1); }, 0, g).g;
};

type Line = [id: string, name: string, group: string, from: number, to: number, make: () => Show];
const fighter = (id: string, what: string) => () => fighterScene(show(), `${id}-${what}`), unit = (only: string) => () => reinforceScene(show(), only);
/** As fast as it goes in a battle when nothing holds it up. */
const paceOf = (id: string) => (isRaiderKind(id) ? baseSpeed(TUNE.raiderSpeed, FOLK[id].pace, bodyShape(id).size) : 2);

function foot(id: string): Line[] {
  const plate = id === 'knight' || id === 'blackKnight', bow = BOWS.has(id), works = PLAIN.has(id), armed = !bow && id !== 'crossbow' && id !== 'siegeGiant' && id !== 'stealthGrappler' && id !== 'necromancer' && id !== 'powderGoblin';
  return [
    ['stand', 'Stand', M, 0, 8, fighter(id, 'stand')], ['walk', 'Walk', M, 0, 5, fighter(id, 'walk')], ...(['troll', 'siegeGiant'].includes(id) ? [] : [['run', 'Run', M, 0, 3, fighter(id, 'run')] as Line]),
    ...(['troll', 'siegeGiant', 'zombie'].includes(id) ? [] : [['crawl', 'Crawl under a beam', M, 0, 6, fighter(id, 'crawl')] as Line]),
    ...(works ? [['climb', 'Climb a ladder', M, 0, 2.7, climbs(id)] as Line] : []),
    ...(bow ? [['shoot', 'Shoot', F, 0, 5.4, fighter(id, 'work')] as Line] : []),
    ...(armed || bow ? [['duel', 'Strike at somebody with a shield', F, .6, 7, fighter(id, 'duel')], ['open', 'Strike at somebody without a shield', F, .6, 7, fighter(id, 'open')]] as Line[] : []),
    ...(armed && !DWARFS.has(id) && id !== 'zombie' && id !== 'troll' ? [['bout', 'Trade blows', F, .6, 9, fighter(id, 'bout')] as Line] : []),
    ...(plate ? [['finish', 'Throw down one in plate and finish him', F, .4, 7, fighter(id, `finish-${id === 'knight' ? 'blackKnight' : 'knight'}`)] as Line] : []),
    ...(id === 'zombie' ? [] : [['block', 'Hold off blows', F, .6, 5, fighter(id, 'block')] as Line]),
    ...(id === 'axeman' || id === 'orc' ? [['hew', 'Chop wood', W, .8, 12, fighter(id, 'hew')] as Line] : []),
    ...(armed && !bow ? [['chop', 'Strike at a wall or a post', W, 0, 3.6, fighter(id, 'work')] as Line] : []),
    ...(works ? [
      ['push', 'Push', W, 0, 4, does(id, ANIM.push, 80)], ['crank', 'Wind an engine', W, 0, 4, does(id, ANIM.crank, 80)], ['carry', 'Carry a load', W, 0, 4, goes(id, 1.2, ANIM.carry)], ['throw', 'Throw a stone down', W, 0, 4, does(id, ANIM.throw, 60)],
      ['pull', 'Pull a rope', W, 0, 4, does(id, ANIM.pull, 60)], ['ring', 'Take the bell', W, 0, 4, does(id, ANIM.capture, 60)], ...(sideOf(id) === 'home' ? [['repair', 'Repair', W, 0, 4, does(id, ANIM.repair, 60)] as Line] : []),
      ['cover', 'Kneel in cover', M, 0, 4, does(id, ANIM.shield, 120)], ['cower', 'Cower', M, 0, 4, does(id, ANIM.cower, 90)],
    ] as Line[] : []),
    ['hit', 'Get hit', H, .6, 5, fighter(id, 'hit')],
    ...(['troll', 'siegeGiant'].includes(id) ? [] : [['limp', 'Walk with a cut leg', H, 0, 5, limps(id, 'legL')], ['armhurt', 'Walk with a cut arm', H, 0, 5, limps(id, 'armR')]] as Line[]),
    ['fall', 'Fall on the back and get up', H, .4, 5, fighter(id, 'fall')], ['fallface', 'Fall on the face and get up', H, .4, 5, fighter(id, 'fall-face')],
    ['burn', 'Run on fire', H, .4, 5, fighter(id, 'burn-run')], ['burndie', 'Burn to death', H, .4, 7, fighter(id, 'burn-die')],
    ['diefront', 'Die, cut down from in front', H, .4, 5, dies(id, 'cut', true)], ['dieback', 'Die, cut down from behind', H, .4, 5, dies(id, 'cut', false)], ['diearrow', 'Die, shot', H, .4, 5, dies(id, 'arrow', true)],
  ];
}
/** A beast, a flyer or a horse out of reinforceScene.ts. */
const creature = (key: string, name: string, more: Line[] = []): Line[] => [['stay', name, M, 0, 8, unit(`${key}-stay`)], ['go', FLYING.has(key) ? 'Fly past' : key === 'griffin' || key === 'wyvern' ? 'Walk, take off, fly and land' : 'Walk, then gallop', M, 0, key === 'griffin' || key === 'wyvern' ? 8 : 7, unit(`${key}-go`)], ...more, ['die', 'Die', H, .4, 5, unit(`${key}-die`)]];
const FLYING = new Set(['eagle', 'bat', 'harpy']);
const host = (id: string): Line[] => {
  if (!isInfernalKind(id)) return []; const blow = INFERNAL_MELEE[id].ticks / HZ, act = (move: string, v = 0) => () => infernalMove(show(), id, move, v), big = id === 'infernalGolem', strike = id === 'gargoyle' ? .9 : blow;
  return [
    ['stand', 'Stand', M, 0, 8, act('idle')], ['walk', 'Walk', M, 0, big ? 7 : 5, act('walk', Math.min(1.3, paceOf(id)))], ['run', 'At the pace of a battle', M, 0, big ? 7 : 4, act('walk', paceOf(id))],
    ...(big || id === 'hellhound' || id === 'pitLord' ? [] : [['crawl', 'Crawl', M, 0, 6, fighter(id, 'crawl')] as Line]), ...(['infernalGolem', 'hellhound'].includes(id) ? [] : [['climb', 'Climb a ladder', M, 0, 2.7, climbs(id)] as Line]),
    ['strike', 'Strike', F, .8, 1 + strike * 2, act('strike', strike)], ['ring', 'Take the bell', W, 1, 5, act('capture', 2)],
    ['hit', 'Get hit', H, .5, 3, act('hit')], ['fall', 'Fall', H, .5, 4, act('fall')], ['rise', 'Get up', H, .5, 4, act('rise')], ['die', 'Die', H, .5, 6, act('death')],
  ];
};

const WILD = (k: 'dog' | 'bear', more: Line[]): Line[] => [['stand', 'Stand', M, 0, 8, () => wild(ROOM, `${k}idle`)], ['walk', 'Walk', M, 0, 6, () => wild(ROOM, `${k}walk`)], ['run', 'Run', M, 0, 5, () => wild(ROOM, `${k}run`)], ['gaits', 'Walk, trot, run and stop', M, 0, 10, () => wild(ROOM, `${k}gaits`)], ...more, ['limp', 'Walk with a wound', H, 0, 6, () => wild(ROOM, `${k}hurt`)], ['die', 'Die', H, .4, 5, () => wild(ROOM, `${k}death`)]];
const torn = (what: string) => () => limbScene(show(), what), bear = (what: string) => () => zombears(ROOM, what), dornak = (what: string) => () => dornakScene(show(), what), golem = (what: string) => () => golemScene(show(), what);
const rider = (key: string, more: Line[]): Line[] => [['go', key === 'elf' ? 'Trot, take off, fly and land' : 'Ride past', M, 0, 7, unit(`${key}-go`)], ...more, ['die', 'Die in the saddle', H, .4, 5, unit(`${key}-die`)]];

/** What only this one does, or does in his own way. */
const own: Record<string, () => Line[]> = {
  longbow: () => [['rain', 'Shoot high', F, 0, 6.4, fighter('longbow', 'rain')]],
  crossbow: () => [['drill', 'Shoot, wind and load', F, 0, 9, unit('crossbow-drill')], ['setdown', 'Carry his shield there and set it down', M, 0, 7, unit('crossbow-go')], ['behind', 'Die behind his shield', H, 3.4, 8, unit('crossbow-die')]],
  pikeman: () => [['pikes', 'Four of them against a warg', F, 0, 9, unit('pikes')], ['march', 'Four of them march and set their pikes', M, 0, 9, unit('pikemarch')]],
  torch: () => [['light', 'Set something alight', W, 0, 4, fighter('torch', 'light')]],
  shield: () => [['wall', 'Walk with the shield up', M, 0, 5, goes('shield', .9, ANIM.wall + .5)], ['roof', 'Walk with the shield overhead', M, 0, 5, goes('shield', .9, ANIM.roof + .5)]],
  villager: () => [['work', 'Work in the village', W, 0, 4.4, does('villager', ANIM.work, 66)], ['water', 'Carry water', W, 0, 5, goes('villager', 1.2, ANIM.water)]],
  vanguard: () => [['aim', 'Aim the cables', F, 0, 2.2, does('vanguard', REEL.aim, REELS.aim, 30)], ['smash', 'Both axes from the cables', F, 0, 3, does('vanguard', REEL.smash, REELS.smash, 30)], ['flip', 'Flip away', F, 0, 3, does('vanguard', REEL.flip, REELS.flip, 30)], ['alight', 'Come down', M, 0, 3, does('vanguard', REEL.alight, REELS.alight, 30)], ['cling', 'Hack at a neck', F, 0, 4, does('vanguard', REEL.cling, REELS.cling, 20)], ['big', 'Fight a troll on foot', F, .6, 7, fighter('vanguard', 'open-troll')]],
  demolitionist: () => [['aim', 'Aim the cables', F, 0, 2.2, does('demolitionist', REEL.aim, REELS.aim, 30)], ['alight', 'Come down', M, 0, 3, does('demolitionist', REEL.alight, REELS.alight, 30)], ['big', 'Fight a troll on foot', F, .6, 7, fighter('demolitionist', 'open-troll')]],
  mountainMage: () => (['heave', 'hurl', 'catch', 'hold', 'lower', 'aside'] as const).map((k, i): Line => [k, ['Raise and throw a rock', 'Throw back what he caught', 'Catch a stone', 'Hold a stone in the air', 'Let it down', 'Turn a stone aside'][i], F, 0, (CRAFTS[k] + (k === 'hold' ? 0 : 30)) * 2 / HZ, stone(k)]),
  griffinKnight: () => [...rider('elf', [['spear', 'Spear somebody who stands', F, .6, 6, unit('elf-spear')], ['stab', 'Spear somebody who lies there', F, .6, 6, unit('elf-stab')], ['strike', 'Strike from the saddle', F, 0, 5, unit('elf-strike')], ['charge', 'Lance down', F, 0, 4, unit('elf-charge')], ['foot', 'Fight on foot', F, 0, 4.8, unit('elf-foot')], ['hit', 'Get hit in the saddle', H, .6, 4, unit('elf-hit')]])],
  reliefCavalry: () => rider('relief', [['charge', 'Charge with the lance', F, 0, 4, unit('relief-charge')], ['strike', 'Strike from the saddle', F, 0, 4.8, unit('relief-strike')], ['foot', 'Fight on foot', F, 0, 4.8, unit('relief-foot')]]),
  mountedArcher: () => rider('archer', [['shoot', 'Shoot from the saddle', F, 0, 5.8, unit('archer-shoot')], ['foot', 'Fight on foot', F, 0, 4.8, unit('archer-foot')]]),
  dog: () => WILD('dog', [['trot', 'Trot', M, 0, 6, () => wild(ROOM, 'dogtrot')], ['bite', 'Bite', F, .5, 7, () => wild(ROOM, 'dogbite')]]),
  bear: () => WILD('bear', [['charge', 'Charge and maul', F, .5, 8, () => wild(ROOM, 'bearcharge')], ['swipe', 'Swipe', F, .5, 7, () => wild(ROOM, 'bearswipe')], ['leg', 'Lose a foreleg', H, 0, 11, torn('bearleg')], ['hind', 'Lose a hind leg', H, 0, 11, torn('bearhind')], ['head', 'Lose the head', H, 0, 8, torn('bearhead')]]),
  giantEagle: () => creature('eagle', 'Hover', [['dive', 'Dive', F, -.5, 2.4, unit('eagle-dive')]]),
  harpy: () => creature('harpy', 'Hover', [['rake', 'Rake somebody in passing', F, 0, 4, unit('harpy-rake')], ['grab', 'Seize somebody', F, 0, 5, unit('harpy-grab')], ['carry', 'Carry somebody off', F, 0, 5, unit('harpy-carry')], ['robbed', 'Lose her prey to an eagle', F, 0, 4, unit('harpy-robbed')]]),
  batSwarm: () => creature('bat', 'Hover', [['swarm', 'Five of them around an archer', F, 0, 8, unit('bat-swarm')]]),
  wyvern: () => creature('wyvern', 'Stand', [['bite', 'Bite', F, .6, 5.2, unit('wyvern-bite')], ['shove', 'Shove an engine', F, .6, 5.2, unit('wyvern-shove')]]),
  griffin: () => creature('griffin', 'Stand', [['bite', 'Bite', F, .6, 5.2, unit('griffin-bite')]]), warhorse: () => creature('warhorse', 'Stand'), bayHorse: () => creature('horse', 'Stand'),
  stealthGrappler: () => [['sneak', 'Creep up', M, 0, 6, unit('grappler-crawl')], ['cast', 'Throw the hook', F, 0, 4, unit('grappler-cast')], ['rope', 'Climb the rope', M, 0, 5, unit('grappler-climb')], ['over', 'Up over the edge of a wall', M, 0, 4, unit('grappler-over')], ['knife', 'Throw a knife', F, 0, 4.4, unit('grappler-knife')], ['strike', 'Strike', F, 0, 3.6, unit('grappler-strike')]],
  sapper: () => [['post', 'Take the pick to a post', W, 0, 4, unit('sapper-post')], ['fight', 'Fight a guard', F, .6, 7, unit('sapper-fight')]],
  powderGoblin: () => [['goblingo', 'Run with the keg', M, 0, 4, unit('goblin-go')], ['fuse', 'Light the fuse', F, 0, 4, unit('goblin-fuse')]],
  necromancer: () => [['bell', 'Ring the cracked bell', W, 0, 7, unit('necro-ring')], ['strike', 'Strike', F, 0, 3.6, unit('necro-strike')]],
  siegeGiant: () => [['lift', 'Lift a stone and throw it', F, 0, 5.4, unit('giant-lift')], ['club', 'Pick up a post and break a wall with it', F, .4, 11, unit('giant-club')], ['smash', 'Club on one man', F, .4, 11, unit('giant-smash')], ['sweep', 'Club at several men', F, .4, 11, unit('giant-sweep')], ['pound', 'Fists on a wall', F, .6, 8, unit('giant-pound')], ['low', 'Fists on a low wall', F, .6, 8, unit('giant-low')]],
  troll: () => [['swing', 'Swing the club, then twice in a row', F, .8, 10, fighter('troll', 'swing')], ['lostarm', 'Lose an arm and fight on', H, 0, 11, torn('trollarm')], ['lostleg', 'Lose a leg', H, 0, 11, torn('trollleg')], ['losthead', 'Lose the head', H, 0, 9, torn('trollhead')]],
  zombie: () => [['idle', 'Five stand about', M, 0, 8, fighter('zombie', 'idle')], ['crowd', 'Six come on at a walk', M, 0, 8, fighter('zombie', 'crowd')], ['rush', 'Six come on at a run', M, 0, 4, fighter('zombie', 'rush')], ['swarm', 'Five on one who cannot fight', F, .6, 10, fighter('zombie', 'swarm')], ['mob', 'Five on a guard', F, .6, 10, fighter('zombie', 'mob')], ['hurt', 'Without an arm, a leg, and worse', H, 0, 9, fighter('zombie', 'hurt')]],
  zombear: () => [['stand', 'Stand', M, 0, 8, bear('stand')], ['walk', 'Walk', M, 0, 9, bear('walk')], ['approach', 'Run up', M, -1.4, 4, bear('approach')], ['climb', 'Climb a wall', M, 0, 8, bear('climb')], ['attack', 'Attack a guard', F, 0, 8, bear('attack')], ['hunt', 'Over the wall after a mason', F, 0, 9, bear('hunt')], ['leg', 'Lose a hind leg', H, 0, 11, torn('zombearleg')], ['fore', 'Lose a foreleg', H, 0, 11, torn('zombearfore')], ['two', 'Lose two legs', H, 0, 11, torn('zombeartwo')], ['head', 'Lose the head', H, 0, 8, torn('zombearhead')], ['die', 'Die, one running and one on a wall', H, 0, 8, bear('death')]],
  warg: () => [['stand', 'Stand', M, 0, 8, () => alone('warg').g], ['walk', 'Walk', M, 0, 5, goes('warg', 1.3)], ['run', 'Run', M, 0, 3, goes('warg', paceOf('warg'))], ['bite', 'Bite a footman', F, .6, 5, fighter('guard', 'hit-warg')], ['leap', 'Leap', M, 0, 3, () => { const { r, hh } = bodyShape('warg'); return alone('warg', (t, a) => { const k = (t - 1) / .75; a[2] += -6 + Math.max(0, t) * 4.3; if (k > 0 && k < 1) { a[1] = r + hh + 4 * 1.1 * k * (1 - k); a[8] = ANIM.leap; } }).g; }], ['die', 'Die', H, .4, 5, dies('warg', 'cut', false)]],
  golem: () => [['stand', 'Stand', M, 0, 8, () => alone('golem').g], ['walk', 'Walk', M, 0, 8, goes('golem', paceOf('golem'))], ['strike', 'Strike', F, .6, 5, fighter('guard', 'hit-golem')], ['armshot', 'Arms shot off by ballistas', H, 0, 12.4, golem('armshot')], ['armless', 'Fight without arms', F, 0, 9, golem('armless')], ['mangonel', 'An arm knocked off by a stone', H, 0, 12, golem('mangonel')], ['trap', 'A leg knocked off by a log', H, 0, 12.4, golem('trap')], ['crawl', 'Crawl on without a leg', H, 0, 12.4, golem('crawl')], ['die', 'Die', H, 0, 12.4, golem('death')]],
  dornak: () => ([['graze', 'Stand', M, 0, 8], ['approach', 'Walk', M, 0, 8], ['charge', 'Charge', M, 0, 6], ['attack', 'Ram a wall', F, 0, 12], ['toss', 'Toss a footman', F, .5, 7], ['tail', 'Sweep with the tail', F, .5, 7], ['stomp', 'Stomp', F, .5, 8], ['bellow', 'Bellow', F, .5, 8], ['unloading', 'Kneel, let the bowmen off and rise', W, 0, 12.4], ['leaving', 'Settle and walk away', M, 0, 10], ['death', 'Die', H, 0, 9]] as [string, string, string, number, number][]).map(([id, name, group, from, to]): Line => [id, name, group, from, to, dornak(id)]),
  imp: () => [['vault', 'Vault', M, .8, 3.4, () => infernalMove(show(), 'imp', 'vault', 1)], ['repair', 'Repair', W, 1, 5, () => infernalMove(show(), 'imp', 'repair', 1)]],
  cinderborn: () => [['roll', 'Roll', M, .8, 3.4, () => infernalMove(show(), 'cinderborn', 'leap', 1)], ['swim', 'Swim', M, 1, 5, () => infernalMove(show(), 'cinderborn', 'water', 1)]],
  chainFiend: () => [['hook', 'Throw the hook and pull', F, .8, 4, () => infernalMove(show(), 'chainFiend', 'pull', 1.4)], ['push', 'Push', W, 1, 5, () => infernalMove(show(), 'chainFiend', 'push', 1.3)]],
  gargoyle: () => [['hover', 'Hover', M, 1, 5, () => infernalAir('hover')], ['fly', 'Fly', M, 0, 4, () => infernalAir('fly')], ['dive', 'Dive', F, 0, 3, () => infernalAir('dive')]],
  succubus: () => [['call', 'Call a victim', F, .8, 4, () => infernalMove(show(), 'succubus', 'shoot', 1.25)]],
  hellsmith: () => [['repair', 'Repair', W, 1, 5, () => infernalMove(show(), 'hellsmith', 'repair', 1)]],
  infernalGolem: () => [['throw', 'Throw an Imp', F, .8, 4, () => infernalMove(show(), 'infernalGolem', 'throw', 1.5)]],
  soulReaper: () => [['push', 'Push', W, 1, 5, () => infernalMove(show(), 'soulReaper', 'push', 1.3)], ['cower', 'Take a soul', F, .8, 4, () => infernalMove(show(), 'soulReaper', 'cower', 1.4)]],
};
/** The gargoyle in the air, with the codes its wings go by: see air.ts. */
function infernalAir(what: 'hover' | 'fly' | 'dive') {
  return alone('gargoyle', (t, a) => {
    if (what === 'hover') { a[1] += 1.6 + .06 * Math.sin(t * 4); a[8] = ANIM.wall + .6; return; }
    if (what === 'fly') { a[1] += 2; a[2] += t * 5 - 10; a[8] = ANIM.wall + .5; return; }
    const u = smooth(t / 1.4); a[1] += 4.5 - 3.9 * u; a[2] += Math.min(1.4, t) * 5 - 7 + Math.max(0, t - 1.4) * 4; if (t > 1.4) a[1] += (t - 1.4) * 1.6; a[8] = t < 0 ? ANIM.wall + .4 : t < 1.1 ? ANIM.roof + .6 : t < 1.6 ? ANIM.strike + .55 : ANIM.wall + .8;
  }).g;
}
const engine = (id: string): Line[] => [['work', id === 'ram' ? 'Roll up and strike' : id === 'tower' || id === 'bastion' ? 'Roll up' : 'Wind, load and shoot', W, 0, id === 'ram' ? 12 : id === 'tower' || id === 'bastion' ? 6 : 12, () => crewScene(show(), id)], ...(['ballista', 'volley'].includes(id) ? [['home', 'The castle’s own, with guards', W, 0, 12, () => crewScene(show(), `home${id}-guard`)] as Line] : [])];

/** The stretch of a long way that lies in the yard. Before and after it they would be inside the cliff. */
const INSIDE: Record<string, [number, number]> = { 'griffinKnight go': [.6, 7], 'reliefCavalry go': [.6, 7], 'reliefCavalry charge': [.6, 4], 'mountedArcher go': [.6, 7], 'mountedArcher shoot': [.6, 5.8], 'dog run': [1.3, 5], 'dog gaits': [1.5, 8.6], 'bear gaits': [2, 10], 'giantEagle go': [.7, 3.2], 'harpy go': [.8, 4.6], 'batSwarm go': [.8, 4.6], 'dornak charge': [0, 5] };
/** Moves the whole scene to one side, for the ones that would begin inside it. */
const aside = (make: () => Show, x: number) => () => { const g = make(); for (const e of g.extra) { const f = e.f; e.a[0] += x; if (f) e.f = (t, a) => { a[0] -= x; f(t, a); a[0] += x; }; } return g; };
const lists = new Map<string, readonly Move[]>();
/** What one of them can do, in the order it is listed. */
export function movesOf(id: string): readonly Move[] {
  let all = lists.get(id); if (all) return all;
  const lines = [...(FOOT.has(id) ? foot(id) : host(id)), ...(own[id]?.() ?? []), ...(id.endsWith('Engine') ? engine(id.slice(0, -6)) : [])], order = [M, F, W, H];
  all = lines.map(([move, name, group, from, to, make]) => { const [a, b] = INSIDE[`${id} ${move}`] ?? [from, to]; return { id: move, name, group, from: a, to: b, make: move === 'go' && ['wyvern', 'griffin', 'warhorse', 'bayHorse'].includes(id) ? aside(make, id === 'wyvern' || id === 'griffin' ? 3 : 4) : make }; }).sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group)); lists.set(id, all); return all;
}
/** The recording of a move. It is made again each time, as that takes a few milliseconds. */
export const record = (m: Move): Recording => Object.assign(m.make().make(Math.max(m.to + 1.6, 3)), { scenario: ROOM });
export const span = (m: Move): [number, number] => [tickOf(m.from), tickOf(m.to)];
