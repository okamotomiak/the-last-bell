// Raiders who find the way shut by loose rubble drag it aside. See "Raider thinking" in DESIGN.md.
// Loose means it has come down already: spent traps, fallen walls, wrecks and stones that were thrown. What still stands is for axes, ladders and engines.
import { label, type Q4, type V3 } from './model.ts';
import { ANIM, HZ, SETTLE } from './tune.ts';
import { arr, axisQ, clamp, qa, qmul, qo, rot, v, yawQ } from './math.ts';
import { CELL } from './nav.ts';
import { isPiece, isWooden, type Body } from './sim.ts';
import { chopTime, nearest, PACE, type Plan, type War } from './raiders.ts';
import { able, type Person, type Units } from './units.ts';

/** What one of them moves, in kg: held in his arms and walked off with, or dragged along the ground with his heels in it. A great stone is 473 kg, a post 181. */
const STRONG: Partial<Record<Person['type'], [hold: number, drag: number]>> = { orc: [85, 320], torch: [40, 160], imp: [25, 90], chainFiend: [85, 320], hellsmith: [70, 260] }, MAN: [number, number] = [50, 190];
export const strength = (u: Person) => STRONG[u.type] ?? MAN;
/** As many as find a hold on one piece. */
const HANDS = 6;
/** Fastest anything is dragged, m/s, how fast it goes when it takes all they have, and how far out they may take it. */
const DRAG = 0.75, CRAWL = 0.3, FAR = 9;
/** With this many times the strength it takes, more hands make it no faster. */
const ENOUGH = 2;
/** Ticks from one heave to the next. */
export const HEAVE = 90;
/** Ticks to pick up something light, how much of that has gone when it leaves the ground, and ticks to put it down. */
const PICK = 66, GRIPS = 0.45, PUT = 36;
/** How fast a crew this strong drags so many kg. With strength to spare it slides along steadily. At the limit it comes in heaves, and not at all if it is too much for them. */
export function dragged(kg: number, crew: number, tick = -1) {
  const r = crew / kg; if (r < 1) return 0; const s = Math.min(DRAG, CRAWL * r ** 1.3), w = clamp(2.5 / r - 1.25, 0, 1);
  return tick < 0 ? s : s * (1 + w * Math.sin((2 * Math.PI * (tick % HEAVE)) / HEAVE));
}
/** What a closed gate counts for, per cell, when nobody has brought an axe: worth clearing up to, but not if there is another way. */
const SHUT = 60;
/** Ticks that something has to lie still before anybody lays hands on it. */
const CALM = 4 * HZ;
/** Everything but people: a dragged stone does not run over those who drag it. */
const APART = 0xfffefffe;
/** Not archers or animals, nor those with a trade of their own. The captain only lends a hand when nobody else is left. */
const HAULERS = new Set(['footman', 'axeman', 'shield', 'ladder', 'crew', 'mason', 'orc', 'torch', 'pikeman', 'imp', 'chainFiend', 'hellsmith']);

const ease = (u: number) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
/** Part of the way from one turn to another, the short way round. */
const blend = (a: Q4, b: Q4, k: number): Q4 => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, q = a.map((x, i) => x + (b[i] * s - x) * k), l = Math.hypot(...q) || 1; return q.map(x => x / l) as Q4; };

