// A pile is a mound of live raiders against a wall. A narrow ramp in the middle, the core, has to be there before anybody
// gets over. Whoever is to spare heaps up on both sides of it, which gives more ways up. Take a body out and what lay on it
// slides down, while the rest stays and the crowd fills the hole. Its routes belong only to those at its foot, so neither
// defenders nor distant zombies can use it as a ladder.
import { label, rampart, type Q4, type V3 } from './model.ts';
import type { NavLink } from './nav.ts';
import { CELL, LEVELS } from './nav.ts';
import { ANIM, HZ } from './tune.ts';
import { dist, qo, yawQ } from './math.ts';
import type { Person, Units } from './units.ts';

/** Where one body of the mound lies: how far to the side, how far out and how high, in bodies, and from where on the ground one goes up to it. */
type Spot = V3 & { lane: number; out: number; layer: number; foot: V3 };
interface Pile {
  wall: number; height: number; approach: V3; toe: V3;
  /** Every place in it. The first ones, as many as there are in base, are taken: levels[i] by base[i]. */ levels: Spot[];
  link: NavLink; base: Person[]; last: number; /** when somebody last set out to climb */ went: number; confined?: boolean;
  /** The way up along each lane that there is room for, to the top of the core. The first is the core's own. */ ways: Map<number, V3[]>;
}
const live = (u: Person) => u.side === 'raid' && u.type === 'zombie' && !u.b.gone && u.hp > 0 &&
  u.state !== 'fallen' && u.state !== 'recovering' && u.state !== 'retreat' && u.state !== 'capture';
const near = (u: Person, p: V3) => Math.hypot(u.x - p[0], u.z - p[2]);
const rise = 1.03, step = .72, WALK_IN = .45, /** from one lane to the next, and how many there are on each side of the core */ LANE = .62, LANES = 2;
/** Facing yaw and tipped forward by pitch. */
export const tipped = (yaw: number, pitch: number): Q4 => { const a = Math.sin(yaw / 2), b = Math.cos(yaw / 2), c = Math.sin(pitch / 2), d = Math.cos(pitch / 2); return [b * c, a * d, -a * c, b * d]; };
/** A number from 0 to 1 of somebody's own, another one for each k. */
export const own = (u: Person, k: number) => u.seed * 1e-6 * k % 1;
/** How one of the dead lies in the heap: turned to the wall more or less, and on the slope more or less. Right at the wall there is no room to lie down. */
const lies = (u: Person, tick: number, s: Spot) => ({ yaw: Math.PI + (own(u, 617) - .5) * 1.7, pitch: .1 + (s.out ? .8 : .24) * own(u, 389) + .05 * Math.sin(tick * (.05 + .04 * own(u, 31)) + 6.3 * own(u, 53)) });
const missing = (p: Pile) => p.levels.reduce((n, s, i) => n + +(s.lane === 0 && i >= p.base.length), 0);

export class Horde {
  /** Zombies are heaping up at this spot. */
  near(x: number, z: number) { return this.piles.some(p => Math.hypot(p.toe[0] - x, p.toe[2] - z) < 2 || Math.hypot(p.approach[0] - x, p.approach[2] - z) < 2); }
  private us: Units;
  private piles: Pile[] = [];
  private destination = new Map<Person, Pile>();
  private breach = new Map<Person, { id: string; cell: number }>();
  private retry = 0;
  /** Those of the mound who are on their way up it to their place. */ private rising = new Set<Person>();
  private regions: Int32Array;
  constructor(us: Units) {
    this.us = us;
    this.regions = new Int32Array(us.sim.nav.n * LEVELS);
  }

