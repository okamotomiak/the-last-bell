// Moats the player had dug, two metres square at a time. A section is deep water until raiders have
// thrown enough brushwood into it. Then it is a causeway, for good, unless somebody digs it out again.
import { MOAT, dugOf, inRect, label, naturalWater, trapCapacity, waterOf, type Dug, type Rect, type V3 } from './model.ts';
import { v } from './math.ts';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { Body, Simulation } from './sim.ts';
import type { Person } from './units.ts';

/** How thick the matted brushwood on top is, m. What lies at the bottom stays there. */
const CRUST = 0.3, LIP = 0.012;
/** Ticks from the moment a bundle leaves somebody's hands until it has gone under and counts. */
export const SINKS = 55;
/** Everything meets the ground beside water but a beast that wades: that goes down the bank and up again (WADER in dornak.ts). */
export const BANK = 0xffffffbf;
/** How near the edge people will go, m. */
const BRINK = 0.35;
interface Bed { b: Body; r: Dug; cap: RAPIER.Collider | null }

export class Moats {
  private sim: Simulation; private beds = new Map<string, Bed>(); private slabs: RAPIER.Collider[] = [];
  private thrown: { b: Body; to: string; at: number; by: string; load: number }[] = [];
  constructor(sim: Simulation) { this.sim = sim; }
  get any() { return this.beds.size > 0; }
  /** Bundles it takes to fill one section. */
  readonly holds = trapCapacity('moat');

  /** The ground, with a hole for every stretch of water. */
  ground(slabs: RAPIER.Collider[]) { this.slabs = slabs; }
  lay(b: Body) {
    const r = dugOf(this.sim.bp.pieces).find(d => d.id === b.id); if (!r) return;
    const bed: Bed = { b, r, cap: null }; this.beds.set(b.id, bed); this.look(b); if (b.aux >= 1) this.cover(bed);
  }
  lift(id: string) { const bed = this.beds.get(id); if (!bed) return; this.uncover(bed); this.beds.delete(id); this.sim.dig(); this.flow(); }
  /** One more was dug while everything is going on. */
  opened() { this.sim.dig(); this.flow(); }
  wear(id: string) { return this.beds.get(id)?.b.wear; }
  /** How much of it is filled up, 0 to 1, as it looks. */
  private look(b: Body) { b.aux = Math.min(1, b.wear * 2); b.hp = 1 - b.wear; }
  /** After somebody has dug at it. */
  level(b: Body) { this.look(b); const bed = this.beds.get(b.id); if (bed?.cap && b.aux < 1) { this.uncover(bed); this.flow(); } }
  /** The sections that still hold water. */
  wet(): Dug[] { return [...this.beds.values()].filter(k => !k.cap).map(k => k.r); }
  bed(id: string): Body | undefined { return this.beds.get(id)?.b; }
  rect(id: string): Dug | undefined { return this.beds.get(id)?.r; }
  at(x: number, z: number): Dug | undefined { return this.wet().find(r => inRect(r, x, z)); }
  /** Bundles it can still take, with those on their way through the air counted in. */
  room(id: string) {
    const b = this.bed(id); if (!b) return 0;
    const incoming = this.thrown.reduce((sum, t) => sum + (t.to === id ? t.load : 0), 0);
    return Math.max(0, Math.round((1 - b.aux) * this.holds) - incoming);
  }
  /** Nobody lets the crowd walk them over the edge: the speed they want, less whatever would take them in. */
  shy(x: number, z: number, vx: number, vz: number): [number, number] {
    const n = this.sim.nav, deep = (dx: number, dz: number) => { const c = n.cell(x + dx, z + dz); return c >= 0 && n.height[c] < -0.3; };
    if (deep(0, 0)) { // half over the edge: back onto dry ground, if there is any within reach
      for (const d of [BRINK, BRINK * 1.8]) for (const [a, b] of [[-1, 0], [1, 0], [0, 1], [0, -1], [-0.7, 0.7], [0.7, 0.7], [-0.7, -0.7], [0.7, -0.7]]) if (!deep(a * d, b * d)) return [a * 1.8, b * 1.8];
      return [vx, vz];
    }
    if (deep(BRINK * Math.sign(vx), 0)) vx = deep(BRINK / 2 * Math.sign(vx), 0) ? -0.5 * Math.sign(vx) : 0;
    if (deep(0, BRINK * Math.sign(vz))) vz = deep(0, BRINK / 2 * Math.sign(vz)) ? -0.5 * Math.sign(vz) : 0;
    return [vx, vz];
  }

  private cover(bed: Bed) {
    // a hand's breadth higher than the ground would be too much, but a finger's keeps wheels and runners off the bare edge of the ground beyond, where they would catch
    const { r } = bed, S = this.sim, at = (y: number, out: number) => [r.x0 - out, r.x1 + out].flatMap(x => [r.z0 - out, r.z1 + out].flatMap(z => [x, y, z]));
    const D = S.R.ColliderDesc.convexHull(new Float32Array([...at(LIP, 0), ...at(-0.03, 0.35), ...at(-CRUST, 0)]))!.setFriction(S.grip(0.8)).setCollisionGroups(BANK);
    bed.cap = S.earth(D);
  }
  private uncover(bed: Bed) { if (bed.cap) this.sim.w.removeCollider(bed.cap, true); bed.cap = null; }
  /** Tells everybody where the water is now. */
  flow() {
    const S = this.sim, wet = [...naturalWater(S.s), ...this.wet()]; S.s.moats = wet.length ? wet : undefined; S.nav.wet(wet, MOAT.depth);
  }
  /** Cuts the ground afresh. */
  recut(cut: (water: readonly Rect[]) => RAPIER.Collider[]) { const old = this.slabs; this.slabs = cut(waterOf(this.sim.s, this.sim.bp.pieces)); for (const c of old) this.sim.w.removeCollider(c, true); }

  // ---- filling ----
  /** So many bundles' worth go in. */
  fill(id: string, n: number, by: string) {
    const bed = this.beds.get(id), S = this.sim; if (!bed || bed.cap) return; const b = bed.b, had = Math.round(b.aux * this.holds), now = Math.min(this.holds, had + n), at: V3 = [b.home[0], 0, b.home[2]];
    b.wear = now / this.holds / 2; this.look(b); if (now < this.holds) return;
    this.cover(bed); this.flow(); S.refresh(); S.emit('breach', id, `${label(id)} has been filled up`, at, { other: by, inferred: 'Raiders and their engines can cross here' });
  }
  /** A bundle on its way through the air. */
  caught(b: Body, to: string, by: string, load = 1) { this.thrown.push({ b, to, at: this.sim.tick, by, load }); }
  /** The dead who walk in are as good as brushwood. */
  drowned(u: Person) { if (u.type !== 'zombie') return; const r = this.at(u.x, u.z); if (r) this.sim.later(() => this.fill(r.id, 1, u.id)); }
  before() {
    if (!this.thrown.length) return; const S = this.sim;
    for (const t of this.thrown) if (S.tick - t.at >= SINKS || t.b.gone) S.later(() => { S.remove(t.b); this.fill(t.to, t.load, t.by); });
    this.thrown = this.thrown.filter(t => S.tick - t.at < SINKS && !t.b.gone);
  }
}
/** The speed at which something thrown from a lands on b after so many seconds. */
export const lob = (a: V3, b: V3, secs: number, g: number) => v([(b[0] - a[0]) / secs, (b[1] - a[1]) / secs + g * secs / 2, (b[2] - a[2]) / secs]);
