// How people work a bow and a crossbow, as keys on one shot. The arrow leaves at 55% of it and that never moves.
// Lengths in metres on a person of ordinary height, angles in radians. A shot ends as the next one begins.

/** What the keys move. turn and look: where the chest and the face point, away from the mark, and stance: where hips and boots do.
    x, y, z: what is held, above the soles. nose: how far it tips forward. cant: how far it leans to the side. */
const BODY = ['turn', 'look', 'stance', 'lean', 'side', 'nod', 'hipR', 'kneeR', 'hipL', 'kneeL', 'x', 'y', 'z', 'nose', 'elbow'] as const;
/** pull: how far the string is drawn. hx, hy, hz: the drawing hand off the string, seen from the chest. nock: how firmly it is on it.
    sway: how far the hips move over the feet, towards the mark. */
const BOW = [...BODY, 'cant', 'pull', 'hx', 'hy', 'hz', 'nock', 'sway'] as const;
/** yaw, roll: of the stock. string: how far it is spanned. pouch: the right hand at the bolts. lay: that hand over the groove.
    haul: both hands on the string. foot: the boot is in the stirrup. */
const CROSSBOW = [...BODY, 'yaw', 'roll', 'string', 'pouch', 'lay', 'haul', 'foot'] as const;
type Keys<K extends string> = Record<K, number | number[]>;
const STEPS = 200; // the release falls exactly on a step

/** Runs smoothly through pairs of moment and value and never past them, round from the end to the beginning. */
function track(names: readonly string[], keys: Record<string, number | number[]>) {
  const n = names.length, out = new Float32Array((STEPS + 1) * n);
  names.forEach((name, c) => {
    const k = keys[name];
    if (typeof k === 'number') { for (let i = 0; i <= STEPS; i++) out[i * n + c] = k; return; }
    const t: number[] = [], v: number[] = [], m = k.length / 2;
    for (let i = -2; i < m + 2; i++) { const j = (i + m) % m; t.push(k[j * 2] + Math.floor(i / m)); v.push(k[j * 2 + 1]); }
    const rise = t.map((_, i) => (v[i + 1] - v[i]) / (t[i + 1] - t[i])), slope = t.map((_, i) => rise[i - 1] * rise[i] > 0 ? 2 / (1 / rise[i - 1] + 1 / rise[i]) : 0);
    for (let i = 0, a = 0; i <= STEPS; i++) {
      const p = i / STEPS; while (t[a + 1] < p) a++;
      const d = t[a + 1] - t[a], u = (p - t[a]) / d, u2 = u * u, u3 = u2 * u;
      out[i * n + c] = v[a] * (1 - 3 * u2 + 2 * u3) + v[a + 1] * (3 * u2 - 2 * u3) + d * (slope[a] * (u - 2 * u2 + u3) + slope[a + 1] * (u3 - u2));
    }
  });
  return out;
}
/** Writes one moment of a shot into the pose, or something between two ways of shooting. */
export function shoot(pose: Float32Array, slots: readonly number[], p: number, a: Float32Array, b = a, t = 0) {
  const n = slots.length, at = Math.min(1, Math.max(0, p)) * STEPS, i = Math.min(STEPS - 1, Math.floor(at + 1e-6)), f = at - i;
  for (let c = 0, o = i * n; c < n; c++, o++) { const x = a[o] + (a[o + n] - a[o]) * f; pose[slots[c]] = t ? x + (b[o] + (b[o + n] - b[o]) * f - x) * t : x; }
}

