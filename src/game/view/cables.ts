// The steel cables of the dwarven vanguards, from the winders on his hips to where they went into something. The recording says when they were fired and at what (the 'cable' event);
// where they are drawn follows from his bones and from where that something is by now.
import * as T from 'three';
import { HIT, REEL, REELS } from '../../sim/vanguard.ts';
import { hulk } from '../../sim/roster.ts';
import { SUNK, tornOff } from './creatureLimbs.ts';
import { embedded, fist, puncture, type Bites, type Hide } from './barbs.ts';
import { HAULS, SNAP, snapPoint } from './giantStrain.ts';
import { tensionAt } from './riding.ts';
import { tripLine } from './tripLine.ts';
import type { Drawn } from './bigFoes.ts';
import { alive, frameAt, indexOf, pose, POSE, since, type Recording } from '../recording.ts';
import { HZ, type BodyMeta, type SimEvent } from '../../sim/tune.ts';

const grip = new T.Vector3();
const LINKS = 10, MOST = 24, STEEL = 0x9a9ea3, THICK = .011;
/** The cables leave the winders this far along his aim. */
export const FIRES = HIT;
const BITES = .92;
/** The shot is recorded on a whole tick. The barbs sink in at full extension. */
export const BITE_AFTER = BITES * REELS.aim - Math.round(FIRES * REELS.aim);
const was = new Float32Array(POSE), now = new Float32Array(POSE), q = new T.Quaternion(), o = new T.Vector3(), up = new T.Vector3(0, 1, 0), a = new T.Vector3(), b = new T.Vector3(), d = new T.Vector3(), tip = new T.Vector3(), M = new T.Matrix4(), S = new T.Vector3();
const seg = (x: number, l: number, h: number) => { const u = Math.min(1, Math.max(0, (x - l) / (h - l))); return u * u * (3 - 2 * u); };

