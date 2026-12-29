// Ladders: carried, raised, climbed, pushed away. They never collide with people, and while held or standing they touch nothing at all.
import { isBlade, label, type Q4, type V3 } from './model.ts';
import { add, axisQ, clamp, dist, mul, qa, qmul, qo, rot, v, yawQ } from './math.ts';
import { CELL, STEP, type NavLink } from './nav.ts';
import { ANIM, HZ, LADDER } from './tune.ts';
import type { Blow, Body, Simulation } from './sim.ts';
import { able, type Person, type Units } from './units.ts';
import { PACE, type Plan } from './raiders.ts';

/** How far past the inner edge its middle is once it has been hauled in. */
const SLID = 0.45;
/** Laid flat on the wall it dips a little inwards. The two hang on that end and draw it down to DROOP by the time it is in. REST: how far past its landing, in hauls, before it is picked up. */
const TILT = -0.05, DROOP = -0.17, REST = 1.05;
/** Where each man's two hands are on it, from the end that comes in first: the one nearer the wall and the other. They stay there through
    the heaves, and run up the rail as it goes down past them. steep is the sine of how far it leans. */
export const grips = (steep: number): [number, number] => [0.62 + 0.88 * step(steep, 0.25, 0.8), 0.34 + 0.88 * step(steep, 0.3, 0.88)];
const step = (x: number, a: number, b: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Ticks their hands take to get to a ladder that leans inside, before anybody moves it. */
const GRAB = 6;
/** Where the two stand to take a ladder over a wall, from its inner edge: close by it, and how far the second steps back as it comes level. SIDE is to the side of it, so that each has the near rail in front of him. */
const NEAR = 0.3, FAR = 1.9, SIDE = 0.55, BEHIND = 0.15, TAKEUP = 2;
/** Ticks of one heave on a ladder hauled over a wall. The view leans the men back in time with it. */
export const TUG = 60, YANK = 0.5; /** the part of a heave that is the pull itself */
/** Ticks it stands with its foot on the ground before anybody lifts it again. */
const PLANT = 4;

/** Where a ladder can go: feet at foot, resting on a wall top h up and D away, or flat across water. th is its final angle from level. */
interface Spot { foot: V3; dx: number; dz: number; h: number; D: number; th: number; a: number; b: number; via: V3[]; cost: number; flat: boolean }
/** A ladder on its way over a wall beside one that stands there: leaned on it, drawn up and over by those who climb, let down inside. */
interface Haul {
  by: string; dx: number; dz: number; /** the outer and the inner edge it slides over, at its height */ out: V3; in: V3; /** ground inside, where they come down */ land: V3;
  /** how steeply it leans inside, and where its middle then is from the inner edge, along it */ ph: number; to: number;
  /** how it was carried up to the wall */ p: V3; q: Q4; stage: 'lean' | 'over' | 'take'; k: number; /** ticks it has stood planted inside */ stood?: number;
}
export interface Ladder {
  b: Body; id: string; state: 'held' | 'raising' | 'up' | 'tipping' | 'loose' | 'over'; men: string[]; spot: Spot | null; /** 0..1 while going up, then the angle while being tipped over */ k: number; /** 0..1 while being pushed off */ shoved: number; pushedAt: number;
  link: NavLink | null; looked: number; since: number; trail: V3[]; haul?: Haul; /** since when a standing ladder has led nowhere */ cut?: number; /** until when others get out of the way of one just taken over a wall */ off?: number;
}
/** The highest wall a ladder reaches. Against a castle that was built before the level they bring longer ones. */
export const TOP = 4.2, GREAT = 5.4, MOAT_MAX = 3.2, NOTHING = 0x00040000, WORLD = 0x0004fffe, RATE = 1.1;
/** How far beside a standing ladder another one is taken over the wall: room for a man between it and whoever comes down. */
const BESIDE = 1.2;
/** A ladder let go of because there was no place for it stays where it is this long. */
const AGAIN = 30 * HZ;
/** With a way in already open, a ladder has to save them this many cells of walking round. */
const ROUND = 2 / CELL;
/** How far from the hole they like to put it, in metres. */
const CLEAR = 2.8;
/** How long a standing ladder may be shut off before others stop waiting for it. Rubble and bodies often block one for a few seconds. */
const SHUT = 15 * HZ;

export class Ladders {
  sim: Simulation; us: Units; list: Ladder[] = []; private n = 0;
  constructor(sim: Simulation, us: Units) { this.sim = sim; this.us = us; }
  /** Whether a ladder leans here, or is going up. Nobody knocks down the wall under their own people. */
  on(p: V3) { return this.list.some(l => (l.state === 'up' || l.state === 'raising') && !!l.spot && !l.spot.flat && Math.hypot(l.spot.via[1][0] - p[0], l.spot.via[1][2] - p[2]) < 0.8); }
  of(u: Person) { return this.list.find(l => l.men.includes(u.id)); }
  /** Two who arrive together share one. */
  issue(u: Person) {
    const S = this.sim, l = this.list.find(l => l.state === 'held' && l.men.length === 1 && S.tick - l.since < 240); if (l) { l.men.push(u.id); return; }
    const b = S.make(`ladder-${++this.n}`, null, 'ladder', [LADDER.width, this.size(), LADDER.thick], [u.x, 1.25, u.z], this.lay(0, -1, 0), false, { mass: 24, type: 'ladder', side: 'raid', mode: 'kinematic' }); b.col.setCollisionGroups(NOTHING);
    this.list.push({ b, id: b.id, state: 'held', men: [u.id], spot: null, k: 0, shoved: 0, pushedAt: -99, link: null, looked: -999, since: S.tick, trail: [] });
  }
  /** They bring one that suits the walls they can see. */
  private get top() { return this.sim.s.fixed ? GREAT : TOP; }
  private size() { const S = this.sim, n = S.nav, W = this.us.war; if (S.s.moats?.length) return LADDER.length; let h = 1.5; for (let c = 0; c < n.n; c++) if (W.wall[c] === 0 && n.height[c] <= this.top) h = Math.max(h, n.height[c]); return Math.min(S.s.fixed ? 7 : LADDER.length, +(h * 1.1 + 1.1).toFixed(1)); }
  /** Orientation for a ladder leaning along (dx, dz), th up from level. */
  private lay(dx: number, dz: number, th: number): Q4 { return qmul(yawQ(Math.atan2(dx, dz)), axisQ([1, 0, 0], Math.PI / 2 - th)); }
  private pose(l: Ladder, th: number) {
    const s = l.spot!, L = l.b.dims[1] / 2, forward = Math.cos(th) * L - (s.flat ? 0 : 0.07);
    l.b.rb.setNextKinematicTranslation({
      x: s.foot[0] + s.dx * forward, y: s.foot[1] + Math.sin(th) * L + 0.05, z: s.foot[2] + s.dz * forward,
    });
    l.b.rb.setNextKinematicRotation(qo(this.lay(s.dx, s.dz, th)));
  }

  /** A parked engine can look like a short wall in the height map. Check
   * the whole climbing lane, including both rails and the far landing. */
  private overEngine(s: Spot) {
    const S = this.sim;
    if (s.flat || !S.engines.list.length) return false;
    const [x, y, z] = s.foot, end = s.via[3], length = Math.hypot(end[0] - x, end[2] - z);
    return !!S.w.intersectionWithShape(
      { x: (x + end[0]) / 2, y: y + s.h / 2, z: (z + end[2]) / 2 },
      qo(yawQ(Math.atan2(s.dx, s.dz))), new S.R.Cuboid(LADDER.width / 2, s.h / 2, length / 2),
      undefined, undefined, undefined, undefined, c => !c.isSensor() && S.bodyOf(c)?.kind === 'engine');
  }

  /** The walk ends at the first safe cell. The rails can extend well past it.
   * Check both ends and the full width, including the space needed to lower it. */
  private bridgeClear(l: Ladder, s: Spot, foot = s.foot) {
    const S = this.sim, [width, length] = l.b.dims;
    const p = { x: foot[0] + s.dx * length / 2, y: foot[1] + 0.92, z: foot[2] + s.dz * length / 2 };
    return !S.w.intersectionWithShape(p, qo(yawQ(Math.atan2(s.dx, s.dz))),
      new S.R.Cuboid(width / 2 + 0.03, 0.9, length / 2 + 0.03), undefined, undefined, undefined, l.b.rb,
      c => !c.isSensor() && !['unit', 'trap', 'bolt', 'ladder', 'boulder'].includes(S.bodyOf(c)?.kind ?? ''));
  }

  /** Centre the ladder first. If a palisade crowds one bank, slide the spare
   * length onto the other. Leave both landing cells on the ladder. */
  private fitBridge(l: Ladder, s: Spot) {
    const n = this.sim.nav, [x, y, z] = s.via[0], end = s.via[3];
    if (Math.abs(y - end[1]) > 0.1) return false;
    const spare = l.b.dims[1] - Math.hypot(x - end[0], z - end[2]);
    for (const back of [spare / 2, spare - 0.15, 0.15]) {
      const foot: V3 = [x - s.dx * back, y, z - s.dz * back];
      const c = n.cell(foot[0], foot[2]);
      if (c < 0 || n.blocked[1][c] || this.us.war.comp[c] !== this.us.war.comp[s.a] || Math.abs(n.height[c] - y) > 0.1) continue;
      if (!this.bridgeClear(l, s, foot)) continue;
      s.foot = foot;
      return true;
    }
    return false;
  }

  before() {
    const S = this.sim;
    for (const l of [...this.list]) {
      if (l.state === 'over') { this.haul(l); continue; }
      const men = l.men.map(i => this.us.find(i)!).filter(u => u && able(u) && u.state !== 'retreat'); if (l.state === 'held' || l.state === 'raising') { if (!men.length) { this.drop(l); continue; } if (men.length < l.men.length) { for (const i of l.men) { const o = this.us.find(i); if (o) { o.seat = null; o.pace = 0.95; } } l.men = men.map(u => u.id); } } // whoever is left leads now, and walks his own way
      const [u, w] = men;
      if (l.state === 'held') {
        if (!l.trail.length || Math.hypot(l.trail[0][0] - u.x, l.trail[0][2] - u.z) > 0.2) { l.trail.unshift([u.x, 0, u.z]); if (l.trail.length > 20) l.trail.pop(); }
        // just taken over a wall, they walk it to the next one under its weight
        const heavy = S.tick < (l.off ?? -1e9) + 4 * HZ; u.pace = w && !heavy ? 0.86 : 0.6; if (w) { w.pace = heavy ? 0.75 : 1.05; const q = this.heel(l) ?? l.trail.find(p => Math.hypot(p[0] - u.x, p[2] - u.z) > l.b.dims[1] * 0.45); w.seat = q && w.mem.job === 'ladder' && Math.hypot(q[0] - w.x, q[2] - w.z) < 1.15 ? q : null; } const at = this.carried(l, u, w ?? null, S.tick < (l.off ?? 0) ? 0.8 : 1.2); let { dx, dz } = at;
        if (w) { const d = Math.hypot(u.x - w.x, u.z - w.z); if (d > l.b.dims[1] * 0.8 && u.mem.job === 'ladder') this.us.root(u); }
        const cur = rot(S.rotation(l.b), [0, 1, 0]), k = 0.12; dx = cur[0] * (1 - k) + dx * k; dz = cur[2] * (1 - k) + dz * k; const m = Math.hypot(dx, dz) || 1, q = this.lay(dx / m, dz / m, 0); l.b.rb.setNextKinematicTranslation(v(at.p)); l.b.rb.setNextKinematicRotation({ x: q[0], y: q[1], z: q[2], w: q[3] });
      } else if (l.state === 'raising') {
        const s = l.spot!;
        if (s.flat ? !this.bridgeClear(l, s) : this.overEngine(s)) { this.drop(l); continue; }
        l.k += 1 / HZ / (men.length > 1 ? 2.5 : 4); const e = Math.min(1, l.k), k = e * e * (3 - 2 * e), from = s.flat ? 1.75 : Math.PI - 0.05; this.pose(l, from + (s.th - from) * k);
        // one just taken over a wall is walked up: the second man comes in beside the first, who holds the foot, and puts his hands to it
        // Both stand clear of the rails, one to each side: it swings up between them and not through them.
        const two = men[1], by = two && (two.x - s.foot[0]) * s.dz - (two.z - s.foot[2]) * s.dx < 0 ? -0.66 : 0.66;
        // Just over a wall, they walk up under it and in past its foot, where it is low enough for them until it rests.
        const over = S.tick < (l.off ?? -1e9) + 6 * HZ, in_ = over ? Math.min(1, 1.5 * k) : 0;
        // (there they turn in to it, so that both hands reach the near rail)
        men.forEach((o, i) => { const d = (i ? 1.6 - 1.85 * Math.min(1, 2 * k) : 0.1) - (i ? 0.45 : 0.8) * in_, side = (i ? by : -by) * (over && l.k > 1.2 && two && !i ? 1.75 : 1) /* it stands: he makes room for the first to climb */, ahead = over ? 0.35 - d : 3; o.face = [s.foot[0] + s.dx * ahead, 0, s.foot[2] + s.dz * ahead]; if (!s.flat && S.tick < (l.off ?? -1e9) + 6 * HZ) o.seat = [s.foot[0] - s.dx * d + s.dz * side, 0, s.foot[2] - s.dz * d - s.dx * side]; else this.us.root(o); });
        // their hands stay on it while it settles against the wall
        if (l.k >= (over ? (two ? 1.45 : 1.25) : 1)) this.stand(l, men);
      } else if (l.state === 'tipping') { // off the wall and past upright, after that it falls by itself
        l.shoved = Math.min(1.8, l.shoved + 2.6 / HZ); l.k += l.shoved / HZ; this.pose(l, l.k); if (l.k > 1.78) this.topple(l, -1);
      } else if (l.state === 'up') this.mind(l, S.tick);
    }
  }
  // ---- over one wall and on to the next ----
  /** Where a ladder that is already up leads out of this ground, but not yet to the bell. */
  private halfway(comp: number, me?: Ladder) { const W = this.us.war; return this.list.filter(o => o !== me && o.spot && !o.spot.flat && (o.state !== 'up' || o.link || this.sim.tick - o.cut! < SHUT) && W.comp[o.spot.a] === comp && !W.open[1][o.spot.b]); }
  /** Begins to take l over the wall next to o. */
  private start(l: Ladder, o: Ladder) {
    const S = this.sim, n = S.nav, s = o.spot!, L = l.b.dims[1], g = s.via[3], span = Math.hypot(g[0] - s.foot[0], g[2] - s.foot[2]); let best: Haul | null = null, bc = 1e9;
    for (const side of [1, -1]) {
      const x = s.foot[0] + s.dz * side * BESIDE, z = s.foot[2] - s.dx * side * BESIDE; let top = s.via[1][1] - 0.05, a = 0, b = 0, cost = Math.hypot(S.pos(l.b)[0] - x, S.pos(l.b)[2] - z) * 0.2; // not across whoever climbs
      for (let d = 0.12; d < span; d += 0.12) for (const e of [-0.25, 0, 0.25]) { const c = n.cell(x + s.dx * d + s.dz * e, z + s.dz * d - s.dx * e); if (c < 0) { cost += 9; continue; } if (n.height[c] > s.foot[1] + 1) { a ||= d; b = d; if (n.height[c] > top) { cost += n.height[c] - top; top = n.height[c]; } } else if (b && n.blocked[1][c] && d > b + 0.7) cost += 0.1; }
      if (!a) { a = s.D; b = s.D + 0.5; }
      for (const k of this.list) if (k !== l && k !== o && k.spot && Math.hypot(k.spot.foot[0] - x, k.spot.foot[2] - z) < 0.9) cost += 2;
      if (cost >= bc) continue; bc = cost; const y = top + 0.1, out: V3 = [x + s.dx * (a - 0.1), y, z + s.dz * (a - 0.1)], inn: V3 = [x + s.dx * (b + 0.1), y, z + s.dz * (b + 0.1)], down = Math.max(0.3, y - g[1]);
      const ph = Math.atan2(down, Math.max(0.5, down * 0.35));
      best = { by: o.id, dx: s.dx, dz: s.dz, out, in: inn, land: g, ph, to: down / Math.sin(ph) - L / 2, p: S.pos(l.b), q: S.rotation(l.b), stage: 'lean', k: 0 };
    }
    l.haul = best!; l.state = 'over'; l.since = S.tick; l.spot = null; for (const i of l.men) { const u = this.us.find(i); if (u) { u.pace = 0.95; u.seat = null; } }
  }
  /** Where it is, k of the way over. It lies across the wall, its weight on the stone and its end poking in where hands can reach, is
      heaved in, then let down by hand about the inner edge until its foot is on the ground at k = 1. */
  private lean(h: Haul, k: number) {
    const slide = clamp(k / 0.5, 0, 1), u = clamp(k / 0.5 - 1, 0, 1), tip = u * u * (1.7 - 0.7 * u) /* its foot comes down with some of its weight */, start = -0.8 * Math.hypot(h.in[0] - h.out[0], h.in[2] - h.out[2]);
    return { th: (TILT + (DROOP - TILT) * slide) * (1 - tip) - h.ph * tip, at: start + (SLID - start) * slide + (h.to - SLID) * tip };
  }
  private path(h: Haul, k: number): { p: V3; q: Q4 } {
    const { th, at } = this.lean(h, k), c = Math.cos(th) * at;
    // each of the three heaves lifts it a little off the coping and lets it drop back
    const jolt = k < 0.5 ? 0.03 * Math.abs(Math.sin(6 * Math.PI * k)) : 0;
    return { p: [h.in[0] + h.dx * c, h.in[1] + Math.sin(th) * at + jolt, h.in[2] + h.dz * c], q: this.lay(h.dx, h.dz, th) };
  }
  private put(l: Ladder, p: V3, q: Q4) { l.b.rb.setNextKinematicTranslation(v(p)); l.b.rb.setNextKinematicRotation(qo(q)); }
  private between(l: Ladder, a: { p: V3; q: Q4 }, b: { p: V3; q: Q4 }, k: number, e = k * k * (3 - 2 * k)) {
    const s = a.q.reduce((n, x, i) => n + x * b.q[i], 0) < 0 ? -1 : 1, q = a.q.map((x, i) => x * (1 - e) + b.q[i] * s * e) as Q4, m = Math.hypot(...q) || 1;
    this.put(l, add(mul(a.p, 1 - e), mul(b.p, e)), q.map(x => x / m) as Q4);
  }
  /** How a man with a ladder looks. Set on every tick: the pose is cleared on every tick, and he only thinks on every sixth. */
  hold(u: Person) {
    const l = this.of(u); if (!l || (l.state !== 'held' && l.state !== 'raising' && l.state !== 'over')) return;
    const h = l.haul; if (!h || h.stage === 'lean') { u.pose = ANIM.carry; return; }
    // over the wall: at their places they are ready for it. Their hands are drawn on it only once it is within reach.
    if (u.climb || (h.stage === 'over' && Math.hypot(u.vx, u.vz) > 0.3 && !(u.seat && Math.hypot(u.x - u.seat[0], u.z - u.seat[2]) < 0.3) /* stepping back with it, he has it */) || (u.x - h.in[0]) * h.dx + (u.z - h.in[2]) * h.dz <= 0) return;
    // turned square across at the ladder, both hands on the near rail, from the first pull until it is level between them
    const k = (u.x - h.in[0]) * h.dx + (u.z - h.in[2]) * h.dz; const to = h.stage === 'over' ? k - 0.6 : k; // hauling, half turned to the wall: they sit back against it
    u.face = [h.in[0] + h.dx * to, h.in[1], h.in[2] + h.dz * to]; u.pose = ANIM.carry;
  }
  /** Where the one in front stands outside to lay it on the wall. */
  private foot(h: Haul): V3 { return [h.out[0] - h.dx * 1.2, 0, h.out[2] - h.dz * 1.2]; }
  // They stand wide of the rails: the wall top is below their heads.
  /** Where each of the two stands inside: one to each side of where it comes down. As it is lowered level the second steps back under its far end. */
  private stance(h: Haul, i: number, L: number): V3 {
    // Up to the last pull and all the way down they stand a little behind their hands: backwards as it comes in, and in again as its foot goes down.
    const lat = (i ? -1 : 1) * SIDE; let d = i && h.stage === 'take' ? NEAR + (FAR - NEAR) * Math.min(1, h.k) : NEAR;
    if (h.stage === 'over') { const { th, at } = this.lean(h, Math.min(1, h.k)), g = grips(-Math.sin(th)); d = Math.max(NEAR, (at + L / 2 - (g[0] + g[1]) / 2) * Math.cos(th) + BEHIND); }
    return [h.in[0] + h.dx * d + h.dz * lat, 0, h.in[2] + h.dz * d - h.dx * lat]; }
  /** Anyone else who is inside where a ladder is being brought down gets out from under it, along the wall. */
  aside(u: Person): boolean {
    for (const l of this.list) {
      if ((l.state === 'held' || l.state === 'raising') && this.sim.tick < (l.off ?? 0) && !l.men.includes(u.id) && this.under(l, u)) return true;
      const h = l.haul; if (!h || h.stage === 'lean' || l.men.includes(u.id)) continue;
      const rx = u.x - h.in[0], rz = u.z - h.in[2], d = rx * h.dx + rz * h.dz, side = rx * h.dz - rz * h.dx;
      if (d < 0 || d > 3.2 || Math.abs(side) > 2 || this.us.feet(u) > h.in[1] - 0.4) continue;
      const k = side < 0 ? -1.8 : 2.2;
      this.us.war.job(u, 'aside', 'seek', 'Making room for the ladder'); u.face = null; this.us.go(u, { x: h.in[0] + h.dx * 2.3 + h.dz * k, z: h.in[2] + h.dz * 2.3 - h.dx * k, r: 0.3, why: 'Making room' }, {}); return true;
    }
    return false;
  }
  /** Somebody standing where a ladder just taken up is being carried off steps out to the side. */
  private under(l: Ladder, u: Person): boolean {
    const s = l.state === 'raising' ? l.spot : null, p: V3 = s ? [s.foot[0] - s.dx, 1.3, s.foot[2] - s.dz] : this.sim.pos(l.b), a = s ? [s.dx, 0, s.dz] : rot(this.sim.rotation(l.b), [0, 1, 0]), m = Math.hypot(a[0], a[2]) || 1, x = a[0] / m, z = a[2] / m, rx = u.x - p[0], rz = u.z - p[2], t = rx * x + rz * z, side = rx * z - rz * x, k = side < 0 ? -1.8 : 1.8;
    if (Math.abs(t) > l.b.dims[1] / 2 + 0.6 || Math.abs(side) > 1.3 || Math.abs(this.us.feet(u) - (p[1] - 1.3)) > 1) return false;
    this.us.war.job(u, 'aside', 'seek', 'Making room for the ladder'); u.face = null; this.us.go(u, { x: u.x + z * (k - side), z: u.z - x * (k - side), r: 0.3, why: 'Making room' }, {}); return true;
  }
  private haul(l: Ladder) {
    const S = this.sim, W = this.us.war, h = l.haul!, way = this.list.find(o => o.id === h.by && o.link);
    const men = l.men.map(i => this.us.find(i)).filter((u): u is Person => !!u && !u.b.gone && u.hp > 0 && u.state !== 'down' && u.state !== 'retreat');
    const inside = (u: Person) => !u.climb && able(u) && (u.x - h.in[0]) * h.dx + (u.z - h.in[2]) * h.dz > 0 && this.us.feet(u) < h.in[1] - 0.4;
    l.men = men.map(u => u.id); const over = men.filter(inside);
    // it moves only with hands on it: both at their places, or the one for whom no other can come
    men.forEach((u, i) => { const q = this.stance(h, i, l.b.dims[1]); u.seat = h.stage !== 'lean' && u.mem.job === 'ladder' && inside(u) && Math.hypot(u.x - q[0], u.z - q[2]) < 1.15 ? q : null; });
    const late = S.tick - l.since > 20 * HZ, ready = over.filter(u => late || (u.seat && Math.hypot(u.x - u.seat[0], u.z - u.seat[2]) < 0.3));
    const coming = men.filter(u => u.climb || inside(u) || (way && W.at(u) === W.comp[way.link!.a])), pull = ready.length > 0 && (late || ready.length >= coming.length);
    if (!men.length || S.tick - l.since > 40 * HZ) return this.drop(l);
    if (h.stage === 'lean') {
      if (!way) { l.state = 'held'; l.haul = undefined; l.trail = []; l.since = S.tick; return; }
      // they bring it up on their shoulders, and only then lay it on the wall
      const [u, w] = men, at = this.foot(h), there = Math.hypot(u.x - at[0], u.z - at[2]) < 0.7 || S.tick - l.since > 5 * HZ;
      if (!h.k && !there) { const c = this.carried(l, u, w ?? null), p = S.pos(l.b), far = dist(p, c.p), e = far < 0.01 ? 1 : Math.min(0.1, 0.05 / far); this.between(l, { p, q: S.rotation(l.b) }, { p: c.p, q: this.lay(c.dx, c.dz, 0) }, 0, e); h.p = S.pos(l.b); h.q = S.rotation(l.b); return; }
      h.k = Math.min(1, h.k + 1 / (1.6 * HZ)); this.between(l, h, this.path(h, 0), h.k); for (const o of men) if (!o.climb) { this.us.root(o); o.face = [h.out[0], 0, h.out[2]]; }
      if (h.k >= 1) { h.stage = 'over'; h.k = 0; } return;
    }
    if (h.stage === 'over') {
      // hauled in by three heaves with a breath between them, then let down. The first starts with the beat: the view leans them by it.
      const beat = (S.tick % TUG) / TUG, step = h.k >= 0.5 ? (h.k < 1 ? 1 : 2.5) / (5 * HZ) : beat < YANK ? (Math.PI / (12 * YANK * TUG)) * Math.sin((Math.PI * beat) / YANK) : 0;
      if (pull) { if (h.k || S.tick % TUG === 1) h.k = Math.min(REST, h.k < 0.5 ? Math.min(0.5 + 1e-9, h.k + step) : h.k + step); } else if (!way && !men.some(u => u.climb)) { if (h.k > 0) return this.drop(l); l.state = 'held'; l.haul = undefined; l.trail = []; l.since = S.tick; return; }
      const a = this.path(h, h.k); this.put(l, a.p, a.q);
      // once it is down inside it stands planted, and then whoever is there picks it up. The other one is waited for while he can still come.
      if (h.k >= REST) h.stood = (h.stood ?? 0) + 1;
      if (h.k >= REST && h.stood! >= PLANT && ready.length) { l.men = over.map(u => u.id); h.stage = 'take'; h.k = 0; l.since = S.tick; }
      return;
    }
    const [u, w] = over; if (!u) return this.drop(l); l.men = over.map(o => o.id);
    let done: boolean;
    if (w) {
      // Both have the rails. The second steps back from the wall with it, and only as far as he has got does it come down:
      // the foot swings up to him and the top slides over the wall, until it lies level between them.
      this.us.root(u); w.pace = 0.4;
      const L = l.b.dims[1], far = (w.x - h.in[0]) * h.dx + (w.z - h.in[2]) * h.dz, was = Math.min(1, h.k);
      const p = was + clamp((far - NEAR) / (FAR - NEAR) + 0.15 - was, 0, S.tick - l.since < GRAB ? 0 : 1 / (TAKEUP * HZ)), e = p * p * (3 - 2 * p), th = h.ph * (1 - e);
      const d0 = Math.cos(h.ph) * h.to, y0 = h.in[1] - Math.sin(h.ph) * h.to;
      const d = d0 + ((NEAR + FAR) / 2 + 0.15 - d0) * e, y = y0 + (h.in[1] - 0.05 - y0) * e;
      this.put(l, [h.in[0] + h.dx * d, y, h.in[2] + h.dz * d], this.lay(h.dx, h.dz, -th));
      // level, a moment to settle it, and off they go
      h.k = p < 1 ? p : h.k + 1 / HZ;
      done = h.k >= 1.1 || S.tick - l.since > 8 * HZ;
    } else {
      this.us.root(u);
      const c = this.carried(l, u, null), p = S.pos(l.b), far = dist(p, c.p); this.between(l, { p, q: S.rotation(l.b) }, { p: c.p, q: this.lay(c.dx, c.dz, 0) }, 0, far < 0.01 ? 1 : Math.min(0.05, 0.035 / far)); h.k += 1 / HZ;
      done = (h.k >= 1.2 && far < 0.12) || h.k > 3.5;
    }
    if (done) {
      if (w) w.pace = 0.95;
      for (const o of over) o.seat = null; l.state = 'held'; l.haul = undefined; l.looked = -999; l.since = S.tick; l.off = S.tick + 4 * HZ;
      // whoever is nearer to where it goes leads, and the other follows from the first step
      const to = this.halfway(W.at(u), l)[0]?.spot!.foot ?? S.s.bell, near = (o: Person) => Math.hypot(o.x - to[0], o.z - to[2]), pair = w && near(w) < near(u) ? [w, u] : over;
      l.men = pair.map(o => o.id);
      // the trail runs from the one to the other, so that the second sets off with the first and not once he is out of reach
      const [a, b] = pair; l.trail = b ? Array.from({ length: 9 }, (_, i) => [a.x + ((b.x - a.x) * i) / 8, 0, a.z + ((b.z - a.z) * i) / 8] as V3) : [[a.x, 0, a.z]];
    }
  }
  /** Where a ladder lies on the shoulders of one or two. */
  private carried(l: Ladder, u: Person, w: Person | null, apart = 1.2): { p: V3; dx: number; dz: number } {
    let dx = Math.sin(u.yaw), dz = Math.cos(u.yaw), x = u.x, z = u.z;
    if (w) { const d = Math.hypot(u.x - w.x, u.z - w.z); if (d > apart && d < 4.4) { dx = (u.x - w.x) / d; dz = (u.z - w.z) / d; x = (u.x + w.x) / 2; z = (u.z + w.z) / 2; } }
    return { p: [x, this.sim.floor(x, z) < -0.2 ? 1.3 : Math.max(0, u.y - 0.87) + 1.3, z], dx, dz };
  }
  private stand(l: Ladder, men: Person[]) {
    const S = this.sim, s = l.spot!; l.state = 'up'; l.since = S.tick; l.shoved = 0;
    this.join(l); l.men = []; for (const u of men) { u.mem.job = ''; u.mem.raised = l.id; u.pace = 0.95; u.seat = null; }
    if (men[1] && S.tick < (l.off ?? -1e9) + 7 * HZ) this.us.root(men[0], 100); // he stays clear until the other is on it
    S.emit('ladder-up', l.id, s.flat ? `${label(l.id)} was laid across the water` : `${label(l.id)} went up against the wall`, s.via[1], { other: men[0]?.id, crossing: s.flat });
  }
  private join(l: Ladder) { const s = l.spot!; let len = 0; for (let i = 1; i < s.via.length; i++) len += dist(s.via[i - 1], s.via[i]); l.link = { id: l.id, a: s.a, b: s.b, cost: (len / RATE / PACE) * 0.6 + 6, via: s.via, rate: RATE, crossing: s.flat }; this.sim.nav.links.push(l.link); }
  private unlink(l: Ladder) { if (l.link) { const i = this.sim.nav.links.indexOf(l.link); if (i >= 0) this.sim.nav.links.splice(i, 1); l.link = null; } }
  /** A standing ladder needs its wall, its landing and no stone coming through it. */
  private mind(l: Ladder, t: number) {
    const S = this.sim, n = S.nav, s = l.spot!, top = s.via[1]; if (t - l.pushedAt > 20) l.shoved = Math.max(0, l.shoved - 0.01);
    for (const b of S.bodies) if (b.kind === 'boulder' && !b.gone) { const p = S.pos(b), q = b.rb.linvel(); if (Math.hypot(q.x, q.y, q.z) < 3) continue; const a = S.pos(l.b), ax = rot(S.rotation(l.b), [0, 1, 0]), k = Math.max(-l.b.dims[1] / 2, Math.min(l.b.dims[1] / 2, (p[0] - a[0]) * ax[0] + (p[1] - a[1]) * ax[1] + (p[2] - a[2]) * ax[2])); if (dist(p, add(a, mul(ax, k))) < b.dims[0] + 0.25) return this.smash(l, `Struck by ${label(b.id)}`, b.id); }
    if (t % 12) return;
    if (s.flat && !this.bridgeClear(l, s)) return this.fall(l, 'The crossing was blocked', null, 1);
    if (this.overEngine(s)) return this.fall(l, 'A siege engine blocked the ladder', null, 1);
    if (!s.flat) { const hx = s.foot[0] + s.dx * (s.D + 0.12), hz = s.foot[2] + s.dz * (s.D + 0.12); let h = -9; for (let i = -1; i <= 1; i++) for (let k = 0; k < 2; k++) { const c = n.cell(hx + s.dz * i * CELL + s.dx * k * 0.2, hz - s.dx * i * CELL + s.dz * k * 0.2); if (c >= 0) h = Math.max(h, n.height[c]); } if (h < top[1] - 0.4) return this.fall(l, 'The wall under it went', null, 1); }
    // a post that gives a finger's breadth under somebody's weight closes the spot right behind it: they come down a step further in, and nobody is dropped for that
    if (!s.flat && n.blocked[1][s.b]) for (const d of [CELL, 2 * CELL]) { const y = s.via[3][1], c = n.cell(n.x(s.b) + s.dx * d, n.z(s.b) + s.dz * d); if (c < 0 || Math.abs(n.height[c] - y) >= STEP) break; if (n.blocked[1][c]) continue; s.b = c; s.via = [s.via[0], s.via[1], s.via[2], [n.x(c), n.height[c], n.z(c)]]; if (l.link) { this.unlink(l); this.join(l); } break; }
    const ok = !n.blocked[1][s.b] && Math.abs(n.height[s.b] - s.via[s.via.length - 1][1]) < STEP && !n.blocked[1][s.a]; if (!ok) { this.unlink(l); l.cut ||= t; } else { l.cut = 0; if (!l.link) this.join(l); }
  }
  /** Dropped or thrown down a while ago, and nobody has it. */
  loose(b: Body, ticks: number) { const l = this.list.find(l => l.b === b); return !l || (l.state === 'loose' && this.sim.tick - l.since > ticks) || (l.state === 'up' && this.sim.tick - l.since > ticks * 3 && !this.us.list.some(u => u.side === 'raid' && able(u) && u.state !== 'retreat')); }
  scrap(b: Body) { const l = this.list.find(l => l.b === b); if (l) { this.unlink(l); this.list = this.list.filter(x => x !== l); } if (!b.gone) this.sim.discard(b); }
  /** Lets go. It falls as a loose thing that still passes through people. */
  private free(l: Ladder) { this.unlink(l); for (const i of l.men) { const u = this.us.find(i); if (u) { u.pace = 0.95; u.seat = null; } } l.state = 'loose'; l.since = this.sim.tick; l.spot = null; l.haul = undefined; l.men = []; l.b.rb.setBodyType(this.sim.R.RigidBodyType.Dynamic, true); l.b.col.setCollisionGroups(WORLD); }
  drop(l: Ladder) { const u = l.men.map(i => this.us.find(i)).find(u => u); this.free(l); if (u) this.sim.emit('ladder-down', l.id, `${label(l.id)} was dropped`, this.sim.pos(l.b), { other: u.id }); }
  /** Starts it falling: away from the wall when pushed, with the wall when dir is 1. Whoever is on it comes off. */
  private fall(l: Ladder, why: string, by: string | null, dir: number) {
    this.unlink(l); this.sim.emit('ladder-down', l.id, `${label(l.id)} came down`, this.sim.pos(l.b), { other: by ?? undefined, inferred: why });
    if (dir > 0) return this.topple(l, dir); l.k = l.state === 'up' ? l.spot!.th : 1.5; l.state = 'tipping'; l.shoved = 0.5; for (const i of l.men) { const u = this.us.find(i); if (u) u.seat = null; } l.men = [];
  }
  private topple(l: Ladder, dir: number) {
    const s = l.spot!, x = rot(yawQ(Math.atan2(s.dx, s.dz)), [1, 0, 0]); this.free(l); l.b.rb.setAngvel(v(mul(x, dir * 1.6)), true); if (dir < 0) l.b.rb.setLinvel({ x: -s.dx * 1.5, y: 0, z: -s.dz * 1.5 }, true);
    l.b.wear += 0.3; if (l.b.wear >= 1) this.sim.later(() => this.smash(l, 'Fell once too often', null));
  }
  /** A defender pushes at it for one tick. Climbers make it heavier. */
  shove(l: Ladder, by: string) { if (l.state !== 'up' && l.state !== 'raising') return; l.pushedAt = this.sim.tick; l.shoved += 1 / HZ / (1 + 0.5 * this.us.list.filter(u => u.climb?.link.id === l.id).length); if (l.shoved >= 1) this.fall(l, `Pushed off by ${label(by)}`, by, -1); }
  /** Where a defender has to reach to push it. */
  head(l: Ladder): V3 | null { return l.spot && !l.spot.flat && (l.state === 'up' || (l.state === 'raising' && l.k > 0.75)) ? l.spot.via[1] : null; }
  struck(b: Body, f: Blow) { const l = this.list.find(l => l.b === b); if (l && f.J > 260 && f.by !== 'ground') this.sim.later(() => this.smash(l, `Struck by ${label(f.by)}`, f.by)); }
  /** Fire eats at it. amount 1 is the whole ladder. */
  burn(b: Body, amount = 1) { const l = this.list.find(l => l.b === b); if (!l || b.gone) return; b.wear = Math.min(1, b.wear + amount); if (b.wear >= 1) this.smash(l, 'Burnt through', 'fire'); }
  private smash(l: Ladder, why: string, by: string | null) {
    const S = this.sim, b = l.b; if (b.gone) return; this.unlink(l); this.list.splice(this.list.indexOf(l), 1); const p = S.pos(b), q = S.rotation(b), fire = b.fire, go = () => { if (b.gone) return; S.remove(b); for (const k of [-1, 1]) { const h = S.make(b.id + (k < 0 ? 'a' : 'b'), b.id, 'ladder', [b.dims[0], b.dims[1] / 2, b.dims[2]], add(p, rot(q, [0, (k * b.dims[1]) / 4, 0])), q, false, { mass: 12, type: 'ladder', side: 'raid', cut: k < 0 ? [false, true] : [true, false] }); h.col.setCollisionGroups(WORLD); h.fire = fire; } };
    S.emit('ladder-down', l.id, `${label(l.id)} broke`, p, { other: by ?? undefined, inferred: why }); S.later(go);
  }

  // ---- the people carrying it ----
  /** A spare raider picks up a ladder that lies about. */
  claim(u: Person): boolean {
    const half = u.type === 'ladder' && this.list.find(l => l.state === 'held' && l.men.length === 1 && dist(this.sim.pos(l.b), [u.x, u.y, u.z]) < 12 && this.us.war.at(u) === this.us.war.ground(this.us.find(l.men[0])!.x, this.us.find(l.men[0])!.z)); if (half) { half.men.push(u.id); u.mem.fetch = null; return this.think(u, this.us.war.reach(u)); } // two carry better than one
    const S = this.sim, mine = this.list.find(l => l.state === 'loose' && u.mem.fetch === l.id); if (u.mem.fetch && !mine) { u.mem.fetch = null; u.mem.job = ''; return false; }
    const l = mine ?? this.list.find(l => l.state === 'loose' && S.tick - l.since > 100 && l.looked < S.tick && dist(S.pos(l.b), [u.x, u.y, u.z]) < 10 && !this.us.list.some(o => o !== u && o.mem.fetch === l.id && able(o))); if (!l) return false;
    const p = S.pos(l.b), d = Math.hypot(p[0] - u.x, p[2] - u.z); if (!mine) { const c = S.nav.cell(p[0], p[2]); if (c < 0 || this.us.war.ground(p[0], p[2]) !== this.us.war.at(u) || this.us.war.risk(p[0], p[2]) > 1) { l.looked = S.tick + 120; return false; } u.mem.fetch = l.id; }
    u.face = null; this.us.war.job(u, 'fetch', 'ladder', `Picking up ${label(l.id)}`); this.us.go(u, { x: p[0], z: p[2], r: 0.8, why: 'Picking up a ladder' }, {}); if (d > 1.7) return true;
    u.mem.fetch = null; l.state = 'held'; l.men = [u.id]; l.since = S.tick; l.looked = -999; l.trail = []; l.b.rb.setBodyType(S.R.RigidBodyType.KinematicPositionBased, true); l.b.col.setCollisionGroups(NOTHING); return true;
  }
  think(u: Person, open: boolean): boolean {
    const l = this.of(u), S = this.sim, W = this.us.war, t = S.tick; if (!l) return false; u.pose = ANIM.carry;
    if (l.state === 'raising') { W.job(u, 'ladder', 'ladder', l.spot?.flat ? `Laying ${label(l.id)} across the water` : `Raising ${label(l.id)}`); return true; }
    if (l.state === 'over') {
      const h = l.haul!; if (h.stage !== 'lean') { u.pose = 0; u.face = null; } W.job(u, 'ladder', 'ladder', h.stage === 'take' ? `Taking ${label(l.id)} up again` : `Taking ${label(l.id)} over the wall`);
      const inside = (u.x - h.in[0]) * h.dx + (u.z - h.in[2]) * h.dz > 0, q = this.stance(h, l.men.indexOf(u.id), l.b.dims[1]);
      if (h.stage === 'lean') { const f = this.foot(h); this.us.go(u, { x: f[0], z: f[2], r: 0.3, why: 'Over the wall' }, {}); return true; }
      if (!inside) this.us.go(u, { x: h.land[0], z: h.land[2], r: 0.5, why: 'Over the wall' }, {}); else this.us.go(u, { x: q[0], z: q[2], r: 0.2, why: 'Taking the ladder' }, {}); return true;
    }
    const lead = l.men[0] === u.id;
    if (!lead) { const a = this.us.find(l.men[0])!, b = this.heel(l) ?? l.trail.find(p => Math.hypot(p[0] - a.x, p[2] - a.z) > l.b.dims[1] * 0.45) ?? l.trail[l.trail.length - 1]; W.job(u, 'ladder', 'ladder', `Carrying ${label(l.id)} with ${label(a.id)}`); if (b && Math.hypot(b[0] - u.x, b[2] - u.z) > 0.4) this.us.go(u, { x: b[0], z: b[2], r: 0.2, why: 'Carrying' }, {}); else this.us.go(u, { x: u.x, z: u.z, r: 0.5, why: 'Carrying' }, {}); return true; }
    // A rolling engine may have entered the lane since the last survey.
    if (l.spot && this.overEngine(l.spot)) { l.spot = null; l.looked = -999; }
    // A wall behind this one needs ladders too. Up to two go up here, never more than half, and the others are taken over.
    const mine = W.at(u), dead = (q: Spot) => !q.flat && !W.open[1][q.b] && W.comp[q.a] === mine;
    if (!open && (!l.spot || dead(l.spot))) {
      const up = this.halfway(mine, l), all = up.length + 1 + this.list.filter(o => o !== l && o.state === 'held' && !o.spot && o.men.length && W.at(this.us.find(o.men[0])!) === mine).length;
      if (up.length >= Math.max(1, Math.min(2, all >> 1))) {
        l.spot = null; u.face = null; const far = (o: Ladder) => Math.hypot(o.spot!.foot[0] - u.x, o.spot!.foot[2] - u.z) + (this.list.some(k => k.haul?.by === o.id) ? 6 : 0), o = up.filter(o => o.link && S.nav.links.includes(o.link)).sort((a, b) => far(a) - far(b))[0];
        if (!o) { W.muster(u, `Keeping ${label(l.id)} for the next wall`); return true; }
        const f = o.spot!.foot, d = Math.hypot(u.x - f[0], u.z - f[2]), busy = this.list.some(k => k !== l && k.haul?.by === o.id && k.haul.stage !== 'take');
        if (d < 1.7 && !busy && l.men.every(i => { const m = this.us.find(i); return m && able(m) && Math.hypot(m.x - f[0], m.z - f[2]) < 5.5; })) { this.start(l, o); return true; }
        W.job(u, 'ladder', 'ladder', `Carrying ${label(l.id)} to the next wall`); this.us.go(u, { x: f[0] - o.spot!.dx * 1.2, z: f[2] - o.spot!.dz * 1.2, r: busy ? 2.5 : 0.4, why: 'To the ladder' }, {}); return true;
      }
    }
    if (t - l.looked > (l.spot ? 120 : 75)) { l.looked = t; const was = l.spot, s = this.seek(u, l, open); if (!was || !s || s.cost < this.worth(u, was) * 0.75 || !this.fits(was)) l.spot = s; }
    // One way in is soon crowded, so a hole in the wall does not stop them: theirs is one more. They let go only where no wall is left to put it against.
    if (open && !l.spot) { this.us.note(u, 'wait', 'Nowhere to put the ladder'); this.drop(l); l.looked = t + AGAIN; u.mem.job = 'x'; return false; }
    const s = l.spot; if (!s) { u.face = null; W.muster(u, `Carrying ${label(l.id)}, no wall they can top yet`); return true; }
    const lane = W.laneAt(s.foot[0], s.foot[2]); if (lane && Math.hypot(u.x - s.foot[0], u.z - s.foot[2]) < 5) { W.muster(u, `Holding ${label(l.id)} back until ${label(lane.id)} has shot`); return true; }
    W.job(u, 'ladder', 'ladder', `Carrying ${label(l.id)} to ${s.flat ? 'the water' : 'a low place in the wall'}`); this.us.go(u, { x: s.foot[0], z: s.foot[2], r: 0.15, why: 'Placing the ladder' }, {}); u.face = [s.foot[0] + s.dx * 3, 0, s.foot[2] + s.dz * 3];
    const h = this.heel(l), w = h && this.us.find(l.men[1])!; /* (walking stops within 0.55 of a goal: just over a wall that left them standing for seconds) */ if (Math.hypot(u.x - s.foot[0], u.z - s.foot[2]) < (t < (l.off ?? -1e9) + 6 * HZ ? 0.57 : 0.4) && !(w && Math.hypot(w.x - h![0], w.z - h![2]) > 0.45)) { l.state = 'raising'; l.k = 0; l.since = t; } return true;
  }
  /** Just taken over a wall, the second man first gets under its far end, behind where the foot goes: he does not leave the other to raise it alone. */
  private heel(l: Ladder): V3 | null { const s = l.spot; if (!s || l.men.length < 2 || this.sim.tick >= (l.off ?? 0)) return null; const u = this.us.find(l.men[0]), w = this.us.find(l.men[1]); return u && w && able(w) && Math.hypot(u.x - s.foot[0], u.z - s.foot[2]) < 0.6 ? [s.foot[0] - s.dx * 1.6, 0, s.foot[2] - s.dz * 1.6] : null; }
  private worth(u: Person, s: Spot) { return Math.hypot(u.x - s.foot[0], u.z - s.foot[2]) / CELL + s.h * 3; }
  private fits(s: Spot) { const n = this.sim.nav; return !n.blocked[1][s.a] && !n.blocked[1][s.b]; }
  /** What the band can expect from its ladders, for the shared plan. */
  outlook(): Plan | null { const l = this.list.find(l => (l.state === 'held' || l.state === 'raising') && l.spot); if (!l) return null; const u = this.us.find(l.men[0]), s = l.spot!; return u ? { kind: 'ladder', x: s.foot[0], z: s.foot[2], id: l.id, eta: this.worth(u, s) * PACE + 3, why: label(l.id) } : null; }
  /** Looks along the ground they can reach for a wall to lean on or water to bridge, with somewhere to get down behind. */
  private seek(u: Person, me: Ladder, open = false): Spot | null {
    const S = this.sim, n = S.nav, W = this.us.war, comp = W.at(u), B = S.s.bell, wet = !!S.s.moats?.length, out: Spot[] = []; if (!comp) return null;
    const gap = open ? this.hole(u) : null, falling = open ? this.falling() : [], taken = this.list.filter(l => l !== me && l.spot).map(l => l.spot!);
    for (let c = 0; c < n.n; c++) {
      if (W.comp[c] !== comp || (!wet && (W.wall[c] > 2.4 || W.wall[c] < 0.4)) || (((c / n.w) | 0) + c) % 2) continue; const x = n.x(c), z = n.z(c), h0 = n.height[c], bx = B[0] - x, bz = B[2] - z, bl = Math.hypot(bx, bz) || 1;
      if (taken.some(t => Math.hypot(t.foot[0] - x, t.foot[2] - z) < 1.3)) continue;
      for (let e = 0; e < 8; e++) {
        const dx = [1, 0, -1, 0, 0.7071, 0.7071, -0.7071, -0.7071][e], dz = [0, 1, 0, -1, 0.7071, -0.7071, 0.7071, -0.7071][e]; if ((dx * bx + dz * bz) / bl < -0.2) continue;
        let D = -1, far = 0, h = 0, water = -1, land = -1; const low: [number, number][] = [], tall = (d: number) => { let t = h; for (const k of [-1, 0, 1]) { const q = n.cell(x + dx * d - dz * k * CELL, z + dz * d + dx * k * CELL); if (q >= 0 && !n.onEngine(q)) t = Math.max(t, n.height[q] - h0); } return t; };
        // something much taller stands behind a low front: it leans on that, over the front
        const up = (d: number) => { const t = tall(d); if (h && t > h + 0.4) { low.push([D, h]); D = d - 0.125; } h = t; };
        for (let d = CELL; d < 5.4; d += CELL) {
          const m = n.cell(x + dx * d, z + dz * d); if (m < 0 || n.onEngine(m)) break; const H = n.height[m]; if (H < -0.3) { if (D >= 0) break; if (water < 0) { if (d > 0.8) break; water = d; } if (d - water > MOAT_MAX) break; continue; }
          if (S.s.fixed && D >= 0 && H > h0 + STEP && H < h0 + h - 0.3 && !n.blocked[1][m]) { land = m; break; } // over the battlement onto the wall walk
          if (H > h0 + STEP) { if (water >= 0) break; if (D < 0) D = d - 0.125; far = d + 0.125; if (d - (low[0]?.[0] ?? D) > 2.2) break; up(d); if (h > this.top) break; continue; }
          if (D >= 0 && n.blocked[1][m] && d - (low[0]?.[0] ?? D) <= 2.2 && tall(d) > h + 0.4) { up(d); far = d + 0.125; if (h > this.top) break; continue; } // between two posts: too narrow for shoulders, so over their tops
          if (n.blocked[1][m] || (D < 0 && water < 0)) { if (D < 0 && water < 0 && d > 2.3) break; continue; }
          if ((W.comp[m] !== comp || open) && Math.abs(H - h0) < 1.3) land = m; break;
        }
        if (land < 0 || low.some(([d, y]) => y + 0.1 > h * d / D)) continue; const flat = water >= 0, through = !!W.open[1][land], lx = n.x(land), lz = n.z(land); if ((!through || open) && Math.hypot(lx - B[0], lz - B[2]) > bl - 1 || open && !through) continue; // gets them no closer
        const span = Math.hypot(lx - x, lz - z); if (flat ? span > me.b.dims[1] - 0.5 : D < Math.max(0.4, h * 0.26) || D > h * 0.75 + 0.25 || Math.hypot(D, h) + 0.15 > me.b.dims[1]) continue;
        const guards = this.us.list.filter(g => g.side === 'home' && isBlade(g.type) && able(g) && Math.hypot(g.x - lx, g.z - lz) < 3.5).length;
        const cost = Math.hypot(x - u.x, z - u.z) / CELL + h * 3 + W.risk(x, z) * 3 + W.seen(c) * 4 + guards * 14 + (through ? 0 : 40) + (e > 3 ? 4 : 0) + (gap ? 10 * Math.max(0, CLEAR - Math.hypot(x - gap[0], z - gap[1])) : 0) + (falling.some(p => Math.hypot(p[0] - x - dx * D, p[2] - z - dz * D) < 1.2) ? 20 : 0), y = h0 + h + 0.05, f: V3 = [x, h0, z], g: V3 = [lx, n.height[land], lz];
        out.push({ foot: f, dx, dz, h, D, th: flat ? 0 : Math.atan2(h, D), a: c, b: land, cost, flat, via: flat ? [f, [x + dx * 0.2, h0 + 0.12, z + dz * 0.2], [lx - dx * 0.2, g[1] + 0.12, lz - dz * 0.2], g] : [f, [x + dx * (D - 0.08), y, z + dz * (D - 0.08)], [x + dx * (far + 0.3), y, z + dz * (far + 0.3)], g] });
      }
    }
    out.sort((p, q) => p.cost - q.cost); // only the best few are worth looking along the top of the wall for
    const round = (s: Spot) => { const r = n.path(s.foot[0], s.foot[2], s.via[3][0], s.via[3][2], 0.4, 1, 7, { fear: 0, links: false }); return !r.ok || r.cost > Math.hypot(s.via[3][0] - s.foot[0], s.via[3][2] - s.foot[2]) / CELL + ROUND; };
    return out.slice(0, wet ? 48 : 8).find(s => !this.overEngine(s) && (!open || round(s)) && (s.flat ? this.fitBridge(me, s) : (S.shots.sees(add(s.via[1], [0, 0.9, 0]), add(s.via[2], [0, 0.9, 0])) && S.shots.sees(add(s.foot, [-s.dx * 0.2, 1.2, -s.dz * 0.2]), add(s.via[1], [-s.dx * 0.25, 0.9, -s.dz * 0.25]))))) ?? null;
  }
  /** The narrowest place on the way in that is open. They keep out of the crowd and the fight there. */
  private hole(u: Person): [number, number] | null {
    const n = this.sim.nav, B = this.sim.s.bell, r = n.path(u.x, u.z, B[0], B[2], 1.05, 1, 7, { fear: 0, links: false }), way = r.cells.filter(c => Math.hypot(n.x(c) - B[0], n.z(c) - B[2]) > 3), at = r.ok ? n.narrows(way, B[0], B[2], 99, 3.6) : null;
    return at?.length ? [at.reduce((k, c) => k + n.x(c), 0) / at.length, at.reduce((k, c) => k + n.z(c), 0) / at.length] : null;
  }
  /** What rams and axes are about to bring down. No place for a ladder. */
  private falling(): V3[] {
    const S = this.sim, ids = [...this.us.list.filter(o => o.side === 'raid' && o.mem.job === 'chop').map(o => o.mem.piece as string), ...S.engines.list.filter(e => e.side === 'raid' && e.alive && e.course && e.course.phase !== 'done').map(e => e.course!.who)];
    return ids.map(i => S.body(i)).filter((b): b is Body => !!b && !b.gone).map(b => S.pos(b));
  }
}
