// Short, straight squeezes on the way to the bell. Keep these out of the
// walking graph: the ground and the top of the beam can share a cell.
import { tipped } from './horde.ts';
import { qo } from './math.ts';
import { CELL, type Nav } from './nav.ts';
import type { War } from './raiders.ts';
import { ANIM, HZ } from './tune.ts';
import type { Person, Units } from './units.ts';

export interface Passage { a: number; b: number }
export interface Crawl { b: number; start: number; remaining: number; moved: number; rise?: number }
export const KNEEL = Math.round(.48 * HZ);
const infantry = new Set(['footman', 'crew', 'axeman', 'orc', 'captain', 'mason', 'guard', 'bowman', 'orcbow', 'archer', 'longbow', 'sapper', 'ladder', 'imp', 'hellsmith']);

export function findPassages(n: Nav, size: number, open: Uint8Array) {
  const gaps = n.gaps[size], paths: Passage[] = [];
  const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const c of gaps) {
    const floor = n.base[c];
    const clear = (i: number) => i >= 0 && !n.blocked[size][i] && n.height[i] === floor && n.base[i] === floor && !gaps.has(i) && !n.shun?.[i];
    for (const [dx, dz] of directions) {
      const at = (j: number) => n.cell(n.x(c) + j * CELL * dx, n.z(c) + j * CELL * dz);
      // Leave room on either side for a whole body to tip down and up.
      const standingRoom = (start: number) => {
        for (let i = start; i < start + 4; i++) if (!clear(at(i))) return false;
        return true;
      };
      if (!standingRoom(-4)) continue;
      const a = at(-4);
      if (open[a]) continue;
      let j = 0;
      while (j < 16 && gaps.has(at(j)) && n.base[at(j)] === floor && !n.shun?.[at(j)]) j++;
      if (j && standingRoom(j) && open[at(j + 3)]) {
        paths.push({ a, b: at(j + 3) });
      }
    }
  }
  return paths;
}

export function choosePassage(W: War, size: number, x: number, z: number, here: number, last?: number) {
  const n = W.sim.nav;
  let best: Passage | undefined, score = Infinity;
  for (const path of W.passages[size] ?? []) {
    const { a } = path;
    if (W.ground(n.x(a), n.z(a)) !== here) continue;
    const d = Math.hypot(x - n.x(a), z - n.z(a));
    const cost = d + n.danger[a] + n.crowd[a] - (last === a ? 1 : 0);
    if (cost < score) { best = path; score = cost; }
  }
  return best;
}

export function tryCrawl(us: Units, W: War, u: Person) {
  const last = u.mem.job === 'under' ? Number(u.mem.entrance) : undefined;
  if ((!W.passages[u.size]?.length && last === undefined) || !infantry.has(u.type) || u.act || u.seat || us.ladders.of(u)) return false;
  const n = us.sim.nav, t = us.sim.tick;
  const best = choosePassage(W, u.size, u.x, u.z, W.at(u), last);
  if (!best) {
    // A swinging beam may lose clearance for a few surveys. Stay put
    // briefly, but never start a crawl on an out-of-date passage.
    if (last === undefined) return false;
    u.mem.gapLost ??= t;
    if (t - Number(u.mem.gapLost) >= .8 * HZ) return false;
    W.job(u, 'under', 'seek', 'Waiting for the opening to clear');
    us.root(u, 6);
    return true;
  }
  const { a, b } = best, x = n.x(a), z = n.z(a);
  u.mem.gapLost = null;
  u.mem.entrance = a;
  u.face = null;
  const d = Math.hypot(u.x - x, u.z - z);
  // Leave space for the previous crawler to tip down and move through.
  // Hold for the whole decision interval, including the last step in.
  const occupied = (o: Person) => {
    if (!o.crawl) return false;
    const length = u.r + o.r + u.hh + o.hh;
    const across = n.x(b) === x ? Math.abs(o.x - x) : Math.abs(o.z - z);
    // Parallel crawlers need shoulder clearance, not a full body length.
    const separation = Math.hypot(o.x - u.x, o.z - u.z);
    const parallel = n.x(b) === x ? n.z(o.crawl.b) === n.z(b) : n.x(o.crawl.b) === n.x(b);
    if (parallel && across > u.r + o.r + .15) return separation < u.r + o.r + .2;
    return Math.min(Math.hypot(o.x - x, o.z - z), separation) < length;
  };
  if (d < 1.5 && (u.hold || us.list.some(occupied))) {
    W.job(u, 'under', 'seek', 'Waiting to crawl through');
    u.face = [n.x(b), u.y, n.z(b)];
    us.root(u, 6);
    return true;
  }
  if (d > .32 || Math.abs(us.feet(u) - n.base[a]) > .12) {
    const why = 'Heading for a low opening';
    W.job(u, 'under', 'seek', why);
    us.go(u, { x, z, r: .12, why }, { links: false, shun: true });
    return true;
  }
  us.go(u, null);
  u.path = [];
  u.yaw = Math.atan2(n.x(b) - u.x, n.z(b) - u.z);
  u.crawl = { b, start: us.sim.tick, remaining: Infinity, moved: us.sim.tick };
  W.job(u, 'under', 'seek', 'Crawling under the obstacle');
  return true;
}

/** Tilt the actual capsule around its lowest point. The ground, other
 * bodies, traps and falling timbers still collide with it throughout. */
export function crawlStep(us: Units, u: Person) {
  const S = us.sim, n = S.nav, c = u.crawl!, rb = u.b.rb, p = rb.translation();
  const dx = n.x(c.b) - p.x, dz = n.z(c.b) - p.z, d = Math.hypot(dx, dz);
  const age = S.tick - c.start, floor = n.base[c.b], ground = us.sole(u);
  // A snare or a wounded leg can make a legitimate crossing take much longer.
  // Use the normal fallen recovery if the way closes and progress stops.
  if (u.hold || d < c.remaining - .08) {
    c.remaining = d;
    c.moved = S.tick;
  }
  if (S.tick - c.moved > 4 * HZ || ground < floor - .25) {
    return us.topple(u, 'Stuck under an obstacle', null);
  }
  if (c.rise === undefined && d < .12 && us.roomToRise(u, p.x, floor, p.z)) c.rise = S.tick;
  const phase = c.rise === undefined ? Math.min(1, age / KNEEL) : Math.max(0, 1 - (S.tick - c.rise) / KNEEL);
  const low = phase * phase * (3 - 2 * phase), pitch = low * Math.PI / 2;
  rb.setRotation(qo(tipped(u.yaw, pitch)), true);
  if (phase < 1) rb.setTranslation({ x: p.x, y: ground + u.r + u.hh * Math.cos(pitch), z: p.z }, true);
  const speed = phase === 1 && c.rise === undefined && !u.hold && d > .03 ? .92 * u.limp * u.slow / d : 0;
  rb.setLinvel({ x: dx * speed, y: rb.linvel().y, z: dz * speed }, true);
  if (u.hold) u.hold--;
  u.slow = 1;
  u.air = 0;
  u.pose = ANIM.crawl;
  u.poseT = low * .99;
  if (c.rise !== undefined && !phase) {
    u.crawl = undefined;
    u.mem.job = '';
    u.pose = ANIM.move;
    u.next = S.tick;
    u.plannedAt = -1;
    us.note(u, 'seek', 'Through the low opening');
  }
}
