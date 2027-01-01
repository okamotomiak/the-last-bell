// Legacy service badges for old recordings. New promotions depend on experience.
import { isBlade, isBow, type UnitKind } from './model.ts';
export const RANKS = [{ at: 0, name: '' }, { at: 2, name: 'Seasoned' }, { at: 5, name: 'Veteran' }] as const;
export const rankOf = (held = 0) => held >= RANKS[2].at ? 2 : held >= RANKS[1].at ? 1 : 0;
export const rankName = (held?: number) => RANKS[rankOf(held)].name;
/** For a sentence: somebody is now ... */
export const rankWord = (held?: number) => ['', 'seasoned', 'a veteran'][rankOf(held)];
/** How a rank changes a fight: less time between blows or shots, a smaller aiming error, more blows that land. */
export const DRILL = [{ time: 1, spread: 1, hit: 1 }, { time: 0.95, spread: 0.88, hit: 1.08 }, { time: 0.9, spread: 0.76, hit: 1.16 }] as const;
/** How much faster a mason works. */
export const HANDY = [1, 1.25, 1.5] as const;
export const skillOf = (kind: UnitKind) => isBow(kind) ? 'Shoots straighter and faster' : isBlade(kind) ? 'Strikes faster and lands more blows' : kind === 'mason' ? 'Works faster' : '';
/** Read from a save, where anything can stand. */
export const readHeld = (n: unknown, most: number) => Number.isSafeInteger(n) && (n as number) > 0 ? Math.min(n as number, most) : undefined;

// held remains a service record and migration source. Only deeds earn XP.
export const XP = [0,8,20,36,56,80,108,140,176,216,260,310];
export const level = (xp: number) => XP.findLastIndex(n => xp >= n) + 1;
export const grade = (n: number) => n === 12 ? 'Legend' : n === 11 ? 'Master' : n >= 9 ? 'Champion' : n >= 7 ? 'Elite' : n >= 5 ? 'Veteran' : n >= 3 ? 'Seasoned' : n === 2 ? 'Trained' : 'Recruit';
export type Career = {
  xp: number; /** Which of the two specialties of their kind, once chosen at level 6. */ spec?: 0 | 1; kills: number; assists: number; repairs: number;
  orcs: number; giants: number; dead: number; shots: number; fires: number; title?: string;
};
export const fresh = (): Career => ({ xp:0, kills:0, assists:0, repairs:0, orcs:0, giants:0, dead:0, shots:0, fires:0 });
/** The one level at which the player chooses, and the one that brings the signature ability. */
export const CHOICE = 6, MASTER = XP.length;
export const pending = (c?: Career) => !!c && level(c.xp) >= CHOICE && c.spec === undefined;
const titles = ['the Orc Slayer','the Giant Killer','the Gravedigger','the Wet','the Builder','Eagle-Eye','the Unbreakable','the Steadfast','the Bold'];
export function gain(c: Career, xp: number, wounds: number) {
  const was = level(c.xp);
  c.xp = Math.min(310, c.xp + xp);
  if (!c.title && c.xp >= 80) {
    c.title = titles[c.giants ? 1 : c.dead > c.kills/2 ? 2 : c.orcs && c.orcs >= c.kills/3 ? 0 :
      c.fires >= 2 ? 3 : c.repairs >= 4 ? 4 : c.shots >= 10 && c.kills/c.shots >= .45 ? 5 :
      wounds >= 2 ? 6 : c.assists > c.kills ? 7 : 8];
  }
  return level(c.xp) > was;
}
export function readCareer(raw?: Career, held = 0): Career {
  const c = fresh();
  if (!raw) {
    c.xp = held >= 5 ? 56 : held >= 2 ? 20 : 0;
    return c;
  }
  for (const k of ['xp','kills','assists','repairs','orcs','giants','dead','shots','fires'] as const)
    if (Number.isSafeInteger(raw[k]) && raw[k] > 0) c[k] = Math.min(raw[k], k === 'xp' ? 310 : 1e8);
  // Saves from before specialties hold a list of picks. Those are dropped, and whoever is at level 6 chooses anew.
  if (level(c.xp) >= CHOICE && (raw.spec === 0 || raw.spec === 1)) c.spec = raw.spec;
  if (c.xp >= 80 && raw.title && titles.includes(raw.title)) c.title = raw.title;
  if (c.xp >= 80 && !c.title) gain(c,0,0);
  return c;
}
export const specialize = (c: Career, spec: number): Career | undefined =>
  pending(c) && (spec === 0 || spec === 1) ? {...c, spec} : undefined;

