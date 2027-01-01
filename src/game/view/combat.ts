// How people stand, strike, ward off and take a blow at arm's length. Everything follows from the recorded exchange and the
// moment in it, so a replay shows the same after a jump. Lengths are metres of a person of ordinary size. While a pose is put
// together the weapon and the shield are kept in a frame that looks at the opponent, so turning the hips does not swing them.
import { hypot2, hypot3 } from '../hypot.ts';
import type { Duel } from './duels.ts';
import { BLOWS as OLD, STEPS } from './blows-data.ts';
import { BLOWS as NEW } from './folk-data.ts';
import { clubSweep } from './clubSweep.ts';
import { moment, rowsOf, type Pose } from './folkPoses.ts';
import { guardBlock, guardBoots, guardHit, guardStance, guardThrust } from './guardMoves.ts';
import { above, bites, claws, gropes, knocked, reels, swarms, sways } from './zombiePoses.ts';
import { J, HY, TP, TR, TY, HP, RX, RZ, RE, RY, LX, LZ, LE, LY, RH, RK, LH, LK, WR, WL, HW, GX, GY, GZ, GP, GW, GO, GR, GL, GS, GE, RA, LA, BX, BY, BZ, BP, BW, BO, OX, OZ, OW, ST, HAFT } from './people.ts';

const BLOWS = { ...OLD, ...NEW };
const PI = Math.PI, HIP = .84, SHOULDER = .48, REACH = .505, THIGH = .41, SHIN = .333, ANKLE = .737;
const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, mix = (a: number, b: number, t: number) => a + (b - a) * t;
const seg = (p: number, a: number, b: number) => { const x = clamp((p - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const F = new Float32Array(64), F0 = new Float32Array(64), body = new Float32Array(4), met = new Float32Array(4), hand = new Float32Array(3), arm = new Float32Array(3);

/** What people fight with. tip and good: how far from the grip it ends, and where along it a blow should land. edge: how far the cutting
    edge stands off the handle. low, lean, coil: how deep they stand, how far they bend forward, and how far they wind up. */
interface Arms { tip: number; good: number; edge: number; two: boolean; low: number; lean: number; coil: number; board: '' | 'small' | 'tower' }
const ARMS: Record<string, Arms> = {
  footman: { tip: .71, good: .5, edge: 0, two: false, low: .075, lean: .17, coil: .5, board: 'small' },
  captain: { tip: .71, good: .52, edge: 0, two: false, low: .09, lean: .18, coil: .72, board: '' },
  shield: { tip: .71, good: .54, edge: 0, two: false, low: .11, lean: .24, coil: .95, board: 'tower' },
  guard: { tip: 1.44, good: 1.4, edge: 0, two: false, low: .08, lean: .16, coil: .85, board: 'small' },
  knight: { tip: 1.17, good: .84, edge: 0, two: true, low: .1, lean: .2, coil: .72, board: '' },
  axeman: { tip: .84, good: .68, edge: .2, two: true, low: .09, lean: .22, coil: 1, board: '' },
  orc: { tip: .84, good: .7, edge: .2, two: true, low: .11, lean: .3, coil: 1, board: '' },
  troll: { tip: .78, good: .6, edge: .1, two: true, low: .12, lean: .3, coil: 1.05, board: '' },
};
const SIDE = [1, -1, 1];
/** What a long sword only keeps off with its point. */
const BIG = new Set(['troll', 'golem', 'siegeGiant', 'zombear', 'bear', 'warg', 'dornak']);
const SHIELDED = new Set(['footman', 'shield', 'guard']);
/** In plate from head to foot. The weight is on their shoulders, so they stand wide on whole soles, lean in from the hips with a straight back, and keep the visor down. */
export const PLATED = new Set(['knight', 'captain']);

/** One way to strike: where the hands and the blade are when drawn back, how the blade lies when it lands, and where it all ends up when
    nothing stops it. Hands: to the left, up, ahead. Blade: pitch (below 0 is up), yaw to the left, roll of the edge. */
interface Blow { clip: keyof typeof BLOWS; back: readonly number[]; lands: readonly number[]; through: readonly number[]; /** how high it lands on an open body */ high: number }
const CUTS: Record<string, readonly Blow[]> = {
  sword: [
    { clip: 'cut', back: [-.37, 1.47, -.04, -2.15, -.55, .5], lands: [-.22, .3, .5], through: [.1, .98, .42, .42, 1.05, .7], high: 1.4 },
    { clip: 'back', back: [.13, 1.42, .2, -1.55, 1.7, -.6], lands: [-.3, -.3, -.6], through: [-.5, 1.02, .34, .25, -1.25, -.8], high: 1.34 },
    { clip: 'thrust', back: [-.39, 1.12, -.16, -.12, .16, 0], lands: [-.1, .12, 0], through: [-.12, 1.16, .52, -.02, .16, 0], high: 1.26 },
  ],
  footman: [
    { clip: 'countercut', back: [-.3, 1.42, .06, -2.4, -.1, .36], lands: [-.18, .2, .5], through: [.06, 1, .5, .12, .95, .6], high: 1.4 },
    { clip: 'slash', back: [.1, 1.4, .24, -1.7, 1.4, -.6], lands: [-.3, -.3, -.6], through: [-.44, .82, .36, .5, -1, -.8], high: 1.34 },
    { clip: 'lunge', back: [-.39, 1.08, -.1, -.3, .14, 0], lands: [-.14, .1, 0], through: [-.12, 1.12, .54, -.06, .12, 0], high: 1.26 },
  ],
  long: [
    { clip: 'longcut', back: [-.38, 1.44, -.02, -2.15, -.75, .4], lands: [-.3, .18, .4], through: [.14, .98, .44, .34, .95, .6], high: 1.38 },
    { clip: 'back', back: [.2, 1.46, .1, -2.05, .95, -.5], lands: [-.28, -.24, -.5], through: [-.3, .98, .42, .28, -1.05, -.6], high: 1.34 },
    { clip: 'two', back: [-.33, 1.26, .02, -.75, -2, 1.3], lands: [-.06, .12, 1.4], through: [.24, 1.16, .34, -.1, 1.75, 1.5], high: 1.24 },
    { clip: 'longthrust', back: [-.28, 1.09, .06, -.2, .06, 0], lands: [-.1, .05, 0], through: [-.06, 1.14, .5, -.08, .06, 0], high: 1.22 },
    { clip: 'overhead', back: [-.08, 1.62, .16, -2.35, .12, 0], lands: [-.24, .03, 0], through: [-.04, .8, .46, .62, -.06, 0], high: 1.42 }, // hands over the helmet, and all of his weight on the way down
  ],
  orc: [ // and the axeman's: the hands and the axe as the clips have them drawn back and swung through
    { clip: 'diagonal', back: [-.08, 1.34, .2, -2.25, .3, -.3], lands: [-.3, .2, .3], through: [.12, .94, .46, .22, .7, .4], high: 1.3 },
    { clip: 'overhead', back: [-.06, 1.56, .2, -2.75, .1, 0], lands: [-.3, .02, 0], through: [-.06, .84, .5, .5, -.1, 0], high: 1.42 },
    { clip: 'counter', back: [.18, 1.12, .04, -.85, 1.7, -1.1], lands: [-.08, -.1, -1.1], through: [-.3, 1.02, .34, .05, -1.3, -1.1], high: 1.2 },
  ],
  axe: [ // a giant's club, only against what he does not sweep away
    { clip: 'two', back: [-.3, 1.44, -.02, -2.2, -.85, .5], lands: [-.3, .3, .7], through: [.2, .98, .42, .3, 1.15, .9], high: 1.32 },
    { clip: 'two', back: [-.1, 1.6, .06, -2.45, -.15, 0], lands: [-.34, .06, .1], through: [.08, .96, .48, .42, .5, .3], high: 1.42 },
    { clip: 'two', back: [-.36, 1.16, -.02, -.5, -2.1, 1.35], lands: [-.06, .1, 1.45], through: [.27, 1.06, .32, .1, 1.7, 1.5], high: 1.16 },
  ],
};
const THRUSTS = new Set(['thrust', 'lunge', 'longthrust']);

/** The recorded trunk at a moment of the blow, in radians: hips, shoulders, lean ahead, lean to the right. */
function recorded(out: Float32Array, clip: keyof typeof BLOWS, p: number) {
  const row = BLOWS[clip], at = clamp(p, 0, 1) * STEPS, i = Math.min(STEPS - 1, Math.floor(at)), t = at - i;
  for (let k = 0; k < 4; k++) out[k] = mix(row[i * 4 + k], row[i * 4 + 4 + k], t) * PI / 180;
}
/** Bends a leg so the sole is on the ground this far ahead of the hip while the hip is this much lower than upright. */
function leg(right: boolean, z: number, low: number, heel: number) {
  const h = ANKLE - low, d = Math.min(THIGH + SHIN - .003, hypot2(z, h));
  const knee = PI - Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN), -1, 1));
  const thigh = -Math.atan2(z, h) - Math.acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1));
  F[right ? RH : LH] = thigh; F[right ? RK : LK] = knee; F[right ? RA : LA] = heel - thigh - knee;
}
const wield = (x: number, y: number, z: number, pitch: number, yaw: number, roll: number) => { F[GX] = x; F[GY] = y; F[GZ] = z; F[GP] = pitch; F[GW] = yaw; F[GO] = roll; };
const toward = (t: number, x: number, y: number, z: number, pitch: number, yaw: number, roll: number) => wield(mix(F[GX], x, t), mix(F[GY], y, t), mix(F[GZ], z, t), mix(F[GP], pitch, t), mix(F[GW], yaw, t), mix(F[GO], roll, t));
const shield = (t: number, x: number, y: number, z: number, pitch: number, yaw: number) => { F[BX] = mix(F[BX], x, t); F[BY] = mix(F[BY], y, t); F[BZ] = mix(F[BZ], z, t); F[BP] = mix(F[BP], pitch, t); F[BW] = mix(F[BW], yaw, t); };

/** Where the right shoulder is, seen from the feet, for a trunk turned and bent like this. */
function shoulder(yaw: number, lean: number, low: number) {
  const s = Math.sin(yaw), c = Math.cos(yaw), out = SHOULDER * Math.sin(lean);
  arm[0] = -.25 * c + out * s; arm[1] = HIP - low + SHOULDER * Math.cos(lean); arm[2] = .25 * s + out * c;
}

