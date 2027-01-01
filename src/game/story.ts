// Plain words from a recording or a scenario: what is coming, what threatens now, and why the bell was lost. Pure.
import { BUILDS, isBuild } from '../sim/fortifications.ts';
import { handsOf } from '../sim/belfry.ts';
import { fellShort, goalOf, goalText, taskText } from '../sim/goals.ts';
import { canSally } from '../sim/roster.ts';
import { isBow, raidBodies, rolls, DORNAK_RIDERS, INFERNAL_RIDERS, SPEC, UNIT_SPEC, cost, label, type Blueprint, type Kind, type RaiderType, type Fighter, type Scenario, type UnitKind, type V3 } from '../sim/model.ts';
import { DIALS, PRESETS, summarizeEvents, type RunSummary } from '../sim/simulator.ts';
import { HZ, QP, SETTLE, STRIDE, tickOf, timeOf, type EvType, type SimEvent } from '../sim/tune.ts';
import type { Rival } from '../sim/survival.ts';
import type { Army } from '../sim/armies.ts';
import type { Intel } from '../sim/scouting.ts';
import { chief, noticed, shunned, styleOf, type Castle, type Sight, type Style } from '../sim/commander.ts';
import { humanName } from './names.ts';
import { alive, capLeader, firstMove, frameAt, headTick, isFailure, noteAt, placeAt, rootId, since, type Recording } from './recording.ts';
import { realBreak, trapRead } from './trapRead.ts';

