// The siege giant with a pole for a club, and his bare fists on a wall. The battle only says that he has it, see clubs.ts there: where it is in
// his hands is worked out here, and the log is drawn there instead of where the battle has it.
import * as THREE from 'three';
import { clubButt, CLUBS, GRAB, GRIPS, LOWER, RELEASE, restClub, UPROOTS } from '../../sim/clubs.ts';
import { stoneAtBell } from '../../sim/irregulars.ts';
import { ANIM, type BodyMeta, type SimEvent } from '../../sim/tune.ts';
import { frameAt, pose, POSE, type Index, type Recording } from '../recording.ts';
import { HIP, legAt, rowAt, SOLE, stance, stand } from './footPoses.ts';
import { plantFeet } from './breachMotion.ts';
import { gripAt, roomy, timberGrip } from './timberGrip.ts';
import { blow, wallTarget } from './wallBlow.ts';
import { POUND } from './giant-data.ts';
import { giantAct } from './reinforcePoses.ts';
import { below, comesOut, gives, LIFTED, onRipped, pace, rip, rises, strainsAt } from './uproot.ts';
import { GL, GO, GP, GR, GW, GX, GY, GZ, HY, J, LH, LK, LX, LE, LZ, OX, OZ, PL, PR, HW, TY, RH, RK, TP, HP, RX, RE } from './people.ts';

