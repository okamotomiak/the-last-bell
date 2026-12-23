import { struggle } from './bearPose.ts';
import { dogPose, type DogPose } from './dogPose.ts';
import * as T from 'three';
import { ANIM, HZ, type BodyMeta, type Exchange } from '../../sim/tune.ts';
import type { Animal } from '../../sim/fittings.ts';
import type { Wound } from '../../sim/wounds.ts';
import { frameAt, pose, POSE, since, type Index, type Recording } from '../recording.ts';
import { BeastRig, LEGS, newPose, type AnimalModel, type Body } from './beastRig.ts';
import { PawTrack } from './beastGait.ts';
import { add, BEAR, carry, DOG, lift } from './beastPose.ts';
import { fateAt, KEEP, TUG } from './gore.ts';

export type { AnimalModel } from './beastRig.ts';
const { smoothstep: s, clamp } = T.MathUtils;
const up = new T.Vector3(0, 1, 0), point = new T.Vector3(), angles = new T.Euler();
const start = new Float32Array(POSE), other = new Float32Array(POSE), self = new Float32Array(POSE);
const ease = (a: number, b: number, t: number) => s(t, a, b);
const yaw = (a: Float32Array) => Math.atan2(2 * (a[3] * a[5] + a[4] * a[6]), 1 - 2 * (a[3] * a[3] + a[4] * a[4]));
const delta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** Where the prey's leg is from the dog, a little nearer than its middle. */
const shin = (gap: number) => gap + Math.min(.15, Math.max(0, .54 - gap * .5)) - .13;
/** Up from 0 to 1 between a and b, and in `air` how high a paw is on that step. */
let air = 0;
const step = (t: number, a: number, b: number) => { const u = clamp((t - a) / (b - a), 0, 1); air += Math.sin(Math.PI * u); return s(t, a, b); };

const round = [0, 0], spots = new Float64Array(8);
const p = newPose(), shift = LEGS.map(() => new Float64Array(4));

// The state below contains footfall checkpoints only. The same tick has the
// same contacts after seeking backwards.
export class AnimalMotion {
  private tracks = new Map<number, PawTrack>();
  private rigs = new Map<Animal, BeastRig>();
  private current?: Recording;
  rig(k: Animal, body: { userData: Body['userData'] | T.SkinnedMesh['userData']; geometry: T.BufferGeometry }) {
    let rig = this.rigs.get(k);
    if (!rig) this.rigs.set(k, rig = new BeastRig(body as Body, k));
    return rig;
  }
  track(k: Animal, rig: BeastRig, slot: number, seed: number, r?: Recording | null) {
    if (r && this.current !== r) { this.current = r; this.tracks.clear(); }
    let t = this.tracks.get(slot);
    if (!t) this.tracks.set(slot, t = new PawTrack(k, rig.home, rig.hip, seed));
    return t;
  }

