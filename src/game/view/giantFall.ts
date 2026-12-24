// How the siege giant dies. The battle keeps him standing for more than a second and then tips him over like a post. Meanwhile
// the shots turn him half round, he staggers round in two heavy steps, one knee gives and strikes the ground, he props himself on that arm, and
// when the battle has him leaning far enough the arm gives too and he comes down at full length, on his side or his face.
// What he does until then goes by the seconds since the blow and the rest by how far the battle has him over, so any tick
// looks the same however it was reached, and he ends where the battle has him.
import * as THREE from 'three';
import { clamp, wrap } from '../../sim/math.ts';
import { HIP, SOLE, THIGH, handTo, legAt, mix, seg } from './footPoses.ts';
import { HP, HW, HY, LA, LE, LH, LK, LX, LY, LZ, OW, OX, OZ, RA, RE, RH, RK, RX, RY, RZ, TP, TR, TY } from './people.ts';

/** Seconds until his knee is on the ground, STRIKES of deaths.ts, and radians the battle has him over when the arm gives and when he lies. */
const KNEE = 1, GIVES = .24, LIES = 1.4, KNEEL = .1;
/** The two steps he staggers, in seconds: up and down again. The foot on the side he falls to goes first. He turns with them and round the foot that stands. */
export const REELS = [[.12, .38], [.44, .74]] as const;
const APART = .105; const steps = (t: number, i: number) => seg(t, REELS[i][0], REELS[i][1]), hop = (t: number, i: number) => Math.sin(Math.PI * clamp((t - REELS[i][0]) / (REELS[i][1] - REELS[i][0]), 0, 1)), jolt = (t: number, i: number) => seg(t, REELS[i][1] - .05, REELS[i][1] + .07) * (1 - seg(t, REELS[i][1] + .07, REELS[i][1] + .3));
const UP = new THREE.Vector3(), AXIS = new THREE.Vector3(), HIPS = new THREE.Vector3(), LAID = new THREE.Vector3(), F = new THREE.Vector3(), Q1 = new THREE.Quaternion();
export class GiantFall {
  private t = 0; private f = 0; private side = 1; private to = 0; private h = HIP; private hz = 0; private after = -1; private readonly prop = new THREE.Vector3(); private a = 0; private leans = 0; private high = 0; private gone = 0; private heave = 0; private readonly spots = [new THREE.Vector3(), new THREE.Vector3()];
  /** `place` and `turn` are his soles as the battle has them and come out as they are drawn. `stood` is where they were as he was hit, `yaw` the way he faced, `after` the ticks since he came to rest, or less than none. */
  at(t: number, place: THREE.Vector3, turn: THREE.Quaternion, stood: THREE.Vector3, yaw: number, K: number, floor: number, after: number): this {
    UP.set(0, 1, 0).applyQuaternion(turn); const over = Math.acos(clamp(UP.y, -1, 1)), rel = over > .004 ? wrap(Math.atan2(UP.x, UP.z) - yaw) : 0, to = clamp(rel, -1.2, 1.2);
    const f = clamp((over - GIVES) / (LIES - GIVES), 0, 1); this.t = t = Math.max(t, (KNEE + .5) * seg(over, .08, GIVES)); this.f = f; this.to = to; this.side = to < 0 ? -1 : 1; this.after = after;
    LAID.copy(place).addScaledVector(UP, HIP * K); const first = yaw + .5 * (rel - to) * steps(t, 0), face = first + .5 * (rel - to) * steps(t, 1), way = face + to, x = this.side * APART * K;
    // The hips go back with the shot, forward over the step he takes to catch himself, and down on the knee, which stays where it struck.
    const drop = clamp((t - .62) / (KNEE - .62), 0, 1), heave = this.heave = seg(t, KNEE + .4, KNEE + .7) * (1 - seg(t, KNEE + .74, KNEE + .92)) * (1 - seg(f, .02, .12)), sag = seg(t, KNEE, KNEE + .36) - .66 * heave, jar = t > KNEE ? Math.exp(-(t - KNEE) * 7) * Math.sin((t - KNEE) * 16) : 0;
    this.hz = -.1 * seg(t, 0, .28) + .4 * seg(t, .3, KNEE) - .27 * sag; this.h = mix(HIP - .09 - .05 * seg(t, 0, .3), .07 + Math.sqrt(THIGH ** 2 - (.3 - this.hz) ** 2 * drop), drop * drop) + .03 * jar - .06 * jolt(t, 0) - .05 * jolt(t, 1);
    // From there he goes over about that knee.
    this.a = over * f; const h = this.h, rests = Math.min(h, (LAID.y - floor) / K), goes = f ** 1.25;
    // `leans` is how far that thigh leans back from upright: his hips go up over the knee and down on the other side of it.
    this.leans = mix(-Math.acos(clamp((h - KNEEL) / THIGH, -1, 1)), Math.acos(clamp((rests - KNEEL) / THIGH, -1, 1)), goes);
    HIPS.set(stood.x + Math.sin(face) * this.hz * K, floor + (f ? KNEEL + THIGH * Math.cos(this.leans) : h) * K, stood.z + Math.cos(face) * this.hz * K);
    HIPS.x += x * (Math.cos(first) - Math.cos(yaw) + Math.cos(first) - Math.cos(face)); HIPS.z -= x * (Math.sin(first) - Math.sin(yaw) + Math.sin(first) - Math.sin(face));
    HIPS.x = mix(HIPS.x, LAID.x, goes); HIPS.z = mix(HIPS.z, LAID.z, goes); if (after > 0) HIPS.y += .06 * K * Math.exp(-after / 9) * Math.abs(Math.sin(after * Math.PI / 13));
    // Going over he rolls on to his belly: he falls like a sack and not like a plank, and most of the roll is done before he lies.
    const roll = .8 * seg(f, .1, 1); this.to = to * (1 - roll);
    turn.setFromAxisAngle(AXIS.set(0, 1, 0), face + to * roll).premultiply(Q1.setFromAxisAngle(AXIS.set(Math.cos(way), 0, -Math.sin(way)), this.a));
    this.high = (HIPS.y - floor) / K; this.gone = goes * HIP;
    // Drawn from the hips, which then stand as high above the soles of that frame as `apply` says.
    const high = mix(this.h, HIP, seg(f, 0, .5)); this.h = high; place.copy(HIPS).addScaledVector(UP.set(0, 1, 0).applyQuaternion(turn), -high * K);
    // The palm goes to the ground beside the knee, on the side he will fall to.
    const slips = .16 * seg(t, KNEE + .7, KNEE + .95); F.set(Math.sin(to) * (.5 + slips - .26 * heave) + this.side * .16, .05, Math.cos(to) * (.5 + slips - .26 * heave) + .12); this.prop.copy(F);
    // Where his hands come to lie: the one he propped himself on out past his head, the other beside his ribs.
    Q1.copy(turn).invert(); const up = .06 * K + (after > 0 ? .1 * K * Math.exp(-after / 7) * Math.abs(Math.sin(after * Math.PI / 11)) : 0); for (const i of [0, 1]) { const long = i ? .06 : .76, out = (i ? -.5 : .46) * this.side * K; this.spots[i].set(LAID.x + (Math.sin(way) * long + Math.cos(way) * out / K) * K, floor + up, LAID.z + (Math.cos(way) * long - Math.sin(way) * out / K) * K).sub(place).applyQuaternion(Q1).divideScalar(K); } return this;
  }
  apply(J: Float32Array) {
    const { t, f, side, to, after, h, heave } = this, left = side > 0, set = (i: number, v: number) => { J[i] = v; }; for (const i of [OX, OZ, OW, HW, RY, LY]) J[i] = 0;
    const hit = seg(t, 0, .16) * (1 - seg(t, .3, .62)), down = seg(t, KNEE - .06, KNEE + .42), jar = t > KNEE ? Math.exp(-(t - KNEE) * 6) : 0, limp = seg(f, .05, .6), late = after < 0 ? 0 : 1.6 * Math.exp(-after / 9) * Math.sin(after / 5), rests = after < 0 ? 0 : 1 - Math.exp(-after / 7), holds = seg(f, .75, 1) * (1 - seg(after, 3, 15) ** 2); // the arm he has thrown out holds his chest off the ground for a moment more, and then head and shoulders come down
    // On the knee he shakes under his own weight, the more so as he tries to get up from it.
    const shakes = (.012 + .02 * heave) * Math.sin(t * 47) * down * (1 - limp);
    set(HY, h - HIP);
    // The trunk is thrown back, sinks over the wound, whips forward as the knee strikes and hangs over the arm; lying it is straight again.
    const lean = mix(mix(.3 - .3 * hit + .15 * seg(t, .3, .9), 1.02 - .42 * heave + .05 * Math.sin(t * 5) + shakes, down) + .1 * jar + .2 * seg(f, 0, .14), -.13 - .22 * holds, seg(f, .3, 1.15)), way = to * down;
    set(TP, Math.cos(way) * lean); set(TR, -Math.sin(way) * lean * .8 - side * .1 * hit + (.09 * Math.sin((t - KNEE) * 5.5) + shakes) * down * (1 - limp)); set(TY, side * (.35 * hit - .22 * down * (1 - limp)));
    set(HP, mix(mix(-.35 * hit + .3 * seg(t, .4, .9), .35 - .5 * jar - .5 * heave, down), .25 - .5 * f * holds, limp) - .12 * Math.exp(-Math.max(0, after - 15) / 5) * Math.sin(Math.max(0, after - 15) / 3)); set(HW, side * (.3 * hit + .8 * seg(f, .4, 1)));
    // The foot on the side he falls to steps round, the other one far ahead, and the knee on the side he falls to goes down where the hips were.
    const ahead = .52 * steps(t, 1), air = .13 * hop(t, 1), knelt = seg(t, .62, KNEE), z = this.hz;
    const [rh, rk] = legAt(ahead - z - this.gone, (f ? this.high : h) - SOLE - air), [sh, sk] = legAt(-.02 - z, h - SOLE - .11 * hop(t, 0)), th = Math.asin(clamp((.3 - z) / THIGH, -.9, .9)), kneel = [-th, 1.5 + th];
    const hip = mix(sh, kneel[0], knelt), knee = mix(sk, kneel[1], knelt), slack = seg(f, 0, .06), drags = seg(f, .25, .8), bent = after < 0 ? .55 * seg(f, .2, .6) : .55 * (1 - seg(after, 2, 26)), kicks = .5 * Math.sin(Math.PI * seg(f, .05, .75)), flat = this.leans - this.a * Math.cos(to), shin = 1.42 - this.leans + .5 * late; // the shins lie along the ground all the way
    set(left ? LH : RH, mix(hip, flat, slack)); set(left ? LK : RK, mix(knee, shin + kicks, slack)); set(left ? LA : RA, mix(-(sh + sk), 1.35, knelt));
    set(left ? RH : LH, mix(rh - this.a * Math.cos(to), flat - .5 * bent, drags)); set(left ? RK : LK, mix(rk, shin + bent + .1 * late, drags)); set(left ? RA : LA, mix(-(rh + rk), 1.35, seg(f, .05, .35)));
    // Arms: one flies up with the shot and then holds the wound, the other feels for the ground. When it has given it lies out past his head and the first one follows a beat later.
    const arm = (right: boolean, x: number, y: number, z: number, e: number) => { const s = right ? -1 : 1; set(right ? RX : LX, x); set(right ? RY : LY, y * -s); set(right ? RZ : LZ, z * s); set(right ? RE : LE, e); };
    const flung = 1 - rests, clutch = seg(t, .25, .55);
    arm(left, mix(mix(-.5 * hit, -.75, clutch), mix(-.9, -1.15, rests), limp), .7 * clutch * (1 - limp), mix(mix(.2 + .2 * hit, -.05, clutch), .5 + .55 * flung * f, limp), mix(mix(-.6, -1.5, clutch), -.45 - .5 * flung, limp));
    arm(!left, mix(-.55 * hit - .5 * seg(t, .5, KNEE), -2.35, limp), 0, mix(.25 + .35 * hit + .3 * seg(t, .5, KNEE), .55, limp), mix(-.5, -.35, limp));
    // The other lets the wound be and pushes on the knee that is up while he tries to rise.
    const pushes = seg(t, KNEE + .16, KNEE + .42) * (1 - seg(t, KNEE + .86, KNEE + 1.1)) * (1 - seg(f, 0, .08)); handTo(J, left, F.set(-side * .12, h - (THIGH - .05) * Math.cos(rh) + .09, -(THIGH - .05) * Math.sin(rh)), pushes, h);
    handTo(J, !left, this.prop, seg(t, KNEE - .16, KNEE + .2) * (1 - seg(f, .06, .3)), h); // then both go limp, and feel for the ground he comes down on
    handTo(J, !left, this.spots[0], seg(f, .1, .5), h); handTo(J, left, this.spots[1], seg(f, .02, .4), h);
  }
}