/** In and out between blows: the front boot goes first on the way in and the back one on the way out. How far that boot is in, from 0 to 1. */
const PACE = .16;
function pace(t: number, back: 0 | 1) { const c = (t * .52) % 1; return back ? seg(c, .24, .3) * (1 - seg(c, .56, .62)) : seg(c, .06, .12) * (1 - seg(c, .74, .8)); }
/** How a giant carries the great club between blows: low by the hip in one hand, the head just off the ground. */
export const LOW = [-.36, .8, .16, .62, -.42] as const;
/** Nobody holds a weapon one way for long. An axe is across the body, back over the shoulder, or low by the hip. A footman has now the sword and now the shield in front. */
const AXE: readonly Pose[] = ['orc.Guard', 'orc.Guard_High', 'orc.Guard', 'orc.Guard_Low'], GUARDS: Record<string, readonly Pose[]> = { orc: AXE, axeman: AXE, footman: ['footman.Guard_Left', 'footman.Guard_Right'] };
const HOLD = 3.6, way = new Float32Array(9);
function guards(type: string, t: number, close: number) {
  const list = GUARDS[type];
  const n = Math.floor(t / HOLD), on = seg(t / HOLD - n, .8, 1); // the last .7 s of each go into the next
  for (let k = 0; k < 2; k++) {
    const name = list[(n + k) % list.length], m = moment(name, 1 - Math.abs(1 - t / rowsOf(name).secs % 2)), by = k ? on : 1; if (!by) break;
    const ow = clamp(m[19], -.45, .45), s = Math.sin(ow), c = Math.cos(ow), v = [m[20] * c + m[22] * s, m[21], m[22] * c - m[20] * s, m[23], m[24] + ow, m[25], ow, m[1], m[2]];
    for (let i = 0; i < 9; i++) way[i] = mix(way[i], v[i], by);
  }
  wield(way[0], Math.max(.86, way[1]), mix(way[2], way[2] * .7, close), way[3], way[4], way[5]);
  if (type !== 'footman') { F[OW] = way[6]; F[TY] = way[7]; F[TR] += way[8]; F[HW] = -(F[OW] + F[TY]) * .92; } // the shield keeps his chest where it is
}
/** Behind the big shield: its weight goes from one boot to the other, he sinks down behind the rim, and comes up again to look over it. */
function burden(t: number) {
  const shift = Math.sin(t * 1.9), down = seg(Math.sin(t * 1.35 + 1), -.2, .9), look = Math.sin(t * .95);
  F[OZ] += .075 * shift; F[OX] += .07 * look; F[HY] += .01 * (1 - shift) + .05 * down - .03; F[TP] += .07 * shift + .06 * down; F[TR] += .07 * look; F[OW] += .1 * shift; F[TY] -= .06 * shift;
  F[HP] += .08 * down - .1 * (1 - down); F[HW] += .16 * look;
}
/** How a long sword is held while nobody strikes: mostly the hilt by one hip or the other with the point at the enemy's face, now and then trailing low behind him, or up beside the helmet. free: how far he may leave the first of these. Hands, then the blade as in wield(). */
const PLOW = [-.2, 1.02, .2, -.68, .22, .2], HELD = [PLOW, [-.06, 1.05, .28, -.52, -.12, -.2], [-.33, .9, .1, .42, -2.05, .5], PLOW, [-.1, 1.08, .26, -.8, .1, 0], [-.27, 1.33, .1, -1.28, -.2, .3]], HELD_FOR = 2.6;
function longGuard(t: number, free: number, close: number, breath: number, sway: number, drift: number) {
  const n = Math.floor(t / HELD_FOR), a = HELD[n % 6], b = HELD[(n + 1) % 6], on = seg(t / HELD_FOR - n, .68, 1), at = (i: number) => mix(PLOW[i], mix(a[i], b[i], on), free);
  wield(at(0) - .04 * close, at(1) + .015 * breath, at(2) - .08 * close, at(3) + .06 * sway, at(4) + .12 * drift, at(5));
}
/** Someone on guard: soft knees, one side towards the enemy, never quite still. Fills F. */
function stance(type: string, w: Arms, t: number, half: number, met: boolean, short: number, free = 1) {
  if (type === 'guard') return guardStance(F, t, half, met);
  const breath = Math.sin(t * 2.3), sway = Math.sin(t * 1.27), drift = Math.sin(t * .83 + 1.7), beast = type === 'orc' || type === 'troll';
  const close = 1 - seg(half, .62, 1.25);
  F[OZ] = .075 * sway + .035 * Math.sin(t * 2.9 + 1); F[OX] = .05 * drift;
  F[OW] = -.3 + .05 * drift; F[TY] = -.12 - .05 * sway; F[HW] = -(F[OW] + F[TY]) * .92;
  F[TP] = w.lean + .02 * breath + .03 * sway; F[TR] = .035 * drift; F[HP] = -F[TP] * .5 - (beast ? .12 : .02) + .02 * breath;
  F[HY] = w.low + .012 * breath + .016 * Math.abs(sway);
  if (PLATED.has(type)) { F[TP] += .17; F[HP] = -F[TP] * .3; F[OZ] -= .05; F[OW] -= .12; F[HW] = -(F[OW] + F[TY]) * .92; }
  F[GE] = 0; F[GS] = 0;
  // The big shield is heavy: whoever holds it shifts it from one leg to the other.
  if (w.board === 'tower') burden(t);
  if (w.two) {
    if (type === 'troll') wield(LOW[0] + .02 * drift, LOW[1] + .02 * breath, LOW[2], LOW[3] + .05 * sway, LOW[4], 0);
    else if (type === 'knight') longGuard(t, free, close, breath, sway, drift);
    else guards(type, t, close);
  } else {
    const pitch = mix(-.56, -.78, close) + .12 * sway;
    if (type === 'footman') guards(type, t, 0);
    toward(type === 'footman' ? .35 + .65 * close : 1, -.35 + .02 * drift, (type === 'shield' ? 1.05 - .5 * F[HY] : 1.13) + .012 * breath, clamp(half - .09 - .71 * Math.cos(pitch), type === 'shield' ? .06 : -.02, .27), pitch - (type === 'shield' ? .22 : 0), mix(.2, .34, close) + .14 * drift, .3);
  }
  F[GR] = 1; F[GL] = w.two && type !== 'troll' ? 1 : 0;
  const z = clamp(half - .1, .37, .47);
  if (w.board === 'tower') { F[BX] = .13; F[BY] = 1.03 - .75 * F[HY] + .012 * breath; F[BZ] = z; F[BP] = -.06 - .05 * sway; F[BW] = .06 + .07 * drift; }
  else { F[BX] = .15 + .015 * drift; F[BY] = 1.15 + .014 * breath; F[BZ] = z; F[BP] = -.05; F[BW] = .16 + .05 * drift; }
  F[BO] = w.board ? 1 : 0;
  if (short) { F[HP] += .22 * short; F[TP] += .06 * short; F[HY] += .03 * short; F[BY] -= .08 * short; if (!w.two) F[GP] += .2 * short; } // he looks down at a dwarf, and holds board and point lower
  // Nobody only waits: now and then they press in for a moment and take it back.
  const u = (t * .37) % 1, feint = u < .24 && type !== 'troll' ? Math.sin(PI * u / .24) ** 2 : 0;
  // Nor do they stand on one spot: they go in, and give ground again.
  F[OZ] -= PACE * (1 - (pace(t, 0) + pace(t, 1)) / 2);
  if (feint) { F[OZ] += .07 * feint; F[HY] += .035 * feint; F[TP] += .09 * feint; F[GZ] += .1 * feint; F[GP] += .22 * feint; F[BZ] += .05 * feint; }
}

/** How far they bend into it. Whoever has a shield stays behind it. */
const bent = (w: Arms, blow: Blow, at: Float32Array) => w === ARMS.knight || w === ARMS.captain ? .16 + clamp(at[2] * .55, -.08, .42) + .1 : w.board ? w.lean * .7 + clamp(at[2] * .3, -.12, .16) : w.lean * .55 + clamp(at[2] * .55, -.2, .42) + .16 * (blow.clip === 'cut' || blow.clip === 'back' || THRUSTS.has(blow.clip) ? .5 : 1);
/** The blow itself. Where it lands is worked out from the two who fight, so the step and the bend of the arm carry the weapon
    exactly there at 55% of the swing. */
