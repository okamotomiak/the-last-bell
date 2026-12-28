// Traps the defender lays before a siege.
import { RACK, trapCapacity, trapDepletion, rackSupport, surfaceAt, type Kind, SPEC, isTrap, label, pieceQ, type Piece, type Q4, type V3 } from './model.ts';
import { ZUP, add, arr, clamp, dot, len, qmul, rot, v } from './math.ts';
import { isWooden, type Body, type Simulation } from './sim.ts';
import { ANIM, HZ } from './tune.ts';
import { able, crushing, type Person } from './units.ts';
import { LEAST, touch, vast } from './golem.ts';
import { SandBeds } from './sand.ts';

export interface OilSpill {
  cask: string;
  point: V3;
  remaining: number;
  seen: boolean;
}

interface Task { tried: Set<Person>; u: Person; latch: V3; pull: number; deadline: number }
interface Trap {
  task?: Task;
  b: Body; q: Q4; front: V3; ground: number; seen: boolean; until: number;
  crossed: Set<number>;
  /** Oil: when each raider was last in it. Nobody is tried twice on one way across. */
  wet: Map<Person, number>;
}

/** How likely unlit oil is to take a raider's feet, once each time he crosses a pool. Low on purpose: oil is there to be lit, caltrops are there to slow people. */
export const SLIP = 0.33;

export class Traps {
  sim: Simulation;
  private traps = new Map<string, Trap>();
  /** Logs off a rack still rolling. They pass through people and bowl them over by hand (roll), so a crowd cannot stop them. */
  private logs: { body: Body; hit: Set<Person>; operator?: Person }[] = [];
  private falling = new Map<Body, number>();
  private scorch = new Map<Person, number>();
  /** Raiders who have already hurt a foot on caltrops. */
  private pricked = new WeakSet<Person>();
  private previous = new Map<Person, V3>();
  private lines = 0;
  readonly sand: SandBeds;
  private operators = new Map<Person, Trap>();

  constructor(sim: Simulation) {
    this.sim = sim; this.sand = new SandBeds(sim);
    for (const p of sim.bp.pieces) if (!p.inactive && isTrap(p.kind)) this.lay(p);
  }
  lay(p: Piece) {
      const sim = this.sim, d = SPEC[p.kind].size, q = pieceQ(p), shape = sim.R.ColliderDesc.cuboid(d[0] / 2, d[1] / 2, d[2] / 2).setSensor(true);
      const handle = add([p.x, p.y, p.z], rot(q, [0, 0, -RACK.cord]));
      const floor = p.mounted ? surfaceAt(handle[0], handle[2], sim.bp.pieces, sim.s.terrain) : 0;
      const cord = p.mounted ? Math.max(0.16, p.y - floor - 0.95) : undefined;
      const b = sim.make(p.id, null, 'trap', d, [p.x, p.y, p.z], q, false, { type: p.kind, side: 'home', mode: 'kinematic', shape, cord });
      // Nobody trips over sand, and nobody walks round it.
      if (p.kind === 'sand') { b.wear = trapDepletion(p) / 2; this.sand.lay(b, rot(q, [0, 0, 1])); return; }
      if (p.kind === 'moat') { b.wear = trapDepletion(p) / 2; sim.moats.lay(b); return; }
      if (sim.s.id === 'survival') b.aux = trapDepletion(p);
      if (p.kind === 'logroll' && !p.mounted) this.lines++;
      this.traps.set(p.id, { b, q, front: rot(q, [0, 0, 1]), ground: p.y - d[1] / 2, seen: b.aux > 0, until: 0, crossed: new Set(), wet: new Map() });
  }
  /** Contents aren't buildable pieces. Keep only an unspent slick and its
   * remaining burn time across a Long Siege save, never another full cask. */
  spills(): OilSpill[] {
    const spills: OilSpill[] = [];
    for (const { b, until, seen } of this.traps.values()) {
      if (b.type !== 'oil' || b.gone || b.aux || !b.id.startsWith('slick-')) continue;
      if (until && (until <= this.sim.tick || !b.fire)) continue;
      spills.push({
        cask: b.id.slice(6), point: [...b.home], seen,
        remaining: until ? until - this.sim.tick : 0,
      });
    }
    return spills;
  }
  restoreSpill(cask: Piece, spill: OilSpill) {
    const [x,y,z] = spill.point, id = 'slick-' + cask.id;
    if (this.traps.has(id)) return;
    this.lay({id, kind:'oil', x, y, z, yaw:cask.yaw});
    const t = this.traps.get(id)!;
    t.seen = spill.seen;
    if (spill.remaining > 0) {
      t.until = this.sim.tick + spill.remaining;
      t.b.fire = 1;
    }
  }
  lift(id: string) {
    this.sand.lift(id); this.sim.moats.lift(id);
    const t = this.traps.get(id);
    if (!t) return;
    this.clear(t);
    if (t.b.type === 'logroll' && t.b.cord === undefined && !t.b.aux) this.lines--;
    this.traps.delete(id);
  }