/** The hand closes on an arrow in the quiver, the arrow is on the string, it leaves. */
export const GRAB = .085, NOCK = .235, LOOSE = .55;
// Reach back over the shoulder, bring the arrow round and nock it with the bow held low. Raise and draw in one, chest
// opening, elbow level behind the hand. The hand flies on behind the ear, the elbow still bent, stays a moment, sinks past the chest to the thigh and hangs
// there, and the bow drops forward in loose fingers.
const archer: Keys<typeof BOW[number]> = {
  stance: -.78, turn: [0, -.62, .09, -.72, .235, -.66, .29, -.72, .42, -1.3, .54, -1.35, .575, -1.47, .68, -1.4, .84, -.72],
  look: [0, -.02, .09, -.12, .2, -.2, .28, 0, .7, .04, .84, -.06], nod: [0, .1, .09, .06, .19, .72, .235, .7, .3, .05, .42, .02, .55, .02, .7, -.05, .85, .12],
  lean: [0, .05, .09, -.05, .2, .1, .28, .08, .42, -.06, .54, -.085, .57, -.1, .7, 0, .86, .06], side: [0, 0, .09, .07, .2, 0, .42, .03, .55, .03, .7, 0],
  // Up to meet the arrow, back on the rear leg with the draw, and forward again as it leaves.
  sway: [0, 0, .09, -.02, .235, .045, .3, .05, .43, -.1, .55, -.12, .61, .045, .7, .04, .9, 0],
  hipR: [0, .2, .28, .2, .43, .13, .55, .12, .62, .22, .86, .2], kneeR: [0, .14, .28, .12, .43, .4, .55, .45, .62, .1, .86, .14], hipL: [0, -.27, .28, -.34, .42, -.24, .55, -.23, .62, -.31, .86, -.27], kneeL: [0, .2, .28, .36, .42, .1, .55, .07, .62, .27, .86, .2],
  x: [0, -.02, .1, .02, .235, -.07, .3, -.09, .42, -.14, .55, -.14, .7, -.13, .86, -.03], y: [0, 1, .1, .97, .235, 1.06, .28, 1.08, .42, 1.385, .55, 1.385, .59, 1.335, .635, 1.36, .7, 1.33, .87, 1.02],
  z: [0, .49, .1, .5, .235, .45, .29, .47, .42, .61, .54, .622, .565, .645, .65, .66, .73, .62, .87, .5], nose: [0, .42, .1, .5, .235, .3, .3, .2, .4, 0, .55, 0, .565, .03, .635, .62, .74, .5, .87, .42],
  // Leaning well over to the right, the bow keeps its string off the chest and the front leg.
  cant: [0, .62, .1, .68, .235, .85, .29, .76, .42, .2, .55, .18, .575, .22, .65, .5, .87, .62], elbow: [0, .25, .08, 1.45, .15, 1, .23, .25, .29, .5, .41, 1.65, .555, 1.65, .61, 1.5, .66, 1.3, .74, .35, .82, .12],
  pull: [0, 0, .275, 0, .42, .43, .54, .442, .62, .442, .7, 0], nock: [0, 0, .16, 0, .222, 1, .55, 1, .59, 0],
  hx: [0, -.37, .07, -.2, .095, -.2, .15, -.33, .19, -.34, .24, -.2, .4, -.17, .552, -.175, .6, -.29, .66, -.3, .73, -.25, .81, -.3, .9, -.31],
  hy: [0, .5, .07, .665, .095, .67, .15, .85, .19, .7, .24, .4, .4, .5, .55, .54, .6, .63, .66, .61, .73, .3, .82, -.01, .9, -.03], hz: [0, .1, .07, -.19, .095, -.19, .15, -.03, .19, .22, .24, .33, .4, .2, .55, .15, .6, .07, .66, .08, .73, .25, .82, .17, .9, .16],
};
// Crooked and in a hurry: the weight sinks onto the back leg as the whole back hauls the string to the jaw, head thrust out, and a jerk as it goes.
const orc: Keys<typeof BOW[number]> = {
  stance: -.5, turn: [0, -.4, .09, -.6, .235, -.4, .33, -.42, .43, -1.24, .55, -1.3, .57, -1.44, .66, -1.26, .84, -.5],
  look: [0, 0, .09, -.15, .2, -.15, .3, 0, .84, 0], nod: [0, .06, .09, .1, .19, .6, .235, .58, .31, .1, .43, .05, .55, .05, .57, .24, .62, .06, .85, .06],
  lean: [0, .26, .09, .12, .2, .3, .32, .32, .43, .1, .55, .07, .57, .2, .63, .2, .86, .28], side: [0, .05, .09, .14, .2, .06, .43, .1, .55, .1, .575, .06, .7, .05],
  sway: [0, 0, .09, -.03, .235, .06, .32, .06, .43, -.11, .55, -.13, .6, .07, .7, .05, .88, 0],
  hipR: [0, .2, .33, .22, .43, .08, .55, .07, .59, .24, .7, .2], kneeR: [0, .2, .33, .2, .43, .42, .55, .46, .59, .16, .7, .2], hipL: [0, -.28, .33, -.36, .43, -.24, .55, -.22, .59, -.38, .7, -.28], kneeL: [0, .26, .33, .44, .43, .16, .55, .12, .59, .48, .7, .26],
  x: [0, 0, .1, .06, .235, -.08, .33, -.1, .43, -.16, .55, -.16, .7, -.1, .86, -.02], y: [0, .92, .1, .88, .235, .98, .32, 1, .43, 1.34, .55, 1.34, .59, 1.29, .68, 1.24, .87, .92],
  z: [0, .51, .1, .51, .235, .47, .32, .5, .43, .61, .55, .615, .57, .66, .68, .61, .87, .51], nose: [0, .45, .1, .6, .235, .35, .32, .28, .42, .02, .55, .02, .6, .5, .74, .5, .87, .45],
  cant: [0, .78, .1, .82, .235, .92, .32, .82, .43, .4, .55, .38, .6, .56, .87, .78], elbow: [0, .3, .08, 1.4, .15, .9, .23, .3, .32, .5, .43, 1.5, .555, 1.5, .6, 1.4, .625, 1.2, .7, .3, .8, .1],
  pull: [0, 0, .31, 0, .4, .36, .43, .4, .55, .42, .63, .42, .7, 0], nock: [0, 0, .16, 0, .222, 1, .55, 1, .6, 0],
  hx: [0, -.38, .07, -.2, .095, -.2, .15, -.36, .19, -.36, .24, -.2, .4, -.17, .555, -.175, .6, -.31, .625, -.32, .685, -.29, .77, -.35, .9, -.35],
  hy: [0, .46, .07, .665, .095, .67, .15, .9, .19, .68, .24, .36, .4, .4, .555, .4, .6, .58, .625, .55, .685, .18, .77, .01, .9, -.02], hz: [0, .12, .07, -.19, .095, -.19, .15, -.02, .19, .24, .24, .33, .4, .2, .555, .19, .6, .08, .625, .1, .685, .25, .77, .18, .9, .18],
};
// Cheek to the stock, breathe in and half out, settle into it, squeeze. The kick goes straight back into the shoulder. Then nose down, boot in the stirrup, both
// hands to the string, the head beside the stock, and up with it until it clicks, a bolt from the hip and into the groove. Someone who marches is loaded already.
const crossbow: Keys<typeof CROSSBOW[number]> = {
  stance: -.45, turn: [0, -.3, .24, -.62, .55, -.62, .564, -.9, .585, -.74, .612, -.5, .66, -.2, .822, -.2, .885, -.3, .926, -.42], look: [0, 0, .55, 0, .66, -.45, .822, -.45, .874, -.3, .945, -.35],
  lean: [0, .04, .24, .09, .32, .045, .41, .09, .46, .08, .55, .085, .565, -.19, .578, -.1, .664, 1, .672, 1.02, .71, .97, .739, .97, .811, .8, .828, .7, .905, .03, .95, .14], side: [0, 0, .24, .1, .41, .15, .55, .15, .563, .06, .606, 0, .65, .15, .75, .15, .822, 0],
  nod: [0, .1, .24, .02, .32, .03, .41, .1, .46, .13, .55, .13, .563, -.2, .594, .1, .655, -.32, .702, -.36, .745, -.14, .791, -.16, .822, .12, .895, .4, .952, .42, .991, .12],
  hipR: [0, .18, .582, .18, .66, -.66, .672, -.68, .814, -.42, .855, -.5, .914, .18], kneeR: [0, .12, .55, .12, .568, .34, .59, .2, .66, 1.92, .672, 1.95, .739, 1.72, .814, 1.2, .855, 1, .914, .12],
  hipL: [0, -.26, .576, -.26, .618, -.95, .66, -1.38, .672, -1.42, .813, -.93, .87, -.42, .914, -.26], kneeL: [0, .2, .576, .2, .618, .85, .66, 1.68, .672, 1.72, .813, .95, .9, .2],
  x: [0, -.12, .24, -.088, .56, -.088, .582, -.24, .626, -.25, .666, -.02, .817, -.02, .85, -.24, .885, -.22, .92, -.1], y: [0, 1.08, .24, 1.44, .32, 1.462, .41, 1.44, .46, 1.446, .55, 1.446, .565, 1.475, .582, 1.43, .654, .63, .811, .63, .833, .7, .895, 1.04],
  z: [0, .3, .24, .255, .32, .26, .38, .232, .55, .228, .563, .1, .583, .17, .618, .47, .666, .33, .817, .33, .854, .45, .914, .4], nose: [0, -.12, .24, .02, .32, -.025, .41, .012, .46, 0, .55, 0, .565, -.2, .586, .04, .66, 1.85, .686, 1.85, .817, 1.62, .895, .12, .958, .14],
  yaw: [0, .4, .24, .015, .582, .015, .666, -.45, .814, -.45, .904, .3], roll: 0, elbow: [0, .1, .24, .5, .41, .4, .5, .4, .545, .22, .633, .1],
  string: [0, 1, .549, 1, .55, 0, .67, 0, .704, .37, .739, .47, .792, .93, .812, 1.035, .82, 1, .926, 1], haul: [0, 0, .626, 0, .666, 1, .817, 1, .85, 0], foot: [0, 0, .606, 0, .662, 1, .822, 1, .865, 0],
  pouch: [0, 0, .822, 0, .873, 1, .885, 1, .945, 0], lay: [0, 0, .909, 0, .948, 1, .958, 1, .987, 0],
};
// From the saddle: forward over the withers to fetch and nock with the bow low by the left knee, still facing the way the horse goes. Then up, round to the mark
// and drawn in one, sitting tall. The string hand flies out straight behind them and comes down to the thigh.
const rider: Keys<typeof BOW[number]> = { ...archer, stance: 0, sway: 0,
  turn: [0, 0, .235, 0, .3, -.12, .42, -1.3, .54, -1.35, .575, -1.45, .66, -1.25, .8, 0], look: 0, nod: [0, -.1, .09, -.12, .19, .42, .235, .4, .3, -.08, .42, .02, .55, .02, .7, -.08, .85, -.1],
  lean: [0, .24, .085, .42, .17, .52, .235, .48, .3, .36, .37, .14, .43, 0, .55, .03, .62, .1, .75, .28, .86, .26],
  x: [0, .15, .1, .16, .235, .11, .3, .06, .42, -.14, .55, -.14, .66, -.1, .75, .06, .86, .15], z: [0, .32, .1, .34, .235, .38, .3, .42, .42, .61, .54, .622, .565, .645, .65, .64, .75, .44, .87, .33],
  nose: [0, .4, .1, .45, .235, .3, .3, .2, .4, 0, .55, 0, .565, .03, .635, .5, .74, .5, .87, .4], cant: [0, .3, .235, .3, .42, .18, .55, .18, .65, .36, .87, .3],
  hx: [0, -.37, .07, -.2, .095, -.2, .15, -.33, .19, -.34, .24, -.2, .4, -.17, .552, -.175, .6, -.46, .64, -.56, .72, -.52, .81, -.36, .9, -.33], hy: [0, .3, .07, .665, .095, .67, .15, .85, .19, .7, .24, .4, .4, .5, .55, .54, .6, .5, .64, .43, .72, .26, .82, -.04, .9, -.06],
  hz: [0, .06, .07, -.19, .095, -.19, .15, -.03, .19, .22, .24, .33, .4, .2, .55, .15, .6, .02, .64, -.02, .72, .04, .82, .12, .9, .14], elbow: [0, .25, .08, 1.45, .15, 1, .23, .25, .29, .5, .41, 1.65, .555, 1.65, .61, 1, .66, .5, .74, .25, .82, .12],
};
export const ARCHER = track(BOW, archer), RIDER = track(BOW, rider), ORC = track(BOW, orc), SPAN = track(CROSSBOW, crossbow);
/** Between these the bolt is in the hand. */
export const BOLT = [.88, .952];
/** What is heard of them at work, and when: the bow bends, the steel is hauled back, the string drops behind the nut. */
const HEARD = { bow: [[.29, 'draw']], crossbow: [[.676, 'span'], [.81, 'latch']] } as const;
export const heard = (crossbow: boolean, was: number, now: number) => HEARD[crossbow ? 'crossbow' : 'bow'].find(([at]) => was < at && now >= at && now < at + .1)?.[1];

