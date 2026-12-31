// What a killing blow does to a body when blood is on. Read from the recording
// alone, so a battle plays the same with blood off and a rewind looks the same.
import { hash } from '../../sim/math.ts';
import { MOAT } from '../../sim/model.ts';
import { ANIM, HZ, QP, QS, STRIDE, type BodyMeta, type Exchange, type SimEvent } from '../../sim/tune.ts';
import type { Part, Wound } from '../../sim/wounds.ts';
import type { SoundName } from '../sound.ts';
import { POSE, indexOf, pose, since, frameAt, type Recording } from '../recording.ts';
import { roofOver, weighs, weightOver } from './crush.ts';
import { creature } from './mountRig.ts';
import { dropped, launched, tornOff } from './creatureLimbs.ts';
import type { Stone } from './overlog.ts';

export type Limb = Exclude<Part, 'head' | 'body'>;
const LIMBS: Limb[] = ['armL', 'armR', 'legL', 'legR'];
type Cue = [tick: number, name: SoundName, vol: number, rate?: number];
/** Held in a beast's jaws first. */
export interface Maul {
  dog?: boolean;
  /** whose jaws */ by: string; /** when they closed */ from: number; part: Part; /** heading from the victim to the beast */ toward: number;
  /** the moment it comes away is settled */ torn?: true;
  /** when the jaws let go of what they tore off, and where: x, z and heading */ drop: number; spot?: [number, number, number];
}
export interface Fate {
  /** when the body gives way: the blow itself, or the end of the tug when it is bitten */ tick: number; /** the way the blow travelled, seen from the body */ yaw: number;
  /** how flat it is pressed, 0 to 1 */ flat: number; /** ticks before the weight is on the body: a log takes the legs first */ slow?: number;
  /** torn off */ off?: Part; /** the head is gone for good */ burst?: true; /** cut through at the waist */ half?: true;
  /** when the neck went */ neck?: number; /** when each limb broke */ broken: Partial<Record<Limb, number>>;
  /** when a weight had come down as far as the limbs under it */ pressed?: number;
  /** where he is once a neck that was only cracked gives: until then he keeps hold of what he has */ gives?: [number, number, number, number];
  /** when it hit the ground after a long drop */ landed?: number; /** sent flying by a club */ flung?: true; /** the club has him first: when it lets go of him and the arm goes its own way, and where he is by then */ gone?: number; tore?: [number, number, number, number]; /** by a log that hangs on its ropes and never comes down on them */ hung?: true; /** how many the same weight had killed before, so that no two in a row go down alike */ nth?: number; /** what came off goes on with the blade or the club */ swung?: number; /** a bolt that carries what it hits along */ driven?: true;
  /** x, floor, z and heading at that moment */ at?: [number, number, number, number]; /** and where a long drop ended */ fell?: [number, number, number, number];
  maul?: Maul; /** a deck over them is heard to creak */ groans?: true; /** the shield is still up against it, and has not been heard to fall */ board?: boolean; /** or it never was over them */ aside?: true;
  /** how high a part of a beast on four legs was, and how much bigger than a person it came from */ up?: number; size?: number; /** a dwarf's */ short?: true; /** and how far to the left of its middle and ahead of it that was */ from?: [number, number]; /** his fall is drawn by headsman.ts */ acted?: true; /** and so is what he bleeds up to a tick: every drop of it, from the wound as it is drawn, and the pools, as x, floor, z and radius */ bleeds?: (tick: number) => { drops: readonly Drop[]; pools: [number, number, number, number][] }; /** a head that comes off where it was drawn: how it was turned, and how large he is. See headsman.ts */ seat?: { q: [number, number, number, number]; k: number; /** the heading it is sent on, and that of the blade */ way: number; cut: number };
  /** what he held slips out of a hand that is dying, nothing strikes it out */ slips?: boolean; /** water that what comes off may land in */ moats?: Recording['scenario']['moats']; /** rock and masonry it may fly against */ walls?: Recording['scenario']['terrain']; /** the blocks of the wall they fall off */ stones?: Stone[]; /** and those beside someone on the ground, for what comes down on them */ on?: Stone[]; /** x, z, tick and size of the splash of everything that did */ wash?: [number, number, number, number][];
  /** what is heard once a deck has come all the way down, in ticks after that */ falls?: Cue[]; /** the same end as it is while they still hold the deck up: whole. And with all that comes off, from when it had them down */ whole?: Fate; late?: Fate;
  cues: Cue[];
}
/** One drop of blood in ticks and metres: when it leaves and from where, how fast, how large, and where it comes down. */
export interface Drop { at: number; p: [number, number, number]; v: [number, number, number]; size: number; /** how much darker and thinner than fresh blood it is, up to 1 */ dark?: number; lands: number; on: [number, number, number] }
/** Metres a second every second that drops fall by. */
export const DROPS_FALL = 9.81;
export interface Toss { x: number; y: number; z: number; /** heading */ a: number; /** 0 to 1 through the air */ u: number; /** seconds in the air */ T: number; wet: boolean; key: number; /** how much further a head has yet to roll before it lies still, in radians */ rolls: number }
/** Whatever flies against rock drops down in front of it instead of going into it. `b` is where the body was, `e` where it would be by now, `m` how far its middle keeps from the face. */
function stopped(walls: NonNullable<Fate['walls']>, b: number[], e: number[], m: number) {
  for (const { c, h } of walls) {
    let enter = -1, exit = Infinity, at = -1, low = false;
    for (let k = 0; k < 2; k++) {
      const lo = c[k * 2] - h[k * 2], hi = c[k * 2] + h[k * 2], p = b[k], d = e[k] - p, below = p <= lo;
      if (!below && p < hi) { if (d) exit = Math.min(exit, ((d > 0 ? hi + m : lo - m) - p) / d); continue; }
      const gap = below ? lo - m - p : p - hi - m, on = below ? d : -d, t = gap <= 0 ? 0 : on > 0 ? gap / on : Infinity; if (on > 0) exit = Math.min(exit, (gap + hi - lo + 2 * m) / on);
      if (t > enter) { enter = t; at = k; low = below; }
    }
    if (at >= 0 && enter < 1 && enter <= exit) e[at] = low ? Math.min(e[at], c[at * 2] - h[at * 2] - m) : Math.max(e[at], c[at * 2] + h[at * 2] + m);
  }
}
/** What was in the hands lies on the bank or goes under, and never sticks out over the water: how much faster it flies for that. Never slower, or what struck him would run into it. */
function ashore(moats: NonNullable<Fate['moats']>, x: number, z: number, dx: number, dz: number, T: number, long: number) {
  const over = (t: number, pad: number) => moats.some(m => x + dx * t > m.x0 - pad && x + dx * t < m.x1 + pad && z + dz * t > m.z0 - pad && z + dz * t < m.z1 + pad);
  for (const k of [1, 1.3, 1.6, 2, 2.6, 3.2]) if (!over(k * (T + .13) /* it hops on a little once it is down */, long) || over(k * T, -.6 * long)) return k;
  return 1;
}
/** How far a head jumps up off the edge that takes it, at once, and no more, or it hangs in the air over him. How far round it still rolls once it is down: as far as the way it goes there is long. */
const LIFTS = .055, ROLLS = 3.3;
/** How high it is `s` seconds after it has struck the ground: it bounces once, dully, and hardly a second time. */
const hops = (s: number) => { const [a, b] = [.075, .008].map(up => Math.sqrt(8 * up / 9.8)); return Math.max(0, 4.9 * s * (a - s), 4.9 * (s - a) * (a + b - s)); };
/** Where something that came off is by now: thrown the way of the blow, one bounce, then lying still, or gone under. `up` is the height it left from; `i` is 0 for a part of the body, 30 and up for what was in the hands: 33 leaves from the shield arm and the rest from the other, outwards and a little the way of the blow, clear of the body, or right along with the blade, the club or the bolt unless the body is in the way of that. A helmet squeezed off by a weight shoots out sideways from under it. */
export function tossed(w: Pick<Fate, 'tick' | 'yaw' | 'at' | 'moats'> & Partial<Pick<Fate, 'burst' | 'flung' | 'flat' | 'swung' | 'driven' | 'off' | 'half' | 'hung' | 'maul' | 'walls' | 'from' | 'slow' | 'on' | 'gone' | 'tore' | 'seat' | 'slips'>>, tick: number, up: number, K = 1, i = 0, push = 1): Toss {
  const tore = i ? undefined : w.tore, from = tore ? w.gone! : w.tick; let [x, g, z, face] = tore ?? w.at ?? [0, -9, 0, 0]; const lopped = !i && !!w.off?.startsWith('arm') && !w.flung && !w.maul && !w.hung && !w.driven, key = w.tick * 17 + Math.round(w.yaw * 50) + i * 101, arms = i > 29 && i !== 57, /** a weapon, not a shield */ held = arms && i !== 33, out = i === 33 ? Math.PI / 2 : -Math.PI / 2, along = arms && !!w.hung /* the log is behind it */ || arms && !!(w.swung || w.driven || w.flung) && Math.sin(w.yaw) * Math.sin(out) > -.2, /** knocked out of the hand: away at the speed of the blow, it does not hang in the air beside him */ flies = held && !along && !w.maul && !w.slips, shot = !i && !!w.burst && !w.flung && !w.swung, a = !i && w.seat ? w.seat.way : face + (i === 33 && w.half && w.swung ? w.yaw - Math.sign(w.swung) * .55 /* round behind his legs, the way the cut goes */ : along && held && w.half && w.swung ? out - .5 * (Math.sin(w.yaw - out) < 0 ? -1 : 1) /* off to its own side: the chest comes along right behind it */ : along ? w.yaw + 0.5 * (hash(key, 6) - 0.5) + (held && w.driven ? .5 * Math.sign(Math.sin(out - w.yaw)) /* out to the side: the body flies the same way */ : 0) : shot ? w.yaw - 2.8 : arms && w.maul && !w.maul.dog ? w.maul.toward - face + (Math.sin(face + out - w.maul.toward) < 0 ? -1.9 : 1.9) /* clear of the beast */ : held && (w.burst || w.slow === 2) && !w.flung && Math.cos(w.yaw - out) > .5 ? out * .07 /* out in front: the rock comes down on that side of him */ : lopped ? (w.off === 'armR' ? -1 : 1) * 2.1 + .35 * (hash(key, 1) - .5) /* out and back from the shoulder it hung on, not across his chest */ : held && w.slow === 2 ? w.yaw + Math.PI + .7 * Math.sin(out - w.yaw - Math.PI) /* back where the rock came from */ : held && w.slips ? out * (.35 + .3 * hash(key, 6)) /* in front of him and off to the side, where he does not come down */ : arms ? out + Math.sign(Math.sin(w.yaw - out) || 1) * (0.35 + 0.35 * hash(key, 6)) : w.yaw + (hash(key, 1) - 0.5) * (i ? (w.flat ? 6.2 : 1.7) : 0.7)), far = !i && (w.burst || w.flung) ? 1.45 : 1, swung = !i && w.swung; let fast = held && w.slips ? 2 : shot && !w.flat ? 1.9 + .4 * hash(key, 2) /* it stays near them */ : push * far * (i && !arms ? 0.5 + 3.4 * hash(key, 2) ** 1.6 : 1.5 + hash(key, 2) * 1.9) + (swung ? (w.flung ? w.off === 'head' ? 2 : .7 /* what a club tears off stays near enough to be seen with him */ : w.off === 'head' ? 1.2 : .4 /* an arm off a blade drops close by, where it can be seen */) + (w.off === 'head' ? .8 : 0) : along ? w.driven ? 3 : w.flung ? 2 : 1 : shot ? 1.2 : flies ? 1.1 : 0); let vy = (swung && w.flung ? -.8 /* off flat and fast: popped up, it hangs beside him */ : w.slips ? -1.1 : held && (w.slow === 6 || w.half) ? -1 /* a bow or a sword out of the hands of one who is swept away or cut in two drops at once */ : 0) + push * (shot ? w.flat ? -.3 /* the deck is right over it */ : .25 : swung && w.off === 'head' ? w.flung ? .4 : .7 /* popped up off the blade: level, it hangs behind it like a balloon */ : swung ? .55 : 1) * (flies ? 0.2 + 0.5 * hash(key, 3) : arms ? (w.flat ? .2 + .5 * hash(key, 3) : 0.6 + 0.9 * hash(key, 3)) : i ? 1.7 * hash(key, 3) ** 1.5 : far * (1 + hash(key, 3) * 1.5)), rest = (i === 33 ? 0.095 + 0.02 * hash(key, 8) /* on its rims and the grip: any lower and the ground swallows it */ : i ? 0.045 : w.off === 'head' ? .12 : 0.085) * K;
  const sat = !i && w.seat; if (sat) { fast = 1.75; vy = -.45; up += LIFTS; } /* knocked off the edge of a sword, a little down with it, or he lies there before his head does: see severs in headsman.ts */
  if (lopped) fast = 1.9 + .3 * fast; /* a lopped arm comes down beside him, not across the yard */
  if (arms && !w.hung) { x += Math.sin(face + out) * 0.42 * K; z += Math.cos(face + out) * 0.42 * K; }
  if (!i && w.from) { const [left, ahead] = w.from; x += Math.cos(face) * left + Math.sin(face) * ahead; z += Math.cos(face) * ahead - Math.sin(face) * left; }
  // the club carries the body along for a moment, and what it tears off it with it: see shoved in deaths.ts
  if (w.flung && swung) { const on = 0.5 * Math.min(1, Math.max(0, tick - w.tick) / 5), way = face + w.yaw - w.swung!, round = tore ? on : 0; x += Math.sin(way) * on + Math.cos(way) * round; z += Math.cos(way) * on - Math.sin(way) * round; }
  if (lopped) vy *= .35 /* it drops, it does not hang there */; const air = (floor: number) => (vy + Math.sqrt(vy * vy + 19.6 * Math.max(0, g + up - floor))) / 9.8; let T = air(g + rest); const v = arms && w.moats ? fast * ashore(w.moats, x, z, Math.sin(a) * fast, Math.cos(a) * fast, T, (held ? .95 : .5) * K) : fast;
  const ex = x + Math.sin(a) * v * T, ez = z + Math.cos(a) * v * T, wet = !!w.moats?.some(m => ex > m.x0 && ex < m.x1 && ez > m.z0 && ez < m.z1); if (wet) T = air(MOAT.water);
  const s = Math.max(0, tick - from) / HZ, head = !i && w.off === 'head' && !w.burst /* it hardly bounces, it rolls on */, hop = Math.min(1, Math.max(0, (s - T) / (sat ? .5 : head ? .5 : 0.26))), gone = v * (Math.min(s, T) + (wet ? 0 : (!i && w.flung && w.off ? 0.34 : sat ? .2 : 0.13) * hop * (2 - hop))) + (lopped ? .3 + .15 * Math.min(1, Math.max(0, tick - w.tick) / 3) /* at the shoulder it hung on and clear of the shoulder on the blow itself: a gap that opens by degrees reads as blood before any cut */ : sat ? .63 * (1 - Math.exp(-((s / .037) ** 2))) /* the blade shoves it off, and it is clear of his shoulders before it falls */ : 0), jerk = sat ? .13 * K * (1 - Math.exp(-s / .02)) /* first of all it goes along with the edge */ : 0;
  const p = [x + Math.sin(a) * gone + (sat ? Math.sin(sat.cut) * jerk : 0), z + Math.cos(a) * gone + (sat ? Math.cos(sat.cut) * jerk : 0)]; if (w.walls && w.at) stopped(w.walls, [w.at[0], w.at[2]], p, (i === 33 ? 0.68 + 0.4 * hash(key, 9) : 0.2) * K);
  const y = s < T ? g + up - (sat ? LIFTS * Math.exp(-s / .011) : 0) + vy * s - 4.9 * s * s : wet ? MOAT.water - 0.9 * (s - T) : g + rest + (sat ? hops(s - T) : (head ? .035 : w.slips ? .045 : 0.1) * Math.sin(Math.PI * hop));
  // it comes down on top of a block beside him, not inside it
  const top = !i ? w.on?.find(([bx, , bz, hx, , hz, t]) => Math.abs((p[0] - bx) * Math.cos(t) - (p[1] - bz) * Math.sin(t)) < hx + .3 /* an arm is long */ && Math.abs((p[0] - bx) * Math.sin(t) + (p[1] - bz) * Math.cos(t)) < hz + .3) : undefined;
  return { x: p[0], y: top && s >= T / 2 ? Math.max(y, top[1] + top[4] + rest) : y, z: p[1], a, u: Math.min(1, s / T), T, wet, key, rolls: sat ? wet ? 0 : ROLLS * (1 - hop) ** 2 + .8 * hop * (1 - hop) * Math.sin(3 * Math.PI * hop) /* it is not round: it goes over its nose by fits, and rocks to a stop */ : head && !wet ? 2 * Math.PI * Math.max(1, Math.round(v * (w.flung ? .34 : .13) / .82 /* once round */)) * (1 - hop) ** 2 : 0 };
}
/** A club that takes the head leaves nobody to fly: he goes down where he stood and is flung along the ground, however high the battle throws the body. Not where a wall or a deck is in the way of that. */
export const slumps = (f: Fate) => !!f.flung && !f.hung && f.off === 'head' && !!f.at && !f.walls?.some(w => Math.abs(w.c[0] - f.at![0]) < w.h[0] + 3.5 && Math.abs(w.c[2] - f.at![2]) < w.h[2] + 3.5);
/** How high on the body the part was that came off. */
export const partHeight = (f: Fate) => f.up ?? (f.off === 'head' && f.swung && !f.flung ? 1.32 /* off a blade it leaves from where the neck of one who stoops is, without a hop to standing height */ : f.burst || f.off === 'head' ? 1.5 : f.off?.startsWith('leg') ? 0.5 : 1.35);
/** How long a dog worries a limb before it comes away, and how long a beast keeps it. */
export const TUG = 24, KEEP = 84;
/** A warg only holds on for so long, then shakes until it comes away. */
export const HOLD = 12, WRING = 78, /** ticks after the blow until its teeth are drawn on the limb: see haulIn in bites.ts */ BITE = 3;
/** How far the battle may have moved a warg on, in metres, before it cannot be drawn holding on any longer. */
const REACH = 1.3;
/** Where the raw end was last drawn on whoever lost a part, and when. The blood comes from there. */
export const STUMPS = new Map<string, { x: number; y: number; z: number; tick: number }>();
/** Who falls otherwise than the battle has them, by slot: puts the body into a pose as it is drawn, middle and turn, so that its neck is where the neck is seen. */
export const LAIDS = new WeakMap<Recording, Map<number, (tick: number, out: Float32Array) => void>>();
/** Who lay by a footman as a knight took his arm off (headsman.ts), by slot, and since when: the battle lets whoever is pushed roll on over the grass for good, and there he is seen to stop. */
export const LYING = new WeakMap<Recording, Map<number, number>>();
const WAS = new Float32Array(POSE);
/** The tick whose pose somebody has. He who is to stay comes to rest over a dozen ticks, unless what he lies on goes from under him. */
export function lyingAt(r: Recording, slot: number, tick: number) {
  const from = LYING.get(r)?.get(slot), t = tick - (from ?? Infinity); if (!(t > 0)) return tick; const at = from! + (t < 12 ? t - t * t / 24 : 6);
  pose(r, slot, at, frameAt(r, at), WAS); const y = WAS[1]; return pose(r, slot, tick, frameAt(r, tick), WAS) && Math.abs(WAS[1] - y) > .5 ? tick : at;
}
/** What headsman.ts adds to be heard and seen where it happens: one weapon knocks another aside before a death, his knees and then his chest strike the ground after it. */
export interface Knock { tick: number; pos: [number, number, number]; /** where the two weapons cross at each tick for as long as they lean on each other, or the edge of the blade four times a tick, two places on it at a time */ grinds?: [number, number, number][]; name: 'clash' | 'knees' | 'hips' | 'thud' | 'chest' | 'hand' | 'iron' | 'limb' | 'shield' | 'swing'; vol: number; rate: number }
export const KNOCKS = new WeakMap<Recording, Knock[]>();
export const knocks = (r: Recording, k: Knock) => { const all = KNOCKS.get(r); if (all) all.push(k); else KNOCKS.set(r, [k]); };
/** Something came off, so the body has to be drawn in parts. */
export const parted = (f?: Fate) => !!f && !!(f.off || f.burst || f.half);

