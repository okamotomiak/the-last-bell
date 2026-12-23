// A pile is made of live raiders. Its route belongs only to those at its
// foot, so neither defenders nor distant zombies can use it as a ladder.
import { label, type V3 } from './model.ts';
import type { NavLink } from './nav.ts';
import { CELL } from './nav.ts';
import { ANIM, HZ } from './tune.ts';
import { dist, qo, yawQ } from './math.ts';
import type { Person, Units } from './units.ts';

interface Pile {
  wall: number; height: number; approach: V3; toe: V3; levels: V3[];
  link: NavLink; base: Person[]; last: number; confined?: boolean;
}
const live = (u: Person) => u.side === 'raid' && u.type === 'zombie' && !u.b.gone && u.hp > 0 &&
  u.state !== 'fallen' && u.state !== 'recovering' && u.state !== 'retreat' && u.state !== 'capture';
const near = (u: Person, p: V3) => Math.hypot(u.x - p[0], u.z - p[2]);
const rise = 1.03, step = .72, WALK_IN = .45;

export class Horde {
  /** Zombies are heaping up at this spot. */
  near(x: number, z: number) { return this.piles.some(p => Math.hypot(p.toe[0] - x, p.toe[2] - z) < 2 || Math.hypot(p.approach[0] - x, p.approach[2] - z) < 2); }
  private us: Units;
  private piles: Pile[] = [];
  private destination = new Map<Person, Pile>();
  private breach = new Map<Person, { id: string; cell: number }>();
  private retry = 0;
  private regions: Int32Array;
  constructor(us: Units) {
    this.us = us;
    this.regions = new Int32Array(us.sim.nav.n * 2);
  }