/** How much of the way to the hooks the cables reach: out as he fires, back in once the axes have landed or he stands somewhere. */
export function reach(code: number, p: number, leaves = false): number {
  if (leaves && code === REEL.smash) return 0; // a demolitionist stands on his own feet by then, and fires them again to get away
  if (code === REEL.aim) return seg(p, FIRES, BITES); if (code === REEL.fly || code === REEL.latch || code === REEL.cling) return 1;
  if (code === REEL.slide) return 1 - seg(p, .52, .9); // he hangs on to them for the next pull
  if (code === REEL.rail) return 1 - seg(p, 0, .24); // his axes hold him by then
  const after = code === REEL.smash ? (p - HIT) * REELS.smash : code === REEL.flip ? 10 + p * REELS.flip : code === REEL.alight ? p * REELS.alight : Infinity; return 1 - seg(after, 1, 16);
}
/** Which way out of its skin a cable on its face or an arm leads. */
const outwards = (e: SimEvent, out: T.Vector3) => e.snare === 'face' ? out.set(0, 0, 1) : out.set(e.snare === 'armL' ? 1 : -1, 0, 0);
/** Where the hooks are at a tick: they stay in whatever they went into, as it moves. False when none were fired. */
export function hooks(r: Recording, id: string, tick: number, left: T.Vector3, right: T.Vector3, shot?: SimEvent,
  onSkin?: (e: SimEvent, outward: T.Vector3) => Bites | undefined): boolean {
  const held = indexOf(r).tether(id, tick);
  let i = since(r.events, Math.floor(tick) + 1) - 1, retract = 0;
  for (; i >= 0; i--) {
    const event = r.events[i];
    if (event.tick < (held?.shot.tick ?? tick - 480)) return false;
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
  const spread = e.other ? .3 : .065;
  if (slot !== undefined && pose(r, slot, e.tick, frameAt(r, e.tick), was) && pose(r, slot, tick, frameAt(r, tick), now)) {
    o.sub(a.fromArray(was)).applyQuaternion(q.fromArray(was, 3).invert());
    const target = r.bodies[slot];
    if (hulk(target.type)) {
      const cheek = e.snare === 'face', arm = e.snare === 'armL' || e.snare === 'armR';
      const outward = cheek || arm ? outwards(e, d) : d.set(o.x, 0, o.z).normalize();
      const hits = onSkin?.(e, outward);
      if (hits) { left.copy(hits[0].at); right.copy(hits[1].at); return true; }
      // A recording also works before the painted model has loaded. Keep
      // both offsets in the original body frame, even when the giant turns.
      const leg = tornOff(r, target.id, tick).find(l => l.off.startsWith('leg'));
      const low = leg ? seg(tick - leg.tick, 0, SUNK) : 0;
      const height = 2 * (target.dims[0] + target.dims[1]);
      const taut = held ? seg(tick - held.tight, 0, 22) : 0;
      o.copy(outward).multiplyScalar((arm ? .22 + .15 * taut : .11) * height);
      o.y = height * (cheek ? .39 - .17 * taut : arm ? .12 : .19 - low * .495);
      o.z += height * (cheek ? .12 * taut : .03 + .1 * low);
      a.fromArray(now); q.fromArray(now, 3);
      for (const h of [left, right]) {
        const side = h === left ? 1 : -1;
        h.set(-outward.z * (cheek ? .036 : .065), cheek ? .006 : .021, outward.x * .065).multiplyScalar(side * height).add(o).applyQuaternion(q).add(a);
      }
      return true;
    }
    o.applyQuaternion(q.fromArray(now, 3)).add(a.fromArray(now));
  } else if (shot) return false;
  if (own === undefined || !pose(r, own, e.tick, frameAt(r, e.tick), was)) return false;
  // On a pole both barbs need to bite just below the rim. The shoulders of a giant are much wider.
  const lip = o.y > was[1] + .5;
  d.set(o.x - was[0], 0, o.z - was[2]).normalize().multiplyScalar(spread);
  left.set(o.x + d.z, o.y + (e.other ? .1 : lip ? -.035 : 0), o.z - d.x);
  right.set(o.x - d.z, o.y - (e.other ? .08 : lip ? .075 : 0), o.z + d.x);
  if (e.secondHook) { left.fromArray(e.pos); right.fromArray(e.secondHook); }
  if (e.castTicks) retract = Math.max(retract, 1 - seg(tick - e.tick, 0, e.castTicks));
  if (retract && pose(r, own, tick, frameAt(r, tick), now)) {
    left.lerp(a.fromArray(now), retract);
    right.lerp(a, retract);
  }
  return true;
}
/** A dark shank with a polished lip where it meets the cable. Local Y
 * comes out of the skin. Most of the fitting is below the surface. */
function ferrule() {
  const profile = [[.02, -.07], [.023, -.005], [.041, .001], [.041, .014], [.033, .019], [.024, .023], [.024, .043], [.028, .046], [.028, .053], [.011, .058]];
  const mesh = new T.LatheGeometry(profile.map(([x, y]) => new T.Vector2(x, y)), 10);
  const colors: number[] = [];
  for (let i = 0; i < mesh.attributes.position.count; i++) {
    const j = i % profile.length;
    new T.Color(j === 3 || j === 8 ? 0xc3b394 : j === 2 || j === 4 || j === 7 ? 0x796c56 : 0x403b37).toArray(colors, colors.length);
  }
  mesh.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  return mesh;
}

/** Every cable that is out, as short straight links, with a barbed hook at its end. */
export class Cables {
  private links: T.InstancedMesh; private barbs: T.InstancedMesh; private n = 0; private ends = 0; private left = new T.Vector3(); private right = new T.Vector3(); private group: T.Group;
  private sockets = new T.InstancedMesh(ferrule(), new T.MeshStandardMaterial({ vertexColors: true, metalness: .53, roughness: .36 }), MOST * 2);
  private wounds = new T.InstancedMesh(puncture(), new T.MeshStandardMaterial({
    vertexColors: true, roughness: .38, transparent: true, side: T.DoubleSide, depthWrite: false,
  }), MOST * 2);
  private meshes: T.InstancedMesh[];
  readonly hides = new Map<string, Hide>();
  readonly contacts = new Map<SimEvent, Bites>();
  constructor(group: T.Group) {
    this.group = group;
    const steel = () => new T.MeshStandardMaterial({ color: STEEL, metalness: .55, roughness: .42 }), barb = new T.ConeGeometry(.043, .2, 6); barb.translate(0, -.1, 0);
    this.links = new T.InstancedMesh(new T.CylinderGeometry(THICK, THICK, 1, 5, 1, true), steel(), MOST * 2 * (LINKS + 42)); this.barbs = new T.InstancedMesh(barb, steel(), MOST * 2);
    this.meshes = [this.links, this.barbs, this.sockets, this.wounds];
    for (const m of this.meshes) { m.frustumCulled = false; m.castShadow = m !== this.wounds; m.count = 0; }
  }
  begin() {
    this.n = this.ends = 0; this.hides.clear(); this.contacts.clear();
    for (const m of this.meshes) m.count = 0;
  }
  /** Where its fist has hold of a cable to its face, `grab` of the way from the straight line, or nothing. */
  private gripped(r: Recording, shot: SimEvent | undefined, tick: number, from: T.Vector3, to: T.Vector3, side: number): T.Vector3 | undefined {
    const hide = shot?.snare === 'face' && this.hides.get(shot.other!), grab = hide ? tensionAt(indexOf(r), shot.other!, tick)?.grab ?? 0 : 0;
    if (!hide || !grab || !fist(hide, grip)) return;
    grip.y += .03 * (side ? -1 : 1); d.subVectors(from, to); const u = Math.min(.6, Math.max(.05, tip.subVectors(grip, to).dot(d) / d.lengthSq()));
    return tip.copy(to).addScaledVector(d, u).lerp(grip, grab * grab);
  }
  private link(start: T.Vector3, end: T.Vector3, thickness: number) {
    d.subVectors(end, start);
    const length = d.length();
    if (length < 1e-4) return;
    this.links.setMatrixAt(this.n++, M.compose(o.copy(start).addScaledVector(d, .5),
      q.setFromUnitVectors(up, d.divideScalar(length)), S.set(thickness, length * 1.02, thickness)));
  }
  /** `from`: where the cable on each side leaves him. `held`: where the hooks are if he is on somebody's back. */
  draw(r: Recording, b0: BodyMeta, tick: number, code: number, p: number, from: readonly [T.Vector3, T.Vector3], held?: readonly [T.Vector3, T.Vector3], drawn?: Drawn) {
    this.snap(r, b0, tick, from);
    const out = reach(code, p, b0.type === 'demolitionist'); if (out < .02 || this.ends + 2 > MOST * 2) return; const lit = tick - Math.ceil(p * REELS.alight) - 2;
    if (code === REEL.alight && pose(r, b0.slot, lit, frameAt(r, lit), was) && Math.floor(was[8] + 1e-3) === REEL.flip) return; // they were in long before he came down
    let hits: Bites | undefined, age = -Infinity;
    const line = indexOf(r).tether(b0.id, tick), thickness = line ? 1.55 : 1;
    const coil = line && (line.shot.snare === 'loop' || line.shot.snare?.startsWith('leg')) ? tripLine(r, line, tick, drawn) : undefined;
    if (coil) {
      hits = coil.hits;
      this.left.copy(coil.turns[0].at(-1)!); this.right.copy(coil.turns[1].at(-1)!);
      age = tick - (line!.shot.tick + BITE_AFTER);
    } else if (held) { this.left.copy(held[0]); this.right.copy(held[1]); }
    else if (!hooks(r, b0.id, tick, this.left, this.right, undefined, (shot, outward) => {
      age = tick - (shot.tick + BITE_AFTER);
      const hide = this.hides.get(shot.other!);
      if (!hide) return;
      hits = embedded(hide, shot, outward);
      if (hits && age >= 0) this.contacts.set(shot, hits);
      return hits;
    })) return;
    if (!this.links.parent) this.group.add(...this.meshes);
    const sunk = held ? 1 : seg(out, .955, 1) * seg(age, 0, 2.5);
    const taut = code === REEL.aim ? seg(p, .9, 1) : code === REEL.fly || code === REEL.smash && p < HIT ? 1 : 0;
    from.forEach((s, side) => {
      const to = side ? this.right : this.left, hit = hits?.[side];
      if (hit && sunk) {
        const { at, normal } = hit;
        q.setFromUnitVectors(up, normal);
        this.sockets.setMatrixAt(this.sockets.count++, M.compose(at, q, S.set(.86, sunk, .86)));
        const path = coil?.turns[side];
        if (path && path.length > 1) {
          for (let j = 1; j < path.length; j++) this.link(path[j - 1], path[j], thickness);
        } else to.addScaledVector(normal, .052 * sunk);
      }
      // It takes the cable in its fist to haul on it: from there to its face it is a second stretch.
      const by = out === 1 && this.gripped(r, line?.shot, tick, s, to, side); if (by) { this.link(by, to, thickness); to.copy(by); }
      const long = s.distanceTo(to) * out, slack = (1 - taut) * .035 * long + .004 * long; a.copy(s);
      // what is not yet out, or already back, hangs slack and shivers
      for (let i = 1; i <= LINKS; i++) {
        const u = i / LINKS, bow = 4 * u * (1 - u); b.copy(s).lerp(to, u * out); b.y -= bow * slack; const wave = bow * (1 - taut) * .05 * Math.sin(u * 14 - tick * .9 + side * 2); d.copy(to).sub(s).normalize(); b.x += d.z * wave; b.z -= d.x * wave;
        this.link(a, b, thickness); a.copy(b);
      }
      // The bright head slides in point first. Only the socket and cable
      // remain outside while it is under tension.
      if (sunk < 1) this.barbs.setMatrixAt(this.barbs.count++, M.compose(a.addScaledVector(d, .25 * sunk),
        q.setFromUnitVectors(up, d), S.set(1, 1, 1)));
      this.ends++;
    });
    this.links.count = this.n;
    for (const m of this.meshes) if (m.count) m.instanceMatrix.needsUpdate = true;
  }
  /** A cable the giant tore loose whips back into the winder. It starts where it was in the skin. */
  private snap(r: Recording, b0: BodyMeta, tick: number, from: readonly [T.Vector3, T.Vector3]) {
    const line = indexOf(r).tethers.get(b0.id)?.findLast(l => l.shot.id === b0.id && l.end <= tick);
    // one that hauls him off his feet stays tight until he is on his way
    const age = line?.breakaway ? Math.max(0, tick - line.end - (line.breakaway === 'flung' ? HAULS : 0)) : SNAP;
    if (!line || age >= SNAP || this.ends + 2 > MOST * 2) return;
    const { shot, end } = line, hide = this.hides.get(shot.other!);
    const hits = hide && embedded(hide, shot, outwards(shot, tip));
    if (hits) { this.left.copy(hits[0].at); this.right.copy(hits[1].at); }
    else if (!hooks(r, b0.id, end - .01, this.left, this.right)) return;
    if (!this.links.parent) this.group.add(...this.meshes);
    from.forEach((hand, side) => {
      const hook = side ? this.right : this.left, by = age ? undefined : this.gripped(r, shot, tick, hand, hook, side); if (by) this.link(by, hook, 1.55);
      tip.copy(by ?? hook); a.copy(hand);
      for (let i = 1; i <= LINKS; i++) { snapPoint(b, hand, tip, age, i / LINKS, side ? -1 : 1); this.link(a, b, 1.55); if (i < LINKS) a.copy(b); }
      d.subVectors(b, a); if (d.lengthSq() < 1e-6) return;
      this.barbs.setMatrixAt(this.barbs.count++, M.compose(b, q.setFromUnitVectors(up, d.normalize()), S.set(1, 1, 1))); this.ends++;
    });
    this.links.count = this.n;
    for (const m of [this.links, this.barbs]) m.instanceMatrix.needsUpdate = true;
  }
  /** The marks stay with the skin when the hooks pull free. Reconstruct
   * them from the original shot, even on a seek past the release. */
  stains(r: Recording, tick: number) {
    if (!this.hides.size) return;
    const ix = indexOf(r), fired = tick - BITE_AFTER;
    for (let i = since(ix.barbs, fired + 1) - 1; i >= 0 && this.wounds.count < MOST * 2; i--) {
      const shot = ix.barbs[i], age = fired - shot.tick;
      if (age > 4 * HZ) break;
      const hide = this.hides.get(shot.other!);
      if (!hide?.gore || age < 0) continue;
      let bites = this.contacts.get(shot);
      if (!bites) {
        const hit = shot.tick + BITE_AFTER, dwarf = r.bodies[ix.slot.get(shot.id) ?? -1];
        if (!dwarf || !alive(dwarf, hit) || (ix.down.get(dwarf.id) ?? Infinity) <= hit) continue;
        hooks(r, shot.id, hit, this.left, this.right, shot, (e, outward) => bites = embedded(hide, e, outward));
      }
      if (!bites) continue;
      if (!this.wounds.parent) this.group.add(this.wounds);
      const size = (.037 + .029 * seg(age, 0, 9)) * (1 - seg(age, 3 * HZ, 4 * HZ));
      bites.forEach(({ at, normal }, side) => {
        // Point the runs down the slope of the triangle.
        a.crossVectors(up, normal).normalize();
        if (a.lengthSq() < .5) a.set(1, 0, 0);
        b.crossVectors(a, normal);
        q.setFromRotationMatrix(M.makeBasis(a, normal, b));
        const length = .7 + (side ? .56 : .89) * seg(age, 3, 42);
        this.wounds.setMatrixAt(this.wounds.count++, M.compose(at, q, S.set(size, 1, size * length)));
      });
    }
    if (this.wounds.count) this.wounds.instanceMatrix.needsUpdate = true;
  }
  dispose() { for (const m of this.meshes) { m.geometry.dispose(); (m.material as T.Material).dispose(); m.dispose(); } }
}