const K = 2.36, clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, mix = (a: number, b: number, t: number) => a + (b - a) * t;
const seg = (p: number, a: number, b: number) => { const x = clamp((p - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
/** The one being drawn: whether it is in his hands, half as thick and as long as it is, in his own measure, ticks since he took it, how far below his fists the wall ends, 0 to 1, and how far off and how high the club meets it, in metres. */
export const club = { on: false, slide: 0, fetching: false, reversed: false, rad: .085, len: 1, since: 999, low: 0, off: 2, high: 1.15, log: undefined as BodyMeta | undefined };
export const blows = (code: number) => code === CLUBS.smash || code === CLUBS.sweep || code === CLUBS.breach || code === CLUBS.pound;

/** How tightly he closes a hand: on what he holds, and into a fist to hit with. */
export const clenched = (code: number, holds: number, right: boolean) => right && code === CLUBS.pound ? 1 : holds;

export function takesClub(r: Recording | null | undefined, idx: Index | null | undefined, b: BodyMeta, tick: number, code: number) {
  timberGrip.radius = club.slide = blow.inset = 0; blow.tool = undefined;
  rip.on = false; club.on = club.fetching = club.reversed = false; club.log = undefined;
  club.low = 0; club.off = 2; club.high = 1.15; club.rad = .085; club.len = 1; club.since = 999;
  if (!r || !idx || b.slot < 0) return;
  const giant = b.type === 'siegeGiant';
  if (!giant && code !== ANIM.haul && !(code === ANIM.strike && (b.type === 'troll' || b.type === 'axeman' || b.type === 'orc'))) return;
  if (giant) carriedClub(r, idx, b, tick, code);
  if (code === ANIM.haul) { gripAt(r, idx, b, tick); rip.gap = timberGrip.gap; return; }
  if (giant && code !== CLUBS.breach && code !== CLUBS.pound) return;
  const hit = idx.pounds.get(b.id)?.findLast(k => k.tick <= tick);
  if (!hit || hit.haul || !pose(r, b.slot, tick, frameAt(r, tick), A)) return;
  const y = hit.pos[1] - A[1] + b.dims[0] + b.dims[1];
  club.low = clamp((1.7 - y) / .9, 0, 1);
  club.high = clamp(y, .4, 1.15);
  club.off = clamp(Math.hypot(hit.pos[0] - A[0], hit.pos[2] - A[2]), 1.2, 2.4);
  wallTarget(r, idx, b, tick, code, A, hit);
}
function carriedClub(r: Recording, idx: Index, b: BodyMeta, tick: number, code: number) {
  let e = idx.clubbed(b.id, tick);
  if (code === CLUBS.grab && e?.club !== 'takes') {
    const next = idx.clubs.get(b.id)?.find(k => k.tick > tick);
    if (next?.club === 'takes' && next.tick - tick <= Math.round(GRAB * GRIPS) + 1) e = next;
  }
  if (!e?.other) return;
  // A club can split on the very frame it hits. Keep the grip for
  // that frame without drawing an intact log over its fragments.
  const dropping = e.club === 'drops' && (code === ANIM.setDown || code === CLUBS.breach && tick - e.tick < 4);
  if (!dropping && e.club !== 'takes') return;
  const slot = idx.liveSlot(e.other, dropping ? e.tick - 1 : tick);
  if (slot !== undefined) {
    const log = r.bodies[slot];
    club.rad = log.dims[0] / K; club.len = log.dims[1] / K;
    if (dropping) return;
    club.on = tick >= e.tick; club.log = log; club.since = tick - e.tick;
    if (e.uproots) { if (code === ANIM.uproot && club.since < UPROOTS && pickUp(r, b, log, e)) ripsOut(r, b, log, e); }
    else if (pickUp(r, b, log, e)) club.fetching = code === CLUBS.grab && club.since < 34;
  }
}
/** He is up with the post from the very tick it comes, which the recording of him shows a moment later. */
export const ripping = (idx: Index | null | undefined, b: BodyMeta, tick: number, code: number) => { if (code !== ANIM.haul || b.type !== 'siegeGiant' || !idx?.ripped.length) return false; const e = idx.clubbed(b.id, tick); return !!e?.uproots && tick - e.tick < 6; };
/** Whether a log is in somebody's hands. */
export const inHands = (r: Recording, idx: Index, id: string, tick: number) => { const e = idx.clubs.size ? idx.clubbed(id, tick) : undefined; return e?.club === 'takes' && idx.liveSlot(e.id, tick) !== undefined; };

/** How much of it is behind his right hand: he takes it by the middle and lets it slide until he has it by the end, or a long one by where he can still swing it. */
const butt = () => rip.on ? below() : clubButt(club.len * K), held = () => rip.on ? below() : mix(.5, butt(), seg(club.since, 10, 36));
export const strikingLength = () => (1 - held()) * club.len * K;
const A = new Float32Array(POSE), B = new Float32Array(POSE), P = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), S = new THREE.Vector3(), ALONG = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
const ground = new THREE.Vector3(), along = new THREE.Vector3(), across = new THREE.Vector3(), above = new THREE.Vector3();
const basis = new THREE.Matrix4(), groundGrip = new THREE.Quaternion(), roll = new THREE.Quaternion(), identity = new THREE.Quaternion();
const FLIP = new THREE.Quaternion(1, 0, 0, 0);

/** The simulation moves the collider to the carrier immediately. Interpolating
 * across that instant would lift it off the ground before his fingers close.
 * The grab event has the last free centre, the last complete frame its axis. */
function lastFree(r: Recording, slot: number, e: SimEvent, out: Float32Array) {
  const fi = frameAt(r, e.tick - 1);
  if (!pose(r, slot, r.frames[fi].tick, fi, out)) return false;
  out.set(e.pos, 0);
  return true;
}
export function beforePickup(r: Recording, idx: Index, b: BodyMeta, tick: number, out: Float32Array) {
  const list = idx.clubs.get(b.id);
  if (!list) return;
  const torn = comesOut(idx, b.id, tick); if (torn) gives(out, torn, tick);
  const e = list.find(k => k.tick > tick);
  if (e?.club !== 'takes' || (r.frames[frameAt(r, tick) + 1]?.tick ?? tick) < e.tick) return;
  if (lastFree(r, b.slot, e, B)) { for (let i = 0; i < 7; i++) out[i] = B[i]; if (torn) out[1] += LIFTED; }
}
/** Straight up out of the ground, where it stood. */
function ripsOut(r: Recording, b: BodyMeta, log: BodyMeta, e: SimEvent) {
  rip.room = roomy(r, log.slot, B, A, e.tick - 1, .2);
  const k = (b.dims[0] + b.dims[1]) / .87, c = P.fromArray(A).negate().add(ground).applyQuaternion(Q.fromArray(A, 3).invert());
  rip.on = true; rip.p = pace(club.since / UPROOTS); rip.rad = club.rad; rip.len = club.len; rip.side = clamp(c.x / k, -.25, .25); rip.gap = Math.hypot(c.x, c.z) / k - club.rad;
  ground.y += LIFTED; ground.addScaledVector(along, (below() - .5) * club.len * K);
}
function pickUp(r: Recording, b: BodyMeta, log: BodyMeta, e: SimEvent) {
  if (!lastFree(r, log.slot, e, B) || !pose(r, b.slot, e.tick, frameAt(r, e.tick), A)) return false;
  ground.fromArray(B);
  along.set(0, 1, 0).applyQuaternion(Q2.fromArray(B, 3));
  // Take the nearer end. Keep the palms at the sides of the shaft whatever
  // the old post's roll was. Transfer that roll to the grain of the wood.
  if (e.uproots ? along.y < 0 : along.dot(P.set(0, 0, 1).applyQuaternion(Q.fromArray(A, 3))) < 0) {
    along.negate(); Q2.multiply(FLIP); club.reversed = true;
  }
  if (e.uproots) across.set(0, 0, 1).applyQuaternion(Q.fromArray(A, 3)).cross(along).negate(); else across.set(0, 1, 0).cross(along);
  if (across.lengthSq() < .001) return false;
  above.crossVectors(along, across.normalize());
  groundGrip.setFromRotationMatrix(basis.makeBasis(across, above, along));
  roll.copy(groundGrip).multiply(ALONG).invert().multiply(Q2);
  return true;
}
/** The wrists AND the log follow this same socket. From the ground up to
 * the knee he takes the shortest turn, then he slides to the end. */
export function liftTimber(shaft: THREE.Matrix4) {
  if (!club.fetching && !rip.on) return;
  const into = rip.on ? 1 - seg(club.since, 0, 9) : seg(club.since, -20, -5) * (1 - seg(club.since, 1, 19));
  if (!into) return;
  shaft.decompose(P, Q, S);
  shaft.compose(P.lerp(ground, into), Q.slerp(groundGrip, into), S);
}
export function clubPose(r: Recording, shaft: THREE.Matrix4, tick: number) {
  const meta = club.log;
  if (!club.on || !meta || !pose(r, meta.slot, tick, frameAt(r, tick), A)) return;
  shaft.decompose(P, Q, S); Q.multiply(ALONG);
  if (club.fetching) Q.multiply(Q2.copy(roll).slerp(identity, seg(club.since, 1, 34)));
  if (rip.on) Q.multiply(Q2.copy(roll).slerp(identity, seg(rip.p, .6, .9)));
  P.addScaledVector(S.set(0, 1, 0).applyQuaternion(Q), (.5 - held()) * meta.dims[1] - club.slide);
  if (club.reversed) Q.multiply(FLIP);
  P.toArray(A); Q.toArray(A, 3);
  return { meta, pose: A };
}
/** Where a palm of his is on it: the right one on the outside, the left one on the other side and nearer the end. */
export const onClub = (t: THREE.Vector3, right: boolean, pr: number, pl: number) => rip.on ? onRipped(t, right, pl) : t.set((right ? -.8 : .8) * club.rad, 0, right ? pr : pl);

type Rows = readonly (readonly number[])[];
const grip = (x: number, y: number, z: number, pitch: number, left: number, right = 1) => { J[GX] = x; J[GY] = y; J[GZ] = z; J[GP] = pitch; J[GW] = J[GO] = 0; J[GR] = right; J[GL] = left; J[PR] = 0; J[PL] = -.12; };
/** On his right shoulder, one hand on the end. It rides up and down with the step. */
const REST = [-.29, 1.12, .3, -2.35, 0];
export function shoulders(gait: number, amp: number, time: number, brace = 0) {
  const bob = Math.cos(gait * 2 + .6) * amp; grip(REST[0] - .105 * brace, REST[1] - .13 * brace + .012 * bob + .004 * Math.sin(time * 1.3), REST[2] + .12 * brace, REST[3] + .03 * bob + .2 * brace, 0);
}
/** Moment, hips up, hips ahead, trunk forward, turned, leaning, head, right foot ahead, up, left foot ahead, up. */
const GRABS: Rows = [
  [0,   .80,  .00,  .10,  .00,  .00,  .05, -.04, 0,   .06, 0],
  [.17, .65, -.11,  .54,  .10, -.04,  .10, -.17, .03, .06, 0],
  [.36, .39, -.10, 1.30,  .06, -.04, -.46, -.20, 0,   .06, 0],
  [.45, .38, -.10, 1.32,  .05, -.03, -.48, -.20, 0,   .06, 0],
  [.55, .49, -.13,  .95,  .02,  .00, -.40, -.20, 0,   .06, 0],
  [.63, .53, -.15,  .61, -.09,  .04, -.22, -.20, 0,   .06, 0],
  [.79, .79, -.08, -.12, -.18,  .09,  .17, -.20, 0,   .06, 0],
  [.88, .72, -.04,  .07, -.11,  .04,  .04, -.16, .02, .06, 0],
  [1,   .80,  .00,  .10,  .00,  .00,  .05, -.04, 0,   .06, 0],
];
/** Gather it into the lap, then drive up with the legs. */
const FETCH: Rows = [
  [0,   -.30,  .60, .25,  -.2, 0, 0], [.2,  -.22, .40, .38, -.1, .38, .58],
  [.36, -.06,  .11, .54,    0,  1, 1], [.46, -.06, .13, .54,   0, 1, 1],
  [.55, -.10,  .39, .56, -.24,  1, 1], [.63, -.15, .62, .53, -.61, 1, 1],
  [.73, -.23,  .97, .46,-1.48, .95, 1], [.81, -.29, 1.21, .31, -2.29, .45, 1],
  [.9,  -.30, 1.08, .30,-2.40, 0, 1], [1, ...REST, 1],
];
/** Off the shoulder and up over his head with both hands, his back arched and the left foot off the ground, and then all of it comes down in front of him. */
const SMASHES: Rows = [
  [0, .8, 0, .1, 0, 0, .05, -.04, 0, .06, 0], [.14, .72, -.08, .12, -.2, .04, 0, -.14, .03, .06, 0], [.3, .79, -.1, -.24, -.26, .04, -.12, -.24, 0, .12, .05], [.41, .82, -.02, -.3, -.16, 0, -.2, -.24, 0, .32, .08], [.48, .74, .1, .06, 0, 0, -.1, -.22, 0, .42, 0], [.55, .6, .2, .52, .1, 0, -.12, -.2, .02, .42, 0],
  [.62, .56, .22, .62, .12, 0, -.24, -.2, .03, .42, 0], [.74, .6, .18, .46, .06, 0, -.18, -.18, 0, .42, 0], [.88, .73, .06, .2, -.05, 0, 0, -.1, .04, .2, .05], [1, .8, 0, .1, 0, 0, .05, -.04, 0, .06, 0]];
const SWING: Rows = [[0, ...REST], [.12, -.25, 1.2, .3, -2.25, .4], [.28, -.1, 1.62, .08, -2.45, 1], [.4, -.05, 1.74, .06, -2.6, 1], [.47, -.03, 1.62, .32, -1.35, 1], [.55, 0, 1.02, .4, .62, 1], [.61, 0, .96, .4, .66, 1], [.72, -.02, 1.02, .38, .4, 1], [.86, -.18, 1.16, .33, -1.1, .6], [1, ...REST]], G = new Float32Array(6);

/** At a wall it comes round from behind his right side, so that nothing of it is ever inside the stones: the feet wide, all of him turned away, and then the hips, the chest and the arms one after another. */
const BREACHES: Rows = [
  [0, .8, 0, .1, 0, 0, .05, -.04, 0, .06, 0], [.14, .74, -.05, .06, -.3, 0, 0, -.2, .02, .06, 0], [.3, .7, -.1, .08, -.85, .06, .05, -.26, 0, .14, .04], [.41, .7, -.09, .1, -.95, .06, .02, -.26, 0, .24, .02], [.48, .69, .02, .18, -.45, .02, 0, -.26, 0, .28, 0], [.55, .66, .1, .28, .22, -.04, -.05, -.24, .03, .28, 0],
  [.62, .66, .1, .27, .2, -.04, -.08, -.24, .03, .28, 0], [.75, .7, .06, .2, -.05, 0, -.05, -.22, 0, .28, 0], [.88, .75, .02, .13, -.1, 0, 0, -.14, .04, .18, .03], [1, .8, 0, .1, 0, 0, .05, -.04, 0, .06, 0]];
/** Where the hands and it go: moment, sideways, up, ahead, pitch, to the left, left hand on it. What meets the wall is worked out. */
const ROUND: number[][] = [[0, -.29, 1.12, .3, -2.35, 0, 0], [.12, -.31, 1.18, .24, -1.7, -.45, .4], [.27, -.34, 1.06, .04, -.8, -1.9, 1], [.4, -.34, 1.02, 0, -.6, -2.35, 1], [.48, -.24, .94, .18, -.15, -1.45, 1], [.55, .1, .85, .28, 0, 0, 1], [.6, .09, .87, .27, 0, 0, 1], [.74, -.08, .95, .3, -.3, -.85, 1], [.88, -.26, 1.12, .31, -1.7, -.4, .4], [1, -.29, 1.12, .3, -2.35, 0, 0]];
function breaks(p: number) {
  J.fill(0); stance(BREACHES, p); const n = (1 - butt()) * club.len, down = Math.asin(clamp((.85 - club.high / K) / n, 0, .8)), round = -Math.acos(clamp((club.off / K - .28) / (n * Math.cos(down)), .3, 1));
  ROUND[5][4] = down; ROUND[5][5] = round; ROUND[6][4] = down - .06; ROUND[6][5] = round - .12; const g = rowAt(ROUND, p, G); grip(g[0], g[1], g[2], g[3], g[5]); J[GW] = g[4];
}
/** Through a crowd: wound up behind his right side as at a wall, but down on bent knees, level at the height of their chests, and nothing stops it. It goes on round to his left with the whole of him after it, and from there back up on to the shoulder. */
const SWEEPING: Rows = [
  [0, .8, 0, .1, 0, 0, .05, -.04, 0, .06, 0], [.14, .74, -.05, .08, -.35, 0, 0, -.2, .02, .06, 0], [.3, .68, -.1, .14, -.95, .06, .05, -.26, 0, .14, .04], [.4, .66, -.1, .16, -1.05, .06, .02, -.26, 0, .24, .02], [.48, .62, .02, .28, -.5, 0, 0, -.26, 0, .3, 0], [.55, .58, .1, .36, .1, -.04, -.05, -.24, .01, .3, 0],
  [.63, .58, .12, .34, .7, -.06, -.05, -.22, .02, .3, 0], [.72, .62, .1, .24, 1, -.04, 0, -.2, .02, .3, 0], [.8, .67, .06, .18, .85, -.02, 0, -.18, .02, .28, 0], [.9, .74, .03, .13, .35, 0, 0, -.1, .04, .18, .03], [1, .8, 0, .1, 0, 0, .05, -.04, 0, .06, 0]];
const LEVEL: Rows = [[0, ...REST.slice(0, 4), 0, 0], [.12, -.31, 1.18, .24, -1.7, -.45, .4], [.27, -.34, 1, .04, -.55, -1.95, 1], [.4, -.34, .9, 0, -.25, -2.4, 1], [.48, -.24, .78, .22, .1, -1.35, 1], [.55, .02, .73, .42, .16, -.1, 1], [.62, .22, .75, .38, .05, 1.05, 1], [.71, .3, .84, .26, -.15, 1.75, 1], [.79, .25, .94, .27, -.5, 1.7, 1], [.9, -.08, 1.12, .32, -1.55, .7, .5], [1, ...REST.slice(0, 4), 0, 0]];
// Roll the shaft off the right shoulder and down that side, with the
// empty arm forward for balance. The last hand position is also the one
// where the simulation gives the same timber its weight back.
function lower(p: number) {
  const release = RELEASE / LOWER;
  const down = seg(p, .035, release - .035), rise = seg(p, release + .03, 1);
  const squat = down * (1 - rise), reach = seg(p, .04, .41) * (1 - rise);
  const { side, high, ahead } = restClub(club.rad * K);
  J.fill(0);
  stand(.80 - .45 * squat - .28 * rise, -.17 * squat - .14 * rise, .08 + .78 * squat + .21 * rise, -.62 * reach, .26 * reach,
    .17 * reach - .59 * squat, -.05, 0, .13, 0);
  J[OX] = -.046 * squat;
  // Bend the free arm out for balance without swiping through the bell.
  J[LX] = -.16 - .12 * reach + .245 * squat; J[LE] = -.42 - .18 * reach; J[LZ] = .29 + .28 * reach;
  plantFeet();
  const hand = seg(p, 0, release - .04) * (1 - .54 * rise);
  grip(mix(REST[0], side / K, reach) - J[OX], mix(REST[1], high / K, down * (1 - .54 * rise)),
    mix(REST[2], ahead / K, hand) - J[OZ], mix(REST[3], -Math.PI, down), 0,
    1 - seg(p, release, release + .13));
}

// Cradle a stone with both hands. The hips turn before the shoulders
// descend, and the fingers uncurl only once the stone has its weight back.
function lowerRock(p: number) {
  const release = RELEASE / LOWER;
  const turn = seg(p, 0, .51), squat = seg(p, .015, .62), rise = seg(p, release + .035, 1);
  const twist = turn * (1 - rise), weight = squat * (1 - rise);
  J.fill(0);
  stand(.78 - .37 * weight - .26 * rise, -.085 * weight - .14 * rise, -.22 + 1.25 * weight + .51 * rise,
    -.84 * twist, .26 * twist, -.09 - .38 * weight, .045, 0, -.16, 0);
  J[OX] = -.135 * twist;
  plantFeet();
  const [x, y, z] = stoneAtBell(p);
  const hold = 1 - seg(p, release, .97);
  // Let the hands come back up with the torso before reaching for the rope.
  grip(x / K - J[OX], y / K + .47 * rise, z / K - J[OZ], 0, hold, hold);
  J[RE] = -.44 * rise; J[LE] = -.56 * rise;
  J[RX] = -.33 * rise; J[LX] = -.43 * rise;
  J[GW] = -.93 * turn;
}

/** The giant has let go. His hands come up in succession for the cord. */
export function reachForBell(p: number, right: boolean) {
  return seg(p, RELEASE / LOWER + (right ? .065 : .025), right ? .99 : .95);
}

/** Shift onto the back foot as the rope comes in. A forward lean from
 * this close puts the giant's head through the eaves. */
export function ringStance(pull: number) {
  stand(.50 + .04 * pull, -.13 - .04 * pull, .37 - .25 * pull, -.13 + .18 * pull,
    -.08, .12 + .12 * pull, -.22, 0, .09, 0);
  plantFeet();
}

/** What he does with it and to get it, and what his fists do. True if it was one of these. */
export function clubs(code: number, p: number): boolean {
  if (code === ANIM.setStone) { lowerRock(p); return true; }
  if (code === ANIM.setDown) { lower(p); return true; }
  if (code === ANIM.uproot) { if (rip.on) rises(rip.p); else shoulders(0, 0, 0); return true; }
  if (code === CLUBS.grab) { J.fill(0); stance(GRABS, p); plantFeet(); const g = rowAt(FETCH, p, G); grip(g[0], g[1], g[2], g[3], g[4], g[5]); return true; }
  if (code === CLUBS.smash) { J.fill(0); stance(SMASHES, p); const g = rowAt(SWING, p, G), far = clamp((2.35 - (1 - butt()) * club.len * K * .8) / K, .18, .42) - .4; /* a long one he keeps closer to him, so that its end is what lands */ grip(g[0], g[1], g[2] + far * seg(p, .42, .54) * (1 - seg(p, .74, .92)), g[3], g[4]); return true; }
  if (code === CLUBS.sweep) { J.fill(0); stance(SWEEPING, p); J[HW] = -.6 * J[TY]; const g = rowAt(LEVEL, p, G); grip(g[0], g[1], g[2], g[3], g[5]); J[GW] = g[4]; return true; }
  if (code === CLUBS.breach) { breaks(p); return true; }
  if (code !== CLUBS.pound) return false;
  J.fill(0); giantAct(POUND, p); const low = club.low; // at a low wall he gets down to it
  J[HY] = -.34 * low; J[TP] += .42 * low; J[HP] -= .4 * low; const hips = HIP - SOLE + J[HY], [rh, rk] = legAt(-.2 - J[OZ], hips), [lh, lk] = legAt(.2 - J[OZ], hips); J[RH] = mix(J[RH], rh, low); J[RK] = mix(J[RK], rk, low); J[LH] = mix(J[LH], lh, low); J[LK] = mix(J[LK], lk, low); return true;
}
