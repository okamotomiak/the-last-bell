// People on fire. Whoever is burnt once slaps at the place, whoever stands in burning oil or is burnt again and again is alight from head to foot,
// and whoever dies of it goes on burning where they fall. Read from the recorded burns at one tick, so a replay, a pause and a jump show the same.
// Nothing here changes the battle.
import { clamp, hash } from '../../sim/math.ts';
import { ANIM, HZ } from '../../sim/tune.ts';
import type { Part, Wound } from '../../sim/wounds.ts';
import { GL, GR, HP, HW, HY, J, LE, LH, LK, LX, LZ, RE, RH, RK, RX, RZ, seg, TP, TR, TY } from './people.ts';

/** All in ticks. again: a second burn this soon after the first means that they are in the fire and not beside it. */
export const BURNS = { catches: .3 * HZ, singed: 1.5 * HZ, alight: 3.6 * HZ, out: 1 * HZ, corpse: 11 * HZ, dies: 5 * HZ, again: 2.6 * HZ } as const;

export interface Blaze {
  /** how big the flames over the whole body are, 0 to 1 */ fire: number;
  /** the same of the small ones on the one place that was burnt last */ singe: number; part: Part;
  /** how black they are by now, 0 to 1 */ char: number;
  /** ticks since the burn that killed them */ dead?: number;
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const OIL = /^(oil|slick)-/, ease = (u: number) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
const lasts = (t: number, long: number, out: number, catches: number = BURNS.catches) => t < 0 || t > long ? 0 : ease(t / catches) * ease((long - t) / out);

/** How somebody burns at a tick, or nothing. */
export function ablaze(wounds: readonly Wound[] | undefined, tick: number): Blaze | undefined {
  if (!wounds?.length) return undefined;
  let out: Blaze | undefined, before = -1e9;
  for (const w of wounds) {
    // A keg of their own blows them to pieces, that is no fire to run about in.
    if (w.how !== 'burn' || w.old || w.by === w.id) continue; if (w.tick > tick) break;
    const t = tick - w.tick, full = !!w.last || OIL.test(w.by) || w.tick - before <= BURNS.again; before = w.tick;
    out ??= { fire: 0, singe: 0, part: 'body', char: 0 }; if (w.part !== 'shield') out.part = w.part;
    if (w.last) out.dead = t;
    if (full) out.fire = Math.max(out.fire, w.last ? lasts(t, BURNS.corpse, BURNS.dies) : lasts(t, BURNS.alight, BURNS.out));
    else out.singe = Math.max(out.singe, lasts(t, BURNS.singed, .5 * HZ));
    out.char = Math.max(out.char, w.last ? mix(.35, .74, seg(t, 0, BURNS.corpse * .6)) : full ? .4 * seg(t, 0, HZ) * (1 - seg(t, 12 * HZ, 30 * HZ)) : 0);
  }
  return out && (out.fire > .001 || out.singe > .001 || out.char > .001) ? out : undefined;
}

/** Busy with their hands, and they go on with it although they burn: they only jerk about. */
const BUSY = new Set<number>([ANIM.strike, ANIM.shoot, ANIM.throw, ANIM.sweep, ANIM.shield, ANIM.capture]);
/** Nobody lets go of a ladder or a rope. */
const HOLDS = new Set<number>([ANIM.climb, ANIM.crawl, ANIM.vault, ANIM.leap, ANIM.roof, ANIM.pull]);
/** The dead feel nothing, and stone does not burn. */
const NUMB = new Set(['zombie', 'golem']);
/** How much of the trunk and the arms the fire has to itself. */
export const torn = (b: Blaze | undefined, type: string, code: number) => !b || NUMB.has(type) || HOLDS.has(code) ? 0 : (BUSY.has(code) ? .22 : 1) * Math.max(b.fire, b.singe * .8);

/** Adds it to the pose of somebody on his feet. */
export function burning(b: Blaze, type: string, code: number, time: number, seed: number, /** 0 standing, 1 running */ amp: number, rides: boolean) {
  const all = torn(b, type, code); if (all < .01) return;
  const a = time * 10.5 + seed * 40, s = Math.sin(a), c = Math.cos(a), far = b.fire >= b.singe * .8, k = (i: number, v: number) => { J[i] += (v - J[i]) * all; };
  J[GR] *= 1 - all; J[GL] *= 1 - all;
  if (!far) { // one hand beats at the place, and he looks at it
    const arm = b.part.startsWith('arm'), leg = b.part.startsWith('leg'), left = b.part === 'armL' || b.part === 'legL' || b.part === 'body', side = left ? 1 : -1;
    const X = left ? RX : LX, E = left ? RE : LE, Z = left ? RZ : LZ, slap = .5 + .5 * Math.sin(a * 1.7);
    k(X, (leg ? -.35 : -.95) - .3 * slap); k(E, (leg ? -.35 : -1.5) + .45 * slap); k(Z, side * (leg ? .1 : .42));
    if (arm) { k(left ? LX : RX, -.55); k(left ? LE : RE, -1.1); }
    J[TP] += (leg ? .42 : .14) * all; J[HP] += .3 * all; J[HW] += .35 * side * all; J[TY] += .12 * s * all; return;
  }
  // Now he throws his arms up, now he beats at himself, and never both arms alike.
  const wild = .5 + .5 * Math.sin(a * .31 + seed * 9), r = mix(-.95, -2.15, wild), l = mix(-2, -1.05, wild);
  k(RX, r - .65 * s); k(LX, l + .65 * Math.sin(a + 1)); k(RE, mix(-1.45, -.5, wild) - .4 * c); k(LE, mix(-.55, -1.5, wild) + .4 * Math.cos(a + 1.3));
  k(RZ, mix(.2, -.75, wild) - .25 * c); k(LZ, mix(.75, -.2, wild) + .25 * s);
  J[TP] += all * (.1 + .17 * Math.sin(a * .47)); J[TR] += all * .2 * Math.sin(a * .39 + 2); J[TY] += all * .42 * Math.sin(a * .55);
  J[HP] += all * (-.34 + .24 * Math.sin(a * .8)); J[HW] += all * .38 * Math.sin(a * .63 + 1);
  const still = rides || BUSY.has(code) ? 0 : all * (1 - amp); // on the spot he stamps about
  if (still) { const R = Math.max(0, Math.sin(a * .8)), L = Math.max(0, -Math.sin(a * .8)); J[RH] -= .55 * R * still; J[RK] += 1.05 * R * still; J[LH] -= .55 * L * still; J[LK] += 1.05 * L * still; J[HY] -= .03 * still; }
}

/** Adds it to somebody who went down burning: he writhes, less and less, and then the heat draws his arms and knees in. */
export function writhes(b: Blaze, type: string, time: number, seed: number) {
  if (b.dead === undefined || NUMB.has(type)) return;
  const t = b.dead / HZ, by = seg(t, .25, .7) * (1 - ease(seg(t, 1.5, 3.4))), a = time * 9 + seed * 40, curl = ease(seg(t, 2, 5)), s = Math.sin(a), c = Math.cos(a);
  J[TR] += by * .24 * Math.sin(a * .5); J[TY] += by * .3 * Math.sin(a * .6); J[HW] += by * .4 * s;
  J[RX] -= by * (.5 + .5 * s); J[LX] -= by * (.5 - .5 * c); J[RE] -= by * (.45 + .35 * c); J[LE] -= by * (.45 + .35 * s);
  J[RH] -= by * .5 * Math.max(0, s); J[RK] += by * .95 * Math.max(0, s); J[LH] -= by * .5 * Math.max(0, -s); J[LK] += by * .95 * Math.max(0, -s);
  J[RE] += curl * (-1.35 - J[RE]) * .7; J[LE] += curl * (-1.45 - J[LE]) * .7; J[RH] -= .22 * curl; J[RK] += .42 * curl; J[LH] -= .12 * curl; J[LK] += .28 * curl;
}

/** Where flames stand on somebody with a skeleton: the bone, how far along it, how big, and how wide. The first ones matter most. */
export const SPOTS = [[0, .34, 1, .2], [0, .08, .85, .18], [3, -.12, .6, .1], [7, -.12, .6, .1], [1, .1, .55, .1], [4, -.24, .62, .11], [8, -.24, .62, .11]] as const;
const AT: Partial<Record<Part, number>> = { body: 0, armR: 2, armL: 3, head: 4, legR: 5, legL: 6 };
/** Calls back for every flame: bone, how far up it, strength, width, and its number. */
export function flamesOn(b: Blaze, few: boolean, seed: number, each: (bone: number, y: number, k: number, r: number, n: number) => void) {
  if (b.fire > .02) { for (let i = 0; i < (few ? 3 : SPOTS.length); i++) { const [bone, y, k, r] = SPOTS[i]; each(bone, y, .58 * k * b.fire * (.85 + .3 * hash(Math.floor(seed * 997), i)), r, i); } return; }
  const i = AT[b.part] ?? 0; if (b.singe > .02) each(SPOTS[i][0], SPOTS[i][1], .5 * b.singe, .08, i);
}
