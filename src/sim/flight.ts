// How the dwarves get about on their steam cables. Nothing here floats: three things move a dwarf who is off his feet, and no others. His legs, once, as he jumps. Gravity.
// And the winches on his hips, which can only pull, and only toward the place where the hooks sit. A flight is planned by trying jumps and pulls until one ends where he wants to go;
// where none does, he cannot get there, and has to walk nearer first. See "Steam cables" in DESIGN.md.
import type { V3 } from './model.ts';
import { HZ } from './tune.ts';
import type { Collider, ImpulseJoint } from '@dimforge/rapier3d-compat';
import { footing } from './air.ts';
import { clamp, qinv, rot } from './math.ts';
import type { Body } from './sim.ts';
import type { Person, Units } from './units.ts';

const middle = (u: Person) => u.hh + u.r + .02;
const v3 = (p: V3) => ({ x: p[0], y: p[1], z: p[2] });

export const G = 9.81;
/** Metres a second his legs give him, up and along, from a standing leap. */
export const LEGS = { up: 3.3, out: 3.4 } as const;
/** Cable acceleration in m/s² and engagement in ticks. Only travel swings can overdrive. */
export const WINCH = { most: 26, ramp: 5, burst: 50, ladenBurst: 40, burstRamp: 2 } as const;
/** What he can do about a target that moves while he is in the air, by reeling in one cable more than the other, and how fast he may still be going when he gets there. */
const TRIM = 5, FAST = 9;
/** How quickly his boots stop him once he is down, in metres a second less each second. */
export const SKID = 9;

export interface Flight { second?: V3; /** how he leaves the ground */ v: V3; pull: number; /** ticks the winches turn */ on: number; /** ticks in the air */ take: number; /** what he does when he gets there */ end: V3; /** the tick on which the winches start: at once, or late, to break a fall */ from?: number }
const s: V3 = [0, 0, 0], w: V3 = [0, 0, 0], at: V3 = [0, 0, 0], STILL: V3 = [0, 0, 0];
/** What the winches give on tick `k`: they bite, hold, and let off. */
const bite = (pull: number, on: number, k: number, d: number) => k < 0 ? 0 : pull * Math.min(1, (k + 1) / (pull > WINCH.most ? WINCH.burstRamp : WINCH.ramp), (on - k) / 3, d / .8);
/** Both winches stay under tension until release. Sum their independent
 * impulses before integrating gravity, in the planner and in Rapier. */
function pairedStep(p: V3, left: V3, right: V3, pull: number, k: number): V3 {
  const dv: V3 = [0, 0, 0];
  const amount = pull * Math.min(1, (k + 1) / WINCH.burstRamp) / HZ;
  for (const h of [left, right]) {
    const x = h[0] - p[0], y = h[1] - p[1], z = h[2] - p[2];
    const scale = amount / Math.max(.8, Math.hypot(x, y, z));
    dv[0] += x * scale; dv[1] += y * scale; dv[2] += z * scale;
  }
  return dv;
}

/** One tick of it, on `p` and `v`. */
export function advanceFlight(p: V3, v: V3, hook: V3, pull: number, on: number, k: number, second?: V3) {
  if (second && k < on) {
    const dv = pairedStep(p, hook, second, pull, k);
    for (let i = 0; i < 3; i++) { v[i] += dv[i] - (i === 1 ? G / HZ : 0); p[i] += v[i] / HZ; }
    return;
  }
  const x = hook[0] - p[0], y = hook[1] - p[1], z = hook[2] - p[2], d = Math.hypot(x, y, z), a = k < on && d > .05 ? bite(pull, on, k, d) / d : 0;
  v[0] += x * a / HZ; v[1] += (y * a - G) / HZ; v[2] += z * a / HZ; for (let i = 0; i < 3; i++) p[i] += v[i] / HZ;
}
/** Where all of it ends, from tick `k` on. */
function run(p: V3, v: V3, hook: V3, pull: number, on: number, from: number, to: number, goes: V3 = STILL) { for (let i = 0; i < 3; i++) { s[i] = p[i]; w[i] = v[i]; } for (let k = from; k < to; k++) { for (let i = 0; i < 3; i++) at[i] = hook[i] + goes[i] * (k - from) / HZ; advanceFlight(s, w, at, pull, on, k); } }
/** His way there in the air, every so many ticks. */
export function track(a: V3, f: Flight, hook: V3, every = 4): V3[] { const b = f.from ?? 0, p: V3 = [...a], v: V3 = [...f.v], out: V3[] = [[...a]]; for (let k = 0; k < f.take; k++) { advanceFlight(p, v, hook, f.pull, f.on, k - b, f.second); if ((k + 1) % every === 0 || k === f.take - 1) out.push([...p]); } return out; }