// ---- what levels bring ----
/** Counted in steps, each worth what GAIN says. A trade-off is a negative number of them. */
type Stat = 'aim'|'speed'|'hit'|'block'|'reach'|'save'|'wind'|'mend'|'water'|'ward'|'banner'|'blast'|/** steam a dwarf's boiler holds */ 'tank'|/** how fast it comes back */ 'boil';
/** Everything that is not a matter of steps. */
type Trait =
  | /** extra harm to everybody */ 'power' | /** extra harm to the biggest foes */ 'big' | /** arrows besides the first, every third shot */ 'twin'
  | /** captains and crews first */ 'hunts' | /** harm he strikes back with after a block */ 'riposte' | /** and that knocks them down */ 'knock'
  | /** steps of speed with no other soldier near */ 'alone' | /** steps of speed lost with one near */ 'crowd' | /** steps of hitting beside another pike */ 'rank'
  | 'cleave' | 'pin' | /** stays up once a wave */ 'last' | /** his banner reaches farther */ 'wide' | /** steps of speed and hitting without the barrel */ 'after'
  | /** works on with raiders closer */ 'bold' | /** a repair mends what is near as well */ 'mends' | /** how much of the fire near him never takes hold */ 'damp'
  | /** every third move costs a mage nothing */ 'free';
export type Mods = Record<Stat | Trait, number>;
export const GAIN = { aim:.1, speed:.05, hit:.07, block:.07, reach:1, save:.08, wind:.2, mend:.2, water:.25, ward:.05, banner:.05, bannerAim:.03, blast:.08, tank:10, boil:.1 } as const;
/** Metres: the banner, the banner of a master, those beside a shield, and who counts as company. */
export const AURA = { banner:5, wide:9, ward:2.5, company:3, damp:4 } as const;

