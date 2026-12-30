import { act } from './folkPoses.ts';
// How each person carries themself on the move, on top of the recorded stride: the lean, the shoulders against the hips, what the arms
// do with their load, and what is wrong with the legs of the dead. A function of who they are, their eased speed and the stride alone.
import { own } from './gait.ts';
import { ANIM } from '../../sim/tune.ts';
import { J, TP, TR, HP, RX, RZ, RE, RY, LX, LZ, LE, LY, WR, WL, SX, SYY, SZ, SR, GX, GY, GZ, GP, GW } from './people.ts';

const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, mix = (a: number, b: number, t: number) => a + (b - a) * t;
const seg = (p: number, a: number, b: number) => { const x = clamp((p - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
/** One of many lasting traits of a person, from 0 to 1. */
const trait = (seed: number, n: number) => { const x = Math.sin(seed * 917.3 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
const TRAINED = new Set(['footman', 'captain', 'guard', 'shield', 'axeman', 'knight', 'blackKnight', 'crossbow', 'archer', 'longbow', 'bowman', 'torch', 'crew', 'pikeman', 'griffinKnight', 'reliefCavalry', 'mountedArcher']);

/** Fills own for gait.ts. pace: the eased speed, for a person of ordinary size. brake: how hard they pull up. */
export function carriage(type: string, seed: number, pace: number, brake: number, loaded: boolean) {
  own.pitch = own.roll = own.wind = own.rock = own.wide = own.dip = own.nod = own.loll = own.warp = own.drag = own.stiff = own.drop = own.flat = own.limp = own.pump = own.quick = own.push = own.loose = 0; own.bad = -1; own.swing = 1;
  const go = seg(pace, .3, 1.4), run = seg(pace, 1.3, 2.3), a = trait(seed, 1), b = trait(seed, 2), c = trait(seed, 3), d = trait(seed, 4);
  // Whoever comes heavily needs more to stop.
  const heavy = type === 'siegeGiant' ? 2 : type === 'orc' || type === 'orcbow' ? 1.7 : TRAINED.has(type) ? 1.3 : 1; own.brake = brake * Math.max(1, heavy - .2); own.dip = .08 * brake * heavy; own.pitch = -.12 * brake * heavy;
  if (type === 'ladder') own.pump = .4 * go;
  // The dead limp on into whatever they do next, for as long as the stride takes to fade. Dropped at once, the hips would jump back from the lurch. So does the goblin that stops to light its fuse come up out of its stoop.
  if (loaded && type !== 'zombie' && type !== 'powderGoblin') return;
  if (type === 'orc' || type === 'orcbow') {
    // Low behind the axe, on wide feet. The orc's own stride already throws itself from shoulder to shoulder.
    own.pitch += (.06 + .12 * a) * go; own.nod = .62 * own.pitch; own.dip += .025 * b * go - .015 * run; own.wide = (.05 + .02 * c) * go + .02 * run;
    own.wind = (.08 + .12 * d) * go; own.rock = (.02 + .06 * b) * go;
  } else if (type === 'zombie') {
    own.bad = seed * 997 % 1 > .5 ? 1 : 0; // the same as in tread
    // One drags a leg, the next keeps it stiff and swings it round, and some do a little of both.
    own.drag = (.5 + .4 * b) * go; own.stiff = (.03 + (1 - b) * .07) * go; own.warp = (.24 + .16 * c) * go * (own.bad ? 1 : -1);
    own.drop = (.1 + .05 * d) * go; own.wind = (.05 + .2 * trait(seed, 5)) * go; own.wide = .02 * go; own.flat = 1 * go;
    own.pitch += mix(.04, .52, trait(seed, 6)) * go; own.roll = (own.bad ? -1 : 1) * (.09 + .16 * trait(seed, 7)) * go; own.rock = .1 * go;
    // Standing, it hangs its head of itself (zombiePoses.ts), so there is less to add.
    own.loll = (trait(seed, 8) < .5 ? -1 : 1) * (.24 * go + .4 * trait(seed, 9)); own.limp = .3 + .18 * trait(seed, 12); own.nod = mix(mix(-.15, -.3, go), .3, trait(seed, 10));
  } else if (type === 'siegeGiant') {
    // All that weight goes over on to each foot in turn, the knee gives under it, and the head comes after.
    own.pitch += .1 * go; own.nod = .3 * own.pitch; own.dip += .07 * go; own.wide = .07 * go; own.wind = .42 * go; own.rock = .66 * go; own.limp = .14 * go; own.loose = .75 * seg(pace, .1, .4);
  } else if (type === 'powderGoblin') {
    // The keg pulls him back and he pushes his nose out ahead of it.
    own.pitch += .08 * go; own.nod = .7 * own.pitch; own.wide = .04 * go; own.rock = .2 * go; own.quick = .5 * run;
  } else if (type === 'stealthGrappler') {
    own.pitch += .1 * go + .16 * run; own.nod = .8 * own.pitch; own.wind = .2 * go + .25 * run; own.rock = .05 * go; own.push = .3 * run;
  } else if (type === 'guard') {
    // His clips have the shoulders already as both hands leave them, with a spear in one and a board on the other. Only the man differs.
    own.pitch += (.01 + .04 * a) * go + .04 * b * run; own.nod = .7 * own.pitch; own.roll = (c - .5) * .05 * go; own.rock = .03 * b * go; own.swing = 0; own.loll = (trait(seed, 5) - .5) * .12 * go;
  } else if (TRAINED.has(type)) {
    // Four metres of ash are carried upright: whoever leans has the point in the ground.
    own.pitch += (.015 + .06 * a) * go + (.06 + .08 * b) * run - (type === 'pikeman' ? .17 * go : 0); own.dip -= (type === 'footman' ? .04 : .025) * run; if (type === 'footman') own.pitch -= .06 * run; /* his own run is bent and low enough */ own.nod = .5 * own.pitch; own.roll = (c - .5) * .07 * go;
    own.wind = (.14 + .12 * d) * go + .1 * run; own.rock = (.02 + .05 * b) * go; own.swing = 1 + (.25 + .9 * c) * go + (type === 'footman' ? 1.45 : 1.1) * run; own.loll = (trait(seed, 5) - .5) * .14 * go;
  }
}

/** What the arms do that the recording knows nothing of. Changes the pose J of somebody walking. amp: 0 standing to 1 at speed. gait: radians through the stride. */
export function carry(type: string, code: number, seed: number, amp: number, gait: number, time: number) {
  if (code !== ANIM.move || !amp) return;
  const go = seg(amp, .1, .7), a = trait(seed, 11) - .5, b = trait(seed, 12) - .5, st = Math.sin(gait);
  if (type === 'footman' || type === 'captain') {
    J[SX] += .05 * a * go; J[SYY] += (.07 * b - .035) * go; J[SR] += .5 * a * go;
    // The shield weighs on the arm: it sinks at every footfall a little after the hips, and goes to and fro with the shoulder.
    const run = seg(amp, .3, .9); J[SYY] += .07 * Math.cos(gait * 2 - .2) * run; J[SZ] += .11 * st * run; J[SR] += .22 * st * run;
    // At a run the arm hangs longer and the blade points at the ground ahead.
    const low = seg(amp, .3, .9); J[RX] = mix(J[RX], .02, low); J[RE] = mix(J[RE], -.55, low); J[WR] = mix(J[WR] + (.1 + .6 * b) * go, .42 + .3 * b - J[TP] - J[RX] - J[RE], low);
  } else if (type === 'axeman') {
    // At a run the axe across his chest goes from side to side with the shoulders and drops a little after every footfall.
    const run = go * act.run; J[GX] += .055 * st * run; J[GY] += .07 * Math.cos(gait * 2 - .5) * run; J[GP] += (.1 * b + .14 * Math.cos(gait * 2 - 1)) * run; J[GW] += (.2 * a + .3 * st) * run;
  } else if (type === 'troll') {
    // So much wood rocks on his shoulder, a little behind the step.
    J[GP] += .32 * Math.sin(gait - .7) * go;
  } else if (type === 'orc') {
    // Both hands low in front, the head of the axe out ahead at the height of the knee. Every step drives it, and it sinks and rises a little after the hips.
    const low = seg(amp, .25, .85);
    J[GX] = mix(J[GX], -.06 + .06 * st, low); J[GY] = mix(J[GY], .95 + .05 * a - .02 * st + .09 * Math.cos(gait * 2), low); J[GZ] = mix(J[GZ], .3 + .05 * st, low);
    J[GP] = mix(J[GP], -.24 + .2 * b + .1 * st + .16 * Math.cos(gait * 2 - .7), low); J[GW] = mix(J[GW], .72 + .3 * a + .16 * st, low);
  } else if (type === 'zombie') {
    const t = time * (1.1 + trait(seed, 13)) + seed * 60;
    for (let i = 0; i < 2; i++) {
      // Each arm has its own trouble: it hangs dead, it is held half up, or it reaches.
      // The one on the side of the bad leg always hangs, and none of them pumps to and fro as a runner's do.
      const how = i === +(seed * 997 % 1 > .5) ? 0 : trait(seed, 14 + i), limp = how < .25 ? 1 : 0, s = i ? 1 : -1, X = i ? LX : RX, E = i ? LE : RE, Z = i ? LZ : RZ;
      const up = limp ? -.25 + .3 * trait(seed, 16 + i) : how < .65 ? .55 + .35 * trait(seed, 16 + i) : 1.15 + .3 * trait(seed, 16 + i);
      J[X] = mix(J[X], -up + (limp ? .24 : .08) * Math.sin(gait - .9 - i * .8) * s + .07 * Math.sin(t + i * 2), go);
      J[E] = mix(J[E], limp ? -.42 - .2 * trait(seed, 18 + i) + .5 * Math.sin(gait - 2 - i * .8) * s : how < .65 ? -1.15 : -.35, go); J[Z] = mix(J[Z], s * (.08 + .22 * trait(seed, 20 + i)), go);
      J[i ? LY : RY] = 0; J[i ? WL : WR] = mix(J[i ? WL : WR], limp ? .1 : .7, go);
    }
    J[HP] += .06 * Math.sin(t) * go; J[TR] += .04 * Math.sin(t * .7) * go;
  }
}
