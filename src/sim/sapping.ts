// Sappers under a wall: they dig a hole out in the open, go down it, drive a gallery to the foot of the wall, prop it up, and burn the props.
// While they dig anyone can shoot them. Once they are down nobody can: the hole itself has to go, filled in by a mason or caved in by a heavy
// stone. Whoever is inside then stays there.
import { inRect, label, type V3 } from './model.ts';
import { ANIM, HZ } from './tune.ts';
import { rot, v } from './math.ts';
import { isPiece, isRigid, type Body } from './sim.ts';
import { nearest } from './raiders.ts';
import { able, type Person, type Units } from './units.ts';
import { pillar } from './irregulars.ts';

/** Ticks of work for one man to dig the hole, to prop the gallery and for the props to burn through, and for a mason to fill it in. */
export const SAP = { dig: 10 * HZ, prop: 5 * HZ, burn: 5 * HZ, fill: 4 * HZ, stroke: 48, down: 78, sink: 22, gulps: 12 } as const;
/** Metres a second the gallery grows, how far out they start, how wide a stretch falls, and how near the mouth or the gallery a stone must land. */
export const GALLERY = { pace: .5, out: 5, wide: 1.25, mouth: 1.3, roof: .8, deep: 1.9 } as const;
/** Metres between the places two crews dig for, if there is room and at the least, between two posts, and from a gate to where a wall is dug at. */
export const APART = { wide: 6, least: 3.2, post: 1.5, gate: 1.8 } as const;
const HELP = .6, CREW = 2, DOOR = /^(gate|bridge)/;
/** In ticks. For how long before the ground gives way what stands over it sags and leans; and after, how long the diggers shy from it and then cheer. */
const SAG = 40, SHY = 60, FLINCH = 14, CHEER = 150;
/** A mason at a hole, in ticks: each beat he lays down his hammer, takes a stone from behind him, turns and lays it in the break (`set`), then
 *  drives it home with two blows from over his head, each `blow` long and striking `lands` into it. The view reads the same numbers. */
export const FILLING = { beat: 120, set: 72, turn: 28, blow: 24, lands: 18, /** up off his knee to the heap by this tick, and down on it again from this one */ rise: 20, kneel: 58 } as const;
/** How far to the side the second man stands, how long after the first he comes up to the hole, a pace back until then, and how long before the fire
 *  is through they climb out, early enough to be running clear before the flames reach the mouth (see holes.ts). */
const BESIDE = 1.65, FOLLOW = 52, OUT = 140;
/** Going in, in ticks from when he is out of reach. The first, who is in his own hole to the hips already (`sunk` metres), takes his pick upright to
 *  his chest by `tuck`, a hand on the rim, and climbs down by steps: a foot down from `one`, the other from `two`, and lets go from `duck`. The second
 *  sits down on the lip with his legs in the hole by `seat`, lets his pick down before him, slides off the lip from `slip` with his weight on his hands,
 *  sinks between them, lets go at `drop` and is gone by `gone`. */
export const ENTER = { tuck: 14, one: 18, two: 37, duck: 56, back: .24, seat: 18, slip: 50, drop: 74, gone: 92, rim: .7, sunk: .8, sits: .46 } as const;
const eased = (x: number, a: number, b: number) => { const q = Math.max(0, Math.min(1, (x - a) / (b - a))); return q * q * (3 - 2 * q); };
/** How far down his boots are, so many ticks after he began to go in. The view keeps his hands on the rim by the same number. */
export function depth(since: number, first: boolean) {
  const fell = (from: number, to: number) => Math.max(0, Math.min(1, (since - from) / (to - from))) ** 2;
  if (first) return ENTER.sunk + .3 * eased(since, ENTER.one, ENTER.one + 13) + .3 * eased(since, ENTER.two, ENTER.two + 13) + .6 * fell(ENTER.duck, SAP.down);
  return ENTER.sits * eased(since, 1, ENTER.seat) + .3 * eased(since, ENTER.slip, ENTER.slip + 10) + .34 * eased(since, ENTER.slip + 10, ENTER.drop) + .95 * fell(ENTER.drop, ENTER.gone);
}
/** How long going in takes the first man and the second. */
const goes = (u: Person) => u.mem.seatX === null ? SAP.down : ENTER.gone;

