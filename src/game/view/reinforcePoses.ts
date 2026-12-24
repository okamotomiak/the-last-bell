// How the reinforcements hold themselves: poses that nobody else in the game has. Each is worked out from the recorded act and the
// moment in it, so a jump in the replay shows the same. setPose calls this once the ordinary pose is laid out.
import { ANIM } from '../../sim/tune.ts';
import { J, HY, TP, TR, TY, HP, RH, RK, LH, LK, HW, RX, RY, RE, RZ, LX, LY, LE, LZ, OX, OZ, OW, GE, GX, GY, GZ, GP, GW, GO, GR, GL, ST, PR, PL } from './people.ts';
import { HURL, IDLE, LIFT, SWAT } from './giant-data.ts';
import { ALIGHT, CLIMB, FLICK, FLIP, REST } from './grappler-data.ts';
import { AIM, FETCH, KICK, LAY, LEVELLED, LOPE, RAISE, READY } from './crossbow-data.ts';
import { BRACE, HOLD, LEVEL, MARCH, PORT, STAND, THRUST } from './pike-data.ts';

const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, mix = (a: number, b: number, t: number) => a + (b - a) * t;
const seg = (p: number, a: number, b: number) => { const x = clamp((p - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const grip = (x: number, y: number, z: number, pitch: number, yaw = 0, roll = 0, r = 1, l = 1) => { J[GX] = x; J[GY] = y; J[GZ] = z; J[GP] = pitch; J[GW] = yaw; J[GO] = roll; J[GR] = r; J[GL] = l; };

/** Rows of the pike drill: the joints, and then the pike itself and where on it the hands are. */
type Rows = readonly (readonly number[])[]; const HELD = [24, 25, 26, 27, 28, 47, 48]; // GX, GY, GZ, GP, GW, PR, PL of people.ts
function drill(rows: Rows, u: number, by = 1, body = by) {
  if (body) giantAct(rows, u, body); const x = clamp(u, 0, 1) * (rows.length - 1), i = Math.min(Math.floor(x), Math.max(0, rows.length - 2)), a = rows[i], b = rows[Math.min(i + 1, rows.length - 1)]; for (let n = 0; n < 7; n++) J[HELD[n]] = mix(J[HELD[n]], mix(a[19 + n], b[19 + n], x - i) / 100, by);
}
/** Upright beside him while he stands, across the body, point high, on the move. The first rank sets the butt on the
 *  ground, the second levels the pike at the shoulder over the man in front. */
function pike(code: number, p: number, amp: number, time: number, seed: number) {
  const rear = code === ANIM.roof; J[PR] = -.36; J[PL] = .24;
  if (code !== ANIM.wall && !rear) {
    if (code === ANIM.strike) { // somebody is past the point: he shoves them off with the shaft held across
      const wind = seg(p, 0, .4) * (1 - seg(p, .44, .56)), hit = seg(p, .44, .56) * (1 - seg(p, .68, .98));
      J[TP] = .06 - .12 * wind + .3 * hit; J[TY] = -.3 * wind + .35 * hit; J[LH] = -.3 - .35 * hit; J[LK] = .3 + .35 * hit; J[RH] = .15 + .2 * hit; J[RK] = .15; J[HP] = -.05;
      return grip(-.05, 1.12 + .08 * wind - .04 * hit, .3 - .06 * wind + .22 * hit, -1.12 + .25 * hit, .5 - .3 * hit);
    }
    if (code !== ANIM.move && code !== ANIM.shield && code !== ANIM.cower) return;
    const go = code === ANIM.move ? seg(amp, .1, .4) : 0, run = seg(amp, .94, 1), u = (time / 6 + seed) % 1; J[GR] = J[GL] = 1; J[GO] = 0;
    drill(STAND, u, 1, code === ANIM.cower ? 0 : 1 - go); drill(MARCH, 0, go, 0); drill(PORT, 0, go * run, 0); return;
  }
  const u = p > .5 ? (p - .5) * 2 : 0; J[HY] = 0; J[GR] = J[GL] = 1; J[GO] = 0; drill(rear ? LEVEL : BRACE, p / .48);
  if (rear) { drill(HOLD, (time / 4 + seed) % 1, seg(p, .47, .49)); if (u) drill(THRUST, u); return; }
  // Set on the ground he cannot stab: he takes it up and shoves from the hips, with as much of the other rank's thrust as there is room for down there.
  J[GP] += .008 * Math.sin(time * 1.6 + seed * 20); if (!u) return; const out = seg(u, .3, .55) * (1 - seg(u, .62, .98)); J[OZ] += .17 * out; J[LK] += .16 * out; J[LH] -= .1 * out; J[RH] += .16 * out; J[RK] -= .3 * out; J[TP] -= .1 * out;
  J[GZ] += .3 * out * Math.cos(J[GP]); J[GY] += .12 * out; J[GP] += .2 * out;
}
/** Rows of the crossbowman: the joints above the hips, and then the stock. */
const STOCK = [24, 25, 26, 27, 28, 29]; // GX, GY, GZ, GP, GW, GO
function bow(rows: Rows, u: number, by: number, body = by) {
  if (by <= 0) return; const x = clamp(u, 0, 1) * (rows.length - 1), i = Math.min(Math.floor(x), Math.max(0, rows.length - 2)), a = rows[i], b = rows[Math.min(i + 1, rows.length - 1)], at = (n: number) => mix(a[n], b[n], x - i) / 100;
  for (let n = 0; n < 13; n++) J[ROW[n]] = mix(J[ROW[n]], at(n), body); for (let n = 0; n < 6; n++) J[STOCK[n]] = mix(J[STOCK[n]], at(19 + n), by);
}
/** He stands side on, the left boot ahead. */
const sideOn = (by: number) => { for (const [i, v] of [[ST, -.95], [RH, .12], [RK, .12], [LH, -.2], [LK, .2]]) J[i] = mix(J[i], v, by); };
/** His own stand (stock and elbows a little further from his chest, so that they clear it when he breaks off loading), walk and run, aim, kick and loading. Only the spanning is not: his windlass takes twenty seconds, and here he has less than one. */
function crossbow(code: number, p: number, amp: number, time: number, seed: number) {
  if (code === ANIM.move) {
    const go = seg(amp, .1, .4), run = seg(amp, .94, 1); J[GR] = J[GL] = 1; bow(READY, (time / 5.2 + seed) % 1, 1, 1 - go); J[GX] -= .03 * (1 - go); J[GE] = .5 * (1 - go); sideOn(1 - go); bow(LEVELLED, 0, go, 0); bow(LOPE, 0, go * run, 0); return;
  }
  if (code !== ANIM.shoot) return;
  const on = p < .7 ? 1 - seg(p, .57, .605) : seg(p, .815, .89); sideOn(on);
  if (p < .55) { bow(RAISE, p / .24, on); bow(AIM, (time / 4 + seed) % 1, seg(p, .2, .26)); } else if (p < .7) bow(KICK, .033 + (p - .55) / .11, on); else { bow(FETCH, (p - .83) / .07, on); bow(LAY, (p - .9) / .1, seg(p, .89, .91)); }
  // From the hip to the cheek, and out of the case again, the stock goes round the chest and not through it.
  const wide = seg(p, -.02, .01) * (1 - seg(p, .12, .22)), bolt = seg(p, .825, .85) * (1 - seg(p, .96, 1)); J[GX] -= .2 * wide + .06 * bolt; J[TY] += .3 * wide;
  // The clip's man hardly feels it. This one is thrown back, or nobody would see from the wall that he has shot.
  const kick = seg(p, .55, .564) * (1 - seg(p, .575, .62)); J[TP] -= .26 * kick * Math.cos(J[TY]); J[TR] -= .26 * kick * Math.sin(J[TY]); J[GZ] -= .11 * kick; J[GP] -= .13 * kick; J[HP] -= .1 * kick;
}
/** The left hand of the man with the pick slides up to the head to lift it and back to the right one as it comes down. */
export const PICK_HAFT: [number, number] = [-.24, .16];
const legs = (rh: number, rk: number, lh: number, lk: number) => { J[RH] = rh; J[RK] = rk; J[LH] = lh; J[LK] = lk; }, arm = (right: boolean, fwd: number, elbow: number, out: number) => { if (right) { J[RX] = -fwd; J[RE] = -elbow; J[RZ] = -out; } else { J[LX] = -fwd; J[LE] = -elbow; J[LZ] = out; } };
/** Legs for those who walk in a pose of their own. */
const pace = (gait: number, amp: number, long: number, bend: number) => { const s = Math.sin(gait) * amp, c = Math.cos(gait) * amp; legs(-bend * .55 - long * s, bend + .75 * Math.max(0, c) * long * 1.6, -bend * .55 + long * s, bend + .75 * Math.max(0, -c) * long * 1.6); };

function sapper(code: number, p: number, gait: number, amp: number) {
  PICK_HAFT[1] = .16; if (code === ANIM.move) return grip(-.05, 1.1 + .02 * Math.abs(Math.sin(gait)) * amp, .3, -.72 + .05 * Math.sin(gait) * amp, .7);
  if (code !== ANIM.strike) return;
  // swings from the hips; the point bites and stays, and he has to rock it free before the next one
  const up = seg(p, 0, .4) * (1 - seg(p, .43, .55)), in1 = seg(p, .43, .55), stuck = in1 * (1 - seg(p, .8, .9)), tug = seg(p, .68, .8) * (1 - seg(p, .84, .97)), back = seg(p, .86, 1); PICK_HAFT[1] = .16 + .3 * up - .3 * in1 * (1 - back) + .1 * tug;
  J[TP] = .12 - .26 * up + .3 * stuck - .14 * tug; J[TY] = -.42 * up + .2 * stuck - .1 * tug; J[HP] = .1 * up; J[RH] = .22 + .1 * stuck - .12 * tug; J[RK] = .25 + .15 * up; J[LH] = -.42 - .2 * stuck; J[LK] = .4 + .28 * stuck - .12 * tug;
  grip(mix(-.05 - .1 * up, -.02, stuck), 1.1 + .46 * up - .2 * stuck + .08 * tug, .3 + .02 * up + .3 * stuck - .14 * tug, -.72 - 1.35 * up + 1.12 * stuck - .16 * tug, .7 - .6 * Math.max(up, stuck));
}
function grappler(code: number, p: number, gait: number, amp: number, time: number, seed: number) {
  const br = Math.sin(time * 1.5 + seed * 20);
  if (code === ANIM.move) return giantAct(REST, (time / 4 + seed) % 1, 1 - seg(amp, .1, .4));
  if (code === ANIM.leap) { // lets go of the wall, over backwards, and down into a crouch
    J.fill(0); if (p >= .5) return giantAct(ALIGHT, p * 2 - 1); const u = p * 2; legs(-.7, 1.2, -.7, 1.2); J[TP] = .5; arm(true, -.4, .3, .2); arm(false, -.4, .3, .2); giantAct(FLIP, u, seg(u, 0, .16)); J[HY] = -.12 * (1 - seg(u, 0, .16)) - .26 * seg(u, .75, 1); return;
  }
  if (code === ANIM.wall) { J.fill(0); pace(gait, amp, .42, 1.15); J[TP] = .82 + .012 * br; J[HP] = -.62; J[TY] = .12 * Math.sin(gait) * amp; J[TR] = .05 * Math.cos(gait) * amp; const s = .3 * Math.sin(gait) * amp; arm(true, .95 + s, .85, .16); arm(false, .95 - s, .85, .16); return; }
  if (code === ANIM.roof) { // down on one knee, the hook swung round beside her and let go upwards
    J.fill(0); const down = seg(p, 0, .14) * (1 - seg(p, .9, 1)), w = p * 26, swing = seg(p, .1, .2) * (1 - seg(p, .46, .5)), let1 = seg(p, .47, .56), out = seg(p, .56, .72); legs(.16 * down, 1.62 * down, -1.38 * down, 1.42 * down);
    J[TP] = .1 * down - .28 * let1 * (1 - out) + .12 * out; J[TY] = -.4 * swing + .3 * let1; J[HP] = -.42 * down; arm(true, .55 + .28 * Math.sin(w) * swing + 2.05 * let1 - .7 * out, .75 - .55 * let1 + .4 * out, .5 - .3 * let1); arm(false, .95 + .3 * out, .95 - .3 * out, .1); return;
  }
  if (code === ANIM.work) {
    J.fill(0);
    if (p > .994) { legs(-.75, 1.05, -.45, .95); J[TP] = .3; J[HP] = .15; arm(true, 1.1, .7, .75); arm(false, 1.3, .6, .85); return; } // off the wall: knees up for the landing, arms out
    if (p >= .8) { // hands on the edge, pushes up on straight arms, a foot up beside them, and stands
      const up = Math.min(1, (p - .8) / .1), on = seg(p, .9, .99), bend = seg(up, .05, .8), knee = seg(up, .5, 1);
      legs(-.35 - 1.05 * bend * (1 - on), .75 + 1 * bend * (1 - on) - .5 * on, -.35 - 1.75 * knee * (1 - on), .8 + 1.35 * knee * (1 - on) - .5 * on); J[HY] = -.3 * bend * (1 - on);
      J[TP] = .15 + .85 * bend * (1 - on); J[HP] = -.2 - .55 * bend * (1 - on); J[TR] = -.12 * knee * (1 - on); const f = mix(1.7 - 1.15 * Math.pow(up, .7) + J[TP] - .15, .25, on), e = mix(1.35 - 1.3 * seg(up, .1, .55), .35, on); /* the hands stay on the edge while the shoulders pass it */ arm(true, f, e, .18); arm(false, f - .06, e, .22); return;
    }
    giantAct(CLIMB, p / .78 * 3 % 1); J[OZ] = -.03; return; // up the wall beside the rope: three reaches of each hand to a turn of p, so that the hands stay where they took hold
  }
  if (code === ANIM.crank) return giantAct(FLICK, p);
}
function goblin(code: number, p: number, gait: number, amp: number, time: number, seed: number) {
  if (code === ANIM.wall) { // it hops on the spot, looks round at the sparks and holds its ears
    J.fill(0); const hop = Math.abs(Math.sin(p * 22)), ears = seg(p, .3, .5), look = seg(p, .02, .12) * (1 - seg(p, .3, .42)), q = Math.sin(p * 44); legs(-.45 - .3 * hop, .8 + .4 * hop, -.45 - .3 * (1 - hop), .8 + .4 * (1 - hop)); J[TP] = .1 + .25 * ears; J[TY] = .75 * look; J[HW] = .9 * look; J[HP] = .35 * ears; arm(true, .5 + 1.75 * ears + .08 * q, .9 + 1.15 * ears, .55 - .25 * ears); arm(false, .5 + 1.75 * ears - .08 * q, .9 + 1.15 * ears, .55 - .25 * ears); return;
  }
  if (code === ANIM.move && amp > .3) { J[TP] += .3 * amp; J[HP] -= .28 * amp; }
}
// TP, TY, TR, HP, HW, RX, RY, RZ, RE, LX, LY, LZ, LE, RH, RK, LH, LK, OX, OZ of people.ts. Written out: that file loads this one first.
const ROW = [1, 3, 2, 4, 23, 5, 8, 6, 7, 9, 12, 10, 11, 13, 14, 15, 16, 43, 44];
/** Lays a recorded act of the giant over the pose, at u from 0 to 1. */
export function giantAct(rows: readonly (readonly number[])[], u: number, by = 1) {
  const x = clamp(u, 0, 1) * (rows.length - 1.001), i = Math.floor(x), f = x - i; for (let n = 0; n < ROW.length; n++) J[ROW[n]] = mix(J[ROW[n]], mix(rows[i][n], rows[i + 1][n], f) / 100, by);
}
/** While a stone is in his hands they are where irregulars.ts has the stone, in his own measure. The rest of him is recorded. */
function giant(code: number, p: number, amp: number, time: number, seed: number) {
  const K = 2.36, lifting = code === ANIM.wall, hurling = code === ANIM.roof, blow = code === ANIM.strike; if (!lifting && !hurling && !blow && code !== ANIM.work && code !== ANIM.move) return;
  J[HY] = 0; giantAct(IDLE, (time / 4 + seed) % 1, 1 - seg(amp, 0, .4)); if (code === ANIM.move) return;
  if (blow) { const hit = seg(p, .4, .51) * (1 - seg(p, .64, .92)); // the clip strikes a post as high as his chest, and here they stand no higher than his belt
    giantAct(SWAT, p, seg(p, 0, .1) * (1 - seg(p, .88, 1))); J[TP] += .34 * hit; J[RE] *= 1 - .6 * hit; J[RX] += .25 * hit; return; }
  const u = hurling ? p : 0, at = lifting ? p : 1; if (hurling) giantAct(HURL, u, 1 - seg(u, .8, 1)); else giantAct(LIFT, at, lifting ? seg(p, 0, .12) : 1);
  const lap = seg(at, .3, .6), chest = seg(at, .62, .92), up = seg(u, 0, .42), out = seg(u, .42, .55), hold = lifting ? seg(p, .1, .26) : 1 - seg(u, .56, .7); const after = out * (1 - seg(u, .62, .95)); J[TP] += .3 * after; J[RE] *= 1 - .6 * after; J[LE] *= 1 - .6 * after;
  grip(-J[OX], (mix(mix(.42, 1.15, lap), 2.35, chest) + 2.15 * up - .3 * out) / K, (1.05 + .1 * (1 - lap) - .15 * chest - .75 * up * (1 - out) + .55 * out) / K - J[OZ], 0, 0, 0, hold, hold);
}
function necromancer(code: number, p: number, gait: number, amp: number, time: number, seed: number) {
  const br = Math.sin(time * 1.3 + seed * 20), c = Math.cos(gait), s = Math.sin(gait);
  if (code === ANIM.wall) { // lifts it, strikes the ground three times, then holds it out over the dead
    J.fill(0); const raise = seg(p, .04, .2), beats = seg(p, .2, .26) * (1 - seg(p, .74, .8)), hit = beats * Math.max(0, Math.sin((p - .22) / .52 * 3 * 2 * Math.PI)), call = seg(p, .74, .86) * (1 - seg(p, .94, 1)); legs(.12, .2 + .1 * hit, -.3 - .1 * call, .3 + .12 * hit + .15 * call);
    J[TP] = .1 - .12 * raise + .16 * hit - .1 * call; J[HP] = .2 - .5 * call + .1 * hit; J[TY] = -.12 * raise + .3 * call; grip(-.3 + .1 * call, 1.03 + .24 * raise - .25 * hit + .22 * call, .36 + .16 * call, -1.5 + .5 * call - .06 * hit, 0, 0, 1, 0); arm(false, .5 + .5 * raise + 1.1 * call, .9 - .5 * call, .35 + .25 * raise); return;
  }
  if (code === ANIM.strike) { const wind = seg(p, 0, .42) * (1 - seg(p, .44, .56)), hit = seg(p, .44, .56) * (1 - seg(p, .68, .98)); J[TP] = .08 - .12 * wind + .3 * hit; J[TY] = -.5 * wind + .4 * hit; J[LH] = -.3 - .2 * hit; J[LK] = .3 + .2 * hit; J[RH] = .15; J[RK] = .2; return grip(-.24, 1.12 + .3 * wind - .06 * hit, .3 - .1 * wind + .2 * hit, -1.5 - .5 * wind + 1.55 * hit, .15 * wind, 0, 1, 0); }
  if (code === ANIM.down) return;
  // stands on the ground for as long as he passes it, then goes forward with the other foot
  const go = amp, plant = Math.max(0, s) * go; J[TP] += .07; J[HP] += .08; grip(-.3, 1.03 + .08 * plant + .006 * br, .34 + .17 * c * go, -1.52 + .2 * c * go, 0, 0, 1, 0);
}
/** Carried off by the shoulders: the arms are held up and out, the legs kick at nothing and the head turns to look for the ground. */
function dangle(time: number, seed: number) {
  const a = time * 7 + seed * 20, k = Math.sin(a), q = Math.sin(a * .5 + 1); J.fill(0); legs(-.35 - .4 * k, .55 + .35 * Math.cos(a), -.35 + .4 * k, .55 - .35 * Math.cos(a)); J[TP] = .12 + .06 * q; J[TR] = .1 * q; J[HP] = .35; J[HW] = .4 * q; arm(true, .5 + .2 * k, .5, 1.05); arm(false, .5 - .2 * k, .5, 1.05);
}
export function special(type: string, code: number, p: number, gait: number, amp: number, time: number, seed: number) {
  if (code === ANIM.cower && p > .8) return dangle(time, seed);
  if (type === 'pikeman') pike(code, p, amp, time, seed); else if (type === 'crossbow') crossbow(code, p, amp, time, seed); else if (type === 'sapper') sapper(code, p, gait, amp); else if (type === 'stealthGrappler') grappler(code, p, gait, amp, time, seed);
  else if (type === 'powderGoblin') goblin(code, p, gait, amp, time, seed); else if (type === 'siegeGiant') giant(code, p, amp, time, seed); else if (type === 'necromancer') necromancer(code, p, gait, amp, time, seed); else if (type === 'reliefCavalry') onFoot(code, p);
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
/** Someone on the back of a horse or a griffin. turn: how far they look round from the way it goes. gait and run: its stride. rise: how far they stand up in the stirrups. */
export interface Astride { turn: number; gait: number; run: number; rise: number; lance: boolean }
export function sit(type: string, code: number, p: number, a: Astride, time: number, seed: number) {
  const beat = a.gait * 2 * Math.PI, post = a.run * Math.sin(beat - .9), shoot = code === ANIM.shoot, strike = code === ANIM.strike, bow = type === 'mountedArcher', round = a.turn < -2.4 ? a.turn + 2 * Math.PI : a.turn, turn = bow ? shoot ? clamp(round, -1.35, 2.7) * seg(p, .27, .43) * (1 - seg(p, .62, .82)) : clamp(a.turn, -.6, .6) : clamp(a.turn, -1.75, 1.75), was = J[ST], up = Math.max(a.rise, shoot ? seg(p, .1, .3) * (1 - seg(p, .56, .7)) * .5 : 0);
  if (!shoot && !strike) { const tp = .05 + .16 * a.run + .035 * post; J.fill(0); J[TP] = tp; J[HP] = -tp * .8 - .04 * post; }
  J[HY] = .02 * post + .1 * up; J[RH] = J[LH] = -1.02 + .3 * up - .03 * post; J[RK] = J[LK] = 1.12 - .42 * up + .04 * post; J[TP] += .16 * up; J[ST] = 0; J[TY] = clamp(J[TY] + was + turn, -1.9, 1.9); J[OX] = J[OZ] = J[OW] = 0; J[TR] = 0;
  if (strike && type === 'reliefCavalry') { const k = (i: number) => keys(SLASH, p, i); arm(true, k(1), k(2), k(3)); J[TP] = k(4); J[TR] = k(5); arm(false, .62, .95, .06); return; }
  // the bow goes round with the chest, or it would point the way the horse runs
  if (shoot) { const s = Math.sin(turn), c = Math.cos(turn), x = J[GX]; J[GX] = x * c + J[GZ] * s; J[GZ] = J[GZ] * c - x * s; J[GW] += turn; }
  if (shoot || strike) return;
  if (a.lance) { const u = code === ANIM.wall ? clamp(p / .8, 0, 1) * FAST : 0, i = Math.min(Math.floor(u), FAST - 1), low = seg(u / FAST, 0, .85); J[TP] += .1 * a.run + .24 * low; grip(-.34 + .05 * low, 1.1 + .02 * low + .012 * post, .22 - .04 * low, -(1.42 - .2 * a.run) * mix(LOWER[i], LOWER[i + 1], u - i) - .06 * post * (1 - .6 * low), .02 - .12 * low, 0, 1, 0); arm(false, .72, .8, .05); return; }
  // the reins in the left hand, low over the withers
  arm(false, .62 + .05 * post, .95, .06); if (bow) arm(true, .04 + .05 * post, .22, .3); else arm(true, .15 + .06 * post, .75, .28);
}