  busy(u: Person) { return this.operators.has(u); }
  private clear(t: Trap) {
    if (!t.task) return;
    const { u } = t.task;
    this.operators.delete(u); t.task = undefined; t.b.load = 0;
    u.mem.job = ''; u.face = null;
    this.sim.units.go(u, null);
    if (able(u)) { u.pose = ANIM.move; this.sim.units.note(u, 'guard', 'Back on watch'); }
  }

  /** Both the assignment and the eventual release are recorded. A command
   * reserves a person, never a timer that fires without them. */
  order(id: string, cancel = false, tried = new Set<Person>()) {
    const t = this.traps.get(id), S = this.sim;
    if (!t || t.b.type !== 'logroll' || t.b.gone || t.b.aux || S.result) return;
    const b = t.b;
    if (cancel) {
      if (!t.task) return;
      this.clear(t); S.emit('order', id, 'Release cancelled', b.home, { rack: 'ready' });
      return;
    }
    if (t.task) return;
    const point = (back: number, down: number) => add(b.home, rot(t.q, [0, -down, -back]));
    // A defender on the wall can reach the catch directly. A ground crew
    // can use the hanging cord only if it actually reaches their side.
    const handles = b.cord === undefined ? [point(0.55, -0.3)] : [point(RACK.cord, b.cord), point(0.88, -0.35)];
    const people = S.units.home.filter(u => !tried.has(u) && (u.type === 'guard' || u.type === 'mason') && able(u) &&
      !this.operators.has(u) && !S.rigging.busy(u) && !S.machines.busy(u) && !u.engine && (!u.seat || u.mem.nook) && !u.climb && u.state !== 'fight' && u.state !== 'dodge');
    let best = Infinity, task: Task | undefined;
    const opt = { links: false, fear: 0 };
    for (const u of people) for (const latch of handles) {
      const [x, y, z] = latch, d = Math.hypot(x - u.x, z - u.z);
      if (d > best + 1) continue;
      const close = this.reaches(u, latch, t);
      if (!close && S.units.perched(u)) continue;
      const path = close ? null : S.nav.path(u.x, u.z, x, z, 0.42, u.size, u.seed, opt);
      if (path && (!path.ok || Math.abs(S.nav.height[path.cells.at(-1)!] + 1.05 - y) > 0.67)) continue;
      let length = 0, px = u.x, pz = u.z;
      if (path) for (const c of path.cells) {
        const nx = S.nav.x(c), nz = S.nav.z(c);
        length += Math.hypot(nx - px, nz - pz); px = nx; pz = nz;
      }
      length += Math.hypot(x - px, z - pz);
      if (length >= best) continue;
      best = length;
      task = { tried, u, latch, pull: 0, deadline: S.tick + Math.ceil((5 + length * 1.5) * HZ) };
    }
    if (!task) {
      S.emit('refused', id, people.length ? 'No route to the pull cord. Station a guard or mason behind the rack.' : 'No guard or mason is free to release the logs.', b.home, { rack: 'ready' });
      return;
    }
    tried.add(task.u); t.task = task;
    const { u, latch } = task;
    this.operators.set(u, t); u.mem.job = 'logs'; u.face = null;
    S.units.go(u, null);
    S.units.go(u, { x: latch[0], z: latch[2], r: 0.42, why: 'Going to the pull cord' }, opt);
    S.units.note(u, 'return', 'Going to release ' + label(id));
    S.emit('order', id, label(u.id) + ' is going to the pull cord', b.home, { other: u.id, rack: 'walking' });
  }

