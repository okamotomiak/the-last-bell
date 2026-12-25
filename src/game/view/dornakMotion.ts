// The Dornak as it is drawn: a slow four-beat walk under a great weight, the ram, the kneeling and the fall, and the deck its riders
// stand on. The shape is on the same skeleton as the dog and the bear, and the paws are planted by the same footfalls.
// Everything comes from the recording and the tick, so any moment can be drawn from cold.
import * as T from 'three';
import { hash } from '../../sim/math.ts';
import { BEHIND, BUCKLES, descent, DECK, DEED, DORNAK_POSE, DOWN, FALLS, KNEELS, LANDS, type Deed } from '../../sim/dornak.ts';
import { ANIM, HZ, QP, QS, STRIDE, type BodyMeta } from '../../sim/tune.ts';
import type { Wound } from '../../sim/wounds.ts';
import { frameAt, pose, POSE as NUMBERS, type Index, type Recording } from '../recording.ts';
import { Closeup } from './closeup.ts';
import { loader, Retry } from './gltf.ts';
import { animalModel, BeastRig, newPose, type AnimalModel, type Body } from './beastRig.ts';
import { PawTrack } from './beastGait.ts';
import { add, carry, lift } from './beastPose.ts';
import { BOARD, breakable, HIGH, PARTS } from './dornakDeck.ts';
import { brace, over as climbing, postAt, RAIL, RUNGS, rungs, sway, type Under } from './dornakCrew.ts';
import type { BloodHistory } from './blood.ts';
import type { Noise } from './gait.ts';
import type { Walk } from './people.ts';
import { LOOSE } from './shooting.ts';
import { WorkPose } from './work.ts';
import { coat } from './wildlife.ts';

const { smoothstep: s, clamp } = T.MathUtils, TAU = Math.PI * 2;
/** Up to 1 between a and b and back to 0 between c and d. */
const swell = (t: number, a: number, b: number, c: number, d: number) => s(t, a, b) * (1 - s(t, c, d));
const NAME = new Map(Object.entries(DORNAK_POSE).map(([k, v]) => [v, k as keyof typeof DORNAK_POSE]));
type Shape = NonNullable<Parameters<typeof add>[2]>;
/** Named poses. The snout is `jaw`: above 0 it curls in under the head, below 0 it is raised. */
const POSE: Record<'back' | 'drive' | 'low' | 'high' | 'roar' | 'graze' | 'flinch', Shape> = {
  back: { y: -.36, z: -1.2, pitch: -.36, flex: .3, neck: .42, head: .46, jaw: 1.5, ears: .8, tail: -.84 },
  drive: { y: -.12, z: .56, pitch: .075, flex: -.16, neck: .13, head: .2, jaw: 1.7, ears: 1, tail: .5 },
  low: { y: -.08, pitch: .02, neck: .26, head: .3, jaw: 1.1, ears: .8 },
  high: { y: .03, z: .1, pitch: -.05, neck: -.2, head: -.36, jaw: .5, ears: .8 },
  roar: { y: .02, z: -.12, pitch: -.07, flex: -.08, neck: -.24, head: -.42, jaw: -2.1, ears: .6, tail: .3 },
  graze: { y: -.05, z: .04, pitch: .035, neck: .34, head: .3, jaw: .1 },
  flinch: { y: -.05, z: -.06, x: .05, bend: -.1, neck: .1, headYaw: -.22, headRoll: .1, jaw: .8, ears: 1 },
};
/** How far it lies over in the end, how many seconds after its flank its head strikes the ground, and how far out from its middle the boards lie. */
const LEANS = 1.52, NODS = .2, CLEAR = 1.35;
/** How long the platform takes to break up, in seconds. */
const BREAKS = 13 / HZ;
/** How far whoever it throws as it dies is carried up over the low rail, in metres. */
const LEAP = .75;
/** How far its legs have stopped propping it up. They give way under it at the end of the fall, so that it is the trunk that strikes the ground. */
const slack = (dead: number) => s(dead, FALLS / HZ - .4, FALLS / HZ);
/** A foreleg folded under it, standing on the wrist, and a leg lying loose. Out, up, forward, heel, toes. */
const KNELT: [number, number, number, number, number] = [.03, .3, -.3, 2.3, .3];

/** So many ticks after he lets go of the scales a rider has his bow in his hand again and his arm down. */
const FETCH = 50;
const still = [0, 1, 2, 3].map(() => new Float64Array(4)), shift = still.map(v => v.slice());
const p = newPose(), up = new T.Vector3(0, 1, 0), point = new T.Vector3(), one = new T.Vector3(1, 1, 1), turnQ = new T.Quaternion(), tiltQ = new T.Quaternion(), ahead = new T.Vector3(0, 0, 1), right = new T.Vector3(1, 0, 0), dir = new T.Quaternion(), M = new T.Matrix4(), M2 = new T.Matrix4(), M3 = new T.Matrix4(), euler = new T.Euler();
const codeAt = (r: Recording, i: number, slot: number) => { const f = r.frames[i]; return f && slot < f.n ? f.xf[slot * STRIDE + 8] * 2 / QS : -1; };
const deedOf = (aux: number): Deed | undefined => { const k = NAME.get(Math.floor(aux + 1e-3)); return k && k in DEED ? k as Deed : undefined; };
/** How far it has knelt by its pose code, exactly as the rules have it. */
const bent = (aux: number) => { const k = deedOf(aux), u = clamp(aux - Math.floor(aux + 1e-3), 0, 1), e = u * u * (3 - 2 * u); return k === 'kneel' ? e : k === 'rise' ? 1 - e : 0; };

