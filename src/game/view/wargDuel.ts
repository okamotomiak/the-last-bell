// A warg in a fight with a bear or a dog (sim/bearDuel.ts). Same model, look and light as every other warg, but on the finer skeleton of the animated one, whose clips it plays: joint by joint it goes over from how it is
// ordinarily drawn into the fight and back. What the bear tears off is cut like a bear's own limb (beastLimbs.ts). One that dies under the bear stays as the clip leaves it.
import * as T from 'three';
import { DUEL, fightOf, HOUND, PACK, placeOf } from '../../sim/bearDuel.ts';
import type { BodyMeta, Exchange } from '../../sim/tune.ts';
import type { Index, Recording } from '../recording.ts';
import { ActorBatch } from './actors.ts';
import { animalModel, type AnimalModel, type Body } from './beastRig.ts';
import { bake, capMesh, Cuts, endOf, fly, raw, Shed } from './beastLimbs.ts';
import { StainLayer } from './blood.ts';
import { bit, PARTS, tornOff } from './creatureLimbs.ts';
import { cues, doomed, flung, loadPack, rowOf, wargRows } from './duel.ts';
import { fateAt, STUMPS, type Fate } from './gore.ts';

const { smoothstep: s } = T.MathUtils, V = () => new T.Vector3(), Q = () => new T.Quaternion(), up = new T.Vector3(0, 1, 0);
const p = V(), q = Q(), size = V(), at = V(), m = new T.Matrix4(), rests = new T.Matrix4(), hidden = new T.Matrix4(), turn = Q(), a = Q(), b = Q();
/** How every joint is turned on its parent, the first of them in the yard, and where that is. */
interface Pose { at: T.Vector3; q: T.Quaternion[] }
const blank = (n: number): Pose => ({ at: V(), q: Array.from({ length: n }, Q) });
type Data = NonNullable<ReturnType<typeof wargRows>>;

/** Where one row of the clips has them, on the ground a cue names. */
function clip({ rows, wide }: Data, e: Exchange, tick: number, out: Pose) {
  const x = rowOf(e, tick), i = Math.floor(x), f = x - i, u = i * wide, v = Math.min(i + 1, rows.length / wide - 1) * wide, g = placeOf(e); turn.setFromAxisAngle(up, g.yaw - Math.PI / 2);
  out.at.set(...[0, 1, 2].map(c => rows[u + c] + (rows[v + c] - rows[u + c]) * f) as [number, number, number]).applyQuaternion(turn); out.at.x += g.x; out.at.z += g.z; out.at.y += e.pos[1];
  out.q.forEach((o, j) => { const c = 3 + j * 4; o.copy(a.fromArray(rows, u + c)); if (f) o.slerp(b.fromArray(rows, v + c), f); o.normalize(); if (!j) o.premultiply(turn); }); return out;
}
let met: Pose[] = [blank(0), blank(0)];
/** The warg of a fight at a tick, as the clips alone have it. */
function fought(d: Data, e: Exchange, was: Exchange | undefined, tick: number, out: Pose, old: Pose) {
  clip(d, e, tick, out); if (!was) return; const k = s((tick - e.tick) / DUEL.join, 0, 1); clip(d, was, tick, old); out.at.lerp(old.at, 1 - k);
  // What a joint is turned by from the one to the other as they meet fades away. Both go on turning, and halfway between the two of the moment would now and then change the way round.
  if (met[0].q.length !== out.q.length) met = [blank(out.q.length), blank(out.q.length)]; const [x, y] = met; clip(d, e, e.tick, x); clip(d, was, e.tick, y);
  out.q.forEach((o, j) => { a.copy(x.q[j]).invert().multiply(y.q[j]); o.multiply(b.identity().slerp(a, 1 - k)); });
}
/** Where all joints then are and how they are turned, in the yard. */
function spread({ parents, rest }: Data, pose: Pose, places: T.Vector3[], turns: T.Quaternion[]) {
  pose.q.forEach((o, j) => { const u = parents[j]; if (u < 0) { places[j].copy(pose.at); turns[j].copy(o); } else { turns[j].copy(turns[u]).multiply(o); places[j].copy(rest[j]).sub(rest[u]).applyQuaternion(turns[u]).add(places[u]); } });
}