  /** Whether a rack of logs waits for somebody at `at` to release it. */
  near(at: V3) {
    for (const { b } of this.traps.values()) if (b.type === 'logroll' && !b.gone && !b.aux && Math.hypot(b.home[0] - at[0], b.home[2] - at[2]) < 1.6) return true;
    return false;
  }
  private reaches(u: Person, latch: V3, t: Trap) {
    const dx = u.x - latch[0], dz = u.z - latch[2];
    return Math.hypot(dx, dz) < 0.74 && dx * t.front[0] + dz * t.front[2] < 0.36 &&
      Math.abs(this.sim.units.feet(u) + 1.05 - latch[1]) < 0.68;
  }

  operate(u: Person): boolean {
    const t = this.operators.get(u);
    if (!t?.task) return false;
    const task = t.task, S = this.sim, b = t.b;
    if (!this.reaches(u, task.latch, t)) {
      if (task.pull || S.tick > task.deadline || (u.plannedAt >= 0 && !u.ok)) {
        this.clear(t); this.order(b.id, false, task.tried); return false;
      }
      return true;
    }
    if (!task.pull) {
      S.units.go(u, null);
      S.units.note(u, 'work', 'Pulling the cord on ' + label(b.id));
      S.emit('order', b.id, label(u.id) + ' is pulling the cord', b.home, { other: u.id, rack: 'pulling' });
    }
    u.face = task.latch; S.units.root(u); u.pose = ANIM.pull;
    task.pull += u.grip / (0.65 * HZ);
    b.load = u.poseT = Math.min(0.99, task.pull);
    if (task.pull >= 1) this.release(t, u, true);
    return true;
  }

  // Continue showing the assigned operator when a long recording rolls over.
  resume() {
    for (const [u, t] of this.operators) {
      const pulling = !!t.task?.pull;
      this.sim.emit('order', t.b.id, label(u.id) + (pulling ? ' is pulling the cord' : ' is going to the pull cord'),
        t.b.home, { other: u.id, rack: pulling ? 'pulling' : 'walking' });
    }
  }

  private supported(t: Trap) {
    const S = this.sim;
    return RACK.hooks.every(x => {
      const p = add(t.b.home, rot(t.q, [x, -0.35, -RACK.depth]));
      return !!S.w.castRay(new S.R.Ray(v(p), v([0, -1, 0])), 0.37, true, undefined, undefined, undefined, undefined,
        c => { const b = S.bodyOf(c); return !b || (!b.parent && rackSupport(b.type as Kind)); });
    });
  }

  before() {
    if (this.sand.any) this.sand.before();
    if (!this.lines) return;
    for (const u of this.sim.units.list) if (u.side === 'raid' && able(u)) this.previous.set(u, this.sim.pos(u.b));
  }

