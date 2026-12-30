// The zombie bear. It runs at the nearest living person it can get to on foot or with its claws, and any wall is a way in.
// Water only slows it: it swims, and takes the bank out of the water like a low wall.
// Its climbs are its own: nobody else can use them, and the paths, piles and plans of the other raiders never hear of them.
import { called, post } from './duty.ts';
import { inRect, isKnight, label, type V3 } from './model.ts';
import { CELL, LEVELS, STEP, type Nav, type NavLink } from './nav.ts';
import { ANIM, HZ } from './tune.ts';
import { add, clamp, dist, mul, qo, sub, v, wrap, yawQ } from './math.ts';
import type { Person, Units } from './units.ts';
import type { Harm } from './wounds.ts';
import { clawless, grounded } from './limbs.ts';

/** Metres per second with its claws in a wall, metres it lets itself fall at the end, ticks from one blow to the next, and how far a blow reaches. */
export const CLAWS = { up: 1.75, over: 1.5, down: 2.5, drop: 1.25, every: 62, reach: 1.55 };
/** What one stroke of its legs lifts it on a wall. The pull is uneven: a heave, then a moment's hang. */
export const HEAVE = .62;
/** Middle of the body from the face of the wall while it hangs there. */
export const HANG = .4;
/** Swimming: how deep its feet hang under the edge of the bank, what is left of its speed, ticks between two splashes, and how big those are: going in, on the way, coming out. */
export const SWIM = { feet: -1.125, pace: 1 / 3, stroke: 95, plunge: 1.25, paddle: .45, leave: .8 };
/** It leaves its prey for another only when that one is this much nearer: half the way, and a metre less. */
const NEARER = { share: .55, cells: 4 };
/** Hit points a fall takes: nothing for the first metre, then one for about every metre and a quarter. */
export const fallHurts = (drop: number) => Math.max(0, Math.round((drop - 1) * .8));

type Leg = 'to' | 'up' | 'over' | 'top' | 'off' | 'down' | 'away';
export type { Leg };
/** One climb as it is recorded: feet positions, what is done between them, and which way it faces at the wall. */
export interface Climb { via: V3[]; legs: Leg[]; yaw: number }
/** From cell a over the edge at cell c to cell b. For a plain wall c is its top, where one of the two ends. */
interface Face { a: number; b: number; c: number; dir: number }
export type ClawLink = NavLink & Climb & { tops: [cell: number, height: number][]; /** a slide off the bank into the water, which needs no claws */ slide?: boolean };

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]], ROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]];
/** Someone it hunts: living people, whoever they are. Not beasts, and nobody who is indoors. */
export const human = (o: Person) => o.side === 'home' && !o.b.animal && o.type !== 'warg' && !o.b.gone && o.hp > 0 && o.state !== 'down' && !o.mem.hidden;
// A bear in the regular campaign hunts the original human roster. In a
// mirrored siege it can also pick up rival creatures, never its own team.
function quarry(us: Units, u: Person, o: Person) {
  if (us.sim.s.id !== 'sandbox') return human(o);
  if (o.side === u.side || o.b.animal || o.b.gone || o.hp <= 0 || o.state === 'down' || o.mem.hidden || o.mem.ride) return false;
  if (u.side === 'raid' || (us.sim.orders.sally && !called(us, u))) return true;
  if (near(us, u, o) <= CLAWS.reach) return true; if (u.mem.attack) return o.id === u.mem.attack;
  const back = called(us, u), p = back ? us.objective(u) : u.home;
  if (u.mem.held) return false; if (u.mem.march) return !!u.mem.fight && flat(u, o) <= 8;
  return Math.hypot(o.x - p[0], o.z - p[2]) <= (back ? 4 : 8);
}
const flat = (u: Person, o: { x: number; z: number }) => Math.hypot(o.x - u.x, o.z - u.z);
const near = (us: Units, u: Person, o: Person) => Math.hypot(o.x - u.x, o.z - u.z, us.feet(o) - us.feet(u));

