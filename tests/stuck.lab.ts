// Finds people who are stuck. It only reads the battle and never changes it. Call `see` after every tick, then ask `report`.
//   const g = stage(plan, men, { march: true }), eye = watch(g.s); g.step(1200, () => { eye.see(); }); eye.report()
import { HZ } from '../src/sim/tune.ts';
import { CELL } from '../src/sim/nav.ts';
import type { V3 } from '../src/sim/model.ts';
import type { Simulation } from '../src/sim/sim.ts';
import type { Person } from '../src/sim/units.ts';

/** still: wants to be somewhere and does not move. pacing: walks and gets no nearer. loop: the same step over and over.
 *  buried: in a wall, under the ground or off the map. stranded: on a wall, a ledge or in a gap with no way on. late: sent somewhere he could reach, and never came. down: lies there for good.
 *  spent: a grappler left outside a sealed castle whose one hook is used up, or who finds no wall top a hook would hold on (posts, or stone under 1.2 m). That is how the game is balanced, so it is counted apart. */
export type Trouble = 'spent' | 'still' | 'pacing' | 'loop' | 'buried' | 'stranded' | 'late' | 'down';
export interface Stuck { id: string; type: string; side: string; what: Trouble; /** tick it began */ from: number; /** seconds it had lasted by the end, or until it freed itself */ secs: number; /** still so at the end */ last: boolean; at: V3; state: string; reason: string; step: string }
/** Seconds before anything counts, metres that count as moving, and seconds somebody on the ground may take to get up. */
export const LIMITS = { secs: 10, moves: .5, down: 25 } as const;
const EVERY = HZ / 2, N = LIMITS.secs * 2;
/** These fly or are carried, so walls and ledges mean nothing to them. */
const FLIES: ReadonlySet<string> = new Set(['harpy', 'wyvern', 'griffin', 'griffinKnight', 'giantEagle', 'batSwarm']);
/** Walls are no reason for these to stay outside. */
const CLIMBS: ReadonlySet<string> = new Set(['stealthGrappler', 'zombear']);

interface Look { x: number; y: number; z: number; left: number; goal: string; key: string; want: boolean; busy: boolean; moves: boolean }
interface Order { x: number; y: number; z: number; best: number; bestAt: number }

