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
const KNEE = 1, GIVES = .24, LIES = 1.4;
/** The two steps he staggers, in seconds: up and down again. The foot on the side he falls to goes first. He turns with them and round the foot that stands. */
export const REELS = [[.12, .38], [.44, .74]] as const;
const APART = .105; const steps = (t: number, i: number) => seg(t, REELS[i][0], REELS[i][1]), hop = (t: number, i: number) => Math.sin(Math.PI * clamp((t - REELS[i][0]) / (REELS[i][1] - REELS[i][0]), 0, 1)), jolt = (t: number, i: number) => seg(t, REELS[i][1] - .05, REELS[i][1] + .07) * (1 - seg(t, REELS[i][1] + .07, REELS[i][1] + .3));
const UP = new THREE.Vector3(), AXIS = new THREE.Vector3(), HIPS = new THREE.Vector3(), LAID = new THREE.Vector3(), F = new THREE.Vector3(), Q1 = new THREE.Quaternion();
export class GiantFall {
  private t = 0; private f = 0; private side = 1; private to = 0; private h = HIP; private hz = 0; private after = -1; private readonly prop = new THREE.Vector3(); private a = 0;
  /** `place` and `turn` are his soles as the battle has them and come out as they are drawn. `stood` is where they were as he was hit, `yaw` the way he faced, `after` the ticks since he came to rest, or less than none. */
  at(t: number, place: THREE.Vector3, turn: THREE.Quaternion, stood: THREE.Vector3, yaw: number, K: number, floor: number, after: number): this {
    UP.set(0, 1, 0).applyQuaternion(turn); const over = Math.acos(clamp(UP.y, -1, 1)), rel = over > .004 ? wrap(Math.atan2(UP.x, UP.z) - yaw) : 0, to = clamp(rel, -1.2, 1.2);
    const f = clamp((over - GIVES) / (LIES - GIVES), 0, 1); this.t = t = Math.max(t, (KNEE + .5) * seg(over, .08, GIVES)); this.f = f; this.to = to; this.side = to < 0 ? -1 : 1; this.after = after;
    LAID.copy(place).addScaledVector(UP, HIP * K); const first = yaw + .5 * (rel - to) * steps(t, 0), face = first + .5 * (rel - to) * steps(t, 1), way = face + to, x = this.side * APART * K;
    // The hips go back with the shot, forward over the step he takes to catch himself, and down on the knee, which stays where it struck.
    const drop = clamp((t - .62) / (KNEE - .62), 0, 1), sag = seg(t, KNEE, KNEE + .5), jar = t > KNEE ? Math.exp(-(t - KNEE) * 7) * Math.sin((t - KNEE) * 16) : 0;
    this.hz = -.1 * seg(t, 0, .28) + .4 * seg(t, .3, KNEE) - .27 * sag; this.h = mix(HIP - .06 * seg(t, .1, .6), .07 + Math.sqrt(THIGH ** 2 - (.3 - this.hz) ** 2 * drop), drop * drop) + .03 * jar - .06 * jolt(t, 0) - .05 * jolt(t, 1);
    // From there he goes over about that knee.
    this.a = over * f; const h = this.h, rests = Math.min(h, (LAID.y - floor) / K);
    HIPS.set(stood.x + Math.sin(face) * this.hz * K, floor + mix(h, rests, seg(f, .1, 1)) * K, stood.z + Math.cos(face) * this.hz * K);
    HIPS.x += x * (Math.cos(first) - Math.cos(yaw) + Math.cos(first) - Math.cos(face)); HIPS.z -= x * (Math.sin(first) - Math.sin(yaw) + Math.sin(first) - Math.sin(face));
    HIPS.x = mix(HIPS.x, LAID.x, seg(f, 0, 1)); HIPS.z = mix(HIPS.z, LAID.z, seg(f, 0, 1)); if (after > 0) HIPS.y += .08 * K * Math.exp(-after / 9) * Math.abs(Math.sin(after * Math.PI / 13));
    turn.setFromAxisAngle(AXIS.set(0, 1, 0), face).premultiply(Q1.setFromAxisAngle(AXIS.set(Math.cos(way), 0, -Math.sin(way)), this.a));
    // Drawn from the hips, which then stand as high above the soles of that frame as `apply` says.
    const high = mix(this.h, HIP, seg(f, 0, .5)); this.h = high; place.copy(HIPS).addScaledVector(UP.set(0, 1, 0).applyQuaternion(turn), -high * K);
    // The palm goes to the ground beside the knee, on the side he will fall to.
    F.set(Math.sin(to) * .5 + this.side * .16, .05, Math.cos(to) * .5 + .12); this.prop.copy(F); return this;
  }
  apply(J: Float32Array) {
    const { t, f, side, to, after, h } = this, left = side > 0, set = (i: number, v: number) => { J[i] = v; }; for (const i of [OX, OZ, OW, HW, RY, LY]) J[i] = 0;
    const hit = seg(t, 0, .16) * (1 - seg(t, .3, .62)), down = seg(t, KNEE - .06, KNEE + .42), jar = t > KNEE ? Math.exp(-(t - KNEE) * 6) : 0, limp = seg(f, .05, .6), late = after < 0 ? 0 : Math.exp(-after / 9) * Math.cos(after / 5), rests = after < 0 ? 0 : 1 - Math.exp(-after / 7);
    set(HY, h - HIP);
    // The trunk is thrown back, sinks over the wound, whips forward as the knee strikes and hangs over the arm; lying it is straight again.
    const lean = mix(mix(-.26 * hit + .3 * seg(t, .3, .9), 1.02 + .05 * Math.sin(t * 5), down) + .1 * jar, .12, seg(f, .3, 1)), way = to * down;
    set(TP, Math.cos(way) * lean); set(TR, -Math.sin(way) * lean * .8 - side * .1 * hit); set(TY, side * (.35 * hit - .22 * down * (1 - limp)));
    set(HP, mix(mix(-.35 * hit + .3 * seg(t, .4, .9), .35 - .5 * jar, down), .3 - .5 * f * (1 - rests), limp) + .35 * late); set(HW, side * (.3 * hit + .5 * rests));
    // The foot on the side he falls to steps round, the other one far ahead, and the knee on the side he falls to goes down where the hips were.
    const ahead = .52 * steps(t, 1), air = .13 * hop(t, 1), knelt = seg(t, .62, KNEE), z = this.hz;
    const [rh, rk] = legAt(ahead - z, h - SOLE - air), [sh, sk] = legAt(-.02 - z, h - SOLE - .11 * hop(t, 0)), th = Math.asin(clamp((.3 - z) / THIGH, -.9, .9)), kneel = [-th, 1.5 + th];
    const hip = mix(sh, kneel[0], knelt), knee = mix(sk, kneel[1], knelt), slack = seg(f, .15, 1), bent = Math.abs(Math.sin(to));
    set(left ? LH : RH, mix(hip, .06 - .3 * bent, slack)); set(left ? LK : RK, mix(knee, .16 + .6 * bent + .4 * late * bent, slack)); set(left ? LA : RA, mix(-(sh + sk), .9, knelt) * (1 - slack));
    set(left ? RH : LH, mix(rh, -.42, slack)); set(left ? RK : LK, mix(rk, .75, slack)); set(left ? RA : LA, -(rh + rk) * (1 - slack));
    // Arms: one flies up with the shot and then holds the wound, the other feels for the ground. When it has given it lies out past his head and the first one follows a beat later.
    const arm = (right: boolean, x: number, y: number, z: number, e: number) => { const s = right ? -1 : 1; set(right ? RX : LX, x); set(right ? RY : LY, y * -s); set(right ? RZ : LZ, z * s); set(right ? RE : LE, e); };
    const flung = 1 - rests, clutch = seg(t, .25, .55);
    arm(left, mix(mix(-.8 * hit, -.75, clutch), mix(-.9, -1.15, rests), limp), .7 * clutch * (1 - limp), mix(mix(.2 + .45 * hit, -.05, clutch), .5 + .55 * flung * f, limp), mix(mix(-.6, -1.5, clutch), -.45 - .5 * flung, limp));
    arm(!left, mix(-.9 * hit - .5 * seg(t, .5, KNEE), -2.35, limp), 0, mix(.25 + .7 * hit + .3 * seg(t, .5, KNEE), .55, limp), mix(-.5, -.35, limp));
    handTo(J, !left, this.prop, seg(t, KNEE - .16, KNEE + .2) * (1 - seg(f, .06, .42)), h);
  }
}