function strike(type: string, w: Arms, p: number, d: Duel, half: number, k: number) {
  const known = d.lands, open = known ? known.result === 'hit' || known.result === 'evade' : !SHIELDED.has(d.foe) && d.foe !== 'knight';
  const parried = known ? known.result === 'parry' : !open && !SHIELDED.has(d.foe), spear = type === 'guard', n = d.blow, dog = d.foe === 'dog' || d.floored && !d.cleave ? 1 : 0; // whoever lies on the ground is no higher
  const small = dog || d.cleave ? 0 : d.short ?? 0; // a dwarf: between the two
  const shove = d.swing!.bash || type === 'shield' && n % 3 === 1 && !parried && !dog;
  if (spear && !shove) return guardThrust(F, p, d, half, k, open, parried, SHIELDED.has(d.foe));
  const cuts = CUTS[w.two ? type === 'knight' ? 'long' : type === 'troll' ? 'axe' : 'orc' : type === 'footman' ? 'footman' : 'sword'];
  // Behind a big shield there is no room for the wide cut from the left.
  const blow = d.cleave ? CUTS.long[2] : shove ? CUTS.sword[2] : type === 'shield' ? CUTS.sword[n % 2 && open && !dog ? 2 : 0] : cuts[dog ? w.edge ? 1 : 0 : n % cuts.length];
  const back = seg(p, 0, .32), u = clamp((p - .28) / .27, 0, 1), go = u * u, v = clamp((p - .55) / .2, 0, 1), on = 1 - (1 - v) * (1 - v), rest = seg(p, .74, 1);
  // Hips and shoulders as recorded. They are ahead of the hands all the way.
  const shows = seg(p, 0, .15) * (1 - seg(p, .74, 1)), coil = w.coil * (shove ? .8 : 1);
  recorded(body, blow.clip, p); recorded(met, blow.clip, .55);
  // How a bearer of the great shield leans into it is his own.
  if (type === 'shield' && !d.cleave && blow.clip === 'thrust') for (const [to, at] of [[body, p], [met, .55]] as const) { const a = to[0], b = to[1]; recorded(to, shove ? d.swing!.bash ? 'rush' : 'push' : 'stab', at); to[0] = a; to[1] = b; }
  // Recorded with a sword, where the far shoulder comes right round. With the shaft held under the arm that would show the other his back.
  if (spear) for (const at of [body, met]) for (let i = 0; i < 2; i++) at[i] = Math.min(at[i], at[i] * .45);
  // Stopped dead by a shield or a blade, the trunk does not wind on past the arms.
  if (!open && p > .55) for (let i = 0; i < 2; i++) body[i] = mix(body[i], met[i], .6);
  const low = w.low + .02 * back * (1 - go) + (spear || THRUSTS.has(blow.clip) ? .035 : .025) * go * (1 - rest) + (.2 * dog + .07 * small) * go * (1 - rest);
  F[OW] = mix(F[OW], body[0] * coil * .45, shows);
  F[TY] = mix(F[TY], body[1] * coil - body[0] * coil * .45, shows);
  F[TP] = mix(F[TP], bent(w, blow, body) - (spear ? -.1 : type === 'orc' ? .26 : .05) * back * (1 - seg(p, .33, .52)) + (type === 'orc' || type === 'axeman' ? .1 * on * (open ? 1 : .4) : 0), shows);
  // The whole trunk goes in behind the shaft. Over a dog they stoop, to reach it at all.
  F[TP] += spear ? .3 * seg(p, .3, .5) * (1 - rest) : .58 * dog * go * (1 - rest) + .22 * small * go * (1 - rest);
  F[TR] = mix(F[TR], body[3] * .3 * coil, shows);
  F[HY] = low; F[HW] = -clamp((F[OW] + F[TY]) * .85, -1.15, 1.15); F[HP] = -F[TP] * .45 + .3 * small * shows;
  // Where it meets: the other's body, the face of the shield, or a blade half way.
  const high = d.cleave ? d.cleave / k : (dog ? .56 : parried ? 1.36 : open ? d.foe === 'troll' ? 1.3 : spear ? 1.12 : 1.18 : shove ? 1.12 : 1.24) + d.height / k - (known?.result === 'evade' ? -.1 : shove ? .16 : .11) * small;
  const goal = parried ? half : open ? 2 * half - (dog ? .3 : known?.result === 'evade' ? .34 : .06) : half + (shove ? 0 : .03);
  shoulder(met[1] * coil, bent(w, blow, met) + (spear ? 0 : .58 * dog + .22 * small), w.low + .05 + .19 * dog + .07 * small);
  let [pitch, yaw] = blow.lands; const past = w.board === 'tower' && blow.clip === 'thrust';
  if (dog) { pitch = .75; yaw *= .5; } pitch += .3 * small;
  if (parried) { pitch = -.62; yaw = Math.sign(blow.lands[1] || 1) * .62; }
  const far = goal - .02, aim = spear ? 1.44 : clamp((far - arm[2] - (type === 'footman' ? .24 : .37)) / (Math.cos(yaw) * Math.cos(pitch)), w.good * (type === 'knight' ? .55 : .75), w.tip * .94);
  // Under the arm, past the hip: the hand never comes near the shoulder.
  if (spear) { hand[0] = -.24; hand[1] = dog ? .84 : Math.min(high - .1, arm[1] - .18); hand[2] = 0; }
  else {
    // The bit of an axe lands, not its handle.
    const roll = blow.lands[2], s = Math.sin(yaw), c = Math.cos(yaw);
    hand[0] = -s * Math.cos(pitch) * aim - Math.sin(roll) * w.edge * c; hand[1] = high + Math.sin(pitch) * aim + Math.cos(roll) * w.edge; hand[2] = far - c * Math.cos(pitch) * aim + Math.sin(roll) * w.edge * s;
    hand[0] = clamp(hand[0], -.42, .22);
    if (past) { hand[0] = -.4; yaw = .36; } // round the rim of the big shield, not through it
  }
  // Step in as far as the arm falls short, and give ground when there is no room to swing.
  const dx = hand[0] - arm[0], dy = hand[1] - arm[1], out = Math.sqrt(Math.max(.04, REACH * REACH - dx * dx - dy * dy));
  const room = seg(half, .34, .5); // to go in with the whole body
  let step = spear ? clamp(far - 1.02 + .16 * room, -.05, .24) : clamp(hand[2] - (arm[2] + out * .92) + .12 * room, -.06, .3);
  // A long handle needs its hands well in front of the chest, or the arms fold up behind it.
  if (w.two) step = Math.min(step, Math.max(-.24, hand[2] - arm[2] - .2));
  if (shove) step = clamp(half - .5, -.05, .2) + .1;
  if (spear) hand[2] = Math.min(arm[2] + out * .95, far - step - .45); /* gripped short when they stand close, so that the arm still runs out straight */ else hand[2] = Math.min(hand[2] - step, arm[2] + out);
  // Behind the big shield it is the step that carries the blow, not the arm alone.
  if (w.board) step = Math.min(step, .22); if (w.board === 'tower') step = Math.max(step, .1);
  const lunge = seg(p, .25, .51) * (1 - seg(p, .74, 1));
  F[OZ] = F[OZ] * (1 - shows) + (step + (open ? .05 * on : 0)) * lunge + Math.min(-.1, step - .17) * back * (1 - seg(p, .27, .5)); // drawn back first, so that it always goes in with the hips
  gives = Math.min(0, step + .02) * shows;
  // The board keeps his chest upright, so the weight goes in from below: back and up on the rear leg, then in over the front knee with that shoulder dropped and the hip brought in under it.
  if (w.board === 'tower') { const down = seg(p, .36, .56) * (1 - seg(p, .72, .96)), load = back * (1 - seg(p, .3, .46)); F[OZ] += .08 * down - .09 * load; F[HY] -= .02 * down + .035 * load; F[TR] += .2 * down - .12 * load; F[OW] -= .16 * load; if (!open) { const o = .5 * F[OW]; F[OW] -= o; F[TY] += o; } } // before another shield the hips turn less and the chest more, so that the edge of the board does not swing into it
  if (open && !shove && !d.cleave && (PLATED.has(type) || type === 'footman')) whole(type, p, back);
  F[OX] *= 1 - shows;
  const through = open ? on : 0, jolt = open ? 0 : Math.sin(PI * clamp((p - .55) / .2, 0, 1)) * .5;
  if (shove) {
    // Weight behind the board. The weapon waits outside the rim.
    const push = seg(p, .4, .55) * (1 - seg(p, .66, .9));
    shield(push, .03, w.board === 'tower' ? .98 : 1.12 + d.height / k - .14 * small, clamp(half - step + (d.swing!.bash ? .03 : -.03), .36, .68), -.02, .02);
    shield(back * (1 - go) * .8, .1, w.board === 'tower' ? .95 : 1.14, .32, -.12, .3);
    // The shoulder behind the board is drawn back and then driven in, with the hip under it. The sword arm stays behind, or it would look like a pat with that one.
    const load = back * (1 - go);
    F[TY] = mix(F[TY], .4 * load - .72 * push - F[OW], shows); F[TP] += .2 * push; F[HY] += .03 * push;
    // The big one is rammed: down and back on to the rear leg with it, then the whole man goes in behind it off that boot.
    if (w.board === 'tower') { F[OZ] += (.03 * push - .17 * load) * shows; F[HY] += (.03 * load - .02 * push) * shows; F[TP] += (.2 * push - .06 * load) * shows; F[TR] += .1 * (load - push) * shows; }
    F[HW] = -clamp((F[OW] + F[TY]) * .85, -1.15, 1.15);
    if (spear) { const t = back * (1 - seg(p, .8, 1)); toward(t, -.5, .69, -.54, -.68, 0, 0); F[GS] = mix(F[GS], .5, t); } // slanted up beside him with the fist by the hip, clear of the rim that swings across in front
    else toward(back * (1 - seg(p, .8, 1)), -.42, 1.06, .02, -.75, .1, .3);
    return;
  }
  // for a killing cut the blade is first drawn back level, out to the side
  const b = d.cleave ? SIDEWAYS : blow.back, e = blow.through, whip = go * u; // the blade comes last
  const over = d.cleave ? clamp((1.3 - d.cleave / k) * 4, 0, 1) : 0; // one for the waist goes back over the shoulder and stays up there till it comes down and across, in one sweep
  toward(back, b[0], b[1] - (w.board === 'tower' ? .06 : 0), b[2], b[3] - .7 * over, b[4], b[5]);
  if (d.cleave) F[GP] -= (1.1 - .45 * over) * Math.sin(PI * back) * (1 - go); // up on end while it turns, or it would be whipped across whoever stands there on its way back
  wield(mix(F[GX], hand[0], go), mix(F[GY], hand[1], go), mix(F[GZ], hand[2], go), mix(F[GP], pitch, whip), mix(F[GW], yaw, whip), mix(F[GO], blow.lands[2], go));
  toward(through, past ? -.34 : e[0], e[1], e[2], e[3], e[4], e[5]);
  if (jolt) { const spring = w.edge ? 1.6 : 1; F[GP] -= .5 * spring * jolt; F[GY] += .06 * spring * jolt; F[GZ] -= .1 * spring * jolt; } // a heavy head springs back further
  toward(rest, F0[GX], F0[GY], F0[GZ], F0[GP], F0[GW], F0[GO]);
  F[GE] = blow.lands[2] > 1 ? (d.cleave ? 1 : .8) * back * (1 - rest) : .25 * back * (1 - rest);
  if (d.cleave) level(p, d.cleave / k, upright(p));
  // The shield covers while the sword is out, further aside for a cut that comes over it.
  if (w.board) shield(shows * .65, (blow.clip === 'back' || blow.clip === 'slash' ? .3 : .2), (w.board === 'tower' ? .94 : 1.1) - .2 * dog, .37, -.05, .4);
}

/** The whole man goes into the blow. A knight draws his weight back and lets it fall over the front knee with the blade. A footman, who has no room to swing in close,
    pulls that shoulder back and turns the hip away first, and throws both in ahead of the hand.
    Only a blow that goes home: one that a shield or a blade stops keeps him upright behind his own sword. */
