// The zombie bear. It runs at the nearest living person it can get to on foot or with its claws, and any wall is a way in.
// Its climbs are its own: nobody else can use them, and the paths, piles and plans of the other raiders never hear of them.
import { label, type V3 } from './model.ts';
import { CELL, STEP, type Nav, type NavLink } from './nav.ts';
import { ANIM, HZ } from './tune.ts';
import { add, clamp, dist, mul, qo, sub, v, wrap, yawQ } from './math.ts';
import type { Person, Units } from './units.ts';
import type { Harm } from './wounds.ts';

/** Metres per second with its claws in a wall, metres it lets itself fall at the end, ticks from one blow to the next, and how far a blow reaches. */
export const CLAWS = { up: 1.75, over: 1.5, down: 2.5, drop: 1.25, every: 62, reach: 1.55 };
/** What one stroke of its legs lifts it on a wall. The pull is uneven: a heave, then a moment's hang. */
export const HEAVE = .62;
/** Middle of the body from the face of the wall while it hangs there. */
export const HANG = .4;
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
export type ClawLink = NavLink & Climb & { tops: [cell: number, height: number][] };

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** Someone it hunts: living people, whoever they are. Not beasts, and nobody who is indoors. */
export const human = (o: Person) => o.side === 'home' && !o.b.animal && o.type !== 'warg' && !o.b.gone && o.hp > 0 && o.state !== 'down' && !o.mem.hidden;
const flat = (u: Person, o: { x: number; z: number }) => Math.hypot(o.x - u.x, o.z - u.z);
const near = (us: Units, u: Person, o: Person) => Math.hypot(o.x - u.x, o.z - u.z, us.feet(o) - us.feet(u));