export interface Who { name: string; many: string; line: string }
export const RAIDERS: Record<Fighter, Who> = {
  imp: { name: 'Imp', many: 'imps', line: 'A little saboteur with a pick. Guard the posts that hold up your archers.' },
  hellhound: { name: 'Hellhound', many: 'hellhounds', line: 'Sits for one beat before it springs. Keep a fighter between it and your archers.' },
  cinderborn: { name: 'Cinderborn', many: 'cinderborn', line: 'Rushes your walls or a knot of troops. Shoot it before the fuse burns down.' },
  chainFiend: { name: 'Chain Fiend', many: 'chain fiends', line: 'Reels in a fighter on a hooked chain. Watch for the heel spurs digging in.' },
  gargoyle: { name: 'Gargoyle', many: 'gargoyles', line: 'Dives over the wall at exposed archers. Give them cover.' },
  succubus: { name: 'Succubus', many: 'succubi', line: 'Beckons a fighter and stops them attacking. Keep another fighter close.' },
  hellsmith: { name: 'Hellsmith', many: 'hellsmiths', line: 'Breaks walls and repairs the belfry on an Infernal Golem. Bring down the smith first.' },
  infernalGolem: { name: 'Infernal Golem', many: 'infernal golems', line: 'Hurls three Imps at occupied platforms. Break the belfry or put a roof over your archers.' },
  soulReaper: { name: 'Soul Reaper', many: 'soul reapers', line: 'Collects souls from the fallen to heal itself. Take it down before the ranks meet.' },
  pitLord: { name: 'Pit Lord', many: 'pit lords', line: 'Rallies the Host and swings a heavy axe. Aim your siege engines at him.' },
  knight: { name: 'Knight', many: 'knights', line: 'Closes in under plate armour and strikes hard with a longsword.' },
  pikeman: { name: 'Pikeman', many: 'pikemen', line: 'Levels a long pike at whatever comes head on. Two ranks stop a charge. Get beside them or shoot them.' },
  griffinKnight: { name: 'Griffin knight', many: 'griffin knights', line: 'Lands in the middle of your people and throws them flat, then spears whoever is still on the ground. Shoot it on the way in, and do not stand close together.' },
  vanguard: { name: 'Dwarven vanguard', many: 'dwarven vanguards', line: 'Fires steam cables into your giants, leaps at them on the winches and takes their limbs off with two axes, or hangs on their backs until the head is off. Catch them on the ground while the boiler fills.' },
  demolitionist: { name: 'Dwarven demolitionist', many: 'dwarven demolitionists', line: 'Has his steam cables pull him in beside your engines and giants, sets down a barrel of powder and is gone before it blows up. He has only one for each wave.' },
  mountainMage: { name: 'Dwarven mountain mage', many: 'dwarven mountain mages', line: 'Breaks rocks out of the ground and punches or kicks them at you, and stops your catapult stones in the air to send them back. Arrows, a rush of men, or more stones than he has strength for bring him down.' },
  reliefCavalry: { name: 'Relief knight', many: 'relief knights', line: 'Rides in when the horn is blown, gallops into the raiders from behind, and charges them again and again.' },
  giantEagle: { name: 'Giant eagle', many: 'giant eagles', line: 'Two come at a call. They take on a wyvern together, fight a harpy, snatch a captive back or strike exposed raiders, engine crews first. They stay until the wave is over.' },
  warhorse: { name: 'Warhorse', many: 'warhorses', line: 'Carries a relief knight.' },
  bayHorse: { name: 'Bay horse', many: 'bay horses', line: 'Carries a mounted archer.' },
  griffin: { name: 'Griffin', many: 'griffins', line: 'Carries a griffin knight.' },
  sapper: { name: 'Sapper', many: 'sappers', line: 'Digs a hole a few metres out and tunnels under your wall. Shoot him while he digs. After that only a mason or a heavy stone on the hole will stop him.' },
  stealthGrappler: { name: 'Grappler', many: 'grapplers', line: 'Crawls up unseen and climbs a rope where nobody stands watch. Carries three knives, then drops or ropes down inside. Cut the rope while they climb.' },
  mountedArcher: { name: 'Mounted archer', many: 'mounted archers', line: 'Circles out in the open and shoots on the move. Narrow ground stops the horse.' },
  batSwarm: { name: 'Bat swarm', many: 'bat swarms', line: 'Flies in the faces of archers who stand close together and spoils a volley. It hardly hurts anyone.' },
  powderGoblin: { name: 'Powder goblin', many: 'powder goblins', line: 'Runs at a crowd or a weak wall with a keg on its back. One hit in time puts the fuse out.' },
  siegeGiant: { name: 'Siege giant', many: 'siege giants', line: 'Picks up loose stone and throws it at the next wall, or crushes it and throws the pieces at a crowd. A fallen post becomes its club, and with nothing at hand it uses its fists. Clear the rubble.' },
  necromancer: { name: 'Necromancer', many: 'necromancers', line: 'Rings a cracked bell to raise the fallen of both sides, each once. Any hit breaks the ringing off.' },
  harpy: { name: 'Harpy', many: 'harpies', line: 'Hunts archers first and carries off whoever stands alone. Keep them in pairs.' },
  wyvern: { name: 'Wyvern', many: 'wyverns', line: 'Lands beside a ballista, mangonel or volley cart, scatters its crew and tears it apart. With no engine to go for, it glides in low and knocks people down in rows, from the side or from behind, where no pike points.' },
  longbow: { name: 'Longbowman', many: 'longbowmen', line: 'Shoots from long range and aims over walls at groups of raiders.' },
  archer: { name: 'Archer', many: 'archers', line: 'Finds a clear shot at your defenders and advances when the way is clear.' },
  guard: { name: 'Guard', many: 'guards', line: 'Advances behind a raised shield and fights for the bell.' },
  mason: { name: 'Mason', many: 'masons', line: 'Attacks the supports that block the way to the bell.' },
  crossbow: { name: 'Crossbow', many: 'crossbowmen', line: 'Fires a heavy bolt through shields, then winds the bow back behind a tall shield of his own.' },
  zombie: { name: 'Zombie', many: 'zombies', line: 'Never retreats. A crowd heaps itself up against your wall, however high, and climbs over. Break the foot of the heap to bring part of it down.' },
  zombear: { name: 'Zombie bear', many: 'zombie bears', line: 'Fast and dead. Its claws take it over any wall, up to towers and down inside. It swims a moat too, but slowly. It hunts the nearest person, not the bell.' },
  orcbow: { name: 'Orc archer', many: 'orc archers', line: 'Hangs back and shoots your people who have no cover.' },
  orc: { name: 'Orc', many: 'orcs', line: 'A quick axe fighter that hacks through timber when the road is blocked.' },
  warg: { name: 'Warg', many: 'wargs', line: 'A fast, leaping predator. It can clear low stonework and spring at defenders.' },
  troll: { name: 'Troll', many: 'trolls', line: 'Twice human height. Its club smashes wood and stone and sends whole ranks flying. Slow it with traps.' },
  golem: { name: 'Forest golem', many: 'forest golems', line: 'Nearly three times human height. Arrows glance off. Siege engines crack it. Its slam throws everyone near.' },
  dornak: { name: 'Dornak', many: 'dornaks', line: 'A huge, gentle grazer under a platform of bowmen. It breaks a way in and kneels to let them down. Without riders it goes home.' },
  footman: { name: 'Footman', many: 'footmen', line: 'Quick on their feet. They look for any gap and run for the bell.' },
  axeman: { name: 'Axeman', many: 'axemen', line: 'Cuts through posts, beams and gates. Stone stops them.' },
  shield: { name: 'Shield bearer', many: 'shield bearers', line: 'Six or more lock shields into a roofed block that arrows hardly get into. Break it with stones, bolts and pits.' },
  ladder: { name: 'Ladder carrier', many: 'ladder carriers', line: 'Climbs your walls. A guard can shove the ladder off.' },
  bowman: { name: 'Bowman', many: 'bowmen', line: 'Shoots your people from behind cover.' },
  blackKnight: { name: 'Black knight', many: 'black knights', line: 'Fights with a long sword in both hands. His plate turns arrows and knives.' },
  captain: { name: 'Captain', many: 'captains', line: 'Keeps the others brave and picks where to break in.' },
  crew: { name: 'Crew', many: 'crew', line: 'Works the engines, and joins the fight if their engine is lost.' },
  torch: { name: 'Torchbearer', many: 'torchbearers', line: 'Ignores the bell. Runs for farms, houses and wooden walls and sets them alight.' },
};
export const ENEMIES: Record<string, Who> = {
  catapult: { name: 'Catapult', many: 'catapults', line: 'Lobs a heavy stone every eight seconds. Its crew has no cover.' },
  trebuchet: { name: 'Trebuchet', many: 'trebuchets', line: 'Slow, and strong enough to break any wall.' },
  ballista: { name: 'Ballista', many: 'ballistas', line: 'Flat, fast bolts that split a log or knock out a stone.' },
  volley: { name: 'Volley cart', many: 'volley carts', line: 'Ten crossbows behind spiked boards. One volley knocks your people down and keeps the rest from shooting back.' },
  ram: { name: 'Ram', many: 'rams', line: 'Rolls up to a gate or a wooden wall and beats on it.' },
  tower: { name: 'Siege tower', many: 'siege towers', line: 'Rolls to your wall and drops a ramp on top.' },
  bastion: { name: 'Stone siege tower', many: 'stone siege towers', line: 'A siege giant pushes it to your wall while six orc archers shoot from inside. Its stone hardly burns.' },
};
/** One line about any piece, person or engine. */
export function about(id: string): { name: string; line: string } | null {
  if (isBuild(id)) return BUILDS[id];
  if (id === 'arch') return { name: 'Arch', line: SPEC.wedge.blurb };
  if (id.startsWith('raid:')) return ENEMIES[id.slice(5)] ?? RAIDERS[id.slice(5) as RaiderType] ?? null;
  const s = Object.hasOwn(SPEC, id) ? SPEC[id as Kind] : Object.hasOwn(UNIT_SPEC, id) ? UNIT_SPEC[id as UnitKind] : null; return s && { name: s.name, line: s.blurb };
}
export const countOf = (n: number, who: Who) => `${n} ${n === 1 ? who.name.toLowerCase() : who.many}`;
/** Seconds, or minutes and seconds once that reads better. */
export const clock = (s: number) => s >= 180 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : `${s < 0 ? '−' : ''}${Math.abs(s).toFixed(1)} s`;