  after() {
    if (!this.traps.size && !this.logs.length && !this.falling.size) return;
    const S = this.sim;
    for (const [b, y] of this.falling) {
      if (b.gone) { this.falling.delete(b); continue; }
      const p = b.rb.translation();
      if (p.y > y) continue;
      b.rb.setTranslation({ x: p.x, y, z: p.z }, true);
      b.rb.setBodyType(S.R.RigidBodyType.Fixed, true);
      this.falling.delete(b);
    }
    for (const t of this.traps.values()) {
      if (t.b.type === 'oil' && t.until) this.burnOil(t);
      if (t.b.cord !== undefined && S.tick % 6 === 0 && !this.supported(t)) {
        if (!t.b.aux) this.release(t);
        this.lift(t.b.id); S.remove(t.b);
      } else if (t.task && !able(t.task.u)) {
        const { tried } = t.task; this.clear(t); this.order(t.b.id, false, tried);
      }
    }
    this.logs = this.logs.filter(({ body, hit, operator }) => !body.gone && this.roll(body, hit, operator));
    for (const u of S.units.list) {
      if (u.b.gone || u.state === 'down') continue;
      const p = S.pos(u.b), feet = u.crawl ? S.units.sole(u) : p[1] - u.hh - u.r, walking = u.side === 'raid' && able(u);
      for (const t of this.traps.values()) {
        const b = t.b;
        if (b.aux === 1) continue;
        if (u.state === 'fallen' ? Math.abs(p[1] - t.ground) >= 1 : Math.abs(feet - t.ground) > 0.32) continue;
        if (b.type === 'logroll') {
          if (b.cord === undefined && walking && this.tripped(t, u, p)) this.release(t, u);
          continue;
        }
        if (!this.inside(t, p)) continue;
        if (b.fire > 0) {
          if (S.tick >= (this.scorch.get(u) ?? 0)) {
            this.scorch.set(u, S.tick + 1.2 * HZ);
            S.units.hurt(u, 1, b.id, 'Caught in burning oil', 'burn');
          }
        } else if (b.type === 'oil' && !walking) {
          if (t.wet.has(u)) t.wet.set(u, S.tick); // down in it or getting up: still the same way across
        } else if (walking || (u.side === 'raid' && b.type === 'pit' && !u.climb)) this.trigger(t, u);
        if (u.hp <= 0) break;
      }
    }
  }

  private inside(t: Trap, p: V3) {
    const { b, front: f } = t, x = p[0] - b.home[0], z = p[2] - b.home[2];
    return Math.abs(x * f[2] - z * f[0]) <= b.dims[0] / 2 && Math.abs(x * f[0] + z * f[2]) <= b.dims[2] / 2;
  }

  private trigger(t: Trap, u: Person) {
    const S = this.sim, b = t.b, rb = u.b.rb;
    let action: string;
    if (b.type === 'caltrops') {
      u.slow = 0.4;
      if (t.crossed.has(u.i)) return;
      t.crossed.add(u.i);
      // A new wave has new raider IDs, but still uses the remaining spikes.
      const capacity = trapCapacity(b.type);
      b.aux = (Math.round(b.aux * capacity) + 1) / capacity;
      // Only the first patch wounds. The rest slow and wear out, so rows of them can't kill on their own.
      if (this.pricked.has(u)) action = 'slowed';
      else {
        this.pricked.add(u); action = 'pricked';
        S.units.hurt(u, 1, b.id, `Stepped on ${label(b.id)}`, 'spike', undefined, [0, 1, 0]);
      }
    } else if (b.type === 'pit') {
      if (S.tick < t.until) return;
      t.until = S.tick + HZ / 2;
      if (t.seen) b.aux = 1;
      action = 'swallowed';
      if (vast(u)) { // the pit only takes a foot
        S.units.hurt(u, 5, b.id, `Put a foot through ${label(b.id)}`, 'blow', 'legR'); b.aux = 1; S.emit('trap', b.id, `${label(b.id)} caught ${label(u.id)} by the foot`, b.home, { other: u.id });
        return;
      }
      S.units.hurt(u, 99, b.id, `Fell into ${label(b.id)}`);
      u.b.col.setCollisionGroups(0);
      rb.setLinvel({ x: 0, y: -0.5, z: 0 }, true);
      this.falling.set(u.b, rb.translation().y - 1.4);
    } else if (b.type === 'snare') {
      u.hold = 8 * HZ; if (vast(u)) u.hold = 1.5 * HZ; else if (u.type === 'zombear') u.hold = 3 * HZ; b.aux = 1;
      action = 'caught';
    } else {
      const last = t.wet.get(u) ?? -Infinity, vel = rb.linvel(), again = S.tick - last < 1.5 * HZ;
      if (!again && Math.hypot(vel.x, vel.z) < 0.35) return; // nobody slips standing still
      t.wet.set(u, S.tick);
      if (again) return;
      if (S.rand(u.seed + b.slot, S.tick) >= SLIP) return;
      action = 'tripped';
      S.units.topple(u, `Slipped on ${label(b.id)}`, b.id);
    }
    t.seen = true;
    S.emit('trap', b.id, `${label(b.id)} ${action} ${label(u.id)}`, b.home, { other: u.id });
  }

