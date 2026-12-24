// The hooves of a horse stay where they came down until they lift, however the horse turns or slows over them, and every one that comes down is heard.
// Worked out on every second tick from what is recorded, a second and a half back after a jump: by then each hoof has come down anew, so it does not matter where one starts.
import { HZ, type BodyMeta } from '../../sim/tune.ts';
import { frameAt, pose, POSE, type Recording } from '../recording.ts';
import type { HorseRig } from './clipRig.ts';
import type { Noise } from './gait.ts';
import { stateAt, still, type State } from './mountRig.ts';
import { loses } from './unhorsed.ts';

const GRID = 2, BACK = 90, /** how far a leg reaches after a hoof that stays behind, and ticks to bring it back under the horse */ REACH = .36, HOME = 9, /** a step to stand square again: how far off is too far, how long it takes and how high it goes */ OFF = .06, STEP = 16, HIGH = .08, /** wheeling, a leg is twisted this far under it before it is picked up and set anew, the one across from it with it */ TWIST = .24;
interface Hoof { on: boolean; x: number; z: number; /** how far it was from where the clip has it when it lifted, and when that was */ dx: number; dz: number; up: number; /** on its way back under the horse, which stands */ home: boolean }
interface Track { at: number; hooves: Hoof[] }
const A = new Float32Array(POSE), now: State = still('warhorse'), yawOf = (a: Float32Array) => Math.atan2(2 * (a[3] * a[5] + a[4] * a[6]), 1 - 2 * (a[3] * a[3] + a[4] * a[4]));
export class Hooves {
  noises: Noise[] = []; private tracks = new WeakMap<Recording, Map<string, Track>>();
  /** Tells the rig how far each hoof has to be from where its clip puts it, in the horse's own measure. */
  hold(rig: HorseRig, r: Recording, b: BodyMeta, tick: number, seed: number) {
    let all = this.tracks.get(r); if (!all) this.tracks.set(r, all = new Map()); const to = Math.floor(tick / GRID) * GRID, from = Math.ceil(b.born / GRID) * GRID; let k = all.get(b.id);
    const cold = !k || k.at > to || to - k.at > BACK; if (!k || cold) all.set(b.id, k = { at: Math.max(from, to - BACK) - GRID, hooves: rig.bare.map(() => ({ on: false, x: 0, z: 0, dx: 0, dz: 0, up: -99, home: false })) });
    rig.reach.fill(0); rig.lift.fill(0); const floor = b.dims[0] + b.dims[1];
    for (let t = k.at + GRID; t <= to; t += GRID) {
      k.at = t; if (!pose(r, b.slot, t, frameAt(r, t), A)) continue; const s = stateAt(r, b.slot, b.type!, t, seed, now); if (s.dead) { for (const h of k.hooves) h.on = false; continue; }
      loses(r, b.slot, t); rig.pose(s, 0, 0, t / HZ, seed); const yaw = yawOf(A), c = Math.cos(yaw), n = Math.sin(yaw), y = A[1] - floor;
      k.hooves.forEach((h, i) => { const p = rig.bare[i], px = p.x + rig.aside, x = A[0] + px * c + p.z * n, z = A[2] - px * n + p.z * c;
        if (h.home && t - h.up >= STEP) { h.home = false; h.dx = h.dz = 0; } else if (h.on && Math.hypot(h.x - x, h.z - z) > (rig.stands ? OFF : Math.abs(s.v) < 2 && Math.abs(s.turn) > 1.2 ? TWIST : 9) && !k!.hooves.some((o, j) => o.home && (rig.stands || i + j !== 3))) h.home = true;
        const on = !h.home && rig.planted >> i & 1;
        if (on && !h.on) { const left = 1 - Math.min(1, (t - h.up) / HOME); h.x = x + h.dx * left; h.z = z + h.dz * left; if (!cold && tick - t < 6 && (Math.abs(s.v) > .3 || rig.stands) && this.noises.length < 64) this.noises.push({ what: 'step', type: b.type!, x, y, z, speed: Math.abs(s.v) }); }
        if (on) { const dx = h.x - x, dz = h.z - z, far = Math.hypot(dx, dz) / REACH; if (far > 1) { h.x = x + dx / far; h.z = z + dz / far; } }
        else if (h.on) { h.dx = h.x - x; h.dz = h.z - z; h.up = t; }
        h.on = !!on; });
    }
    if (!pose(r, b.slot, tick, frameAt(r, tick), A)) return; const s = stateAt(r, b.slot, b.type!, tick, seed, now); if (s.dead) return; loses(r, b.slot, tick); rig.pose(s, 0, 0, tick / HZ, seed); const yaw = yawOf(A), c = Math.cos(yaw), n = Math.sin(yaw);
    k.hooves.forEach((h, i) => { const p = rig.bare[i], px = p.x + rig.aside, left = 1 - Math.min(1, (tick - h.up) / (h.home ? STEP : HOME)), dx = h.on ? h.x - A[0] - px * c - p.z * n : h.dx * left, dz = h.on ? h.z - A[2] + px * n - p.z * c : h.dz * left; rig.reach[i * 2] = dx * c - dz * n; rig.reach[i * 2 + 1] = dx * n + dz * c; rig.lift[i] = h.home ? HIGH * Math.sin(Math.PI * left) : h.on ? 0 : HIGH * Math.sin(Math.PI * left) * Math.min(1, Math.hypot(h.dx, h.dz) / .2) /* picked up over the ground it has to make good, not dragged */; });
  }
}