/** The neck went and the skin held: next to nothing runs out. */
export const closed = (f?: Fate) => f?.neck !== undefined && !parted(f) && !f.flat;

/** How high the cut went that ended someone at this tick, if it took something off. */
export const cleft = (f: Fate | undefined, tick: number) => !f || f.maul || Math.abs(f.tick - tick) > 2 || !parted(f) ? undefined : f.short ? f.off === 'head' ? 1.14 : f.off?.startsWith('arm') ? .84 : f.half ? .76 : .45 : f.half ? 1 : f.off === 'head' && f.swung && !f.flung ? 1.32 /* a blade goes in at the root of the neck: any higher and it goes through the mouth of one who stoops */ : f.off === 'head' || f.burst ? 1.44 : f.off?.startsWith('arm') ? 1.28 : 0.62;

// quieter than the tear they lead up to
const shaken = (t: number): Cue[] => [[t + 6, 'thrash', 0.55], ...[0, 1, 2, 3].map((j): Cue => [t + HOLD + 3 + j * 16, 'maul', 0.46 + 0.1 * j, 1.02 + 0.05 * j]),
  // it growls through its teeth as it pulls, and what it pulls at gives a little more every time
  [t + 9, 'strain', 0.8] /* its own rise peaks as the limb gives */, ...[1, 2, 3].map((j): Cue => [t + HOLD + 7 + j * 16, 'tear', 0.4 + 0.15 * j])];
