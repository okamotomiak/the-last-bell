// A hole in the wall is not enough for a crowd. The ram goes on to what stands beside it, and when people jam up at it, those with axes do the same.
import { label, type V3 } from './model.ts';
import { rot } from './math.ts';
import { HZ } from './tune.ts';
import { isWooden, type Body, type Simulation } from './sim.ts';
import { chopTime, nearest, type War } from './raiders.ts';
import { brawny } from './roster.ts';
import { reach } from './clubs.ts';
import { CELL, WAIT, type Crush } from './nav.ts';
import { able, type Person, type Units } from './units.ts';

/** A way in that is too narrow: its middle, and the direction in. */
export interface Gap { x: number; z: number; fx: number; fz: number; /** the cells across it */ cells?: number[] }
/** How far to either side they go on, and how far in front of or behind the gap a piece may stand to count as the same wall. */
const ALONG = 7, DEEP = 1.7;
/** Wider than this, in metres, nobody calls it a bottleneck. */
const TIGHT = 3.6;
/** So many waiting this close to the gap are a crowd, once it has lasted this long. */
const CROWD = 5, NEAR = 4.5, PATIENCE = 1.5 * HZ;
/** A fresh hole with this many waiting for it will be crowded. */
const QUEUE = 8;
/** How long after the crush was last seen they still start on another piece. */
const LINGER = 6 * HZ;
/** Axes at work at once, and at one piece. More would only join the crush. */
const AXES = 4, PAIR = 2;
/** Seconds each person ahead takes to get through a crowded gap. */
const SQUEEZE = 0.4;
const BREAKERS = new Set(['axeman', 'orc', 'mason', 'troll', 'siegeGiant', 'imp', 'chainFiend', 'hellsmith', 'pitLord']);

/** How far along the wall from the gap something stands, or Infinity when it is not part of that wall. */
export function beside(g: Gap, p: V3, deep = DEEP) {
  const x = p[0] - g.x, z = p[2] - g.z; return Math.abs(x * g.fx + z * g.fz) < deep && Math.abs(x * g.fz - z * g.fx) < ALONG ? Math.abs(x * g.fz - z * g.fx) : Infinity;
}

/** The height of a piece's lowest point, near enough. */
const foot = (S: Simulation, b: Body) => { const q = S.rotation(b); return S.pos(b)[1] - (Math.abs(rot(q, [1, 0, 0])[1]) * b.dims[0] + Math.abs(rot(q, [0, 1, 0])[1]) * b.dims[1] + Math.abs(rot(q, [0, 0, 1])[1]) * b.dims[2]) / 2; };

export class Widening {
  private us: Units; private W: War;
  gap: Gap | null = null;
  private seen = -1; private last = -1; private told = -9999;
  constructor(us: Units, W: War) { this.us = us; this.W = W; }

  /** Raiders other than engine crews who have still to come through. With nobody left to use a wider gap there is no point in making one. */
  private waiting(g: Gap) { return this.us.list.filter(u => u.side === 'raid' && !u.engine && able(u) && u.state !== 'retreat' && (u.x - g.x) * g.fx + (u.z - g.z) * g.fz < -0.4).length; }
  /** Whether more of them are on their way. */
  private coming() { return this.us.sim.tick <= this.us.lastArrival; }
  /** A crew stays at its ram for as long as anybody else is fighting. The last ones left go in themselves. */
  backed() { return this.coming() || this.us.list.some(u => u.side === 'raid' && !u.engine && able(u) && u.state !== 'retreat'); }

