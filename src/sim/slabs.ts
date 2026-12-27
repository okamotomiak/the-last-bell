// Masonry that has broken away from its wall and still holds together. It falls as one body, with every stone in it where it
// was laid, until it hits something hard enough to crack the mortar. Then it comes apart along the joints.
import type RAPIER from '@dimforge/rapier3d-compat';
import { add, hash, qa, qmul, qo, rot, sub, v } from './math.ts';
import type { Q4, V3 } from './model.ts';
import type { Mortar } from './mortar.ts';
import type { Body, RB, Simulation } from './sim.ts';

export interface Laid { key: number; b: Body; shape: RAPIER.ColliderDesc }
interface Part extends Laid { c: V3; q: Q4; col: RAPIER.Collider }
interface Slab { rb: RB; parts: Part[]; mortar: Mortar; seed: number; since: number; still: number; lv: V3; av: V3; com: V3 }

/** Fewer stones than this are not worth keeping together. */
const FEW = 5;
/** A stop this sudden, m/s in one tick, cracks some of the mortar, and one this sudden cracks all of it. */
const JOLT = [1.1, 5];
/** Ticks a slab may lie still before the last of its mortar goes, so that people can clear it stone by stone. */
const REST = 45;
/** Ticks after which it has been ground and wrenched enough to fall apart, wherever it hangs. */
const LASTS = 240;

export class Slabs {
  private S: Simulation;
  private list: Slab[] = [];
  constructor(S: Simulation) { this.S = S; }
  get any() { return this.list.length > 0; }

  /** Takes stones that came off together. Those that are still mortared to enough others stay with them. */
  take(stones: Laid[], mortar: Mortar, seed: number, lv: V3 = [0, 0, 0], av: V3 = [0, 0, 0], about: V3 = [0, 0, 0], since = this.S.tick) {
    const by = new Map(stones.map((o) => [o.key, o]));
    for (const keys of mortar.clumps([...by.keys()])) {
      const set = keys.map((k) => by.get(k)!);
      if (set.length >= FEW) this.make(set, mortar, seed, lv, av, about, since);
      else for (const o of set) this.free(o, lv, av, about);
    }
  }
  private free(o: Laid, lv: V3, av: V3, about: V3) {
    const rb = o.b.rb, R = this.S.R;
    if (o.b.gone) return;
    o.b.col.setEnabled(true); rb.setBodyType(R.RigidBodyType.Dynamic, true);
    rb.setLinvel(v(add(lv, cross(av, sub(this.S.pos(o.b), about)))), true); rb.setAngvel(v(av), true);
  }
  private make(set: Laid[], mortar: Mortar, seed: number, lv: V3, av: V3, about: V3, since: number) {
    const S = this.S, R = S.R, at = S.pos(set[0].b), rb = S.w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(...at));
    const parts = set.map((o): Part => {
      const c = sub(S.pos(o.b), at), q = S.rotation(o.b);
      const col = S.w.createCollider(o.shape.setTranslation(...c).setRotation(qo(q)).setDensity(2100).setFriction(S.grip(S.T.stoneFriction)), rb);
      col.setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS); col.setContactForceEventThreshold(250);
      S.lend(col, o.b); o.b.col.setEnabled(false); o.b.rb.setBodyType(R.RigidBodyType.KinematicVelocityBased, true);
      return { ...o, c, q, col };
    });
    const com = arr(rb.worldCom()); lv = add(lv, cross(av, sub(com, about)));
    rb.setLinvel(v(lv), true); rb.setAngvel(v(av), true);
    this.list.push({ rb, parts, mortar, seed, since, still: 0, lv, av, com });
  }
  /** Before the next tick: stones go where their slab has gone, and one that was jolted comes apart. */
  before() {
    const S = this.S, now = this.list; this.list = [];
    for (const s of now) {
      const lost = s.parts.filter((o) => o.b.gone);
      if (lost.length) { for (const o of lost) S.w.removeCollider(o.col, true); s.parts = s.parts.filter((o) => !o.b.gone); }
      const lv = arr(s.rb.linvel()), av = arr(s.rb.angvel()), com = arr(s.rb.worldCom()), at = arr(s.rb.translation()), turn = qa(s.rb.rotation());
      let jolt = 0, where = com;
      for (const o of s.parts) {
        const p = add(at, rot(turn, o.c)), r = sub(p, com), now = add(lv, cross(av, r)), was = add(s.lv, cross(s.av, r));
        o.b.rb.setTranslation(v(p), true); o.b.rb.setRotation(qo(qmul(turn, o.q)), true); o.b.rb.setLinvel(v(now), true); o.b.rb.setAngvel(v(av), true);
        const d = Math.hypot(now[0] - was[0], now[1] - was[1] + S.T.gravity / 60, now[2] - was[2]); if (d > jolt) { jolt = d; where = p; }
      }
      s.still = Math.hypot(...lv) < 0.25 && Math.hypot(...av) < 0.12 ? s.still + 1 : 0;
      const end = s.still > REST || S.tick - s.since > LASTS || s.parts.length < FEW;
      if (!end && jolt < JOLT[0]) { s.lv = lv; s.av = av; s.com = com; this.list.push(s); continue; }
      const force = Math.min(1, (jolt - JOLT[0]) / (JOLT[1] - JOLT[0])), size = 0.8 + 3.2 * force;
      if (!end) {
        const pos = new Map(s.parts.map((o) => [o.key, S.pos(o.b)]));
        s.mortar.part(s.parts.map((o) => o.key), (a, b) => {
          const p = pos.get(a)!, d = Math.hypot(p[0] - where[0], p[1] - where[1], p[2] - where[2]);
          return hash(a * 211 + b, s.seed + S.tick) < Math.max(0.9 * (1 - d / size), force * 0.75);
        });
      }
      const set = s.parts; for (const o of set) S.lend(o.col); S.w.removeRigidBody(s.rb);
      if (end) for (const o of set) this.free(o, lv, av, com);
      else this.take(set, s.mortar, s.seed, lv, av, com, s.since);
    }
  }
}
const arr = (p: { x: number; y: number; z: number }): V3 => [p.x, p.y, p.z];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