export interface Specialty {
  name: string; icon: string; /** what they are for */ line: string; /** what it costs */ cost: string;
  base: Partial<Mods>; /** levels 7 to 11 */ gains: readonly [Stat,Stat,Stat,Stat,Stat];
  master: { name: string; line: string; mods: Partial<Mods> };
}
export type Trade = Exclude<UnitKind,'villager'>;
/** Levels 2 to 5. Nobody chooses these. */
export const DRILLS: Record<Trade, readonly [Stat,Stat,Stat,Stat]> = {
  longbow: ['reach','aim','speed','aim'], archer: ['aim','reach','speed','aim'], crossbow: ['aim','speed','save','aim'],
  guard: ['block','wind','hit','speed'], knight: ['block','wind','speed','block'], pikeman: ['hit','wind','block','speed'],
  griffinKnight: ['block','speed','hit','block'], vanguard: ['tank','block','boil','speed'], demolitionist: ['tank','block','boil','speed'],
  mountainMage: ['speed','block','aim','speed'], mason: ['mend','block','water','mend'],
};
const storm = { base: {speed:3,aim:-2}, gains: ['speed','aim','speed','speed','speed'] as const };
const lasts = (name: string) => ({ name, line: 'Once in every wave, a blow that would have finished him leaves him standing.', mods: {last:1} });
const banner = { base: {banner:2,speed:-3}, gains: ['banner','wind','banner','block','banner'] as const };
const flag = { line: `The banner reaches ${AURA.wide} m, and everyone in reach blocks more.`, mods: {wide:1,ward:2} };
const giants = (n: number) => ({ line: 'Trolls, giants and other huge foes take far more harm from every hit.', mods: {big:n} });
const wards = `People within ${AURA.ward} m block more hits.`, slower = 'Attacks slower.';
export const SPECIALTIES: Record<Trade, readonly [Specialty, Specialty]> = {
  archer: [
    { name:'Marksman', icon:'target', line:'Very accurate. Goes for captains and engine crews first.', cost:'Shoots slower.', base:{aim:2,speed:-3,hunts:1}, gains:['aim','reach','aim','reach','aim'], master:{ name:'Heartseeker', line:'Every arrow hits twice as hard.', mods:{power:1} } },
    { name:'Volley', icon:'timer', line:'Shoots much faster. Best against crowds.', cost:'Less accurate.', ...storm, master:{ name:'Rain of arrows', line:'Every third shot sends three arrows for the price of one.', mods:{twin:2} } }],
  longbow: [
    { name:'Long shot', icon:'eye', line:'Reaches farther than anybody else.', cost:'Shoots slower.', base:{reach:3,speed:-3}, gains:['aim','reach','aim','reach','aim'], master:{ name:'Bodkin point', line:'Every arrow hits twice as hard.', mods:{power:1} } },
    { name:'Storm', icon:'timer', line:'Shoots much faster. Best against crowds.', cost:'Less accurate.', ...storm, master:{ name:'Arrow storm', line:'Every third shot sends three arrows for the price of one.', mods:{twin:2} } }],
  crossbow: [
    { name:'Giant hunter', icon:'target', line:'Bolts do extra harm to trolls, giants and other huge foes.', cost:'Winds slower.', base:{big:1,speed:-3}, gains:['aim','save','aim','speed','aim'], master:{ name:'Giant’s bane', ...giants(2) } },
    { name:'Quick loader', icon:'gear', line:'Winds much faster.', cost:'Less accurate.', base:{speed:3,aim:-2}, gains:['speed','save','speed','aim','speed'], master:{ name:'Double string', line:'Every third shot sends a second bolt for free.', mods:{twin:1} } }],
  guard: [
    { name:'Shield wall', icon:'shield', line:wards, cost:slower, base:{ward:2,speed:-3}, gains:['ward','block','wind','ward','block'], master:lasts('Unbreakable') },
    { name:'Duelist', icon:'guard', line:'Strikes back after every blow he blocks.', cost:'Slower with other soldiers beside him.', base:{riposte:1,crowd:2}, gains:['hit','block','speed','wind','hit'], master:{ name:'Perfect riposte', line:'Striking back does twice the harm and knocks them down.', mods:{riposte:1,knock:1} } }],
  knight: [
    { name:'Banner', icon:'captain', line:`Allies within ${AURA.banner} m attack faster and hit more often.`, cost:slower, ...banner, master:{ name:'Rallying cry', ...flag } },
    { name:'Champion', icon:'knight', line:'Attacks much faster when he fights alone.', cost:'Slower with other soldiers beside him.', base:{alone:3,crowd:2}, gains:['speed','wind','speed','block','speed'], master:{ name:'Great cleave', line:'Every hit also strikes a second foe beside the first.', mods:{cleave:1} } }],
  pikeman: [
    { name:'Hedge', icon:'group', line:'Hits more often with another pikeman beside him.', cost:slower, base:{rank:3,speed:-3}, gains:['hit','block','wind','block','hit'], master:{ name:'Hold the lane', line:'Whoever he hits is stopped in their tracks.', mods:{pin:1} } },
    { name:'Beast hunter', icon:'target', line:'Extra harm to trolls, giants and other huge foes.', cost:'Blocks less.', base:{big:1,block:-1}, gains:['speed','hit','wind','hit','speed'], master:{ name:'Giant’s bane', ...giants(2) } }],
  griffinKnight: [
    { name:'Sky lance', icon:'target', line:'Hits more often with the spear.', cost:'Blocks less.', base:{hit:2,block:-2}, gains:['hit','speed','hit','speed','hit'], master:{ name:'Through and through', line:'Every hit does one more harm.', mods:{power:1} } },
    { name:'Sky banner', icon:'captain', line:`Allies within ${AURA.banner} m attack faster and hit more often.`, cost:slower, ...banner, master:{ name:'Lord of the tower', ...flag } }],
  vanguard: [
    { name:'Giant slayer', icon:'gear', line:'Extra harm to trolls, giants and other huge foes.', cost:'Blocks less.', base:{big:1,block:-2}, gains:['speed','boil','block','tank','speed'], master:{ name:'Mountain breaker', ...giants(2) } },
    { name:'Clan shield', icon:'shield', line:wards, cost:slower, base:{ward:2,speed:-3}, gains:['ward','block','tank','ward','boil'], master:lasts('Stone skin') }],
  demolitionist: [
    { name:'Powder master', icon:'fire', line:'His barrel does more harm to raiders and engines.', cost:'Blocks less.', base:{blast:3,block:-2}, gains:['blast','tank','blast','boil','blast'], master:{ name:'Thunder', line:'The blast does far more harm and reaches a quarter farther.', mods:{blast:4,wide:1} } },
    { name:'Rear guard', icon:'shield', line:'Attacks faster and hits more often once his barrel is gone.', cost:'Weaker blast.', base:{after:3,blast:-3}, gains:['block','hit','boil','speed','hit'], master:lasts('Mountain born') }],
  mountainMage: [
    { name:'Stonecaller', icon:'gear', line:'Every move takes less strength, and he throws straighter.', cost:'Blocks less.', base:{speed:2,aim:1,block:-1}, gains:['aim','speed','aim','speed','speed'], master:{ name:'Heart of the mountain', line:'Every third move costs him no strength.', mods:{free:1} } },
    { name:'Warden', icon:'shield', line:wards, cost:'Every move takes more strength.', base:{ward:2,speed:-3}, gains:['ward','block','speed','ward','block'], master:lasts('Rooted stance') }],
  mason: [
    { name:'Restorer', icon:'hammer', line:'Repairs faster and works on with raiders closer.', cost:'Worse at putting out fires.', base:{mend:2,bold:1,water:-2}, gains:['mend','block','mend','block','mend'], master:{ name:'Master builder', line:'Finishing a repair also mends the pieces around it.', mods:{mends:1} } },
    { name:'Fire warden', icon:'fire', line:`Puts out fires faster. Wood within ${AURA.damp} m catches fire half as often.`, cost:'Repairs slower.', base:{water:2,damp:.5,mend:-2}, gains:['water','block','water','mend','water'], master:{ name:'Fire master', line:`Wood within ${AURA.damp} m of him cannot catch fire.`, mods:{damp:.5} } }],
};
export const NOTHING: Readonly<Mods> = Object.freeze({ aim:0,speed:0,hit:0,block:0,reach:0,save:0,wind:0,mend:0,water:0,ward:0,banner:0,blast:0,tank:0,boil:0,
  power:0,big:0,twin:0,hunts:0,riposte:0,knock:0,alone:0,crowd:0,rank:0,cleave:0,pin:0,last:0,wide:0,after:0,bold:0,mends:0,damp:0,free:0 });