/** Every wall face of the yard, the way it stands now. Shared by all bears and looked over again only when something moved. */
class Walls {
  private at = -1; private n: Nav; private from = new Map<number, Face[]>();
  /** Cells with something solid less than half a metre off. It is broad and long, so it goes round a corner with room to spare. */ tight: Uint8Array;
  /** Open water with room for it to swim, and how high its feet are everywhere, there too. */ swim: Uint8Array; H: Float32Array;
  g: Float32Array; prev: Int32Array; seen: Int32Array; shut: Int32Array; mark: Int32Array; run = 0;
  constructor(n: Nav) { this.n = n; const k = n.n * LEVELS; this.g = new Float32Array(k); this.prev = new Int32Array(k); this.seen = new Int32Array(k); this.shut = new Int32Array(k); this.mark = new Int32Array(k); this.tight = new Uint8Array(k); this.swim = new Uint8Array(k); this.H = n.height; }
  faces(tick: number) {
    if (tick === this.at) return this.from;
    this.at = tick; this.from.clear(); const n = this.n, wet = this.pools(), H = this.H, B = n.blocked[1], put = (f: Face) => { const l = this.from.get(f.a); if (l) l.push(f); else this.from.set(f.a, [f]); };
    for (let a = 0; a < n.n * n.levels; a++) {
      this.tight[a] = 0; if (B[a]) continue; const o = a % n.n, i = o % n.w, j = (o / n.w) | 0;
      for (const [x, z] of ROUND) { const q = i + x, w = j + z; if (q >= 0 && w >= 0 && q < n.w && w < n.d) { const m = n.lift(a, w * n.w + q); if (B[m] && H[m] > -.3) { this.tight[a] = 1; break; } } }
      for (let d = 0; d < 4; d++) {
        const [dx, dz] = DIRS[d]; let c = a, roof = a < n.n * (n.levels - 1) && H[a + n.n] > -9 ? H[a + n.n] : 99;
        for (let k = 1; k <= 7; k++) {
          const x = i + dx * k, z = j + dz * k; if (x < 0 || z < 0 || x >= n.w || z >= n.d) break; const m = z * n.w + x;
          if (n.aloft(m)) break; // the roof of a house or an engine
          if (wet && n.height[m] < -.3) { // down into the water and up out of it, where there is room to swim
            if (!this.swim[m]) continue;
            if (H[c] < roof - 1) { put({ a, b: m, c, dir: d }); put({ a: m, b: a, c, dir: d ^ 1 }); }
            break;
          }
          if (H[m] < -.3 || k > 1 && n.height[m - dx - dz * n.w] < -.3) break; // the other side of a ditch too narrow for it
          if (H[m] > H[c]) c = m;
          if (!B[m] && !this.lip(m, dx, dz)) {
            if (H[c] < roof - 1) { // nothing overhead in the way
              if (H[c] > H[m] + STEP && H[c] > H[a] + STEP) put({ a, b: m, c, dir: d }); // over a parapet, or a wall too thin to stand on
              else if (H[m] > H[a] + STEP) { put({ a, b: m, c: m, dir: d }); put({ a: m, b: a, c: m, dir: d ^ 1 }); }
            }
            break;
          }
          if (n.tall && H[m + n.n] > -9 && H[m + n.n] > H[m] + STEP) roof = Math.min(roof, H[m + n.n]);
        }
      }
    }
    return this.from;
  }
  /** The top of a battlement: at most three cells from edge to edge, with a walkway a short drop behind it. Its teeth leave a bear no room to stand, so it goes over. */
  private lip(c: number, dx: number, dz: number) {
    const n = this.n, h = n.height, i = c % n.w, j = (c / n.w) | 0; let wide = 1, low = Infinity;
    for (const s of [-1, 1]) for (let k = 1; ; k++) {
      const x = i + dx * k * s, z = j + dz * k * s; if (x < 0 || z < 0 || x >= n.w || z >= n.d) return false;
      const drop = h[c] - h[z * n.w + x]; if (drop < -STEP) return false; if (drop > STEP) { low = Math.min(low, drop); break; } if (++wide > 3) return false;
    }
    return low < 1;
  }
  /** Looks where it can swim: water with water all round it. */
  private pools() {
    const n = this.n, h = n.height; let any = false; this.swim.fill(0);
    for (let c = 0; c < n.n; c++) if (h[c] < -.3) { const i = c % n.w, j = (c / n.w) | 0; let ok = i > 0 && j > 0 && i < n.w - 1 && j < n.d - 1; for (let k = 0; ok && k < 8; k++) ok = h[c + ROUND[k][0] + ROUND[k][1] * n.w] < -.3; if (ok) this.swim[c] = 1; any = true; }
    if (any) { if (this.H === h) this.H = h.slice(); else this.H.set(h); for (let c = 0; c < n.n; c++) if (h[c] < -.3) this.H[c] = SWIM.feet; }
    return any;
  }
  /** The nearest place to swim for one that is in the water. */
  pool(u: Person) { const n = this.n; let best: number | undefined, bd = 1.6; for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) { const c = n.cell(u.x + i * CELL, u.z + j * CELL); if (c < 0 || !this.swim[c]) continue; const d = Math.hypot(n.x(c) - u.x, n.z(c) - u.z); if (d < bd) { bd = d; best = c; } } return best; }
}
const walls = new WeakMap<Units, Walls>();
const wallsOf = (us: Units) => { let w = walls.get(us); if (!w) walls.set(us, w = new Walls(us.sim.nav)); return w; };

