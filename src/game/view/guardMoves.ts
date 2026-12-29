// The castle guard moves as his own animated model does (guard-data.ts): at his post, on his way, on guard, through three thrusts and under a blow.
// The clips say how the body goes. Where the point has to be and where the other's shield is comes from the battle, so hips, boots and hand
// are carried on from the clip to there. Everything follows from the recorded moment, so a jump in the replay shows the same.
import { ANIM } from '../../sim/tune.ts';
import type { Duel } from './duels.ts';
import { GUARD } from './guard-data.ts';
import { J, HY, TP, TR, TY, HP, HW, LX, LZ, LE, RH, RK, RA, LH, LK, LA, GX, GY, GZ, GP, GW, GO, GR, GL, GS, BX, BY, BZ, BP, BW, BO, OX, OZ, OW } from './people.ts';

const PI = Math.PI, TAU = PI * 2, THIGH = .41, SHIN = .333, ANKLE = .737, TIP = 1.44, BUTT = .82;
const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, mix = (a: number, b: number, t: number) => a + (b - a) * t, round = (x: number) => x - Math.floor(x);
const seg = (p: number, a: number, b: number) => { const x = clamp((p - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

/** The columns of guard-data.ts. The trunk is turned as seen from the ground, hands and boots are placed from over the hips. Each boot: to the left, ahead, lifted, heel up. */
const LEAN = 0, TURN = 1, TIPS = 2, NOD = 3, LOOK = 4, SIDE = 5, AHEAD = 6, HIPS = 7, LOW = 8, HAND = 9, POINT = 12, BOARD = 14, FACE = 17, RIGHT = 19, LEFT = 23, WIDE = 27;
type Clip = 'Stand' | 'Guard' | 'Walk' | 'Run' | 'Thrust_Mid' | 'Thrust_High' | 'Thrust_Low' | 'Block' | 'Hit';
const read = new Map<Clip, { secs: number; n: number; v: Float32Array }>();
function rowsOf(name: Clip) {
  let r = read.get(name); if (r) return r;
  const [secs, w, data] = GUARD[name], v = Float32Array.from(new Int16Array(Uint8Array.from(atob(data), c => c.charCodeAt(0)).buffer), x => x / 1000);
  read.set(name, r = { secs, n: v.length / w, v }); return r;
}
/** Adds one moment of a clip to a row, u from 0 to 1. */
function sample(out: Float32Array, name: Clip, u: number, by = 1) {
  const { n, v } = rowsOf(name), x = clamp(u, 0, 1) * (n - 1), i = Math.min(n - 2, Math.floor(x)), f = x - i;
  for (let c = 0; c < WIDE; c++) out[c] += by * mix(v[i * WIDE + c], v[i * WIDE + WIDE + c], f);
}
const now = new Float32Array(WIDE), rest = new Float32Array(WIDE), stood = new Float32Array(WIDE), moved = new Float32Array(WIDE), home = new Float32Array(WIDE), soon = new Float32Array(WIDE);

/** Bends a leg so that the ankle is this far ahead of the hip and this high over the ground. */
function leg(P: Float32Array, right: boolean, z: number, lift: number, low: number, heel: number) {
  const h = ANKLE - low - lift, d = clamp(Math.hypot(z, h), .3, THIGH + SHIN - .003);
  const knee = PI - Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN), -1, 1)), thigh = -Math.atan2(z, h) - Math.acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1));
  P[right ? RH : LH] = thigh; P[right ? RK : LK] = knee; P[right ? RA : LA] = heel - thigh - knee;
}
/** Both legs over the boots of a row, seen from hips turned by so much. more: how much further ahead the hips are than in the clip. */
function boots(P: Float32Array, m: Float32Array, turned: number, more: number, low: number) {
  const c = Math.cos(turned), s = Math.sin(turned);
  // Hips no higher than the longer leg lets them be.
  let deep = low; for (const at of [RIGHT, LEFT]) { const z = (m[at + 1] - more) * c + m[at] * s; deep = Math.max(deep, ANKLE - m[at + 2] - Math.sqrt(.738 ** 2 - Math.min(.3, z * z))); }
  deep = Math.min(deep, low + .04); // and not down on one knee for a boot that is still on its way
  for (const at of [RIGHT, LEFT]) leg(P, at === RIGHT, (m[at + 1] - more) * c + m[at] * s, m[at + 2], deep, m[at + 3]);
  return deep;
}
/** The hips take this much of the turn that the clip gives them. Turned further, both boots would have to be set down anew at every thrust. */
const HALF = .5, SET = -.3;

