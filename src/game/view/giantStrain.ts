// How a troll or a siege giant fights the cables on its face and arms, and how a broken
// cable whips back. Worked out from the tick alone, so a jump in the replay draws the same.
import type { Snare } from '../../sim/tune.ts';
import { pinned, WRENCH_TICKS, type Breakaway } from '../../sim/breakaway.ts';

/** How much each cable holds, what each arm does, and the wrench: `load` before it, `yank` at it, `recoil` as a cable parts.
 * `curlL`, `curlR`: how far each arm has bent to haul its cable in, a little while the cable holds and the whole way as it gives.
 * `grab`: how much of a hand is on the cable at its face. `shows`: how much of all this there is. */
export interface Tension { face: number; armL: number; armR: number; left: number; right: number; load: number; yank: number; recoil: number; curlL: number; curlR: number; grab: number; shows: number }
export interface Line { shot: { snare?: Snare }; tight: number | null; end?: number; breakaway?: Breakaway }

const smooth = (t: number, a: number, b: number) => {
  const q = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return q * q * (3 - 2 * q);
};

/** Ticks after a cable gives until the arm is bent, how long it stays so, and when it is down again. */
const CURL = { bent: 9, holds: 16, done: 38 };
/** Ticks a cable that hauls a dwarf off his feet still holds on to him before the hooks tear out. */
export const HAULS = 9;

export const pulse = (t: number, a: number, b: number, c: number) =>
  smooth(t, a, b) * (1 - smooth(t, b, c));

/** The arms take turns, and every wrench falls on the tick the simulation tests it.
 * `ride`: how much of a dwarf on its neck shows, whose heave then sets the time. */
export function struggle(tick: number, lines: readonly Line[], ride = 0, heave = 0): Tension {
  const t: Tension = {
    face:0, armL:0, armR:0,
    left:0, right:0,
    load:0, yank:0, recoil:0,
    curlL:0, curlR:0, grab:0, shows:0
  };

  let first = Infinity, grip = 0;

  for (const {shot, tight, end = Infinity, breakaway} of lines) {
    const k = shot.snare;
    if (!pinned(k) || tight == null ||
        tick <= tight || tight >= end || tick >= end + (breakaway ? CURL.done : 15))
      continue;

    const age = tick - tight;
    const phase = age % WRENCH_TICKS;

    const w = smooth(Math.min(tick, end) - tight, 0, 13)
      * (1 - smooth(tick - end, 0, 15));
    // The arm that tore a cable loose stays bent for a moment, after the head has come up again.
    const on = breakaway ? smooth(end - tight, 0, 13) * (1 - smooth(tick - end, CURL.holds, CURL.done)) : w;

    t.shows = Math.max(t.shows, on);
    t[k] = Math.max(t[k], k === 'face' ? w : on);

    const early = pulse(phase, 18, 38, 64)
      + .73 * pulse(phase, 87, 105, 124);
    const late = .89 * pulse(phase, 49, 76, 97)
      + .64 * pulse(phase, 109, 129, 146);

    const swap = Math.floor(age / WRENCH_TICKS) % 2;

    if (k !== 'armR')
      t.left = Math.max(t.left, w * (swap ? late : early));
    if (k !== 'armL')
      t.right = Math.max(t.right, w * (swap ? early : late));

    const beat = phase > WRENCH_TICKS / 2
      ? phase - WRENCH_TICKS : phase;

    const load = w * pulse(beat, -45, -12, 0);
    const yank = age > WRENCH_TICKS / 2
      ? w * pulse(beat, -13, 0, 21) : 0;

    if (tight < first) {
      t.load = load + (1 - w) * t.load;
      t.yank = yank + (1 - w) * t.yank;
      first = tight;
      grip = w;
    } else {
      t.load += (1 - grip) * load;
      t.yank += (1 - grip) * yank;
    }

    const tried = .3 * ((1 - ride) * (age > WRENCH_TICKS / 2 ? pulse(beat, -16, 0, 22) : 0) + ride * heave);
    const curl = on * (breakaway && tick >= end ? .3 + .7 * smooth(tick - end, 0, CURL.bent) : tried);
    if (k === 'armL') t.curlL = Math.max(t.curlL, curl);
    else t.curlR = Math.max(t.curlR, curl);
    if (k === 'face')
      t.grab = Math.max(t.grab, breakaway && tick >= end ? on : w * pulse(beat, -40, -16, 30) * +(age > WRENCH_TICKS / 2));

    if (breakaway)
      t.recoil = Math.max(
        t.recoil, w * pulse(tick - end, 0, 4, 15)
      );
  }

  t.load *= 1 - ride;
  t.yank += ride * (
    .48 * Math.max(t.face, t.armL, t.armR) * heave - t.yank
  );

  return t;
}

/** How hard the dwarf on that cable is hauled about. */
export function brace(t: Tension, grip?: Snare) {
  if (!pinned(grip)) return 0;
  const hand = grip === 'armL' ? t.left :
    grip === 'armR' ? t.right : Math.max(t.left, t.right);
  return .65 * hand - .35 * t.load + t.yank + .4 * (grip === 'armL' ? t.curlL : t.curlR);
}

