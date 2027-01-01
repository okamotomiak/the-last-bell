import { struggle } from './bearPose.ts';
import { BEAR as HOLD } from '../../sim/bearCombat.ts';
import { clings, dogPose, LINGER, REST, type DogPose } from './dogPose.ts';
import * as T from 'three';
import { ablaze } from './ablaze.ts';
import { frets, panics } from './beastFire.ts';
import { ANIM, HZ, QS, STRIDE, type BodyMeta, type Exchange, type Frame } from '../../sim/tune.ts';
import type { Wound } from '../../sim/wounds.ts';
import { hash } from '../../sim/math.ts';
import { frameAt, pose, POSE, since, type Index, type Recording } from '../recording.ts';
import { BeastRig, CH, LEGS, newPose, PAW, type AnimalModel, type Beast, type Body } from './beastRig.ts';
import { DWARF } from './dwarfBlows.ts';
import { Climbs, flail, lacks, LATE, limp, linger, paddle, picks, THUD, rot, savage, SLAM, stoops, twin, stand, thrown, type Room } from './zombearMotion.ts';
import { inRect, isKnight } from '../../sim/model.ts';
import { sole } from './contact.ts';
import { BEAR_HEAVES, BEAR_LANDS } from './deaths.ts';
import { Ground } from './zombearGround.ts';
import { drop, rolled } from './zombearClips.ts';
import { PawTrack, type Steps } from './beastGait.ts';
import type { Noise } from './gait.ts';
import { add, BEAR, carry, DOG, lift } from './beastPose.ts';
import { leap, swipe, tug } from './beastClips.ts';
import { bendsOf, boutAt, dies, headingOf, LAST, roundTo, type Bout } from './duel.ts';
import { fateAt, KEEP, TUG } from './gore.ts';
import { tornOff } from './creatureLimbs.ts';
import { headless, hobble, missing, pickable, slower, striker } from './beastLame.ts';

export type { AnimalModel } from './beastRig.ts';
const { smoothstep: s, clamp } = T.MathUtils;
const up = new T.Vector3(0, 1, 0), point = new T.Vector3(), chest = new T.Vector3(), tilt = new T.Quaternion(), angles = new T.Euler();
const held0 = new Float32Array(POSE), other = new Float32Array(POSE), self = new Float32Array(POSE);
const ease = (a: number, b: number, t: number) => s(t, a, b);
const yaw = (a: Float32Array) => Math.atan2(2 * (a[3] * a[5] + a[4] * a[6]), 1 - 2 * (a[3] * a[3] + a[4] * a[4]));
const delta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** Where the prey's leg is from the dog, a little nearer than its middle. */
const shin = (gap: number) => gap + Math.min(.15, Math.max(0, .54 - gap * .5)) - .13;
/** Up from 0 to 1 between a and b, and in `air` how high a paw is on that step. */
let air = 0;
const step = (t: number, a: number, b: number) => { const u = clamp((t - a) / (b - a), 0, 1); air += Math.sin(Math.PI * u); return s(t, a, b); };

/** Dead weight leaves the ground once more as it lands. Metres, by seconds since it began to fall. */
const jounce = (age: number) => { const u = clamp((age - THUD) / .17, 0, 1); return .045 * Math.sin(Math.PI * u); };
const limb = (w: Wound) => w.part.startsWith('leg') || w.part.startsWith('arm');
/** True for a blow that arrives, whatever comes of it. */
const lands = (e: Exchange) => e.result !== 'windup' && e.result !== 'grapple' && !paired(e);
/** Part of a fight between two bears, which duel.ts draws. */
/** ticks */ const FALL = 26;
const paired = (e: Exchange) => e.bear === 'duel' || e.bear === 'blow' || e.bear === 'part';
const striking = (f: Frame, slot: number) => slot < f.n && Math.floor(f.xf[slot * STRIDE + 8] * 2 / QS + .001) === ANIM.strike;
/** Whom blow `i` ends up on. */
const aim = (list: readonly Exchange[], i: number) => {
  const e = list[i];
  if (e.result === 'windup') for (let j = i + 1; j < list.length && list[j].tick <= e.tick + 70; j++) if (list[j].from === e.from) return lands(list[j]) ? list[j].to : e.to;
  return e.to;
};

/** Drawn as a beast: the dog and the bear of the castle, and the zombie bear of the horde. */
const wild = (b: BodyMeta) => !!b.animal || b.type === 'zombear';
/** Where in its strike the zombie bear's hind paws are set for the blow. */
const SET = .36;
const off1: Room = { x: 0, z: 0, i: 0 }, off2: Room = { x: 0, z: 0, i: 0 }, round = [0, 0], spots = new Float64Array(8);
/** How far the hind leg under a zombie bear that rolls over dead is folded away. */
const tucked = (roll: number) => s(roll, 0, .2) * (1 - s(roll, .8, 1));
/** How much of vertex `i` hangs on these joints. */
function weighs(mesh: AnimalModel, i: number, ids: readonly number[]) {
  const { skinIndex, skinWeight } = mesh.geometry.attributes; let w = 0;
  for (let k = 0; k < 4; k++) if (ids.includes(skinIndex.getComponent(i, k))) w += skinWeight.getComponent(i, k);
  return w;
}
const p = newPose(), shift = LEGS.map(() => new Float64Array(4));

// A stance as plain numbers: x, z, heading, the channels, then each paw. Paws are kept by their place
// in the yard, so one that stands stays there while the body above it is still turning.
const TRUNK = 3 + CH.length, SIZE = TRUNK + 4 * PAW;
const now = new Float64Array(SIZE), before = new Float64Array(SIZE), told = new Float64Array(52), acts = new Float64Array(76), acts1 = new Float64Array(76), acts2 = new Float64Array(76), hop = new Float64Array(8);
const pack = (v: Float64Array, x: number, z: number, face: number) => {
  const sin = Math.sin(face), cos = Math.cos(face);
  v[0] = x; v[1] = z; v[2] = face;
  CH.forEach((k, i) => { v[3 + i] = p[k]; });
  p.paw.forEach((q, i) => { const o = TRUNK + i * PAW; v.set(q, o); v[o] = x + q[0] * cos + q[2] * sin; v[o + 2] = z - q[0] * sin + q[2] * cos; });
};
const unpack = (v: Float64Array) => {
  const sin = Math.sin(v[2]), cos = Math.cos(v[2]);
  CH.forEach((k, i) => { p[k] = v[3 + i]; });
  p.paw.forEach((q, i) => { const o = TRUNK + i * PAW, dx = v[o] - v[0], dz = v[o + 2] - v[1]; for (let j = 0; j < PAW; j++) q[j] = v[o + j]; q[0] = dx * cos - dz * sin; q[2] = dx * sin + dz * cos; });
};
/** A moment at which the fight changes at once: another opponent, a blow broken off, a wound, death. */
type Break = { at: number; gore: boolean; dead: boolean; off: Float64Array };
const LONGEST = 40, moments: number[] = [];

/** How far round its opponent a dog comes in again, in radians, and how far it hops back as it lets go, in metres. */
const CIRCLE = .2, HOP = .2;
// The state below contains footfall checkpoints and what each break changed only. The same tick has the
// same contacts after seeking backwards.
/** Ticks into a hold at which the weight is off the left hind paw, then the right, less half a sway. */
const TREAD = [16.8, -2.2];
/** How far from a man's middle a bear rears up to strike him: a paw reaches his chest, the muzzle does not. */
const STAND = 1.68;

const came = new Float32Array(POSE);
export class AnimalMotion {
  private tracks = new Map<number, PawTrack>();
  /** Paws that came down since the last picture was heard. */
  noises: Noise[] = [];
  private rigs = new Map<Beast, BeastRig>();
  private current?: Recording;
  private breaks = new Map<number, Break[]>();
  private climbs = new Climbs();
  private ground = new Ground();
  /** seconds, for what goes round and round */
  private clock = 0;
  private undead = false;
  private hips = new Map<number, { down: number; gore: boolean; y: number }>();
  rig(k: Beast, body: { userData: Body['userData'] | T.SkinnedMesh['userData']; geometry: T.BufferGeometry }) {
    let rig = this.rigs.get(k);
    if (!rig) this.rigs.set(k, rig = new BeastRig(body as Body, k));
    return rig;
  }
  track(k: Beast, rig: BeastRig, slot: number, seed: number, r?: Recording | null) {
    if (r && this.current !== r) { this.current = r; this.tracks.clear(); this.breaks.clear(); this.hips.clear(); this.struck.clear(); }
    let t = this.tracks.get(slot);
    if (!t) { const odd = k === 'zombear' && r && slot >= 0 ? twin(r.bodies[slot].id) : 0; this.tracks.set(slot, t = odd ? new PawTrack(k, rig.home, rig.hip, (odd > 0 ? .1 : .6) + .2 * seed, odd > 0) : new PawTrack(k, rig.home, rig.hip, seed)); }
    if (r && slot >= 0 && k !== 'dog' && k !== 'dornak') { const ls = tornOff(r, r.bodies[slot].id, Infinity); if (ls.length || t.gone.length) t.gone = ls.map(l => ({ bit: 1 << LEGS.indexOf(l.off), tick: l.tick })); }
    return t;
  }