/** Where the wall is for a body in front of it at (x, z) that faces along d: how far off its nearest stone between two heights, and how it is turned. */
function feel(us: Units, x: number, z: number, d: number[], lo: number, hi: number) {
  const S = us.sim, ball = new S.R.Ball(.18), row = (side: number) => {
    let best = Infinity;
    for (let y = lo + .3; y < hi; y += .3) {
      const h = S.w.castShape({ x: x + d[1] * side, y, z: z + d[0] * side }, { x: 0, y: 0, z: 0, w: 1 }, { x: d[0], y: 0, z: d[1] }, ball, 0, 1.6, true, undefined, undefined, undefined, undefined, c => { const b = S.bodyOf(c); return !b || (b.kind !== 'unit' && b.kind !== 'trap' && b.kind !== 'ladder' && b.kind !== 'bolt'); });
      if (h) best = Math.min(best, h.time_of_impact + .18);
    }
    return best;
  };
  const mid = row(0), l = row(-.3), r = row(.3), turn = isFinite(l + r) && Math.abs(r - l) < .6 ? Math.atan2(r - l, .6) : 0;
  return { off: Math.min(mid, l, r), turn };
}
/** The climb over one face, or up one and down the next when only a few steps lie between. */
function claws(us: Units, f: Face, next: Face | null): ClawLink {
  const n = us.sim.nav, { H, swim } = wallsOf(us), last = next ?? f, via: V3[] = [], legs: Leg[] = [], rises = H[f.c] > H[f.a] + STEP, drops = H[last.c] > H[last.b] + STEP;
  const go = (p: V3, leg: Leg) => { if (via.length) legs.push(leg); via.push(p); }, spot = (c: number, y = H[c]): V3 => [n.x(c), y, n.z(c)];
  const side = (foot: number, c: number, dir: number) => {
    const d = DIRS[dir], x = n.x(foot), z = n.z(foot), w = feel(us, x, z, d, H[foot], H[c]), reach = isFinite(w.off) ? w.off : Math.hypot(n.x(c) - x, n.z(c) - z) - CELL / 2, k = reach - HANG;
    return { low: [x + d[0] * k, H[foot], z + d[1] * k] as V3, high: [x + d[0] * k, H[c], z + d[1] * k] as V3, yaw: Math.atan2(d[0], d[1]) + (d[0] ? -w.turn * d[0] : w.turn * d[1]) };
  };
  let yaw = 0; const top = spot(f.c); go(rises ? spot(f.a) : top, 'to');
  if (swim[f.b] && H[f.c] < STEP) { // off the bank it slides on its belly
    const s = side(f.b, f.c, f.dir ^ 1), [x, z] = DIRS[f.dir], y = H[f.c]; go([s.high[0] - x * HANG, y, s.high[2] - z * HANG], 'to'); go([s.low[0] + x * .25, H[f.b], s.low[2] + z * .25], 'down'); go(spot(f.b), 'away');
    return { id: `claws-${f.a}-${f.b}`, a: f.a, b: f.b, cost: 0, rate: CLAWS.down, via, legs, yaw: Math.atan2(x, z), tops: [[f.c, y]], slide: true };
  }
  if (rises) { const s = side(f.a, f.c, f.dir); yaw = s.yaw; go(s.low, 'to'); go(s.high, 'up'); go(top, 'over'); }
  if (next) go(spot(next.c), 'top');
  if (drops) { const s = side(last.b, last.c, last.dir ^ 1); if (!rises) yaw = s.yaw + Math.PI; go(s.high, 'off'); go(s.low, 'down'); go(spot(last.b), 'away'); }
  return { id: `claws-${f.a}-${last.b}`, a: f.a, b: last.b, cost: 0, rate: CLAWS.up, via, legs, yaw: wrap(yaw), tops: next ? [[f.c, H[f.c]], [next.c, H[next.c]]] : [[f.c, H[f.c]]] };
}

