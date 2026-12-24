// All tool and palm coordinates share a worker's local frame (+z into the
// station). Sampling the recording clock also makes reverse scrubbing safe.
import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { ANIM, type BodyMeta } from '../../sim/tune.ts';
import { alive, pose, POSE, type Recording, type Index } from '../recording.ts';
import { seedOf } from './cast.ts';

type Trade = 'lumber' | 'quarry' | 'farm' | 'study' | 'healer';
function isTrade(kind: BodyMeta['type']): kind is Trade {
  return kind === 'lumber' || kind === 'quarry' || kind === 'farm' || kind === 'study' || kind === 'healer';
}

export class WorkPose {
  kind: Trade = 'lumber';
  right = new Vector3();
  left = new Vector3();
  tool = new Matrix4();
  lean = 0;
  twist = 0;
  knee = 0;
  look = 0;
  /** How far the right and the left leg are drawn up besides, from 0 to 1. */
  readonly step = [0, 0];
  /** How far the bow is off his left hand and across his back. */
  slung = 0;
  sample(kind: Trade, phase: number) {
    this.kind = kind;
    const angle = phase * 2 * Math.PI, s = Math.sin(angle), c = Math.cos(angle);
    const { right, left, tool } = this;
    this.knee = .27;
    this.look = .35;
    if (kind === 'lumber') {
      // The kerf stays on the same line. Lead the return stroke with
      // the shoulders and carry both palms on the near transverse grip.
      this.lean = .23 + .143 * s + .028 * c;
      this.twist = .06 * c;
      this.knee += .12 * s;
      tool.makeTranslation(0, .895, .763 + .142 * s);
      right.set(-.088, .146, -.4).applyMatrix4(tool);
      left.set(.088, .146, -.4).applyMatrix4(tool);
    } else if (kind === 'quarry') {
      // Slow lift, quick blow and a smaller bounce off the chisel cap.
      const rise = MathUtils.smoothstep(phase, .03, .54) - MathUtils.smoothstep(phase, .57, .75)
        + .13 * Math.max(0, Math.sin(MathUtils.clamp((phase - .75) * 5, 0, 1) * Math.PI));
      this.lean = .27 - .16 * rise;
      this.twist = .1 - .23 * rise;
      this.knee += .13 * (1 - rise);
      tool.makeRotationZ(1.24 * rise).setPosition(-.144 - .053 * rise, 1.136 + .135 * rise, .38 - .14 * rise);
      right.setFromMatrixPosition(tool);
      left.set(.066, .98, .38);
    } else if (kind === 'farm') {
      // Arc out above the bed. Draw the edge back in the soil, sliding
      // the forward hand along the shaft as the worker straightens.
      const lift = Math.max(0, -s);
      this.lean = .34 + .14 * c;
      this.twist = -.13 - .07 * s;
      this.knee = .48 + .18 * c;
      this.look = .49;
      tool.makeRotationX(-.575 - .155 * c - .23 * lift).multiply(roll.makeRotationZ(.39))
        .setPosition(.295, .398 + .24 * lift, .884 + .149 * c);
      right.set(0, 1.012 - .155 * lift, 0).applyMatrix4(tool);
      left.set(0, .781 - .144 * lift, 0).applyMatrix4(tool);
    } else if (kind === 'study') {
      this.lean = .16 - .064 * s;
      this.twist = .09 * c;
      tool.makeRotationZ(angle).setPosition(-.094, 1.054, .51);
      right.set(.123, 0, -.134).applyMatrix4(tool);
      left.set(.187, 1.003, .38);
    } else {
      // The bowl rests in the left palm. Pivot the pestle about its tip
      // so it traces the inside of the bowl even at full wrist extension.
      this.lean = .16 + .044 * Math.sin(2 * angle);
      this.twist = .087 * c;
      this.look = .5;
      tool.makeRotationX(.24 * s).multiply(roll.makeRotationZ(.35 - .18 * c))
        .setPosition(.024 + .037 * c, 1.002 + .02 * c * c, .347 + .035 * s);
      right.set(0, .178, 0).applyMatrix4(tool);
      left.set(.118, .99, .347);
    }
    return this;
  }
}
const roll = new Matrix4(), unit = new Float32Array(POSE), site = new Float32Array(POSE);
const rel = new Vector3(), rotation = new Quaternion();
const period: Record<Trade, number> = { lumber: 66, quarry: 58, farm: 82, study: 78, healer: 54 };