function whole(type: string, p: number, back: number) {
  const load = back * (1 - seg(p, .3, .47)), down = seg(p, .36, .56) * (1 - seg(p, .74, .98));
  if (PLATED.has(type)) { F[OZ] += .12 * down - .1 * load; F[HY] += .035 * down - .03 * load; F[TP] += .24 * seg(p, .36, .5) * (1 - seg(p, .56, .8)) - .05 * load; }
  else { F[OW] += .08 * down - .22 * load; F[TY] += .06 * down - .2 * load; F[OZ] -= .05 * load; F[HY] += .02 * load; }
  F[HP] = -F[TP] * .45; F[HW] = -clamp((F[OW] + F[TY]) * .85, -1.15, 1.15);
}

/** The level part of a killing cut, in the hands and the trunk. high: at what height, by: how much of it shows. */
function level(p: number, high: number, by: number) {
  // A killing cut swoops in from the side, is level and through them as it lands, and is held a moment beyond.
  // One through the waist waits longer, with the blade up beside the shoulder, and comes round faster: it must not lie across whoever still stands there whole.
  const down = clamp(1.54 - high, 0, 1), low = clamp(down * 2, 0, 1), cut = 2 * seg(p, .42 + .04 * low, .68 - .04 * low) - 1, dip = cut < 0 ? cut * cut : 0;
  // Until it lands the trunk turns less than after, or the elbow goes into the ribs.
  F[OW] = mix(F[OW], (cut < 0 ? .14 : .4) * cut, by); F[TY] = mix(F[TY], (cut < 0 ? .11 : .4) * cut, by); F[HW] = mix(F[HW], (cut < 0 ? -.2 : -.38) * cut, by); F[TP] = mix(F[TP], .2 + .7 * down, by); F[TR] *= 1 - by; F[HY] = mix(F[HY], .02, by); F[GE] = mix(F[GE], 1, by);
  // It starts from behind the hip, and past them it runs on round to the other side until the arms stop it.
  const past = seg(p, .57, .78), yet = 1 - seg(p, .36 + .06 * low, .5 + .03 * low);
  toward(by, .32 * cut + .13 + .05 * past - .1 * yet, high + .02 + .14 * dip, .55 - .22 * down - .2 * past + .2 * yet, -.02 - (.5 + .4 * low) * dip + .19 * down, 1.5 * cut + .8 * past - .85 * yet, 0);
}
/** For so many ticks after it went home a killing cut still shows. */
export const RUNS_ON = 28;
/** What a killing cut has left in it. The next blow may begin two ticks after it lands: the blade still runs on through them first, and only then is drawn back for that one. */
function onward(d: Duel, p: number, k: number) {
  const s = d.since!, by = (1 - seg(s, 8, RUNS_ON)) * (d.swing ? 1 - seg(p, .3, .43) : 1); // that much steel stops slowly and is as slow to come back
  if (by > 0) { level(.55 + s * .02, d.cut! / k, by); F[OZ] = mix(F[OZ], .08, by); } // the hips stay over the front boot as long
  return by;
}

/** What the last hit still does to him. It runs its course under whatever comes at him next. */
function flinch(w: Arms, d: Duel) {
  const give = d.hurt!, hard = d.hard!, side = SIDE[d.from! % 3];
  F[OZ] -= .15 * give * hard; F[TP] -= .5 * give * hard; F[TY] -= .5 * give * side; F[TR] += .16 * give * side; F[HP] += .34 * give * (1 - give) * 4 * .5 - .1 * give; F[HW] -= .55 * give * side; // the struck shoulder goes back and the face turns away from the blow
  F[GY] -= .08 * give; F[GP] += (w.two ? -.34 : .14) * give; /* two hands keep the point off the ground */ F[GX] -= .06 * give;
}

/** What comes at them: the shield or the blade goes to meet it, the knees and elbows give, and a hit throws back what it struck. */
function ward(type: string, w: Arms, d: Duel, half: number, k: number, attacking: number, tick: number) {
  const e = d.incoming!, known = d.comes, hit = known?.result === 'hit', evade = known?.result === 'evade', parry = known ? known.result === 'parry' : !w.board;
  const up = d.guard * (evade ? .2 : 1), give = d.reaction, side = SIDE[d.theirs % 3], tower = w.board === 'tower', small = d.short ?? 0;
  if (w.board) {
    // Whatever strikes it sets it ringing: short, sharp, and over before the arm has given way.
    const age = known && !hit && !evade ? tick - known.tick : -1, jolt = age < 0 ? 0 : Math.sin(age * .8) * Math.exp(-age / 5);
    const z = clamp(half - .04 - (type === 'guard' ? Math.max(0, F[OZ]) : 0) - .2 * give - .1 * jolt, type === 'guard' ? .22 : .27, .66);
    // Too late or too low against a blow that gets through.
    shield(up, .05, (tower ? .97 : 1.18 + d.height / k - .1 * small) - .05 * give, z, (tower ? -.08 : -.14) - .2 * give - .32 * jolt, (type === 'guard' && d.lands?.result === 'hit' && SHIELDED.has(d.foe) ? -.3 * attacking : .04) + (.26 * give + .22 * jolt) * side);
    const late = hit && !d.paw ? Math.max(up, .9 * (1 - seg(tick - known!.tick, 9, 18))) * (type === 'guard' && !d.cloven ? seg(tick - known!.tick, mix(-5, -14, attacking), mix(1, -5, attacking)) : seg(tick - known!.tick, -14, -5)) : 0;
    if (late) shield(late, e.bash ? .06 : tower ? .5 : .44, tower ? .84 : .96, z - (tower && !e.bash ? .2 : .1), .04, e.bash ? .42 : tower ? .85 : type === 'guard' ? .8 : 1.2);
    // A blade that takes them apart beats the board down first and goes over the top of it.
    if (d.cloven) shield(up * seg(tick - known!.tick, -10, -3), .36, Math.min(tower ? .84 : .96, d.cloven / k - .42), z - .06, .6, .5);
  } else if (parry && up > 0) {
    const meet = up * (1 - attacking);
    const slant = .72 * side, pitch = -.8 + .34 * give, long = Math.min(w.good, .62), z = clamp(half - Math.cos(slant) * Math.cos(pitch) * long, .2, .46) - .11 * give;
    F[OW] += .2 * side * (up - give) * (1 - attacking); // hips and shoulders go into it, and are pushed back by it
    toward(meet, clamp(-Math.sin(slant) * Math.cos(pitch) * long, -.36, .12), 1.37 - .05 * give + d.height / k - .28 * small + Math.sin(pitch) * long, z, pitch, slant, .3 * side);
  }
  // Weight goes on to the back leg, then the knees take it. He is where the blow is meant to land, whatever he was about to do himself.
  if (type === 'guard' && !d.paw && !evade) { if (!hit) guardBlock(F, known ? tick - known.tick : -1, up, d.yields); return; } // struck, he has flinch() for it
  F[OZ] = mix(F[OZ], clamp(F[OZ], 0, .1), d.guard);
  F[HY] += .02 * up + .04 * give; F[OZ] -= .03 * up * (1 - attacking);
  if (d.paw) { // He sets himself low behind it. The paw drives board and arm into his chest, his knees fold and he is shoved back on to the rear boot.
    const set = up * (1 - give); F[HY] += .05 * set + .13 * give; F[OZ] += .05 * set - .2 * give; F[TP] += .14 * set - .3 * give; F[TR] += .2 * give; F[TY] -= .34 * give; F[HP] += .1 * set - .16 * give; F[HW] += .24 * give;
    if (w.board) { F[BP] -= .3 * give; F[BW] -= .5 * give; F[BX] -= .1 * give; F[BY] -= .08 * give; }
  } else if (evade) { F[TR] -= .3 * give * side; F[TP] -= .16 * give; F[OX] += .1 * give * side; F[OZ] -= .08 * give; }
  else if (!hit) { const sink = w.board ? give : 0; F[OZ] -= .12 * give + (tower ? .15 : .06) * sink; F[HY] += (tower ? .045 : .015) * sink; F[TP] -= .15 * give - .07 * sink; // behind a board he sits down on to the back boot and pushes
    F[TY] -= .13 * give * side; F[HP] += .08 * give; }
}

/** Holds a weapon short of a shield it is not meant to get past. First the hands come back, but not behind the hip, then it is turned across the body, and
    only then the point goes up. turns: how far it may be turned. In a swing it comes round by itself, and would be thrown over to the other side at once. */
function short(w: Arms, half: number, t: number, turns: number) {
  const ahead = Math.cos(F[GP]) * Math.cos(F[GW]) * w.tip, over = (F[OZ] + F[GZ] + ahead - half + .04) * t;
  if (over <= 0 || ahead < .05) return;
  const pull = Math.min(over, w.two ? .04 : clamp(F[GZ] - .08, 0, .16)), room = ahead - over + pull; F[GZ] -= pull;
  if (over <= pull) return;
  // One that points the other way at that moment is not swept past the shield for it.
  const across = Math.min(1, Math.acos(clamp(room / Math.cos(F[GP]) / w.tip, 0, 1))); if (across > F[GW]) F[GW] += (across - F[GW]) * seg(F[GW], -.35, .1) * turns;
  const less = Math.acos(clamp(room / Math.max(.01, Math.abs(Math.cos(F[GW])) * w.tip), 0, 1)); if (less > Math.abs(F[GP])) F[GP] = mix(-less, Math.max(F[GP], Math.min(less, .45)), seg(F[GP], 0, .4)); // never on into the ground, and up from there by and by
}
/** Draws a spear back behind the plane of a shield it is not meant to go through: the shaft first slides through the hand, then the hand goes back past the hip. */
function draw(w: Arms, half: number, t: number) {
  const over = (F[OZ] + F[GZ] + Math.cos(F[GP]) * Math.cos(F[GW]) * w.tip - half + .08) * t; if (over <= 0) return;
  F[GZ] -= over; F[GS] = Math.max(F[GS], Math.min(1.02, F[GS] + over));
}
const off = new Float32Array(3);
/** The way out for a point too near to something at the origin: rather to the side of b than straight, so it never flips from one side to the other. */
function away(x: number, y: number, z: number, bx: number, by: number, bz: number, want: number) {
  let nx = x + bx, ny = y + by, nz = z + bz; const n = Math.max(.02, hypot3(nx, ny, nz)); nx /= n; ny /= n; nz /= n;
  const along = x * nx + y * ny + z * nz, t = Math.sqrt(Math.max(0, along * along - x * x - y * y - z * z + want * want)) - along;
  off[0] = nx * t; off[1] = ny * t; off[2] = nz * t;
}
/** Holds a weapon off its owner's own trunk and head as they are drawn, and the hands clear of the shoulders, where an elbow would not
    know which way to bend. G and C: the weapon and the chest in the world, both of scale k. left: where on the handle the other hand is. */