/** Looks for the nearest person from here over ground and walls, in one sweep, and stays with the one it has unless another is clearly nearer. */
function search(us: Units, u: Person) {
  const S = us.sim, n = S.nav, W = wallsOf(us), faces = W.faces(S.navChangedAt), run = ++W.run, { g, prev, seen, shut, mark, swim, H } = W, B = n.blocked[1];
  let s = us.cell(u); if (s < 0) return null; const pool = swims(us, u) ? W.pool(u) : undefined; if (pool !== undefined) s = pool; else if (B[s] || Math.abs(H[s] - us.feet(u)) > .8) s = ledge(us, u) ?? n.nearestFree(s, 1);
  mark.fill(0); const people = us.list.filter(o => quarry(us, u, o)), around = (x: number, z: number, y: number, r: number, id: number) => {
    const k = Math.ceil(r / CELL), c = n.cell(x, z); if (c < 0) return; const ci = c % n.w, cj = (c / n.w) | 0;
    for (let j = Math.max(0, cj - k); j <= Math.min(n.d - 1, cj + k); j++) for (let i = Math.max(0, ci - k); i <= Math.min(n.w - 1, ci + k); i++) {
      const m = j * n.w + i; if (Math.hypot(n.x(m) - x, n.z(m) - z) > r) continue; for (let q = m; q < n.n * n.levels; q += n.n) if (!B[q] && Math.abs(H[q] - y) < .8 && !mark[q]) mark[q] = id;
    }
  };
  // whoever it hunts now is marked first, so that a friend at their side does not hide them
  const old = people.findIndex(o => o.id === u.mem.prey); if (old > 0) people.unshift(...people.splice(old, 1));
  people.forEach((o, i) => around(o.x, o.z, us.feet(o), CLAWS.reach - .4, i + 1));
  const post = u.side === 'home' && !called(us, u), bell = post ? u.home : us.objective(u); if (!people.length) around(bell[0], bell[2], bell[1], post ? .3 : 1.05, 1); // beside the bell will do, a post it goes right up to
  // other bears' holds and the zombies' pile are left alone while there is another place
  const taken = us.list.filter(o => o !== u && o.type === 'zombear' && (o.climb || o.route) && !o.b.gone && o.hp > 0).flatMap(o => { const { via } = (o.climb?.link ?? o.route) as ClawLink; return [via[0], via[via.length - 1]]; });
  const rivals = us.list.filter(o => o !== u && o.type === 'zombear' && o.state === 'fight' && o.hp > 0), full = (c: number) => { const x = n.x(c), z = n.z(c); return rivals.some(o => Math.abs(us.feet(o) - H[c]) < 1 && Math.hypot(...off(o, x, z)) < WIDE) ? 8 : 0; };
  const heap: number[] = [], key: number[] = [], push = (c: number, f: number) => { let i = heap.length; heap.push(c); key.push(f); while (i) { const p = (i - 1) >> 1; if (key[p] <= f) break; heap[i] = heap[p]; key[i] = key[p]; i = p; } heap[i] = c; key[i] = f; };
  const pop = () => { const top = heap[0], c = heap.pop()!, f = key.pop()!, L = heap.length; if (L) { let i = 0; for (;;) { let l = 2 * i + 1; if (l >= L) break; if (l + 1 < L && key[l + 1] < key[l]) l++; if (key[l] >= f) break; heap[i] = heap[l]; key[i] = key[l]; i = l; } heap[i] = c; key[i] = f; } return top; };
  const relax = (c: number, m: number, w: number) => { const f = g[c] + w; if (shut[m] !== run && (seen[m] !== run || f < g[m])) { seen[m] = run; g[m] = f; prev[m] = c; push(m, f); } };
  const lame = grounded(u); let first = -1, mine = -1, closest = s, cd = Infinity, bank = s, bd = Infinity; const beat = prowl(us, u, bell);
  g[s] = 0; prev[s] = -1; seen[s] = run; push(s, 0);
  while (heap.length) {
    const c = pop(); if (shut[c] === run) continue; shut[c] = run;
    if (first >= 0 && (old < 0 || g[c] > g[first] / NEARER.share + NEARER.cells)) break;
    const far = Math.hypot(n.x(c) - bell[0], n.z(c) - bell[2]); if (far < cd && !swim[c]) { cd = far; closest = c; }
    if (beat) { const d = Math.hypot(n.x(c) - beat[0], n.z(c) - beat[1]); if (d < bd && !swim[c]) { bd = d; bank = c; } }
    const k = mark[c];
    if (k) {
      const o = people[k - 1];
      if (!o || S.shots.sees([n.x(c), H[c] + .9, n.z(c)], [o.x, o.y + .2, o.z])) { if (first < 0) first = c; if (old >= 0 && k === 1) { mine = c; break; } if (old < 0) break; }
    }
    const o = c % n.n, i = o % n.w, j = (o / n.w) | 0, step = (di: number, dj: number) => { if (i + di < 0 || j + dj < 0 || i + di >= n.w || j + dj >= n.d) return -1; const m = n.lift(c, (j + dj) * n.w + i + di); return (swim[c] ? swim[m] : n.passable(c, m, 1)) ? m : -1; }, slow = swim[c] ? 1 / SWIM.pace : 1;
    const l = step(-1, 0), r = step(1, 0), a = step(0, -1), b = step(0, 1);
    for (const m of [l, r, a, b]) if (m >= 0) relax(c, m, slow + n.crowd[m % n.n] * .5 + W.tight[m] * .8 + full(m));
    if (l >= 0 && a >= 0) { const m = step(-1, -1); if (m >= 0) relax(c, m, slow * 1.4142); } if (r >= 0 && a >= 0) { const m = step(1, -1); if (m >= 0) relax(c, m, slow * 1.4142); }
    if (l >= 0 && b >= 0) { const m = step(-1, 1); if (m >= 0) relax(c, m, slow * 1.4142); } if (r >= 0 && b >= 0) { const m = step(1, 1); if (m >= 0) relax(c, m, slow * 1.4142); }
    for (const f of faces.get(c) ?? []) {
      if (lame && H[f.c] > Math.max(H[f.a], 0) + STEP) continue; // down a wall or out over a low bank, never up
      const foot = H[f.c] > H[f.a] + STEP ? f.a : f.b, x = n.x(foot), z = n.z(foot);
      relax(c, f.b, (H[f.c] < STEP && (swim[f.a] || swim[f.b]) ? 3 + (H[f.c] - H[f.a]) * 5 + (H[f.c] - H[f.b]) * 3 : 8 + (H[f.c] - H[f.a]) * 9 + (H[f.c] - H[f.b]) * 5) + (taken.some(p => Math.hypot(p[0] - x, p[2] - z) < 1.3) ? 30 : 0) + (Math.hypot(Number(u.mem.badX ?? 1e6) - x, Number(u.mem.badZ ?? 0) - z) < 1.5 ? 60 : 0) + (us.horde?.near(x, z) ? 60 : 0));
    }
  }
  const ok = first >= 0 || cd < 1.2; if (first < 0 && ok) first = closest; if (!ok && beat) closest = bank;
  const end = mine >= 0 ? mine : first >= 0 ? first : closest, cells: number[] = []; for (let c = end; c >= 0; c = prev[c]) cells.push(c); cells.reverse();
  return { prey: first >= 0 && people.length ? people[mark[end] - 1] ?? null : null, cells, ok, faces };
}
/** The nearest place to stand at the height of its own feet, for one that hangs half over an edge. */
function ledge(us: Units, u: Person) {
  const n = us.sim.nav, feet = us.feet(u); let best: number | undefined, bd = .9;
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const x = u.x + i * CELL, z = u.z + j * CELL, c = n.cell(x, z) < 0 ? -1 : n.node(x, z, feet); if (c < 0 || n.blocked[1][c] || Math.abs(n.height[c] - feet) > .5) continue; const d = Math.hypot(n.x(c) - u.x, n.z(c) - u.z); if (d < bd) { bd = d; best = c; } }
  return best;
}
/** With no way in it does not stand still: it goes up and down in front of whatever stops it. Where to, this time. */
function prowl(us: Units, u: Person, bell: V3): [number, number] | null {
  const m = u.mem; if (!m.lost) { m.beat = 0; return null; }
  if (!m.beat) { if (Math.hypot(u.vx, u.vz) > .4) return null; m.beat = us.sim.tick; m.beatX = u.x; m.beatZ = u.z; }
  const x = Number(m.beatX), z = Number(m.beatZ), d = Math.hypot(x - bell[0], z - bell[2]) || 1, k = (Math.floor((us.sim.tick - Number(m.beat)) / 330) % 2 ? -8 : 8) * (u.i % 2 ? 1 : -1);
  return [x - (z - bell[2]) / d * k, z + (x - bell[0]) / d * k];
}
/** The angle between two of them at the same person, in radians. */
const APART = 1.5;
/** Half its length without the head, and the width it needs for itself. */
const LONG = .8, WIDE = 1.05;
/** From the nearest spot of its back to a point. */
function off(o: Person, x: number, z: number): [number, number] { const s = Math.sin(o.yaw), c = Math.cos(o.yaw), k = clamp((x - o.x) * s + (z - o.z) * c, -LONG, LONG); return [x - o.x - s * k, z - o.z - c * k]; }
/** Which way it gives, in metres per second: off the back of another bear, away from the edge it stands on, and out of the face of the one it mauls. */
export function room(us: Units, u: Person): [number, number] {
  const n = us.sim.nav, feet = us.feet(u); let x = 0, z = 0;
  for (const o of us.list) if (o !== u && o.type === 'zombear' && !o.b.gone && o.hp > 0 && !o.climb && o.state !== 'fallen' && Math.abs(us.feet(o) - feet) < 1 && Math.hypot(o.x - u.x, o.z - u.z) < 2 * LONG + WIDE) {
    // two after the same person come at them from different sides, so that their heads never meet
    if (u.mem.prey && u.mem.prey === o.mem.prey) {
      const q = us.find(String(u.mem.prey)); if (q) { const ax = u.x - q.x, az = u.z - q.z, bx = o.x - q.x, bz = o.z - q.z, d = Math.hypot(ax, az), t = wrap(Math.atan2(ax, az) - Math.atan2(bx, bz)); if (d < 4 && d > .5 && Math.hypot(bx, bz) < 4 && Math.abs(t) < APART) { const f = (APART - Math.abs(t)) * 2 * (Math.abs(t) < .02 ? u.lean : Math.sign(t)); x += az / d * f; z -= ax / d * f; } }
    }
    // the closest two spots of the two backs, near enough: from each end and the middle of this one
    let best = WIDE, bx = 0, bz = 0; for (const k of [-LONG, 0, LONG]) { const [a, b] = off(o, u.x + Math.sin(u.yaw) * k, u.z + Math.cos(u.yaw) * k), d = Math.hypot(a, b); if (d < best) { best = d; bx = a; bz = b; } }
    for (const k of [-LONG, 0, LONG]) { const [a, b] = off(u, o.x + Math.sin(o.yaw) * k, o.z + Math.cos(o.yaw) * k), d = Math.hypot(a, b); if (d < best) { best = d; bx = -a; bz = -b; } }
    if (best >= WIDE) continue; if (best < .05) { bx = Math.cos(u.yaw) * u.lean; bz = -Math.sin(u.yaw) * u.lean; best = 1; }
    // the one with its teeth in somebody stands its ground
    const f = (WIDE - best) / WIDE * (u.state === 'fight' && o.state !== 'fight' ? 1 : 4.5); x += bx / best * f; z += bz / best * f;
  }
  if (u.mem.wet) return [x, z]; // the bank holds a swimmer up, it does not push it off
  if (us.high(u)) { x = z = 0; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, s = Math.sin(a), c = Math.cos(a); for (const r of [.2, .4]) { const q = n.cell(u.x + s * r, u.z + c * r); if (q < 0 || Math.abs(n.height[n.node(u.x + s * r, u.z + c * r, feet)] - feet) > .6) { x -= s * .3; z -= c * .3; } } } }
  else {
    // its rump swings wide: away from the wall it would swing into
    const s = Math.sin(u.yaw), c = Math.cos(u.yaw), rx = u.x - s * 1.05, rz = u.z - c * 1.05; let a = 0, b = 0;
    for (let k = 0; k < 8; k++) { const i = Math.sin(k * Math.PI / 4), j = Math.cos(k * Math.PI / 4), q = n.cell(rx + i * .45, rz + j * .45); if (q >= 0 && n.height[q] > feet + .5) { a -= i; b -= j; } }
    const l = Math.hypot(a, b); if (l) { const f = 4 - Math.min(0, (x * a + z * b) / l); x += a / l * f; z += b / l * f; }
  }
  if (u.state === 'fight' && u.face && !us.high(u)) { const dx = u.x - u.face[0], dz = u.z - u.face[2], d = Math.hypot(dx, dz) || 1, f = clamp((KEEP - d) * 3, 0, 1), away = Math.max(0, (x * dx + z * dz) / d) * clamp((d - KEEP) * 5, 0, 1); x += dx / d * (f - away); z += dz / d * (f - away); } // round its prey, not away from it
  return [x, z];
}
/** How near its middle comes to the one it mauls. Its head and paws do the rest. */
const KEEP = 1.2;
/** Whether a straight line leaves it room at the corners. Otherwise it keeps to the way it planned. */
export function wide(us: Units, a: number, b: number) {
  const n = us.sim.nav, { tight, swim } = wallsOf(us), wet = n.height[a] < -.3, x = n.x(a), z = n.z(a), dx = n.x(b) - x, dz = n.z(b) - z, k = Math.ceil(Math.hypot(dx, dz) / CELL); let c = a;
  for (let i = 1; i <= k; i++) { c = n.lift(c, n.cell(x + dx * i / k, z + dz * i / k)); if (wet ? !swim[c] : tight[c]) return false; } return true;
}
/** Plans its way and keeps the first stretch: on foot to the first wall, and the climb that begins there. */
function track(us: Units, u: Person) {
  const S = us.sim, r = search(us, u), m = u.mem; m.scan = S.tick + 30 + (u.i % 5) * 3; u.route = undefined; if (!r) return;
  const n = S.nav, { H } = wallsOf(us), C = r.cells, leap = (k: number) => k + 1 < C.length && (Math.abs(H[C[k]] - H[C[k + 1]]) > STEP || Math.hypot(n.x(C[k]) - n.x(C[k + 1]), n.z(C[k]) - n.z(C[k + 1])) > CELL * 1.6) ? r.faces.get(C[k])?.find(f => f.b === C[k + 1]) : undefined;
  let k = 0, f: Face | undefined; while (k < C.length && !(f = leap(k))) k++;
  m.prey = r.prey?.id ?? null; m.lost = r.ok ? 0 : 1; u.path = f ? C.slice(0, k + 1) : C; u.pi = 0; u.ok = r.ok || !!f; u.plannedAt = S.tick;
  const o = r.prey; us.go(u, o ? { x: o.x, z: o.z, y: us.feet(o), r: .5, why: 'Hunting' } : u.side === 'home' ? u.goal : null); /* one of the castle's keeps walking to its post: dropping the goal would drop the way there too */ u.plannedAt = S.tick;
  if (!f) return;
  let g: Face | undefined; if (f.c === f.b) for (let q = k + 1; q <= k + 5 && !g; q++) g = leap(q); // up one side: down the other in the same go when it is close
  u.route = claws(us, f, g?.c === g?.a && g ? g : null);
}

