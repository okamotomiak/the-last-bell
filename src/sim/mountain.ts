// The dwarven mountain mage: he moves rock without touching it. He breaks a rock out of the ground and sends it off with a punch, both fists or a kick, and he brings a stone from a catapult to a stop
// in the air, holds it there and throws it back. The rocks and stones are ordinary bodies all the while. He only pushes them, never harder than `FORCE`, and that alone decides what he
// can stop: a catapult's stone yes, a trebuchet's not, unless two of them push together. See "Dwarven mountain mage" in DESIGN.md. Every choice about him is one of the numbers below.
import { label, type V3 } from './model.ts';
import { HZ } from './tune.ts';
import { CRAFT, CRAFTS, HIT, MIGHT, PUNCH, rested, RISES, ROCK } from './craft.ts';
import { add, arr, clamp, dist, len, mul, qo, rot, sub, v, yawQ } from './math.ts';
import { heart, lies, vast } from './golem.ts';
import { unseen } from './irregulars.ts';
import { told } from './chase.ts';
import { judged } from './shots.ts';
import { flyer } from './air.ts';
import { isWooden, type Body } from './sim.ts';
import type { Engine } from './engines.ts';
import { able, type Person, type Units } from './units.ts';

/** The most he can push with, in newtons, and metres from him at which he gets hold of something that flies. */
export const FORCE = 14000, GRIP = 6.5;
/** How near to him a stone's path has to pass, and how long before that he starts to move, in ticks. */
export const SAVES = 3.6, SOON = 37;
/** Kilos below which a stone is none of his business: that is an arrow's or a bolt's weight. */
const LEAST = 25;
/** Where he keeps a stone he has stopped: metres before him and over his feet. */
const KEEPS = { near: 1.5, far: 2.5, low: 1.7, high: 2.7 } as const, /** and how long at least, in ticks */ HOLDS = 50;
/** The most a stone is given on its way back, metres a second. */
const BACK = 18;