const PULLS = [0, 9, 14, 19, WINCH.most], TAKES = [26, 32, 39, 47, 56, 66, 78, 92], SHARE = [.35, .6, .9], FINE = { pulls: [6, 10, 14, 18, 22, WINCH.most], share: [.2, .35, .5, .65, .8, .95] };
/** The easiest leap from `a` that ends at `c`, with the hooks at `hook` or without any. `legs` is how much of his usual jump he has, and `free` has the last word on the way. */
export function plan(a: V3, to: V3, hook: V3 | null, o: { legs?: number; fast?: number; /** least and most ticks */ take?: readonly [number, number]; /** how fast he is going already */ run?: V3; /** more ways to pull */ fine?: boolean; /** and how fast what he is after goes */ goes?: V3; /** the cable breaks his fall, and does not start him off */ brake?: boolean; free: (way: V3[]) => boolean }): Flight | null {
  const legs = o.legs ?? 1, had = o.run ?? [0, 0, 0], go = o.goes ?? STILL, found: (Flight & { cost: number })[] = [], v: V3 = [0, 0, 0];
  // A rappel from the tallest towers needs time for gravity to carry him
  // out over the lip and for the reel to slow him again before touchdown.
  for (const n of o.brake ? [...TAKES, 104, 116, 132, 148] : TAKES) {
    if (o.take && (n < o.take[0] || n > o.take[1])) continue; const T = n / HZ, c: V3 = [to[0] + go[0] * T, to[1], to[2] + go[2] * T];
    for (const pull of o.fine ? FINE.pulls : PULLS) { if (pull && !hook) break; for (const share of o.fine ? FINE.share : pull ? SHARE : [0]) {
      const on = Math.round(n * share), from = o.brake ? n - on : 0, h = hook ?? c; v[0] = (c[0] - a[0]) / T; v[1] = (c[1] - a[1]) / T + G * T / 2; v[2] = (c[2] - a[2]) / T; let miss = 9;
      for (let i = 0; i < 14 && miss > .03; i++) { run(a, v, h, pull, on, -from, n - from, go); miss = Math.hypot(c[0] - s[0], c[1] - s[1], c[2] - s[2]); if (miss > .03) for (let j = 0; j < 3; j++) v[j] += (c[j] - s[j]) / T; }
      const out = Math.hypot(v[0] - had[0], v[2] - had[2]), fast = Math.hypot(w[0], w[1], w[2]); if (miss > .03 || out > LEGS.out * legs || v[1] > LEGS.up * legs || v[1] < .4 || fast > (o.fast ?? FAST) || o.brake && w[1] > -.6 /* the cable is to let him down, not to fling him up again */) continue;
      found.push({ v: [...v], pull, on, take: n, end: [...w], from, cost: fast * .5 + out * .3 + v[1] * .3 + pull * .06 + T });
    } }
  }
  found.sort((x, y) => x.cost - y.cost); for (const f of found.slice(0, 16)) if (o.free(track(a, f, hook ?? to))) return f; return null;
}
// ---- the real thing ----
/** In the air he is as solid as on the ground. */
const ALOFT = 0x0001ffff;
/** The cable of everybody who hangs on one: a rope joint between his belt and whatever the hooks sit in, whose motor is the winch. */
const lines = new WeakMap<Person, ImpulseJoint>();
const pairs = new WeakMap<Person, { joint: ImpulseJoint; left: V3; right: V3 }>();
interface Motors { jointSetLimits(h: number, axis: number, min: number, max: number): void; jointConfigureMotorVelocity(h: number, axis: number, speed: number, factor: number): void; jointSetMotorMaxForce(h: number, axis: number, force: number): void }
/** Lets the cable go. */
export function loose(us: Units, u: Person) {
  for (const j of [lines.get(u), pairs.get(u)?.joint]) if (j?.isValid()) us.sim.w.removeImpulseJoint(j, true);
  lines.delete(u); pairs.delete(u);
}
export const tied = (u: Person) => lines.get(u)?.isValid() ?? false;
/** Off he goes: his legs give him the speed, and from here on the engine moves him. `holder` is what the hooks sit in, or nothing for the ground and the walls. */
export function launch(us: Units, u: Person, f: Flight, hook: V3 | null, holder?: Body) {
  const S = us.sim, m = u.mem, rb = u.b.rb; loose(us, u); m.ride = 'air'; u.climb = null; u.goal = null; u.path = []; m.pull = f.pull; m.reel = f.on; m.take = f.take; m.late = f.from ?? 0; rb.setGravityScale(1, true); u.b.col.setCollisionGroups(ALOFT); rb.setLinvel(v3(f.v), true);
  if (!hook || !f.pull) return; const at: V3 = [hook[0] - u.x, hook[1] - u.y, hook[2] - u.z], own = holder && !holder.gone ? holder : undefined, p = own && S.pos(own), local = p ? rot(qinv(S.rotation(own!)), [hook[0] - p[0], hook[1] - p[1], hook[2] - p[2]]) : hook;
  lines.set(u, S.w.createImpulseJoint(S.R.JointData.rope(Math.hypot(...at), v3(local), v3([0, 0, 0])), own?.rb ?? S.anchorage, rb, true));
  if (f.second) {
    const h = f.second, length = Math.hypot(h[0] - u.x, h[1] - u.y, h[2] - u.z);
    const joint = S.w.createImpulseJoint(S.R.JointData.rope(length, v3(h), v3([0, 0, 0])), S.anchorage, rb, true);
    pairs.set(u, { joint, left: hook, right: h });
  }
}
/** Where the hooks are by now. */
export function hookOf(u: Person): V3 | null { const j = lines.get(u); if (!j?.isValid()) return null; const b = j.body1(), p = b.translation(), q = b.rotation(), a = j.anchor1(), w = rot([q.x, q.y, q.z, q.w], [a.x, a.y, a.z]); return [p.x + w[0], p.y + w[1], p.z + w[2]]; }
/** He goes on with the same cable from where he is: another kick, another pull. */
export function kick(us: Units, u: Person, f: Flight) { const m = u.mem; m.pull = f.pull; m.reel = f.on; m.take = f.take; m.late = f.from ?? 0; u.b.rb.setLinvel(v3(f.v), true); }
/** One tick on the cable, before the engine takes its step. `aim` is where he still hopes to end, which may have moved. When the winches have done their work he lets go, unless he is to `keep` the cable for the next pull. Something he goes for `moves` along with whatever the hooks sit in. */
export function haul(us: Units, u: Person, k: number, aim?: V3, o: { keep?: boolean; moves?: boolean; swing?: boolean } = {}) {
  const j = lines.get(u), h = hookOf(u), rb = u.b.rb, m = u.mem, pull = Number(m.pull), on = Number(m.reel), n = Number(m.take), from = Number(m.late ?? 0); if (!j || !h) return; const raw = (j as unknown as { rawSet: Motors }).rawSet; if (k >= from + on && !o.keep) { loose(us, u); return; } if (k < from || k >= from + on) { slack(raw, j.handle); return; }
  const at = rb.translation(), lv = rb.linvel(), p: V3 = [at.x, at.y, at.z], v: V3 = [lv.x, lv.y, lv.z], x = h[0] - p[0], y = h[1] - p[1], z = h[2] - p[2], d = Math.hypot(x, y, z) || 1;
  const pair = pairs.get(u);
  if (pair) {
    // Even Stop can clear the journey while the flight is still live.
    if (!pair.joint.isValid() || [pair.left, pair.right].some(point =>
      !supported(us, point) || !us.sim.shots.sees(p, point))) { loose(us, u); return; }
    const dv = pairedStep(p, pair.left, pair.right, pull, k);
    rb.applyImpulse(v3(dv.map(x => x * rb.mass()) as V3), true);
    const next = rb.linvel();
    for (const line of [j, pair.joint]) {
      const anchor = line.anchor1(), dx = anchor.x - p[0], dy = anchor.y - p[1], dz = anchor.z - p[2];
      const length = Math.hypot(dx - next.x / HZ, dy - (next.y - G / HZ) / HZ, dz - next.z / HZ);
      raw.jointSetLimits(line.handle, 0, 0, Math.max(Math.hypot(dx, dy, dz), length) + .01);
    }
    return;
  }
  if (o.swing) {
    // At speed across a fixed hook, a velocity motor would also counter the
    // change of cable angle and catapult him upward. Limit the tension instead
    // and pay out the length he needs to swing through the next physics step.
    const impulse = rb.mass() * bite(pull, on, k - from, d) / (HZ * d);
    rb.applyImpulse({ x: x * impulse, y: y * impulse, z: z * impulse }, true);
    const next = rb.linvel();
    const l = Math.hypot(x - next.x / HZ, y - (next.y - G / HZ) / HZ, z - next.z / HZ);
    raw.jointSetLimits(j.handle, 0, 0, Math.max(d, l) + .01);
    return;
  }
  if (aim && k < n - 1) { // with one cable reeled in more than the other
    const g = j.body1().linvel(), t = (n - k) / HZ, go: V3 = j.body1().isDynamic() ? [g.x, 0, g.z] : STILL, lead = o.moves ? t : 0; run(p, v, h, pull, on, k - from, n - from, go); const e = [aim[0] + go[0] * lead - s[0], aim[1] - s[1], aim[2] + go[2] * lead - s[2]], L = Math.hypot(e[0], e[1], e[2]), a = Math.min(TRIM, 2 * L / (t * t)) * u.mass / HZ; if (L > .02) rb.applyImpulse({ x: e[0] / L * a, y: e[1] / L * a, z: e[2] / L * a }, true);
  }
  const b = j.body1(), c = b.linvel(), gives = b.isDynamic() ? u.mass / b.mass() : 0, a = bite(pull, on, k - from, d) * (1 + gives), l = rb.linvel(), closing = ((l.x - c.x) * x + (l.y - c.y) * y + (l.z - c.z) * z) / d + (a - G * y / d) / HZ;
  raw.jointSetLimits(j.handle, 0, 0, Math.max(d, .05) + (closing < 0 ? .05 - 2 * closing / HZ : 0)); /* still running out while it slows his fall: a rope that ends here would stop him dead */ raw.jointConfigureMotorVelocity(j.handle, 0, -closing, 1e5);
}
/** The cable runs out freely. A motor of no strength at all would be a rigid one to the engine, so it gets a trace. */
const slack = (raw: Motors, h: number) => { raw.jointSetLimits(h, 0, 0, 99); raw.jointConfigureMotorVelocity(h, 0, 0, 1e-6); };
/** The winches turn at an even speed and take him up: one tick of that. */
export function wind(us: Units, u: Person, fast: number) {
  const j = lines.get(u), h = hookOf(u), rb = u.b.rb; if (!j || !h) return; const p = rb.translation(), l = rb.linvel(), x = h[0] - p.x, y = h[1] - p.y, z = h[2] - p.z, d = Math.hypot(x, y, z) || 1, now = (l.x * x + l.y * y + l.z * z) / d, raw = (j as unknown as { rawSet: Motors }).rawSet;
  raw.jointSetLimits(j.handle, 0, 0, Math.max(d, .05)); raw.jointConfigureMotorVelocity(j.handle, 0, -Math.min(fast, Math.max(now, 0) + (WINCH.most - G) / HZ), 1e5);
}
/** How fast he is going over the ground. */
export const speed = (u: Person) => Math.hypot(u.vx, u.vz);

