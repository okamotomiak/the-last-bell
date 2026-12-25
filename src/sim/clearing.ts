// Raiders who find the way shut by loose rubble drag it aside. See "Raider thinking" in DESIGN.md.
// Loose means it has come down already: spent traps, fallen walls, wrecks and stones that were thrown. What still stands is for axes, ladders and engines.
import { label, type V3 } from './model.ts';
import { ANIM, HZ, SETTLE } from './tune.ts';
import { arr, clamp, v } from './math.ts';
import { CELL } from './nav.ts';
import { isPiece, isWooden, type Body } from './sim.ts';
import { chopTime, nearest, PACE, type Plan, type War } from './raiders.ts';
import { able, type Person, type Units } from './units.ts';

/** Three to a piece at most, kg one of them can shift at all, and what each adds: kg moved at a metre per second. */
const HANDS = 3, HEAVE = 700, HAUL = 225;
/** Fastest anything is dragged, m/s, and how far out they may take it. */
const DRAG = 0.8, FAR = 9;
/** What a closed gate counts for, per cell, when nobody has brought an axe: worth clearing up to, but not if there is another way. */
const SHUT = 60;
/** Ticks that something has to lie still before anybody lays hands on it. */
const CALM = 4 * HZ;
/** Everything but people: a dragged stone does not run over those who drag it. */
const APART = 0xfffefffe;
/** Not archers or animals, nor those with a trade of their own. The captain only lends a hand when nobody else is left. */
const HAULERS = new Set(['footman', 'axeman', 'shield', 'ladder', 'crew', 'mason', 'orc', 'torch', 'pikeman']);

interface Route { at: number; cells: number[]; /** what lies in the way, in order. Empty when clearing will not help */ breach: string[]; cost: number }
interface Haul { b: Body; to: V3; since: number; /** where it was when last looked at, to see whether it moves */ mark: V3; looked: number; groups: number }

export class Clearing {
  private W: War; private us: Units;
  private routes = new Map<number, Route>(); private hauls = new Map<string, Haul>(); private stuck = new Map<string, number>();
  /** When something that came down was last seen on the move. Nobody goes near it until it has lain still for a while. */
  private stirred = new Map<string, number>();
  /** Put down where somebody still stood: solid to people again once they have stepped away. */
  private resting = new Map<Body, number>();
  private told = -9999;
  constructor(us: Units, W: War) { this.us = us; this.W = W; }

  /** In somebody's hands. */
  has(b: Body) { return this.hauls.has(b.id); }
  /** Something that came down and lies in the way, and is not a giant's club. */
  loose(b: Body | undefined): b is Body { return !!b && !b.gone && !b.frame && !b.held && b.fire < 0.1 && (b.kind === 'boulder' || (isPiece(b) && b.shifted)); }
  /** What a sprung trap has let go but still holds by its ropes. */
  private hung(b: Body) { return this.us.sim.bp.pieces.some(p => p.id === b.id && !!p.sling); }
  private links(b: Body) { return this.us.sim.links.filter(l => l.a === b || l.b === b); }
  /** Fast to something, so it has to be hacked free. */
  private tied(b: Body) { return this.hung(b) || this.links(b).length > 0; }
  /** Lies there with whatever it is fastened to. The broken half of a post that a beam still holds up is wall, not rubble. */
  private down(b: Body) { const S = this.us.sim, flat = (o: Body | null) => !!o && !o.gone && o.shifted && S.pos(o)[1] < 0.7; return this.links(b).every(l => flat(l.a) && flat(l.b)); }
  private movable(b: Body) { return this.loose(b) && (this.stuck.get(b.id) ?? 0) < this.us.sim.tick && this.us.sim.tick - (this.stirred.get(b.id) ?? Infinity) > CALM && (!this.tied(b) || (isWooden(b) && (this.hung(b) || this.down(b)))); }
  private toll(id: string, gates: boolean) {
    const S = this.us.sim, b = S.body(id); if (gates && b?.kind === 'gate') return SHUT; if (!b || !this.movable(b)) return Infinity;
    return (this.tied(b) ? chopTime(b) * 2 : 4 + 3 / Math.min(DRAG, (2 * HAUL) / b.rb.mass())) / PACE / 4.5;
  }
  /** The cheapest way to the bell for people on this ground, if it begins with rubble. */
  private route(u: { x: number; z: number }, comp: number): Route | null {
    const S = this.us.sim, n = S.nav, t = S.tick, B = S.s.bell, had = this.routes.get(comp); if (had && t - had.at < 120) return had.breach.length ? had : null;
    let out: Route = { at: t, cells: [], breach: [], cost: 0 }; const c = n.cell(u.x, u.z), s = c < 0 ? c : n.nearestFree(c, 1); if (s < 0) return null; // not from where they stand, up against a stone
    if (S.bodies.some(b => this.movable(b))) for (const gates of [false, true]) {
      const memo = new Map<string, number>(), r = n.path(n.x(s), n.z(s), B[0], B[2], 1.05, 1, 7, { through: id => { let k = memo.get(id); if (k === undefined) memo.set(id, k = this.toll(id, gates)); return k; } });
      if (!r.ok || !r.breach.length) continue; const first = S.body(r.breach[0]); if (first && this.movable(first)) out = { at: t, cells: r.cells, breach: r.breach, cost: r.cost }; break;
    }
    this.routes.set(comp, out); return out.breach.length ? out : null;
  }
  /** The breach this would make, for the band to gather at. */
  outlook(who: Person): Plan | null {
    if (!this.us.list.some(u => this.willing(u))) return null; const n = this.us.sim.nav, r = this.route(who, this.W.at(who)); if (!r) return null;
    const c = r.cells[Math.max(0, r.cells.findIndex(c => n.blocked[1][c]) - 1)]; return { kind: 'clear', x: n.x(c), z: n.z(c), id: r.breach[0], eta: r.cost * PACE, why: label(r.breach[0]) };
  }
  private willing(u: Person) { return u.side === 'raid' && able(u) && u.state !== 'retreat' && !u.mem.ride && HAULERS.has(u.type); }