export interface Hole {
  id: string; /** the mouth */ at: V3; /** the foot of the wall */ to: V3; long: number; /** what stands there */ what: string;
  work: number; /** ticks at which the first one went down, the props were in, and they were lit */ open: number; lit: number; fill: number; done: boolean; idle: number; /** when the ground gave way, and who dug there */ fell?: number; by?: string; /** the timber and gates that stood over the pit */ took?: Set<string>;
  /** who set the fire, who comes out of the mouth in what order, and a stone that is coming to rest in it */ torch?: string; men?: string[]; wedge?: { b: Body; from: V3; t: number };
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
export const grown = (h: { open: number; long: number }, t: number) => h.open < 0 ? 0 : Math.min(1, Math.max(0, t - h.open - SAP.down) / HZ * GALLERY.pace / h.long);

export class Saps {
  list: Hole[] = []; private us: Units; private n = 0; /** until when they take it that no wall was built that keeps them out */ private bare = 0;
  constructor(us: Units) { this.us = us; }
  private tell(h: Hole, step: NonNullable<import('./tune.ts').SimEvent['hole']>['step'], id: string, observed: string, at: V3, extra: { other?: string; inferred?: string } = {}, dug?: number) {
    const t = this.us.sim.tick; if (step === 'dig') { h.from = t; h.by = id; } else if (step === 'fill') { if (Math.hypot(at[0] - h.at[0], at[2] - h.at[2]) > .5) { h.over ??= at; h.since ??= t; } } else if (/fall|filled|crushed|left/.test(step)) { h.end = t; h.how = step; }
    this.us.sim.emit('mine', id, observed, at, { ...extra, hole: { id: h.id, step, at: h.at, to: h.to, ...(dug === undefined ? {} : { dug }) } });
  }
  /** A new recording has begun: tells it of the holes that are there. The oldest have grown over. */
  again() {
    this.list = [...this.list.filter(h => h.done && h.from !== undefined).slice(-8), ...this.list.filter(h => !h.done)];
    for (const h of this.list) if (h.from !== undefined) this.us.sim.emit('mine', h.id, '', h.at, { hole: { id: h.id, step: 'kept', at: h.at, to: h.to, dug: Math.min(1, h.work / SAP.dig), was: { from: h.from, open: h.open, lit: h.lit, end: h.end, how: h.how, over: h.over, since: h.since } } });
  }
  crew(h: Hole) { return this.us.list.filter(u => u.mem.hole === h.id && able(u) && u.state !== 'retreat'); }
  inside(h: Hole) { return this.us.list.filter(u => u.mem.hidden === h.id && !u.b.gone && u.state !== 'down'); }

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
    const since = t - Number(m.fellAt ?? -1e9); if (since < CHEER && u.state !== 'retreat' && !us.foe(u, 1.5, o => o.state !== 'retreat' && !us.perched(o))) { // a forearm up while it comes down, then the pick in the air, and only then in
      const shies = since >= FLINCH && since < SHY; // he starts back as the first stones go, and cheers only when it is down
      us.root(u); u.face = [Number(m.sawX), u.y, Number(m.sawZ)]; u.pose = since < SHY ? ANIM.repair : ANIM.capture /* he pumps the air, each to his own time */; u.poseT = shies ? .976 + .023 * (since - FLINCH) / (SHY - FLINCH) /* see reinforcePoses.ts */ : since < SHY ? 0 : (t + u.i * 17) % 40 / 40; if (since < FLINCH) u.pose = 0; return true; }
    const burns = m.waits ? this.list.find(k => k.id === m.waits && !k.done) : undefined; if (burns && u.state !== 'retreat' && !us.foe(u, 1.5, o => o.state !== 'retreat' && !us.perched(o))) { us.root(u); u.face = burns.to; u.pose = 0; return true; } // out again he keeps away from the fire and watches the wall
    if (m.hole && (!h || h.done)) { m.hole = null; m.dug = 1; return false; }
    if (!h) {
      if (m.dug || u.engine || t < Number(m.look ?? 0) || us.high(u)) return false; m.look = t + 60 + u.seed % 20;
      const join = this.list.find(k => !k.done && k.open < 0 && gap(u, k.at[0], k.at[2]) < 14 && us.war.ground(k.at[0], k.at[2]) === us.war.at(u) && this.crew(k).length < CREW); if (join) { m.hole = join.id; m.set = t; return true; }
      const k = this.choose(u); if (!k) return false; const at = k.at, to = k.to;
      const made: Hole = { id: `hole-${++this.n}`, at, to, long: Math.hypot(at[0] - to[0], at[2] - to[2]), what: k.what, work: 0, open: -1, lit: -1, fill: 0, done: false, idle: t }; this.list.push(made); m.hole = made.id; m.set = t; return true;
    }
    m.job = 'own'; if (m.hidden === h.id) { const k = (t - Number(m.went)) / goes(u); u.pose = m.out ? ANIM.repair : k < 1 ? ANIM.work /* the pick stays in his hands: see reinforcePoses.ts */ : ANIM.hide; u.poseT = m.out ? .99 /* climbing out, an arm before his face */ : (m.seatX === null ? .76 : .51) + .22 * Math.min(1, Math.max(0, k)) /* how far in he is: the view reads it */; return true; }
    // somebody is upon him: he turns round and fights, and the hole waits
    const foe = us.foe(u, 1.5, o => o.state !== 'retreat' && !us.perched(o)); if (foe) { m.job = ''; return false; }
    // the second man works beside the first, not behind him, or his pick goes through the other's head
    const first = this.crew(h)[0] === u, sx = (h.to[2] - h.at[2]) / h.long, sz = (h.at[0] - h.to[0]) / h.long, x = h.at[0] + (first ? sz * ENTER.back : sx * BESIDE), z = h.at[2] + (first ? -sx * ENTER.back : sz * BESIDE); // the first at the back of the hole, or his pick comes down beyond it
    if (h.open >= 0) { // the one at the mouth is under already: this one stands back and watches him go, then steps up to it and follows
      if (t - h.open < FOLLOW) { us.root(u); u.face = h.at; const k = (t - Number(m.swing)) / Number(m.every); if (k < 1) { u.pose = ANIM.work; u.poseT = k / 4; } else u.pose = 0; /* the stroke he is at he finishes */ return true; }
      if (gap(u, h.at[0], h.at[2]) > .95 && t - h.open < 5 * HZ) { u.face = null; u.pose = 0; /* or he walks with his pick frozen in the air */ us.go(u, { x: h.at[0], z: h.at[2], r: .85 /* stops at the rim, clear of the one going down */, why: 'Following him down' }, {}); return true; }
      us.root(u); this.under(u, h); this.tell(h, 'stroke', u.id, '', h.at, {}, 1); /* the earth he kicks up going in */ return true;
    }
    if (gap(u, x, z) > .4) { if (t - Number(m.set) > 40 * HZ && h.work === 0) { h.done = true; return false; } u.face = null; us.go(u, { x, z, r: .15, why: 'Going to where they dig' }, {}); us.note(u, 'breach', `Looking for soft ground before ${label(h.what)}`); return true; }
    us.root(u); u.face = first ? h.to : h.at; /* the second man faces the hole, a pick's reach off it, and breaks down its rim */
    us.note(u, 'breach', 'Digging a hole'); if (h.work === 0) this.tell(h, 'dig', u.id, `${label(u.id)} is digging a hole before ${label(h.what)}`, h.at, { other: h.what, inferred: 'He can be shot until he is down in it' });
    h.idle = t; h.work += first ? 1 : HELP;
    // turn and turn about: the second waits with his pick low and begins when the first is half way through a stroke
    const lead = this.crew(h)[0], every = Number(lead.mem.every);
    if (!first && u.mem.swung !== t - 1 && Number(lead.mem.swung) >= t - 1 && (t - Number(lead.mem.swing)) % every !== every >> 1) { u.pose = ANIM.work; u.poseT = 0; }
    else { us.swing(u, SAP.stroke, ANIM.work, () => this.tell(h, 'stroke', u.id, '', h.at, {}, Math.min(1, h.work / SAP.dig))); if (u.mem.swung === t) u.poseT /= 4; /* from .5 up he is going in: so far off that a recording does not blend the two */ }
    if (h.work >= SAP.dig) { h.open = t; this.under(u, h); this.tell(h, 'under', u.id, `${label(u.id)} went down the hole`, h.at, { other: h.what, inferred: 'Out of reach of every arrow. Fill the hole in, or drop a heavy stone on it' }); }
    return true;
  }
  private under(u: Person, h: Hole) {
    u.mem.hidden = h.id; u.mem.went = this.us.sim.tick; u.mem.out = 0; u.path = []; u.goal = null; u.face = null; u.b.col.setEnabled(false); u.b.rb.setGravityScale(0, true); u.b.rb.setLinvel(v([0, 0, 0]), true);
    const far = gap(u, h.at[0], h.at[2]), y = h.at[1] + u.hh + u.r + .03;
    u.mem.fromX = u.x; u.mem.fromZ = u.z; if (far > .75) { u.face = h.at; u.mem.seatX = h.at[0] + (u.x - h.at[0]) / far * ENTER.rim; u.mem.seatZ = h.at[2] + (u.z - h.at[2]) / far * ENTER.rim; }
    else { u.mem.seatX = null; u.face = h.to; u.b.rb.setTranslation({ x: u.x, y: y - ENTER.sunk, z: u.z }, true); } // where he was drawn standing
    this.us.note(u, 'hide', 'Digging toward the wall under the ground');
  }
  /** A mason throws the earth back in. */
  fill(h: Hole, u: Person, by: number) { const was = h.fill, t = this.us.sim.tick; h.fill += by;
    if (t - Number(u.mem.filledAt ?? -9) > 1) u.mem.fillFrom = t; u.mem.filledAt = t;
    // sideways on to the wall, so that neither his head nor his hammer is in it; for the next stone he turns his back to the wall
    const k = (t - Number(u.mem.fillFrom)) % FILLING.beat, dx = (h.to[0] - h.at[0]) / h.long, dz = (h.to[2] - h.at[2]) / h.long, pit: V3 = [u.x + dz, h.at[1], u.z - dx];
    u.pose = ANIM.repair; u.face = k < FILLING.turn ? [u.x + dx, h.at[1], u.z + dz] : pit;
    // on his knee he hammers, and goes down to it and gets up from it by stages, never in one: see reinforcePoses.ts, which reads the first quarter of
    // poseT as wiping his brow when it is done, the second (backward) as how far from kneeling he is toward stooped, and the second half as the blow
    if (k >= FILLING.set) { u.pose = ANIM.work; u.poseT = .5 + .499 * ((k - FILLING.set) % FILLING.blow) / FILLING.blow; }
    else if (k >= FILLING.kneel) { u.pose = ANIM.work; u.poseT = .499 - .249 * (FILLING.set - k) / (FILLING.set - FILLING.kneel); }
    else if (k < FILLING.rise && t - Number(u.mem.fillFrom) >= FILLING.beat) { u.pose = ANIM.work; u.poseT = .499 - .249 * (k + 1) / FILLING.rise; }
    if (Math.floor(h.fill / 40) > Math.floor(was / 40)) this.tell(h, 'fill', u.id, '', gap(u, h.at[0], h.at[2]) < 1.6 ? h.at : [u.x + dz * .78, h.at[1], u.z - dx * .78] /* beside him, not under his boots */, {}, Math.max(0, 1 - h.fill / SAP.fill));
    if (h.fill < SAP.fill) return false; this.close(h, u.id, 'filled'); u.face = pit; u.pose = 0; u.mem.admire = t + 3 * HZ; /* he gets up and looks at it */ return true; }
  private beyond(h: Hole, i: number): [number, number] { const dx = (h.at[0] - h.to[0]) / h.long, dz = (h.at[2] - h.to[2]) / h.long, o = i % 2 ? 1.6 : -1.6; return [h.at[0] + dx * .5 + dz * o, h.at[2] + dz * .5 - dx * o] /* out to either side, clear of the flames at the mouth and of each other, and with no need to pass it again */; }
  /** Out at the mouth again. */
  private surface(u: Person, h: Hole, i: number) {
    const S = this.us.sim, [x, z] = this.beyond(h, i); u.mem.out = 0; u.mem.hidden = null; u.mem.hole = null; u.mem.dug = 1; u.mem.job = ''; u.pose = 0; u.b.rb.setTranslation({ x, y: S.floor(x, z, h.at[1]) + u.hh + u.r + .03, z }, true); u.b.rb.setLinvel(v([0, 0, 0]), true);
    u.b.rb.setGravityScale(1, true); u.b.col.setEnabled(true); u.x = u.px = x; u.z = u.pz = z; u.path = []; u.plannedAt = -1; u.next = S.tick; if (u.state !== 'retreat') this.us.note(u, 'breach', 'Out of the hole again');
  }
  before() {
    const us = this.us, S = us.sim, t = S.tick;
    for (const h of this.list) {
      // a stone that came down in the mouth sinks into it and stays
      const w = h.wedge; if (w) { if (w.b.gone) h.wedge = undefined; else { const q = t - w.t, k = Math.min(1, q / 9), r = w.b.dims[0], hop = q > 9 ? .26 * Math.abs(Math.sin((q - 9) / 9 * Math.PI)) * (1 - (q - 9) / 18) : 0, at = [h.at[0], h.at[1] - r * .2, h.at[2]]; /* slams in, jumps once and wedges */ w.b.rb.setTranslation(v([0, 1, 2].map(i => w.from[i] + (at[i] - w.from[i]) * (i === 1 ? k * k : k) + (i === 1 ? hop : 0)) as V3), true); if (q >= 27) h.wedge = undefined; } }
      // the pit swallows what stands over it a course at a time, so a wall goes down into the ground and leaves a gap
      if (h.fell !== undefined) { const k = t - h.fell; if (k % SAP.sink === 0 && k < SAP.gulps * SAP.sink) S.later(() => this.fall(h, h.by!, k === 0));
        // stones that wedge against their neighbours over the pit are dragged down, so that no arch is left hanging
        if (k > 6 && k < SAP.gulps * SAP.sink + 2 * HZ) for (const b of S.bodies) if (!b.gone && b.shifted && b.kind === 'stone') { const p = S.pos(b), l = b.rb.linvel(), off = Math.hypot(p[0] - h.to[0], p[2] - h.to[2]), jams = off > 1; if (l.y > -1.5 && p[1] > h.to[1] + .5 && off < GALLERY.wide + .5) { b.rb.wakeUp(); b.rb.setLinvel({ x: jams ? (h.to[0] - p[0]) / off * .9 : l.x, y: -1.5, z: jams ? (h.to[2] - p[2]) / off * .9 : l.z }, true); /* and in from the wall that stands, or it hangs there by a corner */ const w = b.rb.angvel(), a = p[0] * 7.1 + p[1] * 3.3; if (Math.hypot(w.x, w.z) < .8) b.rb.setAngvel({ x: 1.6 * Math.sin(a), y: w.y, z: 1.6 * Math.cos(a) }, true); /* and tipped over, or a column of them comes down as one post */ } }
        // posts set close jam against each other: they are drawn down all the while
        if (k > SAP.sink && k < SAP.gulps * SAP.sink && h.took?.size) for (const b of S.bodies) if (!b.gone && h.took.has(rootId(b.id)) && b.shifted) { const l = b.rb.linvel(); if (l.y > -1.4) b.rb.setLinvel({ x: l.x, y: -1.4, z: l.z }, true); } }
      if (h.sinks?.length) h.sinks = h.sinks.filter(b => { if (b.gone) return false; if (S.pos(b)[1] > h.to[1] - Math.max(...b.dims) * .6) return true; S.later(() => S.remove(b)); return false; });
      if (h.done) continue; const under = this.inside(h);
      under.forEach((u, i) => { if (u.state === 'retreat') this.surface(u, h, i); }); // called off
      if (h.open < 0) { if (t - h.idle > 40 * HZ || (!this.crew(h).length && t - h.idle > 5 * HZ)) { h.done = true; if (h.work) this.tell(h, 'left', h.by!, 'The hole was left half dug', h.at); } continue; }
      const men = this.inside(h); if (!men.length && h.lit < 0) { h.done = true; this.tell(h, 'left', h.by!, 'Nobody is left in the hole', h.at); continue; }
      const k = grown(h, t), there = h.open + SAP.down + h.long / GALLERY.pace * HZ, lit = there + SAP.prop, fall = lit + SAP.burn;
      const back = h.lit < 0 ? 0 : Math.min(1, (t - h.lit) / (SAP.burn - OUT - 10));
      men.forEach((u, i) => {
        const n = h.men?.indexOf(u.id) ?? -1, w = h.lit >= 0 ? t - (h.lit + SAP.burn - OUT) - n * 30 : -1; u.b.rb.setLinvel(v([0, 0, 0]), true);
        if (n >= 0 && w >= 0) { // up out of the mouth before the fire is through
          u.mem.out = 1; if (w >= 40) { this.surface(u, h, n); u.mem.waits = h.id; return; } const [x, z] = this.beyond(h, n), q = w / 40, o = Math.max(0, q * 2 - 1), up = Math.min(1, q * 1.5);
          u.b.rb.setTranslation({ x: h.at[0] + (x - h.at[0]) * (.15 + .85 * o), y: h.at[1] + u.hh + u.r + .03 - 1.3 * (1 - up), z: h.at[2] + (z - h.at[2]) * (.15 + .85 * o) }, true); return;
        }
        // in over the rim by stages (see ENTER), and only then along the gallery
        const since = t - Number(u.mem.went), first = u.mem.seatX === null, y = h.at[1] + u.hh + u.r + .03 - depth(since, first);
        if (since < goes(u)) {
          if (first) { const on = eased(since, 0, ENTER.tuck); u.b.rb.setTranslation({ x: Number(u.mem.fromX) + (h.at[0] - Number(u.mem.fromX)) * on, y, z: Number(u.mem.fromZ) + (h.at[2] - Number(u.mem.fromZ)) * on }, true); return; }
          const on = eased(since, 0, ENTER.seat), slide = .5 * eased(since, ENTER.slip, ENTER.slip + 12) /* off the lip, his back along it */ + .4 * eased(since, ENTER.drop, ENTER.gone), sx = Number(u.mem.seatX), sz = Number(u.mem.seatZ), x = Number(u.mem.fromX) + (sx - Number(u.mem.fromX)) * on, z = Number(u.mem.fromZ) + (sz - Number(u.mem.fromZ)) * on;
          u.b.rb.setTranslation({ x: x + (h.at[0] - sx) * slide, y, z: z + (h.at[2] - sz) * slide }, true); return;
        }
        const a = Math.max(0, k * (1 - back) - i * .12); const step = (from: number, to: number, by: number) => from + Math.max(-by, Math.min(by, to - from));
        u.b.rb.setTranslation({ x: step(u.x, h.at[0] + (h.to[0] - h.at[0]) * a, .06), y: step(u.y, h.at[1] - GALLERY.deep + u.hh + u.r, .07), z: step(u.z, h.at[2] + (h.to[2] - h.at[2]) * a, .06) }, true); });
      if (h.lit < 0 && t >= lit) { h.lit = t; h.torch = men[0].id; h.men = men.map(u => u.id); this.tell(h, 'lit', men[0].id, `${label(men[0].id)} set fire to the props under ${label(h.what)}`, h.to, { other: h.what, inferred: 'When they burn through, the ground gives way' }); for (const u of men) us.note(u, 'hide', 'Crawling back while the props burn'); }
      if (h.lit >= 0 && t >= fall - SAG && t < fall) this.sag(h, men[0]?.id ?? h.torch!, t === fall - SAG);
      if (t >= fall) { h.done = true; men.forEach((u, i) => this.surface(u, h, i)); for (const u of this.us.list) if (h.men?.includes(u.id) && able(u)) Object.assign(u.mem, { fellAt: t, sawX: h.to[0], sawZ: h.to[2] }); this.tell(h, 'fall', h.torch!, `The ground gave way under ${label(h.what)}`, [h.to[0], h.to[1] - .5, h.to[2]], { other: h.what, inferred: `Undermined by ${label(h.torch!)}` }); h.fell = t + 1; h.by = h.torch; }
    }
  }
  /** The props are burning through: the joints crack, and what stands over the end of the gallery starts to lean out after it. */
  private sag(h: Hole, by: string, first: boolean) {
    const S = this.us.sim, dx = (h.at[0] - h.to[0]) / h.long, dz = (h.at[2] - h.to[2]) / h.long;
    const over = new Set(S.bodies.filter(b => !b.gone && b.kind === 'stone' && (q => Math.hypot(q[0] - h.to[0], q[2] - h.to[2]) < GALLERY.wide && q[1] > h.to[1] + .5 && q[1] < h.to[1] + 9)(S.pos(b))));
    if (first) for (const l of [...S.links]) if (l.kind === 'mortar' && (over.has(l.b) || (l.a && over.has(l.a)))) S.release(l, by, 0, 'The ground gave way under it');
    for (const b of over) { const out = Math.min(.6, .18 * (S.pos(b)[1] - h.to[1])), l = b.rb.linvel(); b.rb.wakeUp(); b.shifted = true; b.rb.setLinvel({ x: dx * out, y: Math.min(l.y, 0), z: dz * out }, true); }
  }
  /** What stood on the gallery goes down with it: stones sink away and those above lose their bed, posts snap at the foot. */
  private fall(h: Hole, by: string, first: boolean) {
    const S = this.us.sim, near = (b: Body, r: number, up: number) => { const q = nearest(S, b, [h.to[0], h.to[1] + .2, h.to[2]]); return Math.hypot(q[0] - h.to[0], q[2] - h.to[2]) < r && q[1] < h.to[1] + up; };
    const loose = S.bodies.filter(b => !b.gone && !b.frame && b.side !== 'raid' && b.kind !== 'unit' && (isPiece(b) || isRigid(b))), low = loose.filter(b => near(b, GALLERY.wide, .4)), above = new Set(loose.filter(b => near(b, GALLERY.wide + .6, 9)));
    if (first) for (const l of [...S.links]) if (l.kind === 'mortar' && (above.has(l.b) || (l.a && above.has(l.a)))) S.release(l, by, 0, 'The ground gave way under it');
    const timber = (b: Body) => b.kind === 'log' || b.kind === 'board'; if (first) h.took = new Set(low.filter(b => b.kind !== 'stone' && b.kind !== 'wedge').map(b => rootId(b.id)));
    const stood = (b: Body) => timber(b) && !!h.took?.has(rootId(b.id)); // not what falls in from above
    for (const b of low) if (b.kind === 'stone' || b.kind === 'wedge') { S.emit('fracture', b.id, `${label(b.id)} sank into the ground`, [S.pos(b)[0], h.to[1] - .55 /* its dust comes up from under, and does not hide the ones still falling */, S.pos(b)[2]], { other: by, inferred: 'Undermined' }); S.remove(b); }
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
  close(h: Hole, by: string, how: 'filled' | 'crushed', /** where it was struck, if not at the mouth */ where: V3 = h.at) {
    if (h.done) return; h.done = true; const us = this.us, men = this.inside(h), why = how === 'filled' ? 'Buried when the hole was filled in' : 'Buried when the hole caved in';
    this.tell(h, how, by, how === 'filled' ? `${label(by)} filled in the hole` : `${label(by)} caved in the hole`, where, { other: men[0]?.id, inferred: men.length ? `${men.map(u => label(u.id)).join(' and ')} did not get out` : 'Nobody was in it' });
    for (const u of men) { us.hurt(u, 99, by, why); u.b.rb.setLinvel(v([0, 0, 0]), true); u.b.rb.setAngvel(v([0, 0, 0]), true); }
  }
  /** A heavy stone came down on the ground. */
  struck(p: V3, b: Body) {
    const S = this.us.sim, t = S.tick; if ((b.mass ?? b.rb.mass()) < 30) return;
    for (const h of this.list) {
      if (h.done || h.open < 0 || Math.abs(p[1] - h.at[1]) > .8) continue; const k = grown(h, t), dx = (h.to[0] - h.at[0]) * k, dz = (h.to[2] - h.at[2]) * k, L = dx * dx + dz * dz, a = L ? Math.max(0, Math.min(1, ((p[0] - h.at[0]) * dx + (p[2] - h.at[2]) * dz) / L)) : 0;
      const mouth = Math.hypot(p[0] - h.at[0], p[2] - h.at[2]) < GALLERY.mouth;
      if (mouth || Math.hypot(p[0] - h.at[0] - dx * a, p[2] - h.at[2] - dz * a) < GALLERY.roof) S.later(() => {
        if (h.done) return; this.close(h, b.parent ?? b.id, 'crushed', [p[0], h.at[1] - .5 /* a short hard burst out of the ground, not a cloud over the stone */, p[2]]);
        if (mouth && !b.gone && b.kind === 'boulder') { h.wedge = { b, from: S.pos(b), t: S.tick }; b.rb.setBodyType(S.R.RigidBodyType.Fixed, true); }
      });
    }
  }
  /** Holes with somebody down in them, for whoever wants to do something about it. */
  live() { return this.list.filter(h => !h.done && h.open >= 0); }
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
