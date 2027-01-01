// The dwarven mountain mage: he moves rock without touching it. He breaks a rock out of the ground and sends it off with a punch, both fists or a kick, and he brings a stone from a catapult to a stop
// in the air, holds it there and throws it back. The rocks and stones are ordinary bodies all the while. He only pushes them, never harder than `FORCE`, and that alone decides what he
// can stop: a catapult's stone yes, a trebuchet's not, unless two of them push together. See "Dwarven mountain mage" in DESIGN.md. Every choice about him is one of the numbers below.
import { label, type V3 } from './model.ts';
import { HZ } from './tune.ts';
import { CRAFT, CRAFTS, FALLEN, HIT, MIGHT, PUNCH, rested, RISES, ROCK, toRaise, toStop, toThrow, toTurn } from './craft.ts';
import { add, arr, clamp, dist, len, mul, qa, qo, rot, sub, v, yawQ } from './math.ts';
import { heart, lies, vast } from './golem.ts';
import { unseen } from './irregulars.ts';
import { told } from './chase.ts';
import { judged } from './shots.ts';
import { flyer } from './air.ts';
import { claimed } from './irregulars.ts';
import { isWooden, type Body } from './sim.ts';
import { ROCKS, type Engine } from './engines.ts';
import { hasShot, spendShot } from './ammunition.ts';
import { able, type Person, type Units } from './units.ts';
import { mods } from './veterans.ts';

/** The most he can push with, in newtons, and metres from him at which he gets hold of something that flies. */
export const FORCE = 14000, GRIP = 6.5;
/** How near to him a stone's path has to pass, and how long before that he starts to move, in ticks. */
export const SAVES = 3.6, SOON = 37;
/** Kilos below which a stone is none of his business: that is an arrow's or a bolt's weight. */
const LEAST = 25;
/** Where he keeps a stone he has stopped: metres before him and over his feet. */
const KEEPS = { near: 1.5, far: 2.5, low: 1.7, high: 2.7 } as const, /** and how long at least, in ticks */ HOLDS = 50, /** and one he has picked up himself */ QUICK = 14;
/** The most a stone is given on its way back, metres a second. */
const BACK = 18;

/** Half of a stone's longest side: a boulder is a ball, a stone of a wall is not. */
const girth = (b: Body) => b.kind === 'boulder' ? b.dims[0] : Math.max(...b.dims) / 2;

export const isMage = (u: { type: string }) => u.type === 'mountainMage';
/** Ticks into it at which he stamps and a fallen stone comes up, and how near to where it bursts none of his own may stand. */
const /** how high over his feet he holds a rock that has to go over heads */ OVER = 2.15, STAMP = Math.round(CRAFTS.catch * HIT), BURSTS = 2.4;
const G = 9.81, begin = (us: Units, u: Person, step: string | null) => { u.mem.step = step; u.mem.from = us.sim.tick; };
export const mightLeft = (u: Person, tick: number) => rested(Number(u.mem.might ?? MIGHT.full), tick - Number(u.mem.mightTick ?? tick));
function spend(us: Units, u: Person, cost: number, tell = true) {
  // A master stonecaller has every third move for nothing. Holding a stone up is not a move.
  if (cost > MIGHT.hold / 4 && mods(u.type, u.career).free && (u.mem.moves = Number(u.mem.moves ?? 0) + 1) % 3 === 0) cost = 0;
  const t = us.sim.tick, left = Math.max(0, mightLeft(u, t) - cost * us.combat(u).time); u.mem.might = left; u.mem.mightTick = t; if (tell) us.sim.emit('might', u.id, '', us.at(u), { might: +left.toFixed(1) });
}
/** What he stands on, if it is earth or stone. On planks he feels nothing. */
export function grounded(us: Units, u: Person): boolean {
  // under his middle or under either foot: he may stand over the gap between two stones
  const S = us.sim, y = us.feet(u), c = Math.cos(u.yaw) * .2, s = Math.sin(u.yaw) * .2; let any = false;
  for (const [x, z] of [[u.x, u.z], [u.x + c, u.z - s], [u.x - c, u.z + s], [u.x + s, u.z + c], [u.x - s, u.z - c]]) {
    const h = S.w.castRay(new S.R.Ray({ x, y: y + .2, z }, { x: 0, y: -1, z: 0 }), .7, true, undefined, undefined, undefined, undefined, c => { const b = S.bodyOf(c); return !b || !['unit', 'trap', 'bolt', 'ladder'].includes(b.kind); });
    if (!h) continue; any = true; const b = S.bodyOf(h.collider); return !b || !(isWooden(b) || b.kind === 'stairs' || b.kind === 'bridge' || b.kind === 'engine' || b.kind === 'building');
  }
  return !any && y - S.floor(u.x, u.z, y + .3) < .3 && earth(us, u.x, y, u.z);
}
/** The ground below a stone, not counting the stone, nor whoever stands under it. */
function under(us: Units, b: Body, y: number): number { const S = us.sim, p = S.pos(b), h = S.w.castRay(new S.R.Ray(v(p), { x: 0, y: -1, z: 0 }), 12, true, undefined, undefined, undefined, b.rb, c => { const o = S.bodyOf(c); return !o || !['unit', 'trap', 'bolt', 'ladder'].includes(o.kind); }); return h ? p[1] - h.timeOfImpact : y; }
const chest = (us: Units, u: Person): V3 => [u.x, us.feet(u) + 1.3, u.z];
const held = (us: Units, u: Person): Body | undefined => { const b = u.mem.stone ? us.sim.body(u.mem.stone as string) : undefined; return b && !b.gone ? b : undefined; };
/** Everybody whose strength is on that stone. */
const hands = (us: Units, id: string) => us.home.filter(o => isMage(o) && o.mem.stone === id && able(o));
/** The small stones that he throws together with the one he holds. */
const others = (us: Units, u: Person): Body[] => u.mem.more ? String(u.mem.more).split(' ').flatMap(id => { const b = us.sim.body(id); return b && !b.gone ? [b] : []; }) : [];
/** Lets go of whatever he has in the air. */
export function letDrop(us: Units, u: Person) { const b = held(us, u); u.mem.stone = u.mem.more = null; if (b) b.rb.setLinearDamping(.02); }
/** Pushes a body towards a speed, with no more force than `most` newtons, its own weight included. True when that was enough. */
function push(b: Body, want: V3, most: number): boolean {
  const m = b.rb.mass(), J = mul(sub(want, arr(b.rb.linvel())), m); J[1] += m * G / HZ; const L = len(J), cap = most / HZ; b.rb.applyImpulse(v(L > cap ? mul(J, cap / L) : J), true); return L <= cap;
}
/** Towards a point and to rest there. */
const steer = (us: Units, b: Body, to: V3, most: number, pace = 9) => { const d = sub(to, us.sim.pos(b)), L = len(d), s = Math.min(pace, L * 6); push(b, L > 1e-3 ? mul(d, s / L) : [0, 0, 0], most); };
/** Where a point before him is, in the yard. */
const before = (us: Units, u: Person, x: number, y: number, z: number): V3 => { const w = rot(yawQ(u.yaw), [x, 0, z]); return [u.x + w[0], us.feet(u) + y, u.z + w[2]]; };
function turn(u: Person, p: V3, k: number) { const d = Math.atan2(p[0] - u.x, p[2] - u.z) - u.yaw; u.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * k; u.b.rb.setRotation(qo(yawQ(u.yaw)), true); u.face = p; }