  private tripped(t: Trap, u: Person, p: V3) {
    const a = this.previous.get(u);
    if (!a) return false;
    const { b, front: f } = t, x = a[0] - b.home[0], z = a[2] - b.home[2], dx = p[0] - a[0], dz = p[2] - a[2];
    // Intersect this step with the line so even a fast shove can trip it.
    const k = (1.6 - x * f[0] - z * f[2]) / (dx * f[0] + dz * f[2]);
    return k >= 0 && k <= 1 && Math.abs((x + k * dx) * f[2] - (z + k * dz) * f[0]) <= b.dims[0] / 2;
  }

  private release(t: Trap, u?: Person, manual = false) {
    const S = this.sim, { b, q } = t;
    this.clear(t); b.aux = 1;
    if (b.cord === undefined) this.lines--;
    const text = u ? label(u.id) + (manual ? ' pulled the cord and released three logs' : ' tripped the line and released three logs') : 'The rack lost its support and the logs fell';
    S.emit('trap', b.id, text, b.home, { other: u?.id, rack: u ? 'spent' : 'lost' });
    const speed = !u ? 0.2 : b.cord === undefined ? 5 : 2.6;
    const hit = new Set<Person>();
    for (let i = 0; i < 3; i++) {
      const p = add(b.home, rot(q, [0, (i === 2 ? 0.62 : 0.225) - b.dims[1] / 2, [0.23, -0.23, 0][i]]));
      const log = S.make(b.id + 'abc'[i], b.id, 'log', [0.22, 2.3, 0.22], p, qmul(q, ZUP), false);
      log.rb.setLinvel(v(rot(q, [0, 0, speed])), true);
      log.rb.setAngvel(v(rot(q, [speed / 0.22, 0, 0])), true); log.col.setCollisionGroups(0xfffffff4);
      this.logs.push({ body: log, hit, operator: manual ? u : undefined });
    }
  }

  /** Rack logs pass through units, so there is no solver impulse to read.
   * Count one contact per person per rack, sparing the operator. */
  private roll(b: Body, hit: Set<Person>, operator?: Person): boolean {
    const S = this.sim, velocity = arr(b.rb.linvel()), speed = len(velocity);
    // A rack that lost its support can start almost at rest in midair.
    if (speed < 0.4 && S.tick > b.born && velocity[1] > -0.05) { b.col.setCollisionGroups(0xffffffff); return false; }
    if (speed < 1) return true;
    const c = S.pos(b), a = rot(S.rotation(b), [0, b.dims[1] / 2, 0]), A = a[0] * a[0] + a[2] * a[2] || 1, by = b.parent!;
    for (const u of S.units.list) {
      if (u.b.gone || u.state === 'down' || hit.has(u) || u === operator) continue;
      if (vast(u)) { // it is met by the feet that are drawn, and by force alone
        const t = touch(S.units, u, b), force = t ? dot(velocity, t.into) * b.rb.mass() : 0; if (!t || force < LEAST) continue;
        hit.add(u); S.units.batter(u, force / 900, by, 'Crushed by a rolling log', 'blow', t.at, velocity, force, b.id, t.part); if (u.hp > 0) S.units.topple(u, 'Bowled over by a rolling log', by); continue;
      }
      const p = S.pos(u.b), k = clamp(((p[0] - c[0]) * a[0] + (p[2] - c[2]) * a[2]) / A, -1, 1);
      const y = c[1] + a[1] * k;
      const normal: V3 = [p[0] - c[0] - a[0] * k, clamp(y, p[1] - u.hh, p[1] + u.hh) - y, p[2] - c[2] - a[2] * k];
      const gap = len(normal);
      if (gap > b.dims[0] + u.r) continue;
      // Only travel into the person counts. Spin around the log's axle
      // doesn't add speed, nor does a previous drop after the log lands.
      const approach = gap < 0.1 ? speed : dot(velocity, normal) / gap;
      const strength = approach * (b.rb.mass() / u.mass) ** 0.75;
      if (strength < S.T.balance) continue;
      hit.add(u);
      // A standard rack at running speed still deals two HP to ordinary troops.
      const damage = Math.max(1, Math.round(strength / 4.25), crushing(b.rb.mass(), approach, S.T.crush));
      S.units.fling(u, velocity, b.rb.mass());
      S.units.hurt(u, damage, by, 'Crushed by a rolling log', 'blow', undefined, velocity, false, approach * b.rb.mass());
      if (u.hp > 0 && u.state !== 'fallen' && u.state !== 'recovering') S.units.topple(u, 'Bowled over by a rolling log', by);
    }
    return true;
  }

