// Sappers under a wall: they dig a hole out in the open, go down it, drive a gallery to the foot of the wall, prop it up, and burn the props.
// While they dig anyone can shoot them. Once they are down nobody can: the hole itself has to go, filled in by a mason or caved in by a heavy
// stone. Whoever is inside then stays there. Or your own soldiers climb down after them and settle it in the gallery, see `delve` and `below`.
import { inRect, isBow, isBlade, label, type V3 } from './model.ts';
import { ANIM, HZ } from './tune.ts';
import { rot, v } from './math.ts';
import { isPiece, isRigid, type Body } from './sim.ts';
import { nearest } from './raiders.ts';
import { able, type Person, type Units } from './units.ts';
import { pillar } from './irregulars.ts';
import { chased } from './chase.ts';
import { called } from './duty.ts';
import { loaded } from './demolition.ts';
import { isMount } from './roster.ts';
import { flyer } from './air.ts';

/** Ticks of work for one man to dig the hole, to prop the gallery and for the props to burn through, and for a mason to fill it in. */
export const SAP = { dig: 10 * HZ, prop: 5 * HZ, burn: 5 * HZ, fill: 4 * HZ, stroke: 48, down: 40, sink: 22, gulps: 12 } as const;
/** Metres a second the gallery grows, how far out they start, how wide a stretch falls, and how near the mouth or the gallery a stone must land. */
export const GALLERY = { pace: .5, out: 5, wide: 1.25, mouth: 1.3, roof: .8, deep: 1.9 } as const;
/** Metres between the places two crews dig for, if there is room and at the least, between two posts, and from a gate to where a wall is dug at. */
export const APART = { wide: 6, least: 3.2, post: 1.5, gate: 1.8 } as const;
/** Your own men in a hole: how many at once, how near their post a hole must be for them to go in unasked, how near it an order has to land; then metres a second
 * on hands and knees, how far a blow reaches, the room each takes up, ticks between two on the ladder, and between two blows of yours and of a sapper. */
export const DELVE = { most: 3, near: 3, aim: 1.4, over: .7, pace: 1, reach: 1.05, room: .75, rungs: 26, blow: 60, pick: 72, parry: .4 } as const;
/** Down in a sapper's hole, on either side. Villagers hide in houses, which is something else. */
export const burrowed = (u: Person) => typeof u.mem.hidden === 'string' && u.mem.hidden.startsWith('hole-');
const NEVER = new Set(['mason', 'villager', 'zombie', 'warg']), DWARF = new Set(['vanguard', 'demolitionist']);
/** Whoever fights by hand, on his own feet, and is no bigger than a man. */
const suits = (us: Units, u: Person) => u.side === 'home' && able(u) && !u.b.animal && !isBow(u.type) && !NEVER.has(u.type) && !isMount(u.type) && !flyer(u) && u.size < 2 && !u.engine && !u.mem.ride && !u.climb && !u.leap && !loaded(u) && !us.high(u);
/** Ticks the digging stood still, because somebody had come down after them. */
const stood = (h: { holds?: [number, number][] }, t: number) => { let k = 0; for (const [a, b] of h.holds ?? []) k += Math.max(0, Math.min(t, b) - a); return k; };
const OPEN = 1e9;
const HELP = .6, CREW = 2, DOOR = /^(gate|bridge)/;

export interface Hole {
  id: string; /** the mouth */ at: V3; /** the foot of the wall */ to: V3; long: number; /** what stands there */ what: string;
  work: number; /** from when until when your own men were down there and nobody dug */ holds?: [number, number][]; /** ticks at which the first one went down, the props were in, and they were lit */ open: number; lit: number; fill: number; done: boolean; idle: number; /** when the ground gave way, and who dug there */ fell?: number; by?: string; /** the timber and gates that stood over the pit */ took?: Set<string>;
  /** for the recording that follows: when they broke ground, how it ended, and where a mason broke in from above */ from?: number; end?: number; how?: string; over?: V3; since?: number;
  /** great stones on their way down into the pit, past whatever they had jammed against */ sinks?: Body[];
}
/** What to dig at: its near foot, the place to come out under, and its name. */
interface Mark { p: V3; to: V3; what: string }
const flat = (p: V3): [number, number] => [p[0], p[2]];
/** The piece a splinter came off. */
const rootId = (id: string) => id.replace(/(\d)[a-z]+$/, '$1');
const gap = (a: { x: number; z: number }, x: number, z: number) => Math.hypot(a.x - x, a.z - z);
/** How far along its gallery has come, from 0 to 1. */
export const grown = (h: { open: number; long: number; holds?: [number, number][] }, t: number) => h.open < 0 ? 0 : Math.min(1, Math.max(0, t - h.open - SAP.down - stood(h, t)) / HZ * GALLERY.pace / h.long);