// ---- stones that come in ----
/** Ticks until a stone passes nearest to him, and how near that is. */
function passes(p: V3, w: V3, c: V3): { t: number; d: number } { let best = { t: 0, d: Infinity }; for (let t = 0; t <= 60; t += 3) { const s = t / HZ, d = Math.hypot(p[0] + w[0] * s - c[0], p[1] + w[1] * s - G * s * s / 2 - c[1], p[2] + w[2] * s - c[2]); if (d < best.d) best = { t, d }; } return best; }
/** Newtons it takes to stop that before it is upon him. */
const needs = (m: number, w: V3) => m * (len(w) ** 2 / (2 * (GRIP - 1.6)) + G);
/** What siege giants have just thrown: whole stones, or all the pieces of one. */
const sent = (us: Units) => us.list.flatMap(o => o.type === 'siegeGiant' && o.side === 'raid' && o.mem.sent && us.sim.tick - Number(o.mem.sentAt) < 90 ? [{ by: o, all: String(o.mem.sent).split(' ').flatMap(id => { const b = us.sim.body(id); return b && !b.gone ? [b] : []; }) }] : []);
const hurled = (us: Units) => sent(us).flatMap(k => k.all.length === 1 && k.all[0].rb.mass() > LEAST ? [{ b: k.all[0] }] : []);
/** Broken stone that a siege giant throws at him or at those round him. Each piece costs him what it would alone. He stops as many as he has the strength for, those that come nearest first, and leaves the rest to the next mage. */
function wards(us: Units, u: Person): boolean {
  const S = us.sim, c = chest(us, u); for (const { by, all } of sent(us)) {
    if (all.length < 2 || S.tick - Number(by.mem.sentAt) > 40 || !ready(us, u, toStop(all[0].rb.mass()))) continue; const taken = new Set(us.home.flatMap(o => o !== u && isMage(o) && o.mem.step === 'ward' && able(o) ? String(o.mem.bits ?? '').split(' ') : []));
    const open = all.filter(b => !taken.has(b.id)).map(b => ({ b, n: passes(S.pos(b), arr(b.rb.linvel()), c) })).sort((a, b) => a.n.d - b.n.d), near = open.filter(({ n }) => n.d < SAVES + .6 && n.t >= 5 && n.t < 44).map(o => o.b); if (!near.length || near.length < 2 && !taken.size || !S.shots.visible(us.eye(u), S.pos(near[0]), [near[0].id])) continue;
    let cost = 0; const left = mightLeft(u, S.tick) / us.combat(u).time, mine = open.filter(({ b }) => { const c = toStop(b.rb.mass()); if (cost + c > left) return false; cost += c; return true; }).map(o => o.b); if (!mine.length) continue;
    if (u.mem.step) letDrop(us, u); us.quit(u); us.go(u, null); u.seat = null; Object.assign(u.mem, { bits: mine.map(b => b.id).join(' '), mark: by.id, stopped: 0, seen: S.tick, job: 'own', hx: null, stone: null }); begin(us, u, 'ward'); spend(us, u, cost); return true;
  }
  return false;
}
const bitsOf = (us: Units, u: Person) => String(u.mem.bits ?? '').split(' ').flatMap(id => { const b = us.sim.body(id); return b && !b.gone ? [b] : []; });
/** Every piece in his reach gets the same share of his push: first to stop it, then to let it down. */
function stops(us: Units, u: Person, done: Set<string>) {
  const S = us.sim, k = S.tick - Number(u.mem.from), c = chest(us, u); if (k < 6 || k >= CRAFTS.ward - 4) return; const all = bitsOf(us, u).filter(b => !done.has(b.id) && dist(S.pos(b), c) < GRIP);
  for (const b of all) { done.add(b.id); push(b, k < 50 ? [0, 0, 0] : [0, -1.3, 0], FORCE / all.length); }
  if (!u.mem.stopped && all.length && all.every(b => len(arr(b.rb.linvel())) < 1.5)) { u.mem.stopped = 1; S.emit('halt', u.id, `${label(u.id)} stopped ${all.length === 1 ? 'a piece' : 'a handful'} of broken stone in the air`, S.pos(all[0]), { other: all[0].id, power: all.reduce((a, b) => a + b.rb.mass(), 0) }); }
}
function comes(us: Units, u: Person): { b: Body; w: V3 } | null {
  const S = us.sim, c = chest(us, u); let best = SOON + 1, out: { b: Body; w: V3 } | null = null;
  for (const f of [...S.engines.throwing.flying().filter(f => f.b.side === 'raid' && f.b.kind === 'boulder'), ...hurled(us)]) {
    if (f.b.rb.mass() < LEAST || hands(us, f.b.id).length) continue; const p = S.pos(f.b); if (Math.hypot(p[0] - c[0], p[2] - c[2]) > 30) continue;
    const w = arr(f.b.rb.linvel()), n = passes(p, w, c); if (len(w) < 6 || n.d > SAVES || n.t >= best || n.t < 6 || !S.shots.visible(us.eye(u), p, [f.b.id])) continue; best = n.t; out = { b: f.b, w };
  }
  return out;
}
/** What somebody built, floors and steps too. Everything else that came with the yard is soil or living rock. */
const BUILT: ReadonlySet<string | undefined> = new Set(['wall', 'parapet', 'tower', 'keep', 'court', 'step', 'house', 'abbey', 'spire', 'arch']);
/** Natural ground at that height: no masonry of the castle's and nothing that was set down there. */
export function earth(us: Units, x: number, y: number, z: number): boolean {
  const S = us.sim; if (S.s.terrain.some(t => BUILT.has(t.as) && Math.abs(x - t.c[0]) <= t.h[0] + .05 && Math.abs(z - t.c[2]) <= t.h[2] + .05 && y > t.c[1] - t.h[1] + .2 && y < t.c[1] + t.h[1] + .3)) return false;
  const h = S.w.castRay(new S.R.Ray({ x, y: y + .25, z }, { x: 0, y: -1, z: 0 }), .75, true, undefined, undefined, undefined, undefined, c => { const b = S.bodyOf(c); return !b || !['unit', 'trap', 'bolt', 'ladder', 'boulder'].includes(b.kind); }); return !!h && !S.bodyOf(h.collider);
}
/** How far from him a rock pile may stand. */
const PILE = 2.8;
/** A pile beside him is no use without the money for its stones. */
export const broke = (us: Units, u: Person) => !!source(us, u)?.pile && !hasShot(us.sim, 'stones');
/** A small loose stone near him that nobody has in hand. */
function lying(us: Units, u: Person, most: number = FALLEN.light, but: readonly Body[] = []): Body | null {
  const S = us.sim, y = us.feet(u); let best: Body | null = null, bd: number = FALLEN.near;
  for (const b of S.bodies) { if (b.gone || (b.kind !== 'stone' && b.kind !== 'boulder')) continue; const p = S.pos(b), d = Math.hypot(p[0] - u.x, p[2] - u.z); if (d >= bd || Math.abs(p[1] - y - .3) > 1.2) continue; const kg = b.rb.mass(); if (kg < FALLEN.small || kg > most || but.includes(b) || us.home.some(o => o.mem.more && isMage(o) && others(us, o).includes(b)) || b.id === (Number(u.mem.spurnAt ?? 0) > S.tick ? u.mem.spurn : null) || hands(us, b.id).length || claimed(us, u, b.id) || !fallen(us, b)) continue; best = b; bd = d; }
  return best;
}
/** Where his next rock comes from: a small stone that lies near, the ground before his feet, or on a wall a rock pile beside him. Null where there is none of them. */
export function source(us: Units, u: Person): { at: V3; pile?: Engine; loose?: Body } | null {
  const loose = lying(us, u); if (loose) return { at: us.sim.pos(loose), loose };
  const S = us.sim, y = us.feet(u), r = Math.cbrt(ROCK.mass / 200) * .32;
  if (earth(us, u.x, y, u.z)) for (const ahead of [.85, .5, .3]) { const q = before(us, u, 0, 0, ahead); if (ahead > .3 && us.home.some(o => o !== u && !o.b.gone && Math.hypot(o.x - q[0], o.z - q[2]) < o.r + r)) continue; const f = S.floor(q[0], q[2], y + .3); if (Math.abs(f - y) < .5 && earth(us, q[0], f, q[2])) return { at: [q[0], f + r, q[2]] }; if (ahead === .3) return { at: [q[0], y + r, q[2]] }; }
  const pile = S.engines.list.filter(e => e.type === 'rocks' && e.side === 'home' && e.alive && !e.b.gone && e.used < ROCKS.n).map(e => ({ e, p: S.pos(e.b) })).filter(({ p }) => Math.hypot(p[0] - u.x, p[2] - u.z) < PILE && Math.abs(p[1] - y) < 1.4).sort((a, b) => Math.hypot(a.p[0] - u.x, a.p[2] - u.z) - Math.hypot(b.p[0] - u.x, b.p[2] - u.z))[0];
  return pile ? { at: [pile.p[0], pile.p[1] + pile.e.b.dims[1] / 2 + r, pile.p[2]], pile: pile.e } : null;
}
/** Free to catch something: on his feet, on firm ground and not at it already. */
const ready = (us: Units, u: Person, cost: number) => able(u) && !u.b.gone && !u.engine && !u.climb && !u.leap && !u.vault && us.sim.tick >= Number(u.mem.stunned ?? 0) && u.cap <= 0 && (!u.mem.step || (u.mem.step === 'heave' && us.sim.tick - Number(u.mem.from) < PUNCH - 2)) && mightLeft(u, us.sim.tick) >= cost && grounded(us, u);
/** He does not run from a stone that he can turn aside. */
export const trusts = (us: Units, u: Person) => isMage(u) && ready(us, u, toTurn(comes(us, u)?.b.rb.mass() ?? 100));
function saves(us: Units, u: Person): boolean {
  if (wards(us, u)) return true; if (!us.sim.engines.throwing.flying().length && !hurled(us).length || !ready(us, u, 0)) return false; const S = us.sim, k = comes(us, u); if (!k) return false;
  const p = S.pos(k.b), m = k.b.rb.mass(), n = Math.ceil(needs(m, k.w) / FORCE), each = toStop(m) / n, all = us.home.filter(o => o !== u && isMage(o) && ready(us, o, each) && passes(p, k.w, chest(us, o)).d < SAVES + 1.5), take = (o: Person, step: string, cost: number) => { o.mem.own = 0;
    if (o.mem.step) letDrop(us, o); us.quit(o); us.go(o, null); o.seat = null; o.mem.stone = k.b.id; o.mem.seen = S.tick; o.mem.job = 'own'; o.mem.hx = o.mem.mark = null; begin(us, o, step); spend(us, o, cost);
  };
  const can = mightLeft(u, S.tick) >= each && n <= all.length + 1; if (!can && mightLeft(u, S.tick) < toTurn(m)) return false; take(u, can ? 'catch' : 'aside', can ? each : toTurn(m));
  if (can) for (const o of all.slice(0, n - 1)) take(o, 'catch', each);
  u.mem.lead = can ? 1 : 0; for (const o of all) if (o.mem.stone === k.b.id) o.mem.lead = 0;
  return true;
}
/** Which way he turns a stone he cannot stop: off to the side it passes him on, unless his own people stand there. */
function shoves(us: Units, u: Person, b: Body): V3 {
  const p = us.sim.pos(b), w = arr(b.rb.linvel()), h = Math.hypot(w[0], w[2]) || 1, s: V3 = [w[2] / h, 0, -w[0] / h], off = (u.x - p[0]) * s[0] + (u.z - p[2]) * s[2], side = off > 0 ? -1 : 1;
  const own = (k: number) => us.home.filter(o => able(o) && o !== u && ((o.x - u.x) * s[0] + (o.z - u.z) * s[2]) * k > .5 && Math.hypot(o.x - u.x, o.z - u.z) < 9).length, k = Math.abs(off) < 1.2 && own(side) > own(-side) ? -side : side; return [s[0] * k, .25, s[2] * k];
}
/** Every tick, before anything moves: what the mages push. */
export function mountainBefore(us: Units) {
  const S = us.sim, t = S.tick, done = new Set<string>();
  for (const u of us.home) {
    if (!isMage(u)) continue; if (u.mem.step === 'ward' && able(u) && !u.b.gone && Number(u.mem.seen) >= t - 2) stops(us, u, done); if (!u.mem.stone) continue; const b = held(us, u), m = u.mem; if (!b || !able(u) || u.b.gone || Number(m.seen) < t - 2) { letDrop(us, u); if (!able(u)) m.step = null; continue; } if (done.has(b.id)) continue;
    const step = m.step as string, k = t - Number(m.from), p = S.pos(b), w = arr(b.rb.linvel());
    if (step === 'heave') { // up before him, and over his head if it comes from beside or behind him
      const y = us.feet(u), bring = (b: Body, up: number) => { const p = S.pos(b), far = Math.hypot(p[0] - u.x, p[2] - u.z) > 1.3, c = far ? 0 : Math.sin(u.yaw) * (p[0] - u.x) + Math.cos(u.yaw) * (p[2] - u.z), most = Math.max(ROCK.mass, b.rb.mass()) * 90, over = p[1] < y + 1.75;
        if (m.over) steer(us, b, over ? [p[0], y + 2.2, p[2]] : before(us, u, 0, OVER + up, .2), most, far ? 9 : 7); else steer(us, b, c > .4 ? before(us, u, -.1, 1.05 + up, .82) : over ? [p[0], y + 2.2, p[2]] : before(us, u, 0, 2.1, .8), most, c > .4 ? 5 : far ? 9 : 7);
      };
      bring(b, 0); others(us, u).forEach((o, n) => bring(o, m.over ? .4 * (n + 1) : n ? -.38 : .4)); continue;
    }
    const men = hands(us, b.id); if (men.some(o => o.mem.lead) && !m.lead) continue; done.add(b.id); const most = FORCE * men.length, far = dist(p, chest(us, u));
    if (step === 'aside') { if (far < GRIP && k >= 10) { const s = shoves(us, u, b); if (m.hx == null) [m.hx, m.hy, m.hz] = s; b.rb.applyImpulse(v(mul([+m.hx!, +m.hy!, +m.hz!], most / HZ)), true); } continue; }
    if (step === 'raise') { // out of whatever lies about it, with no more than it takes, and up to where he keeps it
      if (k >= STAMP) steer(us, b, [+m.hx!, +m.hy!, +m.hz!], Math.min(most, b.rb.mass() * G * 2.6), 4.5); continue;
    }
    if (step === 'catch' && m.hx == null) { // it comes to rest where it comes to rest
      if (far > GRIP || k < 8) continue; push(b, [0, 0, 0], most); if (len(w) > 1.2) continue; S.engines.throwing.drop(b); const L = Math.hypot(p[0] - u.x, p[2] - u.z) || 1, d = clamp(L, KEEPS.near, KEEPS.far), y = us.feet(u);
      [m.hx, m.hy, m.hz] = [u.x + (p[0] - u.x) / L * d, clamp(p[1], y + KEEPS.low, y + KEEPS.high), u.z + (p[2] - u.z) / L * d]; S.emit('halt', u.id, `${label(u.id)} stopped ${label(b.id)} in the air`, p, { other: b.id, power: b.rb.mass() }); continue;
    }
    if (m.hx == null) continue; const to: V3 = [+m.hx, +m.hy!, +m.hz!];
    if (step === 'hurl') { // drawn in low beside him, and then all he has along the way it is to go
      const goes = Math.round(CRAFTS.hurl * HIT), wants = m.vx != null && k >= goes - 11 ? [+m.vx, +m.vy!, +m.vz!] as V3 : null; if (!wants) { steer(us, b, k < goes - 11 ? before(us, u, -.5, 1.5, KEEPS.near) : to, most, 5); continue; } push(b, wants, most * 1.4); continue;
    }
    if (step === 'lower') { const y = under(us, b, us.feet(u)) + (b.kind === 'boulder' ? b.dims[0] : Math.min(...b.dims) / 2) + .03, k0 = clamp(k / (CRAFTS.lower * HIT - 3), 0, 1); steer(us, b, [to[0], to[1] + (y - to[1]) * k0 * k0 * (3 - 2 * k0), to[2]], most, 5); continue; }
    steer(us, b, [to[0], to[1] + .05 * Math.sin(t / 11), to[2]], most, 2.2);
  }
}