  // Both yards admit the wave from the north (+z). Scan the actual walk
  // grid toward the bell, including the depth and far side of the wall.
  private find(lead: Person, available: number, region: number, piles: Pile[], corner = false): Pile | undefined {
    const S = this.us.sim, n = S.nav, W = this.us.war, B = S.s.bell;
    let best: Pile | undefined, score = Infinity;
    const walls = S.s.terrain.filter(rampart);
    for (let x = S.s.build.x0; x <= S.s.build.x1; x += CELL) {
      // Separate the queues far enough for defenders to attack each base.
      if (piles.some(p => Math.abs(n.x(p.wall) - (x + CELL / 2)) < 3.5)) continue;
      for (let z = Math.min(lead.z + .5, S.s.build.z1 + 2); z > B[2] + .5; z -= CELL) {
        const a = n.cell(x, z), c = n.cell(x, z - CELL);
        if (a < 0 || c < 0 || n.top[c] < 0 || n.height[c] - n.height[a] < .65) continue;
        const id = n.names[n.top[c]], wall = S.body(id), X = n.x(c), Z = n.z(c), ground = n.height[a];
        // What the player built, or the walls of a castle that was there before.
        if (wall ? wall.frame || !['log', 'gate', 'board', 'stone'].includes(wall.kind)
          : !walls.some(t => Math.abs(X - t.c[0]) <= t.h[0] + CELL && Math.abs(Z - t.c[2]) <= t.h[2] + CELL)) continue;
        let top = n.height[c], back = -1;
        for (let j = 1; j <= 14; j++) {
          const m = n.cell(X, Z - CELL * j);
          if (m < 0) break;
          top = Math.max(top, n.height[m]);
          // Down on the ground behind it, or on the walk of a castle wall that has a way down to the bell. Fallen timber is not one.
          if (!n.blocked[0][m] && (Math.abs(n.height[m] - ground) < .45 || n.height[m] > ground + .45 && W.open[0][m] && !S.body(n.names[n.top[m]]))) { back = m; break; }
        }
        const height = top - ground;
        if (back < 0 || ground < -.15) continue;
        const cost = Math.abs(X - B[0]) * .65 + (lead.z - Z) * .2 + (W.open[0][back] ? 0 : 5);
        if (cost >= score) continue;
        // Prefer a straight ramp. Between two walls, build the same tiers
        // along the lane instead, then turn over the crest. The full run,
        // including the queue, must fit on this side of the wall.
        for (const dx of [0, -1, 1]) {
          const front = Z + (dx ? 2 * CELL : .63), dz = dx ? 0 : 1;
          // The dead already heaped at the wall stand in for the lowest tiers.
          const x = (j: number) => X + dx * j * step, z = (j: number) => front + dz * j * step;
          const under = [this.heap(x(0), z(0), ground)], need = height - under[0];
          const rows = need > .52 ? Math.ceil((need - .52) / rise) : 0;
          const price = cost + rows + (dx ? .75 : 0);
          if (price >= score) continue;
          if (rows * (rows + 1) / 2 + (piles.length ? 2 : 1) > available) continue;
          for (let j = 1; j < rows; j++) under.push(this.heap(x(j), z(j), ground));
          const at = (j: number, level: number): V3 => [x(j), ground + (under[j] ?? 0) + level * rise, z(j)];
          // In a pocket the supports can fit but there isn't another full
          // stride behind them. Queue beside the lowest step and turn onto it.
          const toe = n.cell(X, front);
          let approach = at(Math.max(rows, 1), 0);
          if (corner) {
            if (rows < 2) continue;
            const low = at(rows - 1, 0), turn = n.cell(low[0], low[2]);
            if (turn < 0 || this.regions[turn] !== region || !n.clear(turn, toe, 0)) continue;
            const side = (dx ? [1] : [-1, 1]).find(sign => {
              const c = n.cell(low[0] + sign * dz * step, low[2] + Math.abs(dx) * step);
              return this.regions[c] === region && n.clear(c, turn, 0);
            });
            if (!side) continue;
            approach = [low[0] + side * dz * step, ground, low[2] + Math.abs(dx) * step];
          }
          const foot = n.cell(approach[0], approach[2]);
          if (foot < 0 || toe < 0 || this.regions[foot] !== region || Math.abs(n.height[toe] - ground) > .2 ||
              n.blocked[0][toe] || !n.clear(foot, toe, 0)) continue;
          if (piles.some(p => Math.abs(p.approach[0] - approach[0]) < 3.5)) continue;
          const levels: Spot[] = [], ways = new Map<number, V3[]>();
          const add = (lane: number, tall: number, at: (j: number, level: number) => V3) => {
            for (let layer = 0; layer < tall; layer++) for (let j = 0; j < tall - layer; j++) {
              // never quite in line with the next, except where a lane between two walls leaves no room for it
              const p = at(j, layer), off = (k: number) => dx ? 0 : S.rand(c * 31 + k, lane * 97 + layer * 13 + j) - .5;
              levels.push(Object.assign([p[0] + .42 * off(1), p[1] + (layer ? .3 * off(2) : 0), p[2] + (j ? .3 * off(3) : 0)] as V3, { lane, out: j, layer, foot: at(j + layer, 0) }));
            }
          };
          add(0, rows, at);
          const up: V3[] = [approach];
          for (let j = 1; j <= rows; j++) up.push(at(rows - j, j));
          if (!rows) up.push(at(0, 0));
          ways.set(0, up);
          // The heap on both sides, lower the further out, wherever there is open ground for it.
          for (const side of dx ? [] : [-1, 1]) for (let i = 1; i <= LANES && i < rows; i++) {
            const lane = side * i, X1 = X + lane * LANE, here = (j: number, level: number): V3 => [X1, ground + level * rise, z(j)];
            let open = true;
            for (let j = 0; j <= rows - i && open; j++) { const g = n.cell(X1, z(j)); open = g >= 0 && this.regions[g] === region && Math.abs(n.height[g] - ground) < .2 && n.clear(g, foot, 0); }
            if (!open) break;
            add(lane, rows - i, here);
            const way = [here(rows - i, 0)];
            for (let j = 1; j <= rows - i; j++) way.push(here(rows - i - j, j));
            for (let k = i - 1; k; k--) way.push([X + side * k * LANE, ground + (rows - k) * rise, z(0)]);
            ways.set(lane, [...way, at(0, rows)]);
          }
          const via: V3[] = [...up];
          via.push([X, top + .08, Z + .28], [X, top + .08, n.z(back)], [X, n.height[back], n.z(back)]);
          score = price;
          best = { wall: c, height: n.height[c], approach, toe: [X, ground, front], levels, ways, base: [], last: S.tick, went: 0,
            link: { id: 'horde-' + c, via, a: foot, b: back, rate: 2.12, cost: 0 } };
          break;
        }
        if (best?.wall === c) break;
      }
    }
    return best;
  }