export class Saps {
  list: Hole[] = []; private us: Units; private n = 0; /** until when they take it that no wall was built that keeps them out */ private bare = 0;
  constructor(us: Units) { this.us = us; }
  private tell(h: Hole, step: NonNullable<import('./tune.ts').SimEvent['hole']>['step'], id: string, observed: string, at: V3, extra: { other?: string; inferred?: string } = {}, dug?: number) {
    const t = this.us.sim.tick; if (step === 'dig') { h.from = t; h.by = id; } else if (step === 'fill') { if (Math.hypot(at[0] - h.at[0], at[2] - h.at[2]) > .5) { h.over ??= at; h.since ??= t; } } else if (/fall|filled|crushed|left|cleared/.test(step)) { h.end = t; h.how = step; }
    this.us.sim.emit('mine', id, observed, at, { ...extra, hole: { id: h.id, step, at: h.at, to: h.to, ...(dug === undefined ? {} : { dug }) } });
  }
  /** A new recording has begun: tells it of the holes that are there. The oldest have grown over. */
  again() {
    this.list = [...this.list.filter(h => h.done && h.from !== undefined).slice(-8), ...this.list.filter(h => !h.done)];
    for (const h of this.list) if (h.from !== undefined) this.us.sim.emit('mine', h.id, '', h.at, { hole: { id: h.id, step: 'kept', at: h.at, to: h.to, dug: Math.min(1, h.work / SAP.dig), was: { from: h.from, open: h.open, lit: h.lit, holds: h.holds?.map(([a, b]) => [a, b]), end: h.end, how: h.how, over: h.over, since: h.since } } });
  }
  crew(h: Hole) { return this.us.list.filter(u => u.mem.hole === h.id && able(u) && u.state !== 'retreat'); }
  /** The sappers down in it, and your own men who went in after them. */
  inside(h: Hole) { return this.us.list.filter(u => u.side === 'raid' && u.mem.hidden === h.id && !u.b.gone && u.state !== 'down'); }
  ours(h: Hole) { return this.us.home.filter(u => u.mem.hidden === h.id && !u.b.gone && u.state !== 'down'); }