  /** Looks for a crowd held up at a narrow place, twice a second. */
  before() {
    const S = this.us.sim, t = S.tick; if (t % 30 !== 13) return;
    for (const u of this.us.list) if (u.mem.slip && t >= (u.mem.slip as number)) { u.mem.slip = null; u.seat = null; }
    const held = this.us.list.filter(u => u.side === 'raid' && u.mem.job === 'go' && able(u) && !u.climb && !u.via && !u.engine && u.hold <= 8 && Math.hypot(u.vx, u.vz) < 0.7), g = held.length < CROWD ? null : this.find(held);
    if (g) {
      if (this.seen < 0 || !this.gap || Math.hypot(g.x - this.gap.x, g.z - this.gap.z) > 2.5) this.seen = t;
      this.gap = g; this.last = t;
    } else if (this.gap && t - this.last > LINGER && !this.us.list.some(u => u.mem.wide && u.mem.job === 'chop')) { this.gap = null; this.seen = -1; }
  }
  /** A queue that has lasted long enough to send help to the sides. */
  crowded() {
    const t = this.us.sim.tick;
    return this.gap && t - this.last <= LINGER && t - this.seen >= PATIENCE && this.worth(this.gap) ? this.gap : null;
  }
  /** What the crowd in front of somebody at the gap costs them, so that a ladder beside it is worth the climb. Nothing while no ladder stands. */
  crush(u: Person): Crush | null {
    const g = this.gap; if (!g?.cells || !this.us.sim.nav.links.some(l => !l.crossing)) return null;
    const d = Math.hypot(u.x - g.x, u.z - g.z); if ((u.x - g.x) * g.fx + (u.z - g.z) * g.fz > 0) return null;
    const ahead = this.us.list.filter(o => o !== u && o.side === 'raid' && able(o) && !o.climb && !o.via && !o.engine && Math.hypot(o.x - g.x, o.z - g.z) < Math.min(d, NEAR + 2) && (o.x - g.x) * g.fx + (o.z - g.z) * g.fz < 0).length;
    return ahead > 3 ? { cells: new Set(g.cells), each: ahead * SQUEEZE * WAIT / 2 } : null; // a route steps on two of them
  }
  /** The narrow place most of them are waiting at. */
  private find(held: Person[]): Gap | null {
    let u = held[0], most = 0;
    for (const a of held) { const k = held.filter(b => Math.hypot(a.x - b.x, a.z - b.z) < 2.2).length; if (k > most) { most = k; u = a; } }
    if (most < CROWD - 1 || !u.path.length) return null;
    const g = this.measure(u.path.slice(u.pi, u.pi + 40), u.x, u.z);
    return g && held.filter(o => Math.hypot(o.x - g.x, o.z - g.z) < NEAR && (o.x - g.x) * g.fx + (o.z - g.z) * g.fz < 0).length >= CROWD ? g : null;
  }
  /** The narrowest place on a route near somebody, unless it is wide enough. Not the frame of the bell. */
  private measure(way: number[], ux: number, uz: number): Gap | null {
    const S = this.us.sim, n = S.nav, B = S.s.bell, cells = n.narrows(way, ux, uz, NEAR + 1.5, TIGHT); if (!cells?.length) return null;
    const x = cells.reduce((s, c) => s + n.x(c), 0) / cells.length, z = cells.reduce((s, c) => s + n.z(c), 0) / cells.length;
    // straight in: across the line from side to side, the way their route goes
    let xx = 0, zz = 0, xz = 0; for (const c of cells) { const a = n.x(c) - x, b = n.z(c) - z; xx += a * a; zz += b * b; xz += a * b; }
    const a = Math.atan2(2 * xz, xx - zz) / 2; let fx = -Math.sin(a), fz = Math.cos(a);
    const near = way.reduce((k, c, i) => Math.hypot(n.x(c) - x, n.z(c) - z) < Math.hypot(n.x(way[k]) - x, n.z(way[k]) - z) ? i : k, 0), p = way[Math.max(0, near - 3)], q = way[Math.min(way.length - 1, near + 3)];
    if ((n.x(q) - n.x(p)) * fx + (n.z(q) - n.z(p)) * fz < 0) { fx = -fx; fz = -fz; }
    return Math.hypot(x - B[0], z - B[2]) < 3 ? null : { x, z, fx, fz, cells };
  }