/** How far its neck is driven back into its shoulders by a blow of its head. */
let jammed = 0;
function jam(rig: BeastRig) { if (jammed > .001) (['neck1', 'neck2', 'head', 'jaw', 'earL', 'earR'] as const).forEach((n, i) => { rig.at[rig.id[n]].addScaledVector(ahead, -jammed * [.13, .28, .4, .4, .4, .4][i]); }); }
/** How far its front end is off the ground in a stomp. It goes up slowly and comes down in a sixth of a second. */
const reared = (u: number) => s(u, .14, .38) * (1 - clamp((u - .43) / (LANDS - .44), 0, 1) ** 2);
/** One deed, `u` of the way through, showing as `w`. */
function act(rig: BeastRig, k: Deed, u: number, w: number, side: number) {
  const t = u * DEED[k] / HZ;
  if (k === 'ram') {
    // Back over the hind legs, head down, then through the forelegs. The blow runs back along the body and rocks the platform.
    // It is fastest as it strikes: the wall stops it, not its own legs.
    const surge = clamp((u - .37) / (LANDS - .37), 0, 1) ** 2.3;
    add(p, rig, POSE.back, w * (.8 * s(u, .03, .28) + .2 * s(u, .2, .4)) * (1 - surge)); add(p, rig, POSE.drive, w * surge * (1 - s(u, .68, .92)));
    // It goes through the body from behind: the haunches heave up first, then the back opens, and the brow stays down: the horns go in, not the nose.
    const heave = w * swell(u, .35, .45, .46, LANDS), whip = w * swell(u, .42, .505, .51, LANDS); p.pitch += .22 * heave; p.flex += .16 * heave - .18 * whip; p.neck -= .06 * whip; p.head += .06 * whip; p.tail += .1 * heave;
    const q = t - LANDS * DEED.ram / HZ;
    if (q > 0) {
      const ring = (late: number, fast: number, dies: number) => q < late ? 0 : Math.exp(-(q - late) * dies) * Math.sin((q - late) * fast);
      // First the skull stops and all that is behind it comes on: the neck is driven back between the shoulders with the brow still down, the chest sinks between the forelegs, and the hump and the rump ride up over it.
      const crush = w * s(q, 0, .06) * (1 - s(q, .1, .38)); jammed = crush; p.z += .24 * crush; p.y -= .06 * crush; p.flex += .34 * crush; p.pitch += .18 * crush; p.neck -= .62 * crush; p.head += .3 * crush; p.neckYaw += side * .2 * crush; p.headYaw -= side * .22 * crush; p.headRoll += side * .26 * crush; p.tail -= .25 * crush;
      p.z -= w * (.3 * ring(.08, 13, 5) + .34 * swell(q, .1, .26, .5, 1)); p.breath += w * .045 * (swell(q, .3, .5, .55, .8) - swell(q, .6, .8, .85, 1)); p.neck -= w * .34 * ring(.07, 13, 5); p.head -= w * .3 * ring(.1, 13, 5);
      p.flex += w * .26 * ring(.05, 16, 5); p.pitch += w * .1 * ring(.03, 15, 4.5); p.y += w * .1 * ring(.05, 19, 5);
      // then it shakes the blow out of its skull, slower and slower
      const shake = w * swell(q, .38, .55, .62, 1.02) * Math.sin((q - .38) * 19); p.headRoll += .3 * shake; p.headYaw += .16 * shake; p.neckYaw += .09 * shake; p.jaw += .3 * shake;
      // The tail comes on after everything else and whips, up and round, the tip last.
      p.tail -= w * .7 * ring(.05, 11, 4); p.curl -= w * .4 * ring(.13, 11, 4); { const whip = w * side * (1 - s(u, .8, 1)); p.tailYaw += whip * .85 * ring(.08, 9, 2.4); rig.lash += whip * .55 * ring(.24, 9, 2.2); }
    }
  } else if (k === 'toss') {
    // Down to one side, up and across with the whole neck behind it.
    const load = swell(u, .04, .34, .4, LANDS), through = swell(u, .42, .62, .7, .96), a = side * (load - through);
    add(p, rig, POSE.low, w * load); add(p, rig, POSE.high, w * through);
    p.headYaw += w * .5 * a; p.neckYaw += w * .34 * a; p.headRoll -= w * .3 * a; p.bend += w * .13 * a; p.roll += w * .035 * a; p.x -= w * .08 * a; p.tailYaw -= w * .5 * a;
  } else if (k === 'tail') {
    // Its hips and its head go one way as the tail is drawn the other, then it all comes round at once, the tip last. It swings back past the middle and settles.
    const load = swell(u, .04, .3, .4, .52), through = swell(u, .42, .6, .68, .9), a = w * side * (load - through), b = w * side * (swell(u, .08, .34, .44, .55) - swell(u, .47, .63, .7, .94)), q = u < .72 ? 0 : (u - .72) * 14, ebb = w * side * Math.exp(-q * .7) * Math.sin(q);
    p.y -= .06 * w * (load + through); p.x += .12 * a; p.bend -= .2 * a; p.twist += .05 * a; p.roll += .05 * a; p.headYaw += .34 * a; p.neckYaw += .24 * a; p.jaw += .5 * w * through;
    p.tailYaw += 1.45 * b - .3 * ebb; rig.lash += .8 * b - .2 * ebb; p.tail += .14 * w * (load + through); p.curl -= .2 * w * through;
  } else if (k === 'stomp') {
    // It sinks, throws its whole front end up over the hind legs, hangs there a moment and comes down with all of it.
    const crouch = swell(u, .02, .12, .16, .28), up = reared(u), q = t - LANDS * DEED.stomp / HZ, ring = q < 0 ? 0 : Math.exp(-q * 6) * Math.sin(q * 17), sink = q < 0 ? 0 : Math.exp(-(((q - .05) / .09) ** 2));
    p.y += w * (.17 * up - .09 * crouch - .1 * sink); p.z -= w * .3 * up; p.pitch -= w * (.33 * up - .05 * crouch); p.flex -= w * .1 * up;
    p.neck -= w * (.24 * up - .2 * crouch - .3 * ring); p.head -= w * (.12 * up - .1 * crouch - .3 * ring); p.jaw += w * (.9 * up - .6 * ring); p.ears += w * .7 * up; p.tail -= w * (.3 * up + .4 * ring); p.curl -= w * .25 * ring; p.pitch += w * .05 * ring;
  } else if (k === 'bellow') {
    const breath = swell(u, 0, .16, .18, .3), cry = swell(u, .14, .3, .7, .97), shake = cry * Math.sin(t * 15);
    p.breath += w * .035 * breath; p.head += w * .16 * breath; p.neck += w * .12 * breath;
    add(p, rig, POSE.roar, w * cry); p.headYaw += w * .07 * shake; p.headRoll += w * .05 * shake; p.jaw += w * .25 * cry * Math.sin(t * 19); p.breath -= w * .02 * cry;
  } else if (k === 'settle') {
    // It shakes itself from the head back, blows out its breath and lets its head sink.
    const wave = (late: number) => swell(t, late, late + .15, .7 + late, 1.15 + late) * Math.sin((t - late) * 21);
    p.headRoll += w * .3 * wave(.1); p.headYaw += w * .1 * wave(.1); p.twist += w * .07 * wave(.24); p.roll += w * .035 * wave(.28); p.tailYaw += w * .7 * wave(.42);
    add(p, rig, POSE.graze, w * .75 * swell(u, .52, .74, .84, 1)); p.jaw += w * .5 * swell(u, .5, .7, .8, 1) * (1 + .4 * Math.sin(t * 30)); p.breath -= w * .03 * swell(u, .5, .62, .7, .95);
  } else {
    // Down: one front knee, the other, and only then the haunches, with the platform tipping after them. Up is the same way back: the haunches heave first.
    const v = k === 'rise' ? 1 - u : u, e = v * v * (3 - 2 * v), knee = [s(v, .04, .27), s(v, .2, .45)], front = (knee[0] + knee[1]) / 2, hind = s(v, .47, .93), ahead = front - hind, heave = k === 'rise' ? swell(u, 0, .12, .3, .5) + swell(u, .5, .68, .75, .97) : 0;
    p.y -= w * KNEELS * (front + hind) / 2; p.pitch += w * .3 * ahead; p.roll += w * .11 * (knee[0] - knee[1]) * rig.limbs[0].side; p.z -= w * .1 * e;
    p.neck += w * (.12 * e - .2 * ahead - .1 * heave); p.head += w * (.1 * e - .16 * ahead - .06 * heave); p.jaw += w * 1.3 * e * e * e; p.breath += w * .03 * heave; p.tail += w * (.25 * ahead - .1 * heave); // the snout is tucked in, clear of what stands before it
    for (let i = 0; i < 2; i++) { lift(p, rig, i, KNELT, w * knee[i]); p.paw[i][1] += w * .16 * Math.sin(Math.PI * knee[i]); }
  }
}
/** Down on its knees it waits: the ribs go slowly out and in, the head sinks with each breath out, and now and then head and tail are laid another way. */
function rest(w: number, time: number) {
  const air = Math.sin(time * TAU / 3.4), n = Math.floor(time / 2.7), lay = (k: number) => hash(n - 1, k) + (hash(n, k) - hash(n - 1, k)) * s(time / 2.7 - n, .1, .5) - .5;
  p.breath += w * .1 * air; p.y += w * (.05 + .05 * air); p.pitch -= w * .025 * air; p.roll += w * .03 * (lay(6) + .3 * air); p.neck -= w * .11 * air; p.head += w * (.14 * Math.sin(time * TAU / 3.4 - .7) + .16 * lay(1)); p.headYaw += w * .3 * lay(2); p.headRoll += w * .2 * lay(3); p.tailYaw += w * .6 * lay(4); p.curl += w * .3 * lay(5);
}
/** Seconds until its chest has fallen to the ground, and how long the fall takes. */
export const CHEST = .37; const DROPS = .34;
/** Its death, `t` seconds in. Its legs give way one after another, fore before hind and the low side first, it goes over on its `side`, and head and tail come down last. */
function fall(rig: BeastRig, t: number, side: number, seed: number) {
  const b = BUCKLES / HZ, f = FALLS / HZ, front = clamp((t - .03) / DROPS, 0, 1) ** 1.8, hind = s(t, b * .8, f * .72), flat = s(t, f * .8, f), rest = s(t, f, f + 1.1);
  // One roll from the first knee to the ground: the low side gives and the platform tips with it, then its own weight takes it over, faster and faster.
  const over = .33 * s(t, .04, .85) + .67 * clamp((t - .5) / (f - .5), 0, 1) ** 2.9;
  for (const k of ['x', 'z', 'yaw', 'roll', 'flex', 'bend', 'twist', 'neck', 'neckYaw', 'head', 'headYaw', 'headRoll', 'jaw', 'tail', 'tailYaw', 'curl', 'breath'] as const) p[k] *= 1 - front;
  p.y *= 1 - front; p.pitch *= 1 - front;
  // The forelegs fold with the blow: the chest falls, hits the ground and gives, while the hind legs still hold the rump up. No deeper than the ground: draw() would lift it by as much, feet and all. The head is flung up as the neck falls away under it, and slams down after.
  const dive = front * (1 - hind), hit = t - .03 - DROPS, thud = hit > 0 ? Math.exp(-hit * 7) * Math.sin(hit * 17) : 0, flung = swell(t, .03, DROPS * .8, DROPS + .02, DROPS + .2);
  p.y += .06 * thud; p.pitch += .12 * dive - .04 * thud; p.flex += .12 * thud; p.neck -= .3 * flung + .4 * dive; p.head -= .25 * flung; p.breath -= .05 * thud; p.tail += .5 * flung;
  // A groan of effort half way: it tries to come up again and cannot.
  const try1 = swell(t, b * .9, b * 1.5, b * 1.6, f * .72);
  p.y -= .5 * front + .42 * hind - .1 * try1; p.pitch += .2 * front - .2 * hind - .05 * try1; p.neck += .04 * front - .18 * try1; p.head += .02 * front - .3 * try1;
  p.z += .16 * front; p.jaw += .7 * front - 1.1 * flat;
  for (let i = 0; i < 2; i++) { const late = rig.limbs[i].side === side ? 0 : .13; lift(p, rig, i, KNELT, s(t, late, DROPS + late)); }
  // For a moment three legs hold it, then two: the weight lurches over each that has gone.
  const lurch = swell(t, .04, .3, .4, .75) + .7 * swell(t, b * 1.1, b * 1.7, b * 1.8, f * .66); p.roll -= side * .07 * lurch; p.x += side * .1 * lurch; p.twist -= side * .1 * swell(t, b * 1.1, b * 1.7, b * 1.8, f * .66);
  // Over: the back goes out to the low side and down until the shoulder and the platform meet the ground.
  const q = t - f, bounce = q > 0 ? Math.exp(-q * 5) * Math.sin(q * 15) : 0;
  p.roll -= side * (LEANS * over - .07 * bounce); p.x += side * .8 * over; p.y += .14 * over + .09 * Math.max(0, bounce); p.breath -= .05 * Math.max(0, bounce);
  // The neck trails the falling body a little, sinks with it faster and faster in one flow and strikes the ground a moment later than the shoulder.
  const drag = .6 * s(over, .05, .5) * (1 - s(q, -.6, -.1)), slap = q > NODS ? Math.exp(-(q - NODS) * 9) * Math.sin((q - NODS) * 22) : 0, down = clamp((q + .5) / (NODS + .5), 0, 1) ** 5;
  p.neckYaw += side * (.3 * down - .2 * drag - .05 * slap); p.headYaw += side * (.3 * down - .24 * drag - .08 * slap); p.headRoll -= side * (.12 * down - .06 * slap); p.neck += .62 * down - .1 * drag - .11 * slap; p.head -= .1 * slap; p.twist -= side * .08 * swell(over, .1, .6, .7, 1);
  // As it goes over, its feet are swept off the ground on the side of its belly. The two underneath lie along the grass, the two on top come down on them, slack, and kick a last time.
  for (let i = 0; i < 4; i++) {
    const paw = p.paw[i], low = rig.limbs[i].side === side, w = s(over, low ? .3 : .2, low ? .85 : .95), fore = i < 2, drop = clamp((t - f + (fore ? -.12 : .1)) / .45, 0, 1) ** 2, kick = Math.exp(-(((t - f - .55 - i * .11) / .16) ** 2)) * .12;
    const to = low ? [-1.5, .02 + (fore ? .32 : .24) * slack(t), fore ? .3 : .12, .3, .3] : [-1.46, .85 - .55 * drop, (fore ? -.1 : .35) + kick, .6, .5];
    paw[0] += (p.x + side * to[0] - paw[0]) * w; paw[1] += (to[1] - paw[1]) * w; paw[2] += (rig.home[i].z + to[2] - paw[2]) * w; paw[3] += (to[3] - paw[3]) * w; paw[4] += (to[4] - paw[4]) * w; paw[6] += -paw[6] * w;
  }
  rig.tip = -side * LEANS * s(over, .2, 1);
  // The tail stands off from the fall, then drops and slaps the ground.
  p.tail += .19 * rest - .42 * hind * (1 - flat); p.tailYaw += side * (.55 * swell(t, f * .5, f, f + .1, f + .6) - .42 * s(t, f + .1, f + .62) + .06 * Math.exp(-Math.max(0, t - f - .62) * 7) * Math.sin(Math.max(0, t - f - .62) * 20));
  const breath = (at: number, deep: number) => deep * Math.exp(-(((t - at) / .42) ** 2));
  p.breath += breath(f + 1.5, .04) + breath(f + 3.6, .025) * (hash(seed * 97, 2) > .3 ? 1 : 0);
}