  // ---- choosing ----
  /** Where the ground is spoken for: holes being dug, and pits that have only just opened. */
  private taken() { const t = this.us.sim.tick; return this.list.filter(h => !h.done || (h.fell !== undefined && t - h.fell < 60 * HZ)); }
  /** Where to dig, and what for: a stretch of wall that nobody else is under, well away from the last one if there is room. A gate only when no
   * wall can be dug at. With the way open, the post that holds the most. */
  private choose(u: Person): (Mark & { at: V3 }) | null {
    const us = this.us, S = us.sim, taken = this.taken(), off: V3[] = [], clear = (p: V3, r: number) => taken.every(h => gap({ x: h.to[0], z: h.to[2] }, p[0], p[2]) >= r) && off.every(o => Math.hypot(o[0] - p[0], o[2] - p[2]) >= 1.5);
    if (!us.war.reach(u)) {
      const gates = !taken.some(h => !DOOR.test(h.what)), great = this.masonry(u), built = S.tick < this.bare ? null : this.wall(u, () => true, false); if (!built && S.tick >= this.bare) this.bare = S.tick + 5 * HZ; // nothing of wood or loose stone to go for: no need to look again at once
      for (const last of [false, true]) for (const r of taken.length ? [APART.wide, APART.least] : [0]) for (let k = 0; k < 3; k++) {
        const m = (built && clear(built.p, r) ? built : built && this.other(u, p => clear(p, r), r)) ?? great.find(g => g.tower <= +last && clear(g.to, r)) ?? (last && gates ? this.wall(u, p => clear(p, r), true) : null); if (!m) break;
        const at = this.spot(u, m.p); if (at) return { at, p: m.p, to: m.to, what: m.what }; off.push(m.p); // no ground to dig in before it: farther along
      }
    }
    const b = pillar(us, u, 24, b => clear(S.pos(b), APART.post) ? 1 : -1); if (!b) return null;
    const c = S.pos(b), p: V3 = [c[0], c[1] - b.dims[1] / 2, c[2]], at = this.spot(u, p); return at && { at, p, to: p, what: b.id };
  }
  /** Another stretch of what is built. When there is none left even close by, they stop looking for a while. */
  private other(u: Person, free: (p: V3) => boolean, r: number) { const m = this.wall(u, free, false); if (!m && r <= APART.least) this.bare = this.us.sim.tick + 5 * HZ; return m; }
  /** The foot of what is built and keeps them out, at the place that is least trouble to get to. */
  private wall(u: Person, free: (p: V3) => boolean, gate: boolean): Mark | null {
    const us = this.us, S = us.sim, n = S.nav, B = us.objective(u), doors = S.bodies.filter(b => !b.gone && DOOR.test(b.id)), cost = new Map<string, number>();
    const toll = (id: string) => { const b = id === 'rock' ? undefined : S.body(id); if (id === 'rock') return Infinity; if (!b) return 4; const c = S.pos(b); if (!free(c)) return Infinity; return !gate && (DOOR.test(id) || doors.some(d => { const q = nearest(S, d, c); return Math.hypot(q[0] - c[0], q[2] - c[2]) < APART.gate; })) ? Infinity : 4; };
    const r = n.path(u.x, u.z, B[0], B[2], 1.05, u.size, u.seed, { through: id => { let k = cost.get(id); if (k === undefined) cost.set(id, k = toll(id)); return k; } }); if (!r.ok || !r.breach.length) return null;
    const i = r.cells.findIndex((c, k) => n.blocked[u.size][c] || (k > 0 && n.height[c] > n.height[r.cells[k - 1]] + .6)), b = S.body(r.breach[0]); if (!b || i < 0) return null;
    const q = nearest(S, b, [n.x(r.cells[i]), .3, n.z(r.cells[i])]); const p: V3 = [q[0], n.base[r.cells[Math.max(0, i - 1)]], q[2]]; return { p, to: p, what: b.id };
  }
  /** Masonry that belongs to the place: straight at it, or to one side. A plain wall with open ground behind it comes first, clear of the towers. A tower is
   * only for when there is nothing else, since no more than a corner of it falls. `to` is the middle of the wall, so that all of it goes and not just its face. */
  private masonry(u: Person): (Mark & { to: V3; tower: number; s: number })[] {
    const us = this.us, S = us.sim, n = S.nav, F = S.fortress, B = us.objective(u); if (!F) return []; const d = gap(u, B[0], B[2]), a0 = Math.atan2(B[0] - u.x, B[2] - u.z), y = S.floor(u.x, u.z, 0); const out: ReturnType<Saps['masonry']> = [], plain = (i?: string) => /wall|parapet/.test((i && F.kind(i)) || '');
    for (let i = -18; i <= 18; i++) {
      const dx = Math.sin(a0 + i * .06), dz = Math.cos(a0 + i * .06), foot = (k: number) => F.footing(u.x + dx * k, u.z + dz * k); let k = 0, id: string | undefined;
      for (; k < d && !(id = foot(k)); k += .25) { const c = n.cell(u.x + dx * k, u.z + dz * k); if (c >= 0 && n.blocked[1][c] && DOOR.test(n.names[n.lastBlocker[c]] ?? '')) break; }
      if (!id) continue; let e = k; while (e < k + 5 && foot(e)) e += .25; const at = (r: number): V3 => [u.x + dx * r, y, u.z + dz * r], p = at(k), to = at((k + e) / 2), c = n.cell(...flat(at(e + 1)));
      const s = k + Math.abs(i) * .3 + [-1.6, 1.6].filter(o => !plain(F.footing(to[0] + dz * o, to[2] - dx * o))).length * 8 + (e - k > 4 ? 30 : c < 0 || n.height[c] > n.base[c] + 1 ? 6 : 0); out.push({ p, to, what: id, tower: +!plain(id), s });
    }
    return out.sort((a, b) => a.s - b.s);
  }
  /** Open ground on their own side, a gallery's length from the wall, with nothing but earth on the way: no moat, no rock, no other hole. */
  private spot(u: Person, p: V3): V3 | null {
    const us = this.us, S = us.sim, n = S.nav, W = us.war, comp = W.at(u), a0 = Math.atan2(u.x - p[0], u.z - p[2]); let best = 1e9, out: V3 | null = null;
    for (let k = -5; k <= 5; k++) for (let d = 3; d <= 7; d += .5) {
      const a = a0 + k * .16, x = p[0] + Math.sin(a) * d, z = p[2] + Math.cos(a) * d, c = n.cell(x, z); if (c < 0 || W.comp[c] !== comp || n.blocked[1][c] || n.height[c] > n.base[c] + .15 || Math.abs(n.base[c] - p[1]) > .7 || W.risk(x, z) > 1) continue;
      const s = Math.abs(d - GALLERY.out) + Math.abs(k) * .25 + gap(u, x, z) * .1; if (s >= best || this.list.some(h => !h.done && Math.hypot(h.at[0] - x, h.at[2] - z) < 2.2) || !this.earth([x, 0, z], p)) continue; best = s; out = [x, n.base[c], z];
    }
    return out;
  }
  private earth(a: V3, b: V3) {
    const S = this.us.sim; for (let k = 0; k <= 12; k++) { const x = a[0] + (b[0] - a[0]) * k / 12, z = a[2] + (b[2] - a[2]) * k / 12; if ((S.s.moats ?? []).some(m => inRect(m, x, z)) || S.nav.cell(x, z) < 0) return false; } return true;
  }