/** Where a hand is and where its elbow points, as seen from the chest: out on the cable in front of its face, and with
 * the arm bent, the fist up by the shoulder. */
const GRAB = [-.02, .2, .40, .7, -.7, -.2], TO_SHOULDER = [.36, .27, .13, .85, -.75, -.1], FLEX = [.42, .33, .17, .85, -.75, -.1];
function blend(p: Float32Array, i: number, side: number, w: number, a: readonly number[], b: readonly number[], c: number) {
  for (let k = 0; k < 6; k++) {
    const j = i + k + (k > 2 ? 3 : 0), to = (a[k] + (b[k] - a[k]) * c) * (k % 3 ? 1 : side);
    p[j] += (to - p[j]) * w;
  }
}

/** Works on the row of a pose in riding.ts: hips, trunk, head, near and far hand, their elbows. `m` mirrors it. */
export function resist(p: Float32Array, m: number, t: Tension, riding = 0) {
  const {face, armL, armR, load, yank, recoil} = t;
  const s = Math.max(armL, armR);
  const heave = smooth(p[4], .4, .98);
  const rock = (t.left - t.right) * (1 - .55 * riding);
  const lean = rock * rock;
  const curl = Math.max(t.curlL, t.curlR), turn = t.curlL - t.curlR;

  p[0] += m * .049 * rock;
  p[1] -= (.14 * face + .055 * s) * (1 - heave)
    + .087 * load - .10 * yank - .04 * lean;
  p[2] += .07 * face + .032 * load - .07 * yank;
  p[3] = p[3] * (1 - .68 * Math.max(s, face))
    + m * (.23 * rock + .12 * (armR - armL) + .34 * turn);
  p[4] += face * (.85 + .28 * heave - .78 * p[4])
    + .16 * load - .16 * lean - (.26 + .11 * face) * yank - .12 * curl;
  p[5] += m * (.085 * (armR - armL) - .13 * rock);
  p[6] = p[6] * (1 - .8 * face)
    + m * (.44 * rock - .17 * recoil);
  p[7] += face * (.17 - .7 * p[7])
    - .22 * lean + .09 * load - .29 * yank - .19 * recoil;
  p[8] -= m * .16 * rock;

  for (const near of [true, false]) {
    const i = near ? 9 : 12;
    const side = near ? 1 : -1;
    const left = side * m > 0;
    const w = left ? armL : armR;
    const pull = left ? t.left : t.right;

    if (face) {
      const reach = face * (1 - riding);

      p[i] += (side * (.44 - .18 * pull + .13 * yank)
        - p[i]) * reach;
      p[i+1] += (-.22 + .49 * pull + .29 * yank
        - .09 * load - p[i+1]) * reach;
      p[i+2] += (.18 + .16 * pull - .10 * yank
        - p[i+2]) * reach;
    }

    const c = left ? t.curlL : t.curlR;
    if (!left && t.grab) { GRAB[1] = .16 + .28 * p[4]; blend(p, i, side, t.grab, GRAB, TO_SHOULDER, c); }
    if (!w) continue;

    p[i] += (side * (.67 - .14 * pull - .05 * heave
      - .05 * load - .05 * recoil) - p[i]) * w;
    p[i+1] += (-.19 + .32 * pull - .11 * load
      + .34 * yank + .15 * recoil - p[i+1]) * w;
    p[i+2] += (.015 + .16 * pull + .11 * load
      - .12 * yank - p[i+2]) * w;
    p[i+6] += (.55 * side - p[i+6]) * w;
    p[i+7] += (-.19 - .22 * pull - p[i+7]) * w;
    p[i+8] += (-1 - p[i+8]) * w;
    blend(p, i, side, c, FLEX, FLEX, 1);
  }
}

/** Ticks a broken cable takes to whip back into the winder. */
export const SNAP = 13;
interface Point { x: number; y: number; z: number }
/** A point `along` a broken cable, 0 at the dwarf and 1 at its loose end. */
export function snapPoint<P extends Point>(out: P, hand: Point, tip: Point, age: number, along: number, side: number) {
  const t = Math.min(1, Math.max(0, age / SNAP));
  const dx = tip.x - hand.x;
  const dy = tip.y - hand.y;
  const dz = tip.z - hand.z;
  const flat = Math.max(.2, Math.hypot(dx, dz));
  const reach = along * (1 - t) * (1 - .55 * t);
  const lift = Math.min(.54, .105 * Math.hypot(dx, dy, dz))
    * (t < 1 ? Math.sin(t * Math.PI) : 0);
  const bend = Math.sin(along * Math.PI)
    * Math.sin((along + 1.6 * t) * Math.PI);
  const sweep = side * lift * (along * .46 + .78 * bend);

  out.x = hand.x + reach * dx - sweep * dz / flat;
  out.y = hand.y + reach * dy + lift * (.36 * along - .77 * bend);
  out.z = hand.z + reach * dz + sweep * dx / flat;

  return out;
}
