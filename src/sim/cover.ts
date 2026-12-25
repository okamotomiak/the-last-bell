// Cover. An archer or a guard under fire keeps behind whatever solid thing stands near their post and leans out only to shoot. Nothing here changes a
// hit into a miss: it decides where they stand and whether they crouch, and the arrows (shots.ts) meet the stones and boards as they are.
import { isBow, type V3 } from './model.ts';
import { ANIM } from './tune.ts';
import { able, type Person, type Units } from './units.ts';

/** How far from their post they step to get behind something, in metres. */
const STEPS = [0, .3, .6, .9], TURNS = 8;
/** Heights above the feet, and half widths, that are looked at to tell how much of someone shows. */
const TALL: [number, number][] = [[.3, 0], [.75, -.2], [.75, .2], [1.2, -.2], [1.2, .2], [1.6, 0]], LOW: [number, number][] = [[.3, 0], [.5, -.2], [.5, .2], [.95, 0]];
/** A crouched head comes up to here. */
export const CROUCH = 1.12;
/** From this part of the draw to this part they stand in the open. The arrow leaves at .55. */
const OUT = .2, IN = .66, AGAIN = 90;
interface Nook { t: number; at: V3; of: string; hide: V3; low: boolean; shoot: V3; good: boolean; from: V3[] }
const nooks = new WeakMap<Person, Nook>();

/** Where an arrow from `e` seems to come from to somebody at `p`: higher than the bow, since it comes down. */
const seems = (us: Units, e: V3, p: V3): V3 => { const h = Math.hypot(e[0] - p[0], e[2] - p[2]); return [e[0], e[1] + us.sim.T.gravity * h * h / (2 * 34 * 34), e[2]]; };
/** The points of somebody with their feet at p that show from e. */
function shown(us: Units, p: V3, e: V3, low: boolean): V3[] {
  const s = seems(us, e, p), dx = s[0] - p[0], dz = s[2] - p[2], h = Math.hypot(dx, dz) || 1;
  return (low ? LOW : TALL).map(([y, w]): V3 => [p[0] + dz / h * w, p[1] + y, p[2] - dx / h * w]).filter(q => us.sim.shots.sees(q, s));
}
const bare = (us: Units, p: V3, from: V3[], low: boolean) => from.reduce((n, e) => n + shown(us, p, e, low).length / (low ? LOW : TALL).length, 0) / (from.length || 1);
/** A place near enough to step to, with floor under it and room to stand, or null. */
function footing(us: Units, u: Person, x: number, z: number, y: number): V3 | null {
  const S = us.sim, solid = (c: Parameters<typeof S.bodyOf>[0]) => { const b = S.bodyOf(c); return !b || (b.kind !== 'unit' && b.kind !== 'trap' && b.kind !== 'ladder' && b.kind !== 'bolt'); };
  for (const [dx, dz] of [[0, 0], [.16, 0], [-.16, 0], [0, .16], [0, -.16]]) { const h = S.w.castRay(new S.R.Ray({ x: x + dx, y: y + .5, z: z + dz }, { x: 0, y: -1, z: 0 }), .7, true, undefined, undefined, undefined, undefined, solid); if (!h || h.timeOfImpact < .4) return null; }
  if (S.w.intersectionWithShape({ x, y: y + u.hh + u.r + .06, z }, { x: 0, y: 0, z: 0, w: 1 }, new S.R.Capsule(u.hh, u.r), undefined, undefined, u.b.col, undefined, solid)) return null;
  return us.list.some(o => o !== u && !o.b.gone && o.state !== 'down' && Math.abs(o.y - u.y) < 1 && Math.hypot(o.x - x, o.z - z) < .55) ? null : [x, y, z];
}
/** Who on the other side could shoot at them: the three nearest bows. */
const bows = (us: Units, u: Person): V3[] => us.list.filter(o => o.side !== u.side && isBow(o.type) && able(o) && !o.mem.hidden && o.state !== 'retreat' && Math.hypot(o.x - u.x, o.z - u.z) < 26).sort((a, b) => Math.hypot(a.x - u.x, a.z - u.z) - Math.hypot(b.x - u.x, b.z - u.z) || a.i - b.i).slice(0, 3).map(o => us.eye(o));