type Item = { mesh: AnimalModel; cap: T.SkinnedMesh };
export class WargDuels {
  redraw?: () => void;
  private group: T.Group; private stamp: T.Vector4;
  private data?: Data; private asked = 0; private base?: Body; private cuts?: Cuts; private shed = new Shed(); private bind: T.Matrix4[] = [];
  /** The bone of the ordinary skeleton each joint goes with. */ private bone: number[] = [];
  private batches = new Map<number, ActorBatch>(); private items: Item[] = []; private used = 0; private still?: AnimalModel; private parts: { skin: T.Mesh; end: T.Mesh }[] = []; private shown = 0;
  private now = blank(0); private old = blank(0); private places: T.Vector3[] = []; private turns: T.Quaternion[] = [];
  constructor(group: T.Group, stamp: T.Vector4) { this.group = group; this.stamp = stamp; }
  begin() { for (const x of this.batches.values()) x.begin(); for (let i = 0; i < this.used; i++) this.items[i].mesh.visible = false; for (let i = 0; i < this.shown; i++) this.parts[i].skin.visible = false; this.used = this.shown = 0; }
  end() { for (const x of this.batches.values()) x.end(); }

  /** The same hide on the other bones. The clips and their skin are only fetched for a battle that has both a bear and wargs. */
  private made(from: ActorBatch, r: Recording): boolean {
    // A body may join later: whoever is there is looked at again when there are more.
    if (this.asked !== r.bodies.length) { this.asked = r.bodies.length; for (const [k, F] of [['bear', PACK], ['dog', HOUND]] as const) if (!wargRows(F) && r.bodies.some(x => x?.animal === k)) loadPack(F).then(() => this.redraw?.()); }
    if (this.base) return true; const d = this.data ??= wargRows(PACK) ?? wargRows(HOUND), g = from.mesh.geometry, ids = g.attributes._bones, by = g.attributes._blend; if (!d || !ids || d.skin.length !== ids.count * 8) return false;
    const N = ids.count, at = new Float32Array(N * 3), skinIndex = new T.BufferAttribute(new Uint8Array(N * 4), 4), skinWeight = new T.BufferAttribute(new Uint8Array(N * 4), 4, true), votes = d.joints.map(() => new Float32Array(16));
    for (let i = 0; i < N; i++) {
      for (let c = 0; c < 3; c++) at[i * 3 + c] = g.attributes.position.getComponent(i, c) * d.size;
      for (let k = 0; k < 4; k++) { const j = d.skin[k * N + i], w = d.skin[(4 + k) * N + i]; skinIndex.setComponent(i, k, j); skinWeight.array[i * 4 + k] = w; if (w) for (let c = 0; c < 4; c++) votes[j][ids.getComponent(i, c)] += w * by.getComponent(i, c); }
    }
    votes.forEach((v, j) => { const most = Math.max(...v); this.bone[j] = most ? v.indexOf(most) : this.bone[Math.max(0, d.parents[j])] ?? 0; });
    const body = new T.BufferGeometry(); for (const [name, x] of Object.entries({ position: new T.BufferAttribute(at, 3), normal: g.attributes.normal, uv: g.attributes.uv, skinIndex, skinWeight })) body.setAttribute(name, x); body.setIndex(g.index);
    const base = new T.Mesh(body, new T.MeshStandardMaterial({ map: from.hide, color: new T.Color().setScalar(1.25), roughness: .82, side: T.DoubleSide })) as unknown as Body;
    let muzzle = 0; for (let i = 0; i < N; i++) if (at[i * 3 + 2] > at[muzzle * 3 + 2]) muzzle = i; base.userData = { joints: d.joints, parents: d.parents, rest: d.rest.flatMap(v => v.toArray()), tips: [], support: [], muzzle };
    this.cuts = new Cuts(base); this.bind = d.rest.map(v => new T.Matrix4().makeTranslation(-v.x, -v.y, -v.z).multiply(rests.makeScale(d.size, d.size, d.size)));
    this.now = blank(d.joints.length); this.old = blank(d.joints.length); this.places = d.joints.map(V); this.turns = d.joints.map(Q); this.base = base; return true;
  }
  private batch(from: ActorBatch, mask: number) {
    let x = this.batches.get(mask); if (x) return x; const d = this.data!;
    this.batches.set(mask, x = ActorBatch.onto(from, 'warg', this.bind, this.base!.geometry.attributes.skinIndex, this.base!.geometry.attributes.skinWeight, mask ? this.cuts!.without(mask).body.index! : from.mesh.geometry.index!, d.joints.length)); x.stain = new StainLayer('actor', this.stamp); this.group.add(x.mesh); return x;
  }
  private pose(d: Data, e: Exchange, was: Exchange | undefined, tick: number, sink = 0) {
    fought(d, e, was, tick, this.now, this.old); spread(d, this.now, this.places, this.turns);
    // Halfway from one row or one beat to the next a paw or an elbow may come to be in the ground, though it is in neither. Then all of it rises.
    const low = Math.min(0, ...this.places.map(v => v.y - e.pos[1])) + sink; if (low) { this.now.at.y -= low; for (const v of this.places) v.y -= low; }
  }
  /** Right after a warg was drawn in the ordinary way: in its place, if it is in such a fight. sink: how far one long dead has gone into the ground. */
  draw(from: ActorBatch, body: BodyMeta, tick: number, r: Recording, idx: Index, gore: boolean, ghost: number, look: number, sink: number) {
    if (!from.n || !this.made(from, r)) return; const down = idx.down.get(body.id) ?? Infinity, dead = tick >= down, own = dead && doomed(idx, body.slot, down), { e, was, part } = cues(idx, body.slot, tick, own ? Infinity : down); if (!e?.beat?.warg) return; const d = wargRows(fightOf(e)); if (!d) return;
    const end = own ? Infinity : Math.min(part?.tick ?? Infinity, down), w = s((tick - e.start!) / DUEL.enter, 0, 1) * (tick > end ? 1 - s((tick - end) / DUEL.leave, 0, 1) : 1); if (w <= 0) return;
    const fate = own && gore ? fateAt(r, body.id, tick) : undefined, off = fate?.off && fate.tick <= tick ? fate : undefined, lost: Fate[] = [...tornOff(r, body.id, tick)]; if (off) lost.push(off); const mask = lost.reduce((x, l) => x | bit(l.off!), 0);
    this.pose(d, e, was, tick, sink);
    const bones = d.joints.map((_, j) => {
      const out = new T.Matrix4().compose(this.places[j], this.turns[j], size.setScalar(1)); if (w >= 1) return out;
      // Where the ordinary warg has this joint. What its limbs are stretched by goes away with it.
      from.joint(this.bone[j], m).multiply(rests.makeScale(1 / d.size, 1 / d.size, 1 / d.size)).multiply(rests.makeTranslation(d.rest[j].x, d.rest[j].y, d.rest[j].z)); m.decompose(p, q, size); const k = (size.x + size.y + size.z) / 3;
      rests.compose(p, q, size.setScalar(k)); const bent = m.elements.map((v, i) => (v - rests.elements[i]) * (1 - w)); out.compose(p.lerp(this.places[j], w), q.slerp(this.turns[j], w), size.setScalar(k + (1 - k) * w)); out.elements.forEach((v, i) => { out.elements[i] = v + bent[i]; }); return out;
    });
    from.shut(hidden.makeTranslation(this.places[0].x, this.places[0].y, this.places[0].z)); const x = this.batch(from, mask).start('warg', undefined, look); if (!x) return; bones.forEach((v, j) => x.set(j, v, j));
    if (!mask) return;
    let it = this.items[this.used++]; if (!it) { const mesh = animalModel(this.base!); mesh.geometry = new T.BufferGeometry(); this.items.push(it = { mesh, cap: capMesh(mesh) }); this.group.add(mesh); }
    const cut = this.cuts!.without(mask); it.mesh.visible = !ghost; it.cap.geometry = cut.cap; it.cap.material = gore ? raw.live : raw.plain; it.mesh.position.copy(this.places[0]); it.mesh.updateMatrix(); m.makeTranslation(-this.places[0].x, -this.places[0].y, -this.places[0].z); it.mesh.skeleton.bones.forEach((o, j) => o.matrixWorld.multiplyMatrices(m, bones[j]));
    if (ghost) return; for (const f of lost) { const stump = cut.ends[PARTS.indexOf(f.off as typeof PARTS[number])]; if (stump) { endOf(it.mesh, stump, at); STUMPS.set(f === off ? body.id : body.id + f.off, { x: at.x, y: at.y, z: at.z, tick }); } if (gore && !('old' in f && f.old) && f.at) this.loose(r, idx, body, f, tick, sink); }
  }
  /** What came off, from where it was on the body to where it lies. */
  private loose(r: Recording, idx: Index, body: BodyMeta, f: Fate, tick: number, sink: number) {
    const l = this.shed.get(r, f, () => {
      const mesh = this.still ??= animalModel(this.base!), t = f.tick - .01, { e, was } = cues(idx, body.slot, t), d = e?.beat?.warg && wargRows(fightOf(e)); if (d) this.pose(d, e!, was, t);
      mesh.skeleton.bones.forEach((o, j) => o.matrixWorld.compose(this.places[j], this.turns[j], size.setScalar(1))); const part = PARTS.indexOf(f.off as typeof PARTS[number]); flung(idx, body.slot, f, endOf(mesh, this.cuts!.piece(part).end, at), this.places[0]); 
      // A bent leg comes to lie on its flat side: square to its length, the way it is thinnest.
      const l = bake(this.cuts!, part, mesh); if (f.off !== 'head') { let least = Infinity; const x = V().crossVectors(l.long, Math.abs(l.long.y) < .9 ? up : p.set(1, 0, 0)).normalize(); for (let i = 0; i < 18; i++) { const n = x.clone().applyAxisAngle(l.long, i * Math.PI / 18), along = l.hull.map(v => v.dot(n)), wide = Math.max(...along) - Math.min(...along); if (wide < least) { least = wide; l.thin = n; } } } return l;
    });
    let part = this.parts[this.shown++]; if (!part) { const skin = new T.Mesh(l.skin, this.base!.material), end = new T.Mesh(l.cap, raw.live); skin.castShadow = skin.receiveShadow = end.receiveShadow = true; skin.add(end); this.group.add(skin); this.parts.push(part = { skin, end }); }
    part.skin.visible = true; part.skin.geometry = l.skin; part.end.geometry = l.cap; fly(f, tick, l, part.skin.position, part.skin.quaternion); part.skin.position.y -= sink;
  }
  dispose() {
    for (const x of this.batches.values()) { this.group.remove(x.mesh); x.dispose(); } for (const { mesh } of this.items) { this.group.remove(mesh); mesh.skeleton.dispose(); mesh.material.dispose(); } for (const { skin } of this.parts) this.group.remove(skin);
    this.still?.skeleton.dispose(); this.still?.material.dispose(); this.cuts?.dispose(); this.shed.clear(); this.base?.geometry.dispose(); this.base?.material.dispose(); this.batches.clear(); this.items.length = this.parts.length = 0; this.base = undefined;
  }
}

