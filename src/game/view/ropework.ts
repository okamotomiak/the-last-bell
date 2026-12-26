// The grappler on her rope, from the ground to the top of the wall. All of it hangs on how far she still has to go, so that hands and boots
// can stay on the stone and the rope where they took hold, while the battle has the whole of her rise evenly.
import * as THREE from 'three';
import { clamp } from '../../sim/math.ts';
import { HIP, legAt, handTo, mix, seg, thrower } from './footPoses.ts';
import { overTop } from './grapplePoses.ts';
import { HP, HW, HY, J, LA, LE, LH, LK, LX, LY, LZ, OX, OZ, RA, RE, RH, RK, RX, RY, RZ, TP, TR, TY } from './people.ts';

/** One pull: so much height in one surge for the first SURGE of it, and then she hangs while one hand and then the other goes up. The last one on the rope starts this far below the edge. */
const PULL = .62, SURGE = .45, LAST = 1.9;
/** Hips at the start of the last pull, and the hands on the rope and the balls of the boots on the wall from there. */
const LOW = -1.21, GRIP = [.9, .83] as const, TREAD = [-.1, -.2] as const, SIDE = .055, H = new THREE.Vector3();
/** What is heard of it: at which part of a pull the rope takes her weight and a boot finds its stone, and how far under the edge she presses herself up and gets a knee on to it. */
const SOUNDS = [[0, 'creak', .22, 1.25], [.56, 'scuff', .2, 1.15], [.82, 'scuff', .2, 1.02]] as const, ENDS = [[1.28, 'effort', .2, 1.3], [.86, 'scuff', .2, 1.1], [.33, 'scuff', .34, .9]] as const;
/** Told of between two heights, on the way up. */
export function ropeSounds(from: number, to: number, say: (name: 'creak' | 'scuff' | 'effort', vol: number, rate: number) => void) {
  const past = (e: number) => from > e && to <= e; for (const [e, name, vol, rate] of ENDS) if (past(e)) say(name, vol, rate);
  for (let k = Math.max(0, Math.floor((to - LAST) / PULL)); LAST + (k - 1) * PULL <= from; k++) for (const [n, name, vol, rate] of SOUNDS) if (past(LAST + (k - n) * PULL)) say(name, vol, rate);
}
/** Which part of a pull it is: how many are still to come, how much of this one is done, and how far each hand, the right one first, has gone up to its next hold. */
function pullAt(e: number) { const c = Math.max(-.999, (e - LAST) / PULL), k = Math.ceil(c - 1e-6), n = k - c; return { k, n, last: k <= 0, reach: [seg(n, .47, .7), seg(n, .72, .96)] as const }; }
/** Where the rope is held, from the top down: height from the edge, how far to her left, and how firmly. */
export function holdsAt(e: number) {
  const { k, last, reach } = pullAt(e); return reach.map((by, i) => { const firm = last ? 1 - by : 1 - Math.sin(Math.PI * by); return [LOW - k * PULL + GRIP[i] + PULL * by * (last ? .3 : 1), (i ? SIDE : -SIDE) * firm, firm] as const; }).sort((a, b) => b[0] - a[0]);
}
/** The ball of a boot on the stone, the heel out and lower. */
const onStone = (hip: number, knee: number) => clamp(-.85 - hip - knee, -.75, .6);
const leg = (right: boolean, hip: number, knee: number, ankle: number) => { const [h, k, a] = right ? [RH, RK, RA] : [LH, LK, LA]; J[h] = hip; J[k] = knee; J[a] = ankle; };
/** She presses herself up from so far below the edge on; how much of the way over is done when her soles would be at the edge, and all of it. */
const PRESS = .85, OVER = 47, DONE = 89;
/** `e`: how far the edge still is above her soles, in lengths of her body. `on`: how far the battle has taken her in over it, evenly. Heights are from the edge. */
export function hauls(e: number, on: number) {
  const face = thrower.face ?? mix(.57, -.1, on), { k, n, last, reach } = pullAt(e), edge = Math.max(0, e); if (e < PRESS) return overTop((PRESS - edge) / PRESS * OVER / DONE + on * (1 - OVER / DONE), face, edge);
  // on to the edge with both hands, and a press
  const press = seg(-e, -1.28, -.88), pull = last && n > .99 ? 1 : seg(n, 0, SURGE), rests = clamp((n - SURGE) / (1 - SURGE), 0, 1), d = mix(last ? mix(.47, .37, pull) : .47 - .1 * pull * (1 - seg(n, SURGE, 1)), .4, press);
  const hang = LOW + PULL * (pull - k) - .035 * Math.sin(Math.PI * rests), y = mix(hang, .02, press), h = y + edge;
  const side = e < 1.28 ? 0 : Math.sin(Math.PI * reach[0]) - Math.sin(Math.PI * reach[1]), heave = Math.sin(Math.PI * clamp(n / SURGE, 0, 1)) * (e < 1.28 ? 0 : 1);
  J[HY] = h - HIP; J[OZ] = face - d; J[OX] = .05 * side; J[TP] = .06 + .2 * heave + .45 * press; J[TR] = .14 * side - .02 * press; J[TY] = .3 * side + .2 * press; J[HP] = -.5 + .12 * heave - .2 * press; J[HW] = -.2 * side - .1 * press;
  for (const right of [true, false]) {
    const s = right ? -1 : 1, i = right ? 0 : 1, by = reach[i], held = LOW - k * PULL + GRIP[i], arc = Math.sin(Math.PI * by), stone = last ? by : 0;
    J[right ? RX : LX] = -.7; J[right ? RE : LE] = -.8; J[right ? RZ : LZ] = s * .2; J[right ? RY : LY] = 0;
    handTo(J, right, H.set(s * mix(SIDE, .24, stone), edge + (last ? mix(held, .05, by) + .12 * arc : held + PULL * by), face + mix(-.17, .1, stone) - .1 * arc), 1, h);
    // a boot stays where it is until it is taken up to the next stone, the left one as the pull runs out and the right one while she hangs
    const up = right ? seg(n, .55, .82) : seg(n, .34, .56), off = Math.sin(Math.PI * up), more = right ? 0 : seg(-e, -1.04, -.86), at = LOW + PULL * (up - k) + TREAD[i] + .28 * more;
    const [hip, knee] = legAt(d - .17 - .09 * Math.max(off, Math.sin(Math.PI * more)), y - at); leg(right, hip, knee, onStone(hip, knee));
  }
}