/** At his post and on his way, with the spear in his fist and the board on his arm. gait: radians through the stride, go: how much he walks, run: how much of that is a run. */
export function post(code: number, gait: number, go: number, run: number, time: number, seed: number, armed: number) {
  if (code !== ANIM.move || armed === 1) return;
  now.fill(0); const u = round(gait / TAU);
  if (go < 1) sample(now, 'Stand', round(time / 4 * (.9 + .2 * round(seed * 31)) + seed * 7.3), 1 - go);
  if (go > 0) { if (run < 1) sample(now, 'Walk', u, go * (1 - run)); if (run > 0) sample(now, 'Run', u, go * run); }
  const m = now, ow = m[HIPS] * (1 - go), c = Math.cos(ow), s = Math.sin(ow); // on his way the stride turns the hips
  J[TP] = m[LEAN]; J[TY] = m[TURN] - ow; J[TR] = m[TIPS]; J[HP] = m[NOD]; J[HW] = m[LOOK]; J[OW] = ow; J[OX] = m[SIDE] * (1 - go); J[OZ] = m[AHEAD] * (1 - go);
  if (go < 1) { const at = [RH, RK, LH, LK].map(i => J[i]); boots(J, m, ow, 0, m[LOW]); [RH, RK, LH, LK].forEach((i, k) => J[i] = mix(J[i], at[k], go)); J[RA] *= 1 - go; J[LA] *= 1 - go; J[HY] = 0; }
  // At his post the butt stands on the ground and the fist is as far up the shaft as that takes.
  held(J, m[HAND] * c - m[HAND + 2] * s, m[HAND + 1], m[HAND + 2] * c + m[HAND] * s, m[POINT], m[POINT + 1] - ow, Math.max(0, m[HAND + 1] - BUTT) * (1 - go));
  J[BX] = m[BOARD] * c - m[BOARD + 2] * s; J[BY] = m[BOARD + 1]; J[BZ] = m[BOARD + 2] * c + m[BOARD] * s; J[BP] = m[FACE]; J[BW] = m[FACE + 1] - ow; J[BO] = 1;
  J[LX] = -.55; J[LE] = -1.1; J[LZ] = .2;
}

/** Where the point of a spear held here and turned like this is short of `far` by nothing: how far up the shaft the fist is. */
const slide = (z: number, far: number, pitch: number) => clamp(TIP - (far - z) / Math.max(.3, Math.cos(pitch)), .13, 1.04);
/** Puts the weapon where the fist is: the game keeps the place on the shaft that is a grip's length behind the point. */
function held(F: Float32Array, x: number, y: number, z: number, pitch: number, yaw: number, by: number) {
  F[GX] = x - Math.sin(yaw) * Math.cos(pitch) * by; F[GY] = y + Math.sin(pitch) * by; F[GZ] = z - Math.cos(yaw) * Math.cos(pitch) * by; F[GP] = pitch; F[GW] = yaw; F[GO] = 0; F[GS] = by; F[GR] = 1; F[GL] = 0;
}
/** The board stays on his own side of the middle, and if it meets another there, corners and all, however far the hips have gone. */
const ahead = (F: Float32Array, half: number, yaw: number, met: boolean) => met ? Math.max(.2, half - .09 - F[OZ] - .24 * Math.abs(Math.sin(yaw))) : Math.max(.36, half - F[OZ]);
function trunk(F: Float32Array, m: Float32Array) {
  F[OW] = SET + (m[HIPS] - rest[HIPS]) * HALF; F[TY] = m[TURN] - F[OW]; F[TP] = m[LEAN]; F[TR] = m[TIPS]; F[HP] = m[NOD]; F[HW] = m[LOOK]; F[HY] = m[LOW]; F[OX] = m[SIDE]; F[OZ] = m[AHEAD];
}
/** On guard: the board up, the spear level, the weight on soft knees and never quite still. half: how far off the middle between the two is. met: the other has a shield too. */
export function guardStance(F: Float32Array, t: number, half: number, met: boolean) {
  now.fill(0); rest.fill(0); sample(rest, 'Guard', 0); sample(now, 'Guard', round(t / 3)); const m = now; trunk(F, m);
  // The point stays between the two. In close it lies over the rim of the board, level with the other's face.
  const close = 1 - seg(half, .62, 1.25), pitch = m[POINT] - .1 * close, z = m[HAND + 2] - .03 * close, far = mix(Math.min(half - .1, 1.15), Math.max(.5, 2 * half - .5), close);
  held(F, m[HAND], m[HAND + 1] + .06 * close, z, pitch, m[POINT + 1], slide(z, far, pitch));
  F[BX] = m[BOARD]; F[BY] = m[BOARD + 1]; F[BZ] = Math.min(m[BOARD + 2], ahead(F, half, m[FACE + 1], met)); F[BP] = m[FACE]; F[BW] = m[FACE + 1]; F[BO] = 1;
}

