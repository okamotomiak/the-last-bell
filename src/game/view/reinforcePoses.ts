// How the reinforcements hold themselves: poses that nobody else in the game has. Each is worked out from the recorded act and the
// moment in it, so a jump in the replay shows the same. setPose calls this once the ordinary pose is laid out.
import { ANIM } from '../../sim/tune.ts';
import { J, HY, TP, TR, TY, HP, RH, RK, LH, LK, HW, RX, RY, RE, RZ, LX, LY, LE, LZ, OX, OZ, OW, GE, GX, GY, GZ, GP, GW, GO, GR, GL, GS, GB, SX, SZ, WL, ST, PR, PL, RA, LA, WR, sway } from './people.ts';
import { hung, type Beset } from './wings.ts';
import { IDLE, SHOVE, STRAIN } from './giant-data.ts';
import { club, clubs, shoulders as bearsClub } from './clubwork.ts';
import { REST } from './grappler-data.ts';
import { act, moment } from './folkPoses.ts';
import { crawls, flings } from './grapplePoses.ts';
import { alights, flips, giantLoads, giantPitches, giantSwats, lights, shelters, thrower } from './footPoses.ts';
import { tolls } from './necromancer.ts';
import { hauls } from './ropework.ts';
import { casts, springs, waits } from './knifework.ts';
import { roundTo, type Aim } from './horseArcher.ts';
import { levels, rocked, type Lance } from './lance.ts';
import { rides } from './griffinKnight.ts';
import type { Spear } from './griffinSpear.ts';
import { crouched, gives, between, driven, jolted, keepsLow, lowered, shoulders, stabs } from './pikework.ts';
import { biteAt, pointAt } from './sapwork.ts';
import { sapperMoves } from './sapperMoves.ts';
import { AIM, FETCH, KICK, LADE, LAY, LEVELLED, LOPE, RAISE, READY, WIND } from './crossbow-data.ts';
import { atCranks, cranked, laying, WINDING, wound } from './shooting.ts';
import { BRACE, HOLD, LEVEL, MARCH, PORT, STAND, THRUST } from './pike-data.ts';

import { depth, ENTER, FILLING, SAP } from '../../sim/sapping.ts';
import { bodyShape } from '../../sim/roster.ts';
import { palm } from '../../sim/irregulars.ts';