  // Split the front along x so columns don't cross on the way in. Budget
  // the actual number of supports for each wall and leave climbers spare.
  private muster() {
    const S = this.us.sim, n = S.nav;
    this.destination.clear();
    this.breach.clear();
    // The outer pile must not reserve the survivors who already landed
    // between walls. Count supports and climbers on reachable ground only.
    n.regions(this.regions, 0);
    const fronts = new Map<number, Person[]>();
    for (const u of this.us.list) {
      if (!live(u) || u.state === 'climb' || u.climb || u.z <= S.s.bell[2] + 2) continue;
      const c = n.cell(u.x, u.z);
      if (c < 0) continue;
      const free = this.regions[c] ? c : n.nearestFree(c, 0);
      // A capsule can squeeze between two posts even when the padded
      // walk grid has no cell there. Its nearest "exit" may be THROUGH
      // the post, so let it strike from where it is standing instead.
      if (!this.regions[c] && (!this.regions[free] || !n.clear(c, free, 0))) {
        const front = this.wallAt(c, -1);
        if (front && this.wallAt(c, 1)) {
          this.breach.set(u, { id: front.id, cell: c });
          continue;
        }
      }
      const region = this.regions[free];
      if (!region) continue;
      const group = fronts.get(region);
      if (group) group.push(u);
      else fronts.set(region, [u]);
    }
    for (const [region, group] of fronts) this.assign(region, group);
  }

  // Only a small, enclosed patch of walkable ground qualifies. A few
  // stragglers on the open field mustn't turn into free axemen.
  private pocket(region: number) {
    const cells: number[] = [];
    for (let c = 0; c < this.us.sim.nav.n; c++) {
      if (this.regions[c] !== region) continue;
      cells.push(c);
      if (cells.length * CELL * CELL > 16) return;
    }
    return cells;
  }

