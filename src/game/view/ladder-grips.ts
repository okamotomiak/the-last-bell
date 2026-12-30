// The held collision box is at chest height. Fit the visible rails over
// the carriers' heads, using the same transform for the ladder and palms.
import { hypot2, hypot3 } from '../hypot.ts';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { ANIM, QP, STRIDE } from '../../sim/tune.ts';
import { grips, TUG } from '../../sim/ladders.ts';
import { alive, frameAt, pose, POSE, since, type Index, type Recording } from '../recording.ts';

const sample = new Float32Array(POSE), point = new Vector3(), rotation = new Quaternion();
const up = new Vector3(0, 1, 0), along = new Vector3(), right = new Vector3(), normal = new Vector3();
const center = new Vector3(), facing = new Vector3(), foot = new Vector3(), toSide = new Vector3();
function ease(value: number) {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}
export interface Crossing { distance: number; length: number; }
export interface Ascent { frame: Matrix4; length: number; distance: number; grip: number; /** from here up there are no rungs but a pole on either side, this far from the middle, and further out with every metre. Boots stop at the top */ poles?: { from: number; x: number; spread: number; top: number }; }
/** Just clear of a bowed head, so that the elbows stay bent under the weight. */
const LIFT = .9;
/** Ticks for a hand to reach a rail or leave it. Hands set out that long before. */
const TAKE = 18, WINDOW = TAKE * 10;
/** Ticks for a shield to go round on to the back. */
export const SLING = 28;
/** How far a carried ladder moves in a tick at most, and how far it swings. The recorded one can be metres away at once. */
const HEAVE = .1, SWING = .08;
/** Just taken up after a wall, it comes up over their heads no faster than this, for so long. */
const RAISE = .012, SETTLING = 90;
/** On the march the upper rail rests on one shoulder, on edge: how far it is to that side and below where it goes overhead, and ticks to get it there or up again. */
const BESIDE = .22, BELOW = .64, SHRUG = 40;
/** The sim has it up to half a metre off the man at one end. Drawn, it lies this far beside each of them, clear of the cap: how far one end is moved for that at most, and how much in a tick. */
const CLEAR = .31, FIT = .45, SHIFT = .05;
/** Whoever has it on his shoulder faces along it, all but this much, and steps sideways or back where it swings round. How fast he comes round, and how far. */
const ASKEW = .3, COME = .07, ROUND = 2;
/** How high the shoulders of a man of ordinary size are under a ladder, on average. */
const RIDES = 1.18;
const LEANS = .5, tip = new Matrix4();
/** Those who take a ladder over a wall or set it up behind one never turn their backs to it, whichever way they step: how far along it they
    look, and how fast they come round. */
const DRAWN = .6, SQUARE = .02, RAISED = .3, PIVOT = .05;
/** One hand of a bearer: which rail it has, where that is from where he stands, what is left of the way there from the last
    one, how long ago it changed, and how much of the way to the rail it is. */
class Hand { rail = 0; near = false; idle = false; at = new Vector3(); from = new Vector3(); age = TAKE; part = 0; seen = TAKE; shown = 0; }
/** What a bearer has hold of. */
export class Hold {
  /** For how many ticks his hands have been about a ladder, as far as SLING. */ taken = 0; held = 0;
  /** How hard he is hauling one down over a wall, 0..1. */ pull = 0;
  /** How far the ladder is off their heads and on one shoulder. */ shoulder = 0;
  /** How much higher the shoulders are at this moment of the stride than on average. */ rise = 0; tall = 1;
  /** The head leans away from the rail beside it. The rail rides on the shoulder of this trunk. */
  tilt(head: Matrix4, trunk: Matrix4) {
    const e = trunk.elements; this.rise = Math.max(-.2, Math.min(.2, e[13] + e[5] * .48 - this.foot.y - RIDES * this.tall)) * ease(this.shoulder); head.multiply(tip.makeRotationZ(LEANS * this.shoulder * (this.hands[1].shown - this.hands[0].shown)));
  }
  /** How much a hand has nothing to do while the other holds the rail on that shoulder. */ spare(side: number) { return this.shoulder * Math.max(0, this.hands[1 - side].shown - this.hands[side].shown); }
  hands = [new Hand(), new Hand()]; slot = -1; busy = false; yaw = 0; foot = new Vector3();
  /** Which way he was last drawn facing. */ faced = NaN;
  /** How far he is turned from the way he was recorded, and by which end of it he goes first. */ turn = 0; way = 0; /** the same at every tick of the last few seconds */ readonly turns = new Float32Array(256);
  /** How firmly a hand has its rail by now, and where that is in the world. Right 0, left 1. */
  grasp(side: number, into: Vector3) {
    const h = this.hands[side];
    into.copy(h.at).addScaledVector(h.from, 1 - ease(h.seen / TAKE)).applyAxisAngle(up, this.yaw).add(this.foot); into.y += this.rise;
    return ease(h.shown);
  }
}
class Rails {
  slot = -1; born = 0;
  /** Whether it is still on its way down to where they dropped it. */
  sinking = false;
  loaded = false;
  bridge = false;
  frame = new Matrix4();
  length = 0;
  first = 0;
  height = 0;
  slope = 0;
  carried = false;
  raising = false; /** Set up again behind a wall it was taken over. */ anew = false;
  /** Whether it is being drawn over a wall: it slopes, and was never set up. */ hauled = false;
  /** The way the bearer faces, how far it has come down on to one shoulder, which side of the ladder that is, and where that puts it. */
  yaw = 0; tuck = 0; side = 1; shown = new Matrix4();
  /** How far the middle is moved to that side to lie beside its bearers, and how much more for each metre along it. */ aside = 0; skew = 0;
}