/** Which of the three it is: down at whoever lies there or stands lower, up at whoever stands higher, and else whichever comes: blows come at too even a beat to take turns by. */
export function kindOf(d: Duel, high: number): 'Thrust_Mid' | 'Thrust_High' | 'Thrust_Low' {
  if (d.foe === 'dog' || d.floored && !d.cleave) return 'Thrust_Low';
  if (d.chop) return 'Thrust_High'; // an arm comes off from overhead
  if (d.cleave) return high > 1.3 ? 'Thrust_High' : 'Thrust_Mid';
  if (d.foe === 'troll' || d.foe === 'zombear') return 'Thrust_Mid';
  return d.height > .2 ? 'Thrust_High' : d.height < -.2 ? 'Thrust_Low' : (['Thrust_Mid', 'Thrust_High', 'Thrust_Low'] as const)[(Math.imul(d.blow, 0x9E3779B1) >>> 21) % 3];
}
/** How high each of them lands on a body, and on a shield. */
const LANDS = { Thrust_Mid: [1.14, 1.18], Thrust_High: [1.42, 1.34], Thrust_Low: [.76, .98] } as const;
/** One thrust. The point is at `far` when it lands at 55%, whatever lies between: a shorter way is a shorter lunge and a shorter grip. */
export function guardThrust(F: Float32Array, p: number, d: Duel, half: number, k: number, open: boolean, parried: boolean, met: boolean) {
  const low = d.foe === 'dog' || !!d.floored && !d.cleave, kind = kindOf(d, (d.cleave ?? 1.1) / k), by = seg(p, 0, .1) * (1 - seg(p, .9, 1));
  stood.set(now); now.fill(0); sample(now, kind, p); const m = now;
  const high = d.cleave ? d.cleave / k : low ? .5 : d.chop && open ? 1.32 + d.height / k /* the shoulder it takes the arm from */ : LANDS[kind][open ? 0 : 1] + d.height / k + (parried ? .1 : 0);
  const far = (parried ? half : open ? 2 * half - (low ? .3 : d.lands?.result === 'evade' ? .34 : .06) : half + .03) - .02;
  // Nobody lunges into someone who already stands before his chest. Overhand it is the arm that goes, less the hips.
  const free = clamp((far - .55) / .75, .25, 1), room = met ? Math.min(free, .3) : free, reach = high > 1.3 ? .45 * room : room, was = { ow: F[OW], ty: F[TY], ox: F[OX], g: [F[GX], F[GY], F[GZ], F[GP], F[GW], F[GS]], b: [F[BX], F[BY], F[BZ], F[BP], F[BW]], tp: F[TP], hp: F[HP], hw: F[HW], tr: F[TR], hy: F[HY], oz: F[OZ] };
  home.fill(0); sample(home, kind, .55); soon.fill(0); sample(soon, kind, p < .5 ? Math.min(.5, p + .13) : p);
  m[LEFT + 1] = soon[LEFT + 1] + soon[AHEAD] - m[AHEAD]; // it takes the game a quarter of a second to put a boot down: he picks it up that much sooner
  const front = rest[AHEAD] + rest[LEFT + 1], step = m[AHEAD] + m[LEFT + 1], back = m[AHEAD] + m[RIGHT + 1]; // where on the ground they are
  if (m[AHEAD] > rest[AHEAD]) m[AHEAD] = mix(rest[AHEAD], m[AHEAD], reach);
  m[LEAN] = mix(rest[LEAN], m[LEAN], .62 + .38 * free);
  m[LEFT + 1] = (step > front ? mix(front, step, Math.max(.9, room)) : step) - m[AHEAD]; m[RIGHT + 1] = back - m[AHEAD];
  if (low) { const down = seg(p, .3, .52) * (1 - seg(p, .7, .95)); m[LEAN] += .16 * down; m[HAND + 1] -= .05 * down; }
  // A board stops the point dead: the shaft comes back through the fist's arm into the shoulder, and only then does he draw it in.
  if (d.lands && !open && !parried) {
    const jar = (from: number) => seg(p, from, from + .045) * (1 - seg(p, .65, .8)); // hand, then shoulder, then chest
    m[HAND + 2] -= .08 * jar(.55); m[TURN] -= .24 * jar(.585); m[LEAN] -= .16 * jar(.62); m[AHEAD] -= .04 * jar(.6); for (const c of [RIGHT, LEFT]) m[c + 1] += .04 * jar(.6);
  }
  trunk(F, m);
  // From the fist straight at the mark, from just before he drives it in until it is on its way back.
  // How far the fist gets and where on the shaft it is follow from the moment it lands. Before and after, the point goes with the fist.
  const there = Math.min(home[HAND + 2], far - mix(rest[AHEAD], home[AHEAD], reach) - .42), left = far - mix(rest[AHEAD], home[AHEAD], reach) - there;
  const go = seg(p, .3, .5) * (1 - seg(p, .64, .84)), x = m[HAND], y = m[HAND + 1], z = Math.min(m[HAND + 2], there), away = Math.max(.3, far - F[OZ] - z);
  const pitch = mix(m[POINT], clamp(-Math.atan2(high - y, away), -.55, .75), go), yaw = mix(m[POINT + 1], Math.atan2((d.chop ? -.23 : 0) - x - F[OX], open ? away : Math.max(away, 2 * half - F[OZ] - z)), go);
  const landed = slide(0, Math.hypot(left, high - home[HAND + 1], home[HAND]), 0), grip = mix(was.g[5], landed, seg(p, .1, .34) * (1 - seg(p, .74, 1)));
  held(F, x, y, z, pitch, yaw, grip);
  F[BX] = m[BOARD]; F[BY] = m[BOARD + 1]; F[BZ] = Math.min(m[BOARD + 2], ahead(F, half, m[FACE + 1], met)); F[BP] = m[FACE]; F[BW] = m[FACE + 1];
  if (met && open) F[BW] -= .3 * seg(p, .36, .5) * (1 - seg(p, .66, .84)); // the other's board is knocked round towards him: his own gives way on that side, or their edges meet
  // In and out of it from wherever he stood on guard.
  if (by < 1) { F[OW] = mix(was.ow, F[OW], by); F[TY] = mix(was.ty, F[TY], by); F[OX] = mix(was.ox, F[OX], by); F[OZ] = mix(was.oz, F[OZ], by); F[TP] = mix(was.tp, F[TP], by); F[HP] = mix(was.hp, F[HP], by); F[HW] = mix(was.hw, F[HW], by); F[TR] = mix(was.tr, F[TR], by); F[HY] = mix(was.hy, F[HY], by);
    [GX, GY, GZ, GP, GW, GS].forEach((c, i) => F[c] = mix(was.g[i], F[c], by)); [BX, BY, BZ, BP, BW].forEach((c, i) => F[c] = mix(was.b[i], F[c], by));
    for (let c = RIGHT; c < WIDE; c++) m[c] = mix(stood[c] + ((c - RIGHT) % 4 === 1 ? stood[AHEAD] - m[AHEAD] : 0), m[c], by); }
}