  // Aim at the accessible course of a stacked wall, not the top tile.
  private wallAt(cell: number, direction: number) {
    const S = this.us.sim, n = S.nav;
    const ray = new S.R.Ray({ x: n.x(cell), y: n.height[cell] + .8, z: n.z(cell) }, { x: 0, y: 0, z: direction });
    const hit = S.w.castRay(ray, .95, true, undefined, undefined, undefined, undefined, col => {
      const b = S.bodyOf(col);
      return !b || (b.kind !== 'unit' && b.kind !== 'trap' && b.kind !== 'ladder');
    });
    const b = hit && S.bodyOf(hit.collider);
    if (b && !b.gone && !b.frame && ['log', 'board', 'gate', 'stone'].includes(b.kind)) return b;
  }

  // Share an accessible weak point near the middle of the bellward wall.
  private press(cells: number[], group: Person[]) {
    const n = this.us.sim.nav;
    const center = cells.reduce((sum, c) => sum + n.x(c), 0) / cells.length;
    let best: { id: string; cell: number } | undefined, score = Infinity;
    for (const cell of cells) {
      if (this.regions[cell - n.w] === this.regions[cell]) continue;
      const b = this.wallAt(cell, -1);
      if (!b) continue;
      const d = n.z(cell) + Math.abs(n.x(cell) - center) + (b.kind === 'stone' ? 4 : 0) - b.wear * 3;
      if (d < score) { score = d; best = { id: b.id, cell }; }
    }
    if (best) for (const u of group) this.breach.set(u, best);
  }

  private assign(region: number, group: Person[]) {
    const S = this.us.sim;
    const piles = this.piles.filter(p => this.regions[p.link.a] === region);
    // One great heap before the next: half of what it still has room for is spoken for.
    const spare = group.length - piles.reduce((n, p) => n + missing(p) + 2 + Math.floor((p.levels.length - p.base.length - missing(p)) / 2), 0);
    const pocket = !piles.length && !this.us.war.reach(group[0]) ? this.pocket(region) : undefined;
    if (spare >= 3 && S.tick >= this.retry && piles.length < 4) {
      const lead = group.reduce((a, b) => a.z > b.z ? a : b);
      const p = this.find(lead, spare, region, piles) ??
        (pocket ? this.find(lead, spare, region, piles, true) : undefined);
      if (p) {
        p.confined = !!pocket;
        this.piles.push(p);
        piles.push(p);
        this.retry = S.tick + HZ;
      }
    }
    if (!piles.length) {
      if (pocket) this.press(pocket, group);
      return;
    }
    // If casualties leave too few bodies, finish the most advanced pile first.
    const needed = (p: Pile) => Math.max(3 - p.base.length, missing(p) + 1);
    const active = piles.sort((a, b) => missing(a) - missing(b));
    let left = group.length;
    for (let i = 0; i < active.length; i++) {
      const need = needed(active[i]);
      if (left < need && i) { active.length = i; break; }
      left -= need;
    }
    group.sort((a, b) => a.x - b.x);
    active.sort((a, b) => a.approach[0] - b.approach[0]);
    const extra = Math.max(0, left);
    for (const [index, p] of active.entries()) {
      const quota = needed(p) + Math.floor(extra / active.length) + (index < extra % active.length ? 1 : 0);
      let assigned = 0;
      for (const u of group) {
        if (this.destination.has(u) || u.z < p.toe[2] - .5) continue;
        this.destination.set(u, p);
        if (++assigned >= quota) break;
      }
    }
  }

  before() {
    const t = this.us.sim.tick;
    if (t % (HZ / 2) === 0) this.muster();
    for (let i = this.piles.length - 1; i >= 0; i--) this.advance(this.piles[i]);
  }