export class LadderGrips {
  private pool: Rails[] = [];
  private active = new Map<number, Rails>();
  private hands = new Map<number, Rails>();
  private grip = new Matrix4();
  private crossing: Crossing = { distance: 0, length: 0 };
  // Who has which ladder now and a moment from now, and how far their hands and it have got. Rebuilt from the last ticks after a jump.
  private holds = new Map<number, Hold>();
  private drawn = new Map<number, { at: Vector3; along: Vector3; late: boolean; firm: number; tuck: number; coming: boolean; aside: number; skew: number; seen: boolean; slow: number; /** what it still has to make up since they began to set it up, and since when */ off: Vector3; tilt: Vector3; anew: number }>();
  private kept = new Map<number, number>();
  private soon = new Map<number, number>();
  /** The ladder somebody has or will have within a moment, and until when. */
  private plans = new Map<number, { ladder: number; until: number }>();
  private sides = new Map<number, number>();
  private began = 0;
  private clock = NaN;
  private of: Recording | undefined;

  // The simulation stands a water ladder almost upright in one sample.
  // Instead, slide it over the shoulders, set the far end down first, then
  // lower the near end. Read progress from the recorded pivot, so a lone
  // bearer's slower deployment and a replay seek need no timing state.
  private lower(r: Recording, slot: number, rails: Rails, tick: number, i: number) {
    const a = r.frames[i - 1], b = r.frames[i], half = rails.length / 2;
    pose(r, slot, b.tick, i, sample);
    normal.set(0, 1, 0).applyQuaternion(rotation.fromArray(sample, 3));
    if (normal.y < .96) return;
    right.set(1, 0, 0).applyQuaternion(rotation);
    facing.crossVectors(right, up).normalize();
    foot.fromArray(sample).addScaledVector(normal, -half);
    const bed = foot.y - .01;
    along.setFromMatrixColumn(rails.frame, 1);
    const angle = Math.atan2(along.y, along.dot(facing));
    const u = tick < b.tick ? 0 : (1.75 - angle) / (1.75 - .02);
    pose(r, slot, a.tick, i - 1, sample);
    center.fromArray(sample); center.y += .49;
    along.set(0, 1, 0).applyQuaternion(rotation.fromArray(sample, 3));
    const slide = ease(u / .54), drop = ease((u - .49) / .49);
    const heel = center.y + (bed - center.y) * drop;
    const tip = center.y + (bed - center.y) * ease((u - .36) / .46);
    const tilt = (tip - heel) / rails.length;
    along.lerp(facing, slide).setY(0).normalize().multiplyScalar(Math.sqrt(1 - tilt * tilt)).setY(tilt);
    foot.addScaledVector(facing, .28 * (1 - drop));
    center.lerp(foot.addScaledVector(along, half), slide).setY((heel + tip) / 2);
    right.crossVectors(up, along).normalize();
    normal.crossVectors(right, along);
    rails.frame.makeBasis(right, along, normal).setPosition(center);
    rails.raising = true;
  }