// ---- what he throws at ----
type Mark = { id: string; at: V3; w: V3; person?: Person; engine?: Engine; /** thrown over the heads of his own people */ over?: boolean };
/** Does a stone that leaves p at w pass all his own people for so many seconds? It leaves his hands truly and strays on its way, so mages may stand shoulder to shoulder. `self`: him too. */
function misses(us: Units, u: Person, p: V3, w: V3, T: number, r: number, self = false): boolean {
  const L2 = w[0] * w[0] + w[2] * w[2] || 1; for (const o of us.home) {
    if ((o === u && !self) || o.b.gone || o.state === 'down') continue; const s = clamp(((o.x - p[0]) * w[0] + (o.z - p[2]) * w[2]) / L2, 0, T), y = p[1] + w[1] * s - G * s * s / 2, stray = .03 + .32 * Math.min(1, s * Math.sqrt(L2) / 3);
    if (Math.hypot(p[0] + w[0] * s - o.x, p[2] + w[2] * s - o.z) < o.r + r + stray && Math.abs(y - o.y) < o.hh + o.r + r + stray * .6) return false;
  } return true;
}
/** Over the heads of those before him: a steep throw, no harder than it has to be. Null if that is more than he can. */
const STEEP = 52 * Math.PI / 180;
function arc(p: V3, to: V3): V3 | null {
  const dx = to[0] - p[0], dz = to[2] - p[2], h = Math.hypot(dx, dz), c = Math.cos(STEEP), k = h * Math.tan(STEEP) - (to[1] - p[1]); if (h < 1 || k <= 0) return null;
  const s = Math.sqrt(G * h * h / (2 * c * c * k)); return s > ROCK.speed ? null : [dx / h * s * c, s * Math.sin(STEEP), dz / h * s * c];
}
/** The speed that brings a stone from there to there, if his own people are not in its way and nothing solid is. */
function line(us: Units, u: Person, p: V3, to: V3, speed: number, r: number, aim?: Body, own: Body = u.b, over = false): V3 | null {
  const S = us.sim, w = over ? arc(p, to) : S.shots.solve(p, to, speed); if (!w) return null; const T = Math.hypot(to[0] - p[0], to[2] - p[2]) / Math.max(.1, Math.hypot(w[0], w[2]));
  if (!misses(us, u, p, w, T + .1, r)) return null;
  const hit = S.engines.throwing.obstacle(p, w, [0, 0, 0], T, r * .8, { b: own } as Engine); return !hit || (aim && hit.b === aim) || hit.t > T - .06 ? w : null;
}
/** Where somebody will be when a stone gets there, as well as he can tell. */
function aims(us: Units, u: Person, k: Mark, p: V3, speed: number): V3 {
  const S = us.sim, T = Math.hypot(k.at[0] - p[0], k.at[2] - p[2]) / speed, n = u.i * 97 + S.tick * 3, g = k.person && !vast(k.person) ? judged(S.rand(n, 1), S.rand(n, 2)) : 1, D = Math.hypot(k.at[0] - p[0], k.at[2] - p[2]), wide = (ROCK.stray + ROCK.strayFar * D) * us.combat(u).spread, off = (a: number) => (S.rand(n, a) + S.rand(n, a + 1) - 1) * wide * 2;
  return [k.at[0] + k.w[0] * T * g + off(3), k.at[1] + off(5) * .5, k.at[2] + k.w[2] * T * g + off(7)];
}
function markOf(us: Units, id: string | null | undefined): Mark | null {
  if (!id) return null; const S = us.sim, o = us.find(id); if (o) return o.side === 'raid' && !o.b.gone && o.state !== 'down' && !o.mem.hidden ? { id, at: [o.x, lies(o) ? heart(o) : us.feet(o) + (vast(o) ? 1.5 : .95), o.z], w: [o.vx, 0, o.vz], person: o } : null;
  const e = S.engines.find(id); if (!e?.alive || e.side !== 'raid' || e.b.gone) return null; return { id, at: S.pos(e.b), w: arr(e.b.rb.linvel()), engine: e };
}
const threat: Readonly<Record<string, number>> = { shield: 5, captain: 6, blackKnight: 5, troll: 4, siegeGiant: 5, zombear: 6, golem: 4, orc: 3, ladder: 6, powderGoblin: 9, necromancer: 10, crew: 3, pitLord: 7, infernalGolem: 7, cinderborn: 9, soulReaper: 8, succubus: 7, hellsmith: 4, chainFiend: 6 };
/** The raider or engine best worth a rock from where he stands. `reach` and `speed` for a stone he throws back. */
function choose(us: Units, u: Person, reach: number, speed: number, r: number, p: V3, own?: Body): Mark | null {
  const S = us.sim, want = told(us, u), list: (Mark & { s: number })[] = [], far = (q: V3) => Math.hypot(q[0] - u.x, q[2] - u.z);
  for (const o of us.list) { if (o.side !== 'raid' || !able(o) || o.state === 'retreat' || flyer(o) || unseen(o, u)) continue; const k = markOf(us, o.id); if (!k) continue; const d = far(k.at); /* from a high wall also at its foot */ if (Math.hypot(d, us.feet(u) - us.feet(o)) < ROCK.near || d < 1.5 || d > reach) continue; const near = us.list.filter(q => q.side === 'raid' && able(q) && Math.hypot(q.x - o.x, q.z - o.z) < 1.3).length; list.push({ ...k, s: d - (threat[o.type] ?? 0) - near * 1.2 - (o.state === 'climb' ? 9 : 0) - (o.id === want || (o.engine && o.engine === want) ? 200 : 0) }); }
  for (const e of S.engines.list) { const k = markOf(us, e.id); if (!k) continue; const d = far(k.at); if (d >= ROCK.near && d <= reach) list.push({ ...k, s: d + (S.engines.lame(e) ? 60 : r > .2 ? -14 : 2) - (e.id === want ? 200 : 0) }); }
  /* a big stone bursts: not among his own people */ const clear = (k: Mark) => !own || !us.home.some(o => able(o) && Math.hypot(o.x - k.at[0], o.z - k.at[2]) < BURSTS);
  const best = list.sort((a, b) => a.s - b.s).slice(0, 7).filter(k => k.engine || S.shots.visible(us.eye(u), k.at, [k.id])), k = best.find(k => clear(k) && line(us, u, p, k.at, speed, r, k.engine?.b, own)); if (k || own) return k ?? null;
  const top = before(us, u, 0, OVER, .2), far0 = best.find(k => !us.home.some(o => able(o) && Math.hypot(o.x - k.at[0], o.z - k.at[2]) < 1.6) && line(us, u, top, k.at, speed, r, k.engine?.b, u.b, true)); return far0 ? { ...far0, over: true } : null;
}
const stones = (us: Units) => us.list.some(o => o.type === 'siegeGiant' && o.side === 'raid' && able(o) && o.state !== 'retreat') || us.sim.engines.list.some(e => e.alive && e.side === 'raid' && (e.type === 'catapult' || e.type === 'trebuchet') && !us.sim.engines.lame(e) && !us.sim.engines.throwing.spent(e));
/** The speed that so many of them give a stone. */
export const pace = (kg: number, men: number) => Math.min(BACK, Math.sqrt(2 * FORCE * men * 1.2 / kg));
/** 1 for a stone that lies square on one of its faces, less if it leans. */
const level = (b: Body) => Math.max(...([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as V3[]).map(a => Math.abs(rot(qa(b.rb.rotation()), a)[1])));
/** A stone that has come down. One that is still where it was built, cracked or a hand's breadth out of line, is wall, and so is whatever carries something. */
export function fallen(us: Units, b: Body): boolean {
  const S = us.sim; if (b.gone || b.frame || b.held || b.fire > .1 || (b.kind !== 'stone' && b.kind !== 'boulder') || (b.kind === 'stone' && !b.shifted) || len(arr(b.rb.linvel())) > .4 || S.rigged(b) || S.links.some(l => l.a === b || l.b === b)) return false;
  const p = S.pos(b); if (b.kind === 'stone') {
    const seat = S.bp.pieces.find(q => q.id === b.id || q.id === b.origin || (!!b.parent && b.id.startsWith(q.id) && /^[a-z.\d-]*$/.test(b.id.slice(q.id.length)) && !/^\d/.test(b.id.slice(q.id.length))));
    if (seat?.id === b.id) { const d = dist(p, b.home); if (d < .3 || (d < .5 && level(b) > .94)) return false; }
    // a piece of a broken one is wall as long as it sits in its course between other stones. At an end, or alone on top, it is his
    else if (level(b) > .94) { const whose = (o: Body) => o.origin ?? o.parent ?? o.id, own = whose(b); if (S.touching(b).map(id => S.body(id)).filter(o => o?.kind === 'stone' && o !== b && whose(o) !== own && Math.abs(S.pos(o)[1] - p[1]) < .16 && level(o) > .94).length > 1) return false; }
  }
  return !S.touching(b).some(id => { const o = S.body(id); return !!o && o.kind !== 'unit' && S.pos(o)[1] > p[1] + .12; }) && !us.list.some(o => !o.b.gone && Math.hypot(o.x - p[0], o.z - p[2]) < girth(b) + .1 && us.feet(o) > p[1]);
}
/** Picks up a fallen stone near him if there is somebody to throw it at: the heaviest he has the strength for if it is a crowd, a giant or an engine, and a light one for one man. Another mage lends a hand with a heavy one, and then it flies further and harder. */
function raises(us: Units, u: Person): boolean {
  const S = us.sim, y = us.feet(u), left = mightLeft(u, S.tick) - (stones(us) ? MIGHT.keep : 0), spare = Number(u.mem.spurnAt ?? 0) > S.tick ? u.mem.spurn : null, list: { b: Body; p: V3; kg: number; mate: Person | null }[] = [];
  const level = (o: Person) => Math.abs(us.feet(o) - y) < 2; const bare = !source(us, u), close = bare ? 2.6 : 6; /* with nothing else to throw he takes the risk */ if (us.foe(u, close, level) || us.foe(u, 2.6)) return false; // no time for it
  for (const b of S.bodies) {
    if (b.gone || (b.kind !== 'stone' && b.kind !== 'boulder') || b.id === spare) continue; const p = S.pos(b); if (Math.hypot(p[0] - u.x, p[2] - u.z) > FALLEN.reach || Math.abs(p[1] - y) > 1.6) continue; const kg = b.rb.mass();
    if (kg < FALLEN.least || (kg <= FALLEN.light && Math.hypot(p[0] - u.x, p[2] - u.z) < FALLEN.near) || kg > FALLEN.two || hands(us, b.id).length || claimed(us, u, b.id) || !fallen(us, b)) continue;
    const mate = kg < FALLEN.heavy ? null : us.home.filter(o => o !== u && isMage(o) && !o.b.gone && !o.mem.step && !o.goal && !o.mem.march && Math.hypot(o.x - p[0], o.z - p[2]) < GRIP && Math.abs(us.feet(o) - y) < 2 && ready(us, o, (toRaise(kg) + toThrow(kg)) / 2)).sort((a, c) => Math.hypot(a.x - p[0], a.z - p[2]) - Math.hypot(c.x - p[0], c.z - p[2]))[0] ?? null;
    if (!mate && kg > FALLEN.one || (toRaise(kg) + toThrow(kg)) / (mate ? 2 : 1) > left) continue; list.push({ b, p, kg, mate });
  }
  if (!list.length) return false; const near = choose(us, u, ROCK.reach, ROCK.speed, .17, before(us, u, 0, 1.05, .1)), big = !near || !!near.engine || vast(near.person!) || near.person!.mass > 160 || us.list.filter(o => o.side === 'raid' && able(o) && Math.hypot(o.x - near.at[0], o.z - near.at[2]) < 2.2).length > 1;
  for (const { b, p, kg, mate } of list.sort((a, c) => (c.kg - a.kg) * (big ? 1 : -1)).slice(0, 3)) {
    const L = Math.hypot(p[0] - u.x, p[2] - u.z) || 1, d = clamp(L, KEEPS.near + Math.max(0, girth(b) - .4), KEEPS.far), to: V3 = [u.x + (p[0] - u.x) / L * d, y + KEEPS.low + .3, u.z + (p[2] - u.z) / L * d], V = pace(kg, mate ? 2 : 1), goes = Math.min(30, V * V / G - 1), f = us.foe(u, bare ? close : Math.min(9, goes * .6), level) ? null : choose(us, u, goes, V, girth(b), to, b); if (!f) continue;
    for (const o of mate ? [u, mate] : [u]) { us.quit(o); us.go(o, null); o.seat = null; Object.assign(o.mem, { stone: b.id, seen: S.tick, job: 'own', own: 1, gone: 0, lead: +(o === u), mark: f.id, hx: to[0], hy: to[1], hz: to[2], vx: null }); begin(us, o, 'raise'); spend(us, o, toRaise(kg) / (mate ? 2 : 1)); }
    b.shifted = true; return true;
  }
  return false;
}
/** What it takes to pick up a small stone and throw it. */
const tosses = (b: Body) => toRaise(b.rb.mass()) + toThrow(b.rb.mass());
/** Begins a throw if there is somebody to throw at. False when there is not, or he cannot. */
export function heaves(us: Units, u: Person): boolean {
  const S = us.sim, t = S.tick, m = u.mem; if (m.step || t < Number(m.nextRock ?? 0) || (t + u.i) % 6 || m.worn || S.orders.holdFire || !ready(us, u, stones(us) ? MIGHT.keep : 0)) return false;
  if (raises(us, u)) return true; const from = source(us, u), cost = from?.loose ? tosses(from.loose) : MIGHT.heave; if (from && !ready(us, u, cost + (stones(us) ? MIGHT.keep : 0))) { m.nextRock = t + 18; return false; } if (!from || (from.pile && !hasShot(S, 'stones'))) { if (from) spendShot(S, 'stones', u.id); /* says that there is no money left */ m.nextRock = t + 18; return false; }
  const k = choose(us, u, ROCK.reach, ROCK.speed, .17, before(us, u, 0, 1.05, .1)); if (!k) { m.nextRock = t + 18; return false; }
  us.go(u, null); m.mark = k.id; m.over = k.over ? 1 : 0; m.seen = t; m.job = 'own'; begin(us, u, 'heave'); spend(us, u, cost); return true;
}
const named = (us: Units, k: Mark) => k.person ? us.name(k.person) : label(k.id);

/** Returns true while the rock has him busy. */
export function mountain(us: Units, u: Person): boolean {
  const S = us.sim, t = S.tick, m = u.mem, left = mightLeft(u, t); if (left < MIGHT.worn) m.worn = 1; else if (left > MIGHT.again) m.worn = 0;
  if (m.step && Number(m.seen) < t - 1) { letDrop(us, u); begin(us, u, null); m.job = ''; } // knocked down in the middle of it
  if (saves(us, u) || m.step) m.seen = t; else return rests(us, u);
  const step = m.step as string, k = t - Number(m.from), b = held(us, u); us.root(u); m.job = 'own';
  const ends = (rest = 0) => { begin(us, u, null); m.job = ''; m.hx = m.vx = null; m.lead = 0; u.face = null; m.nextRock = t + rest; return true; }, show = (pose: number, all: number) => { u.pose = pose; u.poseT = Math.min(.99, k / all); };
  if (step === 'heave') {
    show(CRAFT.heave, CRAFTS.heave); const f = markOf(us, m.mark as string); if (f && k < PUNCH) turn(u, f.at, .14); us.note(u, 'shoot', f ? `Throwing a rock at ${named(us, f)}` : 'Throwing a rock');
    if (k === RISES) S.later(() => {
      const from = m.step === 'heave' ? source(us, u) : null; if (!from || (from.pile && !spendShot(S, 'stones', u.id))) return; const { at, pile, loose } = from; if (loose) { loose.shifted = true; loose.side = 'home'; loose.rb.setLinearDamping(.02); m.stone = loose.id;
        const all = [loose]; if (loose.rb.mass() <= FALLEN.handy) while (all.length < FALLEN.many) { const b = lying(us, u, FALLEN.handy, all); if (!b || tosses(b) + (stones(us) ? MIGHT.keep : 0) > mightLeft(u, S.tick)) break; spend(us, u, tosses(b)); b.shifted = true; b.side = 'home'; b.rb.setLinearDamping(.02); all.push(b); } m.more = all.slice(1).map(b => b.id).join(' ') || null;
        S.emit('heave', u.id, `${label(u.id)} took up ${all.map(b => label(b.id)).join(' and ')}`, at, { other: loose.id }); return; } const n = S.boulder(at, [0, 2, 0], pile ? ROCKS.mass : ROCK.mass * (u.equipment === 'mountainMage' ? 1.3 : 1), 'home', pile ? pile.id : u.id); m.stone = n.id;
      if (pile) { pile.used++; pile.b.aux = pile.used / ROCKS.n; } S.emit('heave', u.id, `${label(u.id)} ${pile ? 'took a rock from the pile' : 'broke a rock out of the ground'}`, at, { other: n.id });
    });
    if (k === PUNCH && b) {
      const p = S.pos(b), flat = m.over && f ? arc(p, f.at) : null, g = m.over ? f : f && line(us, u, p, f.at, ROCK.speed, .17, f.engine?.b, b) ? f : choose(us, u, ROCK.reach, ROCK.speed, .17, p, b) ?? f, at = g ? aims(us, u, g, p, flat ? Math.hypot(flat[0], flat[2]) : ROCK.speed) : before(us, u, 0, 0, 12), w = (m.over ? arc(p, at) : null) ?? S.shots.solve(p, at, ROCK.speed) ?? mul(rot(yawQ(u.yaw), [0, .34, .94]), ROCK.speed); if (!misses(us, u, p, w, m.over ? Math.hypot(at[0] - p[0], at[2] - p[2]) / Math.hypot(w[0], w[2]) : .6, .17, true)) { letDrop(us, u); return true; } /* somebody has stepped in the way */ const also = others(us, u); m.stone = m.more = null; b.rb.setLinvel(v(w), true); b.rb.setAngvel({ x: w[2] * .4, y: 1, z: -w[0] * .4 }, true); S.engines.throwing.track(b, u.id, [0, 0, 0]); S.emit('fired', u.id, `${label(u.id)} threw ${also.length ? `${also.length + 1} stones` : 'a rock'}${g ? ` at ${named(us, g)}` : ''}`, p, { other: b.id, power: b.rb.mass() });
      for (const o of also) { // each its own way, at the same one or at somebody beside him
        const q = S.pos(o), k = g?.person && us.list.filter(e => e.side === 'raid' && able(e) && e !== g.person && !flyer(e) && Math.hypot(e.x - g.at[0], e.z - g.at[2]) < 2).map(e => markOf(us, e.id))[also.indexOf(o)] || g, to = k ? aims(us, u, k, q, flat ? Math.hypot(flat[0], flat[2]) : ROCK.speed) : at, x = (m.over ? arc(q, to) : null) ?? S.shots.solve(q, to, ROCK.speed) ?? w;
        const s = S.rand(u.i * 31 + S.tick, also.indexOf(o)) - .5, z: V3 = [x[0] + s * .6, x[1], x[2] - s * .6]; if (!misses(us, u, q, z, .6, .17, true)) continue; o.rb.setLinvel(v(z), true); o.rb.setAngvel({ x: z[2] * .4, y: 1, z: -z[0] * .4 }, true); S.engines.throwing.track(o, u.id, [0, 0, 0]);
      }
    }
    return k < CRAFTS.heave ? true : ends(ROCK.rest * HZ);
  }
  if (step === 'aside') { show(CRAFT.aside, CRAFTS.aside); us.note(u, 'shoot', 'Turning a stone aside'); if (b && k < 34) turn(u, S.pos(b), .2); if (k === 33 && b) S.emit('swerve', u.id, `${label(u.id)} pushed ${label(b.id)} aside`, S.pos(b), { other: b.id }); if (k >= 36) m.stone = null; return k < CRAFTS.aside ? true : ends(20); }
  if (step === 'ward') { const g = us.find(m.mark as string); if (g && k < 40) turn(u, [g.x, g.y, g.z], .25); us.note(u, 'shoot', k < 50 ? 'Stopping broken stone in the air' : 'Letting broken stone down'); if (k < CRAFTS.catch) show(CRAFT.catch, CRAFTS.catch); else { u.pose = CRAFT.hold; u.poseT = (k - CRAFTS.catch) % CRAFTS.hold / CRAFTS.hold; } if (k < CRAFTS.ward) return true; m.bits = null; return ends(20); }
  if (!b) { const all = step === 'hurl' ? CRAFTS.hurl : step === 'lower' ? CRAFTS.lower : 0; if (!m.gone || k >= all) { m.gone = 0; return ends(30); } show(CRAFT[step as 'hurl'], all); return true; } // it is on its way, or it burst, or fell
  if ((step === 'hurl' || step === 'lower') && !m.lead && !hands(us, b.id).some(o => o.mem.lead)) { m.lead = 1; if (m.hx == null) [m.hx, m.hy, m.hz] = S.pos(b); if (step === 'hurl') { begin(us, u, 'lower'); return true; } } // whoever led is gone: down with it
  const p = S.pos(b), lead = !!m.lead; turn(u, p, step === 'hurl' ? .3 : .2);
  if (step === 'catch') { show(CRAFT.catch, CRAFTS.catch); us.note(u, 'shoot', 'Stopping a stone in the air'); if (k < CRAFTS.catch) return true; if (hands(us, b.id).every(o => o.mem.hx == null)) { letDrop(us, u); return ends(20); } /* it got past him */ begin(us, u, 'hold'); return true; }
  if (step === 'raise') {
    us.note(u, 'shoot', hands(us, b.id).length > 1 ? 'Raising a heavy stone together' : 'Raising a fallen stone'); if (k < CRAFTS.catch) show(CRAFT.catch, CRAFTS.catch); else { u.pose = CRAFT.hold; u.poseT = (k - CRAFTS.catch) % CRAFTS.hold / CRAFTS.hold; }
    if (k === STAMP && lead) S.emit('heave', u.id, `${label(u.id)} raised ${label(b.id)}`, p, { other: b.id }); if (k < CRAFTS.raise) return true;
    if (dist(p, [+m.hx!, +m.hy!, +m.hz!]) > .8) { m.spurn = b.id; m.spurnAt = t + 20 * HZ; letDrop(us, u); return ends(20); } /* it is stuck */ begin(us, u, 'hold'); return true;
  }
  if (step === 'hold') {
    u.pose = CRAFT.hold; u.poseT = k % CRAFTS.hold / CRAFTS.hold; us.note(u, 'shoot', 'Holding a stone in the air'); if (k % 15 === 0) spend(us, u, MIGHT.hold / 4, k % 60 === 0); const men = hands(us, b.id), boss = men.find(o => o.mem.lead), cost = toThrow(b.rb.mass()) / men.length;
    if (!lead) { if (!boss) m.lead = 1; if (boss && ['hurl', 'lower'].includes(boss.mem.step as string)) { if (boss.mem.step === 'hurl') spend(us, u, cost); begin(us, u, boss.mem.step as string); } if (m.hx == null && boss) [m.hx, m.hy, m.hz] = [boss.mem.hx, boss.mem.hy, boss.mem.hz]; return true; }
    if (k < (m.own ? QUICK : HOLDS) && left > cost + 1) return true; const V = pace(b.rb.mass(), men.length), f = left > cost ? choose(us, u, Math.min(30, V * V / G - 1), V, girth(b), p, b) : null; if (f) { m.mark = f.id; m.pace = V; spend(us, u, cost); begin(us, u, 'hurl'); return true; }
    if (k < HOLDS * 3 && left > cost + 12) return true; begin(us, u, 'lower'); return true; // nobody to throw it at yet, or no strength left to do it
  }
  if (step === 'hurl') {
    show(CRAFT.hurl, CRAFTS.hurl); us.note(u, 'shoot', m.own ? 'Throwing a fallen stone' : 'Throwing the stone back'); const goes = Math.round(CRAFTS.hurl * HIT); if (!lead) return k < CRAFTS.hurl ? true : ends(30);
    const f = markOf(us, m.mark as string), V = Number(m.pace); if (k === goes - 11) {
      const goal = (f: Mark | null) => f ? aims(us, u, f, p, V) : before(us, u, 0, 0, 14), way = (at: V3) => S.shots.solve(p, at, V) ?? mul(rot(yawQ(u.yaw), [0, .5, .86]), V), free = (w: V3, k: Mark | null) => misses(us, u, p, w, .9, girth(b) + .08, true) && (!k || !!line(us, u, p, k.at, V, girth(b), k.engine?.b, b)); let at = goal(f), w = way(at);
      if (!free(w, f)) { // somebody has stepped in the way since: at another one, or down with it
        const g = choose(us, u, Math.min(30, V * V / G - 1), V, girth(b), p, b); if (g) { at = goal(g); w = way(at); } if (!g || !free(w, g)) { for (const o of hands(us, b.id)) { o.mem.spurn = b.id; o.mem.spurnAt = t + 8 * HZ; begin(us, o, 'lower'); } return true; } m.mark = g.id;
      }
      [m.vx, m.vy, m.vz] = w; [m.kx, m.ky, m.kz] = at;
    }
    if (k >= goes - 11 && m.vx != null) { const w = S.shots.solve(p, [+m.kx!, +m.ky!, +m.kz!], V); if (w) [m.vx, m.vy, m.vz] = w; }
    if (k === goes) { const men = hands(us, b.id).length; leave(us, u, b); S.engines.throwing.track(b, u.id, [0, 0, 0]); S.emit('fired', u.id, `${label(u.id)} ${m.own ? men > 1 ? 'and another mage threw' : 'threw' : 'threw'} ${label(b.id)}${m.own ? '' : ' back'}${f ? ` at ${named(us, f)}` : ''}`, p, { other: b.id, power: b.rb.mass() }); }
    return true;
  }
  show(CRAFT.lower, CRAFTS.lower); us.note(u, 'shoot', 'Letting the stone down'); const drops = Math.round(CRAFTS.lower * HIT), deep = under(us, b, us.feet(u)) < us.feet(u) - .8;
  if (k >= 12 && deep && lead && Number(m.waits ?? 0) < 4 * HZ && us.home.some(o => !o.b.gone && o.mem.stone !== b.id && us.feet(o) < p[1] && Math.hypot(o.x - p[0], o.z - p[2]) < girth(b) + .8)) { m.waits = Number(m.waits ?? 0) + 1; for (const o of hands(us, b.id)) o.mem.from = Number(o.mem.from) + 1; return true; } // not on somebody at the foot of the wall
  if (k >= (deep ? 12 : drops) && lead) { m.waits = 0; leave(us, u, b); if (deep) S.engines.throwing.track(b, u.id, [0, 0, 0]); else { b.rb.setLinearDamping(.5); b.rb.setAngularDamping(3); } S.emit('settle', u.id, `${label(u.id)} let ${label(b.id)} ${deep ? 'fall outside' : 'down'}`, p, { other: b.id }); }
  return true;
}
/** The stone is out of everybody's hands, and from now on it is the castle's. */
function leave(us: Units, u: Person, b: Body) { for (const o of hands(us, b.id)) { o.mem.stone = null; o.mem.gone = 1; } b.side = 'home'; b.parent = u.id; }
/** Nothing to do for now. Worn out, he stands bent over until he has some of his strength back. */
function rests(us: Units, u: Person): boolean { if (!u.mem.worn || us.foe(u, 3) || u.goal || u.mem.march) return false; u.pose = CRAFT.tired; u.poseT = 0; us.root(u); us.note(u, 'guard', 'Getting his strength back'); return true; }
