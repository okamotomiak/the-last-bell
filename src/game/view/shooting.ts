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
// there, and the bow drops forward in loose fingers. How far he stands and turns away from the mark and how he bends over the nock is the village archer's own.
const archer: Keys<typeof BOW[number]> = {
  stance: -.9, turn: [0, -.76, .09, -.84, .235, -.8, .29, -.84, .42, -1.32, .54, -1.38, .575, -1.48, .68, -1.41, .84, -.84],
  look: [0, -.02, .09, -.12, .2, -.2, .28, 0, .7, .04, .84, -.06], nod: [0, .1, .09, .06, .19, .72, .235, .7, .3, .05, .42, .02, .55, .02, .7, -.05, .85, .12],
  lean: [0, .05, .09, -.02, .2, .17, .28, .14, .42, -.03, .54, -.05, .57, -.06, .7, 0, .86, .05], side: [0, 0, .09, .07, .2, 0, .42, .03, .55, .03, .7, 0],
  // Up to meet the arrow, back on the rear leg with the draw, and forward again as it leaves.
  sway: [0, 0, .09, -.03, .235, .08, .3, .09, .43, -.165, .55, -.22, .6, -.08, .7, .08, .9, 0],
  hipR: [0, .2, .28, .2, .43, .08, .55, .02, .62, .22, .86, .2], kneeR: [0, .14, .28, .12, .43, .5, .55, .62, .62, .1, .86, .14], hipL: [0, -.27, .28, -.34, .42, -.24, .55, -.23, .62, -.31, .86, -.27], kneeL: [0, .2, .28, .36, .42, .1, .55, .07, .62, .27, .86, .2],
  x: [0, -.02, .1, .02, .235, -.07, .3, -.09, .42, -.14, .55, -.14, .7, -.13, .86, -.03], y: [0, 1, .1, .95, .235, 1.01, .28, 1.04, .42, 1.32, .55, 1.32, .6, 1.3, .7, 1.27, .87, 1.02],
  z: [0, .49, .1, .5, .235, .45, .29, .47, .42, .61, .54, .622, .565, .645, .65, .66, .73, .62, .87, .5], nose: [0, .42, .1, .5, .235, .3, .3, .2, .4, 0, .55, 0, .565, .03, .635, .62, .74, .5, .87, .42],
  // Leaning well over to the right, the bow keeps its string off the chest and the front leg.
  cant: [0, .62, .1, .74, .235, 1.12, .29, .95, .42, .2, .55, .18, .575, .22, .65, .54, .87, .62], elbow: [0, .25, .08, 1.45, .15, 1, .23, .25, .29, .5, .41, 1.4, .555, 1.4, .61, 1.2, .66, .9, .74, .3, .82, .12],
  pull: [0, 0, .275, 0, .4, .37, .54, .54, .62, .54, .7, 0], nock: [0, 0, .16, 0, .222, 1, .55, 1, .59, 0],
  hx: [0, -.37, .07, -.2, .095, -.2, .15, -.33, .19, -.34, .24, -.2, .4, -.19, .552, -.2, .6, -.3, .66, -.24, .73, -.22, .81, -.28, .9, -.31],
  hy: [0, .5, .07, .665, .095, .67, .15, .85, .19, .7, .24, .4, .4, .42, .55, .43, .6, .57, .66, .53, .73, .26, .82, -.01, .9, -.03], hz: [0, .1, .07, -.19, .095, -.19, .15, -.03, .19, .22, .24, .33, .4, .16, .55, .07, .6, -.05, .66, .06, .73, .25, .82, .17, .9, .16],
};
// Crooked and in a hurry: the weight sinks onto the back leg as the whole back hauls the string to the jaw, head thrust out, and a jerk as it goes.
const orc: Keys<typeof BOW[number]> = {
  stance: -.5, turn: [0, -.4, .09, -.6, .235, -.4, .33, -.42, .43, -1.24, .55, -1.3, .57, -1.44, .66, -1.26, .84, -.5],
  look: [0, 0, .09, -.15, .2, -.15, .3, 0, .84, 0], nod: [0, .06, .09, .1, .19, .6, .235, .58, .31, .1, .43, .05, .55, .05, .57, .24, .62, .06, .85, .06],
  lean: [0, .26, .09, .12, .2, .3, .32, .32, .43, .1, .55, .07, .57, .2, .63, .2, .86, .28], side: [0, .05, .09, .14, .2, .06, .43, .1, .55, .1, .575, .06, .7, .05],
  sway: [0, 0, .09, -.04, .235, .08, .32, .08, .43, -.16, .55, -.21, .6, -.12, .7, .1, .88, 0],
  hipR: [0, .2, .33, .22, .43, .04, .55, -.02, .59, .24, .7, .2], kneeR: [0, .2, .33, .2, .43, .52, .55, .64, .59, .16, .7, .2], hipL: [0, -.28, .33, -.36, .43, -.24, .55, -.22, .59, -.38, .7, -.28], kneeL: [0, .26, .33, .44, .43, .16, .55, .12, .59, .48, .7, .26],
  x: [0, 0, .1, .06, .235, -.08, .33, -.1, .43, -.16, .55, -.16, .7, -.1, .86, -.02], y: [0, .92, .1, .88, .235, .98, .32, 1, .43, 1.26, .55, 1.26, .6, 1.23, .68, 1.17, .87, .92],
  z: [0, .51, .1, .51, .235, .47, .32, .5, .43, .61, .55, .615, .57, .66, .68, .61, .87, .51], nose: [0, .45, .1, .6, .235, .35, .32, .28, .42, .02, .55, .02, .6, .5, .74, .5, .87, .45],
  cant: [0, .78, .1, .82, .235, .92, .32, .82, .43, .4, .55, .38, .6, .56, .87, .78], elbow: [0, .3, .08, 1.4, .15, .9, .23, .3, .32, .5, .43, 1.3, .555, 1.3, .59, .85, .63, .45, .72, .25, .8, .1],
  pull: [0, 0, .31, 0, .42, .3, .54, .43, .63, .43, .7, 0], nock: [0, 0, .16, 0, .222, 1, .55, 1, .6, 0],
  hx: [0, -.38, .07, -.2, .095, -.2, .15, -.36, .19, -.36, .24, -.2, .4, -.17, .555, -.175, .59, -.27, .63, -.27, .69, -.25, .78, -.31, .9, -.35],
  hy: [0, .46, .07, .665, .095, .67, .15, .9, .19, .68, .24, .36, .4, .31, .555, .3, .59, .52, .63, .5, .69, .16, .78, .01, .9, -.02], hz: [0, .12, .07, -.19, .095, -.19, .15, -.02, .19, .24, .24, .33, .4, .2, .555, .19, .6, .08, .625, .1, .685, .25, .77, .18, .9, .18],
};
// Cheek to the stock, breathe in and half out, settle into it, squeeze. The kick goes straight back into the shoulder. Then nose down, boot in the stirrup, both
// hands to the string, the head beside the stock, a heave with the legs, the rest of the way slowly with the back until it clicks, a breath, a bolt from the hip and into the groove. Someone who marches is loaded already.
const crossbow: Keys<typeof CROSSBOW[number]> = {
  stance: -.45, turn: [0, -.3, .24, -.62, .55, -.62, .564, -.9, .585, -.74, .612, -.5, .66, -.2, .836, -.2, .89, -.3, .926, -.42], look: [0, 0, .55, 0, .66, -.45, .836, -.45, .88, -.3, .945, -.35],
  lean: [0, .04, .24, .09, .32, .02, .41, .105, .46, .08, .55, .085, .565, -.19, .578, -.1, .664, 1, .672, 1.02, .71, 1, .75, .97, .785, .88, .816, .74, .836, .72, .91, .02, .95, .14], side: [0, 0, .24, .1, .41, .15, .55, .15, .563, .06, .606, 0, .65, .15, .75, .15, .836, 0],
  nod: [0, .1, .24, .02, .32, .03, .41, .1, .46, .13, .55, .13, .563, -.2, .594, .1, .655, -.32, .706, -.36, .73, -.05, .8, .12, .815, -.12, .836, .1, .895, .4, .952, .42, .991, .12],
  hipR: [0, .18, .582, .18, .66, -.66, .672, -.68, .69, -.67, .745, -.56, .785, -.52, .816, -.4, .836, -.4, .87, -.42, .92, .18], kneeR: [0, .12, .55, .12, .568, .34, .59, .2, .66, 1.92, .672, 1.95, .69, 1.93, .75, 1.64, .785, 1.48, .816, 1.12, .836, 1.12, .87, .9, .92, .12],
  hipL: [0, -.26, .576, -.26, .618, -.95, .66, -1.38, .672, -1.42, .69, -1.4, .75, -1.22, .785, -1.15, .816, -.88, .836, -.88, .88, -.42, .92, -.26], kneeL: [0, .2, .576, .2, .618, .85, .66, 1.68, .672, 1.72, .69, 1.69, .75, 1.44, .785, 1.28, .816, .88, .836, .88, .91, .2],
  x: [0, -.12, .24, -.088, .56, -.088, .582, -.24, .626, -.25, .666, -.02, .832, -.02, .862, -.24, .89, -.22, .92, -.1], y: [0, 1.08, .24, 1.44, .32, 1.478, .41, 1.432, .46, 1.446, .55, 1.446, .565, 1.475, .582, 1.43, .654, .63, .828, .63, .848, .7, .902, 1.04],
  z: [0, .3, .24, .255, .32, .26, .38, .232, .55, .228, .563, .1, .583, .17, .618, .47, .666, .33, .832, .33, .866, .45, .92, .4], nose: [0, -.12, .24, .02, .32, -.05, .41, .026, .46, -.004, .55, 0, .565, -.2, .586, .04, .66, 1.85, .686, 1.85, .832, 1.62, .9, .12, .958, .14],
  yaw: [0, .4, .24, .015, .582, .015, .666, -.45, .83, -.45, .908, .3], roll: 0, elbow: [0, .1, .24, .5, .41, .4, .5, .4, .545, .22, .633, .1],
  string: [0, 1, .549, 1, .55, 0, .668, 0, .688, .13, .711, .36, .745, .61, .77, .72, .793, .84, .816, 1.035, .824, 1, .926, 1], haul: [0, 0, .626, 0, .666, 1, .83, 1, .86, 0], foot: [0, 0, .606, 0, .662, 1, .838, 1, .876, 0],
  pouch: [0, 0, .834, 0, .876, 1, .885, 1, .945, 0], lay: [0, 0, .909, 0, .948, 1, .958, 1, .987, 0],
};
// From the saddle: forward over the withers to fetch and nock with the bow over the mane, never down into it, still facing the way the horse goes. Then up, round to the mark
// and drawn in one, standing in the stirrups, and it goes as soon as it is drawn. The string hand flies back and out behind the shoulder, the elbow bent, and comes down over the chest to the thigh.
const rider: Keys<typeof BOW[number]> = { ...archer, stance: 0, sway: 0, pull: [0, 0, .275, 0, .46, .4, .54, .54, .62, .54, .7, 0],
  turn: [0, 0, .235, 0, .3, -.12, .49, -1.3, .54, -1.35, .575, -1.45, .66, -1.25, .8, 0], look: 0, nod: [0, -.1, .09, -.06, .19, .22, .235, .2, .3, -.08, .48, .02, .55, .02, .7, -.08, .85, -.1],
  lean: [0, .24, .085, .2, .17, .16, .235, .14, .3, .12, .4, .1, .49, .02, .55, .03, .62, .1, .75, .28, .86, .26],
  y: [0, 1, .1, .99, .19, 1.18, .235, 1.2, .31, 1.2, .48, 1.32, .55, 1.32, .6, 1.3, .7, 1.27, .87, 1.02], x: [0, .15, .1, .16, .235, .11, .3, .06, .48, -.14, .55, -.14, .66, -.1, .75, .06, .86, .15], z: [0, .32, .1, .34, .235, .38, .3, .42, .48, .61, .54, .622, .565, .645, .65, .64, .75, .44, .87, .33],
  nose: [0, .4, .1, .4, .19, .02, .235, -.02, .3, .02, .46, 0, .55, 0, .565, .03, .635, .5, .74, .5, .87, .4], cant: [0, .3, .235, .3, .48, .18, .55, .18, .65, .36, .87, .3],
  hx: [0, -.33, .07, -.2, .095, -.2, .15, -.33, .19, -.34, .24, -.2, .47, -.17, .552, -.175, .578, -.34, .64, -.33, .73, -.19, .81, -.27, .9, -.31], hy: [0, .3, .07, .665, .095, .67, .15, .85, .19, .7, .24, .4, .47, .5, .552, .54, .578, .6, .64, .5, .73, .22, .82, -.04, .9, -.06],
  hz: [0, .1, .07, -.19, .095, -.19, .15, -.03, .19, .22, .24, .33, .47, .16, .552, .07, .578, -.24, .64, -.16, .73, .26, .82, .2, .9, .16], elbow: [0, .25, .08, 1.45, .15, 1, .23, .25, .29, .5, .48, 1.65, .555, 1.65, .585, 1.1, .66, .6, .74, .25, .82, .12],
};
// A bow as long as he is takes more than two arms. He nocks with the point at the ground, sinks into both knees and bends over the bow, and comes up into it: the left arm
// pushes while his whole back hauls the string past the jaw to the ear. The last hand's breadth is slow. He stays in it after the loose, sees the arrow off, and only then lets the bow sink.
const longbow: Keys<typeof BOW[number]> = { ...archer,
  turn: [0, -.76, .09, -.84, .235, -.78, .31, -.74, .44, -1.3, .54, -1.42, .575, -1.54, .69, -1.46, .86, -.84], nod: [0, .1, .09, .06, .19, .72, .235, .68, .31, .3, .42, .06, .55, 0, .7, -.08, .87, .12],
  lean: [0, .05, .09, -.02, .2, .18, .31, .34, .44, .02, .54, -.08, .572, -.12, .69, -.03, .87, .05], side: [0, 0, .09, .07, .2, 0, .44, .05, .55, .06, .7, .02, .87, 0],
  sway: [0, 0, .09, -.03, .235, .08, .315, .13, .45, -.15, .55, -.24, .6, -.14, .71, .05, .9, 0],
  hipR: [0, .2, .235, .22, .315, .16, .44, .06, .55, 0, .64, .16, .87, .2], kneeR: [0, .14, .235, .16, .315, .44, .44, .5, .55, .66, .64, .3, .87, .14], hipL: [0, -.27, .235, -.32, .315, -.5, .44, -.28, .55, -.25, .64, -.29, .87, -.27], kneeL: [0, .2, .235, .28, .315, .62, .44, .14, .55, .05, .64, .16, .87, .2],
  x: [0, -.02, .1, .02, .235, -.05, .31, -.04, .44, -.14, .55, -.15, .7, -.14, .87, -.03], y: [0, 1, .1, .95, .235, .98, .305, .95, .46, 1.33, .55, 1.34, .6, 1.33, .7, 1.29, .88, 1.02],
  z: [0, .49, .1, .5, .235, .47, .31, .53, .44, .58, .54, .595, .57, .63, .68, .65, .75, .62, .88, .5], nose: [0, .42, .1, .5, .235, .42, .305, .5, .45, 0, .555, 0, .57, .03, .67, .2, .77, .5, .88, .42],
  cant: [0, .62, .1, .74, .235, 1.05, .31, .8, .45, .16, .55, .13, .575, .17, .68, .34, .88, .62], elbow: [0, .25, .08, 1.45, .15, 1, .23, .25, .31, .5, .44, 1.45, .555, 1.5, .62, 1.25, .69, .9, .77, .3, .85, .12],
  pull: [0, 0, .28, 0, .36, .15, .45, .42, .53, .575, .55, .58, .62, .58, .7, 0],
  hx: [0, -.37, .07, -.2, .095, -.2, .15, -.33, .19, -.34, .24, -.2, .4, -.19, .552, -.21, .6, -.33, .68, -.29, .76, -.22, .84, -.28, .92, -.31],
  hy: [0, .5, .07, .665, .095, .67, .15, .85, .19, .7, .24, .4, .4, .42, .55, .47, .6, .6, .68, .56, .76, .26, .85, -.01, .92, -.03], hz: [0, .1, .07, -.19, .095, -.19, .15, -.03, .19, .22, .24, .33, .4, .16, .55, .03, .6, -.1, .68, .02, .76, .25, .85, .17, .92, .16],
};
/** The raider bowman does it all from bent knees, over boots that stand where the archer's do, with the bow that much lower. */
function crouched(from: Float32Array, by: number) {
  const out = from.slice(), n = BOW.length, thigh = .41, shin = .333, col = (name: typeof BOW[number]) => BOW.indexOf(name);
  for (let o = 0; o < out.length; o += n) {
    for (const [h, k] of [[col('hipR'), col('kneeR')], [col('hipL'), col('kneeL')]]) {
      const hip = out[o + h], knee = out[o + k], ahead = thigh * Math.sin(hip) + shin * Math.sin(hip + knee), bent = knee + by * (1 - knee / 2);
      out[o + k] = bent; out[o + h] = Math.asin(ahead / Math.hypot(thigh + shin * Math.cos(bent), shin * Math.sin(bent))) - Math.atan2(shin * Math.sin(bent), thigh + shin * Math.cos(bent));
    }
    out[o + col('y')] -= .05;
    out[o + col('x')] += .03 * Math.exp(-(((o / (out.length - n) - .67) / .06) ** 2)); // the slack string swings clear of his knee
  }
  return out;
}
export const ARCHER = track(BOW, archer), BOWMAN = crouched(ARCHER, .5), RIDER = track(BOW, rider), LONGBOW = track(BOW, longbow), ORC = track(BOW, orc), SPAN = track(CROSSBOW, crossbow);
// The steel fights back: the last of the way his back, his head and his knees tremble, until it clicks.
for (let i = 146; i < 164; i++) { const by = Math.sin((i - 145) / 19 * Math.PI) * Math.sin(i * 1.3); for (const [name, far] of [['side', .012], ['nod', .07], ['kneeR', .05], ['kneeL', .05]] as const) SPAN[i * CROSSBOW.length + CROSSBOW.indexOf(name)] += far * by; }
// At full draw so heavy a bow shakes him a little.
for (let i = 92; i < 110; i++) { const by = Math.sin((i - 91) / 19 * Math.PI) * Math.sin(i * 1.9); for (const [name, far] of [['side', .006], ['turn', .012], ['kneeR', .03]] as const) LONGBOW[i * BOW.length + BOW.indexOf(name)] += far * by; }
/** How far he is laid back for a shot over the heads of others, 0 to 1: he goes up with the draw, stays there to see where the arrow goes, and comes down again. */
export const laidBack = (p: number) => ease((p - .3) / .2) * (1 - ease((p - .66) / .2));
/** Between these the bolt is in the hand. */
export const BOLT = [.88, .956];
/** On one knee behind his shield he winds the string back and then lays the bolt. Between the first two he winds, and from the third on he has a hand at the bolts. */
export const WINDING = [.09, .72, .77] as const; const TURNS = 4;
/** How far the cranks have come round by then, in radians from where the hands take them, how firmly the hands are on them, and how far the string is back. */
export const cranked = (p: number) => TURNS * 2 * Math.PI * clamp((p - WINDING[0]) / (WINDING[1] - WINDING[0]));
export const atCranks = (p: number) => ease((p - .045) / .04) * (1 - ease((p - WINDING[1] - .005) / .035));
export const wound = (p: number) => Math.min(1, 1.02 * cranked(p) / (TURNS * 2 * Math.PI));
/** Laying the bolt goes as at the end of a shot: which moment of that it is. */
export const laying = (p: number) => .834 + .166 * clamp((p - WINDING[2]) / (1 - WINDING[2]));
const clamp = (x: number) => Math.min(1, Math.max(0, x)), ease = (x: number) => { const u = clamp(x); return u * u * (3 - 2 * u); };
/** The pawl at every half turn, and the nut at the last. */
export const wheel = (was: number, now: number) => now < .05 || now < was ? undefined : was < WINDING[1] - .01 && now >= WINDING[1] - .01 ? 'latch' : Math.floor(cranked(was) / Math.PI) < Math.floor(cranked(now) / Math.PI) ? 'span' : undefined;
/** What is heard of them at work, and when: the bow bends, the steel is hauled back, the string drops behind the nut. */
const HEARD = { bow: [[.29, 'draw']], crossbow: [[.676, 'span'], [.812, 'latch']] } as const;
export const heard = (crossbow: boolean, was: number, now: number) => HEARD[crossbow ? 'crossbow' : 'bow'].find(([at]) => was < at && now >= at && now < at + .1)?.[1];