  // The collision ladder goes straight from chest height to its ground
  // pivot. Follow a carrier's shoulder through that handoff instead. Find
  // the last horizontal sample so replay seeks use the same arc.
  private raise(r: Recording, idx: Index, slot: number, rails: Rails, tick: number, fi: number) {
    const o = slot * STRIDE, frames = r.frames;
    for (let i = Math.min(fi + 1, frames.length - 1); i > 0 && tick - frames[i].tick < (r.scenario.moats?.length ? 250 : 200); i--) {
      const a = frames[i - 1], b = frames[i];
      if (slot >= a.n || slot >= b.n) return;
      const change = b.xf[o + 1] - a.xf[o + 1];
      if (change > .8 * QP && r.scenario.moats?.length) return this.lower(r, slot, rails, tick, i);
      if (change > -.8 * QP) continue;
      // A dropped ladder stays flat or tumbles. The planted pivot starts
      // tilted, with the head still pointing away from the wall.
      pose(r, slot, b.tick, i, sample);
      rotation.fromArray(sample, 3);
      normal.set(0, 1, 0).applyQuaternion(rotation);
      if (normal.y < .035 || normal.y > .12) return;
      // One just brought over a wall goes up in the time the sim takes over it.
      const over = idx.raiders.some(m => [240, 420].some(ago => idx.note(m.id, a.tick - ago)?.reason?.startsWith('Taking')));
      const u = (tick - a.tick) / (over ? 150 : 108);
      // (their hands stay on one from over a wall while it knocks and settles, as long as the sim has them hold it)
      if (u < 0 || u >= (over ? 1.26 : 1)) return;
      // Feed the ladder forward over their heads before planting it.
      // Following the collision box directly would swing through the lead
      // bearer as the physics pivot switches ends.
      pose(r, slot, a.tick, i - 1, sample);
      center.fromArray(sample);
      center.y += over ? .34 : .49;
      along.set(0, 1, 0).applyQuaternion(rotation.fromArray(sample, 3));
      if (tick < b.tick) {
        pose(r, slot, b.tick, i, sample);
        rails.frame.makeRotationFromQuaternion(rotation.fromArray(sample, 3)).setPosition(point.fromArray(sample));
      }
      right.setFromMatrixColumn(rails.frame, 0);
      facing.crossVectors(right, up);
      normal.setFromMatrixColumn(rails.frame, 1);
      const half = rails.length / 2;
      foot.setFromMatrixPosition(rails.frame).addScaledVector(normal, -half);
      const pitch = Math.atan2(normal.y, normal.dot(facing));
      // Just brought over a wall, its two stand clear to either side of it: it goes straight from their shoulders on to the
      // wall, the heel coming down as the head goes up, and is never out of their reach.
      if (over) {
        // (as it will stand: the recorded one goes up past upright on the way)
        const last = frameAt(r, a.tick + 180); pose(r, slot, r.frames[last].tick, last, sample);
        normal.set(0, 1, 0).applyQuaternion(rotation.fromArray(sample, 3)); foot.fromArray(sample).addScaledVector(normal, -half);
        // Its head goes on forward and up to the wall while the heel comes down behind and under it, so that it is beside their hands all the way.
        if (along.dot(facing) < 0) along.negate();
        const go = ease(u / .92); center.addScaledVector(along, half).lerp(foot.addScaledVector(normal, rails.length), go);
        along.lerp(normal, go).normalize(); center.addScaledVector(along, -half);
        right.crossVectors(up, along).normalize();
        rails.frame.makeBasis(right, along, normal.crossVectors(right, along)).setPosition(center);
        rails.raising = rails.anew = true;
        return;
      }
      const slide = ease(u / .53), plant = ease((u - .38) / .54);
      const angle = pitch * ease((u - .29) / .64);
      along.lerp(facing, slide).normalize().multiplyScalar(Math.cos(angle)).setY(Math.sin(angle));
      // Keep the heel clear of the shoulders until it reaches the ground.
      foot.addScaledVector(facing, .34 * (1 - ease((u - .78) / .22)));
      foot.y += (center.y - foot.y) * (1 - plant);
      center.lerp(foot.addScaledVector(along, half), slide);
      right.crossVectors(up, along).normalize();
      normal.crossVectors(right, along);
      rails.frame.makeBasis(right, along, normal).setPosition(center);
      rails.raising = true;
      return;
    }
  }

  prepare(r: Recording, idx: Index, tick: number, fi: number) {
    const now = Math.floor(tick);
    if (this.of !== r || !(now >= this.clock && now < this.clock + WINDOW)) {
      if (this.of !== r) this.sides.clear();
      this.of = r; this.began = this.clock = now - WINDOW;
      for (const m of [this.active, this.hands, this.holds, this.drawn, this.kept, this.soon, this.plans]) m.clear();
    }
    if (!idx.ladders.length) return;
    const still = this.clock === now;
    while (this.clock < now) {
      const t = ++this.clock;
      if (t < 0) continue;
      this.scan(r, idx, t + TAKE, frameAt(r, t + TAKE), this.soon);
      for (const [who, ladder] of this.soon) {
        const plan = this.plans.get(who);
        if (plan) { plan.ladder = ladder; plan.until = t + TAKE; } else this.plans.set(who, { ladder, until: t + TAKE });
      }
      this.scan(r, idx, t, frameAt(r, t), this.kept);
      this.settle(r, idx, t, frameAt(r, t), 1, true);
    }
    if (tick === now && !still) return;
    this.scan(r, idx, tick, fi, this.kept);
    this.settle(r, idx, tick, fi, tick - now, false);
  }

  /** Whether somebody is about to have this one. */
  private awaited(slot: number, tick: number) { for (const p of this.plans.values()) if (p.ladder === slot && p.until >= tick) return true; return false; }

  /** Which side of the ladder goes on a shoulder, the same from first to last: the right one, or whoever sets off across it has it in front of him. */
  private sideOf(r: Recording, idx: Index, rails: Rails) {
    const known = this.sides.get(rails.slot); if (known) return known;
    const t = rails.born + 14, fi = frameAt(r, t); if (!pose(r, rails.slot, t, fi, sample)) return 1;
    const x = sample[0], z = sample[2]; toSide.set(0, 1, 0).applyQuaternion(rotation.fromArray(sample, 3)).setY(0).normalize(); toSide.set(toSide.z, 0, -toSide.x);
    let near = Infinity, side = 1;
    for (const b of idx.raiders) {
      if (!alive(b, t) || !pose(r, b.slot, t, fi, sample)) continue;
      const d = hypot2(sample[0] - x, sample[2] - z); if (d >= near) continue; near = d;
      point.set(0, 0, 1).applyQuaternion(rotation.fromArray(sample, 3));
      const ahead = toSide.dot(point); side = Math.abs(ahead) > .5 ? Math.sign(ahead) : Math.sign(toSide.z * point.x - toSide.x * point.z) || 1;
    }
    if (r.frames[r.frames.length - 1].tick >= t) this.sides.set(rails.slot, side);
    return side;
  }