/** The platform `t` seconds after the death blow. Its straps slip as the beast goes over, so its low rail meets the ground just as the flank does. Then it bursts:
 *  every board and post flies off on its own, turns over in the air and lies flat where it comes down. Returns whether it has burst. */
function wreck(rig: BeastRig, t: number, side: number, seed: number, ground: number) {
  const back = rig.id.spine2, deck = rig.id.deck, crushed = t - FALLS / HZ + 1 / HZ; if (deck === undefined) return false;
  const slip = clamp((t - FALLS / HZ) / .34 + 1, 0, 1) ** 2, D = rig.at[deck], Dq = rig.turn[deck];
  tiltQ.setFromAxisAngle(ahead, -side * .16 * slip); Dq.copy(rig.turn[back]).multiply(tiltQ); D.copy(rig.rest[deck]).sub(rig.rest[back]).applyQuaternion(rig.turn[back]).add(rig.at[back]);
  if (slip) { // down the flank, as far as there is room under it
    let low = Infinity; for (const x of [.8, -.8]) for (const y of [-.05, HIGH]) for (const z of [1, -1]) low = Math.min(low, O.set(x, y, z).applyQuaternion(Dq).y); O.set(side, 0, 0).applyQuaternion(Dq);
    if (O.y < -.2) D.addScaledVector(O, Math.min(1.2, Math.max(0, D.y + low - ground) / -O.y) * slip);
  }
  const burst = crushed > 0;
  for (let i = 0; i < PARTS.length; i++) {
    const { half } = PARTS[i], j = rig.id[BOARD[i]], at = rig.at[j], turn = rig.turn[j], h = (k: number) => hash(seed * 97 + i * 5, k); at.copy(PARTS[i].at).applyQuaternion(Dq).add(D); turn.copy(Dq);
    // it breaks up from the rail that lies underneath, and the last board comes away a third of a second after the first
    const late = clamp(.5 - side * PARTS[i].at.x / 1.48 + .2 * (h(11) - .5), 0, 1), q = crushed - BREAKS * late; if (q <= 0) continue;
    // thinnest side up, its length wherever it swung to
    const thin = half.x < half.y ? half.x < half.z ? 0 : 2 : half.y < half.z ? 1 : 2, long = half.x > half.z ? half.x > half.y ? 0 : 1 : half.z > half.y ? 2 : 1, lie = ground + half.getComponent(thin) + .012 * (i % 4);
    const y0 = Math.max(at.y, lie), vy = (.5 + 2 * h(1)) * (1 - .9 * late) - 2.6 * late, T1 = (vy + Math.sqrt(vy * vy + 19.6 * (y0 - lie))) / 9.8, u = Math.min(1, q / T1), after = Math.max(0, q - T1), slide = Math.min(q, T1) + .09 * (1 - Math.exp(-9 * after));
    // the way it flies: out from the flank and off to the nearer end, so the middle is left to those who fell there
    const z0 = at.z - D.z, end = Math.sign(z0 || h(2) - .5), sway = h(5) * 3 - 1.5, far = side * at.x - CLEAR - half.getComponent(long) * Math.cos(sway), vx = (far < 0 ? -far / T1 + 1.7 * h(3) ** 2 : .1 + 1.5 * h(3) ** 2 - .35 * far) + 1.4 * late, vz = end * (.2 + 2.4 * h(4)) + (Math.abs(z0) < .7 ? end * (.75 - Math.abs(z0)) / T1 : 0);
    dir.setFromEuler(euler.set(0, sway + (long === 0 ? 0 : Math.PI / 2 * Math.sign(h(6) - .5)), 0)); turnQ.setFromAxisAngle(ahead, 0);
    if (thin === 0) turnQ.setFromAxisAngle(ahead, Math.PI / 2 * side); else if (thin === 2) turnQ.setFromAxisAngle(right, Math.PI / 2); dir.multiply(turnQ);
    const wide = () => Math.abs(O.set(0, 0, 0).setComponent(long, half.getComponent(long)).applyQuaternion(turn).x), in0 = side * at.x - wide(); turn.slerp(dir, u * u * (3 - 2 * u)); O.set(0, 0, 0).setComponent(long, 1); if (u < 1) turn.multiply(turnQ.setFromAxisAngle(O, TAU * u * Math.round(h(7) * 3 - 1.5)));
    // one end comes down first and the board claps down after it
    const rock = Math.exp(-after * 7) * Math.sin(Math.min(q, T1) / T1 * Math.PI / 2) * .3 * (h(8) - .5) * Math.cos(after * 24) * (after > .5 ? 0 : 1); if (rock) turn.premultiply(tiltQ.setFromAxisAngle(right, rock));
    at.x += side * vx * slide; at.z += vz * slide; const w = Math.min(q, T1); at.y = Math.max(lie, y0 + vy * w - 4.9 * w * w);
    M.makeRotationFromQuaternion(turn); const e = M.elements, deep = Math.abs(e[1]) * half.x + Math.abs(e[5]) * half.y + Math.abs(e[9]) * half.z, hop = after ? .07 * Math.exp(-after * 9) * Math.abs(Math.sin(after * 17)) * (.4 + h(9)) : 0; at.x = side * Math.max(side * at.x, wide() + in0 + (CLEAR - in0) * Math.min(1, 4 * u)); // neither end of it swings in through the back
    at.y = Math.max(at.y, ground + deep + .012 * (i % 4)) + hop;
  }
  return burst;
}
/** Shows the platform whole, or the boards it has come apart into. */
function planks(mesh: AnimalModel, rig: BeastRig, burst: boolean, /** seconds since it burst */ t = 9) {
  const gone = (j: number) => { const e = mesh.skeleton.bones[j].matrixWorld.elements; for (let k = 0; k < 11; k++) e[k] = 0; };
  // its rail is crushed flat and its floor folds up while the boards come away from it one after the other
  if (burst && t < BREAKS) { const e = mesh.skeleton.bones[rig.id.deck].matrixWorld.elements, left = 1 - t / BREAKS; for (let k = 0; k < 3; k++) { e[k] *= Math.sqrt(left); e[4 + k] *= .15 + .85 * left; } }
  else if (burst) gone(rig.id.deck); else for (const b of BOARD) gone(rig.id[b]);
}