export function clear(G: number[], C: number[], type: string, k: number, left: number, slid: number, /** how much further than that from the head */ free = 0) {
  const w = ARMS[type]; if (!w) return;
  const fat = type === 'troll' ? .1 : .02, butt = type === 'troll' ? -.12 : w.edge ? -.33 : -.05; // a club has hardly any handle behind the fist: reckoned longer, it threw the hands half a metre aside as the blow landed
  // Along the handle, seen from the chest.
  const see = (a: number, b: number) => (G[b] * C[a] + G[b + 1] * C[a + 1] + G[b + 2] * C[a + 2]) / k / k;
  const ux = see(0, 8), uy = see(4, 8), uz = see(8, 8), X = G[12] - C[12], Y = G[13] - C[13], Z = G[14] - C[14];
  let gx = (X * C[0] + Y * C[1] + Z * C[2]) / k / k, gy = (X * C[4] + Y * C[5] + Z * C[6]) / k / k, gz = (X * C[8] + Y * C[9] + Z * C[10]) / k / k;
  const x0 = gx, y0 = gy, z0 = gz;
  if (type !== 'guard') for (let part = 0; part < 2; part++) {
    // The trunk from hip to neck, then the head on top of it.
    const lo = part ? .56 : 0, hi = part ? .64 : .5, want = (part ? .12 + free : .16) + fat;
    let best = want, nx = 0, ny = 0, nz = 0;
    for (let i = 0; i <= 10; i++) {
      const l = butt + (w.tip - butt) * i / 10, x = gx + ux * l, y = gy + uy * l, z = gz + uz * l, dy = y - clamp(y, lo, hi), far = hypot3(x, dy, z);
      if (far < best) { best = far; nx = x; ny = dy; nz = z; }
    }
    if (best < want) { away(nx, ny, nz, -.1, 0, .22 + free, want); gx += off[0]; gy += off[1]; gz += off[2]; }
  }
  for (let s = -1; s < 2; s += 2) {
    if (s > 0 && !left) break;
    const l = s < 0 ? w.edge ? HAFT[0] : slid : left, x = gx + ux * l - s * .25, y = gy + uy * l - .48, z = gz + uz * l, far = hypot3(x, y, z);
    // A spear is couched behind the shoulder as well as ahead of it. A fist on the edge of there goes the short way out: always sent ahead, it was thrown forward and back again in a single tick.
    const ahead = type === 'guard' ? 1 - far / .24 : 1;
    if (far < .24) { away(x, y, z, 0, -.1 * ahead, .25 * ahead, .24); gx += off[0]; gy += off[1]; gz += off[2]; }
  }
  const x = gx - x0, y = gy - y0, z = gz - z0;
  if (!x && !y && !z) return;
  G[12] += C[0] * x + C[4] * y + C[8] * z; G[13] += C[1] * x + C[5] * y + C[9] * z; G[14] += C[2] * x + C[6] * y + C[10] * z;
}

/** Half of how wide and how high each shield is. */
const BOARD: Record<string, number[]> = { footman: [.3, .3], guard: [.24, .36], shield: [.34, .62] };
/** How far aside the own shield has to go for a weapon that would come through it: past the rim on the sword side, and only as far as the point is through. */
function rim(F: Float32Array, w: Arms, [wide, high]: number[]) {
  wide += .01; const top = F[BY] + high, c = Math.cos(F[BW]), s = Math.sin(F[BW]), long = Math.cos(F[GP]);
  const x = F[GX] - F[BX], z = F[GZ] - F[BZ], dx = Math.sin(F[GW]) * long, dz = Math.cos(F[GW]) * long, at = x * s + z * c - .13, on = dx * s + dz * c;
  if (at > 0 || on < .05) return 0;
  const l = -at / on, over = (x + dx * l) * c - (z + dz * l) * s + wide + .04, y = F[GY] - Math.sin(F[GP]) * l;
  return over <= 0 || over >= wide * 1.6 ? 0 : Math.min(over, .3) / c * seg(w.tip - l, -.15, .06) * seg(top + .3 - y, 0, .3) * (1 - seg(over, wide, wide * 1.6));
}
/** How far a shield goes aside in one tick, in metres: an arm takes it there, it does not jump. */
const SLIDE = .04;
/** The last word on the shield, in the pose as it is drawn: short of every enemy's shield, and with the own face behind it.
    yaw, x and z: how they stand in the world. sx and sz: how far that is from where the walls were measured.
    aside: how far it is held out of the way of the own weapon already, not yet in P, and ticks: since then. Returns how far it is now. */
export function behind(P: Float32Array, type: string, d: Duel, k: number, yaw: number, sx: number, sz: number, aside = 0, ticks = Infinity) {
  const size = BOARD[type]; if (!size || !d.walls || P[BO] < .3) return 0;
  const c = Math.cos(yaw), s = Math.sin(yaw), co = Math.cos(P[OW]), so = Math.sin(P[OW]);
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 18; i += 3) {
    const wx = d.walls[i], wz = d.walls[i + 1], far = d.walls[i + 2]; if (far > 8) continue;
    // Which way it is for them, before and after the turn of the hips.
    const lx = wx * c - wz * s, lz = wx * s + wz * c, x = lx * co - lz * so, z = lx * so + lz * co;
    const room = (far - wx * sx - wz * sz) / k - P[OX] * lx - P[OZ] * lz - .035;
    const cw = Math.cos(P[BW]), sw = Math.sin(P[BW]), face = sw * x + cw * z;
    const over = P[BX] * x + P[BZ] * z + size[0] * Math.abs(cw * x - sw * z) + size[1] * Math.abs(Math.sin(P[BP]) * face) + .05 * Math.max(0, face) - room;
    if (over > 0) { P[BX] -= x * over; P[BZ] -= z * over; }
  }
  // Never into the own chest: from there the arm gives no further.
  P[BZ] = Math.max(P[BZ], .21 + .2 * Math.abs(Math.sin(P[BW])));
  const most = SLIDE * ticks; aside += clamp(rim(P, ARMS[type], size) - aside, -most, most); P[BX] += aside;
  // The board covers the face, it does not cut into it: lean less rather than put the head through.
  const cw = Math.cos(P[BW]), sw = Math.sin(P[BW]), top = P[BY] + size[1] * Math.cos(P[BP]) - 1.36;
  if (top > 0) { const lack = .66 * Math.sin(P[TP]) * cw + .3 - (P[BX] * sw + P[BZ] * cw + .3 * P[BP]); if (lack > 0) P[TP] -= Math.min(.6, lack / .66, Math.max(0, P[TP] + .45) /* no further back than a back goes: side on it gains nothing by it */) * Math.min(1, top * 8) * seg(P[BO], .3, .75); } // and let go of bit by bit as the guard drops
  return aside;
}

const take = (i: number, t: number) => { J[i] = mix(J[i], F[i], t); };
/** The legs as bent here, whose soles are on the ground as they are. */
function stand(t: number) { take(RH, t); take(RK, t); take(RA, t); take(LH, t); take(LK, t); take(LA, t); J[HY] = mix(J[HY], 0, t); }
/** Seen from hips that are turned by F[OW]. */
function turn(x: number, z: number) { const s = -Math.sin(F[OW]), c = Math.cos(F[OW]), a = F[x], b = F[z]; F[x] = a * c + b * s; F[z] = b * c - a * s; }
/** Back into the frame of the turned hips, then over the ordinary pose as far as they are in the fight. */
function settle(t: number, legs: number, armed: boolean) {
  turn(GX, GZ); F[GW] -= F[OW]; turn(BX, BZ); F[BW] -= F[OW];
  for (let i = TP; i <= HP; i++) take(i, t);
  J[ST] *= 1 - t;
  take(HW, t); take(GE, t); take(OX, t); take(OZ, t); take(OW, t);
  stand(legs);
  if (!armed) return;
  // From a grip somewhere else to this one. Nothing to come from: take it as it is.
  const from = J[GR] > 0 || J[GL] > 0 ? t : 1;
  for (let i = GX; i <= GO; i++) J[i] = mix(J[i], F[i], from);
  J[GS] = mix(J[GS], F[GS], from); J[GR] = Math.max(J[GR], t); J[GL] = mix(J[GL], F[GL], t);
  const had = J[BO]; for (let i = BX; i <= BW; i++) J[i] = mix(J[i], F[i], had ? t : 1); // a board already held there goes on from where it is
  J[BO] = mix(had, F[BO], t);
}

/** The boots of someone on guard. The hips go to and fro over them. Into a blow the front boot steps ahead, heel first, the back one
    pushes off, and afterwards the front one comes back. Whoever is struck catches himself on the back boot. p: how far the own blow has got. */