/** When a stump pumps, in ticks after it came to be one, and how hard: three quick ones, and then slower and slower, but far enough apart to be counted. */
export const BEATS = [[8, 1], [20, 1], [33, 1], [48, .85], [70, .64], [96, .45]] as const;
const pumps = (from: number) => BEATS.map(([at, w], j): Cue => [from + at, 'sever', (j ? 0.34 : 0.2) * w, (j ? 1.45 : 1.75) + 0.1 * (j % 2)]);
type Killer = Pick<BodyMeta, 'kind' | 'type' | 'animal'> & Partial<Pick<BodyMeta, 'dims'>> | undefined;
/** Rocks, logs, traps, engines and falling masonry, but not the small chips that fly off a stone, nor what a siege giant throws by the handful. */
const heavy = (how: string, by: Killer, why: string) => how === 'blow' && !!by && by.kind !== 'unit' && !(by.kind === 'boulder' && (by.dims?.[0] ?? 1) < .17) && !why.startsWith('Cut by');
const SHIELDED = new Set(['footman', 'shield', 'guard']);
export const ARMED = new Set(['footman', 'shield', 'axeman', 'captain', 'orc', 'knight', 'blackKnight', 'guard', 'pikeman', 'griffinKnight', 'reliefCavalry', 'sapper', 'vanguard', 'demolitionist']);
/** Blades and clubs come round from the right of whoever swings them. What they take off goes on with them: this much further round than the blow itself went.
    A club sends the whole body off along the blow, so what it tears loose has that way to go as well, or it would be left hanging beside the troll. */
