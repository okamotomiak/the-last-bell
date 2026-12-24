// Earth thrown up where a galloping horse pushes off: once a stride behind the hind hooves and once, less, behind the fore. Read off the recording, so a jump shows the same.
import { HZ } from '../../sim/tune.ts';
import { frameAt, pose, POSE, type Recording } from '../recording.ts';
import { seedOf } from './cast.ts';
import { stateAt, still, type State } from './mountRig.ts';

/** When in the stride the hooves leave the ground, how far behind the middle that is, and how much goes up. */
const OFF = [[.82, -.85, 1], [.2, .55, .55]] as const, STEP = 2, LASTS = 66;
const A = new Float32Array(POSE);
let was: State | undefined, is: State | undefined; // made at first use: these files load one another in a ring
export type Clod = (at: readonly number[], secs: number, key: number, power: number, vx: number, vz: number) => void;
export function clods(r: Recording, tick: number, throws: Clod) {
  for (const b of r.bodies) {
    const heavy = b?.type === 'warhorse'; if (!b || b.slot < 0 || b.born > tick || !heavy && b.type !== 'bayHorse' || b.died < tick - LASTS) continue; const seed = seedOf(b.id);
    for (let t = Math.floor(tick / STEP) * STEP, from = Math.max(b.born + STEP, tick - LASTS); t >= from; t -= STEP) {
      const s = stateAt(r, b.slot, b.type!, t, seed, is ??= still('warhorse')); if (s.dead || Math.abs(s.v) < 3.6) continue; const before = stateAt(r, b.slot, b.type!, t - STEP, seed, was ??= still('warhorse')).gait;
      OFF.forEach(([when, z, by], i) => { const n = Math.floor(s.gait - when); if (n === Math.floor(before - when) || !pose(r, b.slot, t, frameAt(r, t), A)) return;
        const yaw = Math.atan2(2 * (A[3] * A[5] + A[4] * A[6]), 1 - 2 * (A[3] * A[3] + A[4] * A[4])), x = Math.sin(yaw), c = Math.cos(yaw), side = n % 2 ? .16 : -.16;
        throws([A[0] + x * z + c * side, A[1] - b.dims[0] - b.dims[1] + .04, A[2] + c * z - x * side], (tick - t) / HZ, n * 37 + b.slot * 101 + i, by * (heavy ? 1 : .6) * Math.min(1.3, Math.abs(s.v) / 6), -x * 1.5, -c * 1.5); });
    }
  }
}