  /** Looks at one of them as it was at another moment, without anything of that being heard. */
  apart(look: () => void, slot: number) { const n = this.noises.length, t = this.tracks.get(slot), stood = t?.stood; look(); this.noises.length = n; const now = this.tracks.get(slot); if (now && stood !== undefined) now.stood = stood; }
  /** Where everything is meant to be at a tick, straight from the recording. It jumps where the fight does. */
  private stance(out: Float64Array, rig: BeastRig, k: Beast, b: BodyMeta, a: Float32Array,
    tick: number, seed: number, r: Recording | null | undefined, idx: Index | null, ws: readonly Wound[], gore: boolean) {
    const dog = k === 'dog', undead = k === 'zombear', live = wild(b) && b.slot >= 0 && !!r?.frames.length && !!idx;
    const gone = live && !dog ? missing(tornOff(r, b.id, tick)) : 0, beat = (undead ? 62 : 72) * slower(gone), low = !(gone & gone - 1) ? 1 : .32; // on two legs it cannot get up: it throws itself in from where it lies
    const code = live ? Math.floor(a[8] + .001) : ANIM.move;
    const down = live ? idx.down.get(b.id) : undefined;
    const dead = down !== undefined && tick >= down;
    const since1 = dead ? (tick - down) / HZ : 0, bare = dead && !dog && this.bare(r!, b, tick, gore), age = undead && dead && !bare ? this.late(r!, b, down!, since1) : since1;
    const /** it dies as its clip has it: with a head and at least three legs */ own = undead && dead && !bare && low === 1;
    // The forehand gives way first, the weight goes over sideways, then the legs come to rest.
    const collapse = dead ? ease(0, dog ? .33 : .46, age) : 0;
    const roll = dead ? ease(.17, dog ? .72 : 1.02, age) : 0;
    const rest = dead ? ease(.34, dog ? .88 : 1.22, age) : 0;
    const flop = live ? clamp((.85 - (1 - 2 * (a[3] ** 2 + a[5] ** 2))) / .35, 0, 1) : 0;
    const fold = dead ? collapse : .63 * flop, active = 1 - fold;
    const hit = live ? idx.hurts.get(b.id)?.findLast(t => t <= tick) : undefined;
    const recoil = hit === undefined ? 0 : s(tick, hit, hit + (dog ? 4 : 6)) * (1 - s(tick, hit + 6, hit + (dog ? 21 : 27))) * (1 - fold);
    const last = ws.findLast(v => v.tick <= tick && limb(v) && !(gone >> LEGS.indexOf(v.part as typeof LEGS[number]) & 1));
    const travel = live ? this.track(k, rig, b.slot, seed, r).at(r.frames, b.slot, frameAt(r, tick), tick) : this.track(k, rig, -1, seed).still(a[0], a[2], yaw(a));
    let foe = -1, face = travel.yaw, gap = dog ? .92 : 1.45, gap0 = gap, gapB = gap, pull = 0, shake = 0, held = 0;
    let phase = code === ANIM.strike && !dead ? a[8] - code : 0, side = undead && dead ? this.over(r!, b, down!, seed) : seed < .5 ? 1 : -1;
    let stamp = -Infinity, action: Exchange | undefined, pounce: DogPose | undefined, spacing = 0, fresh = true, skin = .3, short = false, result: Exchange['result'] | undefined, circle = 0, leaving = false, since0 = 0, wound = 0, /** how far the last bite was over as this one began */ over = 99;
    // Which blow this is hangs on when it was begun.
    let pick = 0;
    if (undead && live) { const l = idx.exchanges; let n = 0, begun = -90; for (let i = 0, end = since(l, tick + .001); i < end; i++) if (l[i].from === b.slot && !lands(l[i]) && !paired(l[i])) { n++; begun = l[i].tick; } if (begun > tick - 90) pick = pickable(gone, picks(n - 1)); }
    if (live && !dead) {
      const exchanges = idx.exchanges;
      // The recorded code can end up to a frame before the blow it belongs to.
      if (code !== ANIM.strike || k === 'bear') for (let i = since(exchanges, tick + .001); i < exchanges.length && exchanges[i].tick < tick + 3; i++)
        if (exchanges[i].from === b.slot && lands(exchanges[i]) && (code !== ANIM.strike || !exchanges[i].bear)) { phase = Math.min(.55, Math.max(phase /* a paw on its way never goes back */, .55 - (exchanges[i].tick - tick) / (dog ? 43 : beat))); break; }
      for (let i = since(exchanges, tick + .001) - 1; i >= 0 && exchanges[i].tick >= tick - TUG - KEEP; i--) {
        const e = exchanges[i];
        if (e.from !== b.slot || paired(e) || dog && clings(exchanges, i, tick)) continue;
        // A blow may land on someone who stepped in front. The animal goes for that one from the start.
        const to = aim(exchanges, i), elapsed = tick - e.tick, target = r.bodies[to];
        if (!target) break;
        foe = to; if (e.bear) action = e;
        if (undead) { skin = target.type === 'guard' || isKnight(target.type) ? .46 : .3; short = DWARF.has(target.type ?? ''); for (let j = i; j >= 0 && exchanges[j].tick > tick - 100; j--) if (exchanges[j].from === b.slot && lands(exchanges[j]) && (e.result === 'windup' || exchanges[j] !== e)) { fresh = false; break; } }
        if (e.result !== 'windup') {
          // Keep the follow-through after the AI acquires its next target.
          stamp = e.tick;
          if (!dog && !action) phase = Math.min(1, .55 + elapsed / beat);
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
        const late = elapsed / (dog && e.result === 'hit' ? LINGER : 1);
        let strength = Math.max(action ? struggle(action, tick)?.fade ?? 0 : 0, !dog ? s(phase, 0, .4) * (1 - s(phase, .69, .98)) : 0, pull, s(phase, .06, .43) * (1 - s(phase, .56, .88)));
        const tracked = dog && (e.result === 'windup' ? (phase > 0 || code === ANIM.strike) && elapsed < 70 : late < 29);
        // The dead one stays at its victim from blow to blow, also when it does not turn to it.
        if ((tracked || strength || undead) && pose(r, to, tick, frameAt(r, tick), other)) {
          let dx = other[0] - a[0], dz = other[2] - a[2];
          gap = Math.hypot(dx, dz);
          // Paws step to a place chosen once, so they stay put while the opponent is moved about.
          let from = e.start ?? e.tick, last = e;
          for (let j = i; j >= 0 && exchanges[j].tick > e.tick - 60; j--) {
            const v = exchanges[j];
            if (v.from !== b.slot) continue;
            if (!dog && !e.start && v.result === 'windup') { from = v.tick; break; }
            if (v !== e && v.result !== 'windup' && v.tick > e.tick - 29 && last === e) last = v;
          }
          gap0 = dog && e.result === 'windup' ? gap : pose(r, to, from, frameAt(r, from), other) && pose(r, b.slot, from, frameAt(r, from), self) ? Math.hypot(other[0] - self[0], other[2] - self[2]) : gap;
          gapB = gap0;
          if (dog && last !== e) over = (e.tick - last.tick) / (last.result === 'hit' ? LINGER : 1);
          if (dog && last !== e && pose(r, to, last.tick, frameAt(r, last.tick), other) && pose(r, b.slot, last.tick, frameAt(r, last.tick), self)) gapB = Math.hypot(other[0] - self[0], other[2] - self[2]);
          if (tracked) {
            result = e.result; wound = elapsed;
            let leap = 1;
            for (let j = i; j >= 0 && exchanges[j].tick > e.tick - 90; j--) if (exchanges[j].from === b.slot && exchanges[j].result === 'windup') {
              const at = exchanges[j].tick, far = aim(exchanges, j);
              if (pose(r, far, at, frameAt(r, at), other) && pose(r, b.slot, at, frameAt(r, at), self)) leap = s(Math.hypot(other[0] - self[0], other[2] - self[2]), .75, 1);
              break;
            }
            pounce = dogPose(to === e.to ? e : { ...e, to }, tick, phase, gap, idx.down.get(target.id), leap);
            // Keep room for the muzzle between successive bites, even when
            // the two physics capsules have stopped almost touching.
            spacing = (1 - s(gap, .98, 1.38)) * (last === e && e.result === 'windup' ? s(elapsed, 0, 11) : 1) * (e.result === 'windup' ? 1 : 1 - s(late, 19, 29));
            // It lets go to one side and comes in again from there.
            if (last.result !== 'windup' && !((idx.down.get(target.id) ?? Infinity) <= last.tick) && pose(r, to, last.tick, frameAt(r, last.tick), other)) {
              const slow = last.result === 'hit' ? LINGER : 1;
              circle = (last.tick % 2 ? CIRCLE : -CIRCLE) * (e === last ? 1 : 1 - s((e.tick - last.tick) / slow, 19, 29));
              round[0] = other[0]; round[1] = other[2]; since0 = (tick - last.tick) / slow; leaving = e === last;
            }
            // It lets go before it looks away, and turns no faster than its legs can follow.
            strength = Math.max(pull, e.result === 'windup' ? last === e ? s(elapsed, 0, 21) : 1 : 1 - s(late, 9, 29));
          }
          // Once it has let go, it turns away from where the opponent was, not after someone running past.
          const past = e.tick + 11 * (e.result === 'hit' ? LINGER : 1);
          if (dog && e.result !== 'windup' && !pull && tick > past && pose(r, to, past, frameAt(r, past), other) && pose(r, b.slot, past, frameAt(r, past), self)) { dx = other[0] - self[0]; dz = other[2] - self[2]; }
          if (gap > .09) face += delta(face, Math.atan2(dx, dz)) * strength;
        }
        break;
      }
    }
    // Swings the body, or one paw, round the opponent, and a hop back from him.
    let x = a[0] - Math.sin(travel.yaw) * travel.back, z = a[2] - Math.cos(travel.yaw) * travel.back;
    const free = leaving && result === 'hit' ? 11 : 4, fly = pounce?.t ?? -43;
    const swing = (c: number, v: Float64Array | null, px: number, pz: number) => {
      const wx = px - round[0], wz = pz - round[1], out = 1 + HOP * Math.abs(c) / CIRCLE / Math.max(.4, Math.hypot(wx, wz)), cs = Math.cos(c) * out, sn = Math.sin(c) * out, nx = wx * cs + wz * sn - wx, nz = wz * cs - wx * sn - wz;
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
    if (undead && live) this.unwall(r!, b, tick, travel, (dx, dz) => { x += dx; z += dz; });
    if (dog && result) {
      // Off the hind legs, down on the forepaws, hind paws under the body. Then back out of reach, to leap again.
      const t = result === 'windup' ? fly : (tick - stamp) / (result === 'hit' ? LINGER : 1), reach = clamp(shin(gap0) - .66, -.3, .24), room = clamp(gapB - .89, -.38, 0);
      for (let i = 0; i < 4; i++) {
        const front = i < 2, near = pounce && rig.limbs[i].side !== pounce.side ? 1.5 : 0;
        // With no room to leap it does not push itself in on four legs at once: two steps, one diagonal pair after the other.
        const walks = 1 - (pounce?.leap ?? 1), pair = i === 0 || i === 3 ? 0 : 7, from = T.MathUtils.lerp(front ? -11 : -9, -14 + pair, walks), to = T.MathUtils.lerp((front ? 1 : 3) + near * .6, -5.5 + pair, walks);
        const home = free + near + (front ? 0 : 1.5);
        const out = step(t, from, to); air *= 1.12;
        // Making room for the muzzle, it gives ground one paw after the other, and lifts them no more than the way is worth.
        const back = result === 'windup' ? s(over, 19.5 + i * 1.1, 24.5 + i * 1.1) : 0, lifted = air, gives = step(wound, i, i + 12); air = lifted + (air - lifted) * back * Math.min(.5, -room * spacing * 2.5);
        const inn = step(t, home, home + 5), rest = result === 'windup' ? (1 - s(gapB, .98, 1.38)) * (1 - s(gap, 1.1, 1.5)) * (1 - back * (1 - gives)) : (1 - s(gapB, .98, 1.38)) * (1 - step(t, 19.5 + i * 1.1, 24.5 + i * 1.1)), land = out * (1 - inn);
        move(i, reach * land + room * rest * (1 - land), (t < to + .01 ? .075 + .065 * (pounce?.leap ?? 1) : .06) * drive, (front ? .19 : .02) * (pounce?.side ?? 0) * land);
        // Tugging, it backs up on its hind paws, one after the other.
        if (!front && result === 'hit') { const b = i === 2 ? 2.6 : 6.6; move(i, -.1 * step(t, b, b + 4.5) * (1 - inn) * (pounce?.near ?? 0), .05 * drive); }
      }
    }
    // The dead one keeps its head out of whoever it mauls, from its first blow until it turns away.
    const mauls = undead && (phase > 0 || code === ANIM.strike) && !action, inn = fresh ? s(phase, 0, .16) : 1, out0 = code === ANIM.strike ? 1 : 1 - s(phase, .72, .98), engaged = mauls ? inn * out0 * active : 0;
    if (mauls) {
      const by = stand(gap0, skin);
      for (let i = 0; i < 4; i++) { const at = [.06, 0, .04, .1][i], w = (fresh ? step(phase, at, at + .13) : 1) * (code === ANIM.strike ? 1 : 1 - (i < 2 ? step(phase, .62, SLAM) : step(phase, SLAM + (i - 2) * .06, SLAM + .13 + (i - 2) * .06))); move(i, (by + (i < 2 ? 0 : .16)) * w * active, .09); if (i > 1) shift[i][3] = .85 * s(phase, .42, .5) * (1 - s(phase, SLAM, .9)); } // it throws itself in off both hind paws
      if (live && active) this.rooted(r!, b, rig, travel, tick, phase, beat, foe, skin, active);
    } else if (!dog && phase > 0 && !action) {
      const want = clamp(gap - 1.42, -.56, .06);
      ahead = want * active * s(phase, 0, .24) * (1 - s(phase, .67, .97));
      const by = clamp(gap0 - 1.42, -.56, .06);
      for (let i = 0; i < 4; i++) { const at = [.1, .02, .06, .14][i]; const w = step(phase, at, at + .13) * (1 - step(phase, .66 + at, .66 + at + .15)); if (i < 2) { move(i, by * w, Math.min(.1, Math.abs(by) * .5)); continue; }
        // It rears up over its hind paws: they step in under it first, from wherever its walk left them.
        const h = rig.home[i], q = travel.paw[i], v = shift[i], hz = by + h.z + (i === 2 ? .14 : -.04) /* one before the other, or it would fall over backwards */, ex = x + sin * hz + cos * h.x - q.x, ez = z + cos * hz - sin * h.x - q.z; v[0] += ex * w * active; v[2] += ez * w * active; v[1] += 4 * w * (1 - w) * Math.min(.1, Math.hypot(ex, ez) * .5) * active; v[3] = Math.max(v[3], w * active); air = 0; }
    }
    if (action) {
      const elapsed = tick - action.tick, fade = grip?.fade ?? 1, lunge = s(phase, .31, .55);
      const push = grip ? 1 - s(grip.age, 0, 24) : action.result === 'windup' ? lunge : 1 - s(elapsed, 0, 18), pin = grip ? 1 - push : 0;
      const closing = grip || action.result !== 'windup' ? push : s(phase, 0, .21);
      ahead = active * fade * (closing * clamp(gap - STAND, -.72, .08) + pin * clamp(gap - 1.23, -.34, .42));
      const t = grip ? grip.age : action.result === 'windup' ? -99 : elapsed;
      // It pulls up short of its opponent. A paw comes down where the body is held back to, not where the run would have put it.
      const back = this.held(r!, b.slot, action, tick);
      for (let i = 0; i < 4; i++) {
        const q = travel.paw[i], was = this.held(r!, b.slot, action, tick - q.since * HZ), by = q.air < 0 ? was : was + (back - was) * s(q.air, 0, 1);
        const w = i < 2 ? s(t, 0, 18) : step(t, i * 9 - 8, i * 9 + 6);
        air *= i < 2 ? 0 : 1;
        move(i, by * (1 - w), .05);
        if (i < 2) shift[i][3] = .8 * push * fade; // the forepaw it leans on stays low
      }
      if (!(gone & 12) && (action.result !== 'windup' || phase > 0)) this.plant(r!, b, rig, travel, action, tick, t, active * fade);
      // The hind paws walk up behind the pinned body and back again on release.
      const off = action.bear === 'release' || action.bear === 'rescue' ? elapsed : -1;
      for (let i = 2; i < 4; i++) {
        const out = step(off, i * 9 - 18, i * 9 - 8), w = step(t, i * 9 - 8, i * 9 + 6) * (1 - out) * (grip ? 1 : 0); move(i, clamp(gap0 - 1.32, -.3, .3) * w, .07);
        // Hauling, it shifts its hold on the ground with the hind paw that is free of its weight, a little out and then back in.
        const n = (t - TREAD[i - 2]) / 30, k = Math.floor(n); if (k > 1) { const u = step(n - k, .36, .64); air *= 1 - out; move(i, -.17 * (k & 1 ? 1 - u : u) * (1 - out), .08); }
      }
    }

    const busy = Math.min(1, attack + pull + held * .5), wet = undead && live ? this.wet(r!, b, a) * (1 - fold) : 0;
    const at = (mx: number, mz: number, thrash = 1) => {
      this.clock = tick / HZ + seed * 3; carry(p, rig, travel, mx, mz, face, tick, seed, busy, shift);
      if (undead) { rot(p, rig, travel, tick, seed, Math.max(busy, fold)); if (since1 && age < since1 && !own && low === 1 && !this.climbs.hung(r!, b, down!)) linger(p, rig, since1); if (live && !rest) flail(p, rig, tick, this.falling(r!, b.slot, tick) * (1 - wet)); paddle(p, rig, tick, seed, wet, wet && this.sinking(r!, b, a, tick)); }
      if (last && active > .5) {
        // The hurt leg is held up at rest. On the move it is snatched off the ground and the head jerks as it lands.
        const i = LEGS.indexOf(last.part as typeof LEGS[number]), q = travel.paw[i], front = i < 2, on = s(travel.speed, .06, .5);
        const early = q.air < 0 ? s(q.stand, .45, .8) : 1 - s(q.air, 0, .3), load = q.air < 0 ? Math.sin(Math.PI * Math.min(1, q.stand * 1.4)) : 0;
        lift(p, rig, i, dog ? [-.01, .055, .02, .55, .5] : [-.01, .08, .03, .4, .3], (1 - attack) * active * ((1 - on) * .85 + on * early));
        p.neck += (front ? -.2 : .16) * load * on; p.head += (front ? -.1 : .06) * load * on; p.y += (front ? .02 : .012) * load * on;
        p.x -= rig.limbs[i].side * (dog ? .02 : .05) * active; p.roll += rig.limbs[i].side * .05 * active;
      }
      hobble(p, rig, travel, gone, tick, seed, (1 - attack * low) * (low < 1 ? 1 - rest : active) * (1 - wet), active, undead); // what lies on its belly stays down as it dies
      add(p, rig, (dog ? DOG : BEAR).flinch, recoil * (1 - (dog ? .2 : .68) * attack), side);
      if (dog) this.bite(rig, pounce, phase, drive, active, pull, held, shake, thrash);
      else if (action) {
        this.maul(rig, action, grip, phase, tick, active, side);
        if (!(gone & 3) && pose(r!, action.to, tick, frameAt(r!, tick), other)) this.land(rig, action, phase, tick, active, side, mx, mz, face);
      }
      else if (undead) { savage(p, rig, phase, active * low, pick); if (short) stoops(p, phase, active * low); if (mauls) for (let i = 2; i < 4; i++) p.paw[i][1] *= 1 - s(phase, .46, .54) * (1 - s(phase, SLAM, .9)); } // both hind paws carry the blow
      else if (low < 1 || (gone & 3) === 3) savage(p, rig, phase, active * low, .85); // nothing left but its teeth
      else this.swipe(rig, phase, active, striker(gone, last?.part === 'armL' ? -1 : last?.part === 'armR' ? 1 : side));
      const loose = Math.max(flop, s(travel.speed, 5.5, 10));
      if (loose && !dead) for (let i = 0; i < 4; i++) lift(p, rig, i, i < 2 ? [.02, .05, .02, .7, .6] : [.02, .05, -.04, .5, .5], loose);
      if (own) drop(p, rig, this.dying(r!, b, down!, since1), side); else if (fold) this.fall(rig, dog, fold, rest, dead, age, roll, side, bare, low);
    };
    if (dog && pounce) {
      // Bring the muzzle to the leg it bites, with the paws already where they are. The body goes only part of the way against the shaking of the head.
      const anchor = pounce.reach * pounce.near * drive, wind = -(.105 * pounce.load + .06 * pounce.spring + .075 * pounce.recoil) * drive;
      const back = clamp(gap - .89, -.38, 0) * spacing * drive;
      for (let n = 0; n < 2; n++) {
        at(x + sin * ahead + cos * across, z + cos * ahead - sin * across, .4);
        rig.solve(p);
        rig.nose(point);
        const along = clamp(shin(gap) - .115 * pounce.pull - point.z, -.56, .3), over = clamp(.12 * pounce.side - point.x, -.32, .32);
        ahead = back + (along - back) * anchor + wind; across = over * anchor;
      }
    } else if (dog) ahead = clamp(gap - .89, -.38, 0) * spacing * drive;
    else if (mauls) { at(x, z); rig.solve(p); ahead = thrown(rig, gap, skin, phase, pick) * engaged; }
    x += sin * ahead + cos * across; z += cos * ahead - sin * across;
    at(x, z);
    // The blow has gone home. A hind leg that does not reach its paw any more would drag it along: the body stays back over it instead.
    if (mauls && phase > .55) {
      rig.solve(p); const i = rig.short[2] > rig.short[3] ? 2 : 3, ids = rig.limbs[i].ids, hip = rig.at[ids[0]], dx = p.paw[i][0] - hip.x, dz = p.paw[i][2] - hip.z, by = Math.min(.25, 1.4 * rig.short[i]) * s(phase, .55, .7) / Math.max(.1, Math.hypot(dx, dz));
      if (by) { x += (cos * dx + sin * dz) * by; z += (cos * dz - sin * dx) * by; at(x, z); }
    }
    pack(out, x, z, face);
    const bout = live && !dead ? boutAt(idx!, rig, b.slot, tick, acts1) : undefined; if (bout) { if (bout.since && pose(r!, b.slot, bout.since.tick, frameAt(r!, bout.since.tick), came)) out[2] += s(bout.w, 0, 1) * roundTo(headingOf(bout.shape, 3) - out[2], bout.since.heading - headingOf(came, 3)); this.fought(out, rig, bout); }
    return stamp;
  }
  /** Lays the fight with another bear over a stance. Which way the bear is said to look stays with the stance, but for coming in and going: the shape has its own turns. */
  private fought(out: Float64Array, rig: BeastRig, { shape: a, w }: Bout, limp = 0) {
    const o = rig.rest[rig.id.spine2], sin = Math.sin(out[2]), cos = Math.cos(out[2]), k = s(w, 0, 1), to = (i: number, v: number, by = k) => { out[i] += (v - out[i]) * by; };
    const at = [a[0] - cos * o.x - sin * o.z, a[2] + sin * o.x - cos * o.z]; to(0, at[0]); to(1, at[1]); CH.forEach((c, i) => { if (c === 'x' || c === 'z') to(3 + i, 0); else if (c === 'y') to(3 + i, a[1]); else if (c === 'jaw') to(3 + i, a[19] + (.5 - a[19]) * limp); else if (c === 'breath') to(3 + i, 0, k * limp); });
    for (let i = 0; i < 4; i++) {
      const q = TRUNK + i * PAW, f = 20 + i * 5, u = clamp((w - (i % 3 ? .3 : 0)) / .7, 0, 1), v = s(u, 0, 1), far = Math.hypot(a[f] - out[q], a[f + 2] - out[q + 2]); let high = a[f + 1]; if (limp) high += ((i < 2 ? .5 : .45) - high) * limp;
      to(q, a[f], v); to(q + 1, high, v); to(q + 2, a[f + 2], v); to(q + 3, a[f + 3], v); to(q + 4, a[f + 4], v); to(q + 5, .5, v); to(q + 6, 0, v); out[q + 1] += Math.min(.2, far * .4) * Math.sin(Math.PI * u) * (1 - s(high, .05, .3));
    }
  }

  /** At the end of its rush it plants both hind paws under where it pulls up, one after the other, and stays on them for the blow.
   *  Turning hard it would leave the one on the inside behind and sink on that side, so that one goes first. */
  private plant(r: Recording, b: BodyMeta, rig: BeastRig, travel: Steps, e: Exchange, tick: number, spent: number, active: number) {
    const begun = e.result === 'windup' ? e.tick : (e.start ?? e.tick) - .55 * HOLD.rush; if (!pose(r, b.slot, begun, frameAt(r, begun), self) || !pose(r, e.to, begun, frameAt(r, begun), other)) return;
    const first = delta(yaw(self), Math.atan2(other[0] - self[0], other[2] - self[2])) < 0 ? 3 : 2;
    for (let i = 2; i < 4; i++) {
      const later = i === first ? 0 : 1, on = begun + 7 + 7 * later, down = on + 8, q = travel.paw[i], v = shift[i], w = s(tick, on, down) * (1 - s(spent, 5 * later, 10 + 5 * later)) * active; if (!w) continue;
      if (!this.spotUnder(r, b, rig, e, i, Math.min(tick, down))) return;
      const dx = point.x - q.x - v[0], dz = point.z - q.z - v[2]; v[0] += dx * w; v[2] += dz * w; v[1] = v[1] * (1 - w) + 4 * w * (1 - w) * Math.min(.1, Math.hypot(dx, dz) * .5); v[3] = Math.max(v[3], w);
    }
  }
  /** Where a hind paw belongs under a bear that has pulled up in front of him, as things stand at that tick. */
  private spotUnder(r: Recording, b: BodyMeta, rig: BeastRig, e: Exchange, i: number, at: number) {
    const fi = frameAt(r, at); if (!pose(r, b.slot, at, fi, self) || !pose(r, e.to, at, fi, other)) return false;
    const dx = other[0] - self[0], dz = other[2] - self[2], gap = Math.hypot(dx, dz) || 1, sin = dx / gap, cos = dz / gap, h = rig.home[i], along = h.z + clamp(gap - STAND, -.72, .08) + (i === 2 ? .12 : -.04);
    point.set(self[0] + sin * along + cos * h.x, 0, self[2] + cos * along - sin * h.x); return true;
  }
  /** Its weight is on both hind paws from the top of its rise until the blow is spent. While it crouches they step up side by side under where its hips will be then, one after the other, and only step round again after it. */
  private rooted(r: Recording, b: BodyMeta, rig: BeastRig, travel: Steps, tick: number, phase: number, beat: number, foe: number, skin: number, active: number) {
    const at = Math.max(r.frames[0].tick, tick - (phase - SET) * beat), fi = frameAt(r, at); if (foe < 0 || !pose(r, b.slot, at, fi, self) || !pose(r, foe, at, fi, other)) return;
    this.climbs.clear(r, b.id, b.slot, at, off1); self[0] += off1.x; self[2] += off1.z;
    const dx = other[0] - self[0], dz = other[2] - self[2], gap = Math.hypot(dx, dz) || 1, sin = dx / gap, cos = dz / gap;
    for (let i = 2; i < 4; i++) {
      const q = travel.paw[i], h = rig.home[i], on = i === 2 ? .05 : .2, out = h.x, along = h.z + stand(gap, skin) + (i === 2 ? .33 : .1);
      const w = s(phase, on, on + .16) * (1 - s(phase, SLAM + (i - 2) * .06, SLAM + .13 + (i - 2) * .06)) * active, x = self[0] + cos * out + sin * along - q.x, z = self[2] - sin * out + cos * along - q.z;
      q.x += (x - shift[i][0]) * w; q.z += (z - shift[i][2]) * w; shift[i][1] = shift[i][1] * (1 - w) + Math.min(.14, Math.hypot(x, z) * .5) * 4 * w * (1 - w); shift[i][3] = Math.max(shift[i][3], w);
    }
  }
  /** Down off a wall it stands clear of the stone, though its small body in the battle has it at its back. A paw that stands was put down where the body was then. */
  private unwall(r: Recording, b: BodyMeta, tick: number, travel: Steps, move: (dx: number, dz: number) => void) {
    const { climbs } = this; climbs.clear(r, b.id, b.slot, tick, off1); climbs.clear(r, b.id, b.slot, tick - 9, off2); move((off1.x + off2.x) / 2, (off1.z + off2.z) / 2);
    for (let i = 0; i < 4; i++) { const q = travel.paw[i], w = q.air < 0 ? 0 : s(q.air, 0, 1); climbs.clear(r, b.id, b.slot, Math.max(tick - q.since * HZ, off1.W?.end ?? 0), off2); shift[i][0] += off2.x + (off1.x - off2.x) * w; shift[i][2] += off2.z + (off1.z - off2.z) * w;
      if (off1.W) { const by = lacks(off1, q.x + shift[i][0], q.z + shift[i][2]); shift[i][0] += off1.W.sin * by; shift[i][2] += off1.W.cos * by; } }
  }
  /** How far the bear's body is held back from its own path as it closes in, at any tick up to the blow. */
  private held(r: Recording, slot: number, e: Exchange, at: number) {
    let t = e.result === 'windup' ? at : Math.min(at, e.tick);
    // The recorded swing can end up to a frame before the blow.
    for (let i = 0; i < 4 && t > 0; i++, t--) {
      const fi = frameAt(r, t);
      if (!pose(r, slot, t, fi, self) || !pose(r, e.to, t, fi, other)) return 0;
      if (Math.floor(self[8] + .001) === ANIM.strike) return s(self[8] - ANIM.strike, 0, .21) * clamp(Math.hypot(other[0] - self[0], other[2] - self[2]) - STAND, -.72, .08);
      if (at < e.tick - 4 && e.result !== 'windup') return 0;
    }
    return 0;
  }
  /** When a body last came down off a wall, by slot: each blow on the ground is heard once. */
  private struck = new Map<number, number>();
  apply(mesh: AnimalModel, k: Beast, b: BodyMeta, a: Float32Array, floor: number,
    tick: number, seed: number, r: Recording | null | undefined, idx: Index | null, ws: readonly Wound[], gore: boolean) {
    const dog = k === 'dog', live = wild(b) && b.slot >= 0 && !!r?.frames.length && !!idx, rig = this.rig(k, mesh);
    const down = live ? idx.down.get(b.id) : undefined, dead = down !== undefined && tick >= down, bare = dead && !dog && this.bare(r!, b, tick, gore), age = dead ? k === 'zombear' && !bare ? this.late(r!, b, down!, (tick - down) / HZ) : (tick - down) / HZ : 0;
    const side = dead && k === 'zombear' ? this.over(r!, b, down!, seed) : seed < .5 ? 1 : -1;
    const hung = dead && live && k === 'zombear' ? this.climbs.hung(r!, b, down!) : undefined;
    const quick = k === 'zombear' ? .6 : 1; // nothing in it tries to stay up
    const lost = live && !dog ? missing(tornOff(r!, b.id, tick)) : 0, own = dead && k === 'zombear' && !bare && !(lost & lost - 1), over = own ? rolled(this.dying(r!, b, down!, (tick - down!) / HZ)) : 0;
    const roll = own ? Math.min(1, over / 1.52) : dead ? ease(.17 * quick, (dog ? .72 : 1.02) * quick, age) : 0, rest = dead ? ease(.34 * quick, (dog ? .88 : 1.22) * quick, age) : 0;
    const fold = dead ? 1 : live ? .63 * clamp((.85 - (1 - 2 * (a[3] ** 2 + a[5] ** 2))) / .35, 0, 1) : 0;
    const way = k === 'zombear' && live ? this.climbs.find(r!, b.id, b.slot, tick) : undefined;
    if (way) this.climbs.thumps(r!, b, tick, (x, y, z, at, front) => { const last = this.struck.get(b.slot) ?? -9; if (tick - at < 4 && (last < at - 4 || last > tick)) { this.struck.set(b.slot, at); this.noises.push({ what: front ? 'step' : 'land', type: k, x, y, z, speed: 4 }); } });
    if (way && this.climbs.whole(way, tick)) {
      this.climbs.apply(way, rig, p, mesh, a, a, b.dims, tick, seed, r!, b.slot); rig.solve(p); rig.write(mesh, 0); mesh.scale.setScalar(1);
      // the claws of the forepaws are what is heard, once for every new hold. The hind paws only push
      const on = this.climbs.grip(); let { stood } = this.track(k, rig, b.slot, seed, r);
      for (let i = 0; i < 2; i++) if (on & ~stood & 1 << i && !this.climbs.landed(i) && this.noises.length < 64) this.noises.push({ what: 'step', type: 'claws', x: mesh.position.x, y: mesh.position.y, z: mesh.position.z, speed: 1 });
      this.track(k, rig, b.slot, seed, r).stood = on;
      return -Infinity;
    }
    this.undead = k === 'zombear';
    // Killed on its back under another bear, it stays as it lies and goes slack.
    rig.bends = undefined; const last = dead && live ? boutAt(idx!, rig, b.slot, down! - .01, acts2) : undefined;
    if (last?.under) {
      // One that dies in the last hold goes slack as the clip has it. Any other stays as it was that moment.
      const own = dies(last), lies = own ? boutAt(idx!, rig, b.slot, tick, acts, last.F.apart ? 1e9 : LAST)! : last;
      this.stance(now, rig, k, b, a, down! - .01, seed, r, idx, ws, gore); this.fought(now, rig, { ...lies, w: 1 }, own ? 0 : s(tick, down!, down! + 45)); unpack(now); rig.bends = { w: 1, to: bendsOf(lies.shape, now[2], told) }; rig.solve(p); rig.write(mesh, p.breath);
      mesh.position.set(now[0], floor, now[1]); mesh.quaternion.setFromAxisAngle(up, now[2]); mesh.scale.setScalar(1); return -Infinity;
    }
    let hip = Infinity;
    if (dead && live) {
      // How high its hips were drawn when it died. They only go down from there.
      let v = this.hips.get(b.slot);
      if (v?.down !== down || v?.gore !== gore) {
        const t = down! - .01;
        pose(r!, b.slot, t, frameAt(r!, t), held0);
        this.stance(now, rig, k, b, held0, t, seed, r, idx, ws, gore);
        this.bridge(rig, k, b, t, seed, r!, idx!, ws, gore);
        if (last) this.fought(now, rig, last);
        unpack(now); rig.solve(p);
        this.hips.set(b.slot, v = { down: down!, gore, y: rig.at[rig.id.pelvis].y });
      }
      hip = v!.y;
    }
    const stamp = this.stance(now, rig, k, b, a, tick, seed, r, idx, ws, gore);
    if (wild(b) && !(way && tick >= way.tick && tick <= way.end) && r && !dead) {
      const track = this.track(k, rig, b.slot, seed, r), swims = this.undead && live && this.wet(r, b, a) > 0; let on = 0;
      track.out.paw.forEach((q, i) => { if (q.air >= 0) return; on |= 1 << i; if (!swims && !(track.stood >> i & 1) && this.noises.length < 64) this.noises.push({ what: 'step', type: k, x: q.x, y: floor, z: q.z, speed: way && tick > way.tick - 18 && tick <= way.tick ? Math.min(1, track.out.speed) : track.out.speed }); }); // pulling up at a wall it no longer pounds
      track.stood = on;
      if (live && k === 'dog') this.growls(idx, b.slot, tick, now, floor);
    }
    if (live) this.bridge(rig, k, b, tick, seed, r, idx, ws, gore, dead ? down : undefined);
    if (this.undead && live && !dead && !fold) this.ground.settle(r!, b.slot, tick, a[0], a[2], floor, now, TRUNK, PAW);
    // Killed in a fight, on its feet or in the air: it falls from there.
    if (last && tick < down! + FALL) this.fought(now, rig, { ...last, w: last.w * (1 - (tick - down!) / FALL) });
    unpack(now);
    const bout = live && !dead ? boutAt(idx!, rig, b.slot, tick, acts) : undefined; if (bout) rig.bends = { w: s(bout.w, 0, 1), to: bendsOf(bout.shape, now[2], told) };
    else if (last && tick < down! + 30) rig.bends = { w: s(last.w, 0, 1) * (1 - s(tick, down!, down! + 30)), to: bendsOf(last.shape, now[2], told) };
    if (hung) now[2] = hung.yaw;
    if (live && r!.wounds?.length) { const o = panics(ablaze(idx.wounds.get(b.id), tick), k, dead ? ANIM.down : Math.floor(a[8] + 1e-3), tick / HZ, seed, dog ? 1 : .7); if (o) frets(p, o, rig.hip, bout ? 1 - s(bout.w, 0, 1) : 1); }
    const turn = side * -(own ? over : roll * 1.52 + .07 * Math.sin(Math.PI * rest));
    if (dead && roll < .9 && !own) {
      // It tips over the two paws on the low side, and both of them keep the ground.
      const i = side > 0 ? 0 : 1, q = p.paw[i], v = p.paw[i + 2], tilt = Math.tan(turn) * (1 - s(roll, .4, .9)), w = ease(0, .3, age) * (1 - s(roll, .5, .9)), low = Math.max(q[0] * tilt, v[0] * tilt);
      q[1] += (low - q[0] * tilt - q[1]) * w + (dog ? .09 * s(roll, 0, .12) * (1 - s(roll, .5, .9)) : 0); v[1] += (low - v[0] * tilt - v[1]) * w * (this.undead ? 1 - s(roll, 0, .2) : 1);
    }
    if (dead && this.undead && !own) limp(p, rig, turn, roll);
    rig.solve(p);
    const above = rig.at[rig.id.pelvis].y - hip;
    if (above > 0) { p.y -= above; rig.solve(p); }
    mesh.position.set(now[0], floor, now[1]);
    rig.write(mesh, p.breath);
    const face = now[2], sin = Math.sin(face), cos = Math.cos(face);
    mesh.quaternion.setFromAxisAngle(up, face);
    if (turn) mesh.rotateZ(turn);
    mesh.scale.setScalar(1);
    if (dead && age <= 0) return stamp; // it has not noticed yet
    if (dead || fold) {
      // The hind leg it rolls over is squashed under it: it does not prop it up.
      const sn = Math.sin(turn), cs = Math.cos(turn), under = side > 0 ? 2 : 3, soft = dead && this.undead && !bare && !own ? rig.hip * .35 * tucked(roll) : 0;
      let low = Infinity;
      for (const i of mesh.userData.support) {
        mesh.getVertexPosition(i, point);
        low = Math.min(low, point.x * sn + point.y * cs + (soft && soft * weighs(mesh, i, rig.limbs[under].ids)));
      }
      // Lying down the lowest corner touches the ground. While it still stands, its paws do.
      mesh.position.y -= dead ? low * (low > 0 ? s(roll, .02, .4) : ease(0, .2, age)) + (dog ? .014 : this.undead ? .06 : 0) * rest : low * fold;
      const off = dog ? .27 : .46;
      mesh.position.x += cos * sn * off; mesh.position.z -= sin * sn * off;
      if (dead && this.undead) mesh.position.y += jounce(age);
      if (dead && gore && r) {
        const flat = fateAt(r, b.id, tick)?.flat ?? 0;
        if (flat) mesh.scale.set(1 - flat * roll * .82, 1 + flat * .12, 1);
        mesh.position.y -= flat * roll * (dog ? .11 : .21);
      }
    }
    if (hung) { this.climbs.drop(hung, rig, p, mesh, a, (tick - down!) / HZ, tick, seed); return stamp; }
    if (way) {
      if (tick > way.end) pose(r!, b.slot, way.end, frameAt(r!, way.end), held0);
      this.climbs.apply(way, rig, p, mesh, a, held0, b.dims, tick, seed, r!, b.slot); rig.solve(p); rig.write(mesh, p.breath);
    }
    return stamp;
  }
  /** It growls once as it gathers itself for the next bite. */
  private growls(idx: Index, slot: number, tick: number, at: Float64Array, y: number) {
    const all = idx.exchanges, last = this.struck.get(slot) ?? -9;
    for (let i = since(all, tick - 24); i < all.length && all[i].tick <= tick - 20; i++) if (all[i].from === slot && all[i].result === 'windup' && (last < all[i].tick || last > tick) && this.noises.length < 64) { this.struck.set(slot, all[i].tick); this.noises.push({ what: 'growl', type: 'dog', x: at[0], y, z: at[1], speed: 1 }); }
  }
  /** Its head came off. */
  private bare(r: Recording, b: BodyMeta, tick: number, gore: boolean) { return gore && fateAt(r, b.id, tick)?.off === 'head'; }
  /** The zombie bear goes on for a moment after it is dead. Off a wall it falls at once, and settles as it reaches the ground. */
  private late(r: Recording, b: BodyMeta, down: number, age: number) { const h = this.climbs.hung(r, b, down); return h ? Math.max(1e-3, age - Math.max(0, h.long - .2)) : pose(r, b.slot, down - 3, frameAt(r, down - 3), self) && Math.floor(self[8] + .001) === ANIM.climb ? age : Math.max(0, age - LATE); }
  /** Seconds into the clip of its death. Off a wall it falls slack, and the clip takes over as it strikes the ground. */
  private dying(r: Recording, b: BodyMeta, down: number, age: number) { const h = this.climbs.hung(r, b, down); return h ? .5 + Math.max(0, age - h.long + .06) : age; }
  /** Which side a dying bear goes over to: 1 its left. The one with nobody standing in the way, if there is one. */
  private over(r: Recording, b: BodyMeta, down: number, seed: number) {
    const fi = frameAt(r, down), own = seed < .5 ? 1 : -1; if (!pose(r, b.slot, down, fi, self)) return own;
    const y = yaw(self), sin = Math.sin(y), cos = Math.cos(y); let sum = 0;
    for (const m of r.bodies) {
      if (!m || m.kind !== 'unit' || m.slot === b.slot || m.born > down || m.died <= down || !pose(r, m.slot, down, fi, other) || Math.floor(other[8] + .001) === ANIM.down) continue;
      const dx = other[0] - self[0], dz = other[2] - self[2], out = dx * cos - dz * sin, along = Math.abs(dx * sin + dz * cos), far = Math.hypot(out, along); if (far < 2.4 && Math.abs(other[1] - self[1]) < 1.2) sum += Math.sign(out) * (2.4 - far) * Math.min(1, Math.abs(out) * 2);
    }
    return Math.abs(sum) < .05 ? own : sum > 0 ? -1 : 1;
  }
  /** 0 on dry land, 1 where the water carries it. */
  private wet(r: Recording, b: BodyMeta, a: Float32Array) { return r.scenario.moats?.some(m => inRect(m, a[0], a[2])) ? s(-sole(a, b.dims), .2, 1) : 0; }
  /** How steeply it goes down into the water, up to 1. */
  private sinking(r: Recording, b: BodyMeta, a: Float32Array, tick: number) { return pose(r, b.slot, tick - 6, frameAt(r, tick - 6), self) ? s(self[1] - a[1], .1, .45) : 0; }
  /** 1 while it drops through the air. */
  private falling(r: Recording, slot: number, tick: number) {
    if (!pose(r, slot, tick, frameAt(r, tick), self)) return 0; const y = self[1];
    return pose(r, slot, tick - 4, frameAt(r, tick - 4), self) ? s((self[1] - y) * HZ / 4, 1.8, 3.6) : 0;
  }
  /** Nothing alive changes its stance at once. What a break changed is carried over from the tick before
   *  and fades: the body turns and shifts, and each paw steps to its new place. Breaks are found in the
   *  recording and simply add up, so any tick can be drawn from cold. */
  private bridge(rig: BeastRig, k: Beast, b: BodyMeta, tick: number, seed: number, r: Recording, idx: Index, ws: readonly Wound[], gore: boolean, down?: number) {
    const { exchanges } = idx, { frames } = r, from = tick - LONGEST;
    moments.length = 0;
    const note = (t: number | undefined) => { if (t !== undefined && t > from && t <= tick && t > 0 && (down === undefined || t <= down) && !moments.includes(t)) moments.push(t); };
    note(down);
    for (let i = since(exchanges, from - REST); i < exchanges.length && exchanges[i].tick <= tick; i++) {
      const e = exchanges[i];
      if (e.from !== b.slot && !(paired(e) && e.to === b.slot) || lands(e) || e.bear === 'blow') continue;
      const held = k === 'dog' ? clings(exchanges, i, e.tick) : undefined; note(held ? held.tick + REST : e.tick);
    }
    // The code of a blow changes halfway between two frames.
    for (let i = frameAt(r, tick) + 1; i > 0 && frames[i - 1].tick > from - 3; i--)
      if (i < frames.length && b.slot < frames[i - 1].n && striking(frames[i - 1], b.slot) !== striking(frames[i], b.slot)) note((frames[i - 1].tick + frames[i].tick) / 2);
    const hurts = idx.hurts.get(b.id);
    if (hurts) for (let i = hurts.length - 1; i >= 0 && hurts[i] > from; i--) note(hurts[i]);
    for (const w of ws) if (limb(w)) note(w.tick);
    if (!moments.length) return;
    let kept = this.breaks.get(b.slot);
    if (!kept) this.breaks.set(b.slot, kept = []);
    hop.fill(0);
    for (const at of moments) {
      let next = since(exchanges, at);
      while (next < exchanges.length && exchanges[next].tick < at + LONGEST && !(exchanges[next].from === b.slot && lands(exchanges[next]))) next++;
      // The blow itself is never touched: everything has faded by then.
      const room = down === undefined && next < exchanges.length ? exchanges[next].tick - at : LONGEST;
      if (room < 3 && at !== down) continue;
      let q = kept.find(v => v.at === at && v.gore === gore && v.dead === (at === down));
      if (!q) {
        const off = new Float64Array(SIZE), see = (t: number, out: Float64Array) => { pose(r, b.slot, t, frameAt(r, t), held0); this.stance(out, rig, k, b, held0, t, seed, r, idx, ws, gore); };
        see(at - .01, before); see(at, off);
        for (let i = 0; i < SIZE; i++) off[i] = before[i] - off[i];
        off[2] = delta(0, off[2]);
        kept.push(q = { at, gore, dead: at === down, off });
        if (kept.length > 12) kept.shift();
      }
      const { off } = q, wide = clamp(Math.max(Math.abs(off[2]) * 8.6, k === 'bear' ? Math.abs(off[6]) * 40 : 0) /* turned, or up on its hind legs */, at === down ? 22 : 16, k === 'bear' ? LONGEST : 26), long = Math.min(room, wide), t = tick - at, w = 1 - s(t, 0, long);
      if (!w) continue;
      for (let i = 0; i < TRUNK; i++) now[i] += off[i] * w;
      for (let i = 0; i < 4; i++) {
        const o = TRUNK + i * PAW, first = long * [0, .3, .4, .1][i], u = clamp((t - first) / (long * .6), 0, 1), v = 1 - s(u, 0, 1), sway = Math.sin(Math.PI * u);
        for (let j = 1; j < PAW; j++) if (j !== 2) now[o + j] += off[o + j] * (j === 1 && i < 2 && down !== undefined ? 1 - s(t, 0, long * .62) : w); // the forepaws are down before the shoulders, not in their way
        now[o] += off[o] * v; now[o + 2] += off[o + 2] * v;
        hop[i * 2] += off[o] * sway; hop[i * 2 + 1] += off[o + 2] * sway;
      }
    }
    for (let i = 0; i < 4; i++) { const o = TRUNK + i * PAW + 1; now[o] = Math.max(now[o], Math.min(rig.hip * .2, Math.hypot(hop[i * 2], hop[i * 2 + 1]) * (down === undefined ? .4 : .26))); }
  }
  private bite(rig: BeastRig, q: DogPose | undefined, phase: number, drive: number, active: number, pull: number, held: number, shake: number, thrash: number) {
    if (q) {
      add(p, rig, DOG.crouch, q.load * drive);
      leap(p, rig, (q.t + 23) / 23, .8 * s(q.t, -20, -13) * (1 - s(q.t, -7, 0)) * drive);
      // Loaded, it snarls, and its haunches and tail shift from side to side before it goes.
      // It cannot stand still: it treads from one forepaw to the other and pants, and its eyes never leave him.
      const wait = q.load * drive * thrash, wag = Math.sin(q.t * .62) * wait;
      p.bend += .24 * wag; p.roll += .1 * wag; p.x += .035 * wag; p.headYaw -= .26 * wag; p.headRoll += .16 * wag; p.tailYaw += .6 * wag; p.jaw += (.42 + .16 * Math.sin(q.t * 1.3)) * q.load * drive * (1 - p.jaw);
      // It shoves itself off the leg it lets go.
      add(p, rig, DOG.shove, q.recoil * drive);
      add(p, rig, { ...DOG.spring, arms: undefined, legs: undefined }, q.spring * (1 - q.reach * .6) * drive);
      add(p, rig, DOG.bite, q.reach * drive);
      add(p, rig, DOG.brace, 1.8 * q.settle * drive);
      p.y += (q.lift + .09 * q.hop) * drive; p.yaw += q.twist * drive * .7; p.bend += q.twist * drive * .8;
      // Coming in again on foot, its back rounds as the hind legs gather and swings with the step.
      const u = clamp((q.t + 17) / 17, 0, 1) * Math.PI, walks = q.t < 0 ? (1 - q.leap) * drive : 0;
      p.flex += .3 * Math.sin(u) * walks; p.bend += .16 * Math.sin(2 * u) * q.side * walks; p.roll += .05 * Math.sin(2 * u) * walks;
      // Holding on: the shake starts at the skull, runs down the neck and rocks the shoulders after it.
      const beat = (late: number) => Math.sin((q.t - 1 - late) * .8) * -q.side * q.hold * s(q.t, 2, 6) * drive * thrash;
      p.headYaw += .7 * beat(0); p.headRoll += .7 * beat(.6); p.neckYaw += .42 * beat(1); p.bend += .28 * beat(1.8); p.roll += .15 * beat(2.4); p.tailYaw -= .6 * beat(3.2);
      // It drags with its haunches, down and back over planted hind paws.
      add(p, rig, DOG.brace, .8 * q.pull * drive);
      p.jaw += (.95 * q.jaw * drive) * (1 - p.jaw) - p.jaw * .55 * q.hold * (1 - q.jaw);
      // In the air the paws tuck, then reach for the ground.
      for (let i = 0; i < 4; i++) {
        const h = Math.min(1, p.paw[i][1] / .15) * q.spring * drive;
        p.paw[i][3] += (i < 2 ? .5 : .55) * h; p.paw[i][4] += .5 * h; p.paw[i][2] += (i < 2 ? .09 : -.07) * h;
        p.paw[i][1] += (i < 2 ? .15 : .12) * q.hop * drive; p.paw[i][3] += .4 * q.hop * drive;
        const far = q.trail * drive;
        p.paw[i][2] += (i < 2 ? .1 : -.3) * far; if (i > 1) { p.paw[i][3] += .5 * far; p.paw[i][1] += .05 * far; }
        if (i < 2) { const up = Math.max(0, i ? -wag : wag); p.paw[i][1] += .13 * up; p.paw[i][2] += .07 * up; p.paw[i][3] += .5 * up; lift(p, rig, i, [.02, .44 - .05 * i, .3, -.2, -.3], q.climb * drive); }
        else p.paw[i][1] *= 1 - q.climb * drive * (s(q.t, -5, 0) - s(q.t, 0, 4)); // it stands on its hind legs then
      }
      p.pitch -= .28 * q.climb * drive; p.y += .045 * q.climb * drive; p.neck += .2 * q.climb * drive;
    } else add(p, rig, DOG.crouch, s(phase, 0, .29) * (1 - s(phase, .29, .51)) * active);
    const w = Math.max(pull, held * .4);
    if (w) {
      tug(p, rig, this.clock, .7 * w * active);
      add(p, rig, DOG.dip, (pull * .8 + held * .25) * .4 * active);
      add(p, rig, DOG.brace, pull * active);
      p.headYaw += .62 * shake * active; p.neckYaw += .3 * shake * active; p.headRoll += .35 * shake * active; p.bend += .24 * shake * active; p.roll -= .07 * shake * active;
      p.jaw += (.3 - p.jaw) * w * active;
    }
  }
  private swipe(rig: BeastRig, phase: number, active: number, side: number) {
    if (!phase) return;
    // Up on its hind legs for it, and down again. The forepaw starts outside the shoulder, crosses at 55%, then drops.
    if (!this.undead) { swipe(p, rig, phase, s(phase, .02, .38) * (1 - s(phase, .66, .98)) * active, side); return; }
    const load = s(phase, .035, .31), high = s(phase, .31, .45), strike = s(phase, .44, .55), through = s(phase, .55, .68);
    add(p, rig, BEAR.wind, (load - high) * active, side);
    add(p, rig, BEAR.reach, (high - strike) * active, side);
    add(p, rig, BEAR.strike, (strike - through) * active, side);
    add(p, rig, BEAR.follow, (through - s(phase, .7, .96)) * active, side);
    p.jaw += active * .8 * load * (1 - s(phase, .56, .86)) * (1 - p.jaw);
  }
  /** The blow at the end of its rush: the shoulder goes up and back, then the paw comes down across him with the whole back behind it. */
  private rush(rig: BeastRig, phase: number, since: number, active: number, side: number) {
    const u = since >= 0 ? 1 : phase, load = s(u, .02, .27), high = s(u, .2, .38), hit = s(u, .31, .53), through = s(since, 0, 13);
    // It sits down on its haunches first, and pushes itself up from there.
    const sit = (s(u, 0, .1) - s(u, .12, .26)) * active;
    p.y -= rig.hip * .07 * sit; p.pitch -= .2 * sit; p.flex += .26 * sit; p.neck += .16 * sit;
    add(p, rig, BEAR.rear, (load - high) * active, side);
    add(p, rig, BEAR.over, (high - hit) * active, side);
    add(p, rig, BEAR.drive, (hit - through) * active, side);
    add(p, rig, BEAR.across, (through - s(since, 11, 30)) * active, side);
  }
  /** The blow of its rush comes down on his chest, wherever he stands by then, and goes with him as he is thrown back. */
  private land(rig: BeastRig, e: Exchange, phase: number, tick: number, active: number, side: number, mx: number, mz: number, face: number) {
    const past = e.start !== undefined ? tick - e.start : e.result === 'windup' ? -1 : tick - e.tick;
    const u = past < 0 ? phase : 1, w = active * (past < 0 ? s(u, .4, .54) : 1 - s(past, 2, 11));
    if (!w) return;
    // The middle of his chest is a little above the middle of his body, along it. The paw comes round to it from outside the head and stops at the near side.
    chest.set(0, .16, 0).applyQuaternion(tilt.set(other[3], other[4], other[5], other[6]));
    const dx = other[0] + chest.x - mx, dz = other[2] + chest.z - mz, sin = Math.sin(face), cos = Math.cos(face), q = p.paw[side > 0 ? 0 : 1];
    q[0] += (dx * cos - dz * sin + side * (.06 + .34 * (1 - s(u, .42, .55))) - q[0]) * w; q[2] += (Math.min(1.35, dx * sin + dz * cos - .08) - q[2]) * w; q[1] += (other[1] + chest.y + .2 * (1 - s(u, .42, .55)) - q[1]) * w;
  }
  private maul(rig: BeastRig, e: Exchange, grip: ReturnType<typeof struggle>, phase: number, tick: number, active: number, side: number) {
    const elapsed = tick - e.tick, age = grip?.age ?? 0, fade = grip?.fade ?? 1, snap = grip?.snap ?? 0;
    const lunge = s(phase, .31, .55);
    const push = grip ? 1 - s(age, 0, 24) : e.result === 'windup' ? lunge : 1 - s(elapsed, 0, 18), pin = grip ? 1 - push : 0;
    const kick = e.result === 'grapple' ? s(elapsed, 0, 14) - s(elapsed, 14, 39) : 0;
    this.rush(rig, phase, grip ? age : e.result === 'windup' ? -1 : elapsed, fade * active, side);
    add(p, rig, BEAR.pin, pin * fade * active);
    // It takes hold low, then hauls back with the shoulders, over and over.
    const heave = pin * (.5 - .5 * Math.cos(Math.max(0, age - 24) * .13)) * (1 - snap);
    add(p, rig, BEAR.tug, ((grip?.pull ?? 0) + .75 * snap + 1.2 * heave) * fade * active);
    add(p, rig, BEAR.withdraw, kick * active);
    // With its weight on the paws it tears from side to side with the neck.
    const worry = pin * fade * active * (.5 + .5 * snap);
    p.headYaw += worry * .5 * Math.sin(age * .33); p.headRoll += worry * .34 * Math.sin(age * .33 - .7); p.neckYaw += worry * .3 * Math.sin(age * .33 - .5);
    p.yaw += worry * .07 * Math.sin(age * .165); p.roll += (worry * .16 + heave * fade * active * .05) * Math.sin(age * .165 - .6); p.twist += worry * .24 * Math.sin(age * .165 - .4);
    // The haunches shove after the shoulders, first off one hind leg, then off the other.
    p.x += rig.hip * .12 * worry * Math.sin(age * .165 - 1.2); p.bend += worry * .22 * Math.sin(age * .165 - 1.6);
    // The forepaws work at him in turn: one is picked up and rakes back while the shoulder over the other bears down.
    const rake = pin * fade * active * s(age, 26, 44), turn = Math.sin(age * .165);
    for (let i = 0; i < 2; i++) { const u = Math.max(0, i ? -turn : turn), q = p.paw[i]; q[1] += .17 * u * rake; q[2] += (.1 - .3 * u * u) * rake; q[4] += .5 * u * rake; }
    // It stands over his legs, a forepaw on either side of them.
    for (let i = 0; i < 2; i++) p.paw[i][0] += Math.sign(rig.home[i].x) * .24 * s(age, 14, 34) * pin * fade * active;
    p.roll -= .11 * turn * rake; p.pitch += .06 * Math.abs(turn) * rake; p.y -= rig.hip * .05 * Math.abs(turn) * rake;
    p.headYaw += .5 * kick * Math.sin(elapsed * .14) * active;
    p.jaw += active * Math.min(1, fade * (.75 * push + .65 * snap + .2 * pin) + .6 * kick) * (1 - p.jaw);
  }
  private fall(rig: BeastRig, dog: boolean, fold: number, rest: number, dead: boolean, age: number, roll: number, side: number, bare: boolean, /** less than 1 when it was down already */ low = 1) {
    const shape = dog ? DOG : BEAR, size = rig.hip;
    if (!dead) { add(p, rig, shape.fold, fold); return; }
    // A paw that stood far out slips in under the body instead of propping it up.
    const slip = s(roll, 0, .3);
    p.paw.forEach((q, i) => { q[0] += (rig.home[i].x - q[0]) * slip; q[2] += (rig.home[i].z - q[2]) * slip; });
    // The legs give way over paws that stay where they stand: elbows first, then the hips. Only a leg
    // that no longer carries weight comes off the ground, the far side before the near one.
    const sit = ease(dog ? .06 : .1, dog ? .52 : .78, age);
    const sinks = low < 1 ? .2 : 1; add(p, rig, shape.buckle, fold * (1 - rest) * sinks); p.y -= size * (dog ? .32 : .42) * sit * (1 - rest) * sinks;
    for (const k of ['x', 'y', 'pitch', 'yaw', 'roll', 'flex', 'bend', 'twist', 'neck', 'head', 'headYaw', 'headRoll', 'neckYaw', 'breath', 'tail', 'tailYaw', 'curl', 'z', 'jaw'] as const) p[k] *= 1 - rest;
    add(p, rig, { ...shape.rest, arms: undefined, legs: undefined }, rest);
    for (let i = 0; i < 4; i++) {
      const near = rig.limbs[i].side === side ? .5 : dog && i < 2 ? .25 : 0;
      lift(p, rig, i, (i < 2 ? shape.rest!.arms : shape.rest!.legs)!, s(roll, near, near + .5));
    }
    p.y -= size * (dog ? .2 : .26) * rest * (1 - s(roll, .75, 1));
    if (bare) headless(p, rig, age, roll, side);
    else if (this.undead) { // its forehand is down already, see linger; the hips sink after it, then it goes over the shoulder, and the head swings down last of all
      const sunk = (low < 1 ? 0 : 1) * ease(0, .2, age) * (1 - s(age, .24, .46)), drag = s(roll, .1, .7) * (1 - s(age, .76, .94)), slap = age > .94 ? Math.exp(-(age - .94) * 7) * Math.sin((age - .94) * 20) : 0;
      { const up = (low < 1 ? 0 : 1) * s(age, 0, .14) * (1 - s(age, .34, .6)); p.neck += .3 * up; p.head += .1 * up; p.pitch -= .5 * up; p.paw[2][2] += size * .4 * up; p.paw[3][2] += size * .4 * up; } /* its head stays down. The rump goes down by the slope of its back alone: with its shoulders let down under its own paws as well, the elbows snap over */ p.y -= size * (low < 1 ? 0 : .12 * sunk + .3 * s(age, .1, .22) * (1 - s(age, .32, .56))); p.flex += .2 * sunk; { const lead = (low < 1 ? 0 : 1) * s(roll, 0, .3) * (1 - s(roll, .45, 1)); p.twist -= side * .4 * lead; p.pitch -= .16 * lead; } p.neck -= .34 * drag + .1 * slap; p.head -= .3 * drag + .14 * slap; p.headYaw -= side * .3 * drag;
      // the hind leg under it folds away and the rump stays on the ground all the way round, instead of being levered up over that leg
      const under = side > 0 ? 2 : 3, tuck = tucked(roll), nose = (low < 1 ? 0 : .2) * s(roll, 0, .2) * (1 - s(age, .26, THUD + .04)); // its forehand is down as the thud is heard
      p.paw[under][1] += size * .45 * tuck; p.paw[under][0] *= 1 - .8 * tuck; p.pitch -= nose * Math.cos(roll * 1.52); p.yaw -= side * nose * Math.sin(roll * 1.52);
    }
    // Low side is `side`. The legs above sag towards the ground, the head goes down last.
    const slump = ease(dog ? .5 : .75, dog ? 1.05 : 1.5, age), kick = Math.exp(-(((age - (dog ? 1.25 : 1.75)) / .16) ** 2)) * Math.sin(age * 38) * (this.undead ? 0 : 1);
    for (let i = 0; i < 4; i++) {
      if (rig.limbs[i].side !== side) p.paw[i][0] += side * size * (dog ? .4 : .55) * roll;
      p.paw[i][2] += kick * size * (i === 1 || i === 2 ? .035 : .015);
      p.paw[i][3] += .3 * slump;
    }
    p.headYaw += side * (dog ? .07 : .3) * slump; p.neckYaw += side * (dog ? .06 : .14) * slump; p.tailYaw += side * .15 * slump;
    // Two last breaths, the second shallower. Then nothing.
    const breath = (at: number, deep: number) => deep * Math.exp(-(((age - at) / .3) ** 2));
    // The dead bear has no breath to lose, but its chest heaves once more under its groan. It drops with its legs flung out, so that the deep chest comes to lie on the ground.
    if (bare) { p.breath = 0; return; }
    // It fills in a moment and sinks for as long as the groan goes on.
    if (this.undead) { const o = age + LATE - (BEAR_LANDS + BEAR_HEAVES) / HZ, air = Math.exp(-((o / (o < 0 ? .17 : .5)) ** 2)); p.breath = .15 * air; p.flex -= .1 * air; p.neck -= .12 * air; p.jaw = Math.max(p.jaw, .7 * air); for (let i = 0; i < 4; i++) { const q = p.paw[i]; q[2] += size * (i < 2 ? .42 : rig.limbs[i].side === side ? -.5 : .02) * rest; q[0] -= size * .16 * rig.limbs[i].side * rest; if (i > 1) q[0] += side * (side > 0 ? .12 : .05) * rest; /* both hind paws sink all the way down, and no further, or they would prop the trunk up */ } return; }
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