  private burnOil(t: Trap) {
    const S = this.sim, b = t.b;
    if (S.tick >= t.until || !b.fire) {
      t.until = 0; b.fire = 0; b.aux = 1;
      S.emit('trap', b.id, `${label(b.id)} stopped burning`, b.home);
      return;
    }
    if ((t.until - S.tick) % 6) return;
    if ((t.until - S.tick) % (HZ / 2) === 0) S.units.scare(b.home, 3.5, 0.18, 'fire');
    S.w.intersectionsWithShape(b.col.translation(), b.col.rotation(), b.col.shape, c => {
      const wood = S.bodyOf(c);
      if (wood && isWooden(wood)) S.fire.ignite(wood, b.id);
      return true;
    });
  }

  /** Sprung or spotted traps raiders now steer around. cost is added to walking cost per cell. */
  known(): { x: number; z: number; r: number; cost: number }[] {
    const spots = [];
    for (const { b, seen } of this.traps.values()) {
      if (!seen || b.aux === 1) continue;
      spots.push({ x: b.home[0], z: b.home[2], r: b.dims[0] / 2 + 0.2, cost: b.fire || b.type === 'pit' ? 12 : b.type === 'oil' ? 4 : 6 });
    }
    return spots;
  }

  /** Sets light to oil at p. Returns true when there was some. */
  torch(p: V3, by: string, only?: string): boolean {
    const S = this.sim;
    for (const t of this.traps.values()) {
      const b = t.b;
      if ((only && b.id !== only) || b.type !== 'oil' || b.aux || Math.abs(p[1] - t.ground) > 0.35 || !this.inside(t, p)) continue;
      if (b.fire) return true;
      b.fire = 1; t.seen = true; t.until = S.tick + Math.round(14 * HZ * (1 - 0.65 * S.weather.rain));
      S.emit('trap', b.id, `${label(by)} set ${label(b.id)} alight`, b.home, { other: by });
      S.units.scare(b.home, 3.5, 0.5, 'fire');
      return true;
    }
    return false;
  }

  /** Preserve a half-filled pit and charge even if oil is still burning at victory. */
  repairWear(id: string) {
    const worn = this.sand.wear(id) ?? this.sim.moats.wear(id);
    if (worn !== undefined) return worn;
    const t = this.traps.get(id);
    if (!t) return 0;
    if (t.b.type === 'oil' && t.until) return 0.5;
    if (t.b.type === 'pit' && t.seen && !t.b.aux) return 0.25;
    return t.b.aux / 2;
  }

  /** A trap still set at the end of a wave is kept. */
  survives(id: string) {
    if ((this.sand.wear(id) ?? this.sim.moats.wear(id)) !== undefined) return true;
    const t = this.traps.get(id);
    return !!t && (t.b.type === 'caltrops' ? t.b.aux < 0.5 : !t.b.aux && !t.until);
  }
}