let gives = 0, catches = 0; // how far both boots stand back, to leave room for the blow, and how far the front one is set ahead to stop a fall
/** While a killing cut goes through they stand tall over a shorter step: from bent knees the arms would fold into the chest and the blade come in low. */
const SIDEWAYS = [-.43, 1.14, -.02, -.12, -2.35, 1.3] as const;
const upright = (p: number) => seg(p, .34, .47) * (1 - seg(p, .73, 1));
function footwork(w: Arms, p: number, half: number, struck: number, tall: number, t: number, calm: number) {
  const plate = w === ARMS.knight || w === ARMS.captain, wide = (plate ? .2 : .14) + .6 * w.low, step = clamp(half - .33, .17, .32) * seg(p, .2, .32) * (1 - seg(p, .64, .82)), push = seg(p, .34, .54) * (1 - (w === ARMS.guard ? seg(p, .6, .76) : seg(p, .72, .95))); // behind a spear the heel is down again as soon as the point is out
  // No further from the hips than a leg gets without being thrown out stiff, and low enough for the front knee to bend over its boot.
  // To strike he sets the back boot further back, pushes off from it, and brings it up after him.
  const set = .13 * seg(p, .02, .1) * (1 - seg(p, .66, .76)) * (1 - tall), follow = .19 * seg(p, .6, .66) * (1 - tall), out = PACE * calm;
  const behind = follow + Math.max(mix(-.37, -.34, tall), -wide - F[OZ] - .2 * struck + gives - set - out * (1 - pace(t, 1))), ahead = Math.min(mix(.35, .28, tall) + .5 * catches, catches + wide + .02 - F[OZ] + step - out * (1 - pace(t, 0)) - .14 * seg(p, .02, .1) * (1 - seg(p, .2, .3)));
  const low = Math.max(F[HY], ANKLE - Math.sqrt(mix(.715, .735, tall) ** 2 - ahead * ahead), ANKLE - Math.sqrt(.735 * .735 - behind * behind));
  leg(true, behind, low, (plate ? .08 : .3) + .5 * push - (w === ARMS.guard ? .24 * seg(p, .6, .76) * (1 - seg(p, .88, 1)) : 0)); leg(false, ahead, low, -.3 * seg(p, .16, .28) * (1 - seg(p, .42, .54)));
}

/** Shift onto the forward boot, draw the other knee up, then drive the heel
 * through the opponent's waist. A braced shield stops the extension early. */
function kick(type: string, p: number, half: number, blocked: boolean) {
  const orc = type === 'orc', weight = seg(p, .03, .29) * (1 - seg(p, .72, .98));
  const lift = seg(p, .13, .36) * (1 - seg(p, .71, .92));
  const drive = seg(p, orc ? .31 : .36, .53) * (1 - seg(p, blocked ? .54 : .59, blocked ? .67 : .76));
  F[OX] = mix(F[OX], -.07, weight);
  F[OZ] = mix(F[OZ], -.025 + drive * clamp(half * 2 - .94, .1, orc ? .29 : .24), weight);
  F[OW] = mix(F[OW], -.16 + .38 * drive, weight);
  F[TY] = mix(F[TY], .15 - .42 * drive, weight);
  F[TP] = mix(F[TP], (orc ? .19 : .06) - .32 * drive, weight);
  F[HP] = mix(F[HP], -F[TP] * .65, weight);
  F[TR] += .1 * weight;
  toward(weight, -.29, 1.2, .21 - .09 * drive, -1.04, -.42, .2);

  const lh = F[LH], lk = F[LK], la = F[LA], rh = F[RH], rk = F[RK], ra = F[RA];
  leg(false, .18 - F[OZ], .105 - .06 * drive, 0);
  F[LH] = mix(lh, F[LH], weight); F[LK] = mix(lk, F[LK], weight); F[LA] = mix(la, F[LA], weight);
  // The orc stands lower and needs a steeper extension to reach the belt.
  leg(true, .21 + (blocked ? .31 : orc ? .49 : .52) * drive, .54 + (orc ? .4 : .26) * drive, -.12 - 1.16 * drive);
  F[RH] = mix(rh, F[RH], lift); F[RK] = mix(rk, F[RK], lift); F[RA] = mix(ra, F[RA], lift);
  return weight;
}

/** Puts someone with an enemy in reach on guard, with whatever blow is in the air. p: how far their own swing has got. walk: 0 standing, 1 walking. */
export function combat(type: string, sweep: boolean, p: number, d: Duel, k: number, seed: number, tick: number, walk: number) {
  const w = ARMS[type], ready = d.ready; if (!w || !(ready > 0) && !sweep) return;
  const t = tick / 60 * (.92 + .16 * seed) + seed * 40, half = Math.max(.3, d.gap * .5 / k), swing = sweep || !!d.swing;
  stance(type, w, t, half, SHIELDED.has(d.foe), d.short ?? 0, BIG.has(d.foe) ? 0 : seg(d.since ?? 99, RUNS_ON, RUNS_ON + 40) * (1 - clamp(d.own || 0, 0, 1)) /* out of a blow he comes back to the plain guard first */); if (type === 'guard' && d.foe === 'golem') F[GS] += .15; /* at arm's length: seized and thrown, it swings round with him and does not whip over */ if (d.since !== undefined && PLATED.has(type)) F[TP] -= .3 * seg(d.since, 3, 22) * (1 - seg(d.since, 40, 75)); /* he heaves all that weight back up off a blow that went home */ F0.set(F); gives = catches = 0;
  const kicking = !sweep && d.swing?.kick;
  if (d.swing && !sweep && !kicking) strike(type, w, p, d, half, k);
  if (d.incoming && !d.bite) ward(type, w, d, half, k, swing ? seg(p, .3, .5) * (1 - seg(p, .57, .7)) : 0, tick);
  if (d.hurt && !d.bite && !d.paw) if (type === 'guard') guardHit(F, d.felt!, d.hard! * (1 - .6 * (d.mobbed ?? 0)) /* they have hold of him */ * (swing ? 1 - .75 * seg(p, .4, .55) * (1 - seg(p, .7, .9)) : 1), SIDE[d.from! % 3]); else flinch(w, d);
  // The blow after it may be a killing one too. Only while the first is still drawn itself is there nothing to add.
  const runs = d.cut && d.lands !== d.last && !sweep ? onward(d, p, k) : 0;
  // Two hands on one handle stay ahead of the chest, however far they lean, or the arms would have to fold up behind it.
  if (w.two && type !== 'troll' && !d.cleave) F[GZ] = mix(F[GZ], Math.max(F[GZ], .5 * Math.sin(F[TP]) + (type === 'knight' ? 0 : .1)), d.swing ? seg(p, .4, .53) : 1);
  // Only an open blow goes past the other's shield, and only while it lands.
  const past = d.swing && d.lands && (d.lands.result === 'hit' || d.lands.result === 'evade') ? 1 - seg(p, .36, .5) * (1 - seg(p, .7, .86)) : 1 - runs;
  if (type === 'guard' && SHIELDED.has(d.foe)) draw(w, half + (d.swing ? .11 * seg(p, .45, .55) * (1 - seg(p, .58, .68)) : 0), d.swing?.bash ? 0 : past);
  else if (!sweep && SHIELDED.has(d.foe)) short(w, half, past, d.swing ? 1 - seg(p, .18, .34) * (1 - (type === 'knight' ? seg(p, .55, .68) : seg(p, .62, .9))) : 1);
  // The point is never still: it circles as it looks for a way in, never nearer than it was, and the weight goes from boot to boot with it.
  const calm = sweep ? 0 : (d.swing ? 1 - seg(p, 0, .15) * (1 - seg(p, .74, 1)) : 1) * (d.incoming && !d.bite ? 1 - d.guard : 1);
  if (type !== 'troll' && type !== 'guard') { const a = t * 3.4; F[GP] -= .06 * (.6 + Math.sin(a)) * calm; F[GW] += .12 * Math.cos(a) * calm; F[OX] += .035 * Math.sin(a / 2) * calm; }
  // Off a shield or a blade the point comes round over the top and back between the two, instead of lying where it was stopped.
  if (d.swing && !kicking && type === 'knight' && (d.lands?.result === 'block' || d.lands?.result === 'parry')) { const over = Math.sin(PI * seg(p, .6, 1)); F[GP] -= .13 * over; F[GW] -= .4 * over; F[GY] += .06 * over; F[OX] += .05 * over; }
  if (d.twist || d.flank) {
    const a = d.twist ?? 0, c = Math.cos(a), n = Math.sin(a), b = type === 'guard' ? Math.max(a, d.flank ?? 0) : d.flank ?? 0, /* never across the own spear */ cb = Math.cos(b), nb = Math.sin(b), x = F[GX], bx = F[BX];
    F[GX] = x * c + F[GZ] * n; F[GZ] = F[GZ] * c - x * n; F[GW] += a; F[TY] += a;
    F[BX] = bx * cb + F[BZ] * nb; F[BZ] = F[BZ] * cb - bx * nb; F[BW] += b;
  }
  const own = type === 'guard' ? 1 - (d.swing?.bash ? seg(p, 0, .12) * (1 - seg(p, .84, 1)) : 0) : 0; // his boots go by his clips, but for a shove with the board
  if (own < 1) footwork(w, d.swing && !sweep && !kicking ? p : 0, half, d.incoming && !d.bite ? d.reaction * (d.comes?.result === 'hit' ? 1 : .7) : 0, Math.max(runs, d.swing && d.cleave ? upright(p) : 0), t, calm);
  if (kicking) walk *= 1 - kick(type, p, half, d.lands?.result === 'block');
  if (own) guardBoots(F, own);
  settle(sweep ? 1 : ready, (sweep ? 1 : ready) * (1 - walk * (d.paw ? 1 - d.guard : 1)), true); // shoved back he skids on bent legs, he does not walk
  if (sweep) clubSweep(p, d, k, 1 - walk);
}

/** Now and then an arm that hangs reaches out, each in its own time. */
const grope = (t: number, own: number) => Math.max(0, Math.sin(t * (1.1 + .6 * own) + own * 40)) ** 2;
/** Puts a claw on the board it comes down on, at the height of the chest and no further, and lets it bounce off. far: from the shoulder to
    the wood. out: how far down it has come, near: how far the elbow is bent for it by now. */