const ROUNDHOUSE = .95, CLUBBED = .6, /** a head goes nearly square across the blow, and at once */ HEADLONG = 1.25;
/** They come apart at the neck, the elbows, the knees and over the belt: see ripped.ts. */
const DWARVES = new Set(['vanguard', 'demolitionist', 'mountainMage']);
/** Where such a part is on one that stands: to his left, up and ahead. */
const STOUT = { head: [0, 1.25, .04], arm: [.42, .78, .04], leg: [.15, .2, 0] };
/** What becomes of a dwarf. He has not much of a neck, but it is where a man's axe comes along anyway. */
function stout(f: Fate, w: Pick<Wound, 'tick' | 'part' | 'how'>, by: Killer, why: string, limb: Limb | undefined, r: (i: number) => number, trodden: boolean) {
  const t = w.tick, crushed = heavy(w.how, by, why), club = by?.type === 'troll' || by?.type === 'golem' || by?.type === 'dornak', beast = by?.type === 'warg' || by?.type === 'zombear' || !!by?.animal, bolt = w.how === 'bolt', ballista = bolt && by?.kind === 'engine' && by.type !== 'volley';
  const blade = w.how === 'cut' && !beast && !/throwing knife/.test(why), off = (part: Part, odds: number) => { if (r(1) < odds) f.off = part; };
  if (why.startsWith('Beheaded by')) f.off = 'head';
  else if (blade && w.part === 'body' && HEWS.has(by?.type ?? '') && r(6) < .35) f.half = true;
  else if (blade || bolt) { if (w.part === 'head') off('head', .8); else if (limb) off(limb, .7); else if (w.part === 'body' && blade && CLEAVES.has(by?.type ?? '')) off('head', .45); else if (w.part === 'body' && ballista) off(r(5) < .5 ? 'armL' : 'armR', .6); }
  else if (beast && w.how === 'cut') { if (limb) off(limb, .7); f.cues.push([t, 'maul', .7, .9]); }
  else if (crushed || w.how === 'blow' && club) { if (w.part === 'head') off('head', .6); else if (limb && !(by?.kind === 'log' && limb.startsWith('arm'))) off(limb, .45); f.cues.push([t, 'slam', 1, .9]); if (!f.off || r(3) < .4) f.cues.push([t + 9, 'bone', .75]); }
  // A stone that comes to lie on him, or a giant: nothing comes off, all of him goes flat. He is thicker than a man and goes less flat.
  if (!f.off && (trodden || crushed && by?.kind === 'boulder' && w.part !== 'head')) { f.flat = .5 + .12 * r(2); for (const l of LIMBS) if (l === limb || r(20 + l.charCodeAt(0) + l.charCodeAt(3)) < .5) f.broken[l] = trodden ? t : Infinity; if (trodden) { f.pressed = t; f.cues = [[t, 'slam', 1.1, .8], ...crushing(t, r(8)), [t + 1, 'bone', .8, .85]]; } else f.slow = 2; }
  if (!f.off && !f.flat && w.part === 'head' && w.how !== 'arrow' && w.how !== 'burn') f.neck = t;
}
/** The only blades long and heavy enough to go through all of a dwarf. */
const HEWS = new Set(['knight', 'blackKnight', 'orc']);
const CLEAVES = new Set(['knight', 'blackKnight', 'orc', 'axeman', 'captain', 'reliefCavalry']);