/** What a clip does to him on top of whatever he was at: how far it has left the pose it began in. side: -1 thrown to the other side. board: whether that takes the board along. */
function upon(F: Float32Array, name: 'Block' | 'Hit', u: number, by: number, side: number, board: boolean) {
  const m = moved; m.fill(0); sample(m, name, u, by); sample(m, name, 0, -by);
  const hips = m[HIPS] * HALF * side; F[OW] += hips; F[TY] += m[TURN] * side - hips; F[TP] += m[LEAN]; F[TR] += m[TIPS] * side; F[HP] += m[NOD]; F[HW] += m[LOOK] * side; F[HY] += m[LOW]; F[OZ] += m[AHEAD];
  F[GX] += m[HAND]; F[GY] += m[HAND + 1]; F[GZ] += m[HAND + 2]; F[GP] += m[POINT];
  if (board) { F[BX] += m[BOARD]; F[BY] += m[BOARD + 1]; F[BP] += m[FACE]; F[BW] += m[FACE + 1]; F[BZ] += m[BOARD + 2]; }
  // The boots are placed from under the hips, and those have gone somewhere else.
  for (let c = RIGHT; c < WIDE; c++) now[c] += m[c] + ((c - RIGHT) % 4 === 1 ? m[AHEAD] : 0);
}
/** The board takes it, the arm gives and the back boot catches him half a step behind. It meets the blow at 30% of the clip. since: ticks since it landed, below 0 before that. up: how far he is braced for it. */
export function guardBlock(F: Float32Array, since: number, up: number, by = 1) { upon(F, 'Block', since < 0 ? .3 * up : .3 + .7 * clamp(since / 21, 0, 1), by, 1, false); } // by: below 1 as the next blow takes over from this one
/** It gets past the board: the struck side goes back, the head after it, and he folds over it. since: ticks since. */
export function guardHit(F: Float32Array, since: number, hard: number, side: number) { if (since < 30) upon(F, 'Hit', since / 30, Math.min(1.2, hard), side, true); }
/** The last of it: both legs over boots that stay where the clip has set them down, wherever the fight has carried the hips. */
export function guardBoots(F: Float32Array, by: number) {
  const legs = [HY, RH, RK, RA, LH, LK, LA], was = by < 1 ? legs.map(i => F[i]) : null;
  F[HY] = boots(F, now, F[OW], F[OZ] - now[AHEAD], F[HY]);
  if (was) legs.forEach((i, n) => F[i] = mix(was[n], F[i], by)); // by: how much his boots go by his clips
}
