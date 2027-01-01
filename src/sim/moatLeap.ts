// Wargs and Hellhounds spring over a moat that is one section wide. See "Moat" in DESIGN.md.
import { label, type Dug } from './model.ts';
import { CELL } from './nav.ts';
import { spring, WARG_RISE } from './fantasy.ts';
import type { War } from './raiders.ts';
import type { Person, Units } from './units.ts';

/** How far from the water they take off and come down, m, and the longest leap that makes. */
const OFF = .75, DOWN = .85, FAR = 4.3;
/** A leap is worth so many metres on foot, and somebody already on his way to the same place so many. */
const WORTH = 4, TAKEN = 2.5;
interface Spot { r: Dug; x: number; z: number; tx: number; tz: number; from: number; to: number; /** metres still to go from where it lands */ left: number }
interface Known { at: number; list: Spot[] }
const known = new WeakMap<War, { in?: Known; out?: Known }>();

/** Every place where one leap clears the water and there is a way on from it, by further leaps if need be. */
function spots(us: Units, W: War, out: boolean): Spot[] {
  const S = us.sim, n = S.nav, e = S.s.entry, B = S.s.bell, key = out ? 'out' : 'in', had = known.get(W) ?? {}; known.set(W, had);
  if (had[key] && had[key].at === S.navChangedAt) return had[key].list;
  const list: Spot[] = [], [gx, gz, gr] = out ? [(e.x0 + e.x1) / 2, e.z1 - .8, .8] : [B[0], B[2], 1.05];
  const free = (x: number, z: number) => { const c = n.cell(x, z); return c >= 0 && !n.blocked[1][c] && Math.abs(n.height[c]) < .1 ? W.comp[c] : 0; };
  for (const r of S.moats.wet()) {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, half = (r.x1 - r.x0) / 2;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cx - dx * (half + OFF), z = cz - dz * (half + OFF), tx = cx + dx * (half + DOWN), tz = cz + dz * (half + DOWN), from = free(x, z), to = free(tx, tz);
      if (!from || !to || from === to && out) continue;
      const long = Math.hypot(tx - x, tz - z); let clear = true;
      for (let k = 0; k <= 16 && clear; k++) for (const side of [-.3, 0, .3]) { const f = k / 16, c = n.cell(x + dx * long * f + dz * side, z + dz * long * f - dx * side); if (c < 0 || n.height[c] > .1 + 4 * WARG_RISE * f * (1 - f) * .8) clear = false; }
      if (!clear) continue;
      list.push({ r, x, z, tx, tz, from, to, left: Infinity });
    }
  }
  // one search for each stretch of ground, from the landing nearest the goal; the others there walk over to it
  for (const to of new Set(list.map(s => s.to))) {
    const here = list.filter(s => s.to === to), far = (s: Spot) => Math.hypot(s.tx - gx, s.tz - gz), a = here.reduce((p, q) => far(q) < far(p) ? q : p);
    const way = n.path(a.tx, a.tz, gx, gz, gr, 0, 1, { fear: 0, shun: !out, links: false }); if (!way.ok) continue;
    for (const s of here) s.left = way.cells.length * CELL + Math.max(0, far(s) - far(a));
  }
  for (let again = true; again;) { again = false; for (const a of list) for (const b of list) if (b.from === a.to && b.r !== a.r) { const d = Math.hypot(b.x - a.tx, b.z - a.tz) + WORTH + b.left; if (d < a.left - .01) { a.left = d; again = true; } } }
  had[key] = { at: S.navChangedAt, list: list.filter(s => s.left < Infinity) }; return had[key].list;
}

/** Runs up to the bank and over, where that is the only way or much the shorter one. */
export function overMoat(us: Units, W: War, u: Person, open: boolean): boolean {
  const S = us.sim, n = S.nav, out = u.state === 'retreat'; if (!S.moats.any || S.T.gravity <= 0 || u.hold || u.slow < .8 || u.limp < .8) return false;
  const mine = W.at(u), others = us.list.filter(o => o !== u && o.mem.job === 'runup' && o.mem.over);
  let best: Spot | undefined, bs = open ? u.path.length ? (u.path.length - u.pi) * CELL - 2 : 0 : Infinity;
  for (const s of spots(us, W, out)) {
    if (s.from !== mine) continue;
    const key = s.r.id, d = Math.hypot(s.x - u.x, s.z - u.z) + WORTH + s.left + others.filter(o => o.mem.over === key).length * TAKEN + W.risk(s.x, s.z) - (u.mem.over === key ? 1.5 : 0);
    if (d < bs) { bs = d; best = s; }
  }
  if (!best) { if (u.mem.over) { u.mem.over = null; if (u.mem.job === 'runup') u.mem.job = ''; if (out) us.go(u, null); } return false; }
  const s = best, dx = s.tx - u.x, dz = s.tz - u.z, d = Math.hypot(dx, dz);
  const busy = us.list.some(o => o !== u && !o.b.gone && Math.hypot(o.x - s.tx, o.z - s.tz) < .7);
  if (Math.hypot(s.x - u.x, s.z - u.z) < .4 && d <= FAR && !busy && S.tick >= Number(u.mem.jumpReady ?? 0) && Math.abs(u.b.rb.linvel().y) <= .35) {
    u.mem.over = null; spring(us, u, dx / d, dz / d, d, 'Leaping over the moat', `${u.type === 'hellhound' ? 'Hellhound' : 'Warg'} leapt over ${label(s.r.id)}`); return true;
  }
  if (u.mem.over !== s.r.id) { u.mem.over = s.r.id; us.note(u, out ? 'retreat' : 'seek', 'Running up to the moat'); }
  us.go(u, { x: s.x, z: s.z, r: .15, why: 'Running up to jump' }, {});
  u.mem.job = 'runup'; u.face = null; return true;
}