  private advance(p: Pile) {
    const us = this.us, S = us.sim, n = S.nav, t = S.tick;
    const { base, levels, link, approach } = p;
    const toe = n.cell(p.toe[0], p.toe[2]);
    const broken = Math.abs(n.height[p.wall] - p.height) > .25 || n.blocked[0][link.b] ||
      n.blocked[0][link.a] || Math.abs(n.height[toe] - approach[1]) > .2 || !n.clear(link.a, toe, 0);
    // If losses leave only the supports in a pocket, stop waiting for
    // reinforcements and give them a chance to work on the obstruction.
    if (broken || t - Math.max(p.last, p.went) > HZ * (p.confined ? 4 : 12)) {
      this.piles.splice(this.piles.indexOf(p), 1);
      for (const [u, target] of this.destination) if (target === p) this.destination.delete(u);
      this.retry = t + 120;
      for (const u of base) { this.rising.delete(u); if (live(u)) us.topple(u, 'The pile gave way', null); }
      for (const u of this.climbers(p)) us.topple(u, 'Lost footing on the pile', null);
      return;
    }
    for (let i = base.length - 1; i >= 0; i--) { const u = base[i]; if (u && (!live(u) || u.hold > 3 || Math.hypot(u.vx, u.vz) > (this.rising.has(u) ? 2.8 : 4.5))) this.slide(p, i); }
    for (const u of this.climbers(p)) if (us.feet(u) > approach[1] + .8 && S.rand(t, u.i + 4177) < .0008) this.slip(p, u);
    const feet = [...p.ways.values()].map(w => w[0]);
    const local = us.list.filter(u => live(u) && this.destination.get(u) === p && u.state !== 'climb' && !u.climb && u.hold <= 0 &&
      u.z >= p.toe[2] - .5 && feet.some(q => near(u, q) < 2.15) && Math.abs(us.feet(u) - approach[1]) < .4 &&
      n.clear(n.cell(u.x, u.z), link.a, 0));
    const lacks = missing(p);
    // The thicker the press, the faster it grows. The core comes first, and the sides have whoever that and the climb can spare.
    if (base.length < levels.length && local.length >= (!base.length ? 3 : lacks ? 2 : 4) && (!base.length || t - p.last >= Math.max(5, 21 - local.length))) {
      const laid = (lane: number, out: number, layer: number) => levels.some((s, i) => i < base.length && s.lane === lane && s.out === out && s.layer === layer && this.settled(p, i));
      let next = -1, least = Infinity;
      for (let i = base.length; i < levels.length; i++) {
        const { lane, out, layer } = levels[i], side = Math.abs(lane), rank = (side && 1e4) + layer * 100 + side * 10 + out;
        if (rank >= least || side && lacks && local.length < lacks + 3 || layer && !(laid(lane, out, layer - 1) && laid(lane, out + 1, layer - 1))) continue;
        next = i; least = rank;
      }
      if (next >= 0) {
        const target = levels[next];
        const u = local.reduce((a, b) => near(a, target) < near(b, target) ? a : b);
        [levels[base.length], levels[next]] = [target, levels[base.length]];
        base.push(u); p.last = t; local.splice(local.indexOf(u), 1);
        u.mem.job = ''; u.path = []; u.goal = null; u.face = null;
        us.note(u, 'climb', 'Bracing the pile against the wall');
      }
    }
    if (missing(p) || t - Math.max(p.went, base.length <= lacks ? p.last : 0) <= Math.max(9, 36 - 1.4 * local.length)) return;
    const ways = [...p.ways].filter(([lane]) => levels.every((s, i) => s.lane !== lane || i < base.length && this.settled(p, i)));
    if (!ways.some(([lane]) => !lane)) return;
    let best: { u: Person; way: V3[] } | undefined, least = 1.05;
    for (const u of local) for (const [, way] of ways) { const d = near(u, way[0]); if (d < least) { least = d; best = { u, way }; } }
    if (best) return this.send(p, best.u, best.way);
    // Nobody is left on the ground: the sides of the mound go over it themselves, the highest first.
    if (t - Math.max(p.went, p.last) < (local.length ? 120 : 45)) return;
    let top = -1; for (let i = 0; i < base.length; i++) if (levels[i].lane && this.settled(p, i) && (top < 0 || levels[i].layer > levels[top].layer)) top = i;
    if (top < 0) return;
    const [s] = levels.splice(top, 1), [u] = base.splice(top, 1); levels.push(s); this.rising.delete(u);
    const way: V3[] = [[s[0], s[1], s[2]]]; for (let k = s.out - 1; k >= 0; k--) way.push([s[0], s[1] + (s.out - k) * rise, s[2] - (s.out - k) * step]);
    this.send(p, u, [...way, p.ways.get(0)!.at(-1)!]);
  }
  private climbers(p: Pile) { return this.us.list.filter(u => u.climb?.link.id === p.link.id); }
  /** Off up the mound, each a little to the side of the last and at a pace of its own, and over the wall. */
  private send(p: Pile, u: Person, way: V3[]) {
    const us = this.us, S = us.sim, n = S.nav, t = S.tick, end = p.link.via.slice(-3).map(q => [...q] as V3), side = p.ways.size > 1 ? (S.rand(t, u.i + 71) - .5) * .9 : 0;
    const clear = (z: number, y: number) => { const c = n.cell(end[0][0] + side, z); return c >= 0 && Math.abs(n.height[c] - y) < .15; };
    const last = end[2], over = side && clear(n.z(p.wall), p.height) && clear(last[2], last[1]) && !n.blocked[0][n.cell(last[0] + side, last[2])] ? side : 0;
    for (const q of end) q[0] += over;
    const link: NavLink = { ...p.link, via: [...way, ...end], rate: p.link.rate * (.85 + .4 * S.rand(t, u.i + 72)) };
    u.climb = { link, d: 0, x: u.x, z: u.z }; u.mem.was = 'seek';
    u.mem.job = ''; u.goal = null; u.path = []; u.face = null;
    p.went = t;
    us.note(u, 'climb', 'Scrambling over the backs of the horde');
    S.emit('climb', u.id, 'A zombie climbed the pile', us.at(u), { other: n.names[n.top[p.wall]] });
  }
  /** Down the slope and away from the wall. */
  private tumble(u: Person, why: string) {
    const S = this.us.sim; this.us.topple(u, why, null);
    u.b.rb.setLinvel({ x: (S.rand(S.tick, u.i + 73) - .5) * 1.6, y: .5, z: 1 + S.rand(S.tick, u.i + 74) }, true);
  }
  /** One loses its hold, and may take whoever is right below along. */
  private slip(p: Pile, u: Person) {
    const S = this.us.sim, below = this.climbers(p).filter(o => o !== u && Math.hypot(o.x - u.x, o.z - u.z) < 1 && o.y < u.y && u.y - o.y < 1.7 && S.rand(S.tick, o.i + 75) < .5);
    for (const o of [u, ...below]) this.tumble(o, 'Slipped on the pile');
  }
  /** The body in place i is gone: what lay on it comes down, and whoever climbs above it. */
  private slide(p: Pile, i: number) {
    const { base, levels } = p, s = levels[i], falls: Person[] = [];
    const out = (k: number) => { const [u] = base.splice(k, 1); levels.push(...levels.splice(k, 1)); this.rising.delete(u); return u; };
    const u = out(i); if (live(u)) falls.push(u);
    for (let k = base.length - 1; k >= 0; k--) {
      const o = levels[k], up = o.layer - s.layer;
      if (up > 0 && (o.lane === s.lane ? o.out <= s.out && o.out >= s.out - up : !s.lane && Math.abs(o.lane) === 1 && o.out <= s.out)) { const q = out(k); if (live(q)) falls.push(q); }
    }
    for (const o of this.climbers(p)) if (this.us.feet(o) > s[1] + (s.layer ? -.6 : .25) && Math.abs(o.x - s[0]) < (s.lane ? .5 : 1)) falls.push(o);
    for (const o of falls) this.tumble(o, o.climb ? 'Lost footing on the pile' : 'The pile gave way');
  }
  /** Where the middle of its body goes in place i. */
  private middle(u: Person, s: Spot): V3 { return [s[0], s[1] + u.r + .02 + u.hh * Math.cos(lies(u, 0, s).pitch), s[2]]; }
  private settled(p: Pile, i: number) { const u = p.base[i]; return dist(this.us.at(u), this.middle(u, p.levels[i])) < .25; }