/** Whether his whole body gets through along a way, and not only the middle of it: his boots, his shoulders, and nobody standing where he comes by. */
export const roomy = (us: Units, u: Person) => (way: V3[]) => way.every((p, k) => {
  if (!k) return true; const o = way[k - 1], S = us.sim, L = Math.hypot(p[0] - o[0], p[2] - o[2]) || 1, w = u.r + .06, x = (p[2] - o[2]) / L * w, z = (o[0] - p[0]) / L * w, low = middle(u) - .12, by = (dx: number, dy: number, dz: number) => S.shots.sees([o[0] + dx, o[1] + dy, o[2] + dz], [p[0] + dx, p[1] + dy, p[2] + dz]);
  return by(0, 0, 0) && by(x, 0, z) && by(-x, 0, -z) && (k === way.length - 1 || by(0, -low, 0) && by(x, -low, z) && by(-x, -low, -z)) && !us.list.some(f => f !== u && !f.b.gone && f.state !== 'down' && Math.abs(f.x - p[0]) < 2 && Math.hypot(f.x - p[0], f.z - p[2]) < f.r + u.r + .15 && !(f.side === u.side && Math.hypot(f.x - p[0], f.z - p[2]) > Math.hypot(f.x - way[0][0], f.z - way[0][2])) /* a mate at his shoulder is no hindrance once he goes away from him */ && Math.abs(f.y - p[1]) < f.hh + f.r + middle(u));
});

