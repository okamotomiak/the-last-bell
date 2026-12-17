// A pile is made of live raiders. Its route belongs only to those at its
// foot, so neither defenders nor distant zombies can use it as a ladder.
import type { V3 } from './model.ts';
import type { NavLink } from './nav.ts';
import { CELL } from './nav.ts';
import { ANIM, HZ } from './tune.ts';
import { dist, qo, yawQ } from './math.ts';
import type { Person, Units } from './units.ts';

interface Pile {
  wall: number; height: number; approach: V3; levels: V3[];
  link: NavLink; base: Person[]; last: number;
}
const live = (u: Person) => u.type === 'zombie' && !u.b.gone && u.hp > 0 &&
  u.state !== 'fallen' && u.state !== 'recovering' && u.state !== 'retreat' && u.state !== 'capture';
const near = (u: Person, p: V3) => Math.hypot(u.x - p[0], u.z - p[2]);
const rise = 1.03, step = .72;

export class Horde {
  private us: Units;
  private pile?: Pile;
  private retry = 0;
  constructor(us: Units) { this.us = us; }

  // Both yards admit the wave from the north (+z). Scan the actual walk
  // grid toward the bell, including the depth and far side of the wall.
  private find(lead: Person): Pile | undefined {
    const S = this.us.sim, n = S.nav, W = this.us.war, B = S.s.bell;
    const comp = W.ground(lead.x, lead.z);
    if (!comp) return;
    let best: Pile | undefined, score = Infinity;
    for (let i = -20; i <= 20; i++) {
      const x = B[0] + i * CELL;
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
        const rows = Math.max(1, Math.ceil((height - .52) / rise));
        const front = Z + .63, start = front + step * rows, foot = n.cell(X, start);
        if (foot < 0 || W.comp[foot] !== comp || n.blocked[0][foot]) continue;
        const cost = Math.abs(X - B[0]) * 1.75 + rows + (lead.z - Z) * .2 + (W.open[0][back] ? 0 : 5);
        if (cost >= score) break;
        const levels: V3[] = [];
        for (let layer = 0; layer < rows; layer++) for (let j = 0; j < rows - layer; j++)
          levels.push([X, ground + layer * rise, front + j * step]);
        if (levels.some(p => {
          const m = n.cell(p[0], p[2]);
          return m < 0 || n.blocked[0][m] || Math.abs(n.height[m] - ground) > .2;
        })) continue;
        const approach: V3 = [X, ground, start], via: V3[] = [approach];
        for (let j = 1; j <= rows; j++) via.push([X, ground + j * rise, start - j * step]);
        via.push([X, top + .08, Z + .28], [X, top + .08, n.z(back)], [X, n.height[back], n.z(back)]);
        score = cost;
        best = { wall: c, height: n.height[c], approach, levels, base: [], last: S.tick,
          link: { id: 'horde-' + c, via, a: foot, b: back, rate: 2.12, cost: 0 } };
        break;
      }
    }
    return best;
  }

  before() {
    const us = this.us, S = us.sim, n = S.nav, t = S.tick;
    let p = this.pile;
    if (!p) {
      if (t < this.retry) return;
      this.retry = t + 60;
      const group = us.list.filter(u => live(u) && u.z > S.s.bell[2] + 2);
      if (group.length < 3) return;
      const lead = group.reduce((a, b) => Math.abs(a.x) < Math.abs(b.x) ? a : b);
      p = this.pile = this.find(lead);
      if (!p) return;
    }
    const { base, levels, link, approach } = p;
    const broken = Math.abs(n.height[p.wall] - p.height) > .25 || n.blocked[0][link.b] ||
      base.some(u => !live(u) || u.hold > 3 || Math.hypot(u.vx, u.vz) > 2.8);
    if (broken || t - p.last > HZ * 12) {
      this.pile = undefined;
      this.retry = t + 120;
      for (const u of base) if (live(u)) us.topple(u, 'The pile gave way', null);
      for (const u of us.list) if (u.climb?.link === link) us.topple(u, 'Lost footing on the pile', null);
      return;
    }
    const local = us.list.filter(u => live(u) && !base.includes(u) && !u.climb && u.hold <= 0 &&
      u.z >= approach[2] - .9 && near(u, approach) < 2.15 && Math.abs(us.feet(u) - approach[1]) < .4 &&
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

  owns(link: NavLink) { return this.pile?.link === link; }
  brace(u: Person) {
    const p = this.pile;
    if (!p) return false;
    const i = p.base.indexOf(u);
    if (i < 0) return false;
    const goal = p.levels[i], here = this.us.at(u);
    here[1] -= u.hh + u.r + .02;
    const f = Math.min(1, 2.85 / HZ / Math.max(.001, dist(goal, here)));
    const rb = u.b.rb;
    rb.setTranslation({ x: u.x + (goal[0] - u.x) * f, y: u.y + (goal[1] - here[1]) * f, z: u.z + (goal[2] - u.z) * f }, true);
    rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
    u.yaw = Math.PI;
    rb.setRotation(qo(yawQ(u.yaw)), true);
    u.pose = ANIM.cower;
    return true;
  }
  gather(u: Person) {
    const p = this.pile;
    if (!p || u.z < p.approach[2] - .9 || Math.abs(u.x - p.approach[0]) > 7 && this.us.war.reach(u)) return false;
    const [x, , z] = p.approach;
    u.face = null; u.mem.job = 'gather';
    this.us.go(u, { x, z, r: .2, why: 'Gathering at the wall' }, { fear: 0 });
    this.us.note(u, 'muster', 'Gathering at the wall');
    return true;
  }
}