interface Route { at: number; cells: number[]; /** what lies in the way, in order. Empty when clearing will not help */ breach: string[]; cost: number }
interface Haul { b: Body; to: V3; since: number; /** where it was when last looked at, to see whether it moves */ mark: V3; /** where it lay, and which way is straight out from there */ from: V3; out: [number, number]; /** the way in, that it has to be off before they let go */ line: number[][]; /** there have been enough of them to shift it */ going?: boolean; /** how far it is out of where it lay, 0 to 1 */ free: number; looked: number; groups: number; /** in one man's arms, and since when he has been putting it down */ by?: Person; q?: Q4; /** whether it comes round with its other end to his left */ turned?: boolean; down?: number }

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
  /** All that the strongest who can get to one piece there could drag between them. */
  private crew(comp: number) { return this.us.list.filter(u => this.willing(u) && this.W.at(u) === comp).map(u => strength(u)[1]).sort((a, b) => b - a).slice(0, HANDS).reduce((a, b) => a + b, 0); }
  /** What those at it now can drag. */
  private pull(on: Person[]) { return on.reduce((a, u) => a + strength(u)[1], 0); }
  private toll(id: string, gates: boolean, crew: number) {
    const S = this.us.sim, b = S.body(id); if (gates && b?.kind === 'gate') return SHUT; if (!b || !this.movable(b)) return Infinity;
    if (this.tied(b)) return (chopTime(b) * 2) / PACE / 4.5; const s = dragged(b.rb.mass(), crew); // too heavy for all of them together: it stays where it is
    return s ? (4 + 3 / s) / PACE / 4.5 : Infinity;
  }
  /** The cheapest way to the bell for people on this ground, if it begins with rubble. */
  private route(u: { x: number; z: number }, comp: number): Route | null {
    const S = this.us.sim, n = S.nav, t = S.tick, B = S.s.bell, had = this.routes.get(comp); if (had && t - had.at < 120) return had.breach.length ? had : null;
    let out: Route = { at: t, cells: [], breach: [], cost: 0 }; const c = n.cell(u.x, u.z), s = c < 0 ? c : n.nearestFree(c, 1); if (s < 0) return null; // not from where they stand, up against a stone
    const crew = this.crew(comp); if (S.bodies.some(b => this.movable(b))) for (const gates of [false, true]) {
      const memo = new Map<string, number>(), r = n.path(n.x(s), n.z(s), B[0], B[2], 1.05, 1, 7, { through: id => { let k = memo.get(id); if (k === undefined) memo.set(id, k = this.toll(id, gates, crew)); return k; } });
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
      const b = S.body(u.mem.piece as string), held = b && this.haul(b.id)?.by; if (held === u) return true;
      const g = u.goal, l = g && W.laneAt(g.x, g.z); if (l) { W.muster(u, `Standing off the rubble until ${label(l.id)} has shot`); u.mem.job = 'muster'; u.mem.sweep = t + 60; return true; }
      if (b && !held && this.movable(b) && (this.hauls.has(b.id) || t - (u.mem.chose as number) < 480)) return true; u.mem.job = '';
    }
    if (t < Number(u.mem.sweep ?? 0)) return false; u.mem.sweep = t + 40 + (u.seed % 20);
    const comp = W.at(u), r = comp ? this.route(u, comp) : null; if (!r) return false; const crew = this.crew(comp);
    const list = [...new Set(r.breach.slice(0, 4).map(id => S.body(id)).filter((b): b is Body => !!b && this.movable(b)).map(b => this.top(b)))]
      .map((b, i) => { const on = this.hands(b, u), k = on.length, m = b.rb.mass(), pull = this.pull(on), short = pull < m; return { b, k, m, pull, s: i + (short && k ? -9 : k * 1.5) }; }).filter(e => e.k < HANDS && (this.tied(e.b) || e.m <= crew) && !(e.k && (this.light(e.b) || (!this.tied(e.b) && e.pull >= ENOUGH * e.m)))).sort((a, b) => a.s - b.s);
    for (const { b } of list) {
      const p = S.pos(b); if (W.laneAt(p[0], p[2])) continue; const h = this.haul(b.id), d = Math.hypot(u.x - p[0], u.z - p[2]) || 1, w = h && this.way(h), a = h && this.behind(h, u) ? -1 : 1, near: V3 = w ? [p[0] + w[0] * a, 0, p[2] + w[1] * a] : [p[0] + (u.x - p[0]) / d, 0, p[2] + (u.z - p[2]) / d];
      const was = u.mem.job; u.mem.job = 'clear'; const c = W.beside(u, b, near, k => W.comp[k] === comp); if (c < 0) { u.mem.job = was; continue; }
      u.mem.piece = b.id; u.mem.chose = t; this.us.go(u, { x: n.x(c), z: n.z(c), r: 0.2, why: `Going to clear ${label(b.id)}` }, {}); this.us.note(u, 'breach', `Going to clear ${label(b.id)} out of the way`);
      if (t - this.told > 900) { this.told = t; S.emit('muster', u.id, 'Raiders are clearing the rubble', p, { other: b.id, inferred: `${label(b.id)} lies in the only way in` }); }
      return true;
    }
    return false;
  }

  /** What is being done with the piece of this name, unless it has just broken under their hands. */
  private haul(id: string) { const h = this.hauls.get(id); return h && !h.b.gone ? h : undefined; }
  /** With his hands full. Even if the way has opened, a crew takes what it is dragging well aside before it lets go. */
  busy(u: Person) {
    const h = u.mem.hauls && u.mem.job === 'clear' ? this.haul(u.mem.piece as string) : undefined; if (!h) return false; if (h.by) return h.by === u;
    const p = this.us.sim.pos(h.b), t = this.us.sim.tick; return !!h.going && t - h.since < 20 * HZ && h.line.some(q => Math.hypot(q[0] - p[0], q[1] - p[2]) < 1.15);
  }
  /** Something one man picks up and carries off, and nobody has to help him with it. */
  private light(b: Body) { return b.rb.mass() <= MAN[0]; }
  /** Whether the next one had better push from behind: when there is room there, and more of them pull than push. */
  private behind(h: Haul, u: Person) {
    const n = this.us.sim.nav, p = this.us.sim.pos(h.b), [wx, wz] = this.way(h), on = this.hands(h.b, u).filter(o => o.mem.hauls), back = on.filter(o => o.mem.hauls === 2).length; if (on.length < 2 || back * 2 >= on.length) return false;
    const c = n.cell(p[0] - wx * 0.95, p[2] - wz * 0.95); return c >= 0 && !n.blocked[1][c] && this.W.comp[c] === this.W.at(u);
  }

  // ---- doing ----
  act(u: Person) {
    const S = this.us.sim, b = S.body(u.mem.piece as string); if (!b || b.gone) return; if (this.haul(b.id)?.by === u) return this.carry(u, this.haul(b.id)!); const q = nearest(S, b, [u.x, u.y, u.z]), d = Math.hypot(q[0] - u.x, q[2] - u.z); u.face = q; if (d > 1.25) return;
    if (this.tied(b)) {
      this.us.root(u); this.us.note(u, 'breach', `Hacking ${label(b.id)} loose`);
      this.us.swing(u, 58, ANIM.strike, () => { S.exchange({ tick: S.tick, from: u.b.slot, to: b.slot, result: 'chop', bash: false, pos: q }); S.damage(b, (0.45 / chopTime(b, 0)) * S.T.chopRate, u.id, 'Hacked loose', q); }); return;
    }
    const h = this.haul(b.id) ?? this.begin(u, b); if (!h) return; if (h.by === u) return this.carry(u, h); if (h.by) { u.mem.job = ''; return; }
    if (!u.mem.hauls) { const p = S.pos(b), w = this.way(h); u.mem.hauls = (u.x - p[0]) * w[0] + (u.z - p[2]) * w[1] < 0 ? 2 : 1; }
    // Everybody at it heaves together.
    const on = this.hands(b).filter(o => o.mem.hauls), m = b.rb.mass(), name = label(b.id); u.pose = ANIM.push; u.poseT = (S.tick % HEAVE) / HEAVE;
    this.us.note(u, 'breach', this.pull(on) < m ? `${name} is too heavy for ${on.length > 1 ? `${on.length} of them` : 'one'}, needs more hands` : u.mem.hauls === 2 ? `Pushing ${name} aside` : `Dragging ${name} aside`);
  }
  private begin(u: Person, b: Body): Haul | null {
    const to = this.dump(u, b), S = this.us.sim; if (!to) { this.stuck.set(b.id, S.tick + 600); return null; }
    const groups = this.resting.get(b) ?? b.col.collisionGroups(); this.resting.delete(b); const p = S.pos(b), h: Haul = { b, to, since: S.tick, mark: p, from: p, out: this.outward(u, p), line: this.line(u, p), free: 0, looked: S.tick, groups };
    if (b.rb.mass() <= strength(u)[0] && !this.hands(b, u).some(o => o.mem.hauls)) { h.by = u; h.q = qa(b.rb.rotation()); b.shifted = true; u.mem.hauls = 3; this.hauls.set(b.id, h); return h; }
    b.col.setCollisionGroups(APART); b.rb.setGravityScale(0.8, true); b.shifted = true; this.hauls.set(b.id, h); return h;
  }
  /** The way in, near one piece of it. */
  private line(u: Person, p: V3) { const n = this.us.sim.nav; return (this.routes.get(this.W.at(u))?.cells ?? []).filter((_, i) => i % 2 === 0).map(c => [n.x(c), n.z(c)]).filter(q => Math.hypot(q[0] - p[0], q[1] - p[2]) < FAR + 2); }
  /** The way they came in, as seen from what lies in it. */
  private outward(u: Person, p: V3): [number, number] {
    const n = this.us.sim.nav, r = this.routes.get(this.W.at(u)), near = (r?.cells ?? []).filter(c => { const d = Math.hypot(n.x(c) - p[0], n.z(c) - p[2]); return d > 0.7 && d < 1.8 && this.W.comp[c] === this.W.at(u); });
    let x = u.x - p[0], z = u.z - p[2]; if (near.length) { x = near.reduce((a, c) => a + n.x(c), 0) / near.length - p[0]; z = near.reduce((a, c) => a + n.z(c), 0) / near.length - p[2]; } const d = Math.hypot(x, z) || 1; return [x / d, z / d];
  }
  /** Once it is out in the open, something long swings round behind those who drag it by the end. */
  private trail(h: Haul, x: number, z: number) {
    const d = h.b.dims, long = h.b.kind === 'log' ? 1 : d.indexOf(Math.max(...d)), other = h.b.kind === 'log' ? d[0] * 2 : Math.max(...d.filter((_, i) => i !== long)); if (h.b.kind === 'boulder' || d[long] < other * 2) return 0;
    const a = rot(qa(h.b.rb.rotation()), [+(long === 0), +(long === 1), +(long === 2)]), l = Math.hypot(a[0], a[2]); if (l < 0.5) return 0; const s = a[0] * x + a[2] * z < 0 ? -1 : 1; return 0.3 * h.free * s * (a[2] * x - a[0] * z) / l;
  }
  /** They do not let it tumble: the turn that brings it back on to the side it is nearest to lying on. */
  private level(b: Body): [number, number] {
    const q = qa(b.rb.rotation()); let up: V3 = [0, 1, 0]; for (const a of [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as V3[]) { const w = rot(q, a); if (Math.abs(w[1]) > Math.abs(up[1]) || a[0]) up = w; }
    const s = up[1] < 0 ? -0.25 : 0.25; return b.kind === 'log' || b.kind === 'boulder' ? [0, 0] : [-up[2] * s, up[0] * s];
  }
  /** Straight out first, so that it does not catch on what stands beside it and there is room for those in front, and then round to where it is to lie. */
  private way(h: Haul): [x: number, z: number, left: number] {
    const p = this.us.sim.pos(h.b), x = h.to[0] - p[0], z = h.to[2] - p[2], d = Math.hypot(x, z) || 1, k = h.free = Math.max(h.free, ease(((p[0] - h.from[0]) * h.out[0] + (p[2] - h.from[2]) * h.out[1] - 0.35) / 0.8)), a = h.out[0] + (x / d - h.out[0]) * k, b = h.out[1] + (z / d - h.out[1]) * k, l = Math.hypot(a, b); return l < 0.2 ? [x / d, z / d, d] : [a / l, b / l, d];
  }
  /** Stoops for it, walks off with it in his arms and puts it down. */
  private carry(u: Person, h: Haul) {
    const S = this.us.sim, t = S.tick, b = h.b, m = b.rb.mass(), name = label(b.id), up = t - h.since, off = Math.hypot(h.to[0] - u.x, h.to[2] - u.z); u.pose = ANIM.push; u.mem.hauls = 3;
    if (up < PICK) { const q = nearest(S, b, [u.x, u.y, u.z]), d = Math.hypot(u.x - q[0], u.z - q[2]) || 1; if (up < PICK * GRIPS) u.seat = [q[0] + ((u.x - q[0]) / d) * 0.42, 0, q[2] + ((u.z - q[2]) / d) * 0.42]; /* right up to it */ else { u.seat = null; this.us.root(u); } u.face = S.pos(b); u.poseT = (up / PICK) * 0.3; this.us.note(u, 'breach', `Picking up ${name}`); return; }
    u.seat = null; if (h.down === undefined && (off < 0.75 || up > 14 * HZ || (up > PICK + 60 && !u.path.length))) h.down = t;
    if (h.down !== undefined) { this.us.root(u); u.face = null; u.poseT = Math.min(0.99, 0.7 + ((t - h.down) / PUT) * 0.29); this.us.note(u, 'breach', `Putting ${name} down`); return; }
    u.face = null; u.poseT = 0.5; u.mem.laden = 1 - 0.45 * clamp(m / strength(u)[0], 0, 1); this.us.go(u, { x: h.to[0], z: h.to[2], r: 0.4, why: `Carrying ${name} off` }, {}); this.us.note(u, 'breach', `Carrying ${name} off`);
  }
  /** Moves what he has in his arms along with him: from where it lay up to his belly, and down again before his feet. */
  private bear(h: Haul) {
    const S = this.us.sim, t = S.tick, u = h.by!, b = h.b, up = t - h.since; if (up < PICK * GRIPS) return true;
    if (!b.held) { b.held = true; h.groups = this.resting.get(b) ?? b.col.collisionGroups(); this.resting.delete(b); b.col.setCollisionGroups(0); b.rb.setGravityScale(0, true); h.mark = S.pos(b); this.again(); }
    const rise = clamp((up / PICK - GRIPS) / (1 - GRIPS), 0, 1), k = ease(rise), clear = 0.2 * Math.sin(Math.PI * rise) /* round him, not through him */, low = h.down === undefined ? 0 : ease((t - h.down) / PUT), d = b.dims, r: V3 = b.kind === 'boulder' ? [d[0], d[0], d[0]] : b.kind === 'log' ? [d[0], d[1] / 2, d[0]] : [d[0] / 2, d[1] / 2, d[2] / 2];
    // its longest side across him, the thinnest against his chest
    const long = r.indexOf(Math.max(...r)), flat: Q4 = long === 1 ? axisQ([0, 0, 1], Math.PI / 2) : long === 2 ? axisQ([0, 1, 0], Math.PI / 2) : [0, 0, 0, 1], tall = long === 1 ? r[0] : r[1], deep = long === 2 ? r[0] : r[2], out = deep + 0.27;
    const y = this.us.feet(u) + (1.02 * (1 - low) + (tall + 0.04) * low), to: V3 = [u.x + Math.sin(u.yaw) * (out + 0.12 * low + clear), y, u.z + Math.cos(u.yaw) * (out + 0.12 * low + clear)], across = (turned: boolean) => qmul(yawQ(u.yaw + (turned ? Math.PI : 0)), flat), near = (q: Q4) => Math.abs(q.reduce((a, x, i) => a + x * h.q![i], 0));
    h.turned ??= near(across(true)) > near(across(false)); const q = blend(h.q!, across(h.turned), ease(rise * 1.5)); // the short way round
    b.rb.setTranslation(v([h.mark[0] + (to[0] - h.mark[0]) * k, h.mark[1] + (to[1] - h.mark[1]) * k, h.mark[2] + (to[2] - h.mark[2]) * k]), true); b.rb.setRotation(qo(q), true); b.rb.setLinvel({ x: u.vx, y: 0, z: u.vz }, true); b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    return h.down === undefined || t - h.down < PUT;
  }
  /** Where to leave it: near, on their own side, and off the way in. */
  private dump(u: Person, b: Body): V3 | null {
    const S = this.us.sim, n = S.nav, W = this.W, comp = W.at(u), p = S.pos(b), s = n.cell(u.x, u.z), k = Math.ceil(FAR / CELL); if (s < 0) return null; const from = n.nearestFree(s, 1);
    const way = this.line(u, p), taken = [...this.hauls.values()].map(h => h.to); let best = -1, bs = 1e9;
    for (let dj = -k; dj <= k; dj += 2) for (let di = -k; di <= k; di += 2) {
      const i = (s % n.w) + di, j = ((s / n.w) | 0) + dj, c = j * n.w + i; if (i < 2 || j < 2 || i >= n.w - 2 || j >= n.d - 2 || n.blocked[1][c] || W.comp[c] !== comp) continue; const x = n.x(c), z = n.z(c), d = Math.hypot(x - p[0], z - p[2]); if (d < 1.2 || d > FAR) continue;
      let off = 9; for (const q of way) off = Math.min(off, Math.hypot(q[0] - x, q[1] - z)); for (const q of taken) off = Math.min(off, Math.hypot(q[0] - x, q[2] - z) + 0.4);
      const w = d + 12 * Math.max(0, 1.6 - off) + Math.min(4, W.risk(x, z)); if (w < bs && n.clear(from, c, 1)) { bs = w; best = c; }
    }
    return best < 0 ? null : [n.x(best), 0, n.z(best)];
  }
  /** The way has to be looked over again. What was known of it still says where not to leave things. */
  private again() { for (const r of this.routes.values()) r.at = -999; }
  private end(h: Haul) {
    this.hauls.delete(h.b.id); if (h.by) { const u = h.by; u.mem.hauls = u.mem.laden = 0; u.seat = null; u.mem.job = ''; u.mem.sweep = 0; h.b.held = undefined; if (!h.b.gone) this.stirred.set(h.b.id, this.us.sim.tick); }
    if (h.b.gone) return; h.b.rb.setGravityScale(1, true); const q = h.b.rb.linvel(); h.b.rb.setLinvel({ x: 0, y: Math.min(0, q.y), z: 0 }, true); h.b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true); h.b.col.setCollisionGroups(APART); this.resting.set(h.b, h.groups);
    for (const o of this.hands(h.b)) { o.mem.job = ''; o.mem.sweep = 0; o.mem.chose = 0; }
  }
  /** Every tick, before anybody walks: moves what is being dragged and keeps those who drag it at its side. */
  before() {
    const S = this.us.sim, W = this.W, t = S.tick;
    if (t % 12 === 5) for (const b of S.bodies) if (this.loose(b) && (!this.stirred.has(b.id) || (!b.rb.isSleeping() && Math.hypot(...arr(b.rb.linvel())) > 0.5 && !this.hands(b).length))) this.stirred.set(b.id, t < SETTLE ? -CALM * 2 : t); // what lay there from the start has lain long enough
    for (const u of this.us.list) if (u.mem.hauls && (u.mem.job !== 'clear' || !able(u) || !this.hauls.has(u.mem.piece as string))) { u.mem.hauls = u.mem.laden = 0; u.seat = null; }
    for (const [b, groups] of this.resting) if (b.gone) this.resting.delete(b); else if (!this.us.list.some(u => { if (u.b.gone) return false; const q = nearest(S, b, [u.x, u.y, u.z]); return Math.hypot(q[0] - u.x, q[2] - u.z) < u.r + 0.03 && Math.abs(q[1] - u.y) < u.hh + u.r; })) { b.col.setCollisionGroups(groups); this.resting.delete(b); }
    for (const h of [...this.hauls.values()]) {
      const b = h.b; if (b.gone) { this.end(h); this.again(); continue; }
      if (h.by) { if (!able(h.by) || h.by.mem.job !== 'clear' || h.by.mem.piece !== b.id || b.fire > 0.1 || !this.bear(h)) { this.end(h); this.again(); } continue; }
      const on = this.us.list.filter(u => u.mem.hauls && u.mem.piece === b.id), p = S.pos(b), [wx, wz, d] = this.way(h);
      if (!on.length || d < 0.35 || b.fire > 0.1 || t - h.since > 40 * HZ) { this.end(h); this.again(); continue; }
      const m = b.rb.mass(), q = b.rb.linvel(), crew = this.pull(on);
      if (crew < m && t - h.looked > 5 * HZ && (this.crew(W.at(on[0])) < m || (t - h.since > 9 * HZ && this.hands(b).length <= on.length))) { this.stuck.set(b.id, t + 600); this.end(h); this.again(); continue; } // those who could have helped are gone, or there is no room for them
      if (crew < m && h.going) { this.end(h); this.again(); continue; } // somebody let go
      if (crew >= m) { if (!h.going) { h.going = true; h.mark = p; h.looked = h.since = t; } const close = on.some(u => u.mem.hauls === 1 && u.seat && (u.seat[0] - u.x) * wx + (u.seat[2] - u.z) * wz > 0.2); /* it would run into their shins: they step back first */ const s = Math.min(dragged(m, crew, t), d * 2) * (close ? 0.3 : 1), w = b.rb.angvel(); const caught = t - h.looked > HZ && Math.hypot(p[0] - h.mark[0], p[2] - h.mark[2]) < 0.2; /* caught on what it lies against: lever it up */ b.rb.setLinvel(v([wx * s, caught ? 0.4 : clamp(q.y, -2.2, 0.4), wz * s]), true); const lie = this.level(b); b.rb.setAngvel({ x: w.x * 0.9 + lie[0], y: w.y * 0.9 + this.trail(h, wx, wz) * s, z: w.z * 0.9 + lie[1] }, true); }
      if (t - h.looked >= 3 * HZ) { const moved = Math.hypot(p[0] - h.mark[0], p[2] - h.mark[2]); if (moved < 0.2 && crew >= m) { this.stuck.set(b.id, t + 900); this.end(h); this.again(); continue; } if (crew >= m) { h.mark = p; h.looked = t; } }
      // Those in front of it walk backwards, side by side. Those behind it push.
      for (const back of [false, true]) {
        const row = on.filter(u => (u.mem.hauls === 2) === back), ax = back ? -wx : wx, az = back ? -wz : wz, gap = row.length > 2 ? 0.48 : 0.56;
        row.sort((a, b) => a.x * az - a.z * ax - b.x * az + b.z * ax || a.i - b.i); // nobody crosses over to the other side
        row.forEach((u, i) => { const side = (i - (row.length - 1) / 2) * gap, e = nearest(S, b, [p[0] + ax * 4 + az * side, p[1], p[2] + az * 4 - ax * side]), out = (e[0] - p[0]) * ax + (e[2] - p[2]) * az + (back ? 0.5 : 0.43); u.seat = [p[0] + ax * out + az * side, 0, p[2] + az * out - ax * side]; });
      }
    }
  }
}