/** The same blow always ends the same way. `key` is any number that belongs to it. */
export function fateOf(w: Pick<Wound, 'tick' | 'part' | 'how' | 'yaw'>, by: Killer, why: string, victim: string | undefined, key: number, /** what hit them hangs on ropes: see hangs */ hung = false, /** a deck that misses their head: see beside */ misses = false, /** a giant's foot or the giant itself is on them: see treads */ trodden = false): Fate {
  const f: Fate = { tick: w.tick, yaw: w.yaw, flat: 0, broken: {}, cues: [] }, r = (i: number) => hash(key, i), t = w.tick;
  // At the end of a fight of a bear or a dog and a warg (sim/bearDuel.ts) the one that is down can do nothing any more: that is no bite to be shaken off.
  const locked = /^Pinned by/.test(why) && (victim === 'warg' || by?.type === 'warg' && !by.animal), warg = victim === 'warg' || victim === 'dog' && locked;
  const limb = w.part !== 'head' && w.part !== 'body' && w.part !== 'shield' ? w.part : undefined, beast = victim === 'bear' || victim === 'zombear' || warg && locked, giant = victim === 'siegeGiant', big = victim === 'troll' || giant || beast /* too thick to be halved, and only a heavy edge goes through a limb */, club = by?.type === 'troll' || by?.type === 'golem' || by?.type === 'dornak';
  const snap = (odds: number) => { for (const [i, l] of LIMBS.entries()) if (l !== f.off && (l === limb || r(20 + i) < odds)) f.broken[l] = f.flat && !(l === limb && by?.kind === 'log') || f.flung && l !== limb && l[0] === 'l' ? Infinity : t; }; // the leg a log rolls into goes at once, those of whoever is sent flying as he comes down on them
  const deck = by?.kind === 'board';
  if (DWARVES.has(victim ?? '')) stout(f, w, by, why, limb, r, trodden);
  else if (hung) {
    // it takes them in the chest and knocks them off their feet. Everything it does to them it does there and then
    f.hung = f.flung = true;
    if (w.part === 'head' && r(1) < 0.5) { if (beast) f.off = 'head'; else f.burst = true; } else if (limb && r(1) < 0.3) f.off = limb;
    if (!f.burst && r(3) < 0.5) f.neck = t + 2;
    snap(0.45); f.cues.push([t, 'crush', 0.9, 0.9 + 0.2 * r(8)], [t + 1, 'bone', 0.8]);
  } else if (heavy(w.how, by, why)) {
    if (w.part === 'head') { if (r(1) < 0.62 && by?.kind !== 'log') { if (beast) f.off = 'head'; else f.burst = true; } else f.neck = t; } // a log on the ground does not reach a head
    else if (!beast && w.part === 'body' && by?.kind === 'boulder' && r(4) < 0.12) f.burst = true;
    // a deck lands on the heads first. A log comes along the ground and has only the legs
    else if (!beast && deck && !misses && r(4) < 0.3) f.burst = true;
    else if (limb && r(1) < 0.4 && !(by?.kind === 'log' && limb.startsWith('arm'))) f.off = limb;
    // struck on the head or not, whoever is under a deck holds it up until it has him down: see wood
    if (victim !== 'troll' && victim !== 'zombear' && (w.part !== 'head' || deck) && !(by?.kind === 'boulder' && (f.off || f.burst))) f.flat = (deck ? 0.7 : 0.56) + (deck ? 0.12 : 0.2) * r(2);
    if (f.flat) f.slow = deck ? 0 : by?.kind === 'log' ? 6 : 2;
    if (!f.burst && r(3) < 0.4) f.neck = t;
    // a rock on the head leaves him standing a moment before the neck gives. Under a weight it goes once the body is down, where it can be seen, and under a deck once that has them down
    if (f.neck !== undefined) f.neck = t + (w.part === 'head' && !f.flat ? 42 /* he stays up on it, and then it gives: HELD in deaths.ts */ : deck ? 4 : 24);
    if (w.part !== 'head' || f.flat) snap(0.5);
  } else if (w.how === 'blow' && club) {
    f.flung = true;
    if (w.part === 'head') { if (beast) { if (r(1) < .6) f.off = 'head'; } else if (r(1) < 0.5) f.burst = true; else f.off = 'head'; }
    else if (limb && r(1) < 0.45) f.off = limb;
    if (w.part === 'body' || r(3) < 0.35) f.neck = t + 1;
    snap(0.6);
  } else if ((by?.animal === 'bear' || by?.type === 'zombear' || locked) && w.how === 'cut') {
    // The paw follows through. It does not hold the victim like a warg.
    if (limb && !warg && r(1) < (big ? .4 : .56)) f.off = limb;
    else if (w.part === 'head') { if (beast && by?.animal !== 'dog' && r(1) < .5) f.off = 'head'; else f.neck = t + 7; }
    if (warg && f.off) Object.assign(f, launched(victim as 'warg' | 'dog', f.off, []));
    snap(.26);
    f.cues.push([t, 'slam', .95, .81], [t + 3, 'maul', .72, .82]);
  } else if (by?.animal === 'dog' && w.how === 'cut') {
    // A dog takes hold low. Only a limb can travel with the muzzle.
    f.maul = { by: '', dog: true, from: t, part: limb ?? 'body', toward: 0, drop: Infinity };
    if (limb && !big && r(1) < .8) { f.off = limb; f.tick = t + TUG; }
    else if (limb) f.broken[limb] = t + 7;
    f.cues.push([t, 'maul', .88, 1.14], [t + 10, 'maul', .55, 1.22]);
  } else if (by?.type === 'warg' && w.how === 'cut') {
    const part = w.part === 'shield' ? 'body' : w.part; f.maul = { by: '', from: t, part, toward: 0, drop: Infinity };
    if (part === 'body') f.neck = t + HOLD + 19; else if (!big && r(1) < 0.85) { f.off = part; f.tick = t + WRING; } else if (limb) f.broken[limb] = t + HOLD + 5;
    // the jaws close, then each jerk is heard. A bite that slips off early is not shaken
    f.cues.push([t + BITE, 'maul', 0.62, 0.92], [t + BITE, 'bone', 0.36, 1.1]); if (!f.off) f.cues.push(...shaken(t));
  } else if (w.how === 'blow' && by?.kind === 'unit') {
    if (w.part === 'head') f.neck = t; else if (limb && !big && r(1) < 0.25) f.off = limb;
    snap(0.12);
  } else if (w.how === 'cut' && !/throwing knife|by a lance/.test(why) /* a point goes in, it takes nothing off */ || w.how === 'bolt') {
    const ballista = w.how === 'bolt' && by?.kind === 'engine' && by.type !== 'volley'; // the volley cart's are no bigger than a crossbow's
    if (w.part === 'body') { if (!big && r(1) < (ballista ? 0.6 : CLEAVES.has(by?.type ?? '') ? 0.45 : 0)) f.half = true; if (ballista) f.driven = true; }
    else if (why.startsWith('Beheaded by')) f.off = 'head'; else if (w.part !== 'shield') { if (r(1) < (ballista ? 0.85 : !big ? limb?.startsWith('arm') && w.how === 'cut' ? .8 /* a blade through an arm seldom only breaks it */ : 0.7 : CLEAVES.has(by?.type ?? '') ? .5 : 0)) f.off = w.part; else if (limb) f.broken[limb] = t; }
  } else if (by?.kind === 'trap' && why.startsWith('Fell into')) {
    f.broken.legL = f.broken.legR = t; if (r(1) < 0.5) f.neck = t;
  }
  // engines and falling masonry can take a limb off a giant. Nothing takes its head but a vanguard on its back
  if (giant && !why.startsWith('Beheaded by') && (f.burst || f.half || f.off === 'head' || f.off && !heavy(w.how, by, why) && by?.kind !== 'engine')) { f.burst = f.half = undefined; f.off = undefined; f.tick = t; }
  if (parted(f) && !f.maul && by?.kind === 'unit' && !by.animal && (club || w.how === 'cut' && CLEAVES.has(by.type ?? ''))) f.yaw += f.swung = f.off === 'head' ? HEADLONG : club ? CLUBBED : ROUNDHOUSE;
  if (club && f.flung && f.off?.startsWith('arm')) f.gone = f.tick + 6;
  if (f.burst) { f.cues.push([f.tick, 'burst', 0.9]); if (!f.flung && ARMED.has(victim ?? '')) f.cues.push([f.tick, 'clash', 0.7, 1.6]); }
  if ((f.off || f.half) && !f.maul) f.cues.push([f.tick, 'sever', 0.85, f.half ? 0.82 : 1]);
  // several under one trap are heard one after another, not as a single crack
  const lag = f.flat && by?.kind !== 'boulder' ? Math.floor(r(9) * 9) : 0;
  if (f.flat && by?.kind !== 'boulder') f.cues.push(...crushing(t + lag, r(8)));
  // the shin a log rolls into cracks as it is crushed, not when the log is off him again
  if (f.flat && by?.kind === 'log' && limb && f.broken[limb] === t) f.cues.push([t + lag, 'bone', 0.85]);
  if (by?.kind === 'boulder' || club || hung || f.flat) f.cues.push([club ? f.tick : t, 'slam', club ? 1.15 : deck ? 1.2 : 0.95, deck ? 0.72 : undefined]);
  // the whole weight of a deck comes down through armour and bone together
  if (deck && f.flat) f.cues.push([t + 1, 'crush', 1.2, 0.62], [t + 3, 'bone', 0.9, 0.7], [t + 5, 'clash', 0.5, 0.55]);
  // a stump is heard as it pumps
  if (parted(f) && !f.half && !f.flat && !f.maul) f.cues.push(...pumps(f.tick));
  // and a knock on the head is heard apart from the neck that gives after it: see snapped in deaths.ts
  if (f.neck !== undefined) { f.cues.push([f.neck, 'neck', w.part === 'head' ? 1 : 0.8]); if (w.part === 'head' && !f.maul) { f.cues.push([f.neck, 'snap', 0.6, 1.5]); if (f.neck > t + 20) f.cues.push([t, 'knock', 0.7, 0.9]); } }
  const n = Object.values(f.broken).filter(Number.isFinite).length; if (n && !f.maul && !f.flat && !f.hung /* the log is heard once for each of them */) f.cues.push([t + 9, 'bone', 0.75]); if (n > 2 && !f.flat && !f.hung) f.cues.push([t + 16, 'bone', 0.6, 0.86]);
  // they hold it up a while: all that is heard of the blow is wood on helmets and shields, and the rest comes when it has them down
  if (deck && f.flat) { f.falls = f.cues.map(([at, ...c]) => [at - t, ...c]); f.cues = [[t, 'slam', .5, .95], [t, 'knock', .8, .62], [t + 1, 'clash', .4, .7]]; if (f.neck !== undefined) f.neck = Infinity; }
  return f;
}

const crushing = (t: number, pitch: number): Cue[] => [[t, 'crush', 1, 0.9 + 0.2 * pitch], [t + 8, 'crush', 0.6, 0.78], [t + 20, 'thud', 0.45, 0.8]];
/** How low a weight has to be over the ground before the limbs give under it, in metres: about where it lies on somebody who lies there. */
const PRESSED = .7;
/** Nothing under a rock, a log or a deck breaks before the weight has come down that far, and only what is under it then. If it never does they are dead of the blow, not crushed. */
function press(r: Recording, f: Fate, slot: number, by: string, rock: boolean, tick: number) {
  // whoever still holds a deck up is under it as soon as it is too low for that. One it has let go of, or only struck with its edge, lies there already, and it has to come all the way down to him
  const held = (t: number) => f.falls && roofOver(r, slot, by, f.tick, t)?.crushed !== undefined, on = (t: number) => held(t) || weightOver(r, slot, by, f.tick, t) < PRESSED; if (!on(tick)) return;
  let t = f.tick; while (!on(t)) t++; f.pressed = t;
  // a head bursts between the wood and the man who held it up. On whoever lay there before it came down it rests on his limbs, or on those beside him, and his head stays whole
  if (f.falls && f.burst && !held(t)) { f.burst = undefined; f.falls = f.falls.filter(c => c[1] !== 'burst'); }
  if (rock) f.cues.push(...crushing(t, hash(f.tick, 8))); else if (f.falls) { const loud = 1 / (1 + .2 * (f.nth ?? 0)); f.cues.push(...f.falls.map(([at, name, vol, rate]): Cue => [t + at, name, vol * loud, rate])); if (f.neck !== undefined) f.neck = t + 4; }
  const under = (l: Limb) => weighs(r, slot, by, t, l[0] === 'a' ? 1 : -1, l[3] === 'L' ? 1 : -1), n = LIMBS.filter(l => f.broken[l] === Infinity && (under(l) || void delete f.broken[l]));
  // a stone never lies on somebody without a mark: chance may spare no more than one of what is under it, or the broken one is as like as not on the far side
  if (rock && n.length < 2) n.push(...LIMBS.filter(l => l !== f.off && !n.includes(l) && under(l)).slice(n.length - 2)); for (const l of n) f.broken[l] = t;
  // whoever is swept off their feet has an arm across it as they go over
  if (f.slow === 6 && !n.some(l => l[0] === 'a')) { const l = hash(f.tick, 32) < .5 ? 'armL' : 'armR'; if (l !== f.off) { f.broken[l] = t + 1; f.cues.push([t + 1, 'bone', 0.6, 0.9]); } }
  if (n.length && !(f.slow === 6 && f.cues.some(c => c[1] === 'bone'))) f.cues.push([t + 1, 'bone', 0.75]); if (n.length > 2 && f.slow !== 6) f.cues.push([t + 8, 'bone', 0.6, 0.86]);
}