const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, mix = (a: number, b: number, t: number) => a + (b - a) * t;
const seg = (p: number, a: number, b: number) => { const x = clamp((p - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const grip = (x: number, y: number, z: number, pitch: number, yaw = 0, roll = 0, r = 1, l = 1) => { J[GX] = x; J[GY] = y; J[GZ] = z; J[GP] = pitch; J[GW] = yaw; J[GO] = roll; J[GR] = r; J[GL] = l; };

/** Rows of the pike drill: the joints, and then the pike itself and where on it the hands are. */
type Rows = readonly (readonly number[])[]; const HELD = [24, 25, 26, 27, 28, 47, 48]; // GX, GY, GZ, GP, GW, PR, PL of people.ts
function drill(rows: Rows, u: number, by = 1, body = by) {
  if (body) giantAct(rows, u, body); const x = clamp(u, 0, 1) * (rows.length - 1), i = Math.min(Math.floor(x), Math.max(0, rows.length - 2)), a = rows[i], b = rows[Math.min(i + 1, rows.length - 1)]; for (let n = 0; n < 7; n++) J[HELD[n]] = mix(J[HELD[n]], mix(a[19 + n], b[19 + n], x - i) / 100, by);
}
/** How the first rank really waits for a charge: a long low lunge, back straight, the butt in the ground behind the rear heel, the rear hand at the hip and the lead arm well along the shaft. */
const set = [58, -60, -8, -46, 50, -8, 131, -97, -52, -39, -160, 115, -68, 95, 12, -132, 134, 0, 0, -24, 47, 36, -50, -3, -4, 40], SET: Rows = [set, set];
/** Upright beside him while he stands, across the body, point high, on the move. The first rank sets the butt on the
 *  ground, the second levels the pike at the shoulder over the man in front. */
function pike(code: number, p: number, gait: number, amp: number, time: number, seed: number) {
  const rear = code === ANIM.roof; gives(0); J[PR] = -.36; J[PL] = .24;
  if (code !== ANIM.wall && !rear) {
    if (code === ANIM.strike) { // somebody is past the point: he shoves them off with the shaft held low across him, from the hips
      const wind = seg(p, .05, .36) * (1 - seg(p, .4, .53)), hit = seg(p, .4, .53) * (1 - seg(p, .66, .98));
      J[TP] = .16 - .1 * wind + .22 * hit; J[TY] = -.38 * wind + .3 * hit; J[LH] = -.45; J[LK] = .45; J[RH] = .25; J[RK] = .3; J[HP] = -.1; J[HY] = -.06; grip(-.02, .98 + .04 * wind + .06 * hit, .34 - .1 * wind + .2 * hit, -.34 - .1 * wind + .12 * hit, .95 - .15 * hit); return sway(-.1 * wind + .2 * hit);
    }
    if (code !== ANIM.move && code !== ANIM.shield && code !== ANIM.cower) return;
    const go = code === ANIM.move ? seg(amp, .1, .4) : 0, run = seg(amp, .94, 1), u = (time / 6 + seed) % 1; J[GR] = J[GL] = 1; J[GO] = 0;
    drill(STAND, u, 1, code === ANIM.cower ? 0 : 1 - go); drill(MARCH, 0, go, 0); drill(PORT, 0, go * run, 0);
    // he walks upright, see carriage(), with the shaft drawn in against his chest and his hip
    // every man has his own way of carrying it, higher or lower and more or less across; it dips as each boot comes down and swings with the shoulders, which go against the hips
    if (go) { const own = seed * 53 % 1 - .5, cross = seed * 29 % 1 - .5, step = Math.sin(gait), dip = Math.cos(gait * 2 + .9); J[GP] += go * (.34 * own + .15 * dip); J[GW] += go * (.4 * cross + .035 * step); J[GY] += go * (.07 * own - .022 * dip); J[GX] += go * .05 * cross; J[TY] += go * (.24 * step + .1 * cross); J[TR] += go * .06 * step; J[HW] -= go * .2 * step; J[TP] += go * .07 * run; J[GZ] -= go * .08; J[GP] += go * .05; J[GY] += go * .06; gives(go * .04 * Math.cos(gait * 2 - .3)); }
    return;
  }
  const u = p > .5 ? (p - .5) * 2 : 0, down = lowered() ? 1 : clamp(p / .48, 0, 1); J[HY] = 0; J[GR] = J[GL] = 1; J[GO] = 0;
  if (rear) {
    drill(LEVEL, down); shoulders(seg(down, .3, 1)); J[GP] += .008 * Math.sin(time * 1.3 + seed * 20); if (u) stabs(u, seed, true); driven(false, seg(u, 0, .25)); if (u || jolted()) keepsLow(true); return between();
  }
  drill(BRACE, Math.min(down, .5)); const low = seg(down, .3, 1); drill(SET, 0, low, low * crouched());
  // Set on the ground he cannot stab: the butt comes up to his hip, the point stays where it is, and the rear foot and the hips drive it straight out and back again.
  const w = time * .9 + seed * 20; J[HY] += .012 * Math.sin(2 * w); J[HW] += .16 * Math.sin(w); J[GP] += .008 * Math.sin(time * 1.6 + seed * 20); sway(.045 * Math.sin(w)); const by = seg(u, 0, .2) * (1 - seg(u, .84, 1));
  if (u) { drill(LEVEL, 1, 0, .55 * by); shoulders(by); J[GY] -= .16 * by; stabs(u, seed, false); }
  between(); driven(by < .5, seg(u, 0, .25)); if (u) keepsLow(false);
}
/** Rows of the crossbowman: the joints above the hips, and then the stock. */
const STOCK = [24, 25, 26, 27, 28, 29]; // GX, GY, GZ, GP, GW, GO
function bow(rows: Rows, u: number, by: number, body = by) {
  if (by <= 0) return; const x = clamp(u, 0, 1) * (rows.length - 1), i = Math.min(Math.floor(x), Math.max(0, rows.length - 2)), a = rows[i], b = rows[Math.min(i + 1, rows.length - 1)], at = (n: number) => mix(a[n], b[n], x - i) / 100;
  for (let n = 0; n < 13; n++) J[ROW[n]] = mix(J[ROW[n]], at(n), body); for (let n = 0; n < 6; n++) J[STOCK[n]] = mix(J[STOCK[n]], at(19 + n), by);
}
/** He stands side on, the left boot ahead. */
const sideOn = (by: number) => { for (const [i, v] of [[ST, -.95], [RH, .12], [RK, .12], [LH, -.2], [LK, .2]]) J[i] = mix(J[i], v, by); };
/** The cranks of his windlass: how far they are round, and how firmly his hands are on them. */
export const cranks = { turn: 0, held: 0 };
/** On one knee behind the standing shield, as he winds the string back with the bow's nose on the ground, and then lays the bolt across his thigh. */
function kneels(p: number, time: number, seed: number) {
  const lay = seg(p, WINDING[1] + .01, WINDING[2] + .03), breath = Math.sin(time * 1.9 + seed * 20); cranks.turn = cranked(p); cranks.held = atCranks(p);
  legsOf(); bow(WIND, (cranks.turn / (2 * Math.PI)) % 1, 1); bow(LADE, (p - WINDING[2]) / (1 - WINDING[2]), lay); const sinks = 1 - seg(p, .025, .075); J[GZ] += .15 * lay + .4 * sinks; J[GX] -= .06 * lay + .17 * sinks; // clear of his chest on the way down
  J[HP] += .5 * J[TP];
  J[GR] = J[GL] = 1; J[GS] = wound(p); J[SZ] = 1 - lay; J[OZ] = -.24; J[TP] += .015 * breath; J[GY] += .004 * breath * lay;
  J[GE] = .7 * Math.max(1 - seg(p, .02, .07), lay);
  // The hand goes to the case and with the bolt to the groove, as it does when he stands.
  const at = laying(p); J[GB] = seg(at, .834, .876) * (1 - seg(at, .89, .945)); J[SX] = seg(at, .909, .948) * (1 - seg(at, .958, .987));
}
/** The right knee on the ground and the left boot ahead. */
function legsOf() { J[RH] = -.785; J[RK] = 2.635; J[LH] = -1.75; J[LK] = 1.65; J[LA] = .1; J[RA] = .6; }
/** His own stand (stock and elbows a little further from his chest, so that they clear it when he breaks off loading), walk and run, aim, kick and loading. The spanning is in kneels(). */
function crossbow(code: number, p: number, amp: number, time: number, seed: number) {
  cranks.held = cranks.turn = 0; if (code === ANIM.wall || code === ANIM.shield) return kneels(code === ANIM.wall ? p : 1, time, seed);
  if (code === ANIM.move) {
    const go = seg(amp, .1, .4), run = seg(amp, .94, 1); J[GR] = J[GL] = 1; bow(READY, (time / 5.2 + seed) % 1, 1, 1 - go); J[GX] -= .03 * (1 - go); J[GE] = .5 * (1 - go); sideOn(1 - go); bow(LEVELLED, 0, go, 0); bow(LOPE, 0, go * run, 0); return;
  }
  if (code !== ANIM.shoot) return;
  const on = p < .7 ? 1 - seg(p, .57, .605) : seg(p, .815, .89); sideOn(on);
  if (p < .55) { bow(RAISE, p / .24, on); bow(AIM, (time / 4 + seed) % 1, seg(p, .2, .26)); } else if (p < .7) bow(KICK, .033 + (p - .55) / .11, on); else { bow(FETCH, (p - .83) / .07, on); bow(LAY, (p - .9) / .1, seg(p, .89, .91)); }
  // Cheek to the stock he breathes in, lets half of it out, and holds it while he shoots. The stock goes with him.
  const air = .06 * (seg(p, .37, .45) * (1 - seg(p, .55, .58)) - seg(p, .25, .32) * (1 - seg(p, .33, .41))); J[TP] += air * Math.cos(J[TY]); J[TR] += air * Math.sin(J[TY]); J[GZ] += .4 * air; J[GP] += .6 * air;
  // From the hip to the cheek, and out of the case again, the stock goes round the chest and not through it.
  const wide = seg(p, -.02, .01) * (1 - seg(p, .12, .22)), bolt = seg(p, .825, .85) * (1 - seg(p, .96, 1)); J[GX] -= .2 * wide + .06 * bolt; J[TY] += .3 * wide;
  // The clip's man hardly feels it. This one is thrown back, or nobody would see from the wall that he has shot.
  const kick = seg(p, .55, .564) * (1 - seg(p, .575, .62)); J[TP] -= .26 * kick * Math.cos(J[TY]); J[TR] -= .26 * kick * Math.sin(J[TY]); J[GZ] -= .11 * kick; J[GP] -= .13 * kick; J[HP] -= .1 * kick;
}
/** Where the right and the left hand of the man with the pick are on it. Digging, the left one slides up to the head to lift it and back to the right one as it comes down. */
export const PICK_HAFT: [number, number] = [-.24, .16];
/** The haft and the way the point goes as it bites, seen from him: x to his left. All the blow is one turn from there back about one axis. */
const HAFT = [-.35, .45, .82], WAY = [.5, -.645, .573];
function arcs(turn: number) {
  const c = Math.cos(turn), s = Math.sin(turn), [x, y, z] = HAFT.map((v, i) => v * c - WAY[i] * s), [a, b, d] = HAFT.map((v, i) => WAY[i] * c + v * s), pitch = J[GP] = -Math.asin(clamp(y, -1, 1)), yaw = J[GW] = Math.atan2(x, z);
  J[GO] = Math.atan2(a * Math.cos(yaw) - d * Math.sin(yaw), -(a * Math.sin(yaw) * Math.sin(pitch) + b * Math.cos(pitch) + d * Math.cos(yaw) * Math.sin(pitch)));
}
const legs = (rh: number, rk: number, lh: number, lk: number) => { J[RH] = rh; J[RK] = rk; J[LH] = lh; J[LK] = lk; }, arm = (right: boolean, fwd: number, elbow: number, out: number) => { if (right) { J[RX] = -fwd; J[RE] = -elbow; J[RZ] = -out; } else { J[LX] = -fwd; J[LE] = -elbow; J[LZ] = out; } };
/** Legs for those who walk in a pose of their own. */
const pace = (gait: number, amp: number, long: number, bend: number) => { const s = Math.sin(gait) * amp, c = Math.cos(gait) * amp; legs(-bend * .55 - long * s, bend + .75 * Math.max(0, c) * long * 1.6, -bend * .55 + long * s, bend + .75 * Math.max(0, -c) * long * 1.6); };

/** Metres of the world to the measure of a sapper of 1.74 m. */
const BUILD = bodyShape('sapper'), TALL = 1.74 / 2 / (BUILD.r + BUILD.hh);
/** The free left hand on a spot, seen from his boots: shoulder and elbow worked out from how the trunk is held. */
function leftTo(x: number, y: number, z: number) {
  const c = Math.cos(J[TP]), s = Math.sin(J[TP]), up = y - .84 - J[HY], dy = up * c + z * s - .48, dz = z * c - up * s, dx = x - .178, L = clamp(Math.hypot(dx, dy, dz), .16, .52), e = Math.acos(clamp((L * L - .27 ** 2 - .255 ** 2) / (2 * .27 * .255), -1, 1)), a = .27 + .255 * Math.cos(e), b = .255 * Math.sin(e);
  J[LZ] = Math.asin(clamp(dx / L, -.9, .9)); J[LX] = Math.atan2(dz, dy) - Math.atan2(b, -a * Math.cos(J[LZ])); if (J[LX] > 2.2 /* a hand behind him is behind him, not over his head */) J[LX] -= 2 * Math.PI; if (J[LX] < 2.2 - 2 * Math.PI) J[LX] += 2 * Math.PI; J[LE] = -e; J[LY] = 0;
}
/** The pose trails its goal by this many ticks (see `follow` in people.ts): hands that hold on to the rim have to be told where it will be by then. */
const TRAILS = 2.3;
/** Down the hole (sapping.ts says how far in he is). A hand of his has hold of the rim all the way until he lets himself drop. */
function entering(p: number) {
  const back = () => { PICK_HAFT[1] = .1; grip(-.4, .98 + J[HY], .12, 1.42, 0, 0, 1, 0); };
  if (p > .975) { const q = (p - .976) / .023, start = Math.sin(Math.PI * seg(q, 0, .45)) /* he starts back from it, then hunches under the arm */; arm(false, 2.1, 1.7 - .3 * start, .25 + .4 * start); J[TP] = .5 - .8 * start; J[HP] = .25 - .35 * start; J[TY] = .35; J[HY] = -.12 * seg(q, .2, .6); legs(-.45 * start, .5 * start + .25 * seg(q, .2, .6), .35 * start, .3 * start + .25 * seg(q, .2, .6)); return back(); } // out again: low, turned from the heat, a forearm over his eyes
  const first = p > .5, t = (p - (first ? .52 : .02)) / .44 * (first ? SAP.down : ENTER.gone), ground = depth(t + TRAILS, first) * TALL;
  if (first) { // he comes up out of his last stroke, takes the pick upright against his shoulder, leans on the rim with the free hand and climbs down: one foot finds a hold and takes his weight, then the other, and he drops from there
    const tuck = seg(t, 0, ENTER.tuck), step = (from: number) => Math.sin(Math.PI * clamp((t - from) / 17, 0, 1)), one = step(ENTER.one - 3), two = step(ENTER.two - 3), drop = seg(t, ENTER.duck, ENTER.duck + 9), bent = 1 - tuck, leans = seg(t, 6, 18);
    J[TP] = 1.05 * bent + .42 * leans - .3 * drop; J[HP] = .2 * bent + .25 * leans - .1 * (one + two) + .3 * drop; J[TR] = .16 * one - .16 * two; J[TY] = .14 * leans * (1 - drop); J[HY] = -.42 * bent - .05 * leans - .05 * (one + two) - .12 * drop;
    legs(.4 * bent - .15 * leans - .75 * one, 1.1 * bent + .3 * leans + .8 * one + .3 * drop, -1.05 * bent - .1 * leans - .75 * two, 1.3 * bent + .3 * leans + .8 * two + .3 * drop);
    PICK_HAFT[0] = .3 * tuck; PICK_HAFT[1] = .22; leftTo(mix(.3, .46, leans), mix(1, ground + .09 * TALL, leans) - .3 * drop, mix(.42, .46, leans) - .16 * drop);
    return grip(mix(-.3, -.27, tuck), mix(.22, .72 + J[HY] * .6, tuck), mix(.52, .3, tuck), mix(.9, -1.5, tuck), 0, 0, 1, 1 - seg(t, 1, 7));
  }
  // the second: sits on the lip with his shins in the hole, lets the pick down before him hand under hand and drops it to his mate, plants a hand either side of him, lifts himself off and goes
  const sit = seg(t, 1, ENTER.seat - 2), other = seg(t, 4, ENTER.seat + 2), lowers = seg(t, 10, 30), lets = Math.max(0, t - 31), plants = seg(t, 32, 42), right = seg(t, 38, 47), off = seg(t, ENTER.slip - 5, ENTER.slip + 3), slid = seg(t, ENTER.slip, ENTER.slip + 12), sinks = seg(t, ENTER.slip + 10, ENTER.drop), drop = seg(t, ENTER.slip, ENTER.slip + 14) /* his legs under him */;
  J[HY] = -.36 * sit + .34 * drop; J[TP] = .12 * sit + .4 * lowers * (1 - plants) + .22 * off * (1 - drop) + .18 * sinks; J[HP] = -.22 + .3 * lowers * (1 - plants) /* he looks where he is going, which also keeps the lamp on its helmet under the flame */;
  legs(mix(-1.45 * sit - .5 * Math.sin(Math.PI * sit), -.25, drop), mix(1.25 * sit + .5 * Math.sin(Math.PI * sit), .4, drop), mix(-1.4 * other - .5 * Math.sin(Math.PI * other), -.6, drop), mix(1.3 * other + .5 * Math.sin(Math.PI * other), .9, drop));
  const lip = ground + .1 * TALL, tucks = seg(t, ENTER.drop, ENTER.drop + 7), behind = mix(-.02, -.3, slid); // off the lip he brings his arms in before him, or they would be wrenched up behind his back
  const hy = mix(mix(mix(1.02, ground + .3, lowers), lip, right), .92, tucks), hz = mix(mix(mix(.34, .44, lowers), behind, right), .34, tucks), hx = mix(mix(-.06, -.34, right), -.2, tucks), fallen = (ticks: number) => Math.min(2.4, .5 * 9.8 * (Math.max(0, ticks) / 60) ** 2 * TALL), low = fallen(lets);
  PICK_HAFT[0] = mix(-.22, -.02, lowers); PICK_HAFT[1] = PICK_HAFT[0] + mix(.38, .16, lowers); const at = hy + PICK_HAFT[0]; if (lets > 0) PICK_HAFT[0] -= low; // it drops out of his hands, which stay where they were
  if (lets > 0) leftTo(mix(mix(.06, .34, plants), .2, tucks), mix(mix(hy - .1, lip, plants), .92, tucks), mix(mix(.44, behind, plants), .34, tucks)); J[LA] = J[RA] = 0;
  grip(hx, at - low, hz, mix(-.6, Math.PI / 2, seg(t, 0, 16)), 0, 0, 1, lets > 0 ? 0 : 1);
}

function hews(p: number) {
  // Feet wide, he takes the pick back past his right shoulder with a turn of the hips, and it comes round and down across him in one slanting arc: hips, then shoulders, then hands.
  // The point bites into the notch at his belt, springs back a little and sits; he works the haft up and down and wrenches it free with his back.
  const up = seg(p, .02, .34) * (1 - seg(p, .42, .54)), hips = seg(p, .37, .5), in1 = seg(p, .42, .54), stuck = in1 * (1 - seg(p, .82, .94)), n = Math.max(0, p - .56), spring = Math.exp(-n * 26) * Math.sin(n * 75) * (n > 0 ? 1 : 0), rock = stuck * seg(p, .6, .65) * (1 - seg(p, .75, .79)) * Math.sin((p - .6) * 66), tug = seg(p, .77, .83) * (1 - seg(p, .88, .99)), back = seg(p, .86, 1);
  PICK_HAFT[1] = .16 + .3 * up - .19 * in1 * (1 - back) + .1 * tug; const drive = hips * (1 - seg(p, .8, .94));
  J[TP] = .14 - .2 * up + .3 * stuck - .34 * tug - .07 * rock; J[TY] = -.95 * up + .5 * stuck - .25 * tug + .05 * spring; J[TR] = .2 * up - .2 * stuck + .08 * rock; J[HP] = .06 * up - .1 * stuck + .1 * tug; J[HW] = .75 * up - .35 * stuck;
  J[RH] = .3 + .12 * drive; J[RK] = .35 + .3 * up + .3 * drive; J[LH] = -.6 - .22 * drive; J[LK] = .55 + .4 * drive;
  // The post is cut low, so he goes down into it over a bent lead knee, and half way up again for the next blow.
  const low = act.low / .66, down = low * (.5 + .5 * stuck);
  J[LH] -= .4 * down; J[LK] += .6 * down; J[RH] -= .12 * down; J[RK] += .4 * down; J[TP] += .5 * down; J[HP] -= .1 * down;
  const lean = .19 * drive - .17 * up - .16 * tug - .035 * rock, turn = 1.6 * up + .35 * (1 - stuck) * (1 - up) + .13 * spring + .07 * rock + .2 * tug, far = pointAt();
  arcs(turn); const w = Math.max(stuck, 0); J[GX] = mix(-.02 - .2 * up, .05, w); J[GY] = mix(1.02 + .22 * up, biteAt() - .14 - .15 * low, w) + .05 * tug - .05 * rock; J[GZ] = mix(.32 - .22 * up, far - .925 - .12 * low, w) - .1 * tug + .045 * rock; J[GP] += .6 * low * w; J[GR] = J[GL] = 1;
  J[LA] = -J[LH] - J[LK]; J[RA] = -mix(.6, 1, up) * (J[RH] + J[RK]); // the lead boot flat; the rear heel goes down as he loads it, and he drives off the ball of that foot
  sway(lean);
}
// moment of the blow (see FILLING in sapping.ts, it lands at .7, and the eased arm is there by .75), right arm forward, elbow, trunk forward, to the right, head, wrist
const DRIVE = [[0, -.02, 1.3, .32, .12, .3, 1.15], [.12, 1.1, 1.2, .46, .06, .3, .5], [.4, 2.2, 1.0, .16, -.12, .36, .1], [.58, 2.45, 1.05, .1, -.14, .38, 0], [.67, 1.55, .7, .3, 0, .34, .4] /* half way down, the arm long */, [.75, -.15, 1.3, .35, .13, .3, 1.15] /* on the stone, with the chips */, [.83, .25, 1.3, .3, .1, .3, .85] /* it jumps off */, [.92, -.02, 1.3, .32, .12, .3, 1.15], [1, -.02, 1.3, .32, .12, .3, 1.15]] as const;
/** A mason drives a stone home: down on one knee, the free hand on the work, the hammer from over his head on to the top of it, where it stays a moment. */
/** The joints in the order of a row of a clip (BODY in folkPoses.ts). */
const CLIPROW = [1, 3, 2, 4, 23, 5, 8, 6, 7, 9, 12, 10, 11, 13, 14, 15, 16, 43, 44, 46];
/** The first quarter of `part` is the wiping of his brow once it is done, the second, backward, how far he is from kneeling toward stooped over a stone, the second half the blow. */
function drivesHome(part: number) {
  if (part >= .5) { hammers((part - .5) / .499); if (act.cue === '' && act.at >= FILLING.set + FILLING.blow) { const by = seg((part - .5) * 2, .3, .75); J[TP] += .08 * by; J[HY] -= .04 * by; } /* the stone is lower for the second blow */ return; }
  if (part >= .25 && act.cue !== 'stone') return stands((part - .25) * 4);
  hammers(0);
  if (part >= .25) { const q = seg((.5 - part) * 4, 0, 1), m = moment('mason.Stone_Lift', .2475) /* where folkCues.ts holds him before he takes it */; if (q > 0) CLIPROW.forEach((j, c) => J[j] = mix(J[j], m[c], q)); const to = Math.sin(Math.PI * q) ** .6; /* his hand goes by his belt, where the hammer hangs: see stowedAt */ J[RX] = mix(J[RX], .35, to); J[RE] = mix(J[RE], -1.15, to); J[RZ] = mix(J[RZ], -.3, to); J[RY] *= 1 - to; return; }
  const u = part * 4, w = seg(u, .1, .35) * (1 - seg(u, .72, .95)), drag = Math.sin(seg(u, .35, .72) * Math.PI * 3) * w;
  J[TP] -= .3 * w; J[HP] -= .22 * w; J[TY] += .08 * drag; J[TP] += .035 * Math.sin(u * 19) * w /* blowing hard */; J[WR] += .22 * w /* the hammer's head let down to rest on the stone */; arm(false, mix(-J[LX], 1.9, w), mix(-J[LE], 2.35, w) + .12 * drag, mix(J[LZ], -.12, w) + .2 * drag);
}
function hammers(p: number) {
  const k = (i: number) => keys(DRIVE, p, i); J[TP] = k(3); J[TY] = k(4); J[HP] = k(5) - .2; J[TR] = 0; J[HW] = 0; J[HY] = -.3; J[ST] = -.07; J[WR] = k(6);
  legs(-.05, 1.89, -1.55, 1.55); arm(true, k(1), k(2), .12 + .3 * seg(k(1), 1.2, 2.6)); onKnee();
}
/** The left palm on the left knee, wherever that is. */
function onKnee() { leftTo(.13, .85 + J[HY] - .41 * Math.cos(J[LH]) + .1, -.41 * Math.sin(J[LH]) - .02); }
/** Hip and knee for a boot flat on the ground, so far ahead of the hip, and lifted so much. */
function stepAt(z: number, lift = 0): [number, number] {
  const h = .74 + J[HY] - lift, d = clamp(Math.hypot(z, h), .2, .74); return [-Math.atan2(z, h) - Math.acos((.41 ** 2 + d * d - .333 ** 2) / (2 * .41 * d)), Math.PI - Math.acos((.41 ** 2 + .333 ** 2 - d * d) / (2 * .41 * .333))];
}
/** Up off his knee: he leans out over the boot before him, a hand on that knee, gets the other boot under him, pushes himself up, and only then draws the front boot back and stands. */
function stands(q: number) {
  hammers(0); const lean = seg(q, 0, .24) * (1 - seg(q, .42, .85)), under = seg(q, .14, .36), back = seg(q, .6, .86), straight = seg(q, .4, .9), hangs = seg(q, .55, .85), rh = J[RH], rk = J[RK];
  J[HY] = -.3 + .19 * seg(q, .24, .62) + .1 * seg(q, .64, .94); J[ST] *= 1 - straight; J[TP] = mix(J[TP], .04, straight) + .42 * lean; J[TY] *= 1 - straight; J[HP] = mix(J[HP], 0, straight) - .25 * lean;
  const [lh, lk] = stepAt(mix(.4, .06, back), .06 * Math.sin(Math.PI * back)), [h, k] = stepAt(-.12, .05 * Math.sin(Math.PI * under)); legs(mix(rh, h, under), mix(rk, k, under), lh, lk); J[LA] = -lh - lk; J[RA] = -(h + k) * under + .25 * under * (1 - straight);
  onKnee(); arm(false, mix(-J[LX], .02, hangs), mix(-J[LE], .22, hangs), mix(J[LZ], .1, hangs)); arm(true, mix(-J[RX], .05, straight), mix(-J[RE], .35, straight), .12); J[WR] *= 1 - straight;
}
/** His digging, his going in, his cheering and his swing at a post. The rest is in sapperMoves.ts. */
function sapper(code: number, p: number, gait: number, amp: number, time: number, seed: number) {
  PICK_HAFT[0] = -.24; PICK_HAFT[1] = .16; if (code === ANIM.move) grip(-.05, 1.1, .3, -.72, .7);
  else if (code === ANIM.repair) entering(p);
  else if (code === ANIM.work && p >= .5) entering((p - .5) * 2);
  else if (code === ANIM.work) { p *= 4; // digging, which has the first quarter of poseT: both hands over his head and straight down between his feet, a heave to loosen it, and the earth goes back past his hip
    // no two strokes alike: how high he takes it, how deep it goes and which way he leans follow from when the stroke began
    const from = time - p * SAP.stroke / 60, vary = Math.sin(from * 2.3 + seed * 11), other = Math.sin(from * 3.7 + seed * 5);
    const up = seg(p, .06 + .03 * vary, .35) * (1 - seg(p, .38, .49)), low = seg(p, .38, .49) * (1 - seg(p, .84, 1)), heave = seg(p, .66, .76) * (1 - seg(p, .8, .9)), jar = Math.exp(-Math.max(0, p - .5) * 30) * (p > .5 ? 1 : 0), high = up * (1 + .12 * vary);
    PICK_HAFT[0] = 0 /* at the butt the right arm folds away behind his back */; PICK_HAFT[1] = .22 + .16 * up; J[TP] = .22 - .3 * high + .9 * low - .3 * heave + .07 * jar; J[HP] = .12 * up + .2 * low - .1 * heave; J[TY] = .16 * high + (.22 + .1 * other) * heave + .08 * other * low; J[HY] = -.05 - .4 * low + .1 * heave - .03 * jar;
    legs(.3 + .1 * low, .35 + .75 * low - .15 * heave, -.5 - .55 * low, .5 + .8 * low); J[LA] = -J[LH] - J[LK]; J[RA] = -.8 * (J[RH] + J[RK]);
    grip(-.3 + .05 * other * low, 1.02 + .5 * high - (.8 + .05 * vary) * low + .12 * heave, .36 - .03 * up + .2 * low - .06 * heave, -.25 - 1.2 * high + 1.15 * low - .5 * heave, .12 * (1 - low) + .1 * other * low);
  }
  else if (code === ANIM.capture) { // the wall is down: he punches the air, drawing the fist down to his shoulder and driving it up again, knees and all
    const up = seg(p, .1, .42) * (1 - seg(p, .62, .95)); arm(false, 1.5 + 1.35 * up, 2 - 1.8 * up, .5); arm(true, 1.2 + .9 * up, 1.7 - 1.1 * up, .45); J[TP] = .12 - .26 * up; J[HP] = .05 - .25 * up; J[TY] = .25 * up - .1; J[HY] = -.14 * (1 - up); legs(-.35 * (1 - up), .55 * (1 - up) + .1, -.2 * (1 - up), .45 * (1 - up) + .1);
  }
  else if (code === ANIM.strike) hews(p);
  J[PR] = PICK_HAFT[0]; J[PL] = PICK_HAFT[1]; sapperMoves(code, p, gait, amp, time, seed);
}
/** Running she drives with her arms, bent at the elbow, each against the leg of its side: what everybody's arms do, only much more of it. The shoulders go round with them, the face does not. */
function drives(by: number) { for (const [x, e, z] of [[RX, RE, -.12], [LX, LE, .12]]) { const s = J[x] + .07; J[x] += (3.1 * s - .06) * by; J[e] += (-.25 + .9 * s) * by; J[x === RX ? RZ : LZ] = mix(J[x === RX ? RZ : LZ], z, by); } const turn = .2 * (J[LX] - J[RX]) * by; J[TY] += turn; J[HW] -= .8 * turn; }
function grappler(code: number, p: number, gait: number, amp: number, time: number, seed: number) {
  const br = Math.sin(time * 1.5 + seed * 20);
  if (code === ANIM.move) { drives(seg(amp, .5, .9)); giantAct(REST, (time / 4 + seed) % 1, 1 - seg(amp, .1, .4)); const low = thrower.low ?? 0; if (low) { J[TP] += .45 * low; J[HP] -= .3 * low; J[HY] -= .11 * low; J[RH] -= .3 * low; J[LH] -= .55 * low; J[RK] += .85 * low; J[LK] += .85 * low; J[RA] -= .4 * low; J[LA] -= .4 * low; } return p > .9 ? waits(1, time, 1) /* only just up over the edge, and still low */ : waits(1 - seg(amp, .1, .4), time); }
  if (code === ANIM.leap) { J.fill(0); if (p >= .5) alights(p * 2 - 1); else { flips(p * 2); springs(1 - seg(p, .01, .07), time); } return; } // lets go of the wall, over backwards, and down into a crouch
  if (code === ANIM.wall) {
    J.fill(0); if (!thrower.up) return crawls(gait, amp, time, seed);
    pace(gait, amp, .42, 1.15); J[TP] = .82 + .012 * br; J[HP] = -.62; J[TY] = .12 * Math.sin(gait) * amp; J[TR] = .05 * Math.cos(gait) * amp; const s = .3 * Math.sin(gait) * amp; arm(true, .95 + s, .85, .16); arm(false, .95 - s, .85, .16); return waits(1 - seg(amp, .1, .4), time, 1);
  }
  if (code === ANIM.roof) { J.fill(0); return flings(p); }
  if (code === ANIM.work) {
    J.fill(0);
    if (p > .994) { legs(-.75, 1.05, -.45, .95); J[TP] = .3; J[HP] = .15; arm(true, 1.1, .7, .75); arm(false, 1.3, .6, .85); return; } // off the wall: knees up for the landing, arms out
    return hauls(thrower.rise !== undefined ? thrower.rise / .96 : 1.51 * (p >= .8 ? 1 - Math.min(1, (p - .8) / .099) : 1) + (p < .8 ? 1.68 * (1 - p / .78) : 0), p < .8 ? 0 : clamp((p - .9) / .09, 0, 1));
  }
  if (code === ANIM.crank) return casts(p);
}
function goblin(code: number, p: number, gait: number, amp: number, time: number, seed: number) {
  if (code === ANIM.wall) { // lights the fuse; the dive after it is in folkPoses.ts
    J.fill(0); return lights(p);
  }
}
// TP, TY, TR, HP, HW, RX, RY, RZ, RE, LX, LY, LZ, LE, RH, RK, LH, LK, OX, OZ of people.ts. Written out: that file loads this one first.
const ROW = [1, 3, 2, 4, 23, 5, 8, 6, 7, 9, 12, 10, 11, 13, 14, 15, 16, 43, 44];
/** Lays a recorded act of the giant over the pose, at u from 0 to 1. */
export function giantAct(rows: readonly (readonly number[])[], u: number, by = 1) {
  const x = clamp(u, 0, 1) * (rows.length - 1.001), i = Math.floor(x), f = x - i; for (let n = 0; n < ROW.length; n++) J[ROW[n]] = mix(J[ROW[n]], mix(rows[i][n], rows[i + 1][n], f) / 100, by);
}
// The hands stay on the yoke. Sink back as the beam winds up, then drive
// through the legs on the downstroke. Preserve the stride while rolling.
export function heaveRam(type: string, wind: number, hit: number, amp: number, time: number, seed: number) {
  const giant = type === 'siegeGiant', brace = 1 - seg(amp, .04, .36);
  const rock = Math.sin(time * (giant ? 3 : 4.8) + seed * 7);
  const dip = wind * (giant ? .12 : .16) + hit * .055;
  J[TP] = (giant ? .87 : .47) - wind * .17 + hit * .11 + .026 * rock;
  J[HP] = -.38 * J[TP];
  J[HY] = mix(J[HY], -.07 - dip, brace);
  J[OZ] = (giant ? .06 : .1) - dip + .055 * hit;
  J[TR] = rock * (giant ? .025 : .07);
  J[TY] = (giant ? 1 : -1) * (.07 + .12 * wind);
  J[RH] = mix(J[RH], -.65 - dip * 2, brace);
  J[RK] = mix(J[RK], .82 + dip * 2, brace);
  J[LH] = mix(J[LH], .13 - dip, brace);
  J[LK] = mix(J[LK], .35 + dip * 3, brace);
}
/** Walking he lets his arms hang from the shoulders, heavy, and swing against the legs. The hands come after. */
function hangs(gait: number, by: number) {
  for (const right of [true, false]) { const s = (right ? 1 : -1) * Math.cos(gait), late = (right ? 1 : -1) * Math.cos(gait - 1.1); J[right ? RX : LX] = mix(J[right ? RX : LX], -.04 + .66 * s, by); J[right ? RE : LE] = mix(J[right ? RE : LE], -.25 + .22 * late, by); J[right ? RY : LY] = mix(J[right ? RY : LY], 0, by); J[right ? RZ : LZ] = mix(J[right ? RZ : LZ], right ? -.23 : .23, by); }
}
/** While a stone is in his hands they are where irregulars.ts has the stone, in his own measure. The rest of him is recorded. */
function giant(code: number, p: number, gait: number, amp: number, time: number, seed: number) {
  if (clubs(code, p)) return;
  if (code === ANIM.cower) { shelters(clamp(p * 2, 0, 1), time + seed * 9); if (club.on) bearsClub(0, 0, time); return; }
  if (code === ANIM.push) { // bent low behind the stone siege tower, a hand on its corner post and one on the grate: he heaves at it, and once it rolls his legs drive it on
    J[HY] = 0; giantAct(STRAIN, (time / 3.2 + seed) % 1); const u = gait / (2 * Math.PI); return giantAct(SHOVE, u - Math.floor(u), seg(amp, .04, .3));
  }
  const K = 2.36, lifting = code === ANIM.wall, hurling = code === ANIM.roof, blow = code === ANIM.strike, bears = code === ANIM.move && p > .7; if (code === ANIM.shield) return giantPitches(p, palm(p).map(x => x / K)); if (!lifting && !hurling && !blow && code !== ANIM.work && code !== ANIM.move) return;
  J[HY] = 0; giantAct(IDLE, (time / 4 + seed) % 1, 1 - seg(amp, 0, .4)); if (code === ANIM.move) { hangs(gait + .5, seg(amp, 0, .4)); if (club.on) bearsClub(gait, amp, time); if (bears) { J[TP] -= .2; grip(-J[OX], 2.35 / K, .9 / K - J[OZ], 0); } return; }
  if (blow) return giantSwats(p);
  const u = hurling ? p : 0, at = lifting ? p : 1; giantLoads(hurling || lifting ? p : 1, hurling, time + seed * 9, +!(hurling || lifting));
  const lap = seg(at, .3, .6), chest = seg(at, .62, .92), up = seg(u, 0, .42), out = seg(u, .42, .55), hold = lifting ? seg(p, .1, .26) : 1 - clamp((u - .59) / .08, 0, 1), after = clamp((u - .54) / .1, 0, 1), under = .09 * seg(u, .2, .42); // the palms are behind and under it as it goes, and go out after it
  grip(-J[OX], (mix(mix(.42, 1.15, lap), 2.35, chest) + 2.15 * up - .3 * out) / K - under - .45 * after ** 3, (1.05 + .1 * (1 - lap) - .15 * chest - .75 * up * (1 - out) + .55 * out) / K - under + .55 * after - J[OZ], 0, 0, 0, hold, hold);
}
/** Hung up by the shoulders: one hand has hold of the leg above it and the other claws at it, the knees are drawn up, one more than the other, and now one leg and now the other kicks out; they writhe from side to side, and the head goes from the ground to what has them. */
function dangle(time: number, seed: number) {
  const u = time * .72 + seed * 7, turn = Math.floor(u), f = u - turn, kick = .8 * Math.sin(Math.PI * clamp(f / .42, 0, 1)) ** 2, left = turn % 2 === 0, a = time * 2.9 + seed * 20, sw = Math.sin(a), late = Math.sin(a - .7), later = Math.sin(a - 1.5); J.fill(0);
  const more = .5 + .5 * Math.sin(u * 1.7), r = left ? 0 : kick * 1.4, l = left ? kick * 1.4 : 0, n = 1 + .3 * hung.knees * (1 - kick);
  legs(mix(-(.7 + .55 * more) * n + .12 * late, .3, r), mix((1.35 + .35 * more) * n - .15 * later, .12, r), mix(-(1.2 - .6 * more) * n + .1 * later, .25, l), mix((1.7 - .4 * more) * n - .15 * late, .15, l));
  J[TP] = .16 + .1 * sw - .22 * kick; J[TR] = .05 * late; J[TY] = .1 * Math.sin(u * 2.3) + (left ? .08 : -.08) * kick; /* the claws have the shoulders, they cannot turn far */ J[HP] = mix(.45, -.5, seg(Math.sin(u * 2.1), -.3, .3)); J[HW] = .35 * later;
  arm(true, 2.5 + .12 * later, 1.7 + .25 * kick, .42); arm(false, .35 + .45 * Math.sin(u * 2.3 + 1), .5 + .3 * later, .3 + .15 * late); J[WL] = 1.25 + .2 * later; // the bow hangs down from slack fingers
}
/** A wyvern lands beside him: he throws his weight back from it onto one leg, the other foot stays where it was, his head whips round to it and the near arm comes up in front of him. Hands that are shooting or striking stay at it. */
function recoils(b: Beset, code: number, rides: boolean) {
  const by = b.by, busy = code === ANIM.shoot || code === ANIM.strike, k = (i: number, v: number) => { J[i] += (v - J[i]) * by; }, low = rides ? 0 : .13 * by, left = b.side > 0; J[HY] -= low; J[RK] += 3 * low; J[LK] += 3 * low; J[RH] -= 1.35 * low; J[LH] -= 1.35 * low;
  J[TP] -= .42 * b.front * by; J[TR] -= .34 * b.side * by; k(HP, .05); k(HW, clamp(Math.atan2(b.side, b.front), -1.1, 1.1)); if (busy) return;
  if (left) { J[GL] *= 1 - by; k(LX, -1.45); k(LE, -1.2); k(LZ, .5); k(RZ, -.55); } else { J[GR] *= 1 - by; k(RX, -1.45); k(RE, -1.2); k(RZ, -.5); k(LZ, .55); }
}
/** Something big comes down on him: he looks up at it, sinks away from it and throws an arm over his head. */
function cringes(b: Beset, rides: boolean) {
  const by = b.by, k = (i: number, v: number) => { J[i] += (v - J[i]) * by; }, c = rides ? 0 : b.close ?? 0, low = rides ? 0 : .2 * by + .1 * c; J[HY] -= low; J[RK] += 3 * low; J[LK] += 3 * low; J[RH] -= 1.35 * low; J[LH] -= 1.35 * low; k(TP, -.12 * b.front); k(TR, -.2 * b.side); k(HP, -.55 + .25 * c); k(HW, clamp(b.side, -1, 1) * .9); J[TP] += .26 * c; J[TY] += .3 * c; /* and as the claws come, he shrinks under them */
  J[GR] *= 1 - by; J[GL] *= 1 - by; k(RX, -2.35); k(RE, -1.15); k(RZ, -.1); k(LX, -.5); k(LE, -1.1); k(LZ, .35);
}
/** Bats in his face: he sinks, turns the face away from them, holds a forearm over his eyes and beats at them over his head with the other hand. Whoever is aiming keeps the hands at it. */
export function ducks(b: Beset, code: number, time: number, seed: number, rides = false) {
  if (b.lands) return recoils(b, code, rides); if (b.over) return cringes(b, rides);
  const aims = code === ANIM.shoot, by = b.by * (aims ? .45 : 1), a = time * 7.5 + seed * 20, s = Math.sin(a), k = (i: number, v: number) => { J[i] += (v - J[i]) * by; }, low = rides ? 0 : by * (.08 + .13 * by + .05 * Math.sin(a * .31)); /* the horse carries him: he keeps his seat, and his bow on the mark */ if (rides && aims) { k(HP, .3); return; }
  J[HY] -= low; J[RK] += 3 * low; J[LK] += 3 * low; J[RH] -= 1.35 * low; J[LH] -= 1.35 * low; if (!aims) J[TP] *= 1 - .8 * by; /* he fights what is over him, not the floor */ J[TP] += (.08 + .1 * b.front) * by; J[TR] += (.13 * b.side + .17 * Math.sin(time * 2.7 + seed * 12)) * by; k(HP, aims ? .3 : -.08); k(HW, -.75 * clamp(b.side * 2.5, -1, 1) + .15 * s); if (aims) return; J[TY] -= .42 * clamp(b.side * 2, -1, 1) * by; /* and the shoulders go round with it */
  J[GL] *= 1 - by; if (b.bow) { /* the bow drawn in upright against his own shoulder, clear of whoever stands beside him */ const u = seg(b.by, .05, .3), K = (i: number, v: number) => { J[i] += (v - J[i]) * u; }; K(LX, -.08 * s); K(LE, -1.8); K(LZ, .2); K(LY, -.6); K(WL, 0); } else { k(LX, -1.5 - .12 * s); k(LE, -1.95); k(LZ, -.3); k(LY, -.5); }
  J[GR] *= 1 - by; k(RX, -2 - .6 * s); k(RE, -.95 - .55 * Math.cos(a)); k(RZ, -.3 - .4 * Math.sin(a * .53));
}
export function special(type: string, code: number, p: number, gait: number, amp: number, time: number, seed: number) {
  if (code === ANIM.cower && p > .8) return dangle(time, seed);
  if (type === 'pikeman') pike(code, p, gait, amp, time, seed); else if (type === 'crossbow') crossbow(code, p, amp, time, seed); else if (type === 'sapper') sapper(code, p, gait, amp, time, seed); else if (type === 'stealthGrappler') grappler(code, p, gait, amp, time, seed);
  else if (type === 'mason') { if (code === ANIM.work) drivesHome(p); } else if (type === 'powderGoblin') goblin(code, p, gait, amp, time, seed); else if (type === 'siegeGiant') giant(code, p, gait, amp, time, seed); else if (type === 'necromancer') { if (code !== ANIM.down) tolls(code, p, gait, amp, time, seed); } else if (type === 'reliefCavalry') onFoot(code, p);
}
/** Reads a row of [moment, values…] at `p`, easing from one to the next. */
const keys = (rows: readonly (readonly number[])[], p: number, i: number) => { let k = 0; while (k < rows.length - 2 && p > rows[k + 1][0]) k++; return mix(rows[k][i], rows[k + 1][i], seg(p, rows[k][0], rows[k + 1][0])); };
// Read off the animated knight: how far the lance points above level while it is lowered, and the two cuts. The blow lands at .55.
const LOWER = [1, .9, .74, .7, .54, .29, .25, .13, -.1, -.13, 0], FAST = LOWER.length - 1;
/** moment, right arm forward, elbow, out; trunk forward, trunk to the right */
const SLASH = [[0, .5, .95, .3, .22, 0], [.32, 2.55, 1.05, .5, .02, -.08], [.42, 2.7, .9, .55, .05, -.06], [.55, .8, .12, .85, .46, .24], [.68, -.35, .25, .5, .44, .2], [1, .4, .9, .3, .24, 0]] as const;
/** moment, right arm forward, elbow, out; trunk forward, how far the left foot has stepped in */
const OVERHEAD = [[0, .9, 1.3, .12, .04, .1], [.28, 2.75, .75, .16, -.06, 0], [.4, 2.8, .7, .14, -.05, .15], [.55, 1.0, .12, .02, .3, 1], [.68, .75, .3, -.05, .3, 1], [1, .9, 1.3, .12, .05, .1]] as const;
/** The relief knight without his horse. */
function onFoot(code: number, p: number) {
  if (code !== ANIM.strike) return; const k = (i: number) => keys(OVERHEAD, p, i), step = k(5);
  arm(true, k(1), k(2), k(3)); J[TP] = k(4); J[TY] = -.25 * (1 - step) + .22 * step; J[HP] = -.1; legs(mix(.12, .42, step), mix(.12, .2, step), mix(-.12, -.6, step), mix(.15, .55, step)); J[HY] = -.07 * step;
}
/** The soles stay in the stirrups while the hips go up and down over them: the shins hang straight down, and the knees and the hips give. */
function stirrups(up: number) {
  const a = .41, b = .42, z = .34, y = .63 + up, d = Math.min(Math.hypot(z, y), (a + b) * .995), k = Math.acos((d * d - a * a - b * b) / (2 * a * b)), to = Math.atan2(z, y) + Math.acos((a * a + d * d - b * b) / (2 * a * d)); J[RH] = J[LH] = -to; J[RK] = J[LK] = k;
}
/** Someone on the back of a horse or a griffin. turn: how far they look round from the way it goes. gait and run: its stride. rise: how far they stand up in the stirrups. heave, nose, rush: how much of the rise of its back the rider has let go by under them, how far it tips forward, and how it gathers speed or pulls up. */
export interface Astride { turn: number; gait: number; run: number; rise: number; heave?: number; nose?: number; rush?: number; /** how fast it turns */ veer?: number; /** a relief knight's lance, if he came with one */ lance?: Lance; /** a griffin knight's spear, and how far his griffin is in the air, with its wing beats */ spear?: Spear; air?: number; beat?: number; /** where the arrow of a horse archer goes */ aim?: Aim }
export function sit(type: string, code: number, p: number, a: Astride, time: number, seed: number) {
  const beat = a.gait * 2 * Math.PI, post = a.run * Math.sin(beat - .9), shoot = code === ANIM.shoot, strike = code === ANIM.strike && !a.spear, bow = type === 'mountedArcher', round = a.aim?.turn ?? roundTo(a.turn), on = shoot ? seg(p, .28, .47) * (1 - seg(p, .6, .82)) : 0, turn = bow ? shoot ? clamp(round, -1.35, 2.7) * on : clamp(a.turn, -.6, .6) : clamp(a.turn, -1.75, 1.75), was = J[ST];
  // to shoot a horse archer stands up in the stirrups, a hand's breadth off the saddle, and the knees swallow the horse
  // at a run they are out of the saddle, over the withers. The back that comes up under them is taken up in the hips and the knees, so that the head goes along level; when it pulls up they sit down and brace
  const nose = a.nose ?? 0, half = a.run * a.run * (1 - .55 * on), pull = clamp(-(a.rush ?? 0), 0, 1) * a.run, up = Math.max(a.rise * .1, .1 * half * (1 - pull) + .125 * on);
  if (!shoot && !strike) { J.fill(0); J[TP] = .05 + .46 * half - .02 * a.run * Math.cos(beat - .2) - .55 * pull; J[HP] = -.8 * J[TP] - .04 * post; } else J[TP] += .1 * half + .12 * on;
  J[HY] = up; stirrups(up - (a.heave ?? 0)); J[TP] -= .85 * nose; J[HP] += .3 * nose; J[ST] = 0; J[TY] = clamp(J[TY] + was + turn, -1.9, 1.9); J[OX] = J[OZ] = J[OW] = 0; J[TR] = 0;
  /* he looks where it is going to go, his shoulders after his head, and the inside shoulder drops */ const veer = shoot || strike ? 0 : clamp(a.veer ?? 0, -3, 3); J[HW] += .17 * veer; J[TY] += .1 * veer; J[TR] -= .11 * veer;
  if (strike && type === 'reliefCavalry') { const k = (i: number) => keys(SLASH, p, i); arm(true, k(1), k(2), k(3)); J[TP] = k(4); J[TR] = k(5); arm(false, .62, .95, .06); return; }
  // the bow goes round with the chest, or it would point the way the horse runs
  if (shoot) { const s = Math.sin(turn), c = Math.cos(turn), x = J[GX]; J[GX] = x * c + J[GZ] * s; J[GZ] = J[GZ] * c - x * s; J[GW] += turn;
    if (a.aim) { const high = clamp(a.aim.up, -.5 * seg(Math.abs(turn), .35, 1.15) /* its own neck is in the way */, .7) * on; J[GP] -= high; J[GY] += .3 * Math.sin(high); J[TP] -= .45 * high * c; J[TR] += .45 * high * s; J[HP] -= .4 * high; } }
  if (shoot || strike) return;
  if (a.spear) { J[HY] = rides(a.spear, a, time, seed); stirrups(J[HY] - (a.heave ?? 0)); return; }
  if (a.lance?.held) { const u = code === ANIM.wall ? clamp(p / .8, 0, 1) * FAST : 0, i = Math.min(Math.floor(u), FAST - 1), low = seg(u / FAST, 0, .85); J[TP] += .24 * low; grip(-.34 - .03 * low, 1.1 - .05 * low + .012 * post, .22 + .08 * low, -(1.42 - .2 * a.run) * mix(LOWER[i], LOWER[i + 1], u - i) - .06 * post * (1 - .6 * low), .02 - .12 * low, 0, 1, 0); levels(a.lance, low); arm(false, .72, .8, .05); rocked(a.lance); return; }
  // the reins in the left hand, low over the withers
  arm(false, .62 + .14 * post, .95 - .1 * post, .06); if (bow) arm(true, .04 + .05 * post, .22, .3); else arm(true, .15 + .06 * post + .5 * a.rise, .75 + .2 * a.rise, .28 - .2 * a.rise); if (a.lance) rocked(a.lance);
}
