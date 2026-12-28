// Wings and legs torn off a flyer at the end of a fight in the air (sim/skyDuel.ts). The body is cut like a bear's (beastLimbs.ts). What came off hangs from the beak, the jaws or the claws
// that have it, goes where they go, and then falls. Where that is comes from how the winner was drawn at that tick, so any moment can be drawn from cold.
import * as T from 'three';
import { HZ } from '../../sim/tune.ts';
import { RIPS, SKY } from '../../sim/skyDuel.ts';
import { indexOf, type Recording } from '../recording.ts';
import { animalModel, type AnimalModel, type Body } from './beastRig.ts';
import { bake, capMesh, Cuts, endOf, fly, raw, Shed, type Loose } from './beastLimbs.ts';
import { dropped, floorUnder, maskOf, PARTS, type Loss } from './creatureLimbs.ts';
import { STUMPS, tossed, type Fate } from './gore.ts';
import { skyAt } from './skyDuel.ts';

const at = new T.Vector3(), to = new T.Vector3(), size = new T.Vector3(), now = new T.Matrix4(), ease = (x: number) => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };
type Held = Loose & { /** where the hold is when it comes away, turned back */ grip?: T.Matrix4; /** from the raw end to it */ reach: T.Vector3; by: number; name: 'mouth' | 'L' | 'R'; /** when it is let go, and how it lies in the air then */ go: number; let?: Loose };
/** A model as it is drawn at a tick. */
export type Cold = (slot: number, tick: number) => AnimalModel | undefined;