/** Ticks that whoever a hanging log sweeps off their feet is off the ground. */
export const HURLED = 28;
/** When a body that dropped hard hits the ground, if the recording has got that far. Under about 2 m nothing breaks. */
export function landing(r: Recording, slot: number, from: number, hard = -6): number | undefined {
  let fast = false, speed = 1;
  for (let i = frameAt(r, from) + 1; i < r.frames.length && r.frames[i].tick < from + 5 * HZ; i++) {
    const a = r.frames[i - 1], b = r.frames[i], o = slot * STRIDE + 1; if (slot >= a.n) continue;
    const v = ((b.xf[o] - a.xf[o]) / QP) * HZ / Math.max(1, b.tick - a.tick);
    // between two pictures: as long as it takes to fall that last bit as fast as before
    if (fast && v > -2) return Math.min(b.tick, a.tick + Math.ceil(Math.max(0, a.xf[o] - b.xf[o]) / QP / speed * HZ)); if (v < hard) fast = true; speed = Math.max(1, -v);
  }
}

/** It has begun to go for somebody else. */
const bites = (all: Exchange[], from: number, after: number, at: number) => { for (let i = since(all, after + 1); i < all.length && all[i].tick <= at - 13; i++) if (all[i].from === from && all[i].result === 'windup') return true; return false; };
const P = new Float32Array(POSE);
/** Where the ground is under whoever was last read into P, by the lowest point of them. */
const ground = (d: readonly number[]) => P[1] - d[0] - d[1] * Math.abs(1 - 2 * (P[3] ** 2 + P[5] ** 2));
/** Whether a log that hits someone is well off the ground, on its ropes. */
const hangs = (r: Recording, slot: number, by: number, tick: number) => { const fi = frameAt(r, tick); if (r.bodies[by].kind !== 'log' || !pose(r, slot, tick, fi, P)) return false; const low = P[1] - r.bodies[slot].dims[0] - r.bodies[slot].dims[1]; return pose(r, by, tick, fi, P) && P[1] - low > .9 && P[1] - low < 2.4; };
/** A deck comes down beside someone's head: its edge takes them in the back and leaves the head alone. A head is a little ahead of the feet. */
/** Whether a giant that fell or stamped has whoever died of it under it, and not only near it. Its feet come down as far to the side and ahead as its clips have them: the golem's right one, both of a Dornak. */
const treads = (r: Recording, slot: number, by: number, tick: number, why: string) => {
  const type = r.bodies[by].type ?? '', stamps = why.startsWith('Stamped on'); if (!/^(troll|golem|dornak|siegeGiant)$/.test(type) || !stamps && !why.startsWith('Crushed under')) return false; const golem = type === 'golem'; if (!stamps && !golem) return true;
  const fi = frameAt(r, tick); if (!pose(r, slot, tick, fi, P)) return false; const x = P[0], z = P[2]; if (!pose(r, by, tick, fi, P)) return false; const yaw = Math.atan2(2 * (P[3] * P[5] + P[6] * P[4]), 1 - 2 * (P[3] * P[3] + P[4] * P[4])), s = Math.sin(yaw), c = Math.cos(yaw), left = (x - P[0]) * c - (z - P[2]) * s, ahead = (x - P[0]) * s + (z - P[2]) * c;
  return !stamps ? Math.abs(left) < 1.1 && ahead > -.5 : golem ? Math.hypot(left + 1.05, ahead - .65) < .8 : Math.hypot(Math.abs(left) - .82, ahead - .6) < .65;
};
const beside = (r: Recording, slot: number, by: number, tick: number) => {
  const fi = frameAt(r, tick - 1), b = r.bodies[by]; if (b.kind !== 'board' || !pose(r, slot, tick - 1, fi, P)) return false; const x = P[0] + .3 * (P[3] * P[5] + P[6] * P[4]), z = P[2] + .15 * (1 - 2 * (P[3] * P[3] + P[4] * P[4])); if (!pose(r, by, tick - 1, fi, P)) return false;
  const e = 2 * (P[3] * P[5] + P[6] * P[4]), c = 1 - 2 * (P[3] * P[3] + P[4] * P[4]), dx = x - P[0], dz = z - P[2]; return Math.abs(dx * c - dz * e) > b.dims[0] / 2 + .05 || Math.abs(dx * e + dz * c) > b.dims[2] / 2 + .05;
};
interface Known { down: number; /** water breaks nothing */ wet: boolean; wound?: Wound; fate?: Fate; /** frames read when the landing was last looked for */ read: number; /** and when the ground under it was */ sunk?: number }
const known = new WeakMap<Recording, Map<string, Known>>();
/** How someone met their end, or nothing while they live and after an arrow or a burn. */
export function fateAt(r: Recording, id: string, tick: number): Fate | undefined {
  const ix = indexOf(r), down = ix.down.get(id), slot = ix.slot.get(id); if (down === undefined || slot === undefined || down > tick || r.bodies[slot].type === 'golem' || r.bodies[slot].type === 'dornak' || creature(r.bodies[slot].type) && !DWARVES.has(r.bodies[slot].type!) /* a mount or a flyer stays in one piece, see mountRig.ts */) return;
  const type = r.bodies[slot].animal === 'bear' ? 'bear' : r.bodies[slot].type, undead = type === 'zombear';
  let all = known.get(r); if (!all) known.set(r, all = new Map());
  const wound = ix.wounds.get(id)?.findLast(w => w.last); let k = all.get(id);
  if (!k || k.down !== down || k.wound !== wound) {
    let why = '', by = wound?.by; for (let i = since(r.events, down); i < r.events.length && r.events[i].tick === down; i++) { const e = r.events[i]; if (e.type === 'down' && e.id === id) { why = e.inferred ?? ''; by ??= e.other; } }
    const killer = ix.slot.get(by ?? ''), w = wound ?? { tick: down, part: 'body' as const, how: 'spike' as const, yaw: 0 };
    all.set(id, k = { down, wound, read: 0, wet: /moat|water/.test(why), fate: fateOf(tornOff(r, id, down).some(l => l.off === w.part) ? { ...w, part: 'body' } : w /* what is gone cannot come off again */, killer === undefined ? undefined : r.bodies[killer], why, type, down * 31 + slot, killer !== undefined && w.how === 'blow' && hangs(r, slot, killer, down), killer !== undefined && beside(r, slot, killer, down), killer !== undefined && treads(r, slot, killer, down, why)) });
  }
  const f = k.fate!, m = f.maul;
  if (undead && !parted(f)) return; // it is not held up by its bones: whole, it only drops
  if (f.nth === undefined && (f.hung || f.flat && f.slow !== 2)) { f.nth = 0; for (const w of r.wounds ?? []) if (w.last && w.by === wound?.by && (w.tick < down || w.tick === down && w.id < id)) f.nth++; }
  if (f.flat && f.pressed === undefined) { const by = wound?.by ?? '', b = ix.slot.get(by); press(r, f, slot, by, b !== undefined && r.bodies[b].kind === 'boulder', tick); }
  if (f.falls && !f.aside && f.pressed === undefined && tick >= down + 2 && !roofOver(r, slot, wound?.by ?? '', down, down + 2)) { f.aside = true; f.cues.push(...f.falls.filter(c => c[1] === 'bone' || c[1] === 'sever').map(([at, ...c]): Cue => [down + at, ...c])); } // only its edge got him
  // a deck that hangs on them groans before it comes down the rest of the way, and something in one after the other of them gives
  if (f.falls && !f.groans && tick >= down + 26) { f.groans = true; const roof = roofOver(r, slot, wound?.by ?? '', down, down + 26); if (!f.nth && (f.pressed ?? tick) >= down + 26) f.cues.push([down + 26, 'creak', .55, .72], [down + 62, 'creak', .7, .62]); if (roof && !roof.gone && !roof.crushed) f.cues.push([down + 30 + 9 * (f.nth ?? 0), 'bone', .3, 1.1 + .1 * (f.nth ?? 0)]); }
  if (m && f.off && !m.torn) {
    // It comes away after the tug, or when the beast is off with it: a dog at once, a warg only when it would be drawn out of reach.
    const b = ix.slot.get(m.by || (m.by = wound?.by ?? ''));
    let start: [number, number] | undefined;
    for (let i = frameAt(r, down) + (m.dog ? 1 : 0); b !== undefined && i < r.frames.length && r.frames[i].tick <= Math.min(tick, down + (m.dog ? TUG : WRING)); i++) {
      const { xf, n, tick: at } = r.frames[i], o = b * STRIDE, v = slot * STRIDE; if (b >= n || slot >= n) continue;
      if (!m.dog) { if (!start) { start = [xf[o], xf[o + 2]]; } if (at >= (ix.down.get(m.by) ?? Infinity) || at >= down + 12 && Math.hypot(xf[o] - start[0], xf[o + 2] - start[1]) > REACH * QP || bites(ix.exchanges, b, down, at)) { f.tick = at; m.torn = true; break; } }
      else if (at >= down + 6 && (Math.floor((xf[o + 8] * 2) / QS + 1e-3) === ANIM.leap || Math.hypot(xf[o] - xf[v], xf[o + 2] - xf[v + 2]) > 1.6 * QP)) { f.tick = at; m.torn = true; break; }
    }
    if (tick >= down + (m.dog ? TUG : WRING)) m.torn = true;
    if (m.torn) { m.drop = f.tick + KEEP; if (!m.dog) f.cues.push(...shaken(down).filter(c => c[0] < f.tick)); f.cues.push([f.tick, 'rip', 1], [f.tick, 'sever', 0.9], [f.tick, 'bone', 0.8, 1.25], [f.tick + 2, 'crush', 0.5, 1.5], ...pumps(f.tick)); }
  }
  // Release before the next committed bite, also on a direct seek into a replay.
  if (m?.dog && f.off && m.torn && !m.spot) {
    const slot = ix.slot.get(m.by);
    for (let i = since(ix.exchanges, down + 1); i < ix.exchanges.length; i++) {
      const next = ix.exchanges[i];
      if (next.tick > Math.min(tick, m.drop)) break;
      if (next.from === slot && next.result === 'windup') {
        m.drop = Math.max(f.tick, next.tick);
        break;
      }
    }
  }
  if (f.gone && !f.tore && f.at && tick >= f.gone && pose(r, slot, f.gone, frameAt(r, f.gone), P)) f.tore = [P[0], f.at[1], P[2], f.at[3]];
  if (!f.at && tick >= (m ? m.from : f.tick) && pose(r, slot, down, frameAt(r, down), P)) {
    const face = Math.atan2(2 * (P[3] * P[5] + P[6] * P[4]), 1 - 2 * (P[3] * P[3] + P[4] * P[4])), low = P[1] - r.bodies[slot].dims[0] - r.bodies[slot].dims[1]; if (type === 'bear' || undead || type === 'troll') Object.assign(f, launched(type, f.off, r.bodies[slot].dims));
    if (DWARVES.has(type ?? '') && f.off) { const [x, y, z] = f.off === 'head' ? STOUT.head : f.off.startsWith('arm') ? STOUT.arm : STOUT.leg; f.size = 1; f.up = y; f.from = [f.off.endsWith('R') ? -x : x, z]; f.short = true; }
    if (DWARVES.has(type ?? '') && f.half) f.short = true;
    const t = m ? m.from : f.tick; if (pose(r, slot, t, frameAt(r, t), P)) f.at = [P[0], low, P[2], face];
    // what they held is heard where it is seen to hit the ground, and so is a head or a limb, softly
    if (r.scenario.moats?.length) f.moats = r.scenario.moats;
    // only what stands higher than the ground they are on, and near enough to be reached
    const walls = r.scenario.terrain?.filter(({ c, h }) => c[1] + h[1] > low + 0.6 && Math.abs(c[0] - P[0]) < h[0] + 8 && Math.abs(c[2] - P[2]) < h[2] + 8); if (walls?.length) f.walls = walls;
    if (low > 1 && !f.flung) f.stones = masonry(r, P[0], low, P[2], t);
    if (low <= 1 && f.off?.startsWith('arm') && !f.flung) f.on = masonry(r, P[0], low, P[2], t, true); // what comes off may come down on a block beside them
    if (f.size && f.off && f.at) dropped(r, f, t);
    // or splashes
    const who = r.bodies[slot].type ?? '', lands = (i: number, up: number, push: number, from: number, size: number, dry?: [SoundName, number, number]) => {
      const K = f.size ?? 1; up *= K; const s = tossed({ ...f, tick: from }, tick, up, K, i, push), at = from + Math.ceil(s.T * HZ - .5) + (!i && f.gone ? f.gone - f.tick : 0);
      if (s.wet) { const end = tossed({ ...f, tick: from }, at, up, K, i, push); (f.wash ??= []).push([end.x, end.z, at, size]); f.cues.push([at, 'splash', size, 0.8 + 0.17 / size]); } else if (dry) f.cues.push([at, ...dry]);
    };
    if (ARMED.has(who) && (parted(f) || f.flat || f.flung)) { const from = m ? m.from : f.tick; lands(71, f.flat ? .45 : .85, 0.85, from, 0.36, ['clash', 0.36, 0.66 + 0.2 * hash(f.tick, 11)]); if (SHIELDED.has(who)) lands(33, f.flat ? .45 : .85, 0.85, from, 0.42, ['knock', 0.34, 0.8]); }
    if (f.falls) { /* nothing has come off yet */ } else if (f.off && !m) lands(0, partHeight(f), 1, f.tick, 0.55, ['thud', f.off === 'head' ? 0.34 : 0.26, f.off === 'head' ? 1.5 : 1.7]);
    // the empty helmet rings where it comes down
    else if (f.burst) lands(0, partHeight(f), 1, f.tick, 0.55, ARMED.has(who) ? ['clash', 0.5, 1.45] : undefined);
  }
  if (m) {
    const b = ix.slot.get(m.by || (m.by = wound?.by ?? ''));
    if (!m.toward && b !== undefined && pose(r, slot, down, frameAt(r, down), P)) { const x = P[0], z = P[2]; if (pose(r, b, down, frameAt(r, down), P)) m.toward = Math.atan2(P[0] - x, P[2] - z) || 1e-6; }
    // it lets go when it is killed, too
    if (!m.spot && b !== undefined && f.off) { const end = Math.min(m.drop, Math.max(f.tick, Math.min(ix.down.get(m.by) ?? Infinity, r.bodies[b].died))); if (tick >= end && pose(r, b, end, frameAt(r, end), P)) { const a = Math.atan2(2 * (P[3] * P[5] + P[6] * P[4]), 1 - 2 * (P[3] * P[3] + P[4] * P[4])); m.drop = end; const reach = m.dog ? .68 : .95; m.spot = [P[0] + Math.sin(a) * reach, P[2] + Math.cos(a) * reach, a]; f.cues.push([end + 23, 'thud', .3, 1.25]); } }
  }
  if (!k.wet && !undead && f.landed === undefined && k.read !== r.frames.length && (k.read === 0 || r.frames[k.read - 1].tick < down + 5 * HZ)) {
    k.read = r.frames.length; const drops = slumps(f), t = (drops ? undefined : landing(r, slot, down, f.flung ? -2.5 : -6)) ?? ((f.hung || drops) && r.frames.at(-1)!.tick >= down + HURLED ? down + HURLED : undefined);
    if (t !== undefined) { f.landed = t; f.cues = f.cues.filter(c => c[1] !== 'sever' || c[0] <= t || c[0] > t + 20); /* the stump is not heard right after the crash: it would pass for one more bone in somebody who lies still */ if (pose(r, slot, t, frameAt(r, t), P)) f.fell = [P[0], drops ? f.at![1] : ground(r.bodies[slot].dims), P[2], f.at?.[3] ?? 0]; f.cues.push([t, 'slam', 1, 0.86]); for (const l of ['legL', 'legR'] as const) if (f.broken[l] === Infinity || !f.flung && l !== f.off) f.broken[l] = Math.min(t, f.broken[l] ?? t); if (!f.hung && !f.burst && f.off !== 'head' && hash(down, slot) < 0.55 && f.neck === undefined) { f.neck = t; f.cues.push([t, 'neck', 0.9]); } f.cues.push([t, 'crush', 0.6, 1.15], [t, 'bone', 0.9]); }
  }
  if (!f.gives && f.neck !== undefined && tick >= f.neck && !m && !f.flat && f.cues.some(c => c[1] === 'knock' && c[0] === f.tick) && f.at && pose(r, slot, f.neck, frameAt(r, f.neck), P)) { const a = Math.atan2(2 * (P[3] * P[5] + P[6] * P[4]), 1 - 2 * (P[3] * P[3] + P[4] * P[4])); f.gives = [P[0] + .8 * Math.sin(a - .9), f.at[1], P[2] + .8 * Math.cos(a - .9), a - .9]; } // the arm he holds it out with is that long
  // he may come down on his head and be a hand above the ground still: the ground is where he has sunk to a moment later
  if (f.fell && k.sunk !== r.frames.length && !(k.sunk && r.frames[k.sunk - 1].tick >= f.landed! + 24)) { k.sunk = r.frames.length; for (let t = f.landed!, end = Math.min(t + 24, r.frames[k.sunk - 1].tick); t <= end; t += 3) if (pose(r, slot, t, frameAt(r, t), P)) f.fell[1] = Math.min(f.fell[1], ground(r.bodies[slot].dims)); }
  // a shield held up against a deck falls when that has gone, and not from the blow: see boardOver
  if (f.falls && f.board !== false && tick >= down + 26) {
    const roof = roofOver(r, slot, wound?.by ?? '', down, tick), knock = roof && f.board === undefined ? f.cues.findIndex(c => c[1] === 'knock' && c[0] > down + 1) : -1; if (knock >= 0) f.cues.splice(knock, 1);
    f.board = f.board || knock >= 0; if (f.board && (roof?.crushed ?? roof?.gone) !== undefined) { f.board = false; if (roof!.crushed === undefined) f.cues.push([roof!.gone! + 22, 'knock', .34, .8]); }
  }
  if (f.falls) return wood(r, f, slot, wound?.by ?? '', tick);
  return f.flat || m || f.cues.some(c=>c[1]==='maul') || parted(f) || f.neck !== undefined || Object.keys(f.broken).length ? f : undefined;
}

