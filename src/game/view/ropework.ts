// The grappler on her rope, from the ground to the top of the wall. All of it hangs on how far she still has to go, so that hands and boots
// can stay on the stone and the rope where they took hold, while the battle has the whole of her rise evenly.
import * as THREE from 'three';
import { clamp } from '../../sim/math.ts';
import { HIP, legAt, handTo, mix, seg, SOLE, THIGH, thrower } from './footPoses.ts';
import { HP, HW, HY, J, LA, LE, LH, LK, LX, LY, LZ, OX, OZ, RA, RE, RH, RK, RX, RY, RZ, TP, TR, TY } from './people.ts';

/** One pull: so much height in one surge for the first SURGE of it, and then she hangs while one hand and then the other goes up. The last one on the rope starts this far below the edge. */
const PULL = .62, SURGE = .45, LAST = 1.9;
/** Hips at the start of the last pull, and the hands on the rope and the balls of the boots on the wall from there. */
const LOW = -1.21, GRIP = [.9, .83] as const, TREAD = [-.1, -.2] as const, H = new THREE.Vector3();
/** What is heard of it: at which part of a pull the rope takes her weight and a boot finds its stone, and how far under the edge she presses herself up and gets a knee on to it. */
const SOUNDS = [[0, 'creak', .22, 1.25], [.56, 'scuff', .2, 1.15], [.82, 'scuff', .2, 1.02]] as const, ENDS = [[1.28, 'effort', .2, 1.3], [.86, 'scuff', .2, 1.1], [.1, 'scuff', .34, .9]] as const;
/** Told of between two heights, on the way up. */
export function ropeSounds(from: number, to: number, say: (name: 'creak' | 'scuff' | 'effort', vol: number, rate: number) => void) {
  const past = (e: number) => from > e && to <= e; for (const [e, name, vol, rate] of ENDS) if (past(e)) say(name, vol, rate);
  for (let k = Math.max(0, Math.floor((to - LAST) / PULL)); LAST + (k - 1) * PULL <= from; k++) for (const [n, name, vol, rate] of SOUNDS) if (past(LAST + (k - n) * PULL)) say(name, vol, rate);
}
/** The ball of a boot on the stone, the heel out and lower. */
const onStone = (hip: number, knee: number) => clamp(-.85 - hip - knee, -.75, .6);
const leg = (right: boolean, hip: number, knee: number, ankle: number, by = 1) => { const [h, k, a] = right ? [RH, RK, RA] : [LH, LK, LA]; J[h] = mix(J[h], hip, by); J[k] = mix(J[k], knee, by); J[a] = mix(J[a], ankle, by); };
/** `e`: how far the edge still is above her soles, in lengths of her body. `on`: how far the battle has taken her in over it. Heights are from the edge. */
export function hauls(e: number, on: number) {
  const face = thrower.face ?? mix(.57, -.1, on), c = Math.max(-.999, (e - LAST) / PULL), k = Math.ceil(c - 1e-6), n = k - c, last = k <= 0, edge = Math.max(0, e);
  // on to the edge with both hands, a press, and the hips go on up over the stone while a knee comes on to it
  const press = seg(-e, -1.28, -.88), over = seg(-e, -.85, .1), rise = seg(on, .5, 1), pull = last && n > .99 ? 1 : seg(n, 0, SURGE), rests = clamp((n - SURGE) / (1 - SURGE), 0, 1), d = mix(mix(last ? mix(.47, .37, pull) : .47 - .1 * pull * (1 - seg(n, SURGE, 1)), .34, press), Math.min(-.1, face), seg(on, 0, .75));
  const top = .06 + Math.sqrt(THIGH * THIGH - clamp(d + .08, -.33, .33) ** 2), hang = LOW + PULL * (pull - k) - .035 * Math.sin(Math.PI * rests), y = on > 0 ? mix(top, .66, rise) : mix(mix(hang, .02, press), top, over), h = y + edge;
  const reach = [seg(n, .47, .7), seg(n, .72, .96)], side = e < 1.28 ? 0 : Math.sin(Math.PI * reach[0]) - Math.sin(Math.PI * reach[1]), heave = Math.sin(Math.PI * clamp(n / SURGE, 0, 1)) * (e < 1.28 ? 0 : 1), down = 1 - .6 * seg(on, .4, 1);
  J[HY] = h - HIP; J[OZ] = face - d; J[OX] = .05 * side; J[TP] = (.06 + .2 * heave + .45 * press + .5 * over) * down; J[TR] = .14 * side - .16 * over * (1 - rise); J[TY] = .3 * side + .2 * press * (1 - rise); J[HP] = -.5 + .12 * heave - .2 * press * (1 - rise) + .3 * rise; J[HW] = -.2 * side;
  for (const right of [true, false]) {
    const s = right ? -1 : 1, i = right ? 0 : 1, by = reach[i], held = LOW - k * PULL + GRIP[i], arc = Math.sin(Math.PI * by), stone = last ? by : 0;
    J[right ? RX : LX] = -.7; J[right ? RE : LE] = -.8; J[right ? RZ : LZ] = s * .2; J[right ? RY : LY] = 0;
    handTo(J, right, H.set(s * mix(.035, .24, stone), edge + (last ? mix(held, .05, by) + .12 * arc : held + PULL * by), face + mix(-.17, .1, stone) - .1 * arc), 1 - seg(on, .3, .6), h);
    // a boot stays where it is until it is taken up to the next stone, the left one as the pull runs out and the right one while she hangs
    const up = right ? seg(n, .55, .82) : seg(n, .34, .56), off = Math.sin(Math.PI * up), more = right ? seg(-e, -.78, -.6) : seg(-e, -1.04, -.86), at = LOW + PULL * (up - k) + TREAD[i] + (right ? .3 : .28) * more;
    const [hip, knee] = legAt(d - .17 - .09 * Math.max(off, Math.sin(Math.PI * more)), y - at); leg(right, hip, knee, onStone(hip, knee));
  }
  // the left knee goes on to the edge, she turns in over it, the right foot steps through, and she comes up into a crouch
  const knee = seg(-e, -.6, 0), kneels = -Math.acos(clamp((y - .06) / THIGH, .1, 1)), lands = (ahead: number) => legAt(d + ahead, y - SOLE), [sh, sk] = lands(-face - .06), [th, tk] = lands(.2), tucks = seg(on, .5, .75), fold = seg(on, 0, .28), steps = seg(on, .26, .52);
  leg(false, kneels, Math.PI / 2 - kneels, .7, knee); J[LK] += 1.2 * knee * (1 - knee); leg(false, sh, sk, -sh - sk, tucks);
  leg(true, -.9, 2.3, .8, fold); leg(true, th, tk, -th - tk, steps); J[RH] -= .45 * seg(on, .2, .36) * (1 - seg(on, .38, .52));
}
