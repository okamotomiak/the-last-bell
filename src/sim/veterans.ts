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
  xp: number; picks: number[]; kills: number; assists: number; repairs: number;
  orcs: number; giants: number; dead: number; shots: number; fires: number; title?: string;
};
export const fresh = (): Career => ({ xp:0, picks:[], kills:0, assists:0, repairs:0, orcs:0, giants:0, dead:0, shots:0, fires:0 });
export const pending = (c?: Career) => c ? level(c.xp) - 1 - c.picks.length : 0;
export const depth = (c: Career | undefined, path: number) => c?.picks.filter(i => i === path).length ?? 0;
export const bonus = (c: Career | undefined, path: number) => {
  const n = depth(c,path);
  return n <= 3 ? n : 3 + (n - 3) * .5;
};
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
  if (Array.isArray(raw.picks)) c.picks = raw.picks.slice(0,level(c.xp)-1).filter(i => [0,1,2].includes(i));
  if (c.xp >= 80 && raw.title && titles.includes(raw.title)) c.title = raw.title;
  if (c.xp >= 80 && !c.title) gain(c,0,0);
  return c;
}
export function promote(c: Career, path: number, at: number): Career | undefined {
  if (![0,1,2].includes(path) || c.picks.length !== at || !pending(c)) return;
  return {...c,picks:[...c.picks,path]};
}
export const paths = {
  longbow: [['Steady hand','Keen eye','Marksman'],['Quick nock','Battle rhythm','Arrow storm'],['Far sight','High arc','Master bowyer']],
  archer: [['Sharpshooter','Hawk sight','Pinpoint'],['Quickdraw','Rapid volley','Rain of arrows'],['Lookout','Longshot','High ground']],
  crossbow: [['Steady aim','Giant hunter','Deadeye'],['Quick crank','Drilled reload','Fast hands'],['Bolt keeper','Salvager','Quartermaster']],
  guard: [['Shield drill','Iron guard','Hold the line'],['Riposte','Counterattack','Flurry'],['Sure strike','Duelist','Sword master']],
  knight: [['Plate training','Ironclad','Bulwark'],['Heavy swing','Battle rhythm','Onslaught'],['Leadership','Standard bearer','Rallying cry']],
  pikeman: [['Padded coat','Steady rank','Hold the lane'],['Quick thrust','Long reach','Hedge of points'],['Sure point','Beast hunter','Pike master']],
  griffinKnight: [['Barded wings','Steady seat','Ironclad'],['Swift blade','Battle rhythm','Onslaught'],['Sky banner','Rallying cry','Lord of the tower']],
  vanguard: [['Riveted plate','Stone skin','Mountain born'],['Quick valves','High pressure','Wrecking ball'],['Deep voice','Hold of the clan','Thane']],
  demolitionist: [['Riveted plate','Stone skin','Mountain born'],['Quick valves','Steady hands','Short fuse'],['Deep voice','Hold of the clan','Powder master']],
  mountainMage: [['Riveted plate','Stone skin','Mountain born'],['Deep breath','Rooted stance','Heart of the mountain'],['Deep voice','Hold of the clan','Voice of stone']],
  mason: [['Quick repairs','Master joiner','Restorer'],['Bucket line','Fire warden','Fire master'],['Thick gloves','Hard hat','Stone skin']],
};
export const LEADERSHIP = { radius: 5, speed: 5, accuracy: 3 };
export function effect(kind: Exclude<UnitKind,'villager'>, c: Career, path: number, survival = false) {
  const n = bonus({...c,picks:[...c.picks,path]},path);
  const rate = (pct:number,text:string) => Math.round(pct*n*10)/10 + '% ' + text;
  if (survival && kind === 'knight' && path === 2)
    return `Allies within ${LEADERSHIP.radius} m get +${rate(LEADERSHIP.speed,'attack speed')} and +${rate(LEADERSHIP.accuracy,'accuracy')}`;
  const armour = rate(7,'chance to block an incoming hit');
  if (kind === 'mason') return [rate(20,'faster repairs'),rate(25,'more water per splash'),armour][path];
  if (isBow(kind)) return [rate(10,'less aiming error'),rate(5,'shorter reload'),kind === 'archer' || kind === 'longbow' ? '+'+n+' m range' : rate(8,'chance to save a bolt')][path];
  if (kind === 'mountainMage') return [armour,rate(5,'less strength for each move'),rate(8,'less fear for allies within 5 m')][path];
  return [armour,rate(5,'shorter attack interval'),kind === 'guard' || kind === 'pikeman' ? rate(7,'higher melee hit chance') : rate(8,'less fear for allies within 5 m')][path];
}