export function watch(S: Simulation) {
  const us = S.units, W = us.war, seen = new Map<string, Look[]>(), turns = new Map<string, { t: number; key: string; x: number; z: number }[]>(), orders = new Map<string, Order>();
  const open = new Map<string, Stuck>(), done: Stuck[] = [], since = new Map<string, number>();
  const cell = (u: Person) => us.cell(u), base = (u: Person) => { const c = S.nav.cell(u.x, u.z); return c < 0 ? 0 : S.nav.base[c]; };
  /** Where they are trying to get to, and how far that still is. */
  const aim = (u: Person) => { const B = us.objective(u); return u.goal ? { x: u.goal.x, z: u.goal.z, r: u.goal.r } : u.side === 'raid' ? { x: B[0], z: B[2], r: 1.2 } : null; };
  const outside = () => { const e = S.s.entry; return W.ground((e.x0 + e.x1) / 2, (e.z0 + e.z1) / 2); };
  const inWall = (u: Person) => { let hit = false; for (const dy of [0, u.hh * .8]) S.w.intersectionsWithPoint({ x: u.x, y: u.y + dy, z: u.z }, c => { const b = S.bodyOf(c); if (!c.isSensor() && (!b || (b.kind !== 'unit' && b.kind !== 'ladder' && b.kind !== 'trap' && b.kind !== 'bolt'))) hit = true; return !hit; }); return hit; };
  /** Fighting, or at work that wears something down. */
  const working = (u: Person) => u.state === 'capture' || !!u.engine || !!u.seat && u.state !== 'wait' || S.tick - Number(u.mem.swung ?? -999) < 2 * HZ || us.list.some(o => o.side !== u.side && !o.b.gone && o.hp > 0 && o.state !== 'down' && Math.hypot(o.x - u.x, o.z - u.z) < 2.6 + u.r + o.r && Math.abs(us.feet(o) - us.feet(u)) < 2) || u.state === 'shoot' && us.list.some(o => o.side !== u.side && o.hp > 0 && !o.b.gone);
  const post = (u: Person) => u.side === 'home' && !u.mem.march && !(u.type === 'griffinKnight' && u.mem.order) && Math.hypot(u.x - u.home[0], u.z - u.home[2]) < 1.3;
  const queued = (u: Person) => us.list.some(o => o !== u && o.side === u.side && !o.b.gone && o.hp > 0 && Math.hypot(o.x - u.x, o.z - u.z) < 1.6 && seen.get(o.id)?.at(-1)?.moves);
  /** There already, and somebody else has hold of the rope. */
  const atBell = (u: Person) => { const B = us.objective(u); return Math.hypot(u.x - B[0], u.z - B[2]) < 4.5; };
  const flag = (u: Person, what: Trouble, from: number) => { const k = `${u.id}/${what}`; if (!open.has(k)) open.set(k, { id: u.id, type: u.type, side: u.side, what, from, secs: 0, last: true, at: [u.x, us.feet(u), u.z], state: u.state, reason: u.reason, step: String(u.mem.step ?? '') }); const f = open.get(k)!; f.secs = (S.tick - from) / HZ; };
  const clear = (u: Person, what: Trouble) => { const k = `${u.id}/${what}`, f = open.get(k); if (f) { f.last = false; done.push(f); open.delete(k); } since.delete(k); };
  /** Counts from the first tick it is so, and flags it once it has lasted. */
  const lasts = (u: Person, what: Trouble, so: boolean, secs: number = LIMITS.secs) => { const k = `${u.id}/${what}`; if (!so) return clear(u, what); if (!since.has(k)) since.set(k, S.tick); const from = since.get(k)!; if (S.tick - from >= secs * HZ) flag(u, what, from); };
  const ALL: Trouble[] = ['spent', 'still', 'pacing', 'loop', 'buried', 'stranded', 'late', 'down'];

  function one(u: Person) {
    const carried = !!u.mem.ride && u.mem.ride !== 'air' || !!u.mem.hidden, gone = u.b.gone || u.hp <= 0 || u.state === 'down';
    if (gone || carried || u.b.animal) { for (const w of ALL) clear(u, w); seen.delete(u.id); return; }
    const flies = FLIES.has(u.type), feet = us.feet(u), a = aim(u), left = !a ? 0 : u.ok && u.path.length ? (u.path.length - u.pi) * CELL : Math.hypot(a.x - u.x, a.z - u.z);
    const reach = W.reach(u), out = u.side === 'raid' && !reach && feet < base(u) + 1.1 && W.at(u) === outside();
    lasts(u, 'down', u.state === 'fallen', LIMITS.down);
    if (u.state === 'fallen' || u.state === 'recovering') { for (const w of ALL) if (w !== 'down') clear(u, w); seen.delete(u.id); return; }
    // kept out by a castle nobody can get into is no fault of theirs, unless walls are what they are for
    const spent = out && u.type === 'stealthGrappler' && (!!u.mem.hookSpent || /^No way in yet/.test(u.reason)) && !u.mem.step; lasts(u, 'spent', spent);
    const held = out && !CLIMBS.has(u.type) || spent || u.side === 'raid' && reach && atBell(u), busy = working(u), hist = seen.get(u.id) ?? []; seen.set(u.id, hist);
    const old = hist.at(-Math.min(4, hist.length || 1)), moves = !!old && Math.hypot(u.x - old.x, u.y - old.y, u.z - old.z) > .25;
    const want = u.side === 'raid' ? u.state !== 'hesitate' && !held && !busy && (!a || Math.hypot(a.x - u.x, a.z - u.z) > a.r + .5 || !u.goal || out) : !busy && !post(u) && !!(u.goal || u.mem.march || u.mem.step);
    hist.push({ x: u.x, y: u.y, z: u.z, left, goal: a ? `${a.x.toFixed(0)},${a.z.toFixed(0)}` : '', key: `${u.mem.step ?? ''}|${u.reason}`, want, busy, moves }); if (hist.length > N + 1) hist.shift();
    const full = hist.length > N, first = hist[0], all = full && hist.every(h => h.want), span = full ? Math.max(...hist.map(h => Math.hypot(h.x - first.x, h.y - first.y, h.z - first.z))) : 99;
    const still = all && span < LIMITS.moves && !queued(u); if (still) flag(u, 'still', open.get(`${u.id}/still`)?.from ?? S.tick - N * EVERY); else clear(u, 'still');
    const walked = full ? hist.reduce((s, h, i) => i ? s + Math.hypot(h.x - hist[i - 1].x, h.z - hist[i - 1].z) : 0, 0) : 0;
    const near = all && span >= LIMITS.moves && span < 4 && walked > 3 * span && hist.every(h => h.goal === first.goal) && Math.min(...hist.map(h => h.left)) > first.left - LIMITS.moves;
    if (near) flag(u, 'pacing', open.get(`${u.id}/pacing`)?.from ?? S.tick - N * EVERY); else clear(u, 'pacing');
    // the same step or reason taken up again and again on one spot
    const list = turns.get(u.id) ?? [], key = hist.at(-1)!.key; turns.set(u.id, list); if (list.at(-1)?.key !== key) list.push({ t: S.tick, key, x: u.x, z: u.z }); while (list.length && S.tick - list[0].t > 30 * HZ) list.shift();
    const again = list.filter(l => l.key === key && Math.hypot(l.x - u.x, l.z - u.z) < 2); lasts(u, 'loop', want && again.length >= 4 && span < 4, 5);
    const c = cell(u), wet = !!u.mem.wet || !!u.mem.wade || !!u.wadingBack || base(u) < -.3, crew = !!u.engine || u.state === 'sally';
    lasts(u, 'buried', !u.vault && !u.climb && !u.leap && (inWall(u) || !wet && feet < base(u) - .3 || c < 0 && !flies && !crew && u.state !== 'retreat' && !u.mem.out), 3);
    const cut = u.side === 'raid' && !flies && !reach && !out && u.state !== 'retreat' && u.state !== 'capture' && !busy; lasts(u, 'stranded', cut, 20);
    // an order is judged by its own destination, whatever they say they are doing about it
    // a dwarf whose cables do not reach says so and gives it up
    if (orders.has(u.id) && u.mem.hopx == null && !u.mem.order && Math.hypot(u.home[0] - orders.get(u.id)!.x, u.home[2] - orders.get(u.id)!.z) > 1) orders.delete(u.id);
    // nobody can reach a place that has come down since
    if (orders.has(u.id)) { const o = orders.get(u.id)!, q = S.nav.cell(o.x, o.z), n = S.nav; let left = q < 0; for (let c = q; c >= 0 && c < n.n * n.levels; c += n.n) if (Math.abs(n.height[c] - o.y) < .8) left = true; if (!left) orders.delete(u.id); }
    const o = orders.get(u.id); if (o) { const d = Math.hypot(o.x - u.x, o.z - u.z) + Math.abs(o.y - feet); if (d < o.best - LIMITS.moves) { o.best = d; o.bestAt = S.tick; } const there = Math.hypot(o.x - u.x, o.z - u.z) < 1 && Math.abs(o.y - feet) < 1; if (busy) o.bestAt = S.tick; if (there) { orders.delete(u.id); clear(u, 'late'); } else if (S.tick - o.bestAt > 2 * LIMITS.secs * HZ) flag(u, 'late', o.bestAt); } else clear(u, 'late');
  }
  return {
    see() { if (S.tick % EVERY || S.ended) return; for (const u of us.list) one(u); },
    /** Everybody sent there, once the order is given. Those the game itself turned away are left out, and named in what this returns. */
    sent(ids: string[], x: number, y: number, z: number) {
      const no: string[] = []; for (const u of us.home) { if (!ids.includes(u.id) || u.hp <= 0) continue; const cable = u.mem.hopx != null, to: V3 = cable ? [x, y, z] : u.type === 'griffinKnight' && u.mem.order ? [x, y, z] : u.home; if (!cable && !u.mem.march && !u.mem.order && Math.hypot(u.x - x, u.z - z) > 1) { no.push(u.id); orders.delete(u.id); continue; } orders.set(u.id, { x: to[0], y: to[1], z: to[2], best: Infinity, bestAt: S.tick }); }
      return no;
    },
    /** What went wrong. Every person once, under the gravest of it that had not cleared up by the end. */
    report(): Stuck[] { const rank = ['buried', 'stranded', 'still', 'late', 'pacing', 'loop', 'down', 'spent'], best = new Map<string, Stuck>(); for (const f of open.values()) { const b = best.get(f.id); if (!b || rank.indexOf(f.what) < rank.indexOf(b.what)) best.set(f.id, f); } return [...best.values()]; },
    /** Trouble they got out of by themselves. */
    passed: () => done.filter(f => f.secs >= LIMITS.secs),
  };
}
export const tell = (f: Stuck) => `${f.id} ${f.what} ${f.secs.toFixed(0)}s at ${f.at.map(v => v.toFixed(1)).join(',')} ${f.state}/${f.step} "${f.reason}"`;