  // ---- working ----
  /** Everything a sapper does about his hole. True while it has him busy. Each digs one; after that he has his pick. */
  work(u: Person): boolean {
    if (u.side !== 'raid') return false;
    const us = this.us, S = us.sim, t = S.tick, m = u.mem, h = m.hole ? this.list.find(k => k.id === m.hole) : undefined;
    if (m.hole && (!h || h.done)) { m.hole = null; m.dug = 1; return false; }
    if (!h) {
      if (m.dug || u.engine || t < Number(m.look ?? 0) || us.high(u)) return false; m.look = t + 60 + u.seed % 20;
      const join = this.list.find(k => !k.done && k.open < 0 && gap(u, k.at[0], k.at[2]) < 14 && us.war.ground(k.at[0], k.at[2]) === us.war.at(u) && this.crew(k).length < CREW); if (join) { m.hole = join.id; m.set = t; return true; }
      const k = this.choose(u); if (!k) return false; const at = k.at, to = k.to;
      const made: Hole = { id: `hole-${++this.n}`, at, to, long: Math.hypot(at[0] - to[0], at[2] - to[2]), what: k.what, work: 0, open: -1, lit: -1, fill: 0, done: false, idle: t }; this.list.push(made); m.hole = made.id; m.set = t; return true;
    }
    m.job = 'own'; if (m.hidden === h.id) { u.pose = t - h.open < SAP.down ? ANIM.work : ANIM.hide; u.poseT = 0; return true; }
    // somebody is upon him: he turns round and fights, and the hole waits
    const foe = us.foe(u, 1.5, o => o.state !== 'retreat' && !us.perched(o)); if (foe) { m.job = ''; return false; }
    const first = this.crew(h)[0] === u, dx = h.to[0] - h.at[0], dz = h.to[2] - h.at[2], x = h.at[0] - (first ? 0 : dx / h.long * 1.05), z = h.at[2] - (first ? 0 : dz / h.long * 1.05);
    if (gap(u, x, z) > .4) { if (t - Number(m.set) > 40 * HZ && h.work === 0) { h.done = true; return false; } u.face = null; us.go(u, { x, z, r: .15, why: 'Going to where they dig' }, {}); us.note(u, 'breach', `Looking for soft ground before ${label(h.what)}`); return true; }
    us.root(u); u.face = h.to; if (h.open >= 0) { this.under(u, h); return true; }
    us.note(u, 'breach', 'Digging a hole'); if (h.work === 0) this.tell(h, 'dig', u.id, `${label(u.id)} is digging a hole before ${label(h.what)}`, h.at, { other: h.what, inferred: 'He can be shot until he is down in it' });
    h.idle = t; h.work += first ? 1 : HELP;
    us.swing(u, SAP.stroke, ANIM.work, () => this.tell(h, 'stroke', u.id, '', h.at, {}, Math.min(1, h.work / SAP.dig)));
    if (h.work >= SAP.dig) { h.open = t; this.under(u, h); this.tell(h, 'under', u.id, `${label(u.id)} went down the hole`, h.at, { other: h.what, inferred: 'Out of reach of every arrow. Send soldiers down after him, fill the hole in, or drop a heavy stone on it' }); }
    return true;
  }
  private under(u: Person, h: Hole) { u.mem.hidden = h.id; u.path = []; u.goal = null; u.face = null; u.b.col.setEnabled(false); u.b.rb.setGravityScale(0, true); u.b.rb.setLinvel(v([0, 0, 0]), true); this.us.note(u, 'hide', u.side === 'raid' ? 'Digging toward the wall under the ground' : 'Going down after the sappers'); }
  /** A mason throws the earth back in. */
  fill(h: Hole, u: Person, by: number) { const was = h.fill; h.fill += by; if (Math.floor(h.fill / 40) > Math.floor(was / 40)) this.tell(h, 'fill', u.id, '', gap(u, h.at[0], h.at[2]) < 1.6 ? h.at : [u.x + Math.sin(u.yaw) * .6, h.at[1], u.z + Math.cos(u.yaw) * .6], {}, Math.max(0, 1 - h.fill / SAP.fill)); if (h.fill < SAP.fill) return false; this.close(h, u.id, 'filled'); return true; }
  /** Out at the mouth again. */
  private surface(u: Person, h: Hole, i: number) {
    const S = this.us.sim, dx = (h.at[0] - h.to[0]) / h.long, dz = (h.at[2] - h.to[2]) / h.long, o = i % 2 ? .45 : -.45, x = h.at[0] + dx * 1.25 + dz * o, z = h.at[2] + dz * 1.25 - dx * o; u.mem.hidden = null; u.mem.hole = null; u.mem.dug = 1; u.mem.job = ''; u.pose = 0; u.b.rb.setTranslation({ x, y: S.floor(x, z, h.at[1]) + u.hh + u.r + .03, z }, true); u.b.rb.setLinvel(v([0, 0, 0]), true);
    u.b.rb.setGravityScale(1, true); u.b.col.setEnabled(true); u.x = u.px = x; u.z = u.pz = z; u.path = []; u.plannedAt = -1; u.next = S.tick; if (u.state !== 'retreat') this.us.note(u, u.side === 'raid' ? 'breach' : 'guard', 'Out of the hole again');
    if (u.side === 'home') { u.mem.dug = u.mem.dived = u.mem.up = u.mem.out = null; }
  }