  /** Works out how far the ladder has to be moved and turned to lie beside whoever has it or is about to. */
  private beside(r: Recording, idx: Index, rails: Rails, tick: number, fi: number) {
    center.setFromMatrixPosition(rails.frame); along.setFromMatrixColumn(rails.frame, 1); right.crossVectors(up, along).normalize();
    let a = 0, b = 0, ta = Infinity, tb = -Infinity;
    for (const m of idx.raiders) {
      const plan = this.plans.get(m.slot);
      if ((this.kept.get(m.slot) ?? (plan && plan.until >= tick ? plan.ladder : -1)) !== rails.slot || !alive(m, tick) || !pose(r, m.slot, tick, fi, sample)) continue;
      point.fromArray(sample).sub(center); const t = point.dot(along), off = Math.max(-FIT, Math.min(FIT, point.dot(right) * rails.side + CLEAR - BESIDE));
      if (Math.abs(t) > rails.length / 2 + .3) continue;
      if (t < ta) { ta = t; a = off; } if (t > tb) { tb = t; b = off; }
    }
    if (tb < ta) { rails.aside = rails.skew = 0; return; }
    rails.skew = tb - ta > .8 ? Math.max(-.3, Math.min(.3, (b - a) / (tb - ta))) : 0; rails.aside = tb - ta > .8 ? a - rails.skew * ta : (a + b) / 2;
  }

  /** Tips the ladder on edge and brings it down beside the head: first over to that side, then down. */
  private tuck(rails: Rails) {
    const m = rails.shown.copy(rails.frame); if (!rails.tuck) return;
    const over = ease(rails.tuck / .7), turn = over * Math.PI / 2;
    along.setFromMatrixColumn(m, 1); right.crossVectors(up, along).normalize(); normal.crossVectors(right, along);
    // The rail on that side goes down, the other comes up and over.
    point.setFromMatrixPosition(m).addScaledVector(right, rails.side * (BESIDE + rails.aside) * over); point.y -= BELOW * ease((rails.tuck - .3) / .7);
    along.addScaledVector(right, rails.side * rails.skew * over).normalize(); right.crossVectors(up, along).normalize(); normal.crossVectors(right, along);
    right.multiplyScalar(Math.cos(turn)).addScaledVector(normal, -rails.side * Math.sin(turn) * (normal.y < 0 ? -1 : 1));
    m.makeBasis(right, along, normal.crossVectors(right, along)).setPosition(point);
  }