  // ---- choosing ----
  /** Rubble lying on top of this comes off first. */
  private top(b: Body): Body {
    const S = this.us.sim; for (let k = 0; k < 6; k++) { const p = S.pos(b), over = S.bodies.find(o => { if (o === b || !this.movable(o)) return false; const q = S.pos(o); if (q[1] < p[1] + 0.12 || q[1] > p[1] + 1.4) return false; const a = nearest(S, b, q), c = nearest(S, o, a); return Math.hypot(a[0] - c[0], a[2] - c[2]) < 0.12 && Math.abs(a[1] - c[1]) < 0.15; }); if (!over) break; b = over; }
    return b;
  }
  private hands(b: Body, but?: Person) { return this.us.list.filter(o => o !== but && o.mem.job === 'clear' && o.mem.piece === b.id && able(o)); }
  /** Takes up a piece that is in the way, or carries on with the one in hand. */
  think(u: Person): boolean {
    const S = this.us.sim, W = this.W, n = S.nav, t = S.tick; if (!HAULERS.has(u.type) && !(u.type === 'captain' && !this.us.list.some(o => this.willing(o)))) return false;
    if (W.plan.kind === 'chop' || W.plan.kind === 'ladder') return false; // quicker, and they are at it
    if (u.mem.job === 'clear') {
      const b = S.body(u.mem.piece as string), g = u.goal, l = g && W.laneAt(g.x, g.z); if (l) { W.muster(u, `Standing off the rubble until ${label(l.id)} has shot`); u.mem.job = 'muster'; u.mem.sweep = t + 60; return true; }
      if (b && this.movable(b) && (this.hauls.has(b.id) || t - (u.mem.chose as number) < 480)) return true; u.mem.job = '';
    }
    if (t < Number(u.mem.sweep ?? 0)) return false; u.mem.sweep = t + 40 + (u.seed % 20);
    const comp = W.at(u), r = comp ? this.route(u, comp) : null; if (!r) return false;
    const list = [...new Set(r.breach.slice(0, 4).map(id => S.body(id)).filter((b): b is Body => !!b && this.movable(b)).map(b => this.top(b)))]
      .map((b, i) => { const k = this.hands(b, u).length, need = Math.ceil(b.rb.mass() / HEAVE); return { b, k, s: i + (k < need && k ? -9 : k * 1.5) }; }).filter(e => e.k < HANDS).sort((a, b) => a.s - b.s);
    for (const { b } of list) {
      const p = S.pos(b); if (W.laneAt(p[0], p[2])) continue; const h = this.hauls.get(b.id), d = Math.hypot(u.x - p[0], u.z - p[2]) || 1, a = h ? Math.hypot(h.to[0] - p[0], h.to[2] - p[2]) || 1 : 1, near: V3 = h ? [p[0] + (h.to[0] - p[0]) / a, 0, p[2] + (h.to[2] - p[2]) / a] : [p[0] + (u.x - p[0]) / d, 0, p[2] + (u.z - p[2]) / d];
      const was = u.mem.job; u.mem.job = 'clear'; const c = W.beside(u, b, near, k => W.comp[k] === comp); if (c < 0) { u.mem.job = was; continue; }
      u.mem.piece = b.id; u.mem.chose = t; this.us.go(u, { x: n.x(c), z: n.z(c), r: 0.2, why: `Going to clear ${label(b.id)}` }, {}); this.us.note(u, 'breach', `Going to clear ${label(b.id)} out of the way`);
      if (t - this.told > 900) { this.told = t; S.emit('muster', u.id, 'Raiders are clearing the rubble', p, { other: b.id, inferred: `${label(b.id)} lies in the only way in` }); }
      return true;
    }
    return false;
  }