/** Every wall face of the yard, the way it stands now. Shared by all bears and looked over again only when something moved. */
class Walls {
  private at = -1; private n: Nav; private from = new Map<number, Face[]>();
  g: Float32Array; prev: Int32Array; seen: Int32Array; shut: Int32Array; mark: Int32Array; run = 0;
  constructor(n: Nav) { this.n = n; const k = n.n * 2; this.g = new Float32Array(k); this.prev = new Int32Array(k); this.seen = new Int32Array(k); this.shut = new Int32Array(k); this.mark = new Int32Array(k); }
  faces(tick: number) {
    if (tick === this.at) return this.from;
    this.at = tick; this.from.clear(); const n = this.n, H = n.height, B = n.blocked[1], put = (f: Face) => { const l = this.from.get(f.a); if (l) l.push(f); else this.from.set(f.a, [f]); };
    for (let a = 0; a < n.n * (n.tall ? 2 : 1); a++) {
      if (B[a]) continue; const o = a % n.n, i = o % n.w, j = (o / n.w) | 0;
      for (let d = 0; d < 4; d++) {
        const [dx, dz] = DIRS[d]; let c = a, roof = a < n.n && n.tall && H[a + n.n] > -9 ? H[a + n.n] : 99;
        for (let k = 1; k <= 7; k++) {
          const x = i + dx * k, z = j + dz * k; if (x < 0 || z < 0 || x >= n.w || z >= n.d) break; const m = z * n.w + x;
          if (H[m] < -.3 || n.aloft(m)) break; // water, or the roof of a house or an engine
          if (H[m] > H[c]) c = m;
          if (!B[m]) {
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
  const n = us.sim.nav, H = n.height, last = next ?? f, via: V3[] = [], legs: Leg[] = [], rises = H[f.c] > H[f.a] + STEP, drops = H[last.c] > H[last.b] + STEP;
  const go = (p: V3, leg: Leg) => { if (via.length) legs.push(leg); via.push(p); }, spot = (c: number, y = H[c]): V3 => [n.x(c), y, n.z(c)];
  const side = (foot: number, c: number, dir: number) => {
    const d = DIRS[dir], x = n.x(foot), z = n.z(foot), w = feel(us, x, z, d, H[foot], H[c]), reach = isFinite(w.off) ? w.off : Math.hypot(n.x(c) - x, n.z(c) - z) - CELL / 2, k = reach - HANG;
    return { low: [x + d[0] * k, H[foot], z + d[1] * k] as V3, high: [x + d[0] * k, H[c], z + d[1] * k] as V3, yaw: Math.atan2(d[0], d[1]) + (d[0] ? -w.turn * d[0] : w.turn * d[1]) };
  };
  let yaw = 0; const top = spot(f.c); go(rises ? spot(f.a) : top, 'to');
  if (rises) { const s = side(f.a, f.c, f.dir); yaw = s.yaw; go(s.low, 'to'); go(s.high, 'up'); go(top, 'over'); }
  if (next) go(spot(next.c), 'top');
  if (drops) { const s = side(last.b, last.c, last.dir ^ 1); if (!rises) yaw = s.yaw + Math.PI; go(s.high, 'off'); go(s.low, 'down'); go(spot(last.b), 'away'); }
  return { id: `claws-${f.a}-${last.b}`, a: f.a, b: last.b, cost: 0, rate: CLAWS.up, via, legs, yaw: wrap(yaw), tops: next ? [[f.c, H[f.c]], [next.c, H[next.c]]] : [[f.c, H[f.c]]] };
}

/** Looks for the nearest person from here over ground and walls, in one sweep, and stays with the one it has unless another is clearly nearer. */
function search(us: Units, u: Person) {
  const S = us.sim, n = S.nav, W = wallsOf(us), faces = W.faces(S.navChangedAt), run = ++W.run, { g, prev, seen, shut, mark } = W, B = n.blocked[1], H = n.height;
  let s = us.cell(u); if (s < 0) return null; if (B[s]) s = n.nearestFree(s, 1);
  mark.fill(0); const people = us.list.filter(human), around = (x: number, z: number, y: number, r: number, id: number) => {
    const k = Math.ceil(r / CELL), c = n.cell(x, z); if (c < 0) return; const ci = c % n.w, cj = (c / n.w) | 0;
    for (let j = Math.max(0, cj - k); j <= Math.min(n.d - 1, cj + k); j++) for (let i = Math.max(0, ci - k); i <= Math.min(n.w - 1, ci + k); i++) {
      const m = j * n.w + i; if (Math.hypot(n.x(m) - x, n.z(m) - z) > r) continue; for (const q of n.tall ? [m, m + n.n] : [m]) if (!B[q] && Math.abs(H[q] - y) < .8 && !mark[q]) mark[q] = id;
    }
  };
  // whoever it hunts now is marked first, so that a friend at their side does not hide them
  const old = people.findIndex(o => o.id === u.mem.prey); if (old > 0) people.unshift(...people.splice(old, 1));
  people.forEach((o, i) => around(o.x, o.z, us.feet(o), CLAWS.reach - .4, i + 1));
  const bell = us.objective(u); if (!people.length) around(bell[0], bell[2], bell[1], 1.05, 1);
  // other bears' holds and the zombies' pile are left alone while there is another place
  const taken = us.list.filter(o => o !== u && o.type === 'zombear' && o.route && !o.b.gone && o.hp > 0).map(o => o.route!.via[0]);
  const heap: number[] = [], key: number[] = [], push = (c: number, f: number) => { let i = heap.length; heap.push(c); key.push(f); while (i) { const p = (i - 1) >> 1; if (key[p] <= f) break; heap[i] = heap[p]; key[i] = key[p]; i = p; } heap[i] = c; key[i] = f; };
  const pop = () => { const top = heap[0], c = heap.pop()!, f = key.pop()!, L = heap.length; if (L) { let i = 0; for (;;) { let l = 2 * i + 1; if (l >= L) break; if (l + 1 < L && key[l + 1] < key[l]) l++; if (key[l] >= f) break; heap[i] = heap[l]; key[i] = key[l]; i = l; } heap[i] = c; key[i] = f; } return top; };
  const relax = (c: number, m: number, w: number) => { const f = g[c] + w; if (shut[m] !== run && (seen[m] !== run || f < g[m])) { seen[m] = run; g[m] = f; prev[m] = c; push(m, f); } };
  let first = -1, mine = -1, closest = s, cd = Infinity;
  g[s] = 0; prev[s] = -1; seen[s] = run; push(s, 0);
  while (heap.length) {
    const c = pop(); if (shut[c] === run) continue; shut[c] = run;
    if (first >= 0 && (old < 0 || g[c] > g[first] / NEARER.share + NEARER.cells)) break;
    const far = Math.hypot(n.x(c) - bell[0], n.z(c) - bell[2]); if (far < cd) { cd = far; closest = c; }
    const k = mark[c];
    if (k) {
      const o = people[k - 1];
      if (!o || S.shots.sees([n.x(c), H[c] + .9, n.z(c)], [o.x, o.y + .2, o.z])) { if (first < 0) first = c; if (old >= 0 && k === 1) { mine = c; break; } if (old < 0) break; }
    }
    const o = c % n.n, i = o % n.w, j = (o / n.w) | 0, step = (di: number, dj: number) => { if (i + di < 0 || j + dj < 0 || i + di >= n.w || j + dj >= n.d) return -1; const m = n.lift(c, (j + dj) * n.w + i + di); return n.passable(c, m, 1) ? m : -1; };
    const l = step(-1, 0), r = step(1, 0), a = step(0, -1), b = step(0, 1);
    for (const m of [l, r, a, b]) if (m >= 0) relax(c, m, 1 + n.crowd[m % n.n] * .5);
    if (l >= 0 && a >= 0) { const m = step(-1, -1); if (m >= 0) relax(c, m, 1.4142); } if (r >= 0 && a >= 0) { const m = step(1, -1); if (m >= 0) relax(c, m, 1.4142); }
    if (l >= 0 && b >= 0) { const m = step(-1, 1); if (m >= 0) relax(c, m, 1.4142); } if (r >= 0 && b >= 0) { const m = step(1, 1); if (m >= 0) relax(c, m, 1.4142); }
    for (const f of faces.get(c) ?? []) {
      const foot = H[f.c] > H[f.a] + STEP ? f.a : f.b, x = n.x(foot), z = n.z(foot);
      relax(c, f.b, 8 + (H[f.c] - H[f.a]) * 9 + (H[f.c] - H[f.b]) * 5 + (taken.some(p => Math.hypot(p[0] - x, p[2] - z) < 1.3) ? 30 : 0) + (Math.hypot(Number(u.mem.badX ?? 1e6) - x, Number(u.mem.badZ ?? 0) - z) < 1.5 ? 60 : 0) + (us.horde?.near(x, z) ? 60 : 0));
    }
  }
  const ok = first >= 0 || cd < 1.2; if (first < 0 && ok) first = closest;
  const end = mine >= 0 ? mine : first >= 0 ? first : closest, cells: number[] = []; for (let c = end; c >= 0; c = prev[c]) cells.push(c); cells.reverse();
  return { prey: first >= 0 && people.length ? people[mark[end] - 1] ?? null : null, cells, ok, faces };
}
/** Plans its way and keeps the first stretch: on foot to the first wall, and the climb that begins there. */
function track(us: Units, u: Person) {
  const S = us.sim, r = search(us, u), m = u.mem; m.scan = S.tick + 30 + (u.i % 5) * 3; u.route = undefined; if (!r) return;
  const n = S.nav, C = r.cells, leap = (k: number) => k + 1 < C.length && (Math.abs(n.height[C[k]] - n.height[C[k + 1]]) > STEP || Math.hypot(n.x(C[k]) - n.x(C[k + 1]), n.z(C[k]) - n.z(C[k + 1])) > CELL * 1.6) ? r.faces.get(C[k])?.find(f => f.b === C[k + 1]) : undefined;
  let k = 0, f: Face | undefined; while (k < C.length && !(f = leap(k))) k++;
  m.prey = r.prey?.id ?? null; m.lost = r.ok ? 0 : 1; u.path = f ? C.slice(0, k + 1) : C; u.pi = 0; u.ok = r.ok || !!f; u.plannedAt = S.tick;
  const o = r.prey; us.go(u, o ? { x: o.x, z: o.z, y: us.feet(o), r: .5, why: 'Hunting' } : null); u.plannedAt = S.tick;
  if (!f) return;
  let g: Face | undefined; if (f.c === f.b) for (let q = k + 1; q <= k + 5 && !g; q++) g = leap(q); // up one side: down the other in the same go when it is close
  u.route = claws(us, f, g?.c === g?.a && g ? g : null);
}

export function zombearBrain(us: Units, u: Person) {
  const S = us.sim, m = u.mem, t = S.tick; if (u.state !== 'capture') { u.pose = ANIM.move; u.poseT = 0; } u.face = null;
  let prey = m.prey ? us.find(String(m.prey)) : undefined; if (prey && !human(prey)) { prey = undefined; m.prey = null; m.scan = 0; }
  // a beast that has just bitten it gets its answer, and nothing else distracts it
  const beast = t - Number(m.stung ?? -999) < 3 * HZ ? us.find(String(m.beast)) : undefined, reach = (o: Person) => near(us, u, o) <= CLAWS.reach && S.shots.sees(us.at(u), us.at(o)), foe = [prey, beast].find(o => o && !o.b.gone && o.hp > 0 && reach(o));
  if (foe) {
    if (u.cap > 0) us.letGo(u); us.go(u, null); us.root(u); u.path = []; u.route = undefined; u.face = us.at(foe); m.scan = Math.min(Number(m.scan), t + 6);
    us.note(u, 'fight', `Mauling ${us.name(foe)}`);
    return us.swing(u, CLAWS.every, ANIM.strike, () => { if (foe.hp > 0 && !foe.b.gone && !foe.mem.hidden && reach(foe)) maul(us, u, foe); }, foe);
  }
  if (t >= Number(m.scan ?? 0)) { track(us, u); if (m.prey && u.state === 'capture') us.letGo(u); prey = m.prey ? us.find(String(m.prey)) : undefined; }
  if (u.state === 'capture' && !m.prey) return;
  if (S.tick % 12 === u.i % 12) alarm(us, u);
  const R = u.route, foot = R?.via[0];
  if (R && foot && u.hold < 5 && Math.hypot(foot[0] - u.x, foot[2] - u.z) < .42 && Math.abs(foot[1] - us.feet(u)) < .6) {
    if (us.list.some(o => o !== u && o.climb && Math.min(...o.climb.link.via.map(p => Math.hypot(p[0] - foot[0], p[2] - foot[2]))) < 1.15)) { us.root(u, 4); u.face = R.via[1]; return us.note(u, 'wait', 'Waiting for room on the wall'); }
    u.climb = { link: R, d: 0, x: u.x, z: u.z }; u.route = undefined; u.b.col.setCollisionGroups(0x0002fffe); us.note(u, 'climb', prey ? `Climbing after ${us.name(prey)}` : 'Climbing to the bell'); regrip(us, u); return;
  }
  if (prey) us.note(u, 'seek', `Hunting ${us.name(prey)}`); else us.note(u, m.lost ? 'wait' : 'seek', m.lost ? 'Finds no way in' : 'Nobody it can reach, going for the bell');
}
/** The climb as the replay needs it. Told again when a new recording starts halfway up. */
export function regrip(us: Units, u: Person) { const l = u.climb!.link as ClawLink; us.sim.emit('climb', u.id, `${label(u.id)} went ${l.legs.includes('up') ? 'up' : 'down'} the wall with its claws`, us.at(u), { claws: { via: l.via, legs: l.legs, yaw: l.yaw } }); }

/** The strength of a bear: whoever stands firm behind a shield keeps their feet, everyone else is thrown down. */
function maul(us: Units, u: Person, o: Person) {
  const heavy = o.type === 'knight' || o.type === 'guard', brace = heavy && o.limp >= .94 && o.hp > o.maxHp * .5 && o.state !== 'fallen', d = flat(u, o) || 1, k = brace ? 1.5 : heavy ? 2.45 : 3.45;
  o.b.rb.applyImpulse({ x: (o.x - u.x) / d * k * o.mass, y: 0, z: (o.z - u.z) / d * k * o.mass }, true);
  us.hurt(o, brace ? 2 : 3, u.id, `Mauled by ${us.name(u)}`, 'cut');
  if (o.hp > 0 && !brace && o.size < 2) us.topple(o, `Thrown down by ${us.name(u)}`, u.id);
}
/** People who see it close lose heart once: they strike and shoot a little worse. */
function alarm(us: Units, u: Person) {
  for (const o of us.list) if (human(o) && dist([o.x, o.y, o.z], [u.x, u.y, u.z]) < 6 && !o.mem[`saw ${u.id}`]) { o.mem[`saw ${u.id}`] = 1; us.fright(o, 1.3, 'beast'); }
}

/** Metres per second, d along one leg of a climb with `left` still to go. Down the last stretch it lets go. */
export function pull(leg: Leg, d: number, left: number, gravity: number) {
  const heave = .5 + Math.sin(Math.PI * d / HEAVE) ** 2, fall = leg === 'down' && left < CLAWS.drop ? Math.sqrt(CLAWS.down ** 2 + 2 * gravity * (CLAWS.drop - left)) : 0;
  return leg === 'up' ? CLAWS.up * heave : leg === 'down' ? fall || CLAWS.down * heave : leg === 'to' || leg === 'away' ? 2.4 : CLAWS.over * (leg === 'top' ? 1.6 : 1);
}
/** One tick on the wall. Its middle follows the climb, and only the wall that is still there holds it. */
export function claw(us: Units, u: Person) {
  const S = us.sim, c = u.climb!, L = c.link as ClawLink, { via, legs } = L; let d = c.d, k = 0; while (k < legs.length - 1 && d >= dist(via[k], via[k + 1])) { d -= dist(via[k], via[k + 1]); k++; }
  const leg = legs[k], long = dist(via[k], via[k + 1]), left = long - d, n = S.nav;
  if (k > 0 && k < legs.length - 1 && L.tops.some(([m, h], i) => Math.abs(n.height[m] - h) > .9 && (leg === 'up' ? !i : leg === 'down' || leg === 'off' ? i === L.tops.length - 1 : true))) return us.topple(u, 'The wall gave way under its claws', null);
  c.d += pull(leg, d, left, S.T.gravity) * (leg === 'down' ? 1 : u.limp) / HZ;
  const a = via[k], e = via[k + 1], q = add(a, mul(sub(e, a), clamp(d / Math.max(.01, long), 0, 1))), on = Math.max(0, 1 - c.d / .4), rb = u.b.rb;
  rb.setTranslation({ x: q[0] + (c.x - via[0][0]) * on, y: q[1] + u.hh + u.r + .02, z: q[2] + (c.z - via[0][2]) * on }, true); rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
  u.yaw += wrap(L.yaw - u.yaw) * .2; rb.setRotation(qo(yawQ(u.yaw)), true); u.pose = ANIM.climb; u.poseT = .5; u.air = 0;
  if (k === legs.length - 1 && d >= long) {
    u.climb = null; u.pose = ANIM.move; u.poseT = 0; u.path = []; u.mem.scan = 0; u.mem.thin = S.tick + 20; const f = Math.hypot(e[0] - a[0], e[2] - a[2]) || 1; rb.setLinvel(v([(e[0] - a[0]) / f * 1.6, 0, (e[2] - a[2]) / f * 1.6]), true);
    us.note(u, 'seek', legs.includes('down') ? 'Down on the other side' : 'On top of the wall');
  }
}
/** Hanging by its claws, with nothing under its feet. */
const hangs = (u: Person) => { const c = u.climb, L = c?.link as ClawLink | undefined; if (!c || !L?.legs) return false; let d = c.d, k = 0; while (k < L.legs.length - 1 && d >= dist(L.via[k], L.via[k + 1])) { d -= dist(L.via[k], L.via[k + 1]); k++; } return L.legs[k] === 'up' || L.legs[k] === 'down'; };
/** After every wound: who bit it, and whether its claws still hold. An arrow shakes it off one time in three, anything heavier always does. */
export function stung(us: Units, u: Person, by: string, kind: Harm) {
  if (us.sim.body(by)?.animal) { u.mem.beast = by; u.mem.stung = us.sim.tick; }
  if (u.climb && hangs(u) && (kind !== 'arrow' || us.sim.rand(us.sim.tick * 13 + u.i, 57) < 1 / 3)) us.topple(u, 'Lost its grip on the wall', by);
}
/** How much of its speed it dares to use: slower along the top of a wall, and it brakes where the way ends. */
export function footing(us: Units, u: Person, here: number) {
  const n = us.sim.nav, end = u.path[u.path.length - 1], up = here >= 0 && n.height[here] > .9 ? .62 : 1; if (u.ok || end === undefined) return up;
  return Math.min(up, .12 + Math.hypot(n.x(end) - u.x, n.z(end) - u.z) * .45);
}
/** Falls hurt it. It counts from the highest point since it last had ground under it. */
export function landing(us: Units, u: Person) {
  const m = u.mem, vy = u.b.rb.linvel().y, y = u.y - u.hh - u.r, was = Number(m.vy ?? 0); m.vy = vy;
  if (u.climb || vy > -.5 && was > -.5) { m.high = y; return; }
  m.high = Math.max(Number(m.high ?? y), y);
  if (was < -2.5 && vy > was + 1.5) { const n = fallHurts(Number(m.high) - y); m.high = y; if (n && u.hp > 0 && u.state !== 'down') us.hurt(u, n, 'ground', 'Fell from the wall', 'blow', undefined, [0, -1, 0]); }
}