// ---- before ----
export interface Coming { t: number; icon: string; text: string; many?: number }
export function raidCount(s: Scenario) {
  const troops = s.groups.reduce((n, g) => n + g.count * raidBodies(g.type), 0);
  const crew = (s.engines ?? []).reduce((n, e) => n + (e.crew ?? handsOf(e.type, e.storeys)), 0);
  return { troops, crew, total: troops + crew };
}

const STOREYS = ['', '', 'Two', 'Three', 'Four', 'Five', 'Six'];
/** Its name, with the height of a siege tower that is taller than the first size. */
export const engineName = (type: string, storeys?: number) => { const { name } = ENEMIES[type]; return storeys ? `${STOREYS[storeys]}-storey ${name.toLowerCase()}` : name; };
export function coming(s: Scenario): Coming[] {
  const out: Coming[] = s.groups.map(g => ({ t: g.t, icon: g.type ?? 'footman', text: countOf(g.count, RAIDERS[g.type ?? 'footman']) + (g.type === 'dornak' ? ', ' + DORNAK_RIDERS * g.count + ' riders' : g.type === 'infernalGolem' ? ', ' + INFERNAL_RIDERS * g.count + ' Imps aboard' : '') }));
  for (const e of s.engines ?? []) {
    const name = engineName(e.type, e.storeys), hands = e.crew ?? handsOf(e.type, e.storeys), crew = e.type === 'bastion' ? hands > 1 ? ', pushed by two siege giants' : ', pushed by a siege giant' : hands ? `, crew of ${hands}` : '';
    if (!e.shots?.length) { out.push({ t: e.t ?? 0, icon: e.type, text: rolls(e.type) ? `${name} starts to roll${crew}` : `${name}${crew}` }); continue; }
    if (hands) out.push({ t: 0, icon: e.type, text: name + crew });
    for (const k of e.shots) out.push({ t: k.t, icon: e.type, text: `${name} stone, ${k.mass} kg` });
  }
  for (const m of s.impacts) out.push({ t: m.t, icon: 'stone', text: `Boulder lands, ${m.mass} kg` });
  return out.sort((a, b) => a.t - b.t);
}
export function weatherWords(s: Scenario): string | null {
  const w = s.weather; if (!w) return null; const v = Math.hypot(...w.wind), out: string[] = [];
  if (w.rain > 0.6) out.push('Heavy rain'); else if (w.rain > 0.05) out.push('Light rain');
  if (v > 1.5) out.push(`${v > 6 ? 'Strong wind' : 'Wind'} ${Math.abs(w.wind[1]) > Math.abs(w.wind[0]) ? (w.wind[1] < 0 ? 'toward the bell' : 'toward the raiders') : w.wind[0] > 0 ? 'to the right' : 'to the left'}`);
  if (w.sky === 'night') out.push('Night'); else if (w.sky === 'dusk') out.push('Dusk'); return out.length ? out.join(', ') : null;
}
/** Which orders make sense for what the player has. */
export function ordersFor(bp: Pick<Blueprint, 'pieces' | 'units'>) {
  const has = (k: string) => bp.pieces.some(p => p.kind === k) || (bp.units ?? []).some(u => u.kind === k);
  const troops = bp.units ?? [], sally = troops.some(u=>canSally(u.kind));
  const fire = troops.some(u=>isBow(u.kind) || u.kind==='dornak');
  return { target: fire || sally || has('ballista') || has('mangonel') || has('volley'), stance: troops.length>0, sally, fire, gates: bp.pieces.filter(p => p.kind === 'gate' || p.kind === 'bridge' || (p.gear?.kind==='slide'&&p.gear.follow)).map(p => p.id) };
}