  apply(mesh: AnimalModel, k: Animal, b: BodyMeta, a: Float32Array, floor: number,
    tick: number, seed: number, r: Recording | null | undefined, idx: Index | null, ws: readonly Wound[], gore: boolean) {
    const dog = k === 'dog', live = !!b.animal && b.slot >= 0 && !!r?.frames.length && !!idx;
    const rig = this.rig(k, mesh), code = live ? Math.floor(a[8] + .001) : ANIM.move;
    const down = live ? idx.down.get(b.id) : undefined;
    const dead = down !== undefined && tick >= down;
    const age = dead ? (tick - down) / HZ : 0;
    // The forehand gives way first, the weight goes over sideways, then the legs come to rest.
    const collapse = dead ? ease(0, dog ? .33 : .46, age) : 0;
    const roll = dead ? ease(.17, dog ? .72 : 1.02, age) : 0;
    const rest = dead ? ease(.34, dog ? .88 : 1.22, age) : 0;
    const flop = live ? clamp((.85 - (1 - 2 * (a[3] ** 2 + a[5] ** 2))) / .35, 0, 1) : 0;
    const fold = dead ? collapse : .63 * flop, active = 1 - fold;
    const hit = live ? idx.hurts.get(b.id)?.findLast(t => t <= tick) : undefined;
    const recoil = hit === undefined ? 0 : Math.sin(Math.PI * clamp((tick - hit) / (dog ? 21 : 27), 0, 1) ** .6) * (1 - fold);
    const last = ws.findLast(v => v.part.startsWith('leg') || v.part.startsWith('arm'));
    let face = yaw(a), gap = dog ? .92 : 1.45, gap0 = gap, gapB = gap, pull = 0, shake = 0, held = 0;
    let phase = code === ANIM.strike ? a[8] - code : 0, side = seed < .5 ? 1 : -1;
    let stamp = -Infinity, action: Exchange | undefined, pounce: DogPose | undefined, spacing = 0, result: Exchange['result'] | undefined, circle = 0, leaving = false, since0 = 0;
    if (live && !dead) {
      const exchanges = idx.exchanges;
      for (let i = since(exchanges, tick + .001) - 1; i >= 0 && exchanges[i].tick >= tick - TUG - KEEP; i--) {
        const e = exchanges[i];
        if (e.from !== b.slot) continue;
        const elapsed = tick - e.tick, target = r.bodies[e.to];
        if (!target) break;
        if (e.bear) action = e;
        if (e.result !== 'windup') {
          // Keep the follow-through after the AI acquires its next target.
          stamp = e.tick;
          if (!dog && !action && elapsed < 33) phase = .55 + elapsed / 72;
          if (dog && gore && e.result === 'hit' && idx.down.get(target.id) === e.tick) {
            const f = fateAt(r, target.id, tick), m = f?.maul;
            if (f && m?.dog && tick < m.drop) {
              const end = f.off ? f.tick : m.from + TUG;
              pull = (1 - s(tick, end, end + 8)) * s(elapsed, 0, 4);
              held = f.off ? s(tick, end, end + 7) : 0;
              shake = Math.sin(elapsed * .78) * (pull + held * .23);
            }
          }
        }
        let strength = Math.max(action ? struggle(action, tick)?.fade ?? 0 : 0, !dog ? s(phase, 0, .17) * (1 - s(phase, .69, .98)) : 0, pull, s(phase, .06, .43) * (1 - s(phase, .56, .88)));
        const tracked = dog && (e.result === 'windup' ? code === ANIM.strike && elapsed < 70 : elapsed < 29);
        if ((tracked || strength) && pose(r, e.to, tick, frameAt(r, tick), other)) {
          const dx = other[0] - a[0], dz = other[2] - a[2];
          gap = Math.hypot(dx, dz);
          // Paws step to a place chosen once, so they stay put while the opponent is moved about.
          let from = e.start ?? e.tick, last = e;
          for (let j = i; j >= 0 && exchanges[j].tick > e.tick - 60; j--) {
            const v = exchanges[j];
            if (v.from !== b.slot) continue;
            if (!dog && !e.start && v.result === 'windup') { from = v.tick; break; }
            if (v !== e && v.result !== 'windup' && v.tick > e.tick - 29 && last === e) last = v;
          }
          gap0 = dog && e.result === 'windup' ? gap : pose(r, e.to, from, frameAt(r, from), other) && pose(r, b.slot, from, frameAt(r, from), self) ? Math.hypot(other[0] - self[0], other[2] - self[2]) : gap;
          gapB = gap0;
          if (dog && last !== e && pose(r, e.to, last.tick, frameAt(r, last.tick), other) && pose(r, b.slot, last.tick, frameAt(r, last.tick), self)) gapB = Math.hypot(other[0] - self[0], other[2] - self[2]);
          if (tracked) {
            result = e.result;
            pounce = dogPose(e, tick, phase, gap, idx.down.get(target.id));
            // Keep room for the muzzle between successive bites, even when
            // the two physics capsules have stopped almost touching.
            spacing = (1 - s(gap, .98, 1.38)) * (last === e && e.result === 'windup' ? s(elapsed, 0, 11) : 1) * (e.result === 'windup' ? 1 : 1 - s(elapsed, 19, 29));
            // It lets go to one side and comes in again from there.
            if (last.result !== 'windup' && !((idx.down.get(target.id) ?? Infinity) <= last.tick) && pose(r, e.to, last.tick, frameAt(r, last.tick), other)) {
              circle = (last.tick % 2 ? .34 : -.34) * (e === last ? 1 : 1 - s(e.tick - last.tick, 19, 29));
              round[0] = other[0]; round[1] = other[2]; since0 = tick - last.tick; leaving = e === last;
            }
            strength = Math.max(spacing, pounce?.weight ?? 0, pull);
          }
          if (gap > .09) face += delta(face, Math.atan2(dx, dz)) * strength;
        }
        break;
      }
    }
    if (live && dead && pose(r, b.slot, down, frameAt(r, down), start)) face = yaw(start);
    // Swings the body, or one paw, round the opponent.
    let x = a[0], z = a[2];
    const free = leaving && result === 'hit' ? 11 : 4, fly = pounce?.t ?? -43;
    const swing = (c: number, v: Float64Array | null, px: number, pz: number) => {
      const wx = px - round[0], wz = pz - round[1], cs = Math.cos(c), sn = Math.sin(c), nx = wx * cs + wz * sn - wx, nz = wz * cs - wx * sn - wz;
      if (v) { v[0] += nx; v[2] += nz; } else { x += nx; z += nz; }
    };
    if (circle) {
      const c = circle * (leaving ? s(since0, free, free + 9) * (1 - s(since0, 19, 29)) : 1 - s(fly, -11, 1));
      face += c; swing(c, null, x, z);
    }
    const grip = action && struggle(action, tick), sin = Math.sin(face), cos = Math.cos(face);
    const attack = (pounce?.weight ?? Math.max(grip?.fade ?? 0, s(phase, .02, .25) * (1 - s(phase, .78, .99)))) * active;
    const drive = active * (1 - Math.max(pull, held));

    // How far the fight carries the body forward and sideways, and which paws have stepped after it.
    let ahead = 0, across = 0;
    for (const v of shift) v.fill(0);
    const travel = live ? this.track(k, rig, b.slot, seed, r).at(r.frames, b.slot, frameAt(r, tick), tick) : this.track(k, rig, -1, seed).still(a[0], a[2], face);
    const move = (i: number, by: number, high: number, left = 0) => { const v = shift[i]; v[0] += sin * by + cos * left; v[2] += cos * by - sin * left; v[1] += air * high; air = 0; };
    if (dog && pounce && live) {
      // It lands on the paws and holds on with them, though the body behind them still slows down.
      const { t } = pounce, away = result === 'hit' ? 11 : 4;
      if (t > 0) {
        const track = this.track(k, rig, b.slot, seed, r);
        track.at(r.frames, b.slot, frameAt(r, stamp), stamp).paw.forEach((q, i) => { spots[i * 2] = q.x; spots[i * 2 + 1] = q.z; });
        track.at(r.frames, b.slot, frameAt(r, tick), tick);
      }
      for (let i = 0; i < 4; i++) {
        const near = (rig.limbs[i].side === pounce.side ? 0 : 1.5) + (i < 2 ? 0 : 1.5), w = 1 - s(t, away + near, away + near + 5), q = travel.paw[i];
        shift[i][3] = s(t, -5, 1) * w;
        if (t > 0) { q.x += (spots[i * 2] - q.x) * w; q.z += (spots[i * 2 + 1] - q.z) * w; }
      }
    }
    if (circle) for (let i = 0; i < 4; i++) {
      const front = i < 2, near = rig.limbs[i].side === (circle > 0 ? 1 : -1) ? 0 : 1.5, home = free + near + (front ? 0 : 1.5);
      let w = 1 - s(fly, front ? -11 : -9, front ? 1 : 3);
      if (leaving) { w = s(since0, home, home + 5) * (1 - s(since0, 19.5 + i * 1.1, 24.5 + i * 1.1)); }
      swing(circle * w, shift[i], travel.paw[i].x, travel.paw[i].z);
    }
    if (dog && result) {
      // Off the hind legs, down on the forepaws, hind paws under the body. Then back out of reach, to leap again.
      const t = result === 'windup' ? fly : tick - stamp, reach = clamp(shin(gap0) - .66, -.3, .24), room = clamp(gapB - .89, -.38, 0);
      for (let i = 0; i < 4; i++) {
        const front = i < 2, near = pounce && rig.limbs[i].side !== pounce.side ? 1.5 : 0, from = front ? -11 : -9, to = (front ? 1 : 3) + near * .6;
        const home = free + near + (front ? 0 : 1.5);
        const out = step(t, from, to); air *= 1.12;
        const inn = step(t, home, home + 5), rest = result === 'windup' ? spacing : (1 - s(gapB, .98, 1.38)) * (1 - step(t, 19.5 + i * 1.1, 24.5 + i * 1.1)), land = out * (1 - inn);
        move(i, reach * land + room * rest * (1 - land), (t < to + .01 ? .17 : .06) * drive, (front ? .19 : .02) * (pounce?.side ?? 0) * land);
      }
    }
    if (!dog && phase > 0 && !action) {
      const want = clamp(gap - 1.42, -.56, .06);
      ahead = want * active * s(phase, 0, .24) * (1 - s(phase, .67, .97));
      const by = clamp(gap0 - 1.42, -.56, .06);
      for (let i = 0; i < 4; i++) { const at = [.1, .02, .06, .14][i]; const w = step(phase, at, at + .13) * (1 - step(phase, .66 + at, .66 + at + .15)); move(i, by * w, Math.min(.1, Math.abs(by) * .5)); }
    }
    if (action) {
      const elapsed = tick - action.tick, fade = grip?.fade ?? 1, lunge = s(phase, .31, .55);
      const push = grip ? 1 - s(grip.age, 0, 24) : action.result === 'windup' ? lunge : 1 - s(elapsed, 0, 18), pin = grip ? 1 - push : 0;
      const closing = grip || action.result !== 'windup' ? push : s(phase, 0, .21);
      ahead = active * fade * (closing * clamp(gap - 1.46, -.66, .08) + pin * clamp(gap - 1.23, -.34, .42));
      const t = grip ? grip.age : action.result === 'windup' ? -99 : elapsed;
      // The hind paws walk up behind the pinned body and back again on release.
      for (let i = 2; i < 4; i++) { const w = step(t, i * 9 - 8, i * 9 + 6) * (grip ? 1 : 0); move(i, clamp(gap0 - 1.32, -.3, .3) * w * fade, .07); }
    }

    const busy = Math.min(1, attack + pull + held * .5);
    const at = (mx: number, mz: number) => {
      carry(p, rig, travel, mx, mz, face, tick, seed, busy, shift);
      if (last && active > .5) {
        // The hurt leg is held up at rest. On the move it is snatched off the ground and the head jerks as it lands.
        const i = LEGS.indexOf(last.part as typeof LEGS[number]), q = travel.paw[i], front = i < 2, on = s(travel.speed, .06, .5);
        const early = q.air < 0 ? s(q.stand, .45, .8) : 1 - s(q.air, 0, .3), load = q.air < 0 ? Math.sin(Math.PI * Math.min(1, q.stand * 1.4)) : 0;
        lift(p, rig, i, dog ? [-.01, .055, .02, .55, .5] : [-.01, .08, .03, .4, .3], (1 - attack) * active * ((1 - on) * .85 + on * early));
        p.neck += (front ? -.2 : .16) * load * on; p.head += (front ? -.1 : .06) * load * on; p.y += (front ? .02 : .012) * load * on;
        p.x -= rig.limbs[i].side * (dog ? .02 : .05) * active; p.roll += rig.limbs[i].side * .05 * active;
      }
      add(p, rig, (dog ? DOG : BEAR).flinch, recoil * (1 - .68 * attack), side);
      if (dog) this.bite(rig, pounce, phase, drive, active, pull, held, shake);
      else if (action) this.maul(rig, action, grip, phase, tick, active);
      else this.swipe(rig, phase, active, last?.part === 'armL' ? -1 : last?.part === 'armR' ? 1 : side);
      if (fold) this.fall(rig, dog, fold, rest, dead, age, roll, side);
      rig.solve(p);
    };
    if (dog && pounce) {
      // Bring the muzzle to the leg it bites, with the paws already where they are.
      const anchor = pounce.reach * pounce.near * drive, wind = -(.105 * pounce.load + .06 * pounce.spring + .075 * pounce.recoil) * drive;
      const back = clamp(gap - .89, -.38, 0) * spacing * drive;
      for (let n = 0; n < 2; n++) {
        at(x + sin * ahead + cos * across, z + cos * ahead - sin * across);
        rig.nose(point);
        const along = clamp(shin(gap) - .115 * pounce.pull - point.z, -.56, .3), over = clamp(.12 * pounce.side - point.x, -.32, .32);
        ahead = back + (along - back) * anchor + wind; across = over * anchor;
      }
    } else if (dog) ahead = clamp(gap - .89, -.38, 0) * spacing * drive;
    mesh.position.set(x + sin * ahead + cos * across, floor, z + cos * ahead - sin * across);
    at(mesh.position.x, mesh.position.z);
    rig.write(mesh, p.breath);
    mesh.quaternion.setFromAxisAngle(up, face);
    const turn = side * -(roll * 1.52 + .07 * Math.sin(Math.PI * rest));
    if (turn) mesh.rotateZ(turn);
    mesh.scale.setScalar(1);
    if (dead || fold) {
      const sn = Math.sin(turn), cs = Math.cos(turn);
      let low = Infinity;
      for (const i of mesh.userData.support) {
        mesh.getVertexPosition(i, point);
        low = Math.min(low, point.x * sn + point.y * cs);
      }
      // Lying down the lowest corner touches the ground. While it still stands, its paws do.
      mesh.position.y -= dead ? low * ease(0, .2, age) + (dog ? .014 * rest : 0) : low * fold;
      const off = dog ? .27 : .46;
      mesh.position.x += cos * sn * off; mesh.position.z -= sin * sn * off;
      if (dead && gore && r) {
        const flat = fateAt(r, b.id, tick)?.flat ?? 0;
        if (flat) mesh.scale.set(1 - flat * roll * .82, 1 + flat * .12, 1);
        mesh.position.y -= flat * roll * (dog ? .11 : .21);
      }
    }
    return stamp;
  }
  private bite(rig: BeastRig, q: DogPose | undefined, phase: number, drive: number, active: number, pull: number, held: number, shake: number) {
    if (q) {
      add(p, rig, DOG.crouch, (q.load + .22 * q.recoil) * drive);
      add(p, rig, { ...DOG.spring, arms: undefined, legs: undefined }, q.spring * (1 - q.reach * .6) * drive);
      add(p, rig, DOG.bite, q.reach * drive);
      add(p, rig, DOG.brace, q.settle * drive);
      p.y += q.lift * drive; p.yaw += q.twist * drive * .7; p.bend += q.twist * drive * .8;
      // Holding on: the shake starts at the skull, runs down the neck and rocks the shoulders after it.
      const beat = (late: number) => Math.sin((q.t - 1 - late) * .74) * q.hold * s(q.t, 1, 4) * drive;
      p.headYaw += .3 * beat(0); p.headRoll += .2 * beat(.6); p.neckYaw += .2 * beat(1); p.bend += .16 * beat(1.8); p.roll += .05 * beat(2.4);
      p.jaw += (.95 * q.jaw * drive) * (1 - p.jaw) - p.jaw * .55 * q.hold * (1 - q.jaw);
      // In the air the paws tuck, then reach for the ground.
      for (let i = 0; i < 4; i++) {
        const h = Math.min(1, p.paw[i][1] / .15) * q.spring * drive;
        p.paw[i][3] += (i < 2 ? .5 : .55) * h; p.paw[i][4] += .5 * h; p.paw[i][2] += (i < 2 ? .09 : -.07) * h;
      }
    } else add(p, rig, DOG.crouch, s(phase, 0, .29) * (1 - s(phase, .29, .51)) * active);
    const w = Math.max(pull, held * .4);
    if (w) {
      add(p, rig, DOG.dip, (pull * .8 + held * .25) * active);
      add(p, rig, DOG.brace, pull * active);
      p.headYaw += .62 * shake * active; p.neckYaw += .3 * shake * active; p.headRoll += .35 * shake * active; p.bend += .24 * shake * active; p.roll -= .07 * shake * active;
      p.jaw += (.3 - p.jaw) * w * active;
    }
  }
  private swipe(rig: BeastRig, phase: number, active: number, side: number) {
    if (!phase) return;
    // The forepaw starts outside the shoulder, crosses at 55%, then drops.
    const load = s(phase, .035, .31), high = s(phase, .31, .45), strike = s(phase, .44, .55), through = s(phase, .55, .68);
    add(p, rig, BEAR.wind, (load - high) * active, side);
    add(p, rig, BEAR.reach, (high - strike) * active, side);
    add(p, rig, BEAR.strike, (strike - through) * active, side);
    add(p, rig, BEAR.follow, (through - s(phase, .7, .96)) * active, side);
    p.jaw += active * .8 * load * (1 - s(phase, .56, .86)) * (1 - p.jaw);
  }
  private maul(rig: BeastRig, e: Exchange, grip: ReturnType<typeof struggle>, phase: number, tick: number, active: number) {
    const elapsed = tick - e.tick, age = grip?.age ?? 0, fade = grip?.fade ?? 1, snap = grip?.snap ?? 0;
    const load = s(phase, 0, .31), lunge = s(phase, .31, .55);
    const push = grip ? 1 - s(age, 0, 24) : e.result === 'windup' ? lunge : 1 - s(elapsed, 0, 18), pin = grip ? 1 - push : 0;
    const kick = e.result === 'grapple' ? s(elapsed, 0, 14) - s(elapsed, 14, 39) : 0;
    add(p, rig, BEAR.gather, grip ? 0 : (load - lunge) * active);
    add(p, rig, BEAR.drive, push * fade * active);
    add(p, rig, BEAR.pin, pin * fade * active);
    add(p, rig, BEAR.tug, ((grip?.pull ?? 0) + .75 * snap) * fade * active);
    add(p, rig, BEAR.withdraw, kick * active);
    // With its weight on the paws it tears from side to side with the neck.
    const worry = pin * fade * active * (.25 + .75 * snap);
    p.headYaw += worry * .3 * Math.sin(age * .33); p.headRoll += worry * .2 * Math.sin(age * .33 - .7); p.neckYaw += worry * .14 * Math.sin(age * .33 - .5);
    p.headYaw += .5 * kick * Math.sin(elapsed * .14) * active;
    p.jaw += active * Math.min(1, fade * (.75 * push + .65 * snap + .2 * pin) + .6 * kick) * (1 - p.jaw);
  }
  private fall(rig: BeastRig, dog: boolean, fold: number, rest: number, dead: boolean, age: number, roll: number, side: number) {
    const shape = dog ? DOG : BEAR, size = rig.hip;
    add(p, rig, shape.fold, fold * (1 - rest));
    if (!dead) return;
    for (const k of ['x', 'y', 'pitch', 'yaw', 'roll', 'flex', 'bend', 'twist', 'neck', 'head', 'headYaw', 'headRoll', 'neckYaw', 'breath', 'tail', 'tailYaw', 'curl', 'z', 'jaw'] as const) p[k] *= 1 - rest;
    add(p, rig, shape.rest, rest);
    // Low side is `side`. The legs above sag towards the ground, the head goes down last.
    const slump = ease(dog ? .5 : .75, dog ? 1.05 : 1.5, age), kick = Math.exp(-(((age - (dog ? 1.25 : 1.75)) / .16) ** 2)) * Math.sin(age * 38);
    for (let i = 0; i < 4; i++) {
      if (rig.limbs[i].side !== side) p.paw[i][0] += side * size * (dog ? .4 : .55) * roll;
      p.paw[i][2] += kick * size * (i === 1 || i === 2 ? .035 : .015);
      p.paw[i][3] += .3 * slump;
    }
    p.headYaw += side * (dog ? .07 : .3) * slump; p.neckYaw += side * (dog ? .06 : .14) * slump; p.tailYaw += side * .15 * slump;
    // Two last breaths, the second shallower. Then nothing.
    const breath = (at: number, deep: number) => deep * Math.exp(-(((age - at) / .3) ** 2));
    p.breath = dog ? breath(1.5, .05) + breath(2.75, .028) : breath(1.9, .045) + breath(3.6, .025);
  }
}

// A real, deformed muzzle vertex, evaluated before drawing either victim.
// Dropped items use the existing deterministic replay trajectory.
export function mouth(mesh: AnimalModel, out: T.Matrix4, tick: number, stamp: number) {
  mesh.getVertexPosition(mesh.userData.muzzle, point);
  point.y -= .019;
  mesh.updateMatrix();
  return out.copy(mesh.matrix).multiply(newRotation.makeRotationFromEuler(angles.set(0, -.6, 1.37 + .16 * Math.sin((tick - stamp) * .78)))).setPosition(point.applyMatrix4(mesh.matrix));
}
const newRotation = new T.Matrix4();
