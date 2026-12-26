// Moves the griffin by its own clips (art/griffin, scripts/pack-griffin.mjs), mixed by what the recording says it is doing, so a jump in the replay shows the same as playing
// up to there. What no clip can know is worked out here: where its feet stand while it walks at this speed or steps round on the spot, how far down the ground is as it springs and
// as it lands, how it leans into a climb and a bend, where it looks, and how hard it breathes.
import * as T from 'three';
import { Clips, type Clipped, type Name } from './clips.ts';
import { MountRig, strideOf, treads, type Bones, type State } from './mountRig.ts';

const { abs, sin, min, max, exp } = Math, clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, mix = (a: number, b: number, t: number) => a + (b - a) * t, seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1), q = new T.Quaternion(), tip = new T.Quaternion(), hip = new T.Vector3(), knee = new T.Vector3(), foot = new T.Vector3(), to = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), pole = new T.Vector3();
/** The two gaits: metres a foot goes back and forth on either side of where it stands, and the share of the stride it is down. */
const HALF = 1.84 * .64 / 2, DOWN = [.64, .4];
/** Its feet as the clips keep them: left and right fore, left and right hind; where each stands under it, and the bones of each leg. */
const STANDS = [[.24, .42], [-.224, .42], [.299, -.7], [-.279, -.7]], LEGS = [['upperL', 'foreL', 'shankL', 'footL'], ['upperR', 'foreR', 'shankR', 'footR'], ['thighL', 'shinL', 'hockL', 'padL'], ['thighR', 'shinR', 'hockR', 'padR']];
/** Seconds into its clip at which it springs, and at which its hind feet are down again. */
const SPRINGS = .27, LANDS = .8;