  /** What still stands in that wall and can be cut down, with open ground behind it. A second gate comes before anything else. */
  private pieces(u: Person, g: Gap) {
    const S = this.us.sim, n = S.nav, W = this.W, big = brawny(u.type), out: { b: Body; s: number }[] = [];
    for (const b of S.engines.throwing.standing()) {
      if (b.shifted || b.fire > 0.3 || b.kind === 'bridge' || !(isWooden(b) || (big && b.kind === 'stone'))) continue;
      const p = S.pos(b), far = beside(g, p); if (far === Infinity || this.us.ladders.on(p) || foot(S, b) > n.height[Math.max(0, n.cell(p[0] - g.fx, p[2] - g.fz))] + 0.8) continue;
      const c = n.cell(p[0] + g.fx * 1.1, p[2] + g.fz * 1.1); if (c < 0 || !W.open[1][n.blocked[1][c] ? n.nearestFree(c, 1) : c]) continue;
      out.push({ b, s: far + chopTime(b) * 0.3 - (b.kind === 'gate' ? 6 : 0) + Math.hypot(p[0] - u.x, p[2] - u.z) * 0.3 });
    }
    return out.sort((a, b) => a.s - b.s);
  }
  /** Where to swing from, on the near side of the wall. Whoever is there already only waits to go in, and makes room. */
  private stand(u: Person, b: Body, g: Gap, at: Person[]) {
    const S = this.us.sim, n = S.nav, s = n.cell(u.x, u.z), p = S.pos(b), k = Math.ceil((Math.hypot(p[0] - u.x, p[2] - u.z) + 2) / CELL), arm = reach(u)?.out ?? 1.1, mine = this.W.at(u); let best = -1, bd = 1e9; if (s < 0) return -1;
    for (let dj = -k; dj <= k; dj++) for (let di = -k; di <= k; di++) {
      const i = (s % n.w) + di, j = ((s / n.w) | 0) + dj, c = j * n.w + i, d0 = Math.hypot(di, dj); if (d0 >= bd || i < 0 || j < 0 || i >= n.w || j >= n.d || n.blocked[u.size][c] || this.W.comp[c] !== mine) continue;
      // out of the stream that pushes through the hole, or it carries him in
      const x = n.x(c), z = n.z(c), d = d0 + 8 * Math.max(0, 1.7 - Math.hypot(x - g.x, z - g.z)); if (d >= bd) continue; if ((x - p[0]) * g.fx + (z - p[2]) * g.fz > -0.2) continue; const q = nearest(S, b, [x, n.height[c] + 0.8, z]);
      if (Math.hypot(q[0] - x, q[2] - z) > arm || q[1] - n.height[c] > 2.3 || at.some(o => o.goal && Math.hypot(o.goal.x - x, o.goal.z - z) < 0.75)) continue; best = c; bd = d;
    }
    return best;
  }
  /** Somebody who went to cut at the hole itself and is wedged in it by the crowd behind him. He slips through instead of standing in everybody's way. */
  wedged(u: Person): boolean {
    const S = this.us.sim, t = S.tick, n = S.nav, m = u.mem;
    if (m.slip) { if (t < (m.slip as number) && !this.W.reach(u)) return true; m.slip = null; u.seat = null; m.job = ''; return false; }
    if (!this.gap || m.job !== 'chop' || !u.goal || t - (m.chose as number) < 4 * HZ || Math.hypot(u.vx, u.vz) > 0.4 || Math.hypot(u.goal.x - u.x, u.goal.z - u.z) < 0.45 || Math.hypot(this.gap.x - u.x, this.gap.z - u.z) > 1.5 || this.W.reach(u)) return false;
    const s = n.cell(u.x, u.z), k = Math.ceil(1 / CELL); let best = -1, bd = 1;
    for (let dj = -k; dj <= k; dj++) for (let di = -k; di <= k; di++) { const c = s + dj * n.w + di, d = Math.hypot(di, dj) * CELL; if (c >= 0 && c < n.n && d < bd && this.W.open[u.size][c] && (n.x(c) - u.x) * this.gap.fx + (n.z(c) - u.z) * this.gap.fz > 0) { bd = d; best = c; } }
    if (best < 0) return false; m.slip = t + 4 * HZ; u.face = null; u.seat = [n.x(best) + this.gap.fx * 0.2, u.y, n.z(best) + this.gap.fz * 0.2]; this.us.note(u, 'seek', 'Slipping through the hole'); return true;
  }
  /** Somebody with an axe who would only stand in the queue makes the gap wider instead. */
  think(u: Person, open: boolean): boolean {
    const S = this.us.sim, t = S.tick, n = S.nav, m = u.mem; let g = this.gap;
    if (m.wide) {
      const b = S.body(m.wide as string); if (g && b && !b.gone && !b.shifted && b.fire < 0.3 && this.worth(g) && (u.x - g.x) * g.fx + (u.z - g.z) * g.fz < 0.4 && !this.W.laneAt(u.x, u.z) && m.job === 'chop') return true;
      m.wide = null; if (m.job === 'chop') m.job = '';
      if (m.job === 'stand') { if (t < (m.retry as number)) { m.wide = 'none'; this.us.note(u, 'breach', 'Watching what falls'); return true; } m.job = ''; }
    }
    // whoever has just cut a way through knows how narrow it is, and sees who is waiting. They step aside before the rush carries them in
    if (!g && open && BREAKERS.has(u.type) && (m.job === 'chop' || m.job === 'stand')) {
      const at = S.nav.path(u.x, u.z, S.s.bell[0], S.s.bell[2], 1.05, u.size, u.seed, { fear: 0, shun: true }), made = at.ok ? this.measure(at.cells.slice(0, 40), u.x, u.z) : null;
      if (made && this.us.list.filter(o => o !== u && o.side === 'raid' && !o.engine && able(o) && Math.hypot(o.x - made.x, o.z - made.z) < 14 && (o.x - made.x) * made.fx + (o.z - made.z) * made.fz < 0).length >= QUEUE) { this.gap = g = made; this.last = t; this.seen = t - PATIENCE; }
    }
    if (!g || !BREAKERS.has(u.type) || t < ((m.look2 as number) ?? 0) || !this.crowded()) return false;
    m.look2 = t + 40 + (u.seed % 20);
    if ((u.x - g.x) * g.fx + (u.z - g.z) * g.fz > -0.3 || Math.hypot(u.x - g.x, u.z - g.z) > 11) return false;
    const at = this.us.list.filter(o => o !== u && o.mem.wide && o.mem.job === 'chop' && able(o)); if (at.length >= AXES) return false;
    for (const { b } of this.pieces(u, g).slice(0, 6)) {
      if (at.filter(o => o.mem.wide === b.id).length >= PAIR) continue;
      const p = S.pos(b), c = this.stand(u, b, g, at); if (c < 0 || this.W.laneAt(n.x(c), n.z(c))) continue; m.job = 'chop'; m.piece = b.id;
      m.wide = b.id; m.chose = t; u.face = null; this.us.go(u, { x: n.x(c), z: n.z(c), r: 0.15, why: `Going for ${label(b.id)}` }, {}); this.us.note(u, 'breach', `Too crowded here, going for ${label(b.id)} to widen the gap`);
      if (t - this.told > 20 * HZ) { this.told = t; S.emit('muster', u.id, `Raiders are widening the gap at ${label(b.id)}`, p, { other: b.id, inferred: 'Too many of them are waiting to get through' }); }
      return true;
    }
    return false;
  }
  private worth(g: Gap) { return this.waiting(g) > 2 || this.coming(); }
}