// ---- during ----
const outOf = new WeakMap<Recording, { n: number; ids: Map<string, number> }>();
/** Tick each person went out of the fight. Reads each event once. */
function downs(r: Recording) { let o = outOf.get(r); if (!o) outOf.set(r, (o = { n: 0, ids: new Map() })); for (; o.n < r.events.length; o.n++) { const e = r.events[o.n]; if (e.type === 'down') o.ids.set(e.id, e.tick); } return o.ids; }
export const isDown = (r: Recording, id: string, tick: number) => (downs(r).get(id) ?? Infinity) <= tick;
export const raidersAt = (r: Recording, tick: number) => r.bodies.filter(b => b?.kind === 'unit' && b.side === 'raid' && alive(b, tick) && !isDown(r, b.id, tick));
/** Raiders in the yard plus those still to come. */
export function raidRanks(r: Recording, tick: number) {
  const came = r.bodies.filter(b => b?.kind === 'unit' && b.side === 'raid' && b.born <= tick).length;
  return { active: raidersAt(r, tick).length, waiting: Math.max(0, raidCount(r.scenario).total - came) };
}
export function raidersLeft(r: Recording, tick: number) {
  const ranks = raidRanks(r, tick);
  return ranks.active + ranks.waiting;
}
export interface Threat { spatial?: boolean; text: string; level: 0 | 1 | 2; pos?: V3; id?: string }
const RECENT: Partial<Record<SimEvent['type'], [number, 1 | 2, (e: SimEvent, r: Recording) => string | null]>> = {
  trap: [2.3, 1, e => e.device === 'alarm' || e.device === 'slick' ? e.observed : null],
  jam: [3.5, 1, e => e.device ? e.observed : null],
  fired: [1.6, 1, e => e.device === 'bolt' ? e.observed : null],
  splash: [1.7, 1, e => e.device === 'water' || / (swimming|wading) across$/.test(e.observed) ? e.observed : null],
  fracture: [4, 2, e => e.masonry ? e.observed : null],
  mine: [6, 2, e => { const s = e.hole!.step; return s === 'dig' || s === 'under' || s === 'enter' || s === 'cleared' || s === 'lit' || s === 'fall' || s === 'filled' || s === 'crushed' ? e.observed : null; }],
  breach: [5, 2, e => e.observed], docked: [8, 2, e => `${label(e.id)} has its ramp on your wall`],
  'ladder-up': [6, 2, e => e.crossing ? 'A ladder spans the moat' : 'A ladder is up against your wall'],
  climb: [3, 2, e => e.crossing ? `${label(e.id)} is crossing the moat` : `${label(e.id)} is climbing ${e.observed.endsWith('out of the water') ? 'out of the water' : 'in'}`],
  'bell-detached': [9, 2, () => 'The bell has broken loose'], ignite: [6, 1, e => (/^(post|beam|brace|plank|merlon|roof|gate|bridge|stairs|steps)-/.test(e.id) ? (e.observed.endsWith(' caught fire') ? e.observed.slice(0, -12) : label(e.id)) + ' is on fire' : null)],
  chop: [4, 1, e => (e.id.startsWith('ram') ? `${label(e.id)} is striking ${label(e.other ?? 'your wall')}` : e.observed)],
};
/** The one thing to watch right now. */
export function threatAt(r: Recording, tick: number): Threat {
  const cap = capLeader(r, tick); if (cap) return { text: `${label(cap.id)} is taking the bell`, level: 2, id: cap.id, pos: r.scenario.bell };
  const raid = raidersAt(r, tick), fi = frameAt(r, tick), [bx, , bz] = r.scenario.bell; let best: Threat | null = null;
  for (let i = since(r.events, tick - 10 * HZ); i < r.events.length && r.events[i].tick <= tick; i++) { const e = r.events[i], k = RECENT[e.type]; if (!k || tick - e.tick > k[0] * HZ) continue; const text = k[2](e, r); if (text && (!best || k[1] >= best.level)) best = { text, level: k[1], pos: e.pos, id: e.id }; }
  if (best?.level === 2) return best;
  for (const b of raid) { const p = placeAt(r, b.slot, fi); if (p && Math.min(Math.hypot(p[0]-bx,p[2]-bz),r.scenario.watchBell?Math.hypot(p[0]-r.scenario.watchBell[0],p[2]-r.scenario.watchBell[2]):Infinity) < r.scenario.ring + 1.2) return { text: `${label(b.id)} is close to the bell`, level: 2, id: b.id, pos: p }; }
  if (best) return best;
  for (const b of r.bodies) if (b?.kind === 'engine' && b.type === 'ram' && alive(b, tick)) { const p = placeAt(r, b.slot, fi), g = p && r.blueprint.pieces.find(q => (q.kind === 'gate' || q.gear?.kind === 'slide') && Math.hypot(q.x - p[0], q.z - p[2]) < 3.6); if (g) return { text: 'Ram is at the gate', level: 1, id: b.id, pos: p! }; }
  for (let i = r.aims.length - 1; i >= 0 && tick - r.aims[i].tick < 1200; i--) { const a = r.aims[i], at = a.fireAt + a.flight * HZ; if (a.tick <= tick && a.side === 'raid' && at > tick && at - tick < 3 * HZ) return { spatial: true, text: `A stone lands in ${Math.ceil((at - tick) / HZ)} s`, level: 1, id: a.id, pos: a.target }; }
  const how: Record<string, number> = {}; for (const b of raid) { const s = noteAt(r, b.id, tick)?.state ?? 'seek'; how[s] = (how[s] ?? 0) + 1; }
  if (tick < SETTLE) return { text: 'Everything is settling', level: 0 };
  if (raid.length && (how.retreat ?? 0) === raid.length) return { text: 'The raiders are running', level: 0 };
  if ((how.muster ?? 0) + (how.wait ?? 0) >= Math.max(2, raid.length * 0.4)) return { text: 'Raiders are waiting for a way in', level: 1 };
  return raid.length ? { text: 'Raiders are on their way', level: 0 } : { text: raidersLeft(r, tick) ? 'Quiet, but more are coming' : 'Quiet for now', level: 0 };
}

