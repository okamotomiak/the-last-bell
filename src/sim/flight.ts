// How the dwarves get about on their steam cables. Nothing here floats: three things move a dwarf who is off his feet, and no others. His legs, once, as he jumps. Gravity.
// And the winches on his hips, which can only pull, and only toward the place where the hooks sit. A flight is planned by trying jumps and pulls until one ends where he wants to go;
// where none does, he cannot get there, and has to walk nearer first. See "Steam cables" in DESIGN.md.
import type { V3 } from './model.ts';
import { HZ } from './tune.ts';
import type { ImpulseJoint } from '@dimforge/rapier3d-compat';
import { qinv, rot } from './math.ts';
import type { Body } from './sim.ts';
import type { Person, Units } from './units.ts';

const v3 = (p: V3) => ({ x: p[0], y: p[1], z: p[2] });

export const G = 9.81;
/** Metres a second his legs give him, up and along, from a standing leap. */
export const LEGS = { up: 3.3, out: 3.4 } as const;
/** The hardest the winches pull, in metres a second faster each second: a little over two and a half times his own weight. They need `ramp` ticks to bite. */
export const WINCH = { most: 26, ramp: 5 } as const;
/** What he can do about a target that moves while he is in the air, by reeling in one cable more than the other, and how fast he may still be going when he gets there. */
const TRIM = 3.5, FAST = 9;
/** How quickly his boots stop him once he is down, in metres a second less each second. */
export const SKID = 9;

export interface Flight { /** how he leaves the ground */ v: V3; pull: number; /** ticks the winches turn */ on: number; /** ticks in the air */ take: number; /** what he does when he gets there */ end: V3 }
const s: V3 = [0, 0, 0], w: V3 = [0, 0, 0];
/** What the winches give on tick `k`: they bite, hold, and let off. */
const bite = (pull: number, on: number, k: number, d: number) => pull * Math.min(1, (k + 1) / WINCH.ramp, (on - k) / 3, d / .8);
/** One tick of it, on `p` and `v`. */
function tick(p: V3, v: V3, hook: V3, pull: number, on: number, k: number) {
  const x = hook[0] - p[0], y = hook[1] - p[1], z = hook[2] - p[2], d = Math.hypot(x, y, z), a = k < on && d > .05 ? bite(pull, on, k, d) / d : 0;
  v[0] += x * a / HZ; v[1] += (y * a - G) / HZ; v[2] += z * a / HZ; for (let i = 0; i < 3; i++) p[i] += v[i] / HZ;
}
/** Where all of it ends, from tick `k` on. */
function run(p: V3, v: V3, hook: V3, pull: number, on: number, from: number, to: number) { for (let i = 0; i < 3; i++) { s[i] = p[i]; w[i] = v[i]; } for (let k = from; k < to; k++) tick(s, w, hook, pull, on, k); }
/** His way there in the air, every so many ticks. */
export function track(a: V3, f: Flight, hook: V3, every = 4): V3[] { const p: V3 = [...a], v: V3 = [...f.v], out: V3[] = [[...a]]; for (let k = 0; k < f.take; k++) { tick(p, v, hook, f.pull, f.on, k); if ((k + 1) % every === 0 || k === f.take - 1) out.push([...p]); } return out; }