  /** Moves hands towards the rails they hold or are about to, and ladders over the heads of whoever has taken them. Between two ticks nothing is kept. */
  private settle(r: Recording, idx: Index, tick: number, fi: number, by: number, keep: boolean) {
    for (const rails of this.active.values()) {
      let was = this.drawn.get(rails.slot);
      // Whoever comes on with it has it there from the first, though it takes the sim a moment to put it in his hands.
      const coming = !rails.carried && (tick < rails.born + 30 || !!was?.coming) && this.awaited(rails.slot, tick);
      const fresh = !was || tick < rails.born + 3 || coming || was.coming && rails.carried, m = rails.frame;
      if (!was) this.drawn.set(rails.slot, was = { at: new Vector3(), along: new Vector3(), late: false, firm: 1, tuck: 0, coming, aside: 0, skew: 0, seen: false, slow: 0, off: new Vector3(), tilt: new Vector3(), anew: -1 });
      center.setFromMatrixPosition(m); along.setFromMatrixColumn(m, 1); if (coming) { center.y += BELOW - .08; m.setPosition(center); }
      // Whichever way round it was recorded, it looks the same.
      if (along.dot(was.along) < 0) along.negate();
      // It goes up from where they had it, level or not.
      const anew = rails.anew ? was.anew < 0 ? 0 : was.anew + by : -1;
      if (rails.anew && was.anew < 0 && was.seen) { was.off.copy(was.at).sub(center); was.tilt.copy(was.along).sub(along); if (keep) was.anew = 0; }
      if (anew >= 0 && anew < 60) {
        const left = 1 - ease(anew / 60); center.addScaledVector(was.off, left); along.addScaledVector(was.tilt, left).normalize(); right.crossVectors(up, along).normalize();
        m.makeBasis(right, along, normal.crossVectors(right, along)).setPosition(center);
      }
      let late = false;
      if (!fresh && (rails.carried || was.late) && !rails.raising && !rails.loaded && !rails.bridge) {
        // It does not come up before somebody has a hand on it.
        const lift = was.at.y + (was.slow > 0 ? RAISE : HEAVE) * by * Math.max(.05, was.firm), low = center.y > lift;
        if (low) center.y = lift;
        const far = center.distanceTo(was.at), turn = along.angleTo(was.along);
        late = low || far > HEAVE * by || turn > SWING * by;
        if (far > HEAVE * by) center.sub(was.at).multiplyScalar(HEAVE * by / far).add(was.at);
        if (turn > SWING * by) along.sub(was.along).multiplyScalar(SWING * by / turn).add(was.along).normalize();
        if (late) {
          right.crossVectors(up, along).normalize();
          m.makeBasis(right, along, normal.crossVectors(right, along)).setPosition(center);
        }
      }
      rails.sinking = late && !rails.carried;
      // Once they have it up they let it down on to the right shoulder. It stays on that side of the ladder until it is off again.
      rails.side = this.sideOf(r, idx, rails);
      // Along his way it is beside his head, across it in front of his chest. Behind him it would be through his back.
      along.setFromMatrixColumn(m, 1); right.crossVectors(up, along).normalize();
      const dx = Math.sin(rails.yaw), dz = Math.cos(rails.yaw), lined = Math.abs(along.x * dx + along.z * dz), ahead = rails.side * (right.x * dx + right.z * dz);
      // It stays there when others take over: every time it comes up and down again, the hands have to change rails.
      // Just over a wall, among everybody's shields, they keep it up over their heads.
      const high = rails.carried && idx.raiders.some(m => this.kept.get(m.slot) === rails.slot && !!idx.note(m.id, tick - 300)?.reason?.startsWith('Taking'));
      const rest = coming || !high && rails.carried && !rails.raising && (!late || was.tuck) && (ahead > 0 || lined > (was.tuck ? .7 : .85)) ? 1 : 0;
      rails.tuck = fresh ? rest : Math.min(1, Math.max(0, was.tuck + (rest ? by : -by) / SHRUG));
      this.beside(r, idx, rails, tick, fi); const far = rails.length / 2;
      const set = tick < rails.born + 3 || !was.seen;
      rails.aside = set ? rails.aside : was.aside + Math.max(-SHIFT * by, Math.min(SHIFT * by, rails.aside - was.aside));
      rails.skew = set ? rails.skew : was.skew + Math.max(-SHIFT * by / far, Math.min(SHIFT * by / far, rails.skew - was.skew));
      this.tuck(rails);
      if (keep) { was.anew = anew; was.at.setFromMatrixPosition(m); was.along.setFromMatrixColumn(m, 1); was.late = late; was.firm = 0; was.tuck = rails.tuck; was.coming = coming; was.aside = rails.aside; was.skew = rails.skew; was.seen = true; was.slow = rails.hauled ? SETTLING : Math.max(0, was.slow - by); }
    }
    for (const b of idx.raiders) {
      const id = b.slot, has = this.kept.get(id), plan = this.plans.get(id);
      let slot = has ?? (plan && plan.until >= tick ? plan.ladder : undefined), hold = this.holds.get(id);
      if (slot === undefined && !hold) continue;
      // The recording may leave one of them out for a moment. He keeps his hand on it as long as it is beside him and somebody has it up.
      if (slot === undefined && this.active.get(hold!.slot)?.carried) slot = hold!.slot;
      if (!alive(b, tick) || !pose(r, id, tick, fi, sample)) { this.holds.delete(id); continue; }
      const code = Math.floor(sample[8] + .001);
      if (code === ANIM.down) { this.holds.delete(id); continue; }
      if (code !== ANIM.move && code !== ANIM.carry && code !== ANIM.climb) slot = has;
      const beat = (tick % TUG) / TUG;
      const fresh = !hold, tall = (b.dims[0] + b.dims[1]) * 2 / 1.74;
      if (!hold) this.holds.set(id, hold = new Hold());
      if (slot !== undefined) hold.slot = slot;
      const rails = this.active.get(hold.slot);
      facing.set(0, 0, 1).applyQuaternion(rotation.fromArray(sample, 3));
      hold.yaw = Math.atan2(facing.x, facing.z);
      const turn = this.along(hold, rails, slot !== undefined && (code === ANIM.carry || code === ANIM.move)), step = COME * by;
      // Whatever way the sim has him step, at a wall he stays turned to the ladder.
      const task = idx.note(b.id, tick)?.reason, taking = !!task?.startsWith('Taking') && !!rails?.hauled, again = !!rails?.raising && [300, 480].some(ago => !!idx.note(b.id, tick - ago)?.reason?.startsWith('Taking'));
      const over = taking && !task!.endsWith('again'); let wall = 0;
      if (rails && slot !== undefined && (taking || again)) {
        // (toSide goes to the wall, foot to the left of that)
        toSide.setFromMatrixColumn(rails.frame, 1).setY(0).normalize(); if (taking) toSide.negate(); foot.crossVectors(up, toSide);
        wall = Math.sign(center.setFromMatrixPosition(rails.frame).sub(point.fromArray(sample)).dot(foot)) || 1;
        const goal = Math.atan2(toSide.x, toSide.z) + wall * Math.atan2(.55, over ? DRAWN : again ? RAISED : SQUARE), from = Number.isNaN(hold.faced) ? hold.yaw : hold.faced;
        const by = Math.atan2(Math.sin(goal - from), Math.cos(goal - from)), now = from + Math.max(-PIVOT * (step / COME), Math.min(PIVOT * (step / COME), by));
        hold.turn = Math.atan2(Math.sin(now - hold.yaw), Math.cos(now - hold.yaw)); hold.yaw = now;
      } else hold.yaw += tick < b.born + 3 ? turn : hold.turn + Math.max(-step, Math.min(step, turn - hold.turn));
      if (keep || tick < b.born + 3) hold.turn = hold.yaw - Math.atan2(facing.x, facing.z);
      if (keep) { hold.turns[tick & 255] = hold.turn; hold.faced = hold.yaw; }
      hold.foot.fromArray(sample).y -= b.dims[0] + b.dims[1]; hold.tall = tall;
      let busy = false;
      for (const s of [0, 1]) {
        const h = hold.hands[s], side = s ? 1 : -1, fore = side !== wall;
        if (rails) {
          // The rail nearest to a hand held up in front of its shoulder. Standing across the ladder both take the same one.
          along.setFromMatrixColumn(rails.shown, 1); right.setFromMatrixColumn(rails.shown, 0); center.setFromMatrixPosition(rails.shown);
          const low = rails.tuck > .5, goal = point.set(side * .22 * tall, (low ? 1.36 : 1.62) * tall, (low ? .36 : .16) * tall).applyAxisAngle(up, hold.yaw).add(hold.foot).sub(center);
          const across = goal.dot(right), end = rails.length / 2 - .05;
          if (!h.rail || across * h.rail < -.07) h.rail = Math.sign(across) || side;
          if (low) h.rail = Math.sign(right.y) || 1;
          if (wall) h.rail = Math.sign(foot.copy(hold.foot).sub(center).dot(right)) || 1;
          // Off their heads, only the arm under it has any work, unless it lies across them.
          const mine = foot.crossVectors(up, along).multiplyScalar(rails.side), aside = mine.z * Math.sin(hold.yaw) - mine.x * Math.cos(hold.yaw);
          hold.shoulder = rails.tuck; h.idle = rails.tuck > .25 && side * aside > (h.idle ? .3 : .5);
          // Now and then one hand lets the rail slide on a little and takes hold again, never both at once.
          const u = (tick / 210 + id * .37 + s * .5) % 1, slid = .07 * (ease(u / .9) - ease((u - .93) / .07)) - .035;
          const near = goal.dot(along) + slid;
          // While it is drawn in and let down each hand keeps its place on the rail and goes with it. Taken up again it is held as far up from the foot as it was let go.
          const steep = rails.hauled || again ? ease((Math.abs(along.y) - .3) / .3) : 0, tip = Math.sign(along.y);
          // Set up again he takes it at his chest, or lower while its foot is still by him: as far up as is no more than an arm before him.
          const rung = tip * (again ? Math.min((1.18 + (fore ? .1 : -.1)) / Math.max(.4, Math.abs(along.y)) - rails.length / 2, ((fore ? .5 : .4) * tall - foot.copy(center).sub(hold.foot).dot(toSide)) / Math.max(.2, Math.abs(along.dot(toSide)))) : 1.36 + (fore ? .14 : -.14) - rails.length / 2);
          const on = over ? rails.length / 2 - grips(Math.max(0, -along.y))[fore ? 0 : 1] : Math.max(-end, Math.min(end, near + ((again ? rung : Math.max(near - .45, Math.min(near + .45, rung))) - near) * steep));
          goal.copy(center).addScaledVector(along, on).addScaledVector(right, h.rail * .24).sub(hold.foot).applyAxisAngle(up, -hold.yaw);
          // They can bend for it, but not grow. The sim brings a ladder on beside its bearers and then draws it to them: they keep an arm out to it,
          // but nobody runs with an arm twisted behind his back.
          h.near = (over || again || goal.z > (h.near ? -.17 : -.02) * tall) && hypot3(goal.x - side * .22 * tall, Math.max(0, goal.y - 1.38 * tall), goal.z) < (tick < rails.born + 30 ? 1.4 : rails.hauled || again ? .72 : h.near ? .56 : .5) * tall;
          // Once he lets go, the hand comes down from where it was. It does not follow a rail on behind him.
          if (h.near || !(h.part > 0) || goal.z > -.17 * tall) {
            if (h.part > 0 && tick >= b.born + 3 && goal.distanceTo(h.at) > .16) { h.from.multiplyScalar(1 - ease(h.age / TAKE)).add(h.at).sub(goal); h.age = 0; }
            h.at.copy(goal);
          }
        }
        h.seen = Math.min(TAKE, h.age + by);
        const wanted = slot !== undefined && !h.idle && (h.near || tick < b.born + 3);
        h.shown = tick < b.born + 3 ? +wanted : fresh && tick < this.began + 2 ? +(wanted && has !== undefined) : Math.min(1, Math.max(0, h.part + (wanted ? by : -by) / TAKE));
        if (keep) { h.age = h.seen; h.part = h.shown; }
        busy ||= h.shown > 0;
        if (keep && rails) { const d = this.drawn.get(hold.slot)!; d.firm = Math.max(d.firm, ease(h.part)); }
      }
      hold.taken = busy ? Math.min(SLING, hold.held + by) : 0; if (keep) hold.held = hold.taken;
      hold.busy = busy; hold.pull = rails?.hauled ? ease(Math.max(hold.hands[0].shown, hold.hands[1].shown)) * (over ? this.effort(r, rails, tick) : .25) : again ? -.6 * ease((Math.abs(along.y) - .15) / .3) * ease(Math.max(hold.hands[0].shown, hold.hands[1].shown)) : 0; // (set up again they put their weight behind it)
      if (!busy && slot === undefined && Math.abs(hold.turn) < .01) this.holds.delete(id);
    }
  }