const LAID = new Float32Array(POSE);
/** The blocks of a wall within reach of whoever stands there, none if there are none. */
export function masonry(r: Recording, x: number, y: number, z: number, tick: number, any?: boolean /* loose stones too */) {
  const out: Stone[] = [], fi = frameAt(r, tick);
  for (const b of r.bodies) if (b?.kind === 'stone' && (any || b.type === 'block') && tick >= b.born && tick < b.died && pose(r, b.slot, tick, fi, LAID) && LAID[1] < y + 1 && Math.hypot(LAID[0] - x, LAID[2] - z) < 1.8) out.push([LAID[0], LAID[1], LAID[2], b.dims[0] / 2, b.dims[1] / 2, b.dims[2] / 2, Math.atan2(2 * (LAID[3] * LAID[5] + LAID[6] * LAID[4]), 1 - 2 * (LAID[3] * LAID[3] + LAID[4] * LAID[4]))]);
  return out.length ? out : undefined;
}

/** Whoever a deck comes down on is whole for as long as they hold it up. What it takes off comes off when it has them down, and if it slides away over them nothing does. */
function wood(r: Recording, f: Fate, slot: number, by: string, tick: number) {
  const whole: Fate = f.whole = Object.assign(f.whole ?? {} as Fate, f, { burst: undefined, off: roofOver(r, slot, by, f.tick, f.tick + 2) ? undefined : f.off, whole: undefined, late: undefined }); whole.whole = whole; if (f.pressed === undefined || tick < f.pressed) return whole;
  if (!f.late) { const o = roofOver(r, slot, by, f.tick, f.pressed), on = f.at && pose(r, slot, f.pressed, frameAt(r, f.pressed), P); f.late = { ...f, tick: f.pressed, at: on ? [o?.x ?? P[0], f.at![1], o?.z ?? P[2], f.at![3]] : f.at }; }
  return Object.assign(f.late, f, { tick: f.pressed, at: f.late.at, up: f.off && f.off !== 'head' ? .3 : .5 /* he is down by then */, late: undefined });
}