/** Who to watch, most pressing first: at the bell, on your wall, then the engines. With none of those, whoever is nearest to the bell. */
export function foesToWatch(r: Recording, tick: number): string[] {
  const fi = frameAt(r, tick), [bx, , bz] = r.scenario.bell, cap = capLeader(r, tick)?.id, list: { id: string; rank: number; d: number }[] = [];
  for (const b of r.bodies) {
    if (b?.side !== 'raid' || (b.kind !== 'unit' && b.kind !== 'engine') || b.type === 'crew' || !alive(b, tick) || isDown(r, b.id, tick)) continue;
    const p = placeAt(r, b.slot, fi); if (!p) continue; const d = Math.min(Math.hypot(p[0]-bx,p[2]-bz),r.scenario.watchBell?Math.hypot(p[0]-r.scenario.watchBell[0],p[2]-r.scenario.watchBell[2]):Infinity), state = noteAt(r, b.id, tick)?.state; if (state === 'retreat') continue;
    list.push({ id: b.id, d, rank: b.id === cap ? 0 : b.kind === 'unit' && d < r.scenario.ring + 1.2 ? 1 : state === 'climb' ? 2 : rolls(b.type) ? 3 : b.kind === 'engine' ? 4 : 5 });
  }
  list.sort((a, b) => a.rank - b.rank || a.d - b.d); const real = list.filter(x => x.rank < 5); return (real.length ? real : list.slice(0, 1)).map(x => x.id);
}
/** Keep actual triggers and their recorded effects together. A nearby
 * injury alone is never evidence that the trap struck somebody. */
export function trapEvents(r: Recording) {
  const parts = new Set(r.blueprint.pieces.filter(p => p.gear || p.assembly || p.sling).map(p => p.id));
  const end = (r.result?.tick ?? Infinity) + 2, { cause } = trapRead(r);
  return r.events.filter(e => {
    if (e.tick > end || e.type === 'spawn') return false;
    const why = cause(e); if (why && why !== 'broke') return true;
    if (e.device || e.rack || e.rope === 'paid' || e.type === 'trap') return true;
    if (e.type === 'hurt' || e.type === 'down' || e.type === 'fall') return !!e.other && parts.has(rootId(e.other));
    return (isFailure(e) || e.type === 'ignite' || e.type === 'burnt' || e.type === 'doused') &&
      (parts.has(rootId(e.id)) || !!e.other && parts.has(rootId(e.other)));
  });
}
const MARKED: EvType[] = ['ignite', 'capture-start', 'split', 'fracture', 'release', 'burnt', 'bell-detached', 'bell-fell', 'captured', 'win', 'lose', 'breach', 'docked', 'wrecked', 'part', 'climb', 'order'], WEIGHT: Partial<Record<EvType, number>> = { lose: 9, captured: 9, win: 9, 'bell-fell': 8, 'bell-detached': 8, breach: 7, docked: 6, wrecked: 6, split: 5, fracture: 5, burnt: 5, climb: 4, release: 4, order: 3 };
/** The big events on the timeline. Marks closer than a finger share one place, and the weightiest shows. */
export function marksOf(r: Recording) {
  const span = ((r.ended ? headTick(r) : tickOf(r.scenario.duration)) - (r.frames[0]?.tick ?? 0)) / 45, out: SimEvent[] = [];
  const { cause } = trapRead(r), weight = (e: SimEvent) => cause(e) === 'spent' ? 1 : cause(e) === 'meant' ? 3 : e.device === 'jam' ? 5 : e.device || e.rope === 'paid' ? 3 : WEIGHT[e.type] ?? 0;
  for (const e of r.events) {
    if (!MARKED.includes(e.type) && !e.device && e.rope !== 'paid') continue;
    const p = out.at(-1);
    if (p && e.tick - p.tick < span) {
      if (weight(e) > weight(p)) out[out.length - 1] = e;
    } else out.push(e);
  }
  return out;
}
/** Neighbouring marks that say the same thing become one, with how many such events it stands for.
 * `at` keeps the places inside it, so nothing is lost: a press steps through them. */