  /** They heave together: the weight goes back first and the ladder comes after it, then up again for the next. Letting it down they sit back against it. */
  private effort(r: Recording, rails: Rails, tick: number) {
    const steep = Math.abs(rails.frame.elements[5]);
    if (steep > .19) { // as its foot comes to the ground their knees give with the last of its weight, and they come up again once it stands
      const down = steep > .8 && pose(r, rails.slot, tick - 14, frameAt(r, tick - 14), sample) ? steep - Math.abs(1 - 2 * (sample[3] ** 2 + sample[5] ** 2)) : 0;
      return Math.max(.6 * ease((steep - .19) / .2) * (1 - ease((steep - .75) / .17)), .9 * ease((steep - .8) / .1) * ease(down / .05));
    }
    const u = ((tick / TUG + .3) % 1) - .3, from = tick - u * TUG, a = frameAt(r, from), b = frameAt(r, from + 12); if (!pose(r, rails.slot, from, a, sample)) return 0;
    const x = sample[0], z = sample[2]; if (!pose(r, rails.slot, from + 12, b, sample) || hypot2(sample[0] - x, sample[2] - z) < .03) return 0;
    return ease((u + .25) / .28) * (1 - ease((u - .42) / .25));
  }

  /** How far a bearer has to turn to face along the ladder on his shoulder. */
  private along(hold: Hold, rails: Rails | undefined, carry: boolean) {
    if (!rails || !carry || rails.tuck < .5 || !(hold.hands[0].part > .5 || hold.hands[1].part > .5)) { hold.way = 0; return 0; }
    along.setFromMatrixColumn(rails.shown, 1);
    let off = Math.atan2(along.x, along.z) - hold.yaw; off = Math.atan2(Math.sin(off), Math.cos(off));
    // Once he has it he keeps the same end before him, though the way to it be the longer one.
    const other = off - Math.sign(off) * Math.PI, was = hold.way;
    if (!was) hold.way = Math.abs(off) <= Math.PI / 2 ? 1 : -1;
    else if (Math.abs(was > 0 ? off : other) > ROUND + .3) hold.way = -was;
    if (hold.way < 0) off = other;
    return Math.max(-ROUND, Math.min(ROUND, off - Math.sign(off) * Math.min(Math.abs(off), ASKEW)));
  }