/** How loud those who live may shout, 0 to 1: for two seconds and a half after somebody died badly they do not drown it. */
export function hush(r: Recording, tick: number) {
  for (let i = since(r.events, tick); --i >= 0 && r.events[i].tick > tick - 2.5 * HZ;) if (r.events[i].type === 'down' && fateAt(r, r.events[i].id, tick)) return .4;
  return 1;
}
/** Bone and flesh to be heard after tick a, up to b. Those who live through a hard fall or a heavy blow are heard too. */
export function goreCues(r: Recording, a: number, b: number) {
  const out: { e: Pick<SimEvent, 'pos'>; name: SoundName; vol: number; rate?: number }[] = [], ix = indexOf(r);
  for (const k of KNOCKS.get(r) ?? []) if (k.name !== 'swing' && k.tick > a && k.tick <= b) out.push({ e: k, name: k.name === 'clash' ? k.name : 'thud', vol: k.vol, rate: k.rate });
  for (let i = since(r.events, a - 5 * HZ); i < r.events.length && r.events[i].tick <= b; i++) {
    const e = r.events[i], add = ([t, name, vol, rate]: Cue) => { if (t > a && t <= b) out.push({ e, name, vol, rate }); };
    if (e.type === 'down') fateAt(r, e.id, b)?.cues.forEach(add);
    else if (e.type === 'fall') { const s = ix.slot.get(e.id), t = s === undefined ? undefined : landing(r, s, e.tick); if (t !== undefined && !(ix.down.get(e.id)! <= t)) add([t, 'bone', 0.5, 0.9]); }
    else if (e.type === 'hurt' && tornOff(r, e.id, e.tick).some(l => l.tick === e.tick && (l.cues.forEach(add), true))) continue;
    else if (e.type === 'hurt' && e.tick > a) { const s = ix.slot.get(e.other ?? ''), k = s === undefined ? undefined : r.bodies[s]; if (ix.wounds.get(e.id)?.some(w => w.tick === e.tick && (heavy(w.how, k, e.inferred ?? '') || w.how === 'blow' && k?.type === 'troll'))) add([e.tick, 'bone', 0.5]); }
  }
  return out;
}
