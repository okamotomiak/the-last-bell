// How orcs, captains, shield bearers, ladder men, crews, masons, villagers and the seven fighters hold themselves, played from their animated models
// (folk-data.ts) on the people of the game. Everything follows from the recorded act and the moment in it, and from what the
// painter has read about it in the recording (see folkCues.ts), so a jump in the replay shows the same.
import { ANIM } from '../../sim/tune.ts';
import { actorName } from './cast.ts';
import { J, HY, TP, TY, HP, HW, LX, LZ, LE, RX, RZ, RE, RH, RK, LH, LK, GX, GZ, GP, GW, GO, GR, GL, SX, SZ, OX, OZ, ST, PR, PL, shouldered, RA, LA, GY } from './people.ts';
import { post } from './guardMoves.ts';
import { POSES as FOLK } from './folk-data.ts';
import { SWEEP } from './sweep-data.ts';

const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, mix = (a: number, b: number, t: number) => a + (b - a) * t, round = (x: number) => x - Math.floor(x);
const seg = (p: number, a: number, b: number) => { const x = clamp((p - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

/** What the painter knows about whoever is drawn next. All in ticks. It is used up by one drawing. */
export interface Act { /** 1 with the sword put away */ slung: number; /** how far they stand on guard against somebody, or 1 while a bear has struck the weapon from their hand: that has poses of its own, see combat.ts */ armed: number; /** since this act began, and which one it was before */ since: number; was: number; /** how much of the way they go they run */ run: number; /** since they set off, or since they stopped */ off: number; still: number; /** since something last struck them */ hit: number; /** the tick of the replay, or -1 where there is none */ now: number;
  /** what they are about that the act does not tell, and for how long */ cue: Cue | ''; at: number; /** for a cue that has an end: how far it has got */ u: number; /** how far down somebody at the foot of a post has to bring his axe, see lowcut.ts */ low: number; /** how much his arms are up in a cheer, and so no longer swing as recorded */ up: number; /** a troll: how long ago his last swing was over, or if he is in the next one, how long before that */ swung: number }
export type Cue = 'roar' | 'rally' | 'lower' | 'turn' | 'about' | 'stone' | 'dig' | 'high' | 'tap' | 'reset' | 'lap' | 'shoulder' | 'lapped' | 'shouldered' | 'light' | 'plant' | 'foot' | 'wave' | 'log' | 'sack' | 'shove' | 'cheer';
const NOTHING: Act = { slung: 1, armed: 0, run: 0, since: 1e4, was: 0, off: 1e4, still: 1e4, hit: 1e4, now: -1, cue: '', at: 0, u: 0, low: 0, up: 0, swung: 1e4 };
export const act: Act = { ...NOTHING };
export const forget = () => Object.assign(act, NOTHING);
/** Something in both hands that is neither a weapon nor a tool of theirs: how far apart the palms are on it. */
export const burden = { what: '' as '' | 'stone' | 'sack' | 'pole' | 'mattock' | 'axe' | 'log', wide: 0 };

const POSES: typeof FOLK = { ...FOLK, 'troll.Club_Sweep': SWEEP };
export type Pose = keyof typeof POSES;
interface Rows { secs: number; n: number; w: number; v: Float32Array }
const read = new Map<Pose, Rows>();
/** The columns: TP TY TR HP HW, right arm RX RY RZ RE, left arm LX LY LZ LE, RH RK LH LK, OX OZ, ST of people.ts, written out since that file loads this one first. */
const BODY = [1, 3, 2, 4, 23, 5, 8, 6, 7, 9, 12, 10, 11, 13, 14, 15, 16, 43, 44, 46], THING = [24, 25, 26, 27, 28, 29, 30, 31, 47, 48], LEGS = 13, WIDE = 30;
export function rowsOf(name: Pose): Rows {
  let r = read.get(name); if (r) return r;
  const [secs, w, data] = POSES[name], a = new Int16Array(Uint8Array.from(atob(data), c => c.charCodeAt(0)).buffer), v = Float32Array.from(a, x => x / 100), n = v.length / w;
  // Where the hips are is told from where they begin. A clip that goes somewhere is played on the spot: the boots go to the hips.
  for (const c of [17, 18]) { let lo = Infinity, hi = -Infinity; const at = v[c]; for (let i = 0; i < n; i++) { lo = Math.min(lo, v[i * w + c]); hi = Math.max(hi, v[i * w + c]); } for (let i = 0; i < n; i++) v[i * w + c] = hi - lo > .3 ? 0 : v[i * w + c] - at; }
  read.set(name, r = { secs, n, w, v }); return r;
}
const TAU = Math.PI * 2, nearer = (x: number, to: number) => x - TAU * Math.round((x - to) / TAU);
/** The same turn of a held thing (pitch, yaw, roll from i) can be written in two ways, each round and round: writes it the way nearest to another one. */
export function alike(a: Float32Array, i: number, to: Float32Array, k = i) {
  const p = nearer(a[i], to[k]), w = nearer(a[i + 1], to[k + 1]), o = nearer(a[i + 2], to[k + 2]), p2 = nearer(Math.PI - a[i], to[k]), w2 = nearer(a[i + 1] + Math.PI, to[k + 1]), o2 = nearer(a[i + 2] + Math.PI, to[k + 2]);
  const far = (x: number, y: number, z: number) => Math.abs(x - to[k]) + Math.abs(y - to[k + 1]) + Math.abs(z - to[k + 2]);
  if (far(p, w, o) <= far(p2, w2, o2)) { a[i] = p; a[i + 1] = w; a[i + 2] = o; } else { a[i] = p2; a[i + 1] = w2; a[i + 2] = o2; }
}
const now = new Float32Array(WIDE + 8);
/** One moment of a move, u from 0 to 1. */
export function moment(name: Pose, u: number) {
  const { n, w, v } = rowsOf(name), x = clamp(u, 0, 1) * (n - 1), i = Math.min(n - 2, Math.floor(x)), f = x - i; now.fill(0);
  for (let c = 0; c < w; c++) now[c] = mix(v[i * w + c], v[i * w + w + c], f);
  return now;
}
/** Lays one moment of a move over the pose. legs: how much of that the legs get, and thing: what is held. */
export function lay(name: Pose, u: number, by = 1, legs = by, thing = by) {
  if (by <= 0 && legs <= 0 && thing <= 0) return; const m = moment(name, u), w = rowsOf(name).w;
  for (let c = 0; c < BODY.length; c++) { const k = c >= LEGS ? legs : by; if (k) J[BODY[c]] = mix(J[BODY[c]], m[c], k); }
  if (w < WIDE || !thing) return;
  const fresh = !J[GR] && !J[GL]; if (!fresh) alike(m, 23, J, GP);
  for (let c = 0; c < THING.length; c++) J[THING[c]] = mix(J[THING[c]], m[20 + c], fresh && c < 6 ? 1 : thing);
}
const loop = (name: Pose, time: number, seed: number) => round(time / rowsOf(name).secs + seed * 7.3);
/** Seconds into a move that is played once from when something happened. */
const once = (name: Pose, ticks: number, pace = 1) => ticks / 60 * pace / rowsOf(name).secs;
/** One after the other, by turns, each for some seconds: which one it is now and how far that has got. The turns begin at another moment for everybody. */
function turns<T>(list: readonly T[], each: number, time: number, seed: number): [T, number] { const t = time / each + seed * 97, i = Math.floor(t); return [list[((i * 7 + (i >> 2) * 3) % list.length + list.length) % list.length], t - i]; }

/** The axe is held where the hands of the clip hold it. The blows land at .55 of the swing, and in the packed clip that is a little earlier or later. */
const CONTACT: Partial<Record<Pose, number>> = { 'orc.Diagonal_Strike': .57, 'orc.Overhead_Chop': .52, 'farmer.Chop_1': .69, 'farmer.Chop_2': .56, 'farmer.Chop_Loop': .585, 'mason.Overhead_Split': .7, 'mason.Overhead_Swing': .86,
  'axeman.Diagonal_Strike': .53, 'axeman.Overhead_Chop': .53, 'troll.Heavy_Chop': .53, 'troll.Overhead_Split': .49, 'footman.Cut': .41, 'knight.Cut': .43, 'torch.Torch_Swing': .385 };
const struck = (name: Pose, p: number) => { const c = CONTACT[name] ?? .55; return p < .55 ? p / .55 * c : c + (p - .55) / .45 * (1 - c); };

/** An axe at the foot of a post does not swing on through the air: it bites and sits there, is worked loose and comes back up. */
function bites(name: Pose, p: number, by = 1) {
  const c = struck(name, .585), stuck = seg(p, .57, .6), loose = stuck * seg(p, .66, .7) * (1 - seg(p, .74, .78)) * Math.sin((p - .66) * 70);
  lay(name, p < .585 ? struck(name, p) : c, by); J[GP] += .05 * loose * by; J[TY] += .04 * loose * by; lay(name, 0, seg(p, .76, 1) * by); J[GY] += .2 * seg(p, .76, .86) * (1 - seg(p, .9, 1)) * by;
  // It comes in from his right with the edge turned to the wood, and goes out again the same way, so that the head never passes through the post.
  const flat = seg(p, .36, .48) * (1 - seg(p, .86, .97)) * by, out = 1 - seg(p, .47, .585) + seg(p, .76, .85);
  J[GO] += 1.1 * flat; J[GW] -= (.11 + .6 * out) * flat; J[GZ] -= .1 * flat;
}

function orc(code: number, p: number, go: number, time: number, seed: number) {
  const free = 1 - act.armed;
  if (code === ANIM.move) lay('orc.Stand', loop('orc.Stand', time, seed), (1 - go) * free);
  else if (code === ANIM.strike && free === 1) { const by = seg(p, 0, .1) * (1 - seg(p, .86, 1)), blow = seed * 41 % 1 < .5 ? 'orc.Diagonal_Strike' : 'orc.Overhead_Chop'; if (act.low) bites(blow, p, by); else lay(blow, struck(blow, p), by); }
  if (act.cue === 'roar') { const u = act.u, by = seg(u, 0, .1) * (1 - seg(u, .88, 1)) * free; lay('orc.Roar', u, by, by * (1 - go)); }
}
/** The standard is in his hand while he marches and stands, and on his back when he has to fight. */
function captain(code: number, gait: number, go: number, time: number, seed: number) {
  if (code !== ANIM.move || act.armed || act.slung < 1) return; burden.what = 'pole'; // first the sword goes away
  const stood = 1 - go; lay('captain.Carry', loop('captain.Carry', time, seed), 1, stood);
  lay('captain.March', round(gait / TAU), go, 0);
  if (act.off < 48) lay('captain.March_Start', once('captain.March_Start', act.off), 1 - seg(act.off, 30, 48), 0);
  if (act.still < 144) lay('captain.March_Halt', once('captain.March_Halt', act.still), (1 - seg(act.still, 110, 144)) * stood, 0);
  else { const rest = seg(act.still, 240, 300) * stood; lay('captain.Stand', loop('captain.Stand', time, seed), rest); } // he has stood a while: down with the butt of it
  const { cue, at } = act, into = seg(at, 0, 14);
  if (cue === 'rally') { const up = at / 60 / 2.4; if (up < 1) lay('captain.Raise_Standard', .4 + .6 * up, into, into * stood); else lay('captain.Rally', round(at / 60 / 4.2 - .57), 1, stood); }
  else if (cue === 'lower') { const u = once('captain.Lower_Standard', at, 1.5); if (u < 1) lay('captain.Lower_Standard', u, into, 0); else lay('captain.Lowered', loop('captain.Lowered', time, seed), 1, 0); }
  else if (cue === 'turn') lay('captain.Turn_Standard', act.u, seg(act.u, 0, .1) * (1 - seg(act.u, .8, 1)), 0);
  else if (cue === 'about') lay('captain.About_Turn', act.u, seg(act.u, 0, .1) * (1 - seg(act.u, .8, 1)), 0);
}
/** Down behind the board, and up again. The sword stays in his hand, so of the clips' spearman he has the board, the back and the legs. */
function board(name: Pose, u: number, by: number, legs = by) { const x = J[RX], z = J[RZ], e = J[RE]; lay(name, u, by, legs, 0); J[RX] = x; J[RZ] = z; J[RE] = e; const m = moment(name, u); for (let c = 0; c < 3; c++) J[SX + c] = mix(J[SX + c], m[20 + c] + (c === 2 ? .16 : c ? .04 : -.06), by);
  J[RX] = mix(x, .42, by); J[RZ] = mix(z, -.3, by); J[RE] = mix(e, -1.75, by); } // the sword drawn back beside him, clear of the board
function shield(code: number, p: number, gait: number, go: number, time: number, seed: number) {
  if (act.armed > .5 && code === ANIM.move) return; const { since, was, hit } = act, down = (into: Pose, hold: Pose, quick: number) => { const u = once(into, since, quick); if (u < 1) board(into, u, seg(since, 0, 8)); else board(hold, loop(hold, time, seed), 1); };
  if (code === ANIM.shield) { down('shield.Brace', 'shield.Brace_Hold', 1.6); if (hit < 40) board('shield.Brace_Hit', once('shield.Brace_Hit', hit + 8), 1 - seg(hit, 28, 40)); }
  else if (code === ANIM.cower && p <= .5) { down('shield.Crouch', 'shield.Crouch_Hold', 1.6); if (hit < 40) J[TP] += .12 * Math.sin(hit / 40 * Math.PI); }
  else if (code === ANIM.wall || code === ANIM.roof) { lay('shield.Shield_Walk', round(gait / TAU), .6 * go, 0, 0); }
  else if (code === ANIM.move) { if (since < 44 && (was === ANIM.cower || was === ANIM.shield)) board('shield.Stand_Up', once('shield.Stand_Up', since, 1.4), 1 - seg(since, 30, 44), (1 - seg(since, 30, 44)) * (1 - go)); }
}
const arms6 = () => [RX, RZ, RE, LX, LZ, LE]; // people.ts, which has these, loads this file first
function ladder(code: number, go: number, time: number, seed: number) {
  if (code !== ANIM.move) return; const arms = arms6().map(i => J[i]); // those of the clip are on a ladder
  if (!raising() /* he lets go for a tick or two as the ladder changes hands */) lay('ladder.Stand', loop('ladder.Stand', time, seed), 1 - go); arms6().forEach((i, k) => J[i] = arms[k]); J[TY] *= .3;
}
/** The two who put a ladder up, laid over how they carry it: the arms go where the rails are. */
export function raising() {
  if (act.cue !== 'plant' && act.cue !== 'foot') return false; const by = seg(act.u, 0, .1) * (1 - seg(act.u, .9, 1));
  const arms = arms6().map(i => J[i]); // the rails say where the hands are
  if (act.cue === 'plant') lay('ladder.Plant_Ladder', act.u, by * .85); else lay('ladder.Foot_Ladder', round(act.at / 216), by);
  arms6().forEach((i, k) => J[i] = arms[k]);
  return true;
}
const WINCH = ['crew.Winch_Crank', 'crew.Winch_Crank', 'crew.Winch_Strain'] as const;
/** The legs under a blow of someone who is no fighter: left boot ahead, back on to the right knee and then on to the left one. Both soles stay flat. */
export function braced(p: number, by = 1) {
  const hit = seg(p, .34, .55) * (1 - seg(p, .58, .83)), wind = seg(p, .02, .34) * (1 - seg(p, .34, .53));
  J[RH] = mix(J[RH], .08 + .12 * hit - .31 * wind, by); J[RK] = mix(J[RK], .22 + .7 * wind, by); J[LH] = mix(J[LH], -.44 - .29 * hit, by); J[LK] = mix(J[LK], .43 + .54 * hit, by); planted(by);
}
/** The clip has both hands on a long hammer. Theirs is short and in the right one, so the other goes out ahead for balance as he winds up and back past his hip as it comes down. */
function hammers(blow: 'mason.Overhead_Split' | 'mason.Overhead_Swing', p: number) {
  const by = seg(p, 0, .1) * (1 - seg(p, .86, 1)), up = seg(p, .02, .34) * (1 - seg(p, .38, .56)), x = J[LX], z = J[LZ], e = J[LE]; lay(blow, struck(blow, p), by, 0, 0);
  J[LX] = mix(x, .15 - 1.15 * up, by); J[LZ] = mix(z, .34 + .12 * up, by); J[LE] = mix(e, -.75 + .2 * up, by); braced(p, by);
}
function crew(code: number, p: number, go: number, time: number, seed: number) {
  if (code === ANIM.move && !act.cue) lay('crew.Idle', loop('crew.Idle', time, seed), 1 - go);
  else if (code === ANIM.crank) { const [name] = turns(WINCH, 4, time, seed); lay(name, p, .8); }
  else if (code === ANIM.push) lay('crew.Ram_Push', loop('crew.Ram_Push', time, seed), .8, .8 * (1 - go));
  else if (code === ANIM.strike) hammers('mason.Overhead_Split', p);
}
/** Whoever helps himself to what lies there. */
function loots(go: number, time: number, seed: number) {
  const { cue, u, at } = act, into = seg(at, 0, 10);
  if (cue === 'lap' || cue === 'shoulder') {
    burden.what = 'sack'; burden.wide = .24;
    // out of the rubble, on to the thighs, and for some from there on to the shoulder
    if (cue === 'lap' || u < .5) lay('crew.Lap_Lift', cue === 'lap' ? u : u * 2, into); else lay('crew.Shoulder_Lift', u * 2 - 1, 1);
  } else if (cue === 'lapped') { burden.what = 'sack'; burden.wide = .24; lay('crew.Lap_Hold', loop('crew.Lap_Hold', time, seed), 1, 1 - go); planted(1 - go); J[TP] += .06 * go; }
  else if (cue === 'shouldered') { burden.what = 'sack'; burden.wide = .24; lay('crew.Shoulder_Lift', 1, 1, 1 - go); }
}
/** What a repair needs where: low down he kneels to it, otherwise he stands. */
const HIGH = ['mason.Hammer_High', 'mason.Hammer_Strike', 'mason.Hammer_High_Pause'] as const, KNEEL = 96;
function mason(code: number, p: number, go: number, time: number, seed: number) {
  const { cue, u, at, since, was } = act;
  if (code === ANIM.move) {
    lay('mason.Stand', loop('mason.Stand', time, seed), 1 - go);
    if (cue === 'reset') lay('mason.Reset', u, seg(u, 0, .08) * (1 - seg(u, .85, 1)) * (1 - go));
    else if (was === ANIM.repair && since < 60) lay('mason.Stand_Up', once('mason.Stand_Up', since, 1.7), (1 - seg(since, 44, 60)) * (1 - go));
  } else if (code === ANIM.repair) {
    if (cue === 'stone') { burden.what = 'stone'; burden.wide = .18; if (u < .4) lay('mason.Stone_Lift', u / .4, 1); else if (u < .6) lay('mason.Stone_Hold', (u - .4) / .2, 1); else lay('mason.Stone_Set', (u - .6) / .4, 1); if (u < .1 || u > .85) burden.what = ''; }
    else if (cue === 'dig') { burden.what = 'mattock'; lay('mason.Mattock_Dig', round(at / 120), 1); }
    else if (cue === 'high') { const [name, k] = turns(HIGH, 4.2, time, seed); lay(name, name === 'mason.Hammer_Strike' ? round(k * 3) : k, 1); }
    else if (cue === 'tap') lay('mason.Mallet_Tap', round(p * 2), 1);
    else if (since < KNEEL) lay('mason.Kneel_Down', once('mason.Kneel_Down', since), 1);
    else { const [rest] = turns([0, 0, 0, 1], 2, time, seed); if (rest) lay('mason.Kneel_Idle', loop('mason.Kneel_Idle', time, seed), 1); else lay('mason.Kneel_Hammer', round(p * 2 + .5), 1); }
  } else if (code === ANIM.strike) hammers(seed * 41 % 1 < .5 ? 'mason.Overhead_Split' : 'mason.Overhead_Swing', p);
  else if (code === ANIM.pull) lay('mason.Pull_Cord', p, seg(p, 0, .15) * .8);
}
const CHOPS = ['farmer.Chop_Loop', 'farmer.Chop_1', 'farmer.Chop_Loop', 'farmer.Chop_2'] as const;
function villager(code: number, p: number, go: number, time: number, seed: number) {
  const man = actorName('villager', seed) !== 'goodwife', { cue, u, at, since, was } = act;
  if (cue === 'log') { // on a log beside the woodshed, and every so often a step along it
    burden.what = 'log'; const n = Math.floor(u), name = n % 5 === 4 ? 'farmer.Log_Step' : CHOPS[n % 5]; lay(name, u - n, 1); return;
  }
  if (code === ANIM.move) {
    const stand: Pose = man ? 'farmer.Stand' : 'villager.Stand'; lay(stand, loop(stand, time, seed), 1 - go);
    if (cue === 'wave') lay('farmer.Wave', u, seg(u, 0, .1) * (1 - seg(u, .88, 1)) * (1 - go));
    else if (was === ANIM.cower && since < 48) lay('villager.Duck', .62 + .38 * since / 48, (1 - seg(since, 36, 48)) * (1 - go));
  } else if (code === ANIM.cower && p <= .5) {
    // in a long skirt not quite down on the heels
    const low = man ? .3 : .098, held = man ? .06 : .004; lay('villager.Duck', Math.min(low, since / 140) + held * (1 + Math.sin(time * 1.4 + seed * 20)) * seg(since, 30, 60), 1);
  }
  else if (code === ANIM.work) { const [name] = turns(CHOPS, 3, time, seed); lay(name, struck(name, p), .5, .5, 0); }
  else if (code === ANIM.carry && cue === 'sack') { burden.what = 'sack'; burden.wide = .22; lay('farmer.Lift_Sack', u, 1); }
  else if (code === ANIM.water && p > .5 && p < .7) lay('villager.Lift_Bucket', (p - .5) / .19, 1);
  else if (code === ANIM.water && p >= .7 && p < .89) lay('villager.Set_Down_Bucket', (p - .7) / .18, 1);
}
/** How high the hips are through the dive, above the soles, since the packed rows do not say. */
const DIVE = [.793, .786, .754, .74, .755, .789, .792, .701, .473, .226, .122, .099];
/** Once the fuse has caught it throws itself at them, flat out, and the keg goes up before it lands. The way it covers is in the recording, see rush in irregulars.ts. */
function dives(p: number) {
  const by = seg(p, .37, .47); if (!by) return; const u = .28 + .5 * clamp((p - .42) / .58, 0, 1), x = u * (DIVE.length - 1), i = Math.floor(x);
  lay('goblin.Final_Dive', u, by); J[HY] = mix(J[HY], mix(DIVE[i], DIVE[i + 1], x - i) - .84 + .3 * seg(p, .62, .82), by);
}
/** The torch is in his right hand whatever he does. Lighting the fuse is in footPoses.ts. */
const AHEAD_BY = .5; // the clip with the shoving is two strides of the run long
function goblin(code: number, p: number, gait: number, go: number, time: number, seed: number) {
  const { hit, since } = act; if (code === ANIM.wall) return dives(p);
  lay('goblin.Stand', loop('goblin.Stand', time, seed), 1, 1 - go); planted(1 - go);
  if (code === ANIM.move) {
    lay('goblin.Torch_Run', round(gait / TAU), go, 0);
    if (act.cue === 'shove') lay('goblin.Shove_Through', round(gait / TAU * AHEAD_BY), act.u * go, 0);
  } else if (code === ANIM.cower && p <= .5) lay('goblin.Cower', Math.min(.3, since / 120) + .12 * (1 + Math.sin(time * 1.4 + seed * 20)) * seg(since, 36, 60), 1);
  else if (code === ANIM.strike) lay('goblin.Torch_Swing', struck('goblin.Torch_Swing', p), seg(p, 0, .1) * (1 - seg(p, .86, 1)));
  // An arrow stops him for a stride: chest out, head back, and then on.
  if (hit < 54) lay('goblin.Arrow_Stagger', once('goblin.Arrow_Stagger', hit), seg(hit, 0, 5) * (1 - seg(hit, 34, 54)), 0);
}
/** Walking and running, with what they carry where their own strides have it. Whoever is on guard has poses of their own for that. */
function strides(walk: Pose, run: Pose, gait: number, by: number) { const u = round(gait / TAU); lay(walk, u, by, 0); lay(run, u, by * act.run, 0); }
/** The soles lie on the ground, and the heel comes off it only for a leg far behind. */
function planted(by: number) { for (const [h, k, a] of [[RH, RK, RA], [LH, LK, LA]]) { const shin = J[h] + J[k]; J[a] = mix(J[a], Math.max(0, shin - .6) - shin, by); } }
/** One whole blow at something that does not fight back: a post, a wall, an engine. */
function hews(name: Pose, p: number) { if (act.low) bites(name, p); else lay(name, struck(name, p)); planted(1); }
/** The axe goes over the shoulder on the march and across the body at a run. */
function axeman(code: number, p: number, gait: number, go: number, time: number, seed: number) {
  const free = 1 - act.armed;
  if (code === ANIM.move) { lay('axeman.Stand', loop('axeman.Stand', time, seed), free, (1 - go) * free); planted((1 - go) * free); strides('axeman.Walk', 'axeman.Run', gait, go * free); }
  else if (code === ANIM.strike && free === 1) hews(seed * 41 % 1 < .5 ? 'axeman.Diagonal_Strike' : 'axeman.Overhead_Chop', p);
}
/** His club is shorter than the one in the clip, so to lean on it he has the hand lower. */
const CLUB = .8;
/** His brow hangs lower than in the clip, so he lifts his head to see what he hits. */
const UP = .3;
/** The clip begins with the club up already: this much of the swing it takes him to heave it there from where the last blow left it. */
const LIFT = .32;
/** Where along the club his right hand and his left are: see haft in people.ts. For the sweep they go elsewhere, see clubSweep.ts. */
export const CLUB_HAFT: [number, number] = [-.16, .1];
/** At rest he leans on the club. Against walls it comes down from over his head. */
function troll(code: number, p: number, gait: number, go: number, time: number, seed: number) {
  const free = 1 - act.armed; CLUB_HAFT[0] = -.16; CLUB_HAFT[1] = .1;
  if (code === ANIM.move) { lay('troll.Stand', loop('troll.Stand', time, seed), free, (1 - go) * free); planted((1 - go) * free); strides('troll.Walk', 'troll.Run', gait, go * free); J[GY] = mix(J[GY], Math.min(J[GY], CLUB), (1 - go) * free); }
  else if (code === ANIM.strike && free === 1) { const blow = seed * 41 % 1 < .5 ? 'troll.Heavy_Chop' : 'troll.Overhead_Split';
    lay(blow, 1); lay(blow, struck(blow, p), seg(p, 0, LIFT)); planted(1); J[HP] -= UP; }
}
/** The shield stays where it is held, so of the clips he has the trunk, the legs and the sword. */
function footman(code: number, p: number, gait: number, go: number) {
  const free = 1 - act.armed, arm = [LX, LZ, LE].map(i => J[i]);
  if (code === ANIM.move) { const u = round(gait / TAU), by = go * free; lay('footman.Walk', u, by * (1 - .8 * act.run), 0, by * (1 - act.run)); } // his run bends him low, which is not for whole armies: of it he has the legs
  else if (code === ANIM.strike && free === 1) hews('footman.Cut', p);
  [LX, LZ, LE].forEach((i, k) => J[i] = arm[k]);
}
function knight(code: number, p: number, gait: number, go: number, time: number, seed: number) {
  const free = 1 - act.armed, rest = (1 - go) * free * (1 - shouldered); // over someone who lies there the sword stays on his shoulder
  if (code === ANIM.move) { lay('knight.Stand', loop('knight.Stand', time, seed), rest); planted(rest); strides('knight.Walk', 'knight.Run', gait, go * free); }
  else if (code === ANIM.strike && free === 1) hews('knight.Cut', p);
}
/** The shot itself is in shooting.ts. A bowman goes slowly with an arrow on the string. */
function archer(type: 'archer' | 'bowman', code: number, gait: number, go: number, time: number, seed: number) {
  if (code !== ANIM.move) return;
  lay(`${type}.Stand`, loop(`${type}.Stand`, time, seed), 1, 0); // in the clip the hips are turned right round, as if there were always something to aim at
  strides(`${type}.Walk`, `${type}.Run`, gait, go);
}
/** The torch is in his right hand whatever he does. To light something he goes down to it and holds the flame there. */
function torch(code: number, p: number, gait: number, go: number, time: number, seed: number) {
  if (code === ANIM.move) { lay('torch.Stand', loop('torch.Stand', time, seed), 1, 1 - go); planted(1 - go); strides('torch.Chase', 'torch.Run', gait, go); }
  else if (code === ANIM.strike) { lay('torch.Ready', loop('torch.Ready', time, seed), 1); const by = seg(p, 0, .1) * (1 - seg(p, .86, 1)); if (act.cue === 'light') lay('torch.Set_Fire', .08 + .82 * p, by); else { lay('torch.Torch_Swing', struck('torch.Torch_Swing', p), by); J[GZ] += .07 * seg(p, .34, .46) * (1 - seg(p, .56, .68)); /* round him, not through his shoulder */ } planted(1); }
  // The hand is at the foot of the torch the game has, so what the clip has below the fist goes above it.
  const on = J[PR], flat = on * Math.cos(J[GP]); J[GX] += flat * Math.sin(J[GW]); J[GY] -= on * Math.sin(J[GP]); J[GZ] += flat * Math.cos(J[GW]); J[PR] = 0; J[GR] = 1; J[GL] = 0;
}
/** setPose calls this once the ordinary pose is laid out. */
export function folk(type: string, code: number, p: number, gait: number, amp: number, time: number, seed: number) {
  burden.wide = 0; const go = seg(amp, .1, .4);
  if (act.cue === 'lap' || act.cue === 'shoulder' || act.cue === 'lapped' || act.cue === 'shouldered') loots(go, time, seed);
  else if (type === 'orc') orc(code, p, go, time, seed); else if (type === 'orcbow') { if (code === ANIM.move) lay('orc.Bow_Ready', loop('orc.Bow_Ready', time, seed), .8 * (1 - go)); }
  else if (type === 'captain') captain(code, gait, go, time, seed); else if (type === 'shield') shield(code, p, gait, go, time, seed); else if (type === 'ladder') ladder(code, go, time, seed);
  else if (type === 'crew') crew(code, p, go, time, seed); else if (type === 'mason') mason(code, p, go, time, seed); else if (type === 'villager') villager(code, p, go, time, seed); else if (type === 'powderGoblin') goblin(code, p, gait, go, time, seed);
  else if (type === 'axeman') axeman(code, p, gait, go, time, seed); else if (type === 'troll') troll(code, p, gait, go, time, seed); else if (type === 'footman') footman(code, p, gait, go); else if (type === 'knight') knight(code, p, gait, go, time, seed);
  else if (type === 'guard') post(code, gait, go, act.run, time, seed, act.armed);
  else if (type === 'archer' || type === 'longbow' || type === 'bowman') archer(type === 'longbow' ? 'archer' : type, code, gait, go, time, seed); else if (type === 'torch') torch(code, p, gait, go, time, seed);
}
/** A new level: the weapon goes up over his head, is shaken there three times and comes down again. The boots stay as they are. */
export function cheers(type: string, amp: number) {
  const u = act.u, by = seg(u, .02, .16) * (1 - seg(u, .82, 1)) * (1 - .4 * seg(amp, .2, .8)), shake = Math.sin(seg(u, .16, .82) * Math.PI * 6), armed = J[GR] > .05 || J[GL] > .05;
  if (by <= 0) return;
  act.up = by; const bow = type === 'archer' || type === 'longbow'; // his bow is in the left hand
  const to = (i: number, v: number) => { J[i] = mix(J[i], v, by); };
  to(TP, -.09 - .04 * shake); to(TY, -.12); to(HP, -.3); to(HY, J[HY] + .025 * shake);
  if (bow) { to(LX, -2.5 - .16 * shake); to(LE, -.25 + .12 * shake); to(LZ, .3); to(RX, -.35); to(RE, -.95); to(RZ, -.42); to(GR, 0); to(GL, 0); return; }
  to(RX, -2.75 - .16 * shake); to(RE, -.3 + .16 * shake); to(RZ, -.18);
  if (armed) { to(GX, -.24); to(GY, 1.86 + .07 * shake); to(GZ, .16); to(GP, -1.42 - .1 * shake); to(GW, 0); to(GO, 0); to(GR, 1); to(GL, 0); }
  if (!J[SX] && !J[SZ]) { to(LX, -.35); to(LE, -.95); to(LZ, .42); } // the other fist on his hip, unless it has a shield
}
/** Those whose blows are all their own already. */
export const OWN_BLOWS = new Set(['orc', 'axeman']);
/** Those who take things in their hands that can be turned every way. */
export const HANDY = new Set(['orc', 'captain', 'crew', 'mason', 'villager', 'powderGoblin', 'axeman', 'troll', 'footman', 'knight', 'archer', 'longbow', 'bowman', 'torch', 'sapper']);