/** Whether there is room for him, and not only a crack to look through, all the way from a to b. */
export function wide(us: Units, u: Person, a: V3, b: V3) { const L = Math.hypot(b[0] - a[0], b[2] - a[2]); if (L < .05) return true; const x = -(b[2] - a[2]) / L * u.r * .8, z = (b[0] - a[0]) / L * u.r * .8; return [-1, 0, 1].every(k => us.sim.shots.sees([a[0] + x * k, a[1], a[2] + z * k], [b[0] + x * k, b[1], b[2] + z * k])); }
/** A visible head above a parapet is no use if the dwarf cannot get to its side. */
export function approach(us: Units, u: Person, o: Person, hook: V3) {
  const a = us.at(u);
  const belt = us.feet(o) + middle(u);
  // A dwarf on a rampart may clear his own ledge and descend onto the shoulders.
  return wide(us, u, a, [o.x, Math.max(belt, Math.min(a[1], hook[1])), o.z]) && us.sim.shots.sees(a, hook);
}

function support(us: Units, c: Collider) {
  if (c.isSensor()) return false;
  const S = us.sim, b = S.bodyOf(c);
  if (!b) return c.parent()?.handle === S.anchorage.handle; // exclude invisible yard limits
  return ['stone', 'log', 'board', 'gate', 'wedge', 'building'].includes(b.kind) && steady(b);
}