export function zombearBrain(us: Units, u: Person) {
  const S = us.sim, m = u.mem, t = S.tick; if (u.state !== 'capture') { u.pose = ANIM.move; u.poseT = 0; } u.face = null;
  let prey = m.prey ? us.find(String(m.prey)) : undefined; if (prey && !quarry(us, u, prey)) { prey = undefined; m.prey = null; m.scan = 0; }
  // a beast that has just bitten it gets its answer, and nothing else distracts it
  const beast = t - Number(m.stung ?? -999) < 3 * HZ ? us.find(String(m.beast)) : undefined, far = CLAWS.reach + (m.swung === t - 1 ? .2 : 0) /* a blow once begun follows them a step */, reach = (o: Person) => !swims(us, u) && near(us, u, o) <= far && S.shots.sees(us.at(u), us.at(o)), foe = [prey, beast].find(o => o && !o.b.gone && o.hp > 0 && reach(o));
  if (foe) {
    if (u.cap > 0) us.letGo(u); us.go(u, null); us.root(u); u.path = []; u.route = undefined; u.face = us.at(foe); m.scan = Math.min(Number(m.scan), t + 6);
    us.note(u, 'fight', `Mauling ${us.name(foe)}`);
    return us.swing(u, CLAWS.every, ANIM.strike, () => { if (foe.hp > 0 && !foe.b.gone && !foe.mem.hidden && reach(foe)) maul(us, u, foe); }, foe);
  }
  if (t >= Number(m.scan ?? 0)) { track(us, u); if (m.prey && u.state === 'capture') us.letGo(u); prey = m.prey ? us.find(String(m.prey)) : undefined; }
  if (u.state === 'capture' && !m.prey) return;
  if (S.tick % 12 === u.i % 12) alarm(us, u);
  if (u.side === 'home' && !prey && !m.wet && !u.route) {
    if ((t + u.i) % 6 === 0) post(us, u, 'Watching for attackers');
    return;
  }
  const R = u.route, foot = R?.via[0];
  if (R && foot && u.hold < 5 && Math.hypot(foot[0] - u.x, foot[2] - u.z) < .42 && Math.abs(foot[1] - us.feet(u)) < .6) {
    if (us.list.some(o => o !== u && o.climb && [foot, R.via[R.via.length - 1]].some(f => o.climb!.link.via.some(p => Math.hypot(p[0] - f[0], p[2] - f[2]) < 1.15)))) {
      if (!m.queued || t - Number(m.queuedAt) > 90) m.queued = t; m.queuedAt = t; if (t - Number(m.queued) > 80) { m.badX = foot[0]; m.badZ = foot[2]; m.queued = m.scan = 0; } // too long: another place, even a longer way
      us.root(u, 4); u.face = R.via[1]; return us.note(u, 'wait', 'Waiting for room on the wall'); }
    u.climb = { link: R, d: 0, x: u.x, z: u.z }; u.route = undefined; u.b.col.setCollisionGroups(0x0002fffe); us.note(u, 'climb', R.slide ? 'Going into the water' : banks(R) ? 'Climbing out of the water' : prey ? `Climbing after ${us.name(prey)}` : u.side === 'home' ? 'Returning to its post' : 'Climbing to the bell'); regrip(us, u); return;
  }
  if (scramble(us, u)) return;
  if (m.wet) us.note(u, 'seek', 'Swimming across');
  else if (prey) us.note(u, 'seek', `Hunting ${us.name(prey)}`); else us.note(u, m.lost ? 'wait' : 'seek', m.lost ? 'Finds no way in, prowling outside' : 'Nobody it can reach, going for the bell');
}
/** Teeth and corners of old masonry are too fine for the paths to know. A bear that got nowhere on foot for four seconds heaves itself over what is in front of it. */
function scramble(us: Units, u: Person) {
  const m = u.mem, t = us.sim.tick, n = us.sim.nav, { H } = wallsOf(us);
  if (m.wet || u.hold > 0 || u.path.length < (u.route ? 1 : 2) || m.lost || Math.hypot(u.x - Number(m.fromX ?? 1e6), u.z - Number(m.fromZ ?? 0)) > .5) { m.fromX = u.x; m.fromZ = u.z; m.fromT = t; return false; }
  if (t - Number(m.fromT) < 4 * HZ || t % HZ) return false;
  const y = us.feet(u), clear = (c: number, k: number, off: number) => k >= u.pi && !n.blocked[1][c] && Math.abs(H[c] - y) < 1 && Math.hypot(n.x(c) - u.x, n.z(c) - u.z) > off;
  // the foot of its next wall may be nearer than that, with a tooth still in between: then right onto it
  const foot = u.path.length - 1, to = u.path.find((c, k) => clear(c, k, .8)) ?? (u.route && clear(u.path[foot], foot, .3) ? u.path[foot] : undefined); if (to === undefined) { m.scan = 0; return false; }
  const a: V3 = [u.x, y, u.z], b: V3 = [n.x(to), H[to], n.z(to)], link: ClawLink = { id: 'scramble', a: to, b: to, cost: 0, rate: CLAWS.over, via: [a, [(a[0] + b[0]) / 2, Math.max(y, b[1]) + .55, (a[2] + b[2]) / 2], b], legs: ['over', 'over'], yaw: Math.atan2(b[0] - a[0], b[2] - a[2]), tops: [], slide: true };
  u.climb = { link, d: 0, x: u.x, z: u.z }; u.route = undefined; u.b.col.setCollisionGroups(0x0002fffe); us.note(u, 'climb', 'Scrambling over the stones'); m.fromT = t; return true;
}
/** Shaken off a wall it may land in the hollow of a tower, or too close to the foot of the wall to get up. After a while it is let out at the nearest place to stand. */
export function letOut(us: Units, u: Person) {
  const S = us.sim, n = S.nav, y = us.feet(u), c = n.cell(u.x, u.z); if (S.tick - u.since < 8 * HZ || (S.tick + u.i) % HZ || c < 0) return;
  const on = n.node(u.x, u.z, u.y); if (on >= 0 && !n.blocked[1][on] && Math.abs(n.height[on] - y) < 1) return; // it can get up by itself
  const to = n.nearestFree(c, 1); if (to < 0) return; u.b.rb.setTranslation({ x: n.x(to), y: n.height[to] + u.hh + u.r + .05, z: n.z(to) }, true); u.b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); u.mem.high = n.height[to];
}
/** The climb as the replay needs it. Told again when a new recording starts halfway up. */
export function regrip(us: Units, u: Person) { const l = u.climb!.link as ClawLink; if (!l.slide) us.sim.emit('climb', u.id, `${label(u.id)} ${banks(l) ? 'climbed out of the water' : `went ${l.legs.includes('up') ? 'up' : 'down'} the wall with its claws`}`, us.at(u), { claws: { via: l.via, legs: l.legs, yaw: l.yaw } }); }