/** Neighbours do not keep time with each other: each reaches, draws and lowers a little sooner or later. Begins, leaves and ends when it did. */
export const tempo = (p: number, seed: number) => p < LOOSE ? p + (seed * 53 % 1 - .5) * .26 * Math.sin(Math.PI * p / LOOSE) : p + (seed * 71 % 1 - .5) * .22 * Math.sin(Math.PI * (p - LOOSE) / (1 - LOOSE));

/** Of the way the string is pulled back, how much the ends of the bow give. The rest of it they come together, so the string keeps its length. */
export const GIVE = .42;
export const together = (half: number, pull: number) => Math.sqrt(half * half - ((1 - GIVE) * pull) ** 2);
/** Told to the shader through bite: which bow it is and how far it is drawn. */
export const bentBow = (pull: number) => -150 + pull, bentSteel = (pull: number) => -170 + pull;
export const BEND = /* glsl */ `
if (iB.z < -140. && iB.z > -180.) {
  bool steel = iB.z < -160.;
  float pull = iB.z + (steel ? 170. : 150.), reach = steel ? .37 : .66, far = (steel ? position.x : position.z) / reach;
  far *= far;
  float slack = pull * ${1 - GIVE} / reach, inward = 1. - (1. - sqrt(max(0., 1. - slack * slack))) * far;
  if (steel) { transformed.z -= ${GIVE} * pull * far; transformed.x *= inward; } else { transformed.y += ${GIVE} * pull * far; transformed.z *= inward; }
}`;