  // Both yards admit the wave from the north (+z). Scan the actual walk
  // grid toward the bell, including the depth and far side of the wall.
  private find(lead: Person, available: number, region: number, piles: Pile[], corner = false): Pile | undefined {
    const S = this.us.sim, n = S.nav, W = this.us.war, B = S.s.bell;
    let best: Pile | undefined, score = Infinity;
    for (let x = S.s.build.x0; x <= S.s.build.x1; x += CELL) {
      // Separate the queues far enough for defenders to attack each base.
      if (piles.some(p => Math.abs(n.x(p.wall) - (x + CELL / 2)) < 3.5)) continue;
      for (let z = Math.min(lead.z + .5, S.s.build.z1 + 2); z > B[2] + .5; z -= CELL) {
        const a = n.cell(x, z), c = n.cell(x, z - CELL);
        if (a < 0 || c < 0 || n.top[c] < 0 || n.height[c] - n.height[a] < .65) continue;
        const id = n.names[n.top[c]], wall = S.body(id);
        if (!wall || wall.frame || !['log', 'gate', 'board', 'stone'].includes(wall.kind)) continue;
        const X = n.x(c), Z = n.z(c), ground = n.height[a];
        let top = n.height[c], back = -1;
        for (let j = 1; j <= 14; j++) {
          const m = n.cell(X, Z - CELL * j);
          if (m < 0) break;
          top = Math.max(top, n.height[m]);
          if (!n.blocked[0][m] && Math.abs(n.height[m] - ground) < .45) { back = m; break; }
        }
        const height = top - ground;
        if (back < 0 || height > 4.35 || ground < -.15) continue;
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
          const levels: V3[] = [];
          for (let layer = 0; layer < rows; layer++) for (let j = 0; j < rows - layer; j++)
            levels.push(at(j, layer));
          const via: V3[] = [approach];
          for (let j = 1; j <= rows; j++) via.push(at(rows - j, j));
          if (!rows) via.push(at(0, 0));
          via.push([X, top + .08, Z + .28], [X, top + .08, n.z(back)], [X, n.height[back], n.z(back)]);
          score = price;
          best = { wall: c, height: n.height[c], approach, toe: [X, ground, front], levels, base: [], last: S.tick,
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
    const missing = (p: Pile) => p.levels.length - p.base.length;
    const spare = group.length - piles.reduce((n, p) => n + missing(p) + 2, 0);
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
      n.blocked[0][link.a] || Math.abs(n.height[toe] - approach[1]) > .2 || !n.clear(link.a, toe, 0) ||
      base.some(u => !live(u) || u.hold > 3 || Math.hypot(u.vx, u.vz) > 2.8);
    // If losses leave only the supports in a pocket, stop waiting for
    // reinforcements and give them a chance to work on the obstruction.
    if (broken || t - p.last > HZ * (p.confined ? 4 : 12)) {
      this.piles.splice(this.piles.indexOf(p), 1);
      for (const [u, target] of this.destination) if (target === p) this.destination.delete(u);
      this.retry = t + 120;
      for (const u of base) if (live(u)) us.topple(u, 'The pile gave way', null);
      for (const u of us.list) if (u.climb?.link === link) us.topple(u, 'Lost footing on the pile', null);
      return;
    }
    const local = us.list.filter(u => live(u) && this.destination.get(u) === p && u.state !== 'climb' && !u.climb && u.hold <= 0 &&
      u.z >= p.toe[2] - .5 && near(u, approach) < 2.15 && Math.abs(us.feet(u) - approach[1]) < .4 &&
      n.clear(n.cell(u.x, u.z), link.a, 0));
    if (base.length < levels.length) {
      if (local.length < (base.length ? 2 : 3) || (base.length && t - p.last < 19)) return;
      // An upper tier needs the lower one in place first.
      if (base.some((u, i) => near(u, levels[i]) > .35 || Math.abs(us.feet(u) - levels[i][1]) > .32)) return;
      const target = levels[base.length];
      const u = local.reduce((a, b) => near(a, target) < near(b, target) ? a : b);
      base.push(u); p.last = t;
      u.mem.job = ''; u.path = []; u.goal = null; u.face = null;
      us.note(u, 'climb', 'Bracing the pile against the wall');
      return;
    }
    if (local.length && t - p.last > 35) {
      const u = local.reduce((a, b) => near(a, approach) < near(b, approach) ? a : b);
      if (near(u, approach) > 1.05 || base.some((o, i) => near(o, levels[i]) > .22 ||
          Math.abs(us.feet(o) - levels[i][1]) > .22)) return;
      u.climb = { link, d: 0, x: u.x, z: u.z }; u.mem.was = 'seek';
      u.mem.job = ''; u.goal = null; u.path = []; u.face = null;
      p.last = t;
      us.note(u, 'climb', 'Scrambling over the backs of the horde');
      S.emit('climb', u.id, 'A zombie climbed the pile', us.at(u), { other: n.names[n.top[p.wall]] });
    }
  }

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
  owns(link: NavLink) { return this.piles.some(p => p.link === link); }
  brace(u: Person) {
    const p = this.piles.find(p => p.base.includes(u));
    if (!p) return false;
    const i = p.base.indexOf(u);
    const goal = p.levels[i], here = this.us.at(u);
    here[1] -= u.hh + u.r + .02;
    // Walk to the spot like anyone else. Only the last step lifts and
    // crouches, or the support glides through the crowd already bent over.
    const gx = goal[0] - u.x, gz = goal[2] - u.z, far = Math.hypot(gx, gz);
    if (far > WALK_IN) {
      const v = Math.min(this.us.sim.T.raiderSpeed * u.pace, far * HZ / 4), lv = u.b.rb.linvel();
      u.b.rb.setLinvel({ x: gx / far * v, y: lv.y, z: gz / far * v }, true);
      u.yaw = Math.atan2(gx, gz);
      u.b.rb.setRotation(qo(yawQ(u.yaw)), true);
      u.pose = ANIM.move;
      return true;
    }
    const f = Math.min(1, 2.85 / HZ / Math.max(.001, dist(goal, here)));
    const rb = u.b.rb;
    rb.setTranslation({ x: u.x + (goal[0] - u.x) * f, y: u.y + (goal[1] - here[1]) * f, z: u.z + (goal[2] - u.z) * f }, true);
    rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
    u.yaw = Math.PI;
    rb.setRotation(qo(yawQ(u.yaw)), true);
    u.pose = ANIM.cower;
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
    const [x, , z] = p.approach;
    u.face = null; u.mem.job = 'gather';
    this.us.go(u, { x, z, r: .2, why: 'Gathering at the wall' }, { fear: 0 });
    this.us.note(u, 'muster', 'Gathering at the wall');
    return true;
  }
}