/** Out of the water onto a bank and no further. */
const banks = (l: Climb) => l.via[0][1] === SWIM.feet && l.via[l.via.length - 1][1] < STEP && Math.max(...l.via.map(p => p[1])) < STEP;
/** Whether it is in the water. On a bridge or a raft it is not. */
export const swims = (us: Units, u: Person) => u.y - u.hh - u.r < -.45 && !!us.sim.s.moats?.some(m => inRect(m, u.x, u.z));
/** One tick in the water: it stays up as long as it lives, awake or not, and it can be heard. True while it is in there. */
function swim(us: Units, u: Person) {
  const S = us.sim, m = u.mem, wet = swims(us, u), was = !!m.wet, splash = (says: string, power: number) => { m.stroke = S.tick; S.emit('splash', u.id, `${label(u.id)} ${says}`, us.at(u), { power }); };
  m.wet = wet ? 1 : 0; if (u.hp <= 0) { if (wet && !was) splash('fell in the water', 1); return wet; }
  if (wet !== was) splash(wet ? 'is swimming across' : 'came out of the water', wet ? SWIM.plunge : SWIM.leave);
  else if (wet && !u.climb && S.tick - Number(m.stroke) >= SWIM.stroke) splash('is still swimming', SWIM.paddle);
  if (wet && !u.climb && u.state !== 'recovering') { const l = u.b.rb.linvel(), want = clamp((SWIM.feet - us.feet(u)) * 4, -1, 1); u.b.rb.setLinvel({ x: l.x, y: l.y + (want - l.y) * .15 + S.T.gravity / HZ, z: l.z }, true); }
  return wet;
}
/** A blow in the water does not throw it down, it only loses its hold on the bank. */
export function ducked(us: Units, u: Person) {
  if (!swims(us, u)) return false;
  if (u.climb) { u.climb = null; u.pose = ANIM.move; u.poseT = 0; u.path = []; u.mem.scan = 0; u.mem.thin = us.sim.tick + 20; us.note(u, 'seek', 'Swimming across'); } return true;
}