/** The four sides of the rail: which way it faces and runs, where it stands, from where to where. */
const WALLS = [[0, 2, RAIL[0], RAIL[2], RAIL[3]], [0, 2, -RAIL[0], RAIL[2], RAIL[3]], [2, 0, RAIL[3], -RAIL[0], RAIL[0]], [2, 0, RAIL[2], -RAIL[0], RAIL[0]]] as const;
/** The platform of one Dornak in this picture: how it lies, and how far down the rules have put it. */
interface Board extends Under { at: T.Matrix4; x: number; z: number; floor: number; yaw: number; sunk: number }
type Item = { mesh: AnimalModel; stamp: T.Vector4 };
export class Dornaks {
  private group: T.Group; private base?: Body; private asked = false; private retry = new Retry(); private pool: Item[] = []; private used = 0;
  private rig?: BeastRig; private tracks = new Map<number, PawTrack>(); private told?: Recording;
  private boards: Board[] = []; private n = 0; private rides = new Map<string, { inv: T.Matrix4; yaw: number }>();
  /** Corners it can come to rest on. Head and tail give way instead. */
  private props: number[] = []; private legs: number[] = [];
  readonly moved = new T.Vector3();
  noises: Noise[] = [];
  /** Feet that came down a moment ago: where, on what height, how long since, and a number of their own. */
  prints: [number, number, number, number, number][] = []; nPrints = 0;
  redraw?: () => void;
  constructor(group: T.Group) { this.group = group; }
  private readonly near = new Closeup<Body>('dornak', {
    now: () => this.base, make: scene => scene.children[0] as Body, free: m => { m.geometry.dispose(); m.material.map?.dispose(); m.material.normalMap?.dispose(); m.material.dispose(); },
    wear: base => { this.clear(); this.install(base); this.redraw?.(); },
  });
  /** Lets go of everything drawn from the model, but not of the model itself. */
  private clear() { for (const { mesh } of this.pool) { this.group.remove(mesh); mesh.skeleton.dispose(); mesh.material.dispose(); } this.pool.length = this.used = 0; }
  begin() { this.near.tick(this.used > 0); for (let i = 0; i < this.used; i++) this.pool[i].mesh.visible = false; this.used = this.n = this.nPrints = 0; }
  request() {
    if (this.asked || this.base) return; this.asked = true;
    loader.loadAsync('/actors/dornak.glb').then(({ scene }) => { this.install(scene.children[0] as Body); this.redraw?.(); }).catch(e => { console.warn('Drawing a plain Dornak until its model loads', e); this.retry.later(() => { this.asked = false; this.redraw?.(); }); });
  }
  install(base: Body) {
    breakable(base); this.base = base; const { skinIndex, skinWeight } = base.geometry.attributes, { joints, support } = base.userData;
    const on = (i: number) => { let most = 0; for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, most)) most = k; return joints[skinIndex.getComponent(i, most)]; }, foot = /hock|pad|paw|toes/;
    this.legs = support.filter(i => foot.test(on(i))); this.props = support.filter(i => !/tail|jaw|head|neck|board/.test(on(i)) && !foot.test(on(i)));
  }

  /** Puts the skeleton where it is at this tick. Returns where the model stands and what way it looks. */
  pose(body: Pick<Body, 'userData' | 'geometry'>, b: BodyMeta, a: Float32Array, floor: number, tick: number, seed: number, r: Recording | null | undefined, idx: Index | null, ws: readonly Wound[] = []) {
    const rig = this.rig ??= new BeastRig(body, 'dornak'), live = b.slot >= 0 && !!r?.frames.length && !!idx;
    if (this.told !== r && r) { this.told = r; this.tracks.clear(); this.rides.clear(); }
    let track = this.tracks.get(b.slot);
    // The recorded body stands under its shoulders.
    if (!track) this.tracks.set(b.slot, track = new PawTrack('dornak', rig.home.map(h => ({ x: h.x, z: h.z - BEHIND })), rig.hip, seed));
    const yaw0 = Math.atan2(2 * (a[3] * a[5] + a[4] * a[6]), 1 - 2 * (a[3] * a[3] + a[4] * a[4])), fi = live ? frameAt(r, tick) : 0;
    const steps = live ? track.at(r.frames, b.slot, fi, tick) : track.still(a[0], a[2], yaw0), yaw = steps.yaw, sin = Math.sin(yaw), cos = Math.cos(yaw), x = a[0] - sin * BEHIND, z = a[2] - cos * BEHIND;
    const onset = live ? idx.down.get(b.id) : undefined, dead = onset !== undefined && tick >= onset, age = dead ? (tick - onset) / HZ : 0, hp = clamp(a[9], 0, 1);
    const told = live && !dead && Math.floor(a[8] + 1e-3) === ANIM.down ? codeAt(r, fi, b.slot) : a[8]; // a code goes over to the next frame half way there: that is a tick before it is dead
    const kind = dead ? undefined : deedOf(told), u = clamp(told - Math.floor(told + 1e-3), 0, 1), side = seed < .5 ? 1 : -1;
    // Death or anger can cut a deed short. What was left of it fades from there.
    let cut: Deed | undefined, cutAt = 0, cutW = 0, stroll = 0, charge = 0;
    if (live) {
      for (let i = 0; i < 10; i++) { const k = NAME.get(Math.floor(codeAt(r, Math.max(0, fi - i), b.slot) + 1e-3)); if (k === 'stroll') stroll += .1; else if (k === 'charge') charge += .1; }
      const from = dead ? frameAt(r, onset - 1) : fi, limit = dead ? from - 1 : fi - 9;
      if (!dead || age < .4) for (let i = from; i >= Math.max(0, limit); i--) {
        const c = codeAt(r, i, b.slot), k = deedOf(c), q = c - Math.floor(c + 1e-3); if (!k) continue; if (!dead && k === kind && q <= u + .02) continue;
        if (q < .93 || (dead && k === 'kneel')) { cut = k; cutAt = q; cutW = 1 - (dead ? s(age, 0, .4) : s(tick - r.frames[i].tick, 2, 24)); } break;
      }
      if (kind === 'rise' || (kind && kind === cut)) cutW = 0;
    }
    const still = (t: number) => s(t, 0, .25); // whatever its walk had its head and tail do dies away, and is not gone from one tick to the next
    const busy = Math.max(cutW, kind ? kind === 'kneel' ? still(u * DEED.kneel / HZ) : kind === 'rise' ? 1 - s(u, .8, 1) : swell(u, 0, .15, .85, 1) : 0, dead ? still(age) : 0), pace = steps.speed, on = s(pace, .06, .5), time = tick / HZ;
    // Going into a ram a hind foot is set back to push from and then the forefoot across from it stamps forward to take the weight. Both are taken back after it.
    for (const v of shift) v.fill(0);
    if (kind === 'ram' && !dead) { const i = side > 0 ? 0 : 1, step = (n: number, far: number, out: number, home: number) => { const by = far * (out - home), v = shift[n]; v[0] = sin * by; v[2] = cos * by; v[1] = .2 * (Math.sin(Math.PI * out) + .7 * Math.sin(Math.PI * home)); };
      step(i, .34, s(u, .36, .52), s(u, LANDS + .06, LANDS + .15)); step(1 - i, -.3, s(u, LANDS + .15, LANDS + .24), s(u, .86, .97)); // thrown back, it catches itself with one forefoot and then the other
       step(3 - i, -.36, s(u, .05, .21), s(u, .86, .99)); }
    if (kind === 'stomp' && !dead) for (const i of [0, 1]) shift[i][1] = .84 * reared(Math.max(0, u - (i === (side > 0 ? 0 : 1) ? .008 : 0)));
    steps.gait = 0;
    carry(p, rig, steps, x, z, yaw, tick, seed, busy, shift);
    // Of the bear's walk it keeps the order of things. Its own is stiffer: feet barely lifted, and a weight that lands on every step.
    for (const k of ['roll', 'twist', 'x', 'headYaw', 'neckYaw', 'headRoll', 'bend', 'yaw'] as const) p[k] *= .75;
    p.slide = .1; p.neck -= .04; p.jaw = 0;
    for (let i = 0; i < 4; i++) {
      const w = steps.paw[i], paw = p.paw[i]; if (w.air >= 0) paw[1] *= .8;
      const sink = w.air < 0 ? Math.exp(-(((w.since - .1) / .09) ** 2)) * on : 0; p.y -= .06 * sink; p.pitch += (i < 2 ? .032 : -.026) * sink;
      // the shoulder or the hip over that foot drops, and the other end of the body hardly knows of it
      const low = rig.limbs[i].side * .11 * sink; p.roll -= low / 2; p.twist -= i < 2 ? low : -low;
    }
    const wave = (n: number, at: number) => Math.cos(TAU * n * (steps.phase - at)), calm = (1 - on) * (1 - busy), wary = clamp(charge, 0, 1);
    const beat = on * (1 - busy); // the whole head and neck go down with each forefoot and the tail comes up against them
    p.head += beat * .22 * wave(2, .74); p.neck += beat * .2 * wave(2, .66); p.tailYaw -= on * .72 * wave(1, .16); p.tail -= beat * .2 * wave(2, .7); p.curl += on * .09 * wave(2, .4);
    // The snout feels about as it goes. Left in peace it plucks a mouthful of grass now and then.
    p.jaw += (1 - wary) * (1 - busy) * (.18 * Math.sin(time * 1.3 + seed * 20) + .12 * Math.sin(time * 2.9 + seed * 7)) + on * .12 * wave(2, .9);
    const bite = time / 7.5 + seed * 5, m = Math.floor(bite), v = bite - m, eat = hash(m + Math.floor(seed * 997), 4) < .6 ? calm : 0, down = eat * swell(v, .12, .34, .66, .84);
    add(p, rig, POSE.graze, down); const pluck = down * Math.sin(clamp((v - .36) / .28, 0, 1) * TAU * 2); p.jaw += .9 * Math.max(0, pluck) - .35 * Math.max(0, -pluck); p.head -= .05 * Math.max(0, -pluck); p.jaw += eat * 1.5 * swell(v, .76, .84, .92, 1);
    p.neck += .05 * stroll * on; p.head += .05 * stroll * on; p.tailYaw += .25 * stroll * on * wave(1, .66);
    add(p, rig, POSE.low, wary * .8);
    // The more it has taken, the lower its head and the shorter its breath.
    const weak = (1 - s(hp, .15, .7)) * (dead ? 1 - still(age) : 1); p.neck += .12 * weak; p.head += .08 * weak; p.y -= .04 * weak; p.breath += weak * .02 * Math.sin(time * TAU * .8);
    const lame = ws.findLast(w => w.tick <= tick && (w.part.startsWith('arm') || w.part.startsWith('leg')));
    if (lame && !dead) { const i = ['armL', 'armR', 'legL', 'legR'].indexOf(lame.part), w = steps.paw[i], load = w.air < 0 ? Math.sin(Math.PI * Math.min(1, w.stand * 1.3)) * on : 0; p.y -= .035 * load; p.x -= rig.limbs[i].side * .05 * (load + calm); if (i < 2) { p.neck -= .1 * load; p.head -= .05 * load; } }
    const hit = live && !dead ? idx.hurts.get(b.id)?.findLast(t => t <= tick) : undefined;
    if (hit !== undefined) add(p, rig, POSE.flinch, swell(tick - hit, 0, 7, 9, 34) * (1 - .7 * busy), hash(hit, 3) < .5 ? 1 : -1);
    rig.tip = jammed = 0; rig.lash = on * .5 * wave(1, .42);
    if (cut && cutW) act(rig, cut, cutAt, cutW, side);
    if (kind) act(rig, kind, u, 1, side);
    { const w = kind === 'kneel' ? s(u, .75, 1) : kind === 'rise' ? 1 - s(u, 0, .25) : cut === 'kneel' ? cutW * s(cutAt, .75, 1) : 0; if (w) rest(w, time + seed * 40); }
    if (dead) fall(rig, age, u > .5 ? 1 : -1, seed);
    rig.solve(p); jam(rig); wreck(rig, dead ? age : 0, u > .5 ? 1 : -1, seed, 0);
    // The snout also turns from side to side, which no jaw does.
    const feel = (1 - busy) * (.3 * Math.sin(time * .83 + seed * 31) + .2 * down * Math.sin(time * 5)); if (feel) rig.turn[rig.id.jaw].multiply(turnQ.setFromEuler(euler.set(0, feel, 0)));
    if (live && !dead) {
      let bits = 0; steps.paw.forEach((q, i) => { if (q.air >= 0) return; bits |= 1 << i;
        if (q.since < 1.2 && pace > .25) { const f = this.prints[this.nPrints++] ??= [0, 0, 0, 0, 0]; f[0] = q.x; f[1] = floor; f[2] = q.z; f[3] = q.since; f[4] = b.slot * 13 + i * 7 + Math.round(q.x * 40) + Math.round(q.z * 90); }
        if (i < 2 && !(track.stood >> i & 1) && this.noises.length < 64) this.noises.push({ what: 'step', type: 'dornak', x: q.x, y: floor, z: q.z, speed: pace }); }); track.stood = bits;
    } else if (live) { const lies = age >= CHEST ? 16 : 0; if (lies > track.stood && age < CHEST + .15 && this.noises.length < 64) this.noises.push({ what: 'step', type: 'dornak', x: a[0], y: floor, z: a[2], speed: 3 }); track.stood = lies; } // its chest on the ground
    return { rig, x, z, yaw, breath: p.breath, sunk: dead ? .9 * s(tick - onset, 0, BUCKLES) : KNEELS * bent(told), dead: dead ? age : -1, yaw0, deed: kind, u, phase: steps.phase, going: on };
  }

  draw(b: BodyMeta, a: Float32Array, floor: number, tick: number, seed: number, ghost: number, heat: number, selected: boolean, r: Recording | null | undefined, idx: Index | null, ws: readonly Wound[], blood: BloodHistory, gore: boolean) {
    this.request(); if (!this.base) return false;
    let item = this.pool[this.used++];
    if (!item) {
      const mesh = animalModel(this.base); mesh.castShadow = mesh.receiveShadow = true; item = { mesh, stamp: new T.Vector4() };
      coat(mesh.material, 'dornak', item.stamp, 'float fore=smoothstep(.3,.7,q.z); float head=smoothstep(1.7,2.2,q.z); float leg=(1.-smoothstep(.8,1.2,q.y))*(1.-smoothstep(2.4,2.7,q.z));');
      this.pool.push(item); this.group.add(mesh);
    }
    const { mesh, stamp } = item, o = this.pose(mesh as unknown as Body, b, a, floor, tick, seed, r, idx, ws), { rig } = o; mesh.visible = true;
    let burst = o.dead >= FALLS / HZ; rig.write(mesh, o.breath); planks(mesh, rig, burst, o.dead - FALLS / HZ); mesh.position.set(o.x, floor, o.z); mesh.quaternion.setFromAxisAngle(up, o.yaw); mesh.scale.setScalar(1);
    if (o.dead > 0) { // it lies on whatever sticks out furthest
      const under = (all: number[]) => { let y = Infinity; for (const i of all) y = Math.min(y, mesh.getVertexPosition(i, point).y); return y; };
      let low = under(this.props); low += Math.min(0, under(this.legs) - low) * (1 - slack(o.dead));
      mesh.position.y -= Math.min(low + .06, 0) + Math.max(0, low) * s(o.dead, FALLS / HZ * .8, FALLS / HZ);
      burst = wreck(rig, o.dead, a[8] % 1 > .5 ? 1 : -1, seed, floor - mesh.position.y); rig.write(mesh, o.breath); planks(mesh, rig, burst, o.dead - FALLS / HZ);
    }
    mesh.updateMatrix(); this.board(b, a, floor, o, mesh.matrix);
    if (gore && !ghost) { blood.select(b.id, seed); stamp.copy(blood.stamp); } else stamp.setScalar(0);
    const mat = mesh.material; mat.emissive.set(heat > 0 ? 0xa32210 : heat < 0 ? 0x16542a : selected ? 0x3a2208 : 0); mat.opacity = 1 - ghost;
    if (mat.transparent !== !!ghost) { mat.transparent = !!ghost; mat.needsUpdate = true; } mesh.castShadow = !ghost;
    return true;
  }
  private board(b: BodyMeta, a: Float32Array, floor: number, o: ReturnType<Dornaks['pose']>, model: T.Matrix4) {
    const B = this.boards[this.n++] ??= { id: '', u: 0, dead: -1, phase: 0, going: 0, at: new T.Matrix4(), x: 0, z: 0, floor: 0, yaw: 0, sunk: 0 }, i = o.rig.id.spine2, q = o.rig.rest[i];
    B.id = b.id; B.x = a[0]; B.z = a[2]; B.floor = floor; B.yaw = o.yaw0; B.sunk = o.sunk; B.deed = o.deed; B.u = o.u; B.dead = o.dead; B.phase = o.phase; B.going = o.going;
    // From a place on the platform at rest, measured from the recorded body, to where that place is drawn.
    B.at.compose(o.rig.at[i], o.rig.turn[i], one).premultiply(model).multiply(M.makeTranslation(-q.x, -q.y, BEHIND - q.z));
  }
  /** Where the feet of someone riding are drawn. The rules carry them on a level board. This one rocks, and takes along the spots their boots stand on.
   *  Returns how much they ride: 1 up there, less and less on the way down its side. `moved` is how far that takes them. */
  ride(id: string, fx: number, fy: number, fz: number, w?: Walk, u = -1): number {
    this.turn = this.tip = 0;
    for (let i = 0; i < this.n; i++) {
      const B = this.boards[i], dx = fx - B.x, dz = fz - B.z, sin = Math.sin(B.yaw), cos = Math.cos(B.yaw), x = dx * cos - dz * sin, z = dx * sin + dz * cos, h = fy - B.floor;
      // Whoever it throws as it dies starts from the board as that hangs by then, not from a level one, and comes down from there.
      const thrown = u < 0 && B.dead > .2 && B.dead < 2.5, k = thrown ? (1 - s(Math.abs(x), 1.7, 2.7)) * (1 - s(Math.abs(z + .41), 1.6, 2.6)) * s(h, .1, 1.7) : (1 - s(Math.abs(x), .95, 1.5)) * (1 - s(Math.abs(z + .41), 1.05, 1.5)) * s(h, .15, 1.3); if (k <= 0 || h > DECK + 1) continue;
      const cx = thrown ? clamp(x, -.8, .8) : x, cz = thrown ? clamp(z, -1.3, .5) : z;
      // Its boards go from under him as they tip: his boots slide down to the low rail and he goes over with the platform, until he is well clear of it.
      const e = B.at.elements, tilt = B.dead >= 0 ? Math.acos(clamp(e[5], -1, 1)) : 0, low = e[1] > 0 ? -1 : 1, slip = s(tilt, .2, .75) * (1 - clamp((low * x - .1) / 2.4, 0, 1)), by = clamp(cx + low * .55 * slip, -.8, .8) - cx;
      this.tip = -low * .85 * Math.min(tilt, 1) * slip; this.way.set(e[8], 0, e[10]).normalize(); M3.copy(B.at).multiply(M.makeTranslation(by, 0, 0));
      point.set(cx, DECK, cz).applyMatrix4(M3); point.y += h - (DECK - B.sunk);
      const was = this.rides.get(id), yaw = Math.atan2(B.at.elements[8], B.at.elements[10]);
      if (was && w && k > .5) {
        M2.multiplyMatrices(M3, was.inv); const by = yaw - was.yaw;
        for (const f of w.feet) { O.set(f.x, point.y, f.z).applyMatrix4(M2); f.x = O.x; f.z = O.z; O.set(f.fx, point.y, f.fz).applyMatrix4(M2); f.fx = O.x; f.fz = O.z; f.yaw += by; f.fyaw += by; }
        O.set(w.px, point.y, w.pz).applyMatrix4(M2); w.px = O.x; w.pz = O.z;
      }
      if (was) { was.inv.copy(M3).invert(); was.yaw = yaw; } else this.rides.set(id, { inv: M3.clone().invert(), yaw });
      this.under = B; this.sx = x; this.sz = z; this.off = s(u, 0, .12);
      this.moved.set(point.x - fx, point.y - fy, point.z - fz); if (thrown) { this.moved.x += (x - cx) * cos + (z - cz) * sin; this.moved.z += (z - cz) * cos - (x - cx) * sin; } this.moved.multiplyScalar(k);
      if (thrown) this.moved.y += LEAP * s(B.dead, .2, .45) * s(low * x, .42, 1.05) * (1 - s(low * x, 1.2, 2.8)); // over the low rail, not through it
      // the rules take whoever climbs down through the rail. He goes over it
      if (u >= 0) {
        const side = Math.sign(x) || 1, high = DECK - B.sunk, was = descent(u, 0, side, high), now = climbing(u, high), out = side * now[0];
        this.moved.x += out * cos; this.moved.z -= out * sin; this.moved.y += now[1] - was[1]; this.turn = -side * Math.PI / 2 * (now[2] - was[2]);
      }
      return k;
    }
    this.rides.delete(id); return 0;
  }
  /** Whether someone was up on a living one at this place when he was killed. */
  private lost = new Float32Array(NUMBERS);
  fell(r: Recording, at: Float32Array, onset: number) {
    const q = this.lost, fi = frameAt(r, onset);
    return r.bodies.some(b => { if (b?.type !== 'dornak' || !pose(r, b.slot, onset, fi, q) || q[9] <= 0) return false; const yaw = Math.atan2(2 * (q[3] * q[5] + q[4] * q[6]), 1 - 2 * (q[3] * q[3] + q[4] * q[4])), dx = at[0] - q[0], dz = at[2] - q[2], sin = Math.sin(yaw), cos = Math.cos(yaw); return Math.abs(dx * cos - dz * sin) < .9 && Math.abs(dx * sin + dz * cos + .41) < 1.2 && at[1] > q[1] + 1.2; });
  }
  /** How far he is drawn turned from the way the recording has him, while he climbs down. */
  turn = 0;
  /** How far he goes over sideways with the platform of a dying one, about the way that lies. */
  private tip = 0; private way = new T.Vector3();
  /** Turns him as he is drawn on it. What the recording has tipped him already is not added to. */
  hang(q: T.Quaternion) { if (this.turn) q.premultiply(tiltQ.setFromAxisAngle(up, this.turn)); if (this.tip) q.premultiply(tiltQ.setFromAxisAngle(this.way, this.tip * s(1 - 2 * (q.x * q.x + q.z * q.z), 0, 1))); }
  /** Whoever goes off it goes over the rail and not through the boards of it: how much higher he has to be with his feet here, tipped over so far. It comes and goes with how near he is to lying across it. */
  clears(feet: T.Vector3, q: T.Quaternion, tall: number) {
    let most = 0; point.set(0, tall, 0).applyQuaternion(q); if (point.y > tall * .97) return 0;
    for (let i = 0; i < this.n; i++) {
      const B = this.boards[i]; if (B.dead >= 0 || Math.hypot(feet.x - B.x, feet.z - B.z) > 4) continue;
      M2.copy(B.at).invert(); const a = one.copy(feet).applyMatrix4(M2), d = point.set(0, tall, 0).applyQuaternion(q).add(feet).applyMatrix4(M2).sub(a);
      for (const [across, along, wall, lo, hi] of WALLS) {
        const k = (wall - a.getComponent(across)) / (d.getComponent(across) || 1e-6), z = a.getComponent(along) + d.getComponent(along) * k, y = a.y + d.y * k;
        const past = Math.max(0, -k, k - 1) * tall, by = Math.max(0, lo - z, z - hi);
        most = Math.max(most, (RAIL[1] + .16 - y) * (1 - s(past, 0, .45)) * (1 - s(by, 0, .3)) * s(y, DECK - 1, DECK - .1) / Math.max(.5, B.at.elements[5]));
      }
    }
    one.set(1, 1, 1); return most;
  }
  /** The board and the place on it of whoever `ride` was last asked about. */
  private under?: Board; private sx = 0; private sz = 0; private off = 0;
  /** Whether he holds on: told to brace, or as it goes down on its knees and the boards tip under him. */
  holds(code: number) { return code === ANIM.cower || code === 0 && this.under!.deed === 'kneel' && this.under!.u < .97; }
  /** How he holds on up there with his feet here. */
  brace(feet: T.Matrix4) { return brace(this.hold, this.under!, this.under!.at, feet, this.sx, this.sz); }
  /** Whether he lowers his bow after this shot, since it kneels to let them off. One does so sooner than the next. */
  landing(shot: number) { return this.under!.deed === 'kneel' && shot > .56 + .05 * postAt(this.sx, this.sz); }
  /** When each of the three reaches for the string and draws it: they stand too close to one another to do it as one. The arrow leaves when it did, and one lowers his bow at once while another still looks after it. */
  tempo(p: number) { return p < LOOSE ? p + (postAt(this.sx, this.sz) - 1) * .15 * Math.sin(Math.PI * p / LOOSE) : p + (postAt(this.sx, this.sz) - 1) * .12 * Math.sin(Math.PI * (p - LOOSE) / (1 - LOOSE)); }
  /** How he gives with the walk: forward, sideways and down. Climbing off he is done with that: his bent knees on top of the leg he lifts over the rail would fold it through itself. */
  sway(out: Float32Array, shot = 0) { sway(this.under!, this.sx, this.sz, out, this.tempo(shot)); if (this.under!.deed === 'kneel') { const dip = -this.under!.at.elements[9]; out[0] -= .9 * dip; out[2] += 1.1 * Math.abs(dip); } // as the boards tip he leans the other way, over bent knees
    for (let i = 0; i < 3; i++) out[i] *= 1 - this.off; return out; }
  /** Someone climbing down from it with his feet here, `u` of the way: which hand holds the rail where, and what his legs do. Every new foothold is heard. */
  cling(feet: T.Matrix4, u: number, /** since the last picture */ ticks = 0): WorkPose | undefined {
    const e = feet.elements, c = this.hold;
    for (let i = 0; i < this.n; i++) {
      const B = this.boards[i], dx = e[12] - B.x, dz = e[14] - B.z, sin = Math.sin(B.yaw), cos = Math.cos(B.yaw), x = dx * cos - dz * sin, z = dx * sin + dz * cos; if (B.sunk < KNEELS * .9 || Math.abs(x) > 1.9 || Math.abs(z + .41) > 1.3) continue;
      // before he takes hold his hands are at his sides, and after he lets go they come down with him
      const side = Math.sign(x) || 1, grip = s(u, .02, .13) * (1 - s(u, .83, .88)), late = s(u, .84, .91), round = climbing(u, 1)[2]; M2.copy(feet).invert();
      // looking ahead he has the rail beside him, one hand before the other. Turned to the scales he has it before him, and when it is out of his reach one hand and then the other takes the harness on the flank
      for (const left of [1, -1]) { const to = left > 0 ? c.left : c.right, low = s(u, left > 0 ? .59 : .64, left > 0 ? .64 : .7); to.set(side * (RAIL[0] + .08 * low + .12 * Math.sin(Math.PI * low)), RAIL[1] - .88 * low, Math.min(z + .3 * (1 - round) + side * left * (.12 + .09 * round), RAIL[3])).applyMatrix4(B.at).applyMatrix4(M2); O.set(left * (.3 + .1 * late), .92 + .4 * late, .12 + .2 * late); to.lerp(O, 1 - (left > 0 ? s(u, .1, .158) * (1 - s(u, .83, .88)) : grip)); }
      // First of all he puts the bow over his shoulder. He takes it off again once he has walked clear, see `fetch`
      c.slung = s(u, .03, .08); const over = swell(u, 0, .05, .06, .12); c.left.lerp(O.set(.2, 1.42, .02), over);
      // bent low while the rail is at his knees, stretched out when it is over his head
      point.set(side * RAIL[0], RAIL[1], z).applyMatrix4(B.at).applyMatrix4(M2); const near = grip * (1 - s(point.y, .35, 1.35)), land = swell(u, .84, .89, .92, 1.04); // his knees take it, his back stays up: bent over he would butt it in the flank
      c.lean = .1 + .62 * near + .06 * land; c.look = -.25 * grip + .3 * near; c.twist = side * .3 * near * (1 - round); c.knee = .3 + .66 * near + 1.9 * land + .25 * swell(u, .5, .62, .74, .84);
      // the leg by the rail goes over first and then the other
      const one = swell(u, .12, .2, .26, .32), two = swell(u, .31, .38, .43, .5), l = side > 0 ? 1 : 0;
      // Then one boot stays on its foothold while he comes down past it, and the other finds the next one below
      const down = rungs(u); if (Math.floor(down) > Math.floor(rungs(u - ticks / DOWN)) && this.noises.length < 64) this.noises.push({ what: 'step', type: 'scales', x: e[12], y: e[13], z: e[14], speed: 1 });
      const n = Math.min(RUNGS - 1, Math.floor(down)), high = (DECK - B.sunk - .4) / RUNGS, bend = (up: number) => Math.acos(clamp(1 - up * high / .43, -1, 1)) / 1.35 * (1 - s(u, .78, .83)), stays = n % 2 ? 1 - l : l;
      c.step[l] = 1.15 * one; c.step[1 - l] = 1.15 * two; c.step[stays] += bend(down - n); if (n) c.step[1 - stays] += bend(1 - down + n);
      return c;
    }
    return undefined;
  }
  /** How far the left hand of someone who has climbed off is on its way up over his shoulder, for the bow. */
  fetching = 0;
  /** How far the bow of someone who has climbed off still lies on his back: he steps clear and turns first, then reaches for it, and it comes down with his hand. */
  fetch(r: Recording, slot: number, tick: number, code: number) {
    this.fetching = 0; if (!this.n || code === ANIM.climb) return 0;
    const fi = frameAt(r, tick); let i = fi; while (i >= 0 && tick - r.frames[i].tick < FETCH && Math.floor(codeAt(r, i, slot) + 1e-3) !== ANIM.climb) i--;
    if (i < 0 || tick - r.frames[i].tick >= FETCH || codeAt(r, i, slot) % 1 < .9) return 0;
    const xf = r.frames[i].xf, near = (n: number) => Math.hypot(xf[slot * STRIDE] - xf[n * STRIDE], xf[slot * STRIDE + 2] - xf[n * STRIDE + 2]) / QP < 3; if (!r.bodies.some(b => b?.type === 'dornak' && b.slot < r.frames[i].n && near(b.slot))) return 0;
    const t = tick - r.frames[i].tick; this.fetching = swell(t, 8, 24, 30, FETCH); return 1 - s(t, 24, 40);
  }
  private readonly hold = new WorkPose();
  dispose() {
    this.near.end(); this.clear();
    if (this.base) { this.base.geometry.dispose(); this.base.material.map?.dispose(); this.base.material.dispose(); }
    this.base = undefined; this.asked = false;
  }
}
const O = new T.Vector3();