/** No purchase on falling masonry or on a gate being raised. */
export function steady(b: Body) {
  if (b.gone || b.shifted) return false;
  const v = b.rb.linvel();
  return Math.hypot(v.x, v.y, v.z) <= .25;
}

/** The gate may have opened or the post come down since he chose it. */
export function supported(us: Units, hook: V3) {
  const S = us.sim;
  return !!S.w.intersectionWithShape(v3(hook), { x: 0, y: 0, z: 0, w: 1 }, new S.R.Ball(.075),
    undefined, undefined, undefined, undefined, c => support(us, c));
}

/** Aim at the near upper rim of solid scenery, including narrow posts beside
 * the route. Project from above the dwarf so a lintel cannot hide its own rim. */
export function highRims(us: Units, a: V3, x: number, z: number, reach: number, swing = false, last?: V3, turning = false, minRise = 1) {
  const S = us.sim, L = Math.hypot(x - a[0], z - a[2]) || 1, X = (x - a[0]) / L, Z = (z - a[2]) / L;
  const high = { x: a[0], y: a[1] + reach, z: a[2] }, choices: { p: V3; cost: number }[] = [];
  S.w.collidersWithAabbIntersectingAabb({ x, y: a[1] + reach / 2, z }, { x: 6, y: reach / 2 - Math.min(.8, minRise), z: 6 }, c => {
    if (!support(us, c)) return true;
    const q = c.projectPoint(high, true)?.point;
    if (!q || last && Math.hypot(q.x - last[0], q.y - last[1], q.z - last[2]) < 1) return true;
    const dx = q.x - a[0], dz = q.z - a[2], dy = q.y - a[1], along = dx * X + dz * Z, aside = Math.abs(dx * Z - dz * X);
    // A side cast sometimes needs a post behind his momentum to brake it.
    if (dy < minRise || along < (last ? -.65 : L * (swing ? .4 : .7)) || aside > (turning ? 6 : 2.6) || Math.hypot(dx, dy, dz) > reach) return true;
    // A traveller wants lift. While coasting the best purchase is almost
    // overhead. From a standstill it still needs to pull him along the road.
    const cost = last
      ? aside * 1.5 + .65 * Math.abs(along - 1.6) + .45 * Math.abs(dy - 4)
      : swing ? aside * .65 + .35 * Math.abs(along - L * .68) + .45 * Math.abs(dy - 4.6)
        : aside + .32 * Math.abs(along - L - 1) + .6 * Math.abs(dy - 3);
    choices.push({ p: [q.x, q.y, q.z], cost });
    return true;
  });
  return choices.sort((l, r) => l.cost - r.cost);
}