/** The strength of a bear: whoever stands firm behind a shield keeps their feet, everyone else is thrown down. */
function maul(us: Units, u: Person, o: Person) {
  const heavy = isKnight(o.type) || o.type === 'guard', brace = heavy && o.limp >= .94 && o.hp > o.maxHp * .5 && o.state !== 'fallen', d = flat(u, o) || 1, k = (brace ? 2.1 : heavy ? 2.45 : 3.45) * (clawless(u) ? .6 : 1);
  o.b.rb.applyImpulse({ x: (o.x - u.x) / d * k * o.mass, y: 0, z: (o.z - u.z) / d * k * o.mass }, true);
  const weak = clawless(u); us.hurt(o, (brace ? 2 : 3) - +weak, u.id, `Mauled by ${us.name(u)}`, 'cut');
  if (o.hp > 0 && !brace && !weak && o.size < 2) us.topple(o, `Thrown down by ${us.name(u)}`, u.id);
}
/** People who see it close lose heart once: they strike and shoot a little worse. */
function alarm(us: Units, u: Person) {
  for (const o of us.list) if (quarry(us, u, o) && dist([o.x, o.y, o.z], [u.x, u.y, u.z]) < 6 && !o.mem[`saw ${u.id}`]) { o.mem[`saw ${u.id}`] = 1; us.fright(o, 1.3, 'beast'); }
}