function look(us: Units, u: Person, base: V3, of: string, to: V3 | null): Nook {
  const S = us.sim, from = bows(us, u), y = us.feet(u), none: Nook = { t: S.tick, at: base, of, hide: base, low: false, shoot: base, good: false, from };
  if (!from.length) return none;
  // nothing that comes up past the knee stands near: no need to look further
  if (!S.bodies.some(b => { if (b.gone || b.kind === 'unit' || b.kind === 'trap' || b.kind === 'ladder' || b.kind === 'bolt') return false; const p = S.pos(b), r = Math.max(...b.dims) / 2; return p[1] + r > y + .5 && Math.hypot(p[0] - base[0], p[2] - base[2]) < r + 2; }) && !S.s.terrain.some(t => t.c[1] + t.h[1] > y + .5 && Math.abs(t.c[0] - base[0]) < t.h[0] + 2 && Math.abs(t.c[2] - base[2]) < t.h[2] + 2)) return none;
  const spots: V3[] = []; for (const r of STEPS) for (let k = 0; k < (r ? TURNS : 1); k++) { const q = footing(us, u, base[0] + Math.sin(k * Math.PI * 2 / TURNS) * r, base[2] + Math.cos(k * Math.PI * 2 / TURNS) * r, y); if (q) spots.push(q); }
  const gap = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[2] - b[2]), eye = u.hh + u.r + .62, now: V3 = [u.x, y, u.z];
  // then closer and closer round the best of them, so that a hand's breadth more stone or less gap tells
  const best = (score: (p: V3) => number): [V3, number] => {
    let at = base, s = 1e9; for (const p of spots) { const n = score(p); if (n < s - 1e-6) { s = n; at = p; } }
    for (const r of [.15, .075]) { const mid = at; for (let k = 0; k < TURNS; k++) { const x = mid[0] + Math.sin(k * Math.PI * 2 / TURNS) * r, z = mid[2] + Math.cos(k * Math.PI * 2 / TURNS) * r; if (Math.hypot(x - base[0], z - base[2]) > .95) continue; const p = footing(us, u, x, z, y); if (!p) continue; const n = score(p); if (n < s - 1e-6) { s = n; at = p; } } }
    return [at, s];
  };
  const shoot = to ? best(p => {
    const d = gap(p, to) || 1, sx = (to[2] - p[2]) / d * .14, sz = -(to[0] - p[0]) / d * .14, clear = [-1, 0, 1].filter(k => S.shots.sees([p[0] + sx * k, p[1] + eye, p[2] + sz * k], [to[0] + sx * k, to[1], to[2] + sz * k], [of])).length;
    return clear ? (3 - clear) + bare(us, p, from, false) + .05 * gap(p, base) + .08 * gap(p, now) : 1e9;
  })[0] : base;
  const up = best(p => bare(us, p, from, false) + .12 * gap(p, shoot)), down = best(p => bare(us, p, from, true) + .12 * gap(p, shoot) + .04), low = down[1] < up[1], hide = low ? down[0] : up[0];
  return { ...none, hide, low, shoot, good: bare(us, hide, from, low) < bare(us, shoot, from, false) - .12 };
}
/** Moves somebody between cover near `base` and the place they shoot from. `to` is what they shoot at, `of` its name, or null and '' when they only wait;
 * `down` keeps them behind it whatever the bow does, as a crossbowman who winds. True when there is cover to use, and then they are not to be rooted. */
export function shelter(us: Units, u: Person, base: V3, of: string, to: V3 | null, down = false): boolean {
  const t = us.sim.tick; base = [base[0], us.feet(u), base[2]];
  let k = nooks.get(u); if (!k || !(down && k.good && behind(u)) && (k.of !== of || t - k.t > AGAIN + u.i % 7) || Math.hypot(k.at[0] - base[0], k.at[2] - base[2]) > .05) nooks.set(u, k = look(us, u, base, of, to));
  if (!k.good) { leave(u); return false; }
  const n = Number(u.mem.every) || 1, p = to && !down && u.mem.swung === t - 1 ? ((t - Number(u.mem.swing)) % n) / n : 0, out = p >= OUT && p < IN, go = out ? k.shoot : k.hide;
  u.mem.nook = 1; u.mem.nt = t; u.mem.leans = out ? 1 : 0; u.hold = 0;
  u.seat = Math.hypot(go[0] - u.x, go[2] - u.z) > 1.1 ? k.at : go; // by way of the post when it is more than a step
  u.mem.low = !out && k.low && behind(u) ? 1 : 0;
  return true;
}
/** How far the drawn crouch is along while they hide with their hands on their weapon, apart from cowering with the arms over the head (.5). */
export const DUCKS = .7;
/** Near enough to where they hide. */
export const behind = (u: Person) => { const k = nooks.get(u); return !!k && Math.hypot(u.x - k.hide[0], u.z - k.hide[2]) < .25; };
/** Called at the end of a turn: whoever did not ask for cover in it stands as they please again. */
export const tidy = (us: Units, u: Person) => { if (u.mem.nook && u.mem.nt !== us.sim.tick) leave(u); };
/** What they are drawn doing: crouched, or walking when they step in or out, but never sliding about with a drawn bow. */
export const posed = (u: Person): number => (u.pose !== ANIM.shoot && u.pose !== ANIM.move ? u.pose : u.mem.low ? ANIM.cower : u.mem.nook && !u.mem.leans && Math.hypot(u.vx, u.vz) > .5 ? ANIM.move : u.pose);
export function leave(u: Person) { if (!u.mem.nook) return; u.mem.nook = u.mem.low = u.mem.leans = 0; u.seat = null; nooks.delete(u); }
/** Where they show themselves when they shoot, or where they are. */
export const shows = (u: Person): V3 => { const k = u.mem.nook ? nooks.get(u) : undefined; return k ? [k.shoot[0], u.y, k.shoot[2]] : [u.x, u.y, u.z]; };
/** The middle of what an archer sees of somebody who keeps behind cover, or where they were last seen when nothing shows. */
export function aimed(us: Units, u: Person, f: Person, whole: V3): V3 {
  if (!f.mem.nook) return whole; const e = us.eye(u), y = us.feet(f), all = shown(us, [f.x, y, f.z], e, !!f.mem.low), n = (f.mem.low ? LOW : TALL).length;
  if (all.length === n) return whole; if (!all.length) { const s = shows(f); return [s[0], whole[1], s[2]]; }
  return [0, 1, 2].map(i => all.reduce((s, p) => s + p[i], 0) / all.length) as V3;
}