export function runsOf(marks: SimEvent[], events: SimEvent[], key: (e: SimEvent) => string, gap: number) {
  const out: { e: SimEvent; at: SimEvent[]; n: number }[] = [];
  for (const e of marks) { const p = out.at(-1); if (p && key(p.e) === key(e) && e.tick - p.at.at(-1)!.tick <= gap) p.at.push(e); else out.push({ e, at: [e], n: 1 }); }
  out.forEach((m, i) => { const to = out[i + 1]?.e.tick ?? Infinity, k = key(m.e); m.n = Math.max(m.at.length, events.filter(e => e.tick >= m.e.tick && e.tick < to && e.type !== 'shift' && key(e) === k).length); });
  return out;
}
/** Just before the next raiders come, or null when none are due soon enough to be worth skipping to, or somebody has to be watched. */
export function nextWave(r: Recording, tick: number, L?: { next: number; left: number; time: number } | null): number | null {
  if (r.result && tick >= r.result.tick || capLeader(r, tick)) return null; const soon = tick + 6 * HZ;
  if (r.scenario.village) { if (!L || L.left) return null; const to = tickOf(L.time + L.next - r.scenario.village.time) - 3 * HZ; return to > soon ? to : null; }
  const t = Math.min(...r.scenario.groups.map(g => tickOf(g.t)).filter(x => x > soon)) - 2 * HZ; return Number.isFinite(t) && t < headTick(r) + 600 * HZ ? t : null;
}
const DULL = new Set<SimEvent['type']>(['muster', 'reroute', 'blocked', 'shift', 'dodge', 'spawn', 'recover', 'fall']), STUCK = new Set(['muster', 'wait', 'down', 'fallen']);
/** True when nobody can get in and nobody is doing anything about it: no shots, no blows, no orders for a while, nor in what is already worked out ahead.
 * After ten seconds of that, archers picking off people who only wait do not count as something happening either. */
export const stalemate = (r: Recording, tick: number): boolean => idle(r, tick, 4 * HZ, false) || idle(r, tick, 10 * HZ, true);
function idle(r: Recording, tick: number, still: number, sport: boolean): boolean {
  const from = tick - still; if (from < SETTLE || (r.result && tick >= r.result.tick) || capLeader(r, tick)) return false; const raid = raidersAt(r, tick).filter(b => noteAt(r, b.id, tick)?.state !== 'retreat'); if (!raid.length || !raid.every(b => b.born < from && STUCK.has(noteAt(r, b.id, tick)?.state ?? 'seek') && STUCK.has(noteAt(r, b.id, from)?.state ?? 'seek'))) return false;
  // Once only defenders are shooting at a stalled raid, their automatic
  // purchases and XP notifications are part of that volley. Player orders
  // and empty-ammo warnings must still stop the fast-forward.
  const volley = (e: SimEvent) => sport && (
    (e.type === 'order' && e.other === 'ammo') || (e.type === 'rank' && !!e.promotion) ||
    ((e.type === 'hurt' || e.type === 'down' || e.type === 'retreat') && r.bodies.some(b => b?.id === e.id && b.side === 'raid'))
  );
  for (let i = since(r.events, from); i < r.events.length; i++) if (!DULL.has(r.events[i].type) && !volley(r.events[i])) return r.events[i].type === 'win' && r.events[i].tick > tick;
  for (let i = r.shots.length - 1; i >= 0 && i > r.shots.length - 200; i--) if (!(sport && r.shots[i].side === 'home') && (r.shots[i].end === Infinity ? r.shots[i].born + 4 * HZ : r.shots[i].end) > from) return false; // each arrow is written down twice, the first time without an end
  for (let i = r.aims.length - 1; i >= 0 && i > r.aims.length - 40; i--) if (!(sport && r.aims[i].side === 'home') && r.aims[i].fireAt + r.aims[i].flight * HZ > from) return false;
  return !r.scenario.impacts.some(i => i.t * HZ > from) ;
}