const PULLS = [0, 9, 14, 19, WINCH.most], TAKES = [26, 32, 39, 47, 56, 66, 78, 92], SHARE = [.35, .6, .9];
/** The easiest leap from `a` that ends at `c`, with the hooks at `hook` or without any. `legs` is how much of his usual jump he has, and `free` has the last word on the way. */
export function plan(a: V3, c: V3, hook: V3 | null, o: { legs?: number; fast?: number; /** least and most ticks */ take?: readonly [number, number]; free: (way: V3[]) => boolean }): Flight | null {
  const legs = o.legs ?? 1, found: (Flight & { cost: number })[] = [], v: V3 = [0, 0, 0];
  for (const n of TAKES) {
    if (o.take && (n < o.take[0] || n > o.take[1])) continue; const T = n / HZ;
    for (const pull of PULLS) { if (pull && !hook) break; for (const share of pull ? SHARE : [0]) {
      const on = Math.round(n * share), h = hook ?? c; v[0] = (c[0] - a[0]) / T; v[1] = (c[1] - a[1]) / T + G * T / 2; v[2] = (c[2] - a[2]) / T; let miss = 9;
      for (let i = 0; i < 14 && miss > .03; i++) { run(a, v, h, pull, on, 0, n); miss = Math.hypot(c[0] - s[0], c[1] - s[1], c[2] - s[2]); if (miss > .03) for (let j = 0; j < 3; j++) v[j] += (c[j] - s[j]) / T; }
      const out = Math.hypot(v[0], v[2]), fast = Math.hypot(w[0], w[1], w[2]); if (miss > .03 || out > LEGS.out * legs || v[1] > LEGS.up * legs || v[1] < .4 || fast > (o.fast ?? FAST)) continue;
      found.push({ v: [...v], pull, on, take: n, end: [...w], cost: fast * .5 + out * .3 + v[1] * .3 + pull * .06 + T });
    } }
  }
  found.sort((x, y) => x.cost - y.cost); for (const f of found.slice(0, 16)) if (o.free(track(a, f, hook ?? c))) return f; return null;
}
// ---- the real thing ----
/** In the air he is solid to the ground, to walls and to engines, but passes between people. */
const ALOFT = 0x0001ffff;
/** The cable of everybody who hangs on one: a rope joint between his belt and whatever the hooks sit in, whose motor is the winch. */
const lines = new WeakMap<Person, ImpulseJoint>();
interface Motors { jointSetLimits(h: number, axis: number, min: number, max: number): void; jointConfigureMotorVelocity(h: number, axis: number, speed: number, factor: number): void; jointSetMotorMaxForce(h: number, axis: number, force: number): void }
/** Lets the cable go. */
export function loose(us: Units, u: Person) { const j = lines.get(u); if (j?.isValid()) us.sim.w.removeImpulseJoint(j, true); lines.delete(u); }
export const tied = (u: Person) => lines.get(u)?.isValid() ?? false;
/** Off he goes: his legs give him the speed, and from here on the engine moves him. `holder` is what the hooks sit in, or nothing for the ground and the walls. */
export function launch(us: Units, u: Person, f: Flight, hook: V3 | null, holder?: Body) {
  const S = us.sim, m = u.mem, rb = u.b.rb; loose(us, u); m.ride = 'air'; u.climb = null; u.goal = null; u.path = []; m.pull = f.pull; m.reel = f.on; m.take = f.take; rb.setGravityScale(1, true); u.b.col.setCollisionGroups(ALOFT); rb.setLinvel(v3(f.v), true);
  if (!hook || !f.pull) return; const at: V3 = [hook[0] - u.x, hook[1] - u.y, hook[2] - u.z], own = holder && !holder.gone ? holder : undefined, p = own && S.pos(own), local = p ? rot(qinv(S.rotation(own!)), [hook[0] - p[0], hook[1] - p[1], hook[2] - p[2]]) : hook;
  lines.set(u, S.w.createImpulseJoint(S.R.JointData.rope(Math.hypot(...at), v3(local), v3([0, 0, 0])), own?.rb ?? S.anchorage, rb, true));
}
/** Where the hooks are by now. */
export function hookOf(u: Person): V3 | null { const j = lines.get(u); if (!j?.isValid()) return null; const b = j.body1(), p = b.translation(), q = b.rotation(), a = j.anchor1(), w = rot([q.x, q.y, q.z, q.w], [a.x, a.y, a.z]); return [p.x + w[0], p.y + w[1], p.z + w[2]]; }
/** One tick on the cable, before the engine takes its step. `aim` is where he still hopes to end, which may have moved. */
export function haul(us: Units, u: Person, k: number, aim?: V3) {
  const j = lines.get(u), h = hookOf(u), rb = u.b.rb, m = u.mem, pull = Number(m.pull), on = Number(m.reel), n = Number(m.take); if (!j || !h || k >= on) { loose(us, u); return; }
  const at = rb.translation(), lv = rb.linvel(), p: V3 = [at.x, at.y, at.z], v: V3 = [lv.x, lv.y, lv.z], x = h[0] - p[0], y = h[1] - p[1], z = h[2] - p[2], d = Math.hypot(x, y, z) || 1;
  if (aim && k < n - 1) { // with one cable reeled in more than the other
    run(p, v, h, pull, on, k, n); const t = (n - k) / HZ, e = [aim[0] - s[0], aim[1] - s[1], aim[2] - s[2]], L = Math.hypot(e[0], e[1], e[2]), a = Math.min(TRIM, 2 * L / (t * t)) * u.mass / HZ; if (L > .02) rb.applyImpulse({ x: e[0] / L * a, y: e[1] / L * a, z: e[2] / L * a }, true);
  }
  const raw = (j as unknown as { rawSet: Motors }).rawSet, b = j.body1(), o = b.linvel(), gives = b.isDynamic() ? u.mass / b.mass() : 0, a = bite(pull, on, k, d) * (1 + gives), l = rb.linvel(), closing = ((l.x - o.x) * x + (l.y - o.y) * y + (l.z - o.z) * z) / d + (a - G * y / d) / HZ;
  raw.jointSetLimits(j.handle, 0, 0, Math.max(d, .05)); raw.jointConfigureMotorVelocity(j.handle, 0, -closing, 1e5);
}
/** How fast he is going over the ground. */
export const speed = (u: Person) => Math.hypot(u.vx, u.vz);