/** The joint that has hold of it, in the yard: a little ahead of the head, or between the toes. */
function hold(m: AnimalModel, name: Held['name'], out: T.Matrix4) {
  const bones = m.skeleton.bones, j = bones.findIndex(b => name === 'mouth' ? b.name === 'head' : [`toes_${name}`, `toe2${name}`, `pad${name}`].includes(b.name)); out.multiplyMatrices(m.matrix, bones[j].matrixWorld);
  if (name === 'mouth') { const inv = m.skeleton.boneInverses, up = bones.findIndex(b => b.name === 'neck2' || b.name === 'neck1' && !bones.some(o => o.name === 'neck2')); at.setFromMatrixPosition(inv[up]).sub(to.setFromMatrixPosition(inv[j])).setLength(.2); out.multiply(new T.Matrix4().makeTranslation(at.x, at.y, at.z)); }
  return out;
}
/** Square to the way it is long, the way it is least thick. */
function thinnest({ long, hull }: Loose) {
  const a = new T.Vector3(Math.abs(long.y) > .9 ? 1 : 0, Math.abs(long.y) > .9 ? 0 : 1, 0).cross(long).normalize(), b = a.clone().cross(long), best = new T.Vector3(); let least = Infinity;
  for (let i = 0; i < 24; i++) { at.copy(a).multiplyScalar(Math.cos(i * Math.PI / 24)).addScaledVector(b, Math.sin(i * Math.PI / 24)); const d = hull.map(v => v.dot(at)), wide = Math.max(...d) - Math.min(...d); if (wide < least) { least = wide; best.copy(at); } } return best;
}
/** The fate of somebody who lost a part to the blow that killed them. */
export type Gone = Fate & { off: Loss['off'] };
export class Ripped {
  private keys = new WeakMap<Body, WeakMap<Fate, object>>();
  private cuts = new Map<Body, Cuts>(); private shed = new Shed(); private kept = new WeakMap<Loose, Held>(); private parts: { skin: T.Mesh; end: T.Mesh }[] = []; private shown = 0; private group: T.Group;
  constructor(group: T.Group) { this.group = group; }
  begin() { for (let i = 0; i < this.shown; i++) this.parts[i].skin.visible = false; this.shown = 0; for (let i = 0; i < this.whole; i++) this.tops[i].mesh.visible = false; this.whole = 0; }
  private tops: { mesh: AnimalModel; cap: T.SkinnedMesh; base: Body }[] = []; private whole = 0;
  /** The body without what it has lost. */
  wear(base: Body, it: { mesh: AnimalModel; cap?: T.SkinnedMesh }, id: string, lost: readonly (Loss | Gone)[], tick: number) {
    if (it.cap) it.cap.visible = !!lost.length; if (!lost.length) { it.mesh.geometry = base.geometry; return; }
    let cuts = this.cuts.get(base); if (!cuts) this.cuts.set(base, cuts = new Cuts(base)); const cut = cuts.without(maskOf(lost)), cap = it.cap ??= capMesh(it.mesh); it.mesh.geometry = cut.body; cap.geometry = cut.cap; cap.material = raw.live; cap.visible = true;
    for (const l of lost) { const p = endOf(it.mesh, cut.ends[PARTS.indexOf(l.off)]!, at); STUMPS.set('wound' in l ? id + l.off : id /* of the dead there is one */, { x: p.x, y: p.y, z: p.z, tick }); }
  }
  /** A dwarf cut in half: his legs stay on the model he had, and the rest gets one of its own, to be put where it falls. */
  halved(base: Body, it: { mesh: AnimalModel; cap?: T.SkinnedMesh }): AnimalModel {
    let cuts = this.cuts.get(base); if (!cuts) this.cuts.set(base, cuts = new Cuts(base)); const { legs, top } = cuts.halves(), cap = it.cap ??= capMesh(it.mesh); it.mesh.geometry = legs.body; cap.geometry = legs.cap; cap.material = raw.live; cap.visible = true;
    let i = this.whole; while (i < this.tops.length && this.tops[i].base !== base) i++; if (i === this.tops.length) { const mesh = animalModel(base); mesh.castShadow = mesh.receiveShadow = true; mesh.boundingSphere = new T.Sphere(new T.Vector3(0, .8, 0), 5); (mesh.material as T.Material).dispose(); this.tops.push({ mesh, cap: capMesh(mesh), base }); this.group.add(mesh); }
    const t = this.tops[i]; this.tops[i] = this.tops[this.whole]; this.tops[this.whole++] = t; t.mesh.geometry = top.body; t.cap.geometry = top.cap; t.mesh.material = it.mesh.material; t.mesh.visible = true; return t.mesh;
  }
  /** What a killing blow took off a dwarf: nobody has hold of it, it flies the way of the blow. */
  flies(r: Recording, base: Body, slot: number, f: Gone, tick: number, cold: Cold) {
    let keys = this.keys.get(base), key = keys?.get(f); if (!keys) this.keys.set(base, keys = new WeakMap()); if (!key) keys.set(f, key = {}); // the detailed model has a piece of its own
    const q = this.shed.get(r, key, () => { const cuts = this.cuts.get(base)!, m = cold(slot, f.tick)!, part = PARTS.indexOf(f.off), end = endOf(m, cuts.piece(part).end, new T.Vector3()); (f as Gone & { start?: number[] }).start = [end.x, end.y, end.z]; return bake(cuts, part, m); });
    const { skin, end } = this.piece(q, base); skin.geometry = q.skin; end.geometry = q.cap; fly(f, tick, q, skin.position, skin.quaternion);
  }
  private piece(q: Loose, base: Body) {
    let p = this.parts[this.shown++]; if (!p) { const skin = new T.Mesh(q.skin, base.material), end = new T.Mesh(q.cap, raw.live); skin.castShadow = skin.receiveShadow = end.receiveShadow = true; skin.add(end); this.group.add(skin); this.parts.push(p = { skin, end }); }
    p.skin.visible = true; p.skin.material = base.material; return p;
  }
  /** What came off, from the body to where it lies. */
  loose(r: Recording, base: Body, slot: number, l: Loss, tick: number, cold: Cold) {
    let q: Held | undefined; const own = this.shed.get(r, l, () => this.take(r, base, slot, l, cold)); q = this.kept.get(own)!; if (!q) return;
    const p = this.piece(own, base), { position, quaternion } = p.skin;
    if (tick < q.go) { p.skin.geometry = q.skin; p.end.geometry = q.cap; this.carried(q, l, tick, cold, position, quaternion); return; }
    if (!q.let) {
      // It falls from there turned as it is then.
      this.carried(q, l, q.go, cold, position, quaternion); const turned = (g: T.BufferGeometry) => { const c = g.clone().applyQuaternion(quaternion); c.computeBoundingSphere(); return c; };
      q.let = { skin: turned(q.skin), cap: turned(q.cap), middle: position.clone(), long: q.long.clone().applyQuaternion(quaternion), hull: q.hull.map(v => v.clone().applyQuaternion(quaternion)) }; if (l.off.startsWith('arm')) q.let.thin = thinnest(q.let);
      const { x, y, z } = position, K = l.size!, under = floorUnder(r, q.go, x, z, y), floor = Number.isFinite(under) ? under : 0; l.drop = { ...l, tick: q.go, at: [x, floor, z, 0], up: Math.max(.1, y - floor) / K, from: undefined, burst: true /* let go of, not thrown up: it drops */, moats: r.scenario.moats?.length ? r.scenario.moats : undefined, cues: [] }; dropped(r, l.drop, q.go);
      const end = tossed(l.drop, q.go + 9999, l.drop.up! * K, K), on = q.go + Math.ceil(end.T * HZ - .5); l.cues.push(end.wet ? [on, 'splash', .7, .85] : [on, 'thud', .5, 1.05]); if (end.wet) l.wash = [[end.x, end.z, on, .7]];
    }
    p.skin.geometry = q.let.skin; p.end.geometry = q.let.cap; fly(l.drop!, tick, q.let, position, quaternion);
  }
  private carried(q: Held, l: Loss, tick: number, cold: Cold, p: T.Vector3, turn: T.Quaternion) {
    p.copy(q.middle).addScaledVector(q.reach, ease((tick - l.tick) / 10)); turn.identity(); const m = q.grip && cold(q.by, tick); if (!m) return;
    hold(m, q.name, now).multiply(q.grip!); p.applyMatrix4(now); now.decompose(at, turn, size);
  }
  private take(r: Recording, base: Body, slot: number, l: Loss, cold: Cold): Loose {
    const cuts = this.cuts.get(base)!, m = cold(slot, l.tick)!, part = PARTS.indexOf(l.off), q = bake(cuts, part, m), end = endOf(m, cuts.piece(part).end, new T.Vector3()), by = indexOf(r).slot.get(l.wound.by) ?? -1; l.start = [end.x, end.y, end.z];
    const sky = skyAt(indexOf(r), slot, l.tick), rip = sky && RIPS[sky.clip]?.find(c => c.part === l.off), h: Held = Object.assign(q, { reach: new T.Vector3(), by, name: rip?.by ?? 'mouth' as const, go: Math.round(l.tick + (rip ? (rip.go - rip.at) * 15 / SKY.rate : 0)) });
    const w = rip && by >= 0 ? cold(by, l.tick) : undefined; if (w) { h.grip = hold(w, h.name, new T.Matrix4()); h.reach.setFromMatrixPosition(h.grip).sub(end); h.grip.invert(); }
    this.kept.set(q, h); return q;
  }
  dispose() { for (const c of this.cuts.values()) c.dispose(); for (const { skin } of this.parts) this.group.remove(skin); for (const { mesh } of this.tops) this.group.remove(mesh); this.cuts.clear(); this.shed.clear(); }
}