  /** How high the settled dead lie above the ground at x, z. */
  private heap(x: number, z: number, ground: number) {
    let top = ground;
    for (const u of this.us.corpses) {
      if (u.b.gone) continue;
      // Nearest point of the body's axis: rotate the capsule's up by its quaternion.
      const q = u.b.rb.rotation(), ax = 2 * (q.x * q.y - q.w * q.z), ay = 1 - 2 * (q.x * q.x + q.z * q.z), az = 2 * (q.y * q.z + q.w * q.x);
      const a2 = ax * ax + az * az, dx = x - u.x, dz = z - u.z;
      const s = a2 > 1e-4 ? Math.max(-1, Math.min(1, (dx * ax + dz * az) / (u.hh * a2))) : 0;
      if (Math.hypot(dx - s * u.hh * ax, dz - s * u.hh * az) < u.r + .2) top = Math.max(top, u.y + s * u.hh * ay + u.r);
    }
    return top - ground;
  }
  owns(link: NavLink) { return this.piles.some(p => p.link.id === link.id); }
  brace(u: Person) {
    const p = this.piles.find(p => p.base.includes(u));
    if (!p) return false;
    const i = p.base.indexOf(u);
    const s = p.levels[i], goal = this.middle(u, s), rb = u.b.rb, here = this.us.at(u);
    // Walk to the foot like anyone else. From there it goes up over the backs of the others, and only the last step
    // lifts and crouches, or the body glides through the crowd already bent over.
    const gx = s.foot[0] - u.x, gz = s.foot[2] - u.z, far = Math.hypot(gx, gz);
    if (!this.rising.has(u)) {
      if (far <= WALK_IN) this.rising.add(u);
      else {
        const v = Math.min(this.us.sim.T.raiderSpeed * u.pace, far * HZ / 4), lv = rb.linvel();
        rb.setLinvel({ x: gx / far * v, y: lv.y, z: gz / far * v }, true);
        u.yaw = Math.atan2(gx, gz);
        rb.setRotation(qo(yawQ(u.yaw)), true);
        u.pose = ANIM.move;
        return true;
      }
    }
    const left = dist(goal, here), f = Math.min(1, 2.85 / HZ / Math.max(.001, left)), lie = lies(u, this.us.sim.tick, s), k = Math.max(0, 1 - left / .6);
    rb.setTranslation({ x: u.x + (goal[0] - u.x) * f, y: u.y + (goal[1] - here[1]) * f, z: u.z + (goal[2] - u.z) * f }, true);
    rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
    // settles into it as it arrives
    const turn = Math.atan2(Math.sin(lie.yaw - u.yaw), Math.cos(lie.yaw - u.yaw)); u.yaw += turn * .15;
    rb.setRotation(qo(tipped(u.yaw, .35 * (1 - k) + lie.pitch * k)), true);
    if (left > .5) { u.pose = ANIM.climb; u.poseT = (this.us.sim.tick / 40 + own(u, 7)) % 1; }
    // never past .8 of it: that is somebody held in claws
    else { u.pose = ANIM.cower; u.poseT = .75 * own(u, 211); }
    return true;
  }
  batter(u: Person) {
    const target = this.breach.get(u), n = this.us.sim.nav;
    if (!target) return false;
    const b = this.us.sim.body(target.id);
    if (!b || b.gone || (!n.blocked[0][target.cell] && this.us.war.reach(u))) return false;
    u.mem.job = 'batter'; u.mem.piece = target.id;
    this.us.go(u, n.blocked[0][target.cell] ? null : { x: n.x(target.cell), z: n.z(target.cell), r: .2, why: `Pushing against ${label(target.id)}` }, { fear: 0 });
    return true;
  }

  gather(u: Person) {
    const p = this.destination.get(u);
    if (!p || u.z < p.toe[2] - .5 || Math.abs(u.x - p.approach[0]) > 7 && this.us.war.reach(u)) return false;
    // They press on the whole width of the mound, each at the foot of one of the ways up.
    const feet = [...p.ways.values()], [x, , z] = feet[u.i % feet.length][0];
    u.face = null; u.mem.job = 'gather';
    this.us.go(u, { x, z, r: .2, why: 'Gathering at the wall' }, { fear: 0 });
    this.us.note(u, 'muster', 'Gathering at the wall');
    return true;
  }
}