  // ---- doing ----
  act(u: Person) {
    const S = this.us.sim, b = S.body(u.mem.piece as string); if (!b || b.gone) return; const q = nearest(S, b, [u.x, u.y, u.z]), d = Math.hypot(q[0] - u.x, q[2] - u.z); u.face = q; if (d > 1.25) return;
    if (this.tied(b)) {
      this.us.root(u); this.us.note(u, 'breach', `Hacking ${label(b.id)} loose`);
      this.us.swing(u, 58, ANIM.strike, () => { S.exchange({ tick: S.tick, from: u.b.slot, to: b.slot, result: 'chop', bash: false, pos: q }); S.damage(b, (0.45 / chopTime(b, 0)) * S.T.chopRate, u.id, 'Hacked loose', q); }); return;
    }
    const h = this.hauls.get(b.id) ?? this.begin(u, b); if (!h) return; const need = Math.ceil(b.rb.mass() / HEAVE);
    u.mem.hauls = 1; u.pose = ANIM.push; u.poseT = (S.tick % 80) / 80; this.us.note(u, 'breach', this.hands(b).length < need ? `Waiting for help with ${label(b.id)}` : `Dragging ${label(b.id)} aside`);
  }
  private begin(u: Person, b: Body): Haul | null {
    const to = this.dump(u, b), S = this.us.sim; if (!to) { this.stuck.set(b.id, S.tick + 600); return null; }
    const groups = this.resting.get(b) ?? b.col.collisionGroups(); this.resting.delete(b); const h: Haul = { b, to, since: S.tick, mark: S.pos(b), looked: S.tick, groups };
    b.col.setCollisionGroups(APART); b.rb.setGravityScale(0.35, true); b.shifted = true; this.hauls.set(b.id, h); return h;
  }
  /** Where to leave it: near, on their own side, and off the way in. */
  private dump(u: Person, b: Body): V3 | null {
    const S = this.us.sim, n = S.nav, W = this.W, comp = W.at(u), r = this.routes.get(comp), p = S.pos(b), s = n.cell(u.x, u.z), k = Math.ceil(FAR / CELL); if (s < 0) return null; const from = n.nearestFree(s, 1);
    const way = (r?.cells ?? []).filter((_, i) => i % 2 === 0).map(c => [n.x(c), n.z(c)]).filter(q => Math.hypot(q[0] - p[0], q[1] - p[2]) < FAR + 2), taken = [...this.hauls.values()].map(h => h.to); let best = -1, bs = 1e9;
    for (let dj = -k; dj <= k; dj += 2) for (let di = -k; di <= k; di += 2) {
      const i = (s % n.w) + di, j = ((s / n.w) | 0) + dj, c = j * n.w + i; if (i < 2 || j < 2 || i >= n.w - 2 || j >= n.d - 2 || n.blocked[1][c] || W.comp[c] !== comp) continue; const x = n.x(c), z = n.z(c), d = Math.hypot(x - p[0], z - p[2]); if (d < 1.2 || d > FAR) continue;
      let off = 9; for (const q of way) off = Math.min(off, Math.hypot(q[0] - x, q[1] - z)); for (const q of taken) off = Math.min(off, Math.hypot(q[0] - x, q[2] - z) + 0.4);
      const w = d + 12 * Math.max(0, 1.6 - off) + Math.min(4, W.risk(x, z)); if (w < bs && n.clear(from, c, 1)) { bs = w; best = c; }
    }
    return best < 0 ? null : [n.x(best), 0, n.z(best)];
  }
  /** The way has to be looked over again. What was known of it still says where not to leave things. */
  private again() { for (const r of this.routes.values()) r.at = -999; }
  private end(h: Haul) { this.hauls.delete(h.b.id); if (h.b.gone) return; h.b.rb.setGravityScale(1, true); const q = h.b.rb.linvel(); h.b.rb.setLinvel({ x: 0, y: Math.min(0, q.y), z: 0 }, true); h.b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true); this.resting.set(h.b, h.groups); for (const o of this.hands(h.b)) { o.mem.job = ''; o.mem.sweep = 0; o.mem.chose = 0; } }
  /** Every tick, before anybody walks: moves what is being dragged and keeps those who drag it at its side. */
  before() {
    const S = this.us.sim, t = S.tick;
    if (t % 12 === 5) for (const b of S.bodies) if (this.loose(b) && (!this.stirred.has(b.id) || (!b.rb.isSleeping() && Math.hypot(...arr(b.rb.linvel())) > 0.5 && !this.hands(b).length))) this.stirred.set(b.id, t < SETTLE ? -CALM * 2 : t); // what lay there from the start has lain long enough
    for (const u of this.us.list) if (u.mem.hauls && (u.mem.job !== 'clear' || !able(u) || !this.hauls.has(u.mem.piece as string))) { u.mem.hauls = 0; u.seat = null; }
    for (const [b, groups] of this.resting) if (b.gone) this.resting.delete(b); else if (!this.us.list.some(u => { if (u.b.gone) return false; const q = nearest(S, b, [u.x, u.y, u.z]); return Math.hypot(q[0] - u.x, q[2] - u.z) < u.r + 0.03 && Math.abs(q[1] - u.y) < u.hh + u.r; })) { b.col.setCollisionGroups(groups); this.resting.delete(b); }
    for (const h of [...this.hauls.values()]) {
      const b = h.b; if (b.gone) { this.end(h); this.again(); continue; } const on = this.us.list.filter(u => u.mem.hauls && u.mem.piece === b.id), p = S.pos(b), dx = h.to[0] - p[0], dz = h.to[2] - p[2], d = Math.hypot(dx, dz);
      if (!on.length || d < 0.25 || b.fire > 0.1 || t - h.since > 40 * HZ) { this.end(h); this.again(); continue; }
      const m = b.rb.mass(), q = b.rb.linvel();
      if (on.length >= Math.ceil(m / HEAVE)) { const s = Math.min(DRAG, (HAUL * on.length) / m, d * 2), w = b.rb.angvel(); const caught = t - h.looked > HZ && Math.hypot(p[0] - h.mark[0], p[2] - h.mark[2]) < 0.2; /* caught on what it lies against: lever it up */ b.rb.setLinvel(v([(dx / d) * s, caught ? 0.4 : clamp(q.y, -1.2, 0.4), (dz / d) * s]), true); b.rb.setAngvel({ x: w.x * 0.9, y: w.y * 0.9, z: w.z * 0.9 }, true); }
      if (t - h.looked >= 3 * HZ) { const moved = Math.hypot(p[0] - h.mark[0], p[2] - h.mark[2]); if (moved < 0.2 && on.length >= Math.ceil(m / HEAVE)) { this.stuck.set(b.id, t + 900); this.end(h); this.again(); continue; } h.mark = p; h.looked = t; }
      // in front of it, side by side, walking backwards
      on.forEach((u, i) => { const side = (i - (on.length - 1) / 2) * 0.62, ax = dx / d, az = dz / d, e = nearest(S, b, [p[0] + ax * 4 + az * side, p[1], p[2] + az * 4 - ax * side]), out = (e[0] - p[0]) * ax + (e[2] - p[2]) * az + 0.42; u.seat = [p[0] + ax * out + az * side, 0, p[2] + az * out - ax * side]; });
    }
  }
}