export const isMage = (u: { type: string }) => u.type === 'mountainMage';
const G = 9.81, begin = (us: Units, u: Person, step: string | null) => { u.mem.step = step; u.mem.from = us.sim.tick; };
export const mightLeft = (u: Person, tick: number) => rested(Number(u.mem.might ?? MIGHT.full), tick - Number(u.mem.mightTick ?? tick));
function spend(us: Units, u: Person, cost: number, tell = true) {
  const t = us.sim.tick, left = Math.max(0, mightLeft(u, t) - cost * us.combat(u).time); u.mem.might = left; u.mem.mightTick = t; if (tell) us.sim.emit('might', u.id, '', us.at(u), { might: +left.toFixed(1) });
}
/** What he stands on, if it is earth or stone. On planks he feels nothing. */
export function grounded(us: Units, u: Person): boolean {
  const S = us.sim, h = S.w.castRay(new S.R.Ray({ x: u.x, y: us.feet(u) + .2, z: u.z }, { x: 0, y: -1, z: 0 }), .7, true, undefined, undefined, undefined, undefined, c => { const b = S.bodyOf(c); return !b || !['unit', 'trap', 'bolt', 'ladder'].includes(b.kind); });
  if (!h) return us.feet(u) - S.floor(u.x, u.z, us.feet(u) + .3) < .3; const b = S.bodyOf(h.collider); return !b || !(isWooden(b) || b.kind === 'stairs' || b.kind === 'bridge' || b.kind === 'engine' || b.kind === 'building');
}
/** The ground below a stone, not counting the stone, nor whoever stands under it. */
function under(us: Units, b: Body, y: number): number { const S = us.sim, p = S.pos(b), h = S.w.castRay(new S.R.Ray(v(p), { x: 0, y: -1, z: 0 }), 12, true, undefined, undefined, undefined, b.rb, c => { const o = S.bodyOf(c); return !o || !['unit', 'trap', 'bolt', 'ladder'].includes(o.kind); }); return h ? p[1] - h.timeOfImpact : y; }
const chest = (us: Units, u: Person): V3 => [u.x, us.feet(u) + 1.3, u.z];
const held = (us: Units, u: Person): Body | undefined => { const b = u.mem.stone ? us.sim.body(u.mem.stone as string) : undefined; return b && !b.gone ? b : undefined; };
/** Everybody whose strength is on that stone. */
const hands = (us: Units, id: string) => us.home.filter(o => isMage(o) && o.mem.stone === id && able(o));
/** Lets go of whatever he has in the air. */
export function letDrop(us: Units, u: Person) { const b = held(us, u); u.mem.stone = null; if (b) b.rb.setLinearDamping(.02); }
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
function comes(us: Units, u: Person): { b: Body; w: V3 } | null {
  const S = us.sim, c = chest(us, u); let best = SOON + 1, out: { b: Body; w: V3 } | null = null;
  for (const f of S.engines.throwing.flying()) {
    if (f.b.side !== 'raid' || f.b.kind !== 'boulder' || f.b.rb.mass() < LEAST || hands(us, f.b.id).length) continue; const p = S.pos(f.b); if (Math.hypot(p[0] - c[0], p[2] - c[2]) > 30) continue;
    const w = arr(f.b.rb.linvel()), n = passes(p, w, c); if (len(w) < 6 || n.d > SAVES || n.t >= best || n.t < 6 || !S.shots.visible(us.eye(u), p, [f.b.id])) continue; best = n.t; out = { b: f.b, w };
  }
  return out;
}
/** Free to catch something: on his feet, on firm ground and not at it already. */
const ready = (us: Units, u: Person, cost: number) => able(u) && !u.b.gone && !u.engine && !u.climb && !u.leap && !u.vault && us.sim.tick >= Number(u.mem.stunned ?? 0) && u.cap <= 0 && (!u.mem.step || (u.mem.step === 'heave' && us.sim.tick - Number(u.mem.from) < PUNCH - 2)) && mightLeft(u, us.sim.tick) >= cost && grounded(us, u);
/** He does not run from a stone that he can turn aside. */
export const trusts = (us: Units, u: Person) => isMage(u) && ready(us, u, MIGHT.aside);
function saves(us: Units, u: Person): boolean {
  if (!us.sim.engines.throwing.flying().length || !ready(us, u, MIGHT.aside)) return false; const S = us.sim, k = comes(us, u); if (!k) return false;
  const p = S.pos(k.b), m = k.b.rb.mass(), all = us.home.filter(o => o !== u && isMage(o) && ready(us, o, MIGHT.stop) && passes(p, k.w, chest(us, o)).d < SAVES + 1.5), take = (o: Person, step: string, cost: number) => {
    if (o.mem.step) letDrop(us, o); us.quit(o); us.go(o, null); o.seat = null; o.mem.stone = k.b.id; o.mem.seen = S.tick; o.mem.job = 'own'; o.mem.hx = o.mem.mark = null; begin(us, o, step); spend(us, o, cost);
  };
  const need = needs(m, k.w), n = Math.ceil(need / FORCE), can = mightLeft(u, S.tick) >= MIGHT.stop && n <= all.length + 1; take(u, can ? 'catch' : 'aside', can ? MIGHT.stop : MIGHT.aside);
  if (can) for (const o of all.slice(0, n - 1)) take(o, 'catch', MIGHT.stop);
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
    if (!isMage(u) || !u.mem.stone) continue; const b = held(us, u), m = u.mem; if (!b || !able(u) || u.b.gone || Number(m.seen) < t - 2) { letDrop(us, u); if (!able(u)) m.step = null; continue; } if (done.has(b.id)) continue;
    const step = m.step as string, k = t - Number(m.from), p = S.pos(b), w = arr(b.rb.linvel());
    if (step === 'heave') { steer(us, b, before(us, u, -.1, 1.05, .82), ROCK.mass * 90, 5); continue; }
    const men = hands(us, b.id); if (men.some(o => o.mem.lead) && !m.lead) continue; done.add(b.id); const most = FORCE * men.length, far = dist(p, chest(us, u));
    if (step === 'aside') { if (far < GRIP && k >= 10) { const s = shoves(us, u, b); if (m.hx == null) [m.hx, m.hy, m.hz] = s; b.rb.applyImpulse(v(mul([+m.hx!, +m.hy!, +m.hz!], most / HZ)), true); } continue; }
    if (step === 'catch' && m.hx == null) { // it comes to rest where it comes to rest
      if (far > GRIP || k < 8) continue; push(b, [0, 0, 0], most); if (len(w) > 1.2) continue; S.engines.throwing.drop(b); const L = Math.hypot(p[0] - u.x, p[2] - u.z) || 1, d = clamp(L, KEEPS.near, KEEPS.far), y = us.feet(u);
      [m.hx, m.hy, m.hz] = [u.x + (p[0] - u.x) / L * d, clamp(p[1], y + KEEPS.low, y + KEEPS.high), u.z + (p[2] - u.z) / L * d]; S.emit('halt', u.id, `${label(u.id)} stopped ${label(b.id)} in the air`, p, { other: b.id, power: b.rb.mass() }); continue;
    }
    if (m.hx == null) continue; const to: V3 = [+m.hx, +m.hy!, +m.hz!];
    if (step === 'hurl') { // drawn in low beside him, and then all he has along the way it is to go
      const goes = Math.round(CRAFTS.hurl * HIT), wants = m.vx != null && k >= goes - 11 ? [+m.vx, +m.vy!, +m.vz!] as V3 : null; if (!wants) { steer(us, b, k < goes - 11 ? before(us, u, -.5, 1.5, KEEPS.near) : to, most, 5); continue; } push(b, wants, most * 1.4); continue;
    }
    if (step === 'lower') { const y = under(us, b, us.feet(u)) + b.dims[0] + .03, k0 = clamp(k / (CRAFTS.lower * HIT - 3), 0, 1); steer(us, b, [to[0], to[1] + (y - to[1]) * k0 * k0 * (3 - 2 * k0), to[2]], most, 5); continue; }
    steer(us, b, [to[0], to[1] + .05 * Math.sin(t / 11), to[2]], most, 2.2);
  }
}