// ---- after ----
export interface Step { tick: number; id: string; pos: V3; /** seen in the recording */ text: string; /** worked out from what touched what */ why?: string; icon: SimEvent['type'] }
const step = (e: SimEvent, text = e.observed, why = e.inferred): Step => ({ tick: e.tick, id: e.id, pos: e.pos, text, why, icon: e.type });
/** Walks back from one break through what it touched to where the trouble began. */
function rootOf(list: SimEvent[], e: SimEvent): SimEvent {
  let at = e; for (let i = list.indexOf(e) - 1; i >= 0; i--) { const p = list[i]; if (at.tick - p.tick > 8 * HZ) break; const ids = [at.id, at.other, ...at.contacts].filter(x => x && x !== 'ground').map(x => rootId(x!)), mine = [p.id, p.other, ...p.contacts].filter(x => x && x !== 'ground').map(x => rootId(x!)); if (ids.some(x => mine.includes(x)) || Math.hypot(p.pos[0] - at.pos[0], p.pos[1] - at.pos[1], p.pos[2] - at.pos[2]) < 1.3) at = p; }
  return at;
}
/** First failure that led to the loss, then each thing it opened the way for, ending with the bell. */
export function whyFell(r: Recording): Step[] {
  const res = r.result; if (!res || res.won) return []; const ev = r.events.filter(e => e.tick <= res.tick), bad = ev.filter(realBreak(r)), end = ev.findLast(e => e.type === 'lose'), cap = ev.findLast(e => e.type === 'captured'), out: Step[] = [];
  if (cap) {
    const who = label(cap.id), start = ev.findLast(e => e.type === 'capture-start' && e.id === cap.id), until = start?.tick ?? cap.tick, b = r.bodies.find(x => x?.id === cap.id), home = new Map(r.blueprint.pieces.map(p => [p.id, p]));
    const climb = ev.findLast(e => e.type === 'climb' && e.id === cap.id && e.tick <= until); let hole: SimEvent | null = null, near = 1.5, crossed = 0;
    if (b && !climb) for (const f of r.frames) { if (f.tick < b.born || f.tick > until || f.tick % 9 || b.slot >= f.n) continue; const o = b.slot * STRIDE, x = f.xf[o] / QP, z = f.xf[o + 2] / QP; for (const e of bad) { if (e.tick > f.tick) break; const p = home.get(rootId(e.id)); if (!p) continue; const d = Math.hypot(p.x - x, p.z - z); if (d < near - 0.01) { near = d; hole = e; crossed = f.tick; } } }
    if (hole) { const root = rootOf(bad, hole); out.push(step(root)); if (root !== hole) out.push(step(hole)); out.push({ tick: crossed, id: cap.id, pos: hole.pos, text: `${who} came through where ${label(rootId(hole.id))} stood`, icon: 'breach' }); }
    else if (climb) { const up = ev.findLast(e => (e.type === 'ladder-up' || e.type === 'docked') && e.tick <= climb.tick); if (up) out.push(step(up)); out.push(step(climb)); }
    else { const t = Math.max(b?.born ?? 0, until - 3 * HZ), p = b && placeAt(r, b.slot, frameAt(r, t)); out.push({ tick: t, id: cap.id, pos: p ?? cap.pos, text: `${who} walked in, nothing stood in the way`, icon: 'reroute' }); }
    if (start) out.push(step(start, `${who} reached the bell and nobody stopped them`)); out.push(step(cap));
  } else if (end && fellShort(res.reason)) out.push(step(end));
  else if (end) {
    const bell = ev.findLast(e => e.type === 'bell-fell' || e.type === 'bell-detached') ?? end, last = bad.findLast(e => e.tick <= bell.tick && e.type !== 'bell-detached' && (e.id.startsWith('frame-') || Math.hypot(e.pos[0] - bell.pos[0], e.pos[2] - bell.pos[2]) < 2.5));
    if (last) { const root = rootOf(bad.filter(e => e.type !== 'bell-detached'), last); out.push(step(root)); if (root !== last) out.push(step(last)); } out.push(step(bell));
  }
  return out.sort((a, b) => a.tick - b.tick);
}
/** The first thing that broke and was not meant to. A trap at work does not count. */
export const firstBreak = (r: Recording) => { const mine = realBreak(r); return r.events.find(e => e.type !== 'burnt' && mine(e)) ?? firstMove(r, e => trapRead(r).cause(e) === 'spent'); };
export const firsts = (r: Recording) => { const { cause } = trapRead(r), f = firstBreak(r), o = r.events.find(e => cause(e) === 'broke'), m = firstMove(r); return { broke: f && step(f), /** apart from a trap that came down too soon */ other: o ? step(o) : null, moved: m && m !== f ? step(m) : null }; };
/** What each star asked for and whether this run gave it. */
export function starsOf(r: Recording): { got: boolean; text: string }[] {
  const s = r.scenario, won = !!r.result?.won, paid = cost(r.blueprint), third = goalOf(s.goal, r.blueprint, r.events, r.result?.tick ?? 0, !!r.result?.frameIntact, s.terrain);
  return [{ got: won, text: taskText(s.must) }, { got: won && paid <= s.thrift, text: `Spend ${s.thrift} credits or less, you spent ${paid}` }, { got: won && third.got, text: goalText(s.goal) + (won && third.now ? `, this time ${third.now}` : '') }];
}
/** How far the piece that moved most ended up from where it was built. */
export function maxDrift(r: Recording): number {
  const a = r.frames[frameAt(r, SETTLE)], b = r.frames[r.frames.length - 1]; let d = 0; if (!a || !b) return 0;
  for (const m of r.bodies) if (m && m.parent === null && !m.frame && ['log', 'board', 'stone', 'wedge'].includes(m.kind) && m.slot < a.n && m.slot < b.n) { const o = m.slot * STRIDE; d = Math.max(d, Math.hypot(b.xf[o] - a.xf[o], b.xf[o + 1] - a.xf[o + 1], b.xf[o + 2] - a.xf[o + 2]) / QP); }
  return d;
}
export const runSummary = (r: Recording, name: string): RunSummary => ({ label: name, won: !!r.result?.won, reason: r.result?.reason ?? 'Stopped early', seconds: timeOf(r.result?.tick ?? headTick(r)), maxDrift: maxDrift(r), ...summarizeEvents(r.events) });
/** Enemy engine or raider, the things an order can point at. */
export const isFoe = (r: Recording, id: string | null) => !!id && r.bodies.some(b => b?.id === id && b.side === 'raid' && (b.kind === 'unit' || b.kind === 'engine'));