  // ---- going in after them ----
  /** The hole somebody pointed at: its mouth, or the ridge over the gallery as far as that has come. */
  at(x: number, z: number): Hole | null {
    const t = this.us.sim.tick; for (const h of this.list) {
      if (h.done || h.open < 0) continue; if (Math.hypot(h.at[0] - x, h.at[2] - z) < DELVE.aim) return h;
      const dx = (h.to[0] - h.at[0]) / h.long, dz = (h.to[2] - h.at[2]) / h.long, a = Math.max(0, Math.min(grown(h, t) * h.long, (x - h.at[0]) * dx + (z - h.at[2]) * dz)); if (Math.hypot(x - h.at[0] - dx * a, z - h.at[2] - dz * a) < DELVE.over) return h;
    } return null;
  }
  /** Which hole this one ought to go down: the one he was sent to, the one his man went to ground in, or one right by his post. */
  private wants(u: Person): Hole | null {
    const us = this.us, m = u.mem, holes = this.list.filter(h => !h.done && h.open >= 0); if (!holes.length) { m.into = null; return null; } if (!suits(us, u) || called(us, u)) return null;
    const own = chased(us, u), sent = holes.find(h => own ? own.person?.mem.hidden === h.id : m.into === h.id); if (own && !sent) return null;
    const h = sent ?? (m.march || m.held || m.form != null ? undefined : holes.find(h => h.open > Number(m.shun ?? -1) && !h.fill && Math.hypot(u.home[0] - h.at[0], u.home[2] - h.at[2]) < DELVE.near && gap(u, h.at[0], h.at[2]) < DELVE.near + 1.5)); if (!h) return null;
    if (m.delve !== h.id && us.home.filter(o => o !== u && able(o) && (o.mem.delve === h.id || (o.mem.hidden === h.id && !o.mem.out))).length >= DELVE.most) return null;
    return us.war.ground(h.at[0], h.at[2]) === us.war.at(u) ? h : null;
  }
  /** Sees one of yours to the mouth and down the ladder. True while a hole has him busy. */
  delve(u: Person): boolean {
    const us = this.us, t = us.sim.tick, m = u.mem;
    if (u.side === 'home' && burrowed(u)) { u.pose = m.up != null || t - Number(m.dived) < SAP.down ? ANIM.climb : ANIM.hide; u.poseT = (t % 30) / 30; return true; }
    if (!this.list.length) return false; const h = this.wants(u), foe = h && us.foe(u, 1.6, o => o.state !== 'retreat'); // whoever is upon him up here comes first
    if (!h || foe) { if (m.delve) { m.delve = null; m.job = ''; us.go(u, null); } return false; }
    if (m.delve !== h.id) { us.quit(u); m.delve = h.id; m.job = 'delve'; m.work = m.mark = null; m.set = undefined; us.go(u, null); } const [x, , z] = h.at;
    if (gap(u, x, z) > .5) { u.face = null; us.go(u, { x, z, r: .2, why: 'Going to the hole' }, { map: us.sim.nav.homeDanger, fear: .3 }); us.note(u, 'sally', 'Going after the sappers'); return true; }
    us.root(u); u.face = h.to; if (this.ours(h).some(o => t - Number(o.mem.dived) < DELVE.rungs)) { us.note(u, 'sally', 'Waiting for the ladder'); return true; }
    m.delve = null; m.job = ''; m.march = m.fight = 0; m.dived = t; m.deep = 0; m.out = m.up = null; m.struck = t; this.under(u, h); if (h.holds?.at(-1)?.[1] !== OPEN) (h.holds ??= []).push([t, OPEN]);
    const man = this.inside(h)[0]; this.tell(h, 'enter', u.id, `${label(u.id)} went down the hole after ${man ? label(man.id) : 'the sappers'}`, h.at, { other: man?.id, inferred: h.lit < 0 ? 'Nobody digs while there is fighting down there' : 'The props are burning already' }); return true;
  }
  /** Told to stop: he comes up, and leaves the holes that are there alone until he is told otherwise. */
  recall(u: Person) { const m = u.mem; m.shun = this.us.sim.tick; m.into = m.delve = null; if (!burrowed(u)) return false; const h = this.list.find(h => h.id === m.hidden); m.out = 1; if (h) { const [x, z] = [0, 2].map(k => h.at[k] + (h.at[k] - h.to[k]) / h.long * 1.25); u.home = [+x.toFixed(3), h.at[1], +z.toFixed(3)]; m.moved = 1; } return true; }
  /** One tick for your men in a hole: they crawl up to the nearest sapper, the first of them fights him, and when it is over they climb out. */
  private below(h: Hole) {
    const us = this.us, S = us.sim, t = S.tick, mine = this.ours(h), last = h.holds?.at(-1); if (!mine.length) { if (!h.done && last?.[1] === OPEN) { last[1] = t; this.tell(h, 'resume', h.by!, 'The sappers go on digging', h.at, { other: h.what }); } return; }
    const foes = h.done ? [] : this.inside(h), near = foes.reduce<Person | null>((a, b) => !a || Number(b.mem.deep ?? 0) < Number(a.mem.deep ?? 0) ? b : a, null), dx = (h.to[0] - h.at[0]) / h.long, dz = (h.to[2] - h.at[2]) / h.long;
    mine.sort((a, b) => Number(b.mem.deep) - Number(a.mem.deep) || Number(a.mem.dived) - Number(b.mem.dived) || a.i - b.i); let k = 0, first: Person | null = null;
    for (const [i, u] of mine.entries()) {
      const m = u.mem, own = chased(us, u); if (u.state === 'retreat') { this.surface(u, h, i); continue; }
      if (m.march && m.into === h.id) m.march = 0; if (!foes.length || called(us, u) || m.march || (own && own.person?.mem.hidden !== h.id)) m.out = 1; else if (!m.held && m.into === h.id) m.out = null;
      const down = Math.min(1, (t - Number(m.dived)) / SAP.down); let low: number = GALLERY.deep * down;
      if (m.out) { m.deep = Math.max(0, Number(m.deep) - DELVE.pace / HZ); if (!m.deep) { m.up ??= t; const up = Math.min(1, (t - Number(m.up)) / SAP.down); if (up >= 1) { this.surface(u, h, i); continue; } low = Math.min(low, GALLERY.deep * (1 - up)); } us.note(u, 'hide', 'Climbing out of the hole'); }
      else { m.up = null; if (down >= 1) { first ??= u; const to = Math.max(0, Number(near!.mem.deep ?? 0) - .9 - k++ * DELVE.room), d = to - Number(m.deep), s = DELVE.pace / HZ; m.deep = Number(m.deep) + Math.max(-s, Math.min(s, d)); us.note(u, 'hide', first === u ? `Fighting ${us.name(near!)} under the ground` : 'Behind the others in the gallery'); } }
      u.b.rb.setTranslation({ x: h.at[0] + dx * Number(m.deep), y: h.at[1] - low + u.hh + u.r, z: h.at[2] + dz * Number(m.deep) }, true); u.b.rb.setLinvel(v([0, 0, 0]), true);
    }
    if (!first || !near || Number(near.mem.deep ?? 0) - Number(first.mem.deep) > DELVE.reach) return;
    // there is room for one against one, and none to swing in: a dwarf is at home here, a pike is not
    const hit = (u: Person, f: Person, every: number, chance: number, harm: number, salt: number) => {
      const m = u.mem; if (t - Number(m.struck ?? (m.struck = t)) < every * us.haste(u)) return; m.struck = t; const on = S.rand(t, u.i + salt) < chance * us.combat(u).hit;
      this.tell(h, 'clash', u.id, '', h.at, { other: f.id }); if (!on) return; us.hurt(f, harm, u.id, `Struck by ${label(u.id)} in the gallery`, 'cut'); if (!able(f)) { f.b.rb.setLinvel(v([0, 0, 0]), true); f.b.rb.setAngvel(v([0, 0, 0]), true); }
    };
    hit(first, near, DELVE.blow, DWARF.has(first.type) ? .8 : isBlade(first.type) ? .62 : first.type === 'pikeman' ? .35 : .5, first.type === 'knight' ? 2 : 1, 50); if (able(near) || near.state === 'retreat') hit(near, first, DELVE.pick, DWARF.has(first.type) ? DELVE.parry * .75 : DELVE.parry, 1, 0);
    if (this.inside(h).length) return; h.done = true; if (h.holds) h.holds.at(-1)![1] = t;
    this.tell(h, 'cleared', first.id, `${label(first.id)} killed the last sapper in the hole`, h.at, { other: near.id, inferred: h.lit < 0 ? `Nothing was dug away under ${label(h.what)}` : `The fire was stamped out before the props under ${label(h.what)} burned through` });
  }
  before() {
    const us = this.us, S = us.sim, t = S.tick;
    for (const h of this.list) {
      // the pit swallows what stands over it a course at a time, so a wall goes down into the ground and leaves a gap
      if (h.fell !== undefined) { const k = t - h.fell; if (k % SAP.sink === 0 && k < SAP.gulps * SAP.sink) S.later(() => this.fall(h, h.by!, k === 0));
        // posts set close jam against each other: they are drawn down all the while
        if (k > SAP.sink && k < SAP.gulps * SAP.sink && h.took?.size) for (const b of S.bodies) if (!b.gone && h.took.has(rootId(b.id)) && b.shifted) { const l = b.rb.linvel(); if (l.y > -1.4) b.rb.setLinvel({ x: l.x, y: -1.4, z: l.z }, true); } }
      if (h.sinks?.length) h.sinks = h.sinks.filter(b => { if (b.gone) return false; if (S.pos(b)[1] > h.to[1] - Math.max(...b.dims) * .6) return true; S.later(() => S.remove(b)); return false; });
      if (h.open >= 0) this.below(h);
      if (h.done) continue; const under = this.inside(h), ours = this.ours(h);
      if (!ours.length) under.forEach((u, i) => { if (u.state === 'retreat') this.surface(u, h, i); }); // called off, unless the way out is barred
      if (h.open < 0) { if (t - h.idle > 40 * HZ || (!this.crew(h).length && t - h.idle > 5 * HZ)) { h.done = true; if (h.work) this.tell(h, 'left', h.by!, 'The hole was left half dug', h.at); } continue; }
      const men = this.inside(h); if (!men.length) { h.done = true; this.tell(h, 'left', h.by!, 'Nobody is left in the hole', h.at); continue; }
      const k = grown(h, t), there = h.open + SAP.down + h.long / GALLERY.pace * HZ + stood(h, t), lit = there + SAP.prop, fall = h.lit < 0 ? Infinity : h.lit + SAP.burn, bar = ours.length ? Math.max(...ours.map(u => t - Number(u.mem.dived) < SAP.down ? -9 : Number(u.mem.deep))) + .8 : -9;
      const back = h.lit < 0 ? 0 : Math.min(1, (t - h.lit) / (SAP.burn - 20));
      men.forEach((u, i) => { const a = Math.min(1, Math.max(0, k * (1 - back) - i * .12, (bar + (men.length - 1 - i) * .4) / h.long)); u.mem.deep = a * h.long; const step = (from: number, to: number) => from + Math.max(-.06, Math.min(.06, to - from)); u.b.rb.setTranslation({ x: step(u.x, h.at[0] + (h.to[0] - h.at[0]) * a), y: step(u.y, h.at[1] - GALLERY.deep + u.hh + u.r), z: step(u.z, h.at[2] + (h.to[2] - h.at[2]) * a) }, true); u.b.rb.setLinvel(v([0, 0, 0]), true); });
      if (h.lit < 0 && t >= lit) { h.lit = t; this.tell(h, 'lit', men[0].id, `${label(men[0].id)} set fire to the props under ${label(h.what)}`, h.to, { other: h.what, inferred: 'When they burn through, the ground gives way' }); for (const u of men) us.note(u, 'hide', 'Crawling back while the props burn'); }
      if (t >= fall) { h.done = true; [...men, ...ours].forEach((u, i) => this.surface(u, h, i)); this.tell(h, 'fall', men[0].id, `The ground gave way under ${label(h.what)}`, h.to, { other: h.what, inferred: `Undermined by ${label(men[0].id)}` }); h.fell = t + 1; h.by = men[0].id; }
    }
  }
  /** What stood on the gallery goes down with it: stones sink away and those above lose their bed, posts snap at the foot. */
  private fall(h: Hole, by: string, first: boolean) {
    const S = this.us.sim, near = (b: Body, r: number, up: number) => { const q = nearest(S, b, [h.to[0], h.to[1] + .2, h.to[2]]); return Math.hypot(q[0] - h.to[0], q[2] - h.to[2]) < r && q[1] < h.to[1] + up; };
    const loose = S.bodies.filter(b => !b.gone && !b.frame && b.side !== 'raid' && b.kind !== 'unit' && (isPiece(b) || isRigid(b))), low = loose.filter(b => near(b, GALLERY.wide, .4)), above = new Set(loose.filter(b => near(b, GALLERY.wide + .6, 9)));
    if (first) for (const l of [...S.links]) if (l.kind === 'mortar' && (above.has(l.b) || (l.a && above.has(l.a)))) S.release(l, by, 0, 'The ground gave way under it');
    const timber = (b: Body) => b.kind === 'log' || b.kind === 'board'; if (first) h.took = new Set(low.filter(b => b.kind !== 'stone' && b.kind !== 'wedge').map(b => rootId(b.id)));
    const stood = (b: Body) => timber(b) && !!h.took?.has(rootId(b.id)); // not what falls in from above
    for (const b of low) if (b.kind === 'stone' || b.kind === 'wedge') { S.emit('fracture', b.id, `${label(b.id)} sank into the ground`, S.pos(b), { other: by, inferred: 'Undermined' }); S.remove(b); }
      else if (!first && stood(b)) S.remove(b); // the stumps and boards go down after
      else if (first && (b.kind === 'log' || isRigid(b))) S.damage(b, 1, by, 'Undermined', [h.to[0], h.to[1] + .96, h.to[2]]); // where a pick would have cut it: at the very foot it stays standing on its stump
    for (const b of above) if (!b.gone) { b.rb.wakeUp(); const up = rot(S.rotation(b), [0, 1, 0])[1]; if (b.kind !== 'log' || up < .7) b.shifted = true;
      if (b.kind === 'stone' || b.kind === 'wedge') { const l = b.rb.linvel(); if (near(b, GALLERY.wide * .7, 9) && l.y > -1.2) b.rb.setLinvel({ x: l.x, y: -1.2, z: l.z }, true); } } // columns jam between their neighbours: what hangs over the pit is drawn down
    if (first) { S.fortress?.undermine(h.to, GALLERY.wide, by); return; }
    // the stones of a great wall are long enough to lodge between its neighbours: the lowest course over the pit works loose and goes on down
    const hung = above.size ? [...above].filter(b => !b.gone && b.parent?.startsWith('masonry-') && b.rb.isDynamic() && !h.sinks?.includes(b) && near(b, GALLERY.wide, 9) && Math.abs(b.rb.linvel().y) < 1.3) : [], low0 = Math.min(...hung.map(b => S.pos(b)[1]));
    for (const b of hung) if (S.pos(b)[1] < low0 + .4) { b.rb.wakeUp(); b.col.setCollisionGroups(0); (h.sinks ??= []).push(b); }
  }