// ---- what he throws at ----
type Mark = { id: string; at: V3; w: V3; person?: Person; engine?: Engine };
/** The speed that brings a stone from there to there, if his own people are not in its way and nothing solid is. */
function line(us: Units, u: Person, p: V3, to: V3, speed: number, r: number, aim?: Body, own: Body = u.b): V3 | null {
  const S = us.sim, w = S.shots.solve(p, to, speed); if (!w) return null; const T = Math.hypot(to[0] - p[0], to[2] - p[2]) / Math.max(.1, Math.hypot(w[0], w[2]));
  for (const o of us.home) { if (o === u || !able(o)) continue; const L2 = w[0] * w[0] + w[2] * w[2], s = clamp(((o.x - p[0]) * w[0] + (o.z - p[2]) * w[2]) / L2, 0, T + .1), y = p[1] + w[1] * s - G * s * s / 2; if (Math.hypot(p[0] + w[0] * s - o.x, p[2] + w[2] * s - o.z) < o.r + r + .35 && Math.abs(y - o.y) < o.hh + o.r + r + .2) return null; }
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
const threat: Readonly<Record<string, number>> = { shield: 5, captain: 6, blackKnight: 5, troll: 4, siegeGiant: 5, zombear: 6, golem: 4, orc: 3, ladder: 6, powderGoblin: 9, necromancer: 10, crew: 3 };
/** The raider or engine best worth a rock from where he stands. `reach` and `speed` for a stone he throws back. */
function choose(us: Units, u: Person, reach: number, speed: number, r: number, p: V3, own?: Body): Mark | null {
  const S = us.sim, want = told(us, u), list: (Mark & { s: number })[] = [], far = (q: V3) => Math.hypot(q[0] - u.x, q[2] - u.z);
  for (const o of us.list) { if (o.side !== 'raid' || !able(o) || o.state === 'retreat' || flyer(o) || unseen(o, u)) continue; const k = markOf(us, o.id); if (!k) continue; const d = far(k.at); if (d < ROCK.near || d > reach) continue; const near = us.list.filter(q => q.side === 'raid' && able(q) && Math.hypot(q.x - o.x, q.z - o.z) < 1.3).length; list.push({ ...k, s: d - (threat[o.type] ?? 0) - near * 1.2 - (o.state === 'climb' ? 9 : 0) - (o.id === want || (o.engine && o.engine === want) ? 200 : 0) }); }
  for (const e of S.engines.list) { const k = markOf(us, e.id); if (!k) continue; const d = far(k.at); if (d >= ROCK.near && d <= reach) list.push({ ...k, s: d + (S.engines.lame(e) ? 60 : r > .2 ? -14 : 2) - (e.id === want ? 200 : 0) }); }
  return list.sort((a, b) => a.s - b.s).slice(0, 7).find(k => (k.engine || S.shots.visible(us.eye(u), k.at, [k.id])) && line(us, u, p, k.at, speed, r, k.engine?.b, own)) ?? null;
}
const stones = (us: Units) => us.sim.engines.list.some(e => e.alive && e.side === 'raid' && (e.type === 'catapult' || e.type === 'trebuchet') && !us.sim.engines.lame(e) && !us.sim.engines.throwing.spent(e));
/** Begins a throw if there is somebody to throw at. False when there is not, or he cannot. */
export function heaves(us: Units, u: Person): boolean {
  const S = us.sim, t = S.tick, m = u.mem; if (m.step || t < Number(m.nextRock ?? 0) || (t + u.i) % 6 || m.worn || S.orders.holdFire || !ready(us, u, MIGHT.heave + (stones(us) ? MIGHT.keep : 0))) return false;
  const k = choose(us, u, ROCK.reach, ROCK.speed, .17, before(us, u, 0, 1.05, .1)); if (!k) { m.nextRock = t + 18; return false; }
  us.go(u, null); m.mark = k.id; m.seen = t; m.job = 'own'; begin(us, u, 'heave'); spend(us, u, MIGHT.heave); return true;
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
    if (k === RISES) { const r = Math.cbrt(ROCK.mass / 200) * .32, q = before(us, u, 0, 0, .85), y = S.floor(q[0], q[2], us.feet(u) + .3), at: V3 = Math.abs(y - us.feet(u)) < .5 ? [q[0], y + r, q[2]] : before(us, u, 0, r, .5); S.later(() => { if (m.step !== 'heave') return; const n = S.boulder(at, [0, 2, 0], ROCK.mass, 'home', u.id); m.stone = n.id; S.emit('heave', u.id, `${label(u.id)} broke a rock out of the ground`, at, { other: n.id }); }); }
    if (k === PUNCH && b) {
      const p = S.pos(b), g = f ?? choose(us, u, ROCK.reach, ROCK.speed, .17, p), at = g ? aims(us, u, g, p, ROCK.speed) : before(us, u, 0, 0, 12), w = S.shots.solve(p, at, ROCK.speed) ?? mul(rot(yawQ(u.yaw), [0, .34, .94]), ROCK.speed); m.stone = null; b.rb.setLinvel(v(w), true); b.rb.setAngvel({ x: w[2] * .4, y: 1, z: -w[0] * .4 }, true); S.engines.throwing.track(b, u.id, [0, 0, 0]); S.emit('fired', u.id, `${label(u.id)} threw a rock${g ? ` at ${named(us, g)}` : ''}`, p, { other: b.id, power: ROCK.mass });
    }
    return k < CRAFTS.heave ? true : ends(ROCK.rest * HZ);
  }
  if (step === 'aside') { show(CRAFT.aside, CRAFTS.aside); us.note(u, 'shoot', 'Turning a stone aside'); if (b && k < 34) turn(u, S.pos(b), .2); if (k === 33 && b) S.emit('swerve', u.id, `${label(u.id)} pushed ${label(b.id)} aside`, S.pos(b), { other: b.id }); if (k >= 36) m.stone = null; return k < CRAFTS.aside ? true : ends(20); }
  if (!b) { const all = step === 'hurl' ? CRAFTS.hurl : step === 'lower' ? CRAFTS.lower : 0; if (!m.gone || k >= all) { m.gone = 0; return ends(30); } show(CRAFT[step as 'hurl'], all); return true; } // it is on its way, or it burst, or fell
  const p = S.pos(b), lead = !!m.lead; turn(u, p, step === 'hurl' ? .3 : .2);
  if (step === 'catch') { show(CRAFT.catch, CRAFTS.catch); us.note(u, 'shoot', 'Stopping a stone in the air'); if (k < CRAFTS.catch) return true; if (hands(us, b.id).every(o => o.mem.hx == null)) { letDrop(us, u); return ends(20); } /* it got past him */ begin(us, u, 'hold'); return true; }
  if (step === 'hold') {
    u.pose = CRAFT.hold; u.poseT = k % CRAFTS.hold / CRAFTS.hold; us.note(u, 'shoot', 'Holding a stone in the air'); if (k % 15 === 0) spend(us, u, MIGHT.hold / 4, k % 60 === 0); const men = hands(us, b.id), boss = men.find(o => o.mem.lead);
    if (!lead) { if (!boss) m.lead = 1; if (boss && ['hurl', 'lower'].includes(boss.mem.step as string)) begin(us, u, boss.mem.step as string); if (m.hx == null && boss) [m.hx, m.hy, m.hz] = [boss.mem.hx, boss.mem.hy, boss.mem.hz]; return true; }
    if (k < HOLDS && left > MIGHT.hurl + 1) return true; const V = Math.min(BACK, Math.sqrt(2 * FORCE * men.length * 1.2 / b.rb.mass())), f = left > MIGHT.hurl ? choose(us, u, Math.min(30, V * V / G - 1), V, b.dims[0], p, b) : null; if (f) { m.mark = f.id; m.pace = V; spend(us, u, MIGHT.hurl); begin(us, u, 'hurl'); return true; }
    if (k < HOLDS * 3 && left > MIGHT.hurl + 12) return true; begin(us, u, 'lower'); return true; // nobody to throw it at yet, or no strength left to do it
  }
  if (step === 'hurl') {
    show(CRAFT.hurl, CRAFTS.hurl); us.note(u, 'shoot', 'Throwing the stone back'); const goes = Math.round(CRAFTS.hurl * HIT); if (!lead) return k < CRAFTS.hurl ? true : ends(30);
    const f = markOf(us, m.mark as string), V = Number(m.pace); if (k === goes - 11) { const at = f ? aims(us, u, f, p, V) : before(us, u, 0, 0, 14), w = S.shots.solve(p, at, V) ?? mul(rot(yawQ(u.yaw), [0, .5, .86]), V); [m.vx, m.vy, m.vz] = w; [m.kx, m.ky, m.kz] = at; }
    if (k >= goes - 11 && m.vx != null) { const w = S.shots.solve(p, [+m.kx!, +m.ky!, +m.kz!], V); if (w) [m.vx, m.vy, m.vz] = w; }
    if (k === goes) { leave(us, u, b); S.engines.throwing.track(b, u.id, [0, 0, 0]); S.emit('fired', u.id, `${label(u.id)} threw ${label(b.id)} back${f ? ` at ${named(us, f)}` : ''}`, p, { other: b.id, power: b.rb.mass() }); }
    return true;
  }
  show(CRAFT.lower, CRAFTS.lower); us.note(u, 'shoot', 'Letting the stone down'); const drops = Math.round(CRAFTS.lower * HIT), deep = under(us, b, us.feet(u)) < us.feet(u) - .8;
  if (k === (deep ? 12 : drops) && lead) { leave(us, u, b); if (deep) S.engines.throwing.track(b, u.id, [0, 0, 0]); else { b.rb.setLinearDamping(.5); b.rb.setAngularDamping(3); } S.emit('settle', u.id, `${label(u.id)} let ${label(b.id)} ${deep ? 'fall outside' : 'down'}`, p, { other: b.id }); }
  return true;
}
/** The stone is out of everybody's hands, and from now on it is the castle's. */
function leave(us: Units, u: Person, b: Body) { for (const o of hands(us, b.id)) { o.mem.stone = null; o.mem.gone = 1; } b.side = 'home'; b.parent = u.id; }
/** Nothing to do for now. Worn out, he stands bent over until he has some of his strength back. */
function rests(us: Units, u: Person): boolean { if (!u.mem.worn || us.foe(u, 3) || u.goal || u.mem.march) return false; u.pose = CRAFT.tired; u.poseT = 0; us.root(u); us.note(u, 'guard', 'Getting his strength back'); return true; }