class Mixer extends Clips {
  protected override move = new Float64Array(16);
  get to() { return this.move; }
  play(name: Name | 'Run' | 'Fall' | 'Death' | 'Death_R', seconds: number, w: number) { const c = this.clips[name as Name]; this.add(name as Name, seconds / c.seconds, w); }
  round(name: Name | 'Run', u: number, w: number) { this.add(name as Name, u, w); }
  begin() { this.clear(); }
  end() { for (const r of this.q) r.normalize(); for (let i = 0; i < 16; i++) this.move[i] /= this.total || 1; }
  override turn(j: string, axis: T.Vector3, by: number) { super.turn(j, axis, by); }
  override swing(j: string, axis: T.Vector3, by: number) { super.swing(j, axis, by); }
}
export class GriffinRig extends MountRig {
  private mixer: Mixer; private tips: T.Vector3[];
  constructor(b: Bones & Clipped) { super(b, 'griffin'); this.mixer = new Mixer(b); this.tips = b.joints.map((_, i) => new T.Vector3(b.tips[i * 3] - b.rest[i * 3], b.tips[i * 3 + 1] - b.rest[i * 3 + 1], b.tips[i * 3 + 2] - b.rest[i * 3 + 2])); }
  override pose(s: State, _code: number, _p: number, time: number, seed: number) {
    const m = this.mixer; m.begin(); const v = abs(s.v), high = max(0, -this.floor), live = 1 - seg(s.dead, 0, .22 + .16 * s.air), away = seed < .5 ? 1 : -1;
    // On its feet again: the count of seconds since it sprang goes on only in the air, and `air` would be further along than it is.
    const stood = seg(1 - exp(-7 * s.up) - s.air, .1, .6), ready = this.ready, springs = max(ready ? seg(ready, 0, .3) : 0, (1 - stood) * (1 - seg(s.up, .68, 1))), up = (1 - stood) * (1 - springs), down = stood * (1 - springs);
    // ---- on the ground ----
    const turning = seg(abs(s.turn), .25, .8) * (1 - seg(v, .3, 1.2)), go = max(seg(v, .08, .55), turning), run = seg(v, 2.4, 2.8), lands = down * (s.foot < 2.1 ? (1 - seg(s.foot, 1.6, 2.1)) * (1 - go * seg(s.foot, .3, .7)) : 0), walks = (down - lands) * go, rests = down - lands - walks;
    m.play('Idle', time + seed * 8, rests * live); m.round('Walk', s.gait, walks * (1 - run) * live); m.round('Run', s.gait, walks * run * live);
    // ---- up, on the wing and down again ----
    // It comes down by its height over what it lands on, and once it stands, by the clock.
    const span = clamp(-s.climb * .36, .73, 2), near = up * seg(s.flare, .45, .85) * (1 - seg(high, .3 + span, .6 + 1.8 * span)), falls = max(s.dive, seg(-s.climb, 3.4, 5.6) * seg(high, 1.6, 3.4)) * (1 - near), brakes = s.flare * (1 - falls), beats = seg(s.flap, .2, .7), sky = max(0, up - near);
    m.play('TakeOff', ready ? SPRINGS * ready : SPRINGS + s.up, springs * live); m.play('Land', mix(.3 + .5 * clamp((.32 + span - high) / span, 0, 1), LANDS + s.foot, stood), (near + lands) * live);
    m.play('Dive', 9, sky * falls * live); m.round('Hover', s.beat, sky * brakes * live); const flies = sky * max(0, 1 - falls - brakes) * live; m.round('Flap', s.beat, flies * beats); m.play('Glide', time + seed * 3.6, flies * (1 - beats));
    // ---- dead ---- killed in the air nothing holds it, and it goes over where it strikes
    const dead = 1 - live; if (dead) { const fell = seg(s.laid, 0, .2), flew = s.air; m.play('Fall', time, dead * flew * (1 - fell)); m.play(away > 0 ? 'Death' : 'Death_R', mix(s.dead, .76 + s.laid, flew), dead * (1 - flew + flew * fell)); }
    m.end(); const at = m.to, fly = (sky + springs * seg(s.up, .3, .7) * (1 - ready)) * live, ground = down * live; this.shut = at[3];
    this.thrown = seg(s.foot, 0, .15) * (1 - seg(s.foot, .2, .62)) * stood * live;

    // It looks where it is going, goes round with its shoulders first, and steers with its tail.
    const look = clamp(s.turn * .2, -.5, .5) * live, bend = clamp(s.turn * .11, -.24, .24) * ground * (1 - .5 * run); m.swing('neck1', Y, look * .3 + bend); m.swing('neck2', Y, look * .35); m.turn('head', Y, look * .35);
    if (abs(bend) > .004) { m.swing('chest', Y, bend * .5); m.swing('pelvis', Y, -bend * .5); m.swing('tail1', Y, -bend); }
    if (fly) { const drag = clamp(-s.climb / max(v, 2.5), -.5, .75) * .22 * fly * (1 - s.flare); for (const j of ['tail1', 'tail2']) { m.swing(j, X, drag); m.swing(j, Y, -s.bank * .22 * fly); } }
    // Out of breath when it has just come down, or has run.
    const tired = ground * (1 - go) * (1 - seg(s.foot, 2.5, 7)) * seg(s.foot, .7, 1.4), breath = tired * sin(time * 7.2); if (tired) { m.turn('chest', X, -.035 * breath); m.swing('neck1', X, .03 * breath); }
    // A dive is held still, but the air plucks at the ends of it.
    const rush = sky * falls * live; if (rush) for (const [j, n] of [['wingCL', 1], ['wingCR', -1]] as const) { m.turn(j, Z, n * .05 * rush * sin(time * 31 + n)); m.turn('tail3', Y, .06 * rush * sin(time * 9 + n)); }
    for (let i = 0; i < this.q.length; i++) this.q[i].copy(m.q[i]);
    this.root.set(at[0], at[1] + .034 * breath + (dead ? /* it strikes, and is thrown up a hand's breadth */ .09 * s.air * seg(s.laid, .03, .13) * (1 - seg(s.laid, .13, .27)) : 0), at[2]).add(this.rest[0]); this.place();
    // Its feet: as the clips have them, their steps drawn out or shortened to what it covers, along the bend it goes round.
    const legs = live * (1 - falls * sky); if (legs > .02) {
      const pace = (s.v < 0 ? -1 : 1) * v / strideOf('griffin', v) + treads(s.v, s.turn), half = mix(DOWN[0], DOWN[1], run) / 2 / (abs(pace) > .05 ? pace : 9), w = walks * live, off = 1 - seg(s.up, .31, .45), sink = high * (springs * (ready ? 1 : off) + (near + lands) * seg(high, 1, .4));
      for (let n = 0; n < 4; n++) {
        const o = 4 + n * 3, [x, z] = STANDS[n], hind = n > 1; to.set(at[o], at[o + 1], at[o + 2]); /* it stands wider while it steps round */ to.x += .13 * Math.sign(x) * w * turning;
        if (w > .01) { const along = (at[o + 2] - z - [.02, .08, .06, -.02][n] * rests) / HALF; const by = along * half, back = s.v - s.turn * x; to.x += by * s.turn * (z + by * back / 2); to.z += by * (back - s.turn * s.turn * z * by / 2) - along * HALF; }
        if (hind) to.y -= sink; else to.y -= high * (springs * (ready ? 1 : 1 - seg(s.up, .02, .2)) + (near + lands) * seg(high, .5, .32)); this.reaches(LEGS[n], legs);
      }
    }
    // The whole of it leans: into a climb and a bank on the wing, and into a bend at a run.
    const nose = fly * clamp(s.climb * .1, -.28, .4) * (1 - s.flare) * (1 - falls), roll = fly * s.bank - ground * clamp(s.turn * v * .012, -.16, .16) + (dead && s.air ? away * 1.1 * seg(s.dead, 0, 1) * (1 - seg(s.laid, 0, .2)) : 0); if (abs(nose) + abs(roll) > .001) {
      this.lie.setFromAxisAngle(Z, roll).multiply(q.setFromAxisAngle(X, -nose)); const c = hip.copy(this.at[0]).lerp(this.at[this.id.chest], .7); if (ground > .5) c.set(0, 0, c.z); for (let i = 0; i < this.at.length; i++) { this.at[i].sub(c).applyQuaternion(this.lie).add(c); this.q[i].premultiply(this.lie); }
    }
  }
  /** Every joint from its parent out. */
  private place() { const { parents } = this.skeleton; for (let i = 0; i < parents.length; i++) { const p = parents[i]; if (p < 0) this.at[i].copy(this.root); else this.at[i].copy(this.rest[i]).sub(this.rest[p]).applyQuaternion(this.q[p]).add(this.at[p]); } }
  /** One leg, bent at the knee it has so that its toes are at `to`; the lower part of it stays turned as it is. */
  private reaches([one, two, three, four]: string[], w: number) {
    const i = this.id[one], j = this.id[two], k = this.id[three], l = this.id[four]; foot.copy(this.tips[l]).applyQuaternion(this.q[l]).add(this.at[l]); to.sub(foot).multiplyScalar(w); if (to.lengthSq() < 1e-6) return;
    // What is out of its reach it reaches with the paw as well: the lower joints straighten towards it, the toes last.
    hip.copy(this.at[i]); const most = (this.at[j].distanceTo(hip) + this.at[k].distanceTo(this.at[j])) * .985, end3 = b.copy(this.tips[l]).applyQuaternion(this.q[l]).add(this.at[l]).add(to), shank = this.at[l].distanceTo(this.at[k]), toes = this.tips[l].length(); let over = foot.copy(this.at[k]).add(to).distanceTo(hip) - most;
    if (over > 0) { const line = pole.copy(end3).sub(hip).normalize(), s0 = this.at[l].clone().sub(this.at[k]).divideScalar(shank), f0 = this.tips[l].clone().applyQuaternion(this.q[l]).divideScalar(toes), s1 = new T.Vector3(), f1 = new T.Vector3(); for (let g = .1; g < 1.01 && over > 0; g += .1) { s1.copy(s0).lerp(line, g).normalize(); f1.copy(f0).lerp(line, .55 * g).normalize(); over = foot.copy(end3).addScaledVector(f1, -toes).addScaledVector(s1, -shank).distanceTo(hip) - most; }
      this.q[k].premultiply(q.setFromUnitVectors(s0, s1)); this.q[l].premultiply(q.setFromUnitVectors(f0, f1)); to.copy(foot).sub(this.at[k]); }
    knee.copy(this.at[j]).sub(hip); foot.copy(this.at[k]); to.add(foot).sub(hip); const l1 = knee.length(), l2 = foot.distanceTo(this.at[j]), far = clamp(to.length(), abs(l1 - l2) + .02, (l1 + l2) * .999), c = clamp((l1 * l1 + far * far - l2 * l2) / (2 * l1 * far), -1, 1);
    a.copy(to).normalize(); pole.copy(knee).addScaledVector(b.copy(foot).sub(hip).normalize(), -knee.dot(b)); /* straight, it still knows which way it bends */ if (pole.lengthSq() < 1e-4) pole.set(0, 0, one.startsWith('upper') ? -1 : 1); pole.addScaledVector(a, -pole.dot(a)).normalize();
    b.copy(a).multiplyScalar(c * l1).addScaledVector(pole, Math.sqrt(1 - c * c) * l1); /* the knee */ const end = a.multiplyScalar(far).sub(b);
    this.q[i].premultiply(tip.setFromUnitVectors(knee.normalize(), pole.copy(b).normalize())); knee.copy(this.at[k]).sub(this.at[j]).normalize(); this.q[j].premultiply(tip.setFromUnitVectors(knee, end.normalize()));
    this.at[j].copy(hip).add(b); this.at[k].copy(this.rest[k]).sub(this.rest[j]).applyQuaternion(this.q[j]).add(this.at[j]); this.at[l].copy(this.rest[l]).sub(this.rest[k]).applyQuaternion(this.q[k]).add(this.at[k]);
  }
}