function slap(s: boolean, far: number, near: number, out: number, bounce: number) {
  const rise = 1.14 - HIP + F[HY] - SHOULDER * Math.cos(J[TP]), to = Math.max(.1, far - .07 * bounce), bend = 2 * Math.acos(clamp(hypot2(to, rise) / REACH, .3, .99)), X = s ? RX : LX, E = s ? RE : LE;
  J[E] = mix(J[E], -bend, near); J[X] = mix(J[X], -PI / 2 - Math.atan2(rise, to) - J[TP] + bend * .5 - .3 * bounce, out); J[s ? RZ : LZ] *= 1 - .8 * out; J[s ? WR : WL] = mix(J[s ? WR : WL], -.5, near);
}
/** No claw goes through a shield. A hand that would come out behind it stops on the wood at the height it is at, and the elbow gives. far: how far ahead of the feet the wood is. */
function stops(s: boolean, far: number, t: number) {
  const X = s ? RX : LX, E = s ? RE : LE, up = -(J[X] + J[TP]), lift = up - J[E], half = REACH / 2;
  const room = far - F[OZ] - .48 * Math.sin(J[TP]) - (s ? .25 : -.25) * Math.sin(J[TY] + F[OW]), z = half * (Math.sin(up) + Math.sin(lift)), y = -half * (Math.cos(up) + Math.cos(lift));
  if (z <= room) return;
  const to = Math.max(.02, room), long = clamp(hypot2(to, y), REACH * .3, REACH * .99), bend = 2 * Math.acos(long / REACH);
  J[E] = mix(J[E], -bend, t); J[X] = mix(J[X], -(Math.atan2(to, -y) - bend / 2) - J[TP], t);
}
/** However far it bows, its arms hang down or reach on ahead. They never stand out behind its back. */
function trails() { const most = .12 - J[TP]; for (const X of [RX, LX]) J[X] -= Math.max(0, J[X] - most) * .9; }
/** A hand takes hold of something, far ahead of the feet, high above the ground and aside, to the left. */
function takes(s: boolean, far: number, high: number, aside: number, t: number) {
  const z = Math.max(.05, far - F[OZ] - SHOULDER * Math.sin(J[TP]) - (s ? .22 : -.22) * Math.sin(J[TY] + F[OW])), y = high - (HIP - F[HY] + SHOULDER * Math.cos(J[TP]));
  const bend = 2 * Math.acos(clamp(hypot2(z, y) / REACH, .35, .99)), X = s ? RX : LX, E = s ? RE : LE;
  J[E] = mix(J[E], -bend, t); J[X] = mix(J[X], -(Math.atan2(z, -y) - bend / 2) - J[TP], t);
  const yaw = J[TY] + F[OW], from = F[OX] + (s ? -.22 : .22) * Math.cos(yaw) - SHOULDER * Math.sin(J[TR]) + SHOULDER * Math.sin(J[TP]) * Math.sin(yaw);
  J[s ? RZ : LZ] = mix(J[s ? RZ : LZ], clamp(1.2 * (Math.atan2(aside - from, z + .06) - yaw), -.9, .9), t);
}
/** The man several of the dead have hold of. He is hauled to and fro between them with bent knees, his arms are drawn out to whoever hangs on them, and his head goes back and tosses.
    The less life there is in him, the further his knees give.
    armed: he still fights, so his arms and feet are his own. */
export function mauled(d: Duel, seed: number, tick: number, armed: boolean) {
  const by = d.mobbed ?? 0, P = d.pulls; if (!P || by <= 0) return;
  const t = tick / 60, toss = Math.sin(t * 7.3 + seed * 40) + .6 * Math.sin(t * 11.9 + seed * 71), writhe = Math.sin(t * 4.1 + seed * 13), k = armed ? .55 : 1, x = clamp(P[4], -1.2, 1.2), z = clamp(P[5], -1.2, 1.2);
  J[TP] += by * k * (.2 * z - .1 * P[6] - .04); J[TR] -= by * k * (.4 * x + .13 * writhe); J[TY] += by * k * .26 * writhe; J[HP] -= by * k * (.46 + .13 * toss); J[HW] += by * k * .42 * toss; J[HP] += by * k * .12 * writhe; J[OX] += by * k * .1 * x; J[OZ] += by * k * .08 * z;
  if (armed) return;
  for (const s of [true, false]) {
    const i = s ? 2 : 0, w = by * Math.min(1, 1.7 * hypot2(P[i], P[i + 1])), X = s ? RX : LX, Z = s ? RZ : LZ, E = s ? RE : LE, Y = s ? RY : LY, side = s ? -1 : 1;
    // nobody has this arm: he fends off with it
    const free = by * (1 - w) * (.5 + .5 * Math.max(P[7], .4)); J[X] = mix(J[X], -1.15 - .3 * writhe * side, free); J[Z] = mix(J[Z], side * .25, free); J[E] = mix(J[E], -1.25 + .45 * toss * .5, free);
    if (w <= .01) continue;
    // drawn out straight while it hangs back on him, and let sink with a bent elbow while it bites
    const strain = clamp((hypot2(P[i], P[i + 1]) - .45) / .5, 0, 1), way = Math.atan2(P[i], P[i + 1]) - side * .3 /* past its shoulder, not through its chest */ - J[TY], drop = .52 - .4 * strain + .12 * writhe * side, flat = Math.sqrt(1 - drop * drop);
    J[Z] = mix(J[Z], Math.asin(clamp(Math.sin(way) * flat, -.98, .98)) - J[TR], w); J[X] = mix(J[X], -Math.atan2(Math.cos(way) * flat, drop) - J[TP], w); J[E] = mix(J[E], -.3 - .7 * (1 - strain), w); J[Y] *= 1 - w;
  }
  // first the one knee gives and then the other, and they drag him up again
  const low = by * (.34 + .5 * (d.weak ?? 0)); for (const s of [true, false]) { const bend = low * (1 + .75 * writhe * (s ? 1 : -1)) + .18 * by * Math.max(0, toss); J[s ? RK : LK] += bend; J[s ? RH : LH] -= bend * .55; J[s ? RA : LA] = -J[s ? RH : LH] - J[s ? RK : LK]; }
}
/** What the stride asks of the legs. */
const strode = new Float32Array(8);
function strides() { strode[0] = J[RH]; strode[1] = J[RK]; strode[2] = J[RA]; strode[3] = J[LH]; strode[4] = J[LK]; strode[5] = J[LA]; strode[6] = J[OX]; strode[7] = J[OZ]; }
/** On the move and with nobody in reach the trunk leans and sways as it goes, and the arms sag and reach by turns: with the recorded shamble under it (gait.ts, carriage.ts) this is how the dead walk and run. by: how much of it shows, and legs: the same for the legs, which the stride has as soon as they set off, or a boot would be dragged along. */
function shambles(seed: number, t: number, sway: number, drift: number, amp: number, stride: number, by: number, legs: number) {
  if (by <= 0 && legs <= 0) return; const lean = .24 + .1 * amp + .05 * sway, turn = .1 * drift, to = (slot: number, v: number) => { J[slot] = mix(J[slot], v, by); };
  to(TP, lean); to(TY, turn); to(TR, .14 * stride * amp + .09 * drift); to(HP, -.62 * lean + .1 * sway); to(HW, -.8 * turn); J[RH] = mix(J[RH], strode[0], legs); J[RK] = mix(J[RK], strode[1], legs); J[RA] = mix(J[RA], strode[2], legs); J[LH] = mix(J[LH], strode[3], legs); J[LK] = mix(J[LK], strode[4], legs); J[LA] = mix(J[LA], strode[5], legs); J[OX] = mix(J[OX], strode[6], legs); J[OZ] = mix(J[OZ], strode[7], legs);
  for (const s of [true, false]) {
    const g = .35 * grope(t, seed * (s ? 311 : 173) % 1), rest = .12 + .62 * (seed * (s ? 71 : 43) % 1);
    to(s ? RX : LX, -rest - .8 * g); to(s ? RE : LE, -.34 - .5 * rest - .25 * g); to(s ? RZ : LZ, (s ? -1 : 1) * (.12 + .1 * rest)); to(s ? RY : LY, 0); to(s ? WR : WL, .45 - .35 * g);
  }
}
/** One of the dead. It wants its teeth in him: with somebody in reach both arms are out for him, the hands close on his shoulders and pull, and the mouth goes for the
    side of his neck. One blow in five is a claw. p: how far a lunge has got, or below 0 for none. */