/** Metres per second, d along one leg of a climb with `left` still to go. Down the last stretch it lets go, and it takes a moment to gather itself where it lands. */
export function pull(leg: Leg, d: number, left: number, gravity: number) {
  const heave = .5 + Math.sin(Math.PI * d / HEAVE) ** 2, fall = leg === 'down' && left < CLAWS.drop ? Math.sqrt(CLAWS.down ** 2 + 2 * gravity * (CLAWS.drop - left)) : 0;
  return leg === 'up' ? CLAWS.up * heave : leg === 'down' ? fall || CLAWS.down * heave : leg === 'to' ? 2.4 : leg === 'away' ? Math.min(2.4, .4 + 4.5 * d) : CLAWS.over * (leg === 'top' ? 1.6 : 1);
}
/** One tick on the wall. Its middle follows the climb, and only the wall that is still there holds it. */
export function claw(us: Units, u: Person) {
  const S = us.sim, c = u.climb!, L = c.link as ClawLink, { via, legs } = L; let d = c.d, k = 0; while (k < legs.length - 1 && d >= dist(via[k], via[k + 1])) { d -= dist(via[k], via[k + 1]); k++; }
  const leg = legs[k], long = dist(via[k], via[k + 1]), left = long - d, n = S.nav;
  if (k > 0 && k < legs.length - 1 && L.tops.some(([m, h], i) => Math.abs(n.height[m] - h) > .9 && (leg === 'up' ? !i : leg === 'down' || leg === 'off' ? i === L.tops.length - 1 : true))) return us.topple(u, 'The wall gave way under its claws', null);
  c.d += pull(leg, d, left, S.T.gravity) * (leg === 'down' ? 1 : u.limp) / HZ;
  const a = via[k], e = via[k + 1], q = add(a, mul(sub(e, a), clamp(d / Math.max(.01, long), 0, 1))), on = Math.max(0, 1 - c.d / .4), rb = u.b.rb;
  rb.setTranslation({ x: q[0] + (c.x - via[0][0]) * on, y: q[1] + u.hh + u.r + .02, z: q[2] + (c.z - via[0][2]) * on }, true); rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
  u.yaw += wrap(L.yaw - u.yaw) * .2; rb.setRotation(qo(yawQ(u.yaw)), true); u.pose = L.slide ? ANIM.move : ANIM.climb; u.poseT = L.slide ? 0 : .5; u.air = 0;
  if (k === legs.length - 1 && d >= long) {
    u.climb = null; u.pose = ANIM.move; u.poseT = 0; u.path = []; u.mem.scan = 0; u.mem.thin = S.tick + 20; const f = Math.hypot(e[0] - a[0], e[2] - a[2]) || 1; rb.setLinvel(v([(e[0] - a[0]) / f * 1.6, 0, (e[2] - a[2]) / f * 1.6]), true);
    us.note(u, 'seek', e[1] === SWIM.feet ? 'Swimming across' : banks(L) ? 'Out of the water' : legs.includes('down') ? 'Down on the other side' : 'On top of the wall');
  }
}
/** Hanging by its claws, with nothing under its feet. */
const hangs = (u: Person) => { const c = u.climb, L = c?.link as ClawLink | undefined; if (!c || !L?.legs || L.slide) return false; let d = c.d, k = 0; while (k < L.legs.length - 1 && d >= dist(L.via[k], L.via[k + 1])) { d -= dist(L.via[k], L.via[k + 1]); k++; } return L.legs[k] === 'up' || L.legs[k] === 'down'; };
/** After every wound: who bit it, and whether its claws still hold. An arrow shakes it off one time in three, anything heavier always does. */
export function stung(us: Units, u: Person, by: string, kind: Harm) {
  if (us.sim.body(by)?.animal) { u.mem.beast = by; u.mem.stung = us.sim.tick; }
  if (u.climb && hangs(u) && (kind !== 'arrow' || us.sim.rand(us.sim.tick * 13 + u.i, 57) < 1 / 3)) us.topple(u, 'Lost its grip on the wall', by);
}
/** How much of its speed it dares to use: slower along the top of a wall, and it brakes where the way ends. */
export function footing(us: Units, u: Person, here: number) {
  if (u.mem.wet) return SWIM.pace;
  // the last two steps to its prey it takes slower, to rear up in front of them and not on top of them
  const o = u.mem.prey ? us.find(String(u.mem.prey)) : undefined, close = o ? clamp((near(us, u, o) - 1.2) * .7, .3, 1) : 1;
  const n = us.sim.nav, end = u.path[u.path.length - 1], up = Math.min(close, here >= 0 && n.height[here] > .9 ? .62 : u.mem.beat ? .5 : 1); if (end === undefined || u.ok && (up === 1 || !u.route)) return up;
  return Math.min(up, .12 + Math.hypot(n.x(end) - u.x, n.z(end) - u.z) * (u.mem.beat ? .9 : .45));
}
/** Falls hurt it. It counts from the highest point since it last had ground under it. */
export function landing(us: Units, u: Person) {
  const m = u.mem, wet = swim(us, u), vy = u.b.rb.linvel().y, y = u.y - u.hh - u.r, was = Number(m.vy ?? 0); m.vy = vy;
  if (wet || u.climb || vy > -.5 && was > -.5) { m.high = y; return; }
  m.high = Math.max(Number(m.high ?? y), y);
  if (was < -2.5 && vy > was + 1.5) { const n = fallHurts(Number(m.high) - y); m.high = y; if (n && u.hp > 0 && u.state !== 'down') us.hurt(u, n, 'ground', 'Fell from the wall', 'blow', undefined, [0, -1, 0]); }
}
