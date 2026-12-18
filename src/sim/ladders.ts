// Ladders: carried, raised, climbed, pushed away. They never collide with people, and while held or standing they touch nothing at all.
import { isBlade, label, type Q4, type V3 } from './model.ts';
import { add, axisQ, dist, mul, qmul, rot, v, yawQ } from './math.ts';
import { CELL, STEP, type NavLink } from './nav.ts';
import { ANIM, HZ, LADDER } from './tune.ts';
import type { Blow, Body, Simulation } from './sim.ts';
import { able, type Person, type Units } from './units.ts';
import { PACE, type Plan } from './raiders.ts';

/** Where a ladder can go: feet at foot, resting on a wall top h up and D away, or flat across water. th is its final angle from level. */
interface Spot { foot: V3; dx: number; dz: number; h: number; D: number; th: number; a: number; b: number; via: V3[]; cost: number; flat: boolean }
export interface Ladder {
  b: Body; id: string; state: 'held' | 'raising' | 'up' | 'tipping' | 'loose'; men: string[]; spot: Spot | null; /** 0..1 while going up, then the angle while being tipped over */ k: number; /** 0..1 while being pushed off */ shoved: number; pushedAt: number;
  link: NavLink | null; looked: number; since: number; trail: V3[];
}
/** The highest wall a ladder reaches. Against a castle that was built before the level they bring longer ones. */
export const TOP = 4.2, GREAT = 5.4, MOAT_MAX = 3.2, NOTHING = 0x00040000, WORLD = 0x0004fffe, RATE = 1.1;

export class Ladders {
  sim: Simulation; us: Units; list: Ladder[] = []; private n = 0;
  constructor(sim: Simulation, us: Units) { this.sim = sim; this.us = us; }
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
  private pose(l: Ladder, th: number) { const s = l.spot!, L = l.b.dims[1] / 2, c = Math.cos(th), p: V3 = [s.foot[0] + s.dx * (c * L - 0.07), s.foot[1] + Math.sin(th) * L + 0.05, s.foot[2] + s.dz * (c * L - 0.07)]; l.b.rb.setNextKinematicTranslation(v(p)); const q = this.lay(s.dx, s.dz, th); l.b.rb.setNextKinematicRotation({ x: q[0], y: q[1], z: q[2], w: q[3] }); }