export function hunger(p: number, seed: number, tick: number, amp: number, stride: number, d?: Duel, k = 1) {
  const t = tick / 60, sway = Math.sin(t * (1.5 + (seed * 17 % 1)) + seed * 51), drift = Math.sin(t * (.7 + .5 * (seed * 29 % 1)) + seed * 23), close = d ? d.ready : 0;
  const right = (d?.swing ? d.blow : Math.floor(seed * 997)) % 2 === 0, own = seed * 607 % 1, n = (d?.swing ? d.blow : 0) + Math.floor(seed * 389), teeth = n % 5 !== 4, both = teeth || n % 2 === 0;
  const missed = d?.lands?.result === 'evade', u = p < 0 ? 0 : clamp((p - .33) / .22, 0, 1), back = p < 0 ? 0 : seg(p, .04, .34) * (1 - seg(p, .36, .5)), fall = u * u * (3 - 2 * u) * (1 - seg(p, .74, 1));
  const over = missed ? seg(p, .54, .68) * (1 - seg(p, .78, 1)) : 0, held = p > .55 && !missed ? 1 - seg(p, .7, .92) : 0;
  const worry = held * Math.sin((p - .55) * 30), way = right ? 1 : -1;
  const board = !!d && SHIELDED.has(d.foe) && !(d.swing && (d.lands?.result === 'hit' || missed)); // against a board it stays more upright, or there would be no room for the arms
  strides(); sways(seed, t, 1 - amp);
  // Close to somebody it wakes: the arms come up at him, each in its own time, and the head comes up to look.
  for (const s of [true, false]) { const g = grope(t, seed * (s ? 311 : 173) % 1) * (.35 + .5 * close); J[s ? RX : LX] -= .55 * g + .3 * close; J[s ? RE : LE] -= .25 * g + .2 * close; J[s ? WR : WL] = .45 - .35 * g; }
  const still = close * (1 - seg(amp, .15, .6));
  J[TP] += .1 * amp + .12 * close; J[HP] -= .3 * close; J[TR] += .14 * stride * amp;
  shambles(seed, t, sway, drift, amp, stride, seg(amp, .05, .5) * (1 - close), seg(amp, 0, .15) * (1 - close));
  gropes(seed, t, .9 * close);
  if (p >= 0) { if (teeth) bites(p, right, own, board ? .1 : 0); else claws(p, right, both, own, board ? .62 : 0); if (board) { J[TY] *= 1 - .6 * fall; if (teeth) J[TP] = mix(J[TP], above(J[TP], .34), seg(p, .1, .3) * (1 - seg(p, .9, 1))); } if (!teeth) J[right ? WR : WL] += .4 * back - .3 * fall; }
  // The teeth go ahead of the hand, or it has hold of him and tears, to the one side and the other.
  J[TP] += .3 * over; J[TR] += .22 * way * over + .13 * worry; J[TY] += (teeth ? .24 : .17) * worry; J[HW] += worry * (teeth ? .3 : .2);
  if (!d) return trails();
  const guarded = SHIELDED.has(d.foe); // bitten past the board he still has it between them: the neck is stretched over the rim, the chest stays before it, and one hand hooks over while the other leans on the wood
  const give = d.reaction, side = SIDE[d.theirs % 3], half = (d.gap - (d.mob ? d.mob.by * d.back : 0) /* held by several he cannot step back */) * .5 / k;
  // Between bites the back works too: one shoulder and then the other is pushed at whatever is in the way, and the head rolls after it.
  const heave = Math.sin(t * 2.4 + seed * 31) * still * (p < 0 ? 1 : 1 - seg(p, 0, .2)); J[TY] += .26 * heave; J[TR] += .1 * heave; J[TP] += .09 * Math.sin(t * 3.1 + seed * 19) * still; J[HW] -= .2 * heave; J[HP] += .1 * Math.sin(t * 1.9 + seed * 47) * still;
  F[HY] = .03 + .03 * Math.abs(sway) + .05 * back + .13 * fall + .05 * over;
  F[OZ] = .05 * sway - .13 * back + (board ? (teeth ? .15 : -.06) /* room for the arms, which lean on the wood */ : clamp(2 * half - .72, .06, .34)) * fall + .12 * over; F[OX] = .05 * drift + way * .16 * over; F[OW] = way * (-.16 * back + .14 * fall);
  // It pulls itself in until the mouth is at his neck, on the one side of his head or the other, and hangs on there.
  const hug = teeth && p >= 0 && !board && !missed ? seg(p, .26, .54) * (1 - seg(p, .78, 1)) : 0, small = d.floored ? 0 : d.short ?? 0, near = missed || board ? 0 : clamp(2 * half - .72, 0, .3) * still /* it does not go far from him between two bites */, after = seg(p, .56, .64) * (1 - seg(p, .8, .92)), reach = teeth && p >= 0 && !missed;
  if (small) { /* a dwarf's neck is a good deal lower: it stoops over him, and looks down at him */ J[TP] += (.12 * still + .34 * hug) * small; J[HP] += .2 * close * small * (1 - hug); }
  if (teeth && p >= 0 && !board) { F[OZ] = .05 * sway + mix(near, clamp(2 * half - (guarded ? .34 : .06 + .24 * small) - .66 * Math.sin(J[TP]) + .1 * after, -.1, .86), hug) + .3 * over; F[OX] = .05 * drift - way * .1 * hug; F[OW] = 0; F[HY] = .03 + .03 * Math.abs(sway) + (.16 * small - .04) * hug + .05 * over; }
  else F[OZ] += near;
  // They run up against the shield or the body, and do not come out behind it. A shield that holds stops them with their head at the wood, or there is no room for the arms.
  const past = F[OZ] + .64 * Math.sin(J[TP]) - (board ? Math.min(half - .1, 2 * half - (teeth ? .64 : .56)) : 2 * half - mix(guarded ? .56 : .3, guarded ? .28 : 0, hug));
  if (past > 0) { const give = Math.min(past, F[OZ] + .34); F[OZ] -= give; J[TP] -= Math.min(.7, (past - give) * 1.8); }
  if (d.swing && board) for (const s of [true, false]) {
    const lead = s === right, late = lead ? 0 : .1; if (!both && !lead) continue;
    const bounce = seg(p, .55 + late, .6 + late) * (1 - seg(p, .62 + late, .78 + late));
    slap(s, half - .08 + (teeth ? .16 * after : 0) - F[OZ] - .48 * Math.sin(J[TP]), seg(p, .32 + late, .53 + late) * (1 - seg(p, .74, 1)), seg(p, .36 + late, .53 + late) * (1 - seg(p, .74, 1)), teeth ? 0 : bounce);
    if (teeth) J[s ? RZ : LZ] += (s ? -.3 : .3) * fall;
  }
  if (reach && !board) for (const s of [true, false]) { // one hand goes first and high, for the shoulder, and is the last to let go; the other has him by the arm
    const first = s === right, reach = seg(p, first ? .12 : .2, first ? .32 : .42) * (1 - seg(p, first ? .92 : .84, first ? 1 : .96));
    takes(s, 2 * half - .03 + .1 * after + .09 * hug, (first ? guarded ? 1.62 : 1.42 : 1.2) - .36 * small - .08 * hug, s ? -.2 : .2, reach); J[s ? WR : WL] = mix(J[s ? WR : WL], -.45 + 1.45 * seg(p, .32, .44), reach); } // the fingers spread, and close on him
  // Several on one man: this one does its own part of it, and does not let go between two bites.
  const mob = d.mob, many = mob && !missed ? mob.by * (guarded ? mix(mob.behind, 1, board || p < 0 ? 0 : seg(p, .28, .5) * (1 - seg(p, .78, 1))) /* a shield keeps them off but for the bite that gets past it */ : 1) : 0; const hooks = many ? !mob!.left : right; let steps = teeth ? .3 + .3 * hug : .3, foot = near, hugs = hug, brace = 0;
  if (mob && many) {
    swarms(p, mob, seed, t, many); const { front, beside, behind, row } = mob, on = p < 0 ? 0 : seg(p, .32, .55) * (1 - seg(p, .82, 1)), hold = 1 - row, tug = p < 0 ? .3 * Math.sin(t * 2.2 + seed * 60) : seg(p, .04, .3) * (1 - seg(p, .36, .52)), lean = .66 * Math.sin(J[TP]);
    J[TY] += many * hold * .2 * worry; J[HW] += many * hold * .25 * worry;
    const keeps = clamp(front * (2 * half - .5) + beside * (2 * half - .92) + behind * (2 * half - .66) + row * (2 * half - .95), -.1, .5), mouth = front * (guarded ? .34 : .06) + beside * .46 + behind * .16 + row * .5;
    const oz = clamp(2 * half - mouth - lean - (1 - on) * (.16 * front + .2 * beside + .1 * behind + .1 * row) - .12 * tug * hold, keeps - .34, Math.min(keeps + .36, 2 * half - .3 * front - .56 * beside - .52 * behind - .6 * row));
    F[OZ] = mix(F[OZ], oz, many); F[OX] = mix(F[OX], (mob.left ? 1 : -1) * (.1 * front - .1 * beside) + .06 * drift * row, many); F[OW] *= 1 - many; F[HY] = mix(F[HY], .03 * front + (.09 + .05 * on) * beside - .04 * behind + .05 * behind * on * seg(p, .6, .8) + .03 * row, many);
    foot = mix(near, keeps, many); steps *= 1 - (guarded ? .4 : 1) * many; hugs = mix(hug, 0, many); brace = .1 * beside * many;
    if (hold > .01) for (const s of [true, false]) { const first = s !== mob.left; // front: a shoulder and an arm. beside: the wrist and the elbow. behind: over both his shoulders
      takes(s, 2 * half + (.05 * front - ((first ? .6 : .36) - .24 * on) * beside + .1 * behind) / hold, ((first ? guarded ? 1.62 : 1.34 : 1.14) * front + (first ? 1.14 : 1.22) * beside + 1.36 * behind) / hold - .36 * small, ((s ? -1 : 1) * (.2 * front + .03 * beside + .16 * behind) + (mob.left ? 1 : -1) * (first ? .19 : .13) * beside) / hold, many * hold);
      J[s ? WR : WL] = mix(J[s ? WR : WL], .7, many * hold); }
  }
  let gives = 0; // how far a boot is dragged back by a blow
  if (d.incoming && !d.bite) {
    // Struck, the dead are thrown round like a sack, and come on again.
    const hit = d.comes?.result === 'hit' ? 1 : .35;
    if (d.incoming.result !== 'windup') knocked((tick - d.incoming.tick) / 60, hit, side), gives = hit * reels((tick - d.incoming.tick) / 60); F[OZ] -= .15 * give * hit; F[HY] += .05 * give + .07 * gives;
  }
  // Only a blow that gets through goes past it, and only while it lands.
  if (guarded) { const through = d.swing && (d.lands?.result === 'hit' || missed) ? seg(p, .36, .5) * (1 - seg(p, .7, .86)) : 0; for (const s of [true, false]) stops(s, Math.min(half - .08, 2 * half - .45), close * (1 - (teeth && s !== hooks ? 0 : through)) * (1 - (mob ? many * (1 - mob.front) : 0))); }
  trails(); J[OX] = F[OX] * close; J[OZ] = F[OZ] * close; J[OW] = F[OW] * close;
  const lame = (seed * 13 % 1) < .5 ? .07 : -.07, step = p < 0 ? 0 : seg(p, .16, .28) * (1 - (teeth ? seg(p, .8, 1) : seg(p, .7, .88))), push = .15 + .45 * fall;
  // It falls into a long step and pulls the other foot up after it.
  // Between bites it treads on the spot and shoves, first off one foot, then off the other.
  const tread = .05 * way * Math.sin(t * 2.4 + seed * 31) * still * (1 - step), ahead = .13 + (board && !many ? .2 : steps) * step + lame + brace + (many ? foot : near * (1 - step)) - F[OZ] + tread, behind = -.15 + brace + foot + (.3 - foot) * hugs * (guarded ? .25 : 1) - (guarded ? .2 : 0) + lame - F[OZ] - tread; // a shield takes some pushing: the foot behind is set well back
  const drag = !guarded && (hug || many) ? Math.max(behind, -Math.sqrt(Math.max(.01, .54 - (ANKLE - F[HY]) ** 2)) - .05) : behind; // the foot behind is hauled along on its toes, the one ahead is picked up
  const up = p < 0 ? 0 : .07 * Math.sin(PI * clamp((p - .16) / .14, 0, 1)) + .06 * Math.sin(PI * (teeth ? clamp((p - .8) / .2, 0, 1) : clamp((p - .7) / .18, 0, 1)));
  leg(true, (right ? drag : ahead) - (right ? .13 : 0) * gives, F[HY] + (right ? 0 : up), right ? push : 0); leg(false, (right ? ahead : drag) - (right ? 0 : .13) * gives, F[HY] + (right ? up : 0), right ? 0 : push);
  stand(still);
}