/** An arrow is let go a hand above the bow it is drawn on. Drawn, it leaves from the string and is on its true way after a few metres. */
export const SETTLES = 14;
export const under = (kind: string | null | undefined, age: number) => age < SETTLES && (kind === 'archer' || kind === 'longbow' || kind === 'bowman' || kind === 'orcbow' || kind === 'mountedArcher') ? .14 * (1 - age / SETTLES) : 0;

/** Neighbours do not keep time with each other: each reaches, draws and lowers a little sooner or later. Begins, leaves and ends when it did. */
export const tempo = (p: number, seed: number) => p < LOOSE ? p + (seed * 53 % 1 - .5) * .26 * Math.sin(Math.PI * p / LOOSE) : p + (seed * 71 % 1 - .5) * .22 * Math.sin(Math.PI * (p - LOOSE) / (1 - LOOSE));

/** Of the way the string is pulled back, how much the ends of the bow give. The rest of it they come together, so the string keeps its length. */
export const GIVE = .42;
/** The same for a wooden bow: its ends stay forward, so that the string stands in a sharp angle at the fingers. */
export const YIELD = .33;
export const together = (half: number, pull: number, give = GIVE) => Math.sqrt(half * half - ((1 - give) * pull) ** 2);
/** Told to the shader through bite: which bow it is and how far it is drawn. */
export const bentBow = (pull: number) => -150 + pull, bentSteel = (pull: number) => -170 + pull;
export const BEND = /* glsl */ `
if (iB.z < -140. && iB.z > -180.) {
  bool steel = iB.z < -160.;
  float pull = iB.z + (steel ? 170. : 150.), reach = steel ? .37 : .66, far = (steel ? position.x : position.z) / reach;
  far *= far;
  float give = steel ? ${GIVE} : ${YIELD}, slack = pull * (1. - give) / reach, inward = 1. - (1. - sqrt(max(0., 1. - slack * slack))) * far;
  if (steel) { transformed.z -= give * pull * far; transformed.x *= inward; } else { transformed.y += give * pull * far; transformed.z *= inward; }
}
if (iB.z < -180. && iB.z > -198.) { float along = clamp((position.z + .9) / 3.7, 0., 1.); transformed.y += (iB.z + 190.) * sin(along * 3.1416); }`;