/** The simulator's rules in words, and whether two sets are the same. */
export const sameDials = (a: Record<string, number>, b: Record<string, number>) => DIALS.every(d => (a[d.key] ?? d.def) === (b[d.key] ?? d.def));
export const dialWords = (v: Record<string, number>) => PRESETS.find(p => sameDials(p.values, v))?.name ?? (DIALS.filter(d => (v[d.key] ?? d.def) !== d.def).slice(0, 3).map(d => `${d.label} ${+(v[d.key]).toFixed(2)}${d.unit && d.unit !== '×' ? ` ${d.unit}` : d.unit}`).join(', ') || 'Usual rules');

const SAW: Record<Sight, string> = { stone: 'the stone in your walls', wood: 'how much of your castle is timber', high: 'how high your walls stand', gate: 'your gate', traps: 'your traps', bows: 'how many of your people carry bows', crowd: 'your archers standing close together', blades: 'your fighters on the ground', engines: 'your engines', open: 'how little wall there is' };
export const scoutHint = (key: Sight) => `Their scouts noticed ${SAW[key]}.`;
const LIKES: Record<Style, string> = { engineer: 'would rather break a wall than climb it', rider: 'strikes fast and likes a way round', butcher: 'believes in numbers', pair: 'puts all their faith in two kinds of fighter', wary: 'never forgets where their people died', trickster: 'likes you to look the wrong way' };
const LESSON = { arrows: 'arrows', blades: 'blades', traps: 'traps', walls: 'walls' } as const;
export interface CommandIntel { army?: Army; seed: number; intel?: Intel; scouted?: Castle; rival?: Rival; merciless?: true }

export function commanderOf(s: CommandIntel) {
  const army = s.army ?? 'classic';
  if (army === 'zombies') return null;
  const n = chief(army, s.intel, s.rival);
  return { army, n, style: styleOf(s.seed, n) };
}

export const infernalLeaders: Record<Style, string> = {
  engineer: 'The Ashwright', rider: 'The Houndmaster', butcher: 'The Red Judge', pair: 'The Twins', wary: 'The Watcher', trickster: 'The Mask',
};

const warlords: Record<Style, string> = {
  engineer: 'orc', rider: 'orc', butcher: 'troll', pair: 'orc', wary: 'troll', trickster: 'goblin',
};

/** What the player calls a commander. */
export const titleOf = ({ army, n, style }: { army: Army; n: number; style: Style }) => army === 'classic' ? `Captain ${humanName({ id: `captain-${n}` })}` : army === 'infernal' ? infernalLeaders[style] : `The ${warlords[style]} warlord`;

/** What the player hears of the raiders' plans: who leads, what their scouts looked at and what they remember. Never whom they bring. */
export function commandSays(s: CommandIntel, showSights = true): string[] {
  const commander = commanderOf(s), { intel, rival } = s, out: string[] = [];
  if (!commander) return intel ? [`The dead got furthest on the ${intel.side}. They have no captain, they only follow each other.`] : [];
  if (!intel && !s.scouted && !rival) return out;
  const { army, n, style } = commander, name = titleOf(commander);
  const fresh = rival ? !rival.by : intel?.fresh, by = rival ? rival.by : fresh ? undefined : intel?.threat, saw = noticed(s.scouted);
  if (army === 'classic' && n > 1 && fresh) out.push(`${name} leads the raiders now. The last captain fell, and what they knew went with them.`);
  out.push(army === 'infernal' && style === 'pair' ? 'The Twins put all their faith in two kinds of fighter.' : `${name} ${LIKES[style]}.`);
  if (showSights && saw.length) out.push(`Their scouts took note of ${saw.map(k => SAW[k]).join(' and ')}.`);
  if (by) out.push(`They remember what your ${LESSON[by]} did to them${rival?.side ? `, and that your ${rival.side} side held` : ''}.`);
  else if (s.scouted?.thin) out.push(`They saw less standing on your ${s.scouted.thin}.`);
  const no = shunned({ army, seed: s.seed, chief: n, intel })[0];
  if (no) out.push(`Too many of them died ${no.x < -2.5 ? 'on your left' : no.x > 2.5 ? 'on your right' : 'in front of your bell'}. They will not go that way again, open or not.`);
  if (s.merciless) out.push('They hold nothing back.');
  return out;
}