export function highGrip(us: Units, a: V3, x: number, z: number, reach: number, swing = false, last?: V3): V3 | null {
  return highRims(us, a, x, z, reach, swing, last).find(({ p }) => us.sim.shots.sees(a, p))?.p ?? null;
}

/** In an empty field he can still pull himself along the ground beyond the skid. */
export function grip(us: Units, a: V3, x: number, z: number, reach: number, swing = false): V3 | null {
  const high = highGrip(us, a, x, z, reach, swing);
  if (high) return high;
  const S = us.sim, L = Math.hypot(x - a[0], z - a[2]) || 1, X = (x - a[0]) / L, Z = (z - a[2]) / L;
  const yard = S.s.yard;
  const limit = (from: number, dir: number, min: number, max: number) =>
    dir === 0 ? Infinity : ((dir > 0 ? max - .15 : min + .15) - from) / dir;
  const d = Math.min(reach - .1, L + 3.5, limit(a[0], X, yard.x0, yard.x1), limit(a[2], Z, yard.z0, yard.z1));
  if (d < L) return null;
  const px = a[0] + X * d, pz = a[2] + Z * d;
  const p: V3 = [px, S.floor(px, pz, a[1]) + .02, pz];
  return p[1] >= -.3 && S.nav.cell(px, pz) >= 0 && Math.hypot(d, p[1] - a[1]) <= reach && S.shots.sees(a, p) ? p : null;
}

// ---- coming down on the run ----
/** A leap that ends in a skid at x, z: where his boots touch, and how he gets there. */
export function skids(us: Units, u: Person, a: V3, to: readonly [number, number], hook: V3, legs: number, room?: (way: V3[]) => boolean, take?: readonly [number, number]): { f: Flight; c: V3 } | null {
  const S = us.sim, d = Math.hypot(to[0] - a[0], to[1] - a[2]) || 1, X = (to[0] - a[0]) / d, Z = (to[1] - a[2]) / d, h = footing(us, u, to[0], to[1], a[1] + .6, .15, 0); if (h === null) return null; let out: { f: Flight; c: V3 } | null = null;
  for (const part of [.25, .4, .55]) { let slide = d * part; for (let i = 0; i < 4; i++) {
    const x = to[0] - X * slide, z = to[1] - Z * slide, y = footing(us, u, x, z, a[1] + .6, .15, 0); if (y === null || Math.abs(y - h) > .3) break; const c: V3 = [x, y + middle(u), z];
    const f = plan(a, c, hook, { legs, fast: 9, take, free: way => way.every((p, k) => !k || S.shots.sees(way[k - 1], p) && (k === way.length - 1 || p[1] > S.floor(p[0], p[2], p[1]) + middle(u) - .08)) && (!room || room(way)) }); if (!f) break;
    out = { f, c }; const slid = Math.hypot(f.end[0], f.end[2]) ** 2 / (2 * SKID); if (Math.abs(slid - slide) < .25) break; slide = Math.min(slid, d * .6);
  } if (out) return out; }
  return null;
}
/** Boots on the ground and still going: they stop him by the time he is at `gx`, `gz`. */
export function skid(us: Units, u: Person): boolean {
  const m = u.mem, v = speed(u); if (v < .15) return false; const left = (+m.gx! - u.x) * u.vx / v + (+m.gz! - u.z) * u.vz / v, a = Math.min(v * HZ, clamp(v * v / (2 * Math.max(.05, left)), SKID * .7, SKID * 1.5)) * u.mass / HZ;
  if (us.sim.tick % 6 === 0 && v > 2) us.sim.emit('skid', u.id, '', [u.x, us.feet(u), u.z], { power: .02 });
  u.b.rb.applyImpulse({ x: -u.vx / v * a, y: 0, z: -u.vz / v * a }, true); return true;
}