const worked = new Map<string, Readonly<Mods>>();
/** Everything somebody's levels and specialty add up to. Worked out once for each, as it is asked for on every blow. */
export function mods(kind: string | undefined, c?: Career): Readonly<Mods> {
  if (!c || !kind || c.xp < XP[1] || !Object.hasOwn(DRILLS,kind)) return NOTHING;
  const lv = level(c.xp), spec = lv >= CHOICE ? c.spec : undefined, key = kind+lv+(spec ?? '');
  let m = worked.get(key);
  if (!m) {
    const all: Mods = {...NOTHING}, add = (more: Partial<Mods>) => { for (const k of Object.keys(more) as (keyof Mods)[]) all[k] += more[k]!; };
    for (const k of DRILLS[kind as Trade].slice(0,lv-1)) all[k]++;
    if (spec !== undefined) {
      const s = SPECIALTIES[kind as Trade][spec]; add(s.base);
      for (const k of s.gains.slice(0,lv-CHOICE)) all[k]++;
      if (lv >= MASTER) add(s.master.mods);
    }
    worked.set(key, m = Object.freeze(all));
  }
  return m;
}
/** A gain in words, one step of it or as many as somebody has. Below zero it is what a specialty costs. */
export function stepText(kind: Trade, stat: Stat, steps = 1): string {
  const n = Math.abs(steps), up = steps > 0, more = up ? 'more' : 'less', faster = up ? 'faster' : 'slower', pct = (x: number) => Math.round(x*n*100)+'%', bow = isBow(kind);
  switch (stat) {
    case 'aim': return `${pct(GAIN.aim)} ${up ? 'less' : 'more'} aiming error`;
    case 'speed': return kind === 'mountainMage' ? `${pct(GAIN.speed)} ${up ? 'less' : 'more'} strength for each move` : `${pct(GAIN.speed)} ${faster} ${bow ? 'shots' : 'attacks'}`;
    case 'hit': return `${pct(GAIN.hit)} ${up ? 'more' : 'fewer'} hits`;
    case 'block': return `${pct(GAIN.block)} ${more} chance to block`;
    case 'reach': return `${GAIN.reach*n} m ${more} range`;
    case 'save': return `${pct(GAIN.save)} ${more} chance to save a bolt`;
    case 'wind': return `${pct(GAIN.wind)} ${more} stamina`;
    case 'mend': return `${pct(GAIN.mend)} ${faster} repairs`;
    case 'water': return `${pct(GAIN.water)} ${more} water per splash`;
    case 'ward': return `${pct(GAIN.ward)} ${more} blocking for those beside him`;
    case 'banner': return `${pct(GAIN.banner)} ${faster} attacks and ${pct(GAIN.bannerAim)} ${up ? 'better' : 'worse'} aim for allies near him`;
    case 'tank': return `${GAIN.tank*n} ${more} steam in the boiler`;
    case 'boil': return `${pct(GAIN.boil)} ${faster} steam`;
    case 'blast': return `${pct(GAIN.blast)} ${up ? 'stronger' : 'weaker'} blast`;
  }
}
/** What all of somebody's levels add up to so far, gains first and then what the specialty costs. The specialty's own abilities are not a matter of steps and stand on its card. */
export function gainsSoFar(kind: Trade, c?: Career): { stat: Stat; text: string; worse: boolean }[] {
  const m = mods(kind, c);
  return (Object.keys(GAIN) as (keyof typeof GAIN)[]).filter((k): k is Stat => k !== 'bannerAim' && m[k] !== 0)
    .map(stat => ({ stat, text: stepText(kind, stat, m[stat]), worse: m[stat] < 0 })).sort((a, b) => Number(a.worse) - Number(b.worse));
}
/** What level n brings somebody. */
export function levelText(kind: Trade, n: number, spec?: 0 | 1): string {
  if (n < 2) return '';
  if (n < CHOICE) return stepText(kind, DRILLS[kind][n-2]);
  const s = spec === undefined ? undefined : SPECIALTIES[kind][spec];
  if (n === CHOICE) return s ? s.name : 'Choose a specialty';
  return !s ? 'Follows the specialty' : n < MASTER ? stepText(kind, s.gains[n-CHOICE-1]) : s.master.name;
}
const PLURAL: Record<Trade, [string,string]> = { longbow:['longbowman','longbowmen'], archer:['archer','archers'], crossbow:['crossbowman','crossbowmen'], guard:['guard','guards'], knight:['knight','knights'], pikeman:['pikeman','pikemen'], griffinKnight:['griffin knight','griffin knights'], vanguard:['vanguard','vanguards'], demolitionist:['demolitionist','demolitionists'], mountainMage:['mountain mage','mountain mages'], mason:['mason','masons'] };
/** "4 archers and 1 guard levelled up". Empty when nobody did. */
export function risenText(kinds: readonly string[]): string {
  const n = new Map<Trade, number>();
  for (const k of kinds) if (Object.hasOwn(PLURAL,k)) n.set(k as Trade,(n.get(k as Trade) ?? 0)+1);
  const all = [...n].sort((a,b) => b[1]-a[1]).map(([k,x]) => x+' '+PLURAL[k][Number(x>1)]);
  return all.length ? (all.length > 1 ? all.slice(0,-1).join(', ')+' and '+all.at(-1) : all[0])+' levelled up' : '';
}