  // ---- the end of a hole ----
  /** Nobody comes out of it. */
  close(h: Hole, by: string, how: 'filled' | 'crushed') {
    if (h.done) return; h.done = true; const us = this.us, men = [...this.inside(h), ...this.ours(h)], why = how === 'filled' ? 'Buried when the hole was filled in' : 'Buried when the hole caved in';
    this.tell(h, how, by, how === 'filled' ? `${label(by)} filled in the hole` : `${label(by)} caved in the hole`, h.at, { other: men[0]?.id, inferred: men.length ? `${men.map(u => label(u.id)).join(' and ')} did not get out` : 'Nobody was in it' });
    for (const u of men) { us.hurt(u, 99, by, why); u.b.rb.setLinvel(v([0, 0, 0]), true); u.b.rb.setAngvel(v([0, 0, 0]), true); }
  }
  /** A heavy stone came down on the ground. */
  struck(p: V3, b: Body) {
    const S = this.us.sim, t = S.tick; if ((b.mass ?? b.rb.mass()) < 30) return;
    for (const h of this.list) {
      if (h.done || h.open < 0 || Math.abs(p[1] - h.at[1]) > .8) continue; const k = grown(h, t), dx = (h.to[0] - h.at[0]) * k, dz = (h.to[2] - h.at[2]) * k, L = dx * dx + dz * dz, a = L ? Math.max(0, Math.min(1, ((p[0] - h.at[0]) * dx + (p[2] - h.at[2]) * dz) / L)) : 0;
      if (Math.hypot(p[0] - h.at[0], p[2] - h.at[2]) < GALLERY.mouth || Math.hypot(p[0] - h.at[0] - dx * a, p[2] - h.at[2] - dz * a) < GALLERY.roof) S.later(() => this.close(h, b.parent ?? b.id, 'crushed'));
    }
  }
  /** Holes with somebody down in them, for whoever wants to bury him. Nobody does while your own men are in there or on their way in. */
  live() { return this.list.filter(h => !h.done && h.open >= 0 && !this.us.home.some(u => able(u) && (u.mem.hidden === h.id || u.mem.delve === h.id))); }
  /** Where a mason could stand to fill one in: at the mouth, or, inside the wall, over the end of the gallery once it is there. */
  reach(u: Person): { h: Hole; c: number } | null {
    const us = this.us, S = us.sim, n = S.nav, W = us.war, comp = W.at(u), t = S.tick; let best: { h: Hole; c: number } | null = null, bd = 24;
    for (const h of this.live()) {
      if (us.list.some(o => o !== u && o.mem.fills === h.id && o.mem.job === 'fill' && able(o) && gap(o, h.at[0], h.at[2]) < gap(u, h.at[0], h.at[2]))) continue;
      for (const [p, r] of [[h.at, 1.2], ...(grown(h, t) >= 1 ? [[h.to, 1.9]] : [])] as [V3, number][]) {
        const s = n.cell(p[0], p[2]); if (s < 0) continue;
        for (let dj = -8; dj <= 8; dj++) for (let di = -8; di <= 8; di++) {
          const c = s + dj * n.w + di; if (c < 0 || c >= n.n || W.comp[c] !== comp || n.blocked[u.size][c] || Math.abs(n.height[c] - p[1]) > .6) continue; const x = n.x(c), z = n.z(c), d = Math.hypot(x - p[0], z - p[2]); if (d > r || d < .5) continue; const k = gap(u, x, z); if (k >= bd) continue;
          if (us.list.some(o => o.side === 'raid' && able(o) && o.state !== 'retreat' && !o.mem.hidden && gap(o, x, z) < 5 && W.at(o) === comp)) continue; bd = k; best = { h, c };
        }
      }
    }
    return best;
  }
}