  before() {
    const S = this.sim;
    for (const l of [...this.list]) {
      const men = l.men.map(i => this.us.find(i)!).filter(u => u && able(u) && u.state !== 'retreat'); if (l.state === 'held' || l.state === 'raising') { if (!men.length) { this.drop(l); continue; } if (men.length < l.men.length) { for (const i of l.men) { const o = this.us.find(i); if (o) { o.seat = null; o.pace = 0.95; } } l.men = men.map(u => u.id); } } // whoever is left leads now, and walks his own way
      const [u, w] = men;
      if (l.state === 'held') {
        if (!l.trail.length || Math.hypot(l.trail[0][0] - u.x, l.trail[0][2] - u.z) > 0.2) { l.trail.unshift([u.x, 0, u.z]); if (l.trail.length > 20) l.trail.pop(); }
        u.pace = w ? 0.86 : 0.6; if (w) { w.pace = 1.05; const q = l.trail.find(p => Math.hypot(p[0] - u.x, p[2] - u.z) > l.b.dims[1] * 0.45); w.seat = q && w.mem.job === 'ladder' && Math.hypot(q[0] - w.x, q[2] - w.z) < 1.15 ? q : null; } let dx = Math.sin(u.yaw), dz = Math.cos(u.yaw), x = u.x, z = u.z;
        if (w) { const d = Math.hypot(u.x - w.x, u.z - w.z); if (d > 1.2 && d < 4.4) { dx = (u.x - w.x) / d; dz = (u.z - w.z) / d; x = (u.x + w.x) / 2; z = (u.z + w.z) / 2; } if (d > l.b.dims[1] * 0.8 && u.mem.job === 'ladder') this.us.root(u); }
        const cur = rot(S.rotation(l.b), [0, 1, 0]), k = 0.12; dx = cur[0] * (1 - k) + dx * k; dz = cur[2] * (1 - k) + dz * k; const m = Math.hypot(dx, dz) || 1, q = this.lay(dx / m, dz / m, 0); l.b.rb.setNextKinematicTranslation({ x, y: S.floor(x, z) < -0.2 ? 1.3 : Math.max(0, u.y - 0.87) + 1.3, z }); l.b.rb.setNextKinematicRotation({ x: q[0], y: q[1], z: q[2], w: q[3] });
      } else if (l.state === 'raising') {
        const s = l.spot!; l.k += 1 / HZ / (men.length > 1 ? 2.5 : 4); const e = Math.min(1, l.k), k = e * e * (3 - 2 * e), from = s.flat ? 1.75 : Math.PI - 0.05; this.pose(l, from + (s.th - from) * k);
        for (const o of men) { this.us.root(o); o.face = [s.foot[0] + s.dx * 3, 0, s.foot[2] + s.dz * 3]; }
        if (l.k >= 1) this.stand(l, men);
      } else if (l.state === 'tipping') { // off the wall and past upright, after that it falls by itself
        l.shoved = Math.min(1.8, l.shoved + 2.6 / HZ); l.k += l.shoved / HZ; this.pose(l, l.k); if (l.k > 1.78) this.topple(l, -1);
      } else if (l.state === 'up') this.mind(l, S.tick);
    }
  }
  private stand(l: Ladder, men: Person[]) {
    const S = this.sim, s = l.spot!; l.state = 'up'; l.since = S.tick; l.shoved = 0;
    this.join(l); l.men = []; for (const u of men) { u.mem.job = ''; u.pace = 0.95; u.seat = null; }
    S.emit('ladder-up', l.id, s.flat ? `${label(l.id)} was laid across the water` : `${label(l.id)} went up against the wall`, s.via[1], { other: men[0]?.id, crossing: s.flat });
  }
  private join(l: Ladder) { const s = l.spot!; let len = 0; for (let i = 1; i < s.via.length; i++) len += dist(s.via[i - 1], s.via[i]); l.link = { id: l.id, a: s.a, b: s.b, cost: (len / RATE / PACE) * 0.6 + 6, via: s.via, rate: RATE, crossing: s.flat }; this.sim.nav.links.push(l.link); }
  private unlink(l: Ladder) { if (l.link) { const i = this.sim.nav.links.indexOf(l.link); if (i >= 0) this.sim.nav.links.splice(i, 1); l.link = null; } }
  /** A standing ladder needs its wall, its landing and no stone coming through it. */
  private mind(l: Ladder, t: number) {
    const S = this.sim, n = S.nav, s = l.spot!, top = s.via[1]; if (t - l.pushedAt > 20) l.shoved = Math.max(0, l.shoved - 0.01);
    for (const b of S.bodies) if (b.kind === 'boulder' && !b.gone) { const p = S.pos(b), q = b.rb.linvel(); if (Math.hypot(q.x, q.y, q.z) < 3) continue; const a = S.pos(l.b), ax = rot(S.rotation(l.b), [0, 1, 0]), k = Math.max(-l.b.dims[1] / 2, Math.min(l.b.dims[1] / 2, (p[0] - a[0]) * ax[0] + (p[1] - a[1]) * ax[1] + (p[2] - a[2]) * ax[2])); if (dist(p, add(a, mul(ax, k))) < b.dims[0] + 0.25) return this.smash(l, `Struck by ${label(b.id)}`, b.id); }
    if (t % 12) return;
    if (!s.flat) { const hx = s.foot[0] + s.dx * (s.D + 0.12), hz = s.foot[2] + s.dz * (s.D + 0.12); let h = -9; for (let i = -1; i <= 1; i++) for (let k = 0; k < 2; k++) { const c = n.cell(hx + s.dz * i * CELL + s.dx * k * 0.2, hz - s.dx * i * CELL + s.dz * k * 0.2); if (c >= 0) h = Math.max(h, n.height[c]); } if (h < top[1] - 0.4) return this.fall(l, 'The wall under it went', null, 1); }
    const ok = !n.blocked[1][s.b] && Math.abs(n.height[s.b] - s.via[s.via.length - 1][1]) < STEP && !n.blocked[1][s.a]; if (!ok) this.unlink(l); else if (!l.link) this.join(l);
  }
  /** Dropped or thrown down a while ago, and nobody has it. */
  loose(b: Body, ticks: number) { const l = this.list.find(l => l.b === b); return !l || (l.state === 'loose' && this.sim.tick - l.since > ticks) || (l.state === 'up' && this.sim.tick - l.since > ticks * 3 && !this.us.list.some(u => u.side === 'raid' && able(u) && u.state !== 'retreat')); }
  scrap(b: Body) { const l = this.list.find(l => l.b === b); if (l) { this.unlink(l); this.list = this.list.filter(x => x !== l); } if (!b.gone) this.sim.discard(b); }
  /** Lets go. It falls as a loose thing that still passes through people. */
  private free(l: Ladder) { this.unlink(l); for (const i of l.men) { const u = this.us.find(i); if (u) { u.pace = 0.95; u.seat = null; } } l.state = 'loose'; l.since = this.sim.tick; l.spot = null; l.men = []; l.b.rb.setBodyType(this.sim.R.RigidBodyType.Dynamic, true); l.b.col.setCollisionGroups(WORLD); }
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
    const half = u.type === 'ladder' && this.list.find(l => l.state === 'held' && l.men.length === 1 && dist(this.sim.pos(l.b), [u.x, u.y, u.z]) < 12 && this.us.war.at(u) === this.us.war.ground(this.us.find(l.men[0])!.x, this.us.find(l.men[0])!.z)); if (half) { half.men.push(u.id); u.mem.fetch = null; return this.think(u, false); } // two carry better than one
    const S = this.sim, mine = this.list.find(l => l.state === 'loose' && u.mem.fetch === l.id); if (u.mem.fetch && !mine) { u.mem.fetch = null; u.mem.job = ''; return false; }
    const l = mine ?? this.list.find(l => l.state === 'loose' && S.tick - l.since > 100 && l.looked < S.tick && dist(S.pos(l.b), [u.x, u.y, u.z]) < 10 && !this.us.list.some(o => o !== u && o.mem.fetch === l.id && able(o))); if (!l) return false;
    const p = S.pos(l.b), d = Math.hypot(p[0] - u.x, p[2] - u.z); if (!mine) { const c = S.nav.cell(p[0], p[2]); if (c < 0 || this.us.war.ground(p[0], p[2]) !== this.us.war.at(u) || this.us.war.risk(p[0], p[2]) > 1) { l.looked = S.tick + 120; return false; } u.mem.fetch = l.id; }
    u.face = null; this.us.war.job(u, 'fetch', 'ladder', `Picking up ${label(l.id)}`); this.us.go(u, { x: p[0], z: p[2], r: 0.8, why: 'Picking up a ladder' }, {}); if (d > 1.7) return true;
    u.mem.fetch = null; l.state = 'held'; l.men = [u.id]; l.since = S.tick; l.looked = -999; l.trail = []; l.b.rb.setBodyType(S.R.RigidBodyType.KinematicPositionBased, true); l.b.col.setCollisionGroups(NOTHING); return true;
  }
  think(u: Person, open: boolean): boolean {
    const l = this.of(u), S = this.sim, W = this.us.war, t = S.tick; if (!l) return false; u.pose = ANIM.carry;
    if (l.state === 'raising') { W.job(u, 'ladder', 'ladder', l.spot?.flat ? `Laying ${label(l.id)} across the water` : `Raising ${label(l.id)}`); return true; }
    const lead = l.men[0] === u.id;
    // the only way in may be one narrow ladder: a second is still worth raising when they are nearly there
    const near = l.spot && S.nav.links.length && Math.hypot(u.x - l.spot.foot[0], u.z - l.spot.foot[2]) < 9; if (open && !near) { if (lead) { this.us.note(u, 'wait', 'No need for the ladder now'); this.drop(l); } u.mem.job = 'x'; return false; }
    if (!lead) { const a = this.us.find(l.men[0])!, b = l.trail.find(p => Math.hypot(p[0] - a.x, p[2] - a.z) > l.b.dims[1] * 0.45) ?? l.trail[l.trail.length - 1]; W.job(u, 'ladder', 'ladder', `Carrying ${label(l.id)} with ${label(a.id)}`); if (b && Math.hypot(b[0] - u.x, b[2] - u.z) > 0.4) this.us.go(u, { x: b[0], z: b[2], r: 0.2, why: 'Carrying' }, {}); else this.us.go(u, { x: u.x, z: u.z, r: 0.5, why: 'Carrying' }, {}); return true; }
    if (t - l.looked > (l.spot ? 120 : 75)) { l.looked = t; const was = l.spot, s = this.seek(u, l); if (!was || !s || s.cost < this.worth(u, was) * 0.75 || !this.fits(was)) l.spot = s; }
    const s = l.spot; if (!s) { u.face = null; W.muster(u, `Carrying ${label(l.id)}, no wall they can top yet`); return true; }
    const lane = W.laneAt(s.foot[0], s.foot[2]); if (lane && Math.hypot(u.x - s.foot[0], u.z - s.foot[2]) < 5) { W.muster(u, `Holding ${label(l.id)} back until ${label(lane.id)} has shot`); return true; }
    W.job(u, 'ladder', 'ladder', `Carrying ${label(l.id)} to ${s.flat ? 'the water' : 'a low place in the wall'}`); this.us.go(u, { x: s.foot[0], z: s.foot[2], r: 0.15, why: 'Placing the ladder' }, {}); u.face = [s.foot[0] + s.dx * 3, 0, s.foot[2] + s.dz * 3];
    if (Math.hypot(u.x - s.foot[0], u.z - s.foot[2]) < 0.4) { l.state = 'raising'; l.k = 0; l.since = t; } return true;
  }
  private worth(u: Person, s: Spot) { return Math.hypot(u.x - s.foot[0], u.z - s.foot[2]) / CELL + s.h * 3; }
  private fits(s: Spot) { const n = this.sim.nav; return !n.blocked[1][s.a] && !n.blocked[1][s.b]; }
  /** What the band can expect from its ladders, for the shared plan. */
  outlook(): Plan | null { const l = this.list.find(l => (l.state === 'held' || l.state === 'raising') && l.spot); if (!l) return null; const u = this.us.find(l.men[0]), s = l.spot!; return u ? { kind: 'ladder', x: s.foot[0], z: s.foot[2], id: l.id, eta: this.worth(u, s) * PACE + 3, why: label(l.id) } : null; }
  /** Looks along the ground they can reach for a wall to lean on or water to bridge, with somewhere to get down behind. */
  private seek(u: Person, me: Ladder): Spot | null {
    const S = this.sim, n = S.nav, W = this.us.war, comp = W.at(u), B = S.s.bell, wet = !!S.s.moats?.length, out: Spot[] = []; if (!comp) return null;
    const taken = this.list.filter(l => l !== me && l.spot).map(l => l.spot!);
    for (let c = 0; c < n.n; c++) {
      if (W.comp[c] !== comp || (!wet && (W.wall[c] > 2.4 || W.wall[c] < 0.4)) || (((c / n.w) | 0) + c) % 2) continue; const x = n.x(c), z = n.z(c), h0 = n.height[c], bx = B[0] - x, bz = B[2] - z, bl = Math.hypot(bx, bz) || 1;
      if (taken.some(t => Math.hypot(t.foot[0] - x, t.foot[2] - z) < 1.3)) continue;
      for (let e = 0; e < 8; e++) {
        const dx = [1, 0, -1, 0, 0.7071, 0.7071, -0.7071, -0.7071][e], dz = [0, 1, 0, -1, 0.7071, -0.7071, 0.7071, -0.7071][e]; if ((dx * bx + dz * bz) / bl < -0.2) continue;
        let D = -1, far = 0, h = 0, water = -1, land = -1;
        for (let d = CELL; d < 5.4; d += CELL) {
          const m = n.cell(x + dx * d, z + dz * d); if (m < 0) break; const H = n.height[m]; if (H < -0.3) { if (D >= 0) break; if (water < 0) { if (d > 0.8) break; water = d; } if (d - water > MOAT_MAX) break; continue; }
          if (S.s.fixed && D >= 0 && H > h0 + STEP && H < h0 + h - 0.3 && !n.blocked[1][m]) { land = m; break; } // over the battlement onto the wall walk
          if (H > h0 + STEP) { if (water >= 0) break; if (D < 0) D = d - 0.125; far = d + 0.125; if (d - D > 2.2) break; for (const k of [-1, 0, 1]) { const q = n.cell(x + dx * d - dz * k * CELL, z + dz * d + dx * k * CELL); if (q >= 0) h = Math.max(h, n.height[q] - h0); } if (h > this.top) break; continue; }
          if (n.blocked[1][m] || (D < 0 && water < 0)) { if (D < 0 && water < 0 && d > 2.3) break; continue; }
          if (W.comp[m] !== comp && Math.abs(H - h0) < 1.3) land = m; break;
        }
        if (land < 0) continue; const flat = water >= 0, through = !!W.open[1][land], lx = n.x(land), lz = n.z(land); if (!through && Math.hypot(lx - B[0], lz - B[2]) > bl - 1) continue; // gets them no closer
        const span = Math.hypot(lx - x, lz - z); if (flat ? span > me.b.dims[1] - 0.5 : D < Math.max(0.4, h * 0.26) || D > h * 0.75 + 0.25 || Math.hypot(D, h) + 0.15 > me.b.dims[1]) continue;
        const guards = this.us.list.filter(g => g.side === 'home' && isBlade(g.type) && able(g) && Math.hypot(g.x - lx, g.z - lz) < 3.5).length;
        const cost = Math.hypot(x - u.x, z - u.z) / CELL + h * 3 + W.risk(x, z) * 3 + W.seen(c) * 4 + guards * 14 + (through ? 0 : 40) + (e > 3 ? 4 : 0), y = h0 + h + 0.05, f: V3 = [x, h0, z], g: V3 = [lx, n.height[land], lz];
        out.push({ foot: f, dx, dz, h, D, th: flat ? 0.02 : Math.atan2(h, D), a: c, b: land, cost, flat, via: flat ? [f, [x + dx * 0.2, h0 + 0.12, z + dz * 0.2], [lx - dx * 0.2, g[1] + 0.12, lz - dz * 0.2], g] : [f, [x + dx * (D - 0.08), y, z + dz * (D - 0.08)], [x + dx * (far + 0.3), y, z + dz * (far + 0.3)], g] });
      }
    }
    out.sort((p, q) => p.cost - q.cost); // only the best few are worth looking along the top of the wall for
    return out.slice(0, 8).find(s => s.flat || (S.shots.sees(add(s.via[1], [0, 0.9, 0]), add(s.via[2], [0, 0.9, 0])) && S.shots.sees(add(s.foot, [-s.dx * 0.2, 1.2, -s.dz * 0.2]), add(s.via[1], [-s.dx * 0.25, 0.9, -s.dz * 0.25])))) ?? null;
  }
}