  private scan(r: Recording, idx: Index, tick: number, fi: number, kept: Map<number, number>) {
    this.active.clear();
    this.hands.clear();
    for (const b of idx.ladders) {
      if (!alive(b, tick) || !pose(r, b.slot, tick, fi, sample)) continue;
      const rails = this.pool[this.active.size] ??= new Rails();
      rails.length = b.dims[1];
      rails.slot = b.slot; rails.born = b.born; rails.sinking = false;
      rails.frame.makeRotationFromQuaternion(rotation.fromArray(sample, 3)).setPosition(point.fromArray(sample));
      rails.loaded = false;
      rails.carried = false;
      rails.slope = 0;
      rails.raising = rails.anew = false;
      const planted = idx.impact(b.id, tick);
      if (!b.parent && !planted) this.raise(r, idx, b.slot, rails, tick, fi);
      // The collision box keeps a slight pitch even over level water. Rest
      // both ends on the banks and use this same frame for the soles below.
      along.setFromMatrixColumn(rails.frame, 1);
      // Older recordings predate the crossing flag.
      rails.bridge = planted?.type === 'ladder-up' && (planted.crossing ??
        (Math.abs(along.y) < .08 && !!r.scenario.moats?.some(m =>
          point.x >= m.x0 && point.x <= m.x1 && point.z >= m.z0 && point.z <= m.z1)));
      if (rails.bridge && planted) {
        along.setY(0).normalize();
        right.crossVectors(up, along);
        normal.crossVectors(right, along);
        rails.frame.makeBasis(right, along, normal).setPosition(point.setY(planted.pos[1] - .12 + .04));
      }
      rails.hauled = !planted && !rails.raising && !rails.bridge && Math.abs(along.setFromMatrixColumn(rails.frame, 1).y) > .04;
      this.active.set(b.slot, rails);
    }
    if (!this.active.size) return kept.clear();
    for (const b of idx.raiders) {
      const held = kept.get(b.slot);
      kept.delete(b.slot);
      if (!alive(b, tick) || !pose(r, b.slot, tick, fi, sample)) continue;
      const code = Math.floor(sample[8] + .001);
      // Walking frames between decisions frequently carry pose 0. Only
      // reinstate a carry when both the assignment and a nearby rail agree.
      const carry = code === ANIM.carry ||
        (code === ANIM.move && (idx.note(b.id, tick)?.state === 'ladder' || (tick < b.born + 3 && this.plans.has(b.slot))));
      if (!carry && code !== ANIM.climb) continue;
      let best = Infinity, match: Rails | undefined, station = 0;
      for (const rails of this.active.values()) {
        if (rails.bridge) continue;
        along.setFromMatrixColumn(rails.frame, 1);
        // Those who take one over a wall have their hands on it at whatever slope.
        const haul = carry && rails.hauled && !!idx.note(b.id, tick)?.reason?.startsWith('Taking');
        if (carry ? !haul && !rails.raising && Math.abs(along.y) > .04 : along.y < .55) continue;
        point.fromArray(sample).sub(center.setFromMatrixPosition(rails.frame));
        if (rails.raising && carry) point.y += .7;
        const t = point.dot(along);
        if (Math.abs(t) > rails.length / 2 + (rails.raising ? .45 : .15)) continue;
        if (carry && !haul && !rails.raising && (point.y < -.7 || point.y > -.13)) continue;
        const distance = point.addScaledVector(along, -t).lengthSq();
        // Among several ladders everybody keeps to his own.
        const choice = rails.slot === held ? distance * .2 : distance;
        if (distance > (haul ? 1.4 : rails.raising ? .8 : .64) || choice >= best) continue;
        best = choice; match = rails; station = t;
      }
      if (!match) continue;
      this.hands.set(b.slot, match);
      if (carry) kept.set(b.slot, match.slot);
      if (!carry && !match.raising && !match.loaded) {
        // Shake about the planted foot. The palms and boots use this frame too.
        match.loaded = true;
        const tilt = Math.sin(tick * .32) * .004;
        match.frame.multiply(this.grip.makeTranslation(0, -match.length / 2, 0))
          .multiply(this.grip.makeRotationZ(tilt))
          .multiply(this.grip.makeTranslation(0, match.length / 2, 0));
      }
      if (!carry || match.raising || match.hauled) continue;
      const height = sample[1] + (b.dims[0] + b.dims[1]) * LIFT;
      if (!match.carried) {
        match.carried = true;
        facing.set(0, 0, 1).applyQuaternion(rotation.fromArray(sample, 3)); match.yaw = Math.atan2(facing.x, facing.z);
        match.first = station;
        match.height = height;
      } else if (Math.abs(station - match.first) > .75) {
        // A tall and a short bearer tip the ladder between them.
        match.slope = (height - match.height) / (station - match.first);
      }
    }
    for (const rails of this.active.values()) if (rails.carried) {
      const m = rails.frame;
      center.setFromMatrixPosition(m);
      center.y = rails.height - rails.first * rails.slope;
      along.setFromMatrixColumn(m, 1).setY(rails.slope).normalize();
      right.crossVectors(up, along).normalize();
      normal.crossVectors(right, along);
      m.makeBasis(right, along, normal).setPosition(center);
    }
  }

