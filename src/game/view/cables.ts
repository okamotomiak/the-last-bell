// The steel cables of the dwarven vanguards, from the winders on his hips to where they went into something. The recording says when they were fired and at what (the 'cable' event);
// where they are drawn follows from his bones and from where that something is by now.
import * as T from 'three';
import { HIT, REEL, REELS } from '../../sim/vanguard.ts';
import { hulk } from '../../sim/roster.ts';
import { SUNK, tornOff } from './creatureLimbs.ts';
import { frameAt, indexOf, pose, POSE, since, type Recording } from '../recording.ts';
import type { BodyMeta, SimEvent } from '../../sim/tune.ts';

const LINKS = 10, MOST = 24, STEEL = 0x9a9ea3, THICK = .011;
/** The cables leave the winders this far along his aim. */
export const FIRES = HIT;
const BITES = .92;
/** The shot is recorded on a whole tick. The barbs sink in at full extension. */
export const BITE_AFTER = BITES * REELS.aim - Math.round(FIRES * REELS.aim);
const was = new Float32Array(POSE), now = new Float32Array(POSE), q = new T.Quaternion(), o = new T.Vector3(), up = new T.Vector3(0, 1, 0), a = new T.Vector3(), b = new T.Vector3(), d = new T.Vector3(), M = new T.Matrix4(), S = new T.Vector3();
const seg = (x: number, l: number, h: number) => { const u = Math.min(1, Math.max(0, (x - l) / (h - l))); return u * u * (3 - 2 * u); };

