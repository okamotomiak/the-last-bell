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
// opening, elbow level behind the hand. The hand flies on past the ear, sinks to the thigh and hangs
// there, and the bow drops forward in loose fingers.
const archer: Keys<typeof BOW[number]> = {
  stance: -.78, turn: [0, -.62, .09, -.72, .235, -.66, .29, -.72, .42, -1.3, .54, -1.35, .575, -1.47, .68, -1.4, .84, -.72],
  look: [0, -.02, .09, -.12, .2, -.2, .28, 0, .7, .04, .84, -.06], nod: [0, .1, .09, .06, .2, .34, .27, .05, .42, .02, .55, .02, .7, -.05, .85, .12],
  lean: [0, .05, .09, -.05, .2, .1, .28, .06, .42, -.045, .54, -.05, .57, -.075, .7, 0, .86, .06], side: [0, 0, .09, .07, .2, 0, .42, .03, .55, .03, .7, 0],
  // Up to meet the arrow, back on the rear leg with the draw, and forward again as it leaves.
  sway: [0, 0, .09, -.02, .235, .035, .3, .025, .43, -.075, .55, -.08, .61, .03, .7, .035, .9, 0],
  hipR: .2, kneeR: .14, hipL: [0, -.27, .22, -.27, .42, -.24, .7, -.24, .86, -.27], kneeL: [0, .2, .22, .22, .42, .1, .7, .1, .86, .2],
  x: [0, -.02, .1, .02, .235, -.07, .3, -.09, .42, -.14, .55, -.14, .7, -.13, .86, -.03], y: [0, 1, .1, .97, .235, 1.06, .28, 1.08, .42, 1.385, .55, 1.385, .6, 1.37, .7, 1.33, .87, 1.02],
  z: [0, .49, .1, .5, .235, .45, .29, .47, .42, .61, .54, .622, .565, .645, .65, .66, .73, .62, .87, .5], nose: [0, .42, .1, .5, .235, .3, .3, .2, .4, 0, .55, 0, .565, .03, .635, .62, .74, .5, .87, .42],
  // Leaning well over to the right, the bow keeps its string off the chest and the front leg.
  cant: [0, .62, .1, .68, .235, .85, .29, .76, .42, .2, .55, .18, .575, .22, .65, .5, .87, .62], elbow: [0, .25, .08, 1.45, .15, 1, .23, .25, .29, .5, .41, 1.65, .56, 1.65, .61, 1.4, .7, .5, .8, .12],
  pull: [0, 0, .275, 0, .42, .43, .54, .442, .62, .442, .7, 0], nock: [0, 0, .16, 0, .222, 1, .55, 1, .59, 0],
  hx: [0, -.37, .07, -.2, .095, -.2, .15, -.33, .19, -.34, .24, -.2, .4, -.17, .61, -.27, .67, -.32, .78, -.31, .9, -.31],
  hy: [0, .5, .07, .665, .095, .67, .15, .85, .19, .7, .24, .4, .4, .5, .61, .6, .66, .5, .79, -.01, .9, -.03], hz: [0, .1, .07, -.19, .095, -.19, .15, -.03, .19, .22, .24, .33, .4, .2, .61, .09, .68, .12, .79, .16, .9, .16],
};
// Wide, crooked and in a hurry: a short haul to the chest with the whole back, head thrust out, and a jerk as it goes.
const orc: Keys<typeof BOW[number]> = {
  stance: -.5, turn: [0, -.4, .09, -.6, .235, -.4, .33, -.42, .43, -1.02, .55, -1.05, .57, -1.22, .66, -1.08, .84, -.5],
  look: [0, 0, .09, -.15, .2, -.15, .3, 0, .84, 0], nod: [0, .06, .09, .1, .2, .3, .3, .1, .43, .05, .55, .05, .57, .24, .62, .06, .85, .06],
  lean: [0, .3, .09, .16, .2, .36, .32, .4, .43, .25, .55, .24, .57, .36, .63, .28, .86, .32], side: [0, .05, .09, .14, .2, .06, .43, .1, .55, .1, .575, .06, .7, .05],
  sway: [0, 0, .09, -.03, .235, .05, .32, .05, .43, -.09, .55, -.1, .6, .07, .7, .05, .88, 0],
  hipR: [0, .36, .33, .38, .43, .42, .55, .42, .58, .34, .7, .36], kneeR: [0, .42, .33, .46, .43, .34, .55, .34, .58, .52, .7, .42], hipL: [0, -.5, .43, -.56, .55, -.56, .58, -.62, .7, -.5], kneeL: [0, .6, .33, .66, .43, .72, .55, .72, .58, .84, .7, .6],
  x: [0, 0, .1, .06, .235, -.08, .33, -.1, .43, -.16, .55, -.16, .7, -.1, .86, -.02], y: [0, .88, .1, .84, .235, .95, .32, .96, .43, 1.16, .55, 1.16, .575, 1.1, .68, 1.04, .87, .88],
  z: [0, .51, .1, .51, .235, .47, .32, .5, .43, .61, .55, .615, .57, .66, .68, .61, .87, .51], nose: [0, .45, .1, .6, .235, .35, .32, .28, .42, .02, .55, .02, .6, .5, .74, .5, .87, .45],
  cant: [0, .78, .1, .82, .235, .92, .32, .82, .43, .6, .55, .6, .6, .74, .87, .78], elbow: [0, .3, .08, 1.4, .15, .9, .23, .3, .32, .5, .43, 1.5, .555, 1.5, .61, 1.3, .7, .5, .8, .2],
  pull: [0, 0, .31, 0, .4, .3, .43, .335, .55, .35, .63, .35, .7, 0], nock: [0, 0, .16, 0, .222, 1, .55, 1, .6, 0],
  hx: [0, -.38, .07, -.2, .095, -.2, .15, -.36, .19, -.36, .24, -.2, .4, -.17, .61, -.34, .67, -.37, .78, -.36, .9, -.35],
  hy: [0, .46, .07, .665, .095, .67, .15, .9, .19, .68, .24, .36, .4, .4, .61, .5, .66, .4, .79, 0, .9, -.02], hz: [0, .12, .07, -.19, .095, -.19, .15, -.02, .19, .24, .24, .33, .4, .2, .61, .07, .68, .11, .79, .18, .9, .18],
};
// Cheek to the stock, breathe in and half out, settle into it, squeeze. The kick goes up through the shoulder. Then nose down, boot in the stirrup, both
// hands to the string and up with it until it clicks, a bolt from the hip and into the groove. Someone who marches is loaded already.
const crossbow: Keys<typeof CROSSBOW[number]> = {
  stance: -.45, turn: [0, -.3, .24, -.62, .55, -.62, .562, -.86, .6, -.66, .625, -.5, .66, -.2, .79, -.2, .85, -.3, .9, -.42], look: [0, 0, .55, 0, .66, -.45, .79, -.45, .84, -.3, .93, -.35],
  lean: [0, .04, .24, .09, .32, .045, .41, .09, .46, .08, .55, .085, .563, -.2, .585, -.1, .615, .07, .68, 1, .69, 1, .775, .8, .795, .66, .85, .02, .93, .14], side: [0, 0, .24, .1, .41, .15, .55, .15, .563, .06, .62, 0],
  nod: [0, .1, .24, .02, .32, .03, .41, .1, .46, .13, .55, .13, .563, -.2, .61, .1, .66, .1, .79, .12, .86, .4, .94, .42, .99, .12],
  hipR: [0, .18, .6, .18, .66, -.66, .69, -.68, .78, -.42, .85, .18], kneeR: [0, .12, .55, .12, .57, .2, .6, .14, .66, 1.92, .69, 1.95, .78, 1.2, .86, .12],
  hipL: [0, -.26, .585, -.26, .625, -.9, .66, -1.24, .69, -1.26, .78, -.86, .84, -.4, .88, -.26], kneeL: [0, .2, .585, .2, .625, .9, .66, 1.86, .69, 1.9, .78, 1.22, .86, .2],
  x: [0, -.12, .24, -.088, .56, -.088, .6, -.24, .635, -.25, .67, -.02, .785, -.02, .815, -.24, .85, -.22, .89, -.1], y: [0, 1.08, .24, 1.44, .32, 1.462, .41, 1.44, .46, 1.446, .55, 1.446, .565, 1.53, .6, 1.43, .655, .63, .775, .63, .8, .7, .86, 1.04],
  z: [0, .3, .24, .255, .32, .26, .38, .232, .55, .228, .562, .13, .59, .2, .63, .47, .67, .33, .785, .33, .82, .45, .88, .4], nose: [0, -.12, .24, .02, .32, -.025, .41, .012, .46, 0, .55, 0, .564, -.36, .6, .06, .66, 1.85, .7, 1.85, .785, 1.62, .86, .12, .95, .14],
  yaw: [0, .4, .24, .015, .6, .015, .67, -.45, .78, -.45, .87, .3], roll: 0, elbow: [0, .1, .24, .5, .41, .4, .5, .4, .545, .22, .64, .1],
  string: [0, 1, .5499, 1, .55, 0, .69, 0, .77, 1.035, .785, 1, .9, 1], haul: [0, 0, .635, 0, .672, 1, .785, 1, .815, 0], foot: [0, 0, .62, 0, .665, 1, .79, 1, .83, 0],
  pouch: [0, 0, .79, 0, .838, 1, .85, 1, .93, 0], lay: [0, 0, .875, 0, .935, 1, .95, 1, .985, 0],
};
export const ARCHER = track(BOW, archer), ORC = track(BOW, orc), SPAN = track(CROSSBOW, crossbow);
/** Between these the bolt is in the hand. */
export const BOLT = [.842, .942];

/** Neighbours do not keep time with each other: each reaches, draws and lowers a little sooner or later. Begins, leaves and ends when it did. */
export const tempo = (p: number, seed: number) => p < LOOSE ? p + (seed * 53 % 1 - .5) * .15 * Math.sin(Math.PI * p / LOOSE) : p + (seed * 71 % 1 - .5) * .1 * Math.sin(Math.PI * (p - LOOSE) / (1 - LOOSE));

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