  // Resolve the recorded link, not the closest ladder. A tower or a wall
  // climb can run immediately alongside a crossing, even in the same frame.
  across(idx: Index, id: string, tick: number, feet: Vector3, turn: Quaternion) {
    const trips = idx.climbs.get(id);
    const ladder = trips?.[since(trips, Math.floor(tick) + 1) - 1]?.other;
    if (!ladder) return;
    const rails = this.active.get(idx.slot.get(ladder) ?? -1);
    if (!rails?.bridge) return;
    along.setFromMatrixColumn(rails.frame, 1);
    center.setFromMatrixPosition(rails.frame);
    const offset = point.subVectors(feet, center).dot(along);
    const distance = offset + rails.length / 2;
    if (distance < -.25 || distance > rails.length + .25) return;
    center.addScaledVector(along, offset);
    const weight = ease(distance / .38);
    feet.x += (center.x - feet.x) * weight;
    feet.z += (center.z - feet.z) * weight;
    feet.y = center.y + .024;
    turn.setFromAxisAngle(up, Math.atan2(along.x, along.z));
    this.crossing.distance = distance;
    this.crossing.length = rails.length;
    return this.crossing;
  }

  display(slot: number) {
    const rails = this.active.get(slot);
    return rails?.bridge || rails?.loaded ? rails.frame : this.carried(slot);
  }

  carried(slot: number) {
    const rails = this.active.get(slot);
    return rails && (rails.carried || rails.raising || rails.sinking || rails.tuck) ? this.ride(rails) : undefined;
  }

  /** Either end goes up and down with the shoulder under it, so the bearers have to be drawn before their ladder. */
  private ride(rails: Rails) {
    let a = 0, b = 0, ta = Infinity, tb = -Infinity; center.setFromMatrixPosition(rails.shown); along.setFromMatrixColumn(rails.shown, 1);
    for (const h of this.holds.values()) if (h.slot === rails.slot && h.busy) {
      const t = point.copy(h.foot).sub(center).dot(along), y = h.rise * ease(Math.max(h.hands[0].shown, h.hands[1].shown));
      if (t < ta) { ta = t; a = y; } if (t > tb) { tb = t; b = y; }
    }
    const m = this.ridden.copy(rails.shown); if (tb < ta) return m;
    const slope = tb - ta > .8 ? (b - a) / (tb - ta) : 0; center.y += slope ? a - slope * ta : (a + b) / 2;
    along.y += slope; along.normalize(); right.setFromMatrixColumn(m, 0); normal.crossVectors(right.addScaledVector(along, -right.dot(along)).normalize(), along);
    return m.makeBasis(right, along, normal).setPosition(center);
  }
  private ridden = new Matrix4();

  holding(slot: number) {
    return this.hands.has(slot);
  }

  /** Where the hands of a bearer are on their way to a ladder, on it or on their way back. */
  hold(slot: number) { return this.holds.get(slot); }

  private climb: Ascent = { frame: new Matrix4(), length: 0, distance: 0, grip: 0 };
  ascent(slot: number, feet: Vector3) {
    const rails = this.hands.get(slot);
    if (!rails?.loaded) return;
    const a = this.climb;
    a.frame = rails.frame;
    a.length = rails.length;
    center.setFromMatrixPosition(a.frame);
    along.setFromMatrixColumn(a.frame, 1);
    a.distance = point.copy(feet).sub(center).dot(along) + a.length / 2;
    a.grip = point.setFromMatrixPosition(this.grip).sub(center).dot(along) + a.length / 2;
    return a;
  }

  at(slot: number, feet: Vector3, turn: Quaternion, carry: boolean) {
    const rails = this.hands.get(slot);
    if (!rails) return;
    const m = rails.frame;
    right.setFromMatrixColumn(m, 0);
    along.setFromMatrixColumn(m, 1);
    center.setFromMatrixPosition(m);
    facing.set(1, 0, 0).applyQuaternion(turn);
    if (right.dot(facing) < 0) right.negate();
    point.copy(feet).sub(center).addScaledVector(up, carry ? 1.73 : 1.32);
    const end = rails.length / 2 - .05;
    center.addScaledVector(along, Math.max(-end, Math.min(end, point.dot(along) + (carry ? .1 : 0))));
    normal.crossVectors(right, along);
    return this.grip.makeBasis(right, along, normal).setPosition(center);
  }
}