class Job extends WorkPose {
  slot = -1;
  position = new Vector3();
  facing = new Quaternion();
  /** He splits logs beside the shed instead of sawing in it. */
  chops = false;
}

export class Stations {
  private roster: BodyMeta[] = [];
  private pool: Job[] = [];
  readonly workers = new Map<number, Job>();
  readonly staffed = new Set<number>();
  clear() {
    this.workers.clear();
    this.staffed.clear();
    this.roster.length = 0;
  }
  prepare(r: Recording, idx: Index, tick: number, fi: number) {
    this.clear();
    if (!r.scenario.village) return;
    for (const b of r.bodies) {
      if (b?.kind === 'building' && isTrade(b.type) && alive(b, tick)) this.roster.push(b);
    }
    if (!this.roster.length) return;
    for (const u of r.bodies) {
      if (u?.type !== 'villager' || !alive(u, tick) || !pose(r, u.slot, tick, fi, unit)
        || Math.floor(unit[8] + .001) !== ANIM.work || unit[9] <= 0) continue;
      const note = idx.note(u.id, tick);
      const id = note?.state === 'work' ? note.site : undefined;
      let best = Infinity;
      const n = this.workers.size, job = this.pool[n] ??= new Job();
      // Old saves have no station ID. Prefer the nearest facade the worker
      // faces, even with two workshops back to back or a rotated building.
      for (const b of this.roster) {
        if ((id && b.id !== id) || !isTrade(b.type) || !pose(r, b.slot, tick, fi, site)
          || site[9] <= 0 || site[8] < .995 || site[8] >= 2) continue;
        rotation.fromArray(site, 3);
        rel.set(unit[0]-site[0], 0, unit[2]-site[2]).applyQuaternion(rotation.invert());
        const x = Math.abs(rel.x) - b.dims[0]/2, z = Math.abs(rel.z) - b.dims[2]/2;
        const gap = Math.max(x, z);
        if (gap > 1.15 || gap < -.2) continue;
        const forward = 2 * unit[4] * unit[6] * (site[0]-unit[0]) + (1-2*unit[4]**2) * (site[2]-unit[2]);
        const score = gap - .35 * forward;
        if (score >= best) continue;
        best = score;
        const side = x > z;
        let yaw = side ? -Math.sign(rel.x)*Math.PI/2 : rel.z > 0 ? Math.PI : 0;
        // Leave room between the knuckles and the wall. Keep feet on
        // the same side as the recorded worker, including side doors.
        const space = b.type === 'healer' || b.type === 'lumber' ? .72 : b.type === 'farm' ? .585 : .57;
        const reach = MathUtils.clamp(space-gap, -.18, .22);
        if (side) rel.x += Math.sign(rel.x)*reach;
        else rel.z += Math.sign(rel.z)*reach;
        // Angle the saw through the open bay, clear of the shed posts.
        if (b.type === 'lumber') {
          const across = side ? rel.z : rel.x;
          const swing = Math.atan2(MathUtils.clamp(-across, -.53, .53), .95);
          yaw += (side ? Math.sign(rel.x) : -Math.sign(rel.z)) * swing;
        }
        rotation.invert();
        job.position.copy(rel).applyQuaternion(rotation);
        job.position.x += site[0];
        job.position.z += site[2];
        job.position.y = unit[1] - u.dims[0] - u.dims[1];
        job.facing.set(0, Math.sin(yaw/2), 0, Math.cos(yaw/2)).premultiply(rotation);
        job.kind = b.type;
        job.slot = b.slot;
      }
      if (!Number.isFinite(best)) continue;
      job.sample(job.kind, (tick / period[job.kind] + seedOf(u.id)) % 1);
      job.chops = job.kind === 'lumber' && seedOf(u.id) * 10 % 1 < .5; if (!job.chops) this.staffed.add(job.slot);
      this.workers.set(u.slot, job);
    }
  }
}