/** How much of the way to the hooks the cables reach: out as he fires, back in once the axes have landed or he stands somewhere. */
export function reach(code: number, p: number, leaves = false): number {
  if (leaves && code === REEL.smash) return 0; // a demolitionist stands on his own feet by then, and fires them again to get away
  if (code === REEL.aim) return seg(p, FIRES, BITES); if (code === REEL.fly || code === REEL.latch || code === REEL.cling) return 1;
  if (code === REEL.slide) return 1 - seg(p, .52, .9); // he hangs on to them for the next pull
  if (code === REEL.rail) return 1 - seg(p, 0, .24); // his axes hold him by then
  const after = code === REEL.smash ? (p - HIT) * REELS.smash : code === REEL.flip ? 10 + p * REELS.flip : code === REEL.alight ? p * REELS.alight : Infinity; return 1 - seg(after, 1, 16);
}
/** Where the hooks are at a tick: they stay in whatever they went into, as it moves. False when none were fired. */
export function hooks(r: Recording, id: string, tick: number, left: T.Vector3, right: T.Vector3, shot?: SimEvent): boolean {
  let i = since(r.events, Math.floor(tick) + 1) - 1, retract = 0;
  for (; i >= 0; i--) {
    const event = r.events[i];
    if (event.tick < tick - 480) return false;
    if (event.id !== id) continue;
    if (event.type === 'unhook') {
      if (shot) return false;
      retract = seg(tick - event.tick, 0, 6);
      if (retract >= 1) return false;
    }
    if (event.type === 'cable') break;
  }
  if (i < 0 || shot && r.events[i] !== shot) return false;
  const e = r.events[i], slot = e.other ? indexOf(r).slot.get(e.other) : undefined, own = indexOf(r).slot.get(id); o.fromArray(e.pos);
  if (retract && e.other) return false; // a moving target just passed behind cover
  let spread = e.other ? .3 : .065;
  if (slot !== undefined && pose(r, slot, e.tick, frameAt(r, e.tick), was) && pose(r, slot, tick, frameAt(r, tick), now)) {
    o.sub(a.fromArray(was)).applyQuaternion(q.fromArray(was, 3).invert());
    const target = r.bodies[slot];
    if (hulk(target.type)) {
      // The simulated purchase is high on the capsule. Seat the two barbs in
      // the broad part of the painted shoulders, including a crawling troll.
      spread = .24;
      const leg = tornOff(r, target.id, tick).find(l => l.off.startsWith('leg'));
      const low = leg ? seg(tick - leg.tick, 0, SUNK) : 0;
      const height = 2 * (target.dims[0] + target.dims[1]);
      o.y = Math.min(o.y, height * .205) - low * height * .495;
      o.z += height * (.03 + .1 * low);
    }
    o.applyQuaternion(q.fromArray(now, 3)).add(a.fromArray(now));
  } else if (shot) return false;
  if (own === undefined || !pose(r, own, e.tick, frameAt(r, e.tick), was)) return false;
  // On a pole both barbs need to bite just below the rim. The shoulders of a giant are much wider.
  const lip = o.y > was[1] + .5;
  d.set(o.x - was[0], 0, o.z - was[2]).normalize().multiplyScalar(spread);
  left.set(o.x + d.z, o.y + (e.other ? .1 : lip ? -.035 : 0), o.z - d.x);
  right.set(o.x - d.z, o.y - (e.other ? .08 : lip ? .075 : 0), o.z + d.x);
  if (e.castTicks) retract = Math.max(retract, 1 - seg(tick - e.tick, 0, e.castTicks));
  if (retract && pose(r, own, tick, frameAt(r, tick), now)) {
    left.lerp(a.fromArray(now), retract);
    right.lerp(a, retract);
  }
  return true;
}
/** Every cable that is out, as short straight links, with a barbed hook at its end. */
export class Cables {
  private links: T.InstancedMesh; private barbs: T.InstancedMesh; private n = 0; private ends = 0; private left = new T.Vector3(); private right = new T.Vector3(); private group: T.Group;
  constructor(group: T.Group) {
    this.group = group;
    const steel = () => new T.MeshStandardMaterial({ color: STEEL, metalness: .55, roughness: .42 }), barb = new T.ConeGeometry(.045, .2, 5); barb.translate(0, -.04, 0);
    this.links = new T.InstancedMesh(new T.CylinderGeometry(THICK, THICK, 1, 5, 1, true), steel(), MOST * 2 * LINKS); this.barbs = new T.InstancedMesh(barb, steel(), MOST * 2);
    for (const m of [this.links, this.barbs]) { m.frustumCulled = false; m.castShadow = true; m.count = 0; }
  }
  begin() { this.n = this.ends = 0; this.links.count = this.barbs.count = 0; }
  /** `from`: where the cable on each side leaves him. `held`: where the hooks are if he is on somebody's back. */
  draw(r: Recording, b0: BodyMeta, tick: number, code: number, p: number, from: readonly [T.Vector3, T.Vector3], held?: readonly [T.Vector3, T.Vector3]) {
    const out = reach(code, p, b0.type === 'demolitionist'); if (out < .02 || this.ends + 2 > MOST * 2) return; const lit = tick - Math.ceil(p * REELS.alight) - 2;
    if (code === REEL.alight && pose(r, b0.slot, lit, frameAt(r, lit), was) && Math.floor(was[8] + 1e-3) === REEL.flip) return; // they were in long before he came down
    if (held) { this.left.copy(held[0]); this.right.copy(held[1]); } else if (!hooks(r, b0.id, tick, this.left, this.right)) return;
    if (!this.links.parent) this.group.add(this.links, this.barbs);
    const taut = code === REEL.aim ? seg(p, .9, 1) : code === REEL.fly || code === REEL.smash && p < HIT ? 1 : 0;
    from.forEach((s, side) => {
      const to = side ? this.right : this.left, long = s.distanceTo(to) * out, slack = (1 - taut) * .035 * long + .004 * long; a.copy(s);
      // what is not yet out, or already back, hangs slack and shivers
      for (let i = 1; i <= LINKS; i++) {
        const u = i / LINKS, bow = 4 * u * (1 - u); b.copy(s).lerp(to, u * out); b.y -= bow * slack; const wave = bow * (1 - taut) * .05 * Math.sin(u * 14 - tick * .9 + side * 2); d.copy(to).sub(s).normalize(); b.x += d.z * wave; b.z -= d.x * wave;
        d.copy(b).sub(a); const L = d.length(); if (L > 1e-4) this.links.setMatrixAt(this.n++, M.compose(o.copy(a).addScaledVector(d, .5), q.setFromUnitVectors(up, d.divideScalar(L)), S.set(1, L * 1.02, 1))); a.copy(b);
      }
      this.barbs.setMatrixAt(this.ends++, M.compose(a, q.setFromUnitVectors(up, d), S.set(1, 1, 1)));
    });
    for (const [m, n] of [[this.links, this.n], [this.barbs, this.ends]] as const) { m.count = n; m.instanceMatrix.needsUpdate = true; }
  }
  dispose() { for (const m of [this.links, this.barbs]) { m.geometry.dispose(); (m.material as T.Material).dispose(); m.dispose(); } }
}
