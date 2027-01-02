// Walkability grid rebuilt from live collision shapes, plus A* for one raider at a time.
import type { Box, Rect, V3 } from './model.ts';

export const CELL = 0.25,
  STEP = 0.45,
  /** One stone high, a great stone at most. People get over that much of stone or of anything that has come down, hands and all. */
  SCALE = 0.75,
  HEADROOM = 1.95;
/** The most levels a place can have: the ground, and three floors over it with room to walk under each. */
export const LEVELS = 4;
/** No such level here. */
const NONE = -99;
import { RADII } from './roster.ts';
export { RADII };
const GIANT = 3.55; export const COLOSSUS = 4.8; // what a troll and a golem need overhead
/** Deeper than this nobody walks: water. */
const DEEP = -.3;
/** Two stones set side by side leave a seam of a couple of centimetres. A line of cells in it would read as open ground at the foot of the wall, so it is closed where both are this near. */
const SEAM = .015;
/** How far from the face of a spiked thing its points still catch somebody who walks past. */
const POINTS = .2;
interface Point { lo: number; hi: number; id: number; up: boolean }
/** c centre, ax three unit axes, h half extents */
export interface Solid {
  c: V3;
  ax: [V3, V3, V3];
  h: V3;
  id: string;
  moving: boolean;
  /** Extra clearance below the collider for downward spikes. */
  teeth?: number;
  /** Spikes that somebody walking would meet: 1 on a side, 2 on top as well or instead. */
  sharp?: 1 | 2;
  fixed: boolean;
  rail?: 'runner' | 'foot';
  /** Stone, or something that lies about: see SCALE. */
  low?: boolean;
  /** One tread of a flight of stone stairs. */
  step?: boolean;
  /** A roof: nobody walks on it, only under it. */
  roof?: boolean; /** a board that lies flat, part of a floor */ laid?: boolean }

/** A way across that is not walking: a ladder, a siege tower ramp. From cell a to cell b, one way. */
/** What waiting for one person ahead is worth in path cost: a second, at the pace they walk. */
export const WAIT = 2.2 / CELL;
/** And what it costs to get over a stone. */
const OVER = 0.7 * WAIT;
/** A ladder, a tower or a heap of the dead bears a troll at most: a golem or a Dornak never climbs. */
export const LINKS = 2;
export interface NavLink { /** A ladder laid across water. */ crossing?: boolean; id: string; a: number; b: number; cost: number; /** raiders on their way to it who have not started up yet */ queue?: number; /** feet positions from start to finish */ via: V3[]; /** metres per second */ rate: number; /** the largest size of body that fits through, LINKS if unsaid */ most?: number; /** metres that one is ahead before the next one starts */ apart?: number; /** the way they face all along it */ yaw?: number }
export interface PathOptions {
  /** Extra seconds-like cost to go through a blocker by name, or Infinity. Lets axemen plan a breach. */
  through?: (blocker: string) => number;
  /** How much danger matters. 1 is normal, 0 ignores it. */
  fear?: number;
  links?: boolean;
  /** Extra cost of a cell of deep water that somebody means to fill up, or Infinity. Only counts together with `through`. */
  wade?: (c: number) => number;
  /** Height of the feet at the start and at the goal, where a place has several levels. */
  y0?: number; y1?: number; /** whoever goes has stood on one spot for a while */ parked?: boolean;
  /** Keeps off the ground raiders refuse to cross. */
  shun?: boolean;
  /** They know where the points are and step over low spiked things: your own people. */
  nimble?: boolean;
  /** Danger map to weigh instead of the raiders' one. */
  map?: Float32Array;
  /** A place so crowded that they would have to wait: what a step onto each of its cells costs on top. */
  crush?: Crush | null;
  /** The ladder they have just put up themselves. They go over that one. */
  own?: string;
}
export interface Crush { cells: Set<number>; each: number }
/** What a blocker is made of, read from its id. */
export const SOFT = 1, HARD = 2, ROCK = 3, OTHER = 4, ENGINE = 5, HOUSE = 6;
const matter = (id: string) => (/^(post|beam|brace|plank|merlon|roof|gate|bridge|stairs|steps)/.test(id) ? SOFT : /^(stone|block|wedge)/.test(id) ? HARD : id === 'rock' ? ROCK : /^(catapult|trebuchet|ballista|mangonel|volley|ram)-/.test(id) ? ENGINE : /^(farm|lumber|quarry|house|study|store|healer|pile|barracks)-/.test(id) ? HOUSE : OTHER);
export interface PathResult { cells: number[]; ok: boolean; cost: number; /** blockers the path goes through, in order */ breach: string[] }

export class Nav {
  w: number; d: number; n: number; yard: Rect;
  /** Walking height per cell, and the ground height under it (negative in a moat). */
  height: Float32Array; base: Float32Array;
  /** Set once there are stairs or somebody is sent somewhere. From then on every place has several levels: cell c, c + n for a deck with room to walk under it, c + 2n for a deck over that, and so on. Until then only the first one is kept. */ tall = false;
  /** How many levels are in use: 1 until `tall`, then as many as the highest castle has, 2 at least. */ levels = 1;
  /** Set once a troll has come. Until then the third size is left out. */ giants = false; /** The same for the fourth size, a golem. */ colossi = false; /** What shuts a cell for a golem alone. Smaller people must not read it. */ wide: Int32Array; blocked: Uint8Array[]; owner: Int32Array; lastBlockTick: Int32Array; lastBlocker: Int32Array; names: string[] = [];
  crowd: Float32Array;
  /** Added walking cost per cell. Rebuilt by units.ts from fire lanes, archers, fire and known traps. */
  danger: Float32Array;
  /** The same for grapplers, who also go around whoever holds a stair or a gap. */
  slyDanger: Float32Array;
  /** The same for defenders: they fear other things. */
  homeDanger: Float32Array;
  /** Index into names of whatever gives a cell its height, -1 for bare ground. And what each name is made of. */
  top: Int32Array; stuff: number[] = [];
  /** 1 where the top is stone or rubble that people get over by hand. */ low: Uint8Array;
  links: NavLink[] = [];
  /** 1 on ground a wary raid refuses to walk onto, open or not. Defenders and giants take no notice. */ shun: Uint8Array | null = null;
  /** For each size, 1 where the rock along the sides and the back of the yard leaves no room to stand. And 1 on every cell with a moat or a river in it or beside it. */ private bank: Uint8Array[]; private shore: Uint8Array; /** 1 on the treads of stone stairs. */ private steep: Uint8Array;
  /** For the first three sizes, 1 where nothing but spikes shuts a cell: without them it could be stepped over. A golem does not mind them. */
  readonly thorn: Uint8Array[];
  /** Low spiked things that anyone can hack apart. Those that are also a wall somewhere are left to the axes. */
  readonly thorns = new Set<string>();
  /** Raiders have found no other way, and take the points for what they are. */
  heedless = false;
  /** Dry ground with room for a prone capsule but not a standing one. */
  readonly gaps = [new Set<number>(), new Set<number>()];
  private index = new Map<string, number>(); private g: Float32Array; private from: Int32Array; private stamp: Int32Array; private closed: Int32Array;
  // Reuse the current search's distance estimate when a cell comes off
  // the heap or a cheaper approach to it is found. Valid only for stamp === run.
  private estimate: Float64Array;
  private run = 0; private queue: Int32Array; private spans: { lo: number; hi: number; id: number; mv: boolean; teeth?: number; rail?: 'runner' | 'foot'; low?: boolean; roof?: boolean; step?: boolean }[][]; private fixedSolids: Solid[] = [];
  /** Height of the hills. They are the ground itself, not something that stands on it. */ private land: Float32Array;
  constructor(yard: Rect, moats: Rect[] = [], depth = 1.5, hills: Box[] = []) {
    this.yard = yard;
    this.w = Math.round((yard.x1 - yard.x0) / CELL);
    this.d = Math.round((yard.z1 - yard.z0) / CELL);
    const n = (this.n = this.w * this.d), f = () => new Float32Array(n), i = (v = 0) => new Int32Array(n).fill(v), f2 = () => new Float32Array(n * LEVELS).fill(NONE, n), i2 = (v = 0) => new Int32Array(n * LEVELS).fill(v);
    this.estimate = new Float64Array(n * LEVELS);
    this.height = f2(); this.base = f2(); this.crowd = f(); this.danger = f(); this.homeDanger = f(); this.slyDanger = f(); this.g = f2(); this.top = i2(-1); this.low = new Uint8Array(n * LEVELS); this.queue = i2();
    this.wide = i2(-1); this.blocked = [0, 1, 2, 3].map(() => new Uint8Array(n * LEVELS).fill(1, n));
    this.thorn = [0, 1, 2].map(() => new Uint8Array(n * LEVELS));
    this.owner = i(-1); this.lastBlockTick = i2(-1); this.lastBlocker = i2(-1); this.from = i2(); this.stamp = i2(); this.closed = i2();
    this.spans = Array.from({ length: n }, () => []); this.shore = new Uint8Array(n); this.steep = new Uint8Array(n);
    // The three rock boundaries have colliders just outside the grid. A
    // cell must fit the whole body, even for infantry. Leave the entry open.
    this.bank = RADII.map(r => Uint8Array.from({ length: n }, (_, c) =>
      +(Math.min(this.x(c) - yard.x0, yard.x1 - this.x(c), this.z(c) - yard.z0) < r - .02)));
    this.land = f(); for (const { c: [x, y, z], h: [a, b, d] } of hills) for (let c = 0; c < n; c++) if (Math.abs(this.x(c) - x) < a && Math.abs(this.z(c) - z) < d) this.land[c] = Math.max(this.land[c], y + b);
    this.wet(moats, depth);
  }
  /** Where the water is. Everything else is dry ground. Takes effect with the next rebuild. */
  wet(moats: readonly Rect[], depth: number) {
    for (let c = 0; c < this.n; c++) this.base[c] = moats.some(m => this.x(c) > m.x0 && this.x(c) < m.x1 && this.z(c) > m.z0 && this.z(c) < m.z1) ? -depth : this.land[c];
    for (let c = 0; c < this.n; c++) this.shore[c] = +this.beside(c, this.base);
  }
  cell(x: number, z: number) {
    const i = Math.floor((x - this.yard.x0) / CELL),
      j = Math.floor((z - this.yard.z0) / CELL);
    return i < 0 || j < 0 || i >= this.w || j >= this.d ? -1 : j * this.w + i;
  }
  x(c: number) {
    return this.yard.x0 + ((c % this.w) + 0.5) * CELL;
  }
  z(c: number) {
    return this.yard.z0 + (Math.floor((c % this.n) / this.w) + 0.5) * CELL;
  }
  /** The level of a place that someone with their feet at y is on. */
  node(x: number, z: number, y: number) {
    const c = this.cell(x, z); if (!this.tall || c < 0) return c; let best = this.near(c, y); if (y - this.height[best] < 1.2) return best;
    // feet on the last few centimetres of a floor, over a cell whose middle is past the edge of it
    const i = c % this.w; let off = 1.25 * CELL;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const m = c + dj * this.w + di; if (i + di < 0 || i + di >= this.w || m < 0 || m >= this.n) continue;
      const q = this.near(m, y), d = Math.max(Math.abs(this.x(m) - x), Math.abs(this.z(m) - z)); if (q >= this.n && Math.abs(this.height[q] - y) <= STEP && d < off) { off = d; best = q; }
    }
    return best;
  }
  /** Somebody with their feet at y cannot be on the ground of this cell, though they are over it. */
  off(c: number, y: number) { return c >= 0 && c < this.n && (y > DEEP && this.height[c] < DEEP || this.height[c] > y + 1.2); }
  /** Where somebody stands who has their feet at y. Like `node`, but the cell they are over need not be the ground they are on: the middle of it may be in the water beside the bank, or it may count as the top of the wall or round tower they are right up against. That is only looked into for whoever has been `parked` there a while: others are past it with their next step. */
  stand(x: number, z: number, y: number, parked = false) {
    const c = this.node(x, z, y); if (!parked || !this.off(c, y)) return c;
    const i = c % this.w; let off = 1.25 * CELL, best = c;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const m = c + dj * this.w + di; if (i + di < 0 || i + di >= this.w || m < 0 || m >= this.n) continue;
      const q = this.near(m, y), d = Math.max(Math.abs(this.x(m) - x), Math.abs(this.z(m) - z)); if (Math.abs(this.height[q] - y) <= STEP && d < off) { off = d; best = q; }
    }
    return best;
  }
  /** The level of cell m that a step from a leads to. */
  lift(a: number, m: number) { return this.tall ? this.near(m, this.height[a]) : m; }
  /** The level of ground cell c nearest to a height. */
  private near(c: number, y: number) {
    let best = c, off = Math.abs(this.height[c] - y);
    for (let l = 1, q = c + this.n; l < this.levels && this.height[q] !== NONE; l++, q += this.n) { const d = Math.abs(this.height[q] - y); if (d < off) { off = d; best = q; } }
    return best;
  }

  /** Vertical line through each covered cell, clipped against the box grown sideways by r. */
  private raster(s: Solid, r: number, put: (c: number, lo: number, hi: number) => void) {
    const h = s.h.map((v, k) => v + r * (1 - Math.abs(s.ax[k][1]))) as V3;
    const ex = h[0] * Math.abs(s.ax[0][0]) + h[1] * Math.abs(s.ax[1][0]) + h[2] * Math.abs(s.ax[2][0]);
    const ez = h[0] * Math.abs(s.ax[0][2]) + h[1] * Math.abs(s.ax[1][2]) + h[2] * Math.abs(s.ax[2][2]);
    const i0 = Math.max(0, Math.floor((s.c[0] - ex - this.yard.x0) / CELL)),
      i1 = Math.min(this.w - 1, Math.floor((s.c[0] + ex - this.yard.x0) / CELL));
    const j0 = Math.max(0, Math.floor((s.c[2] - ez - this.yard.z0) / CELL)),
      j1 = Math.min(this.d - 1, Math.floor((s.c[2] + ez - this.yard.z0) / CELL));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const c = j * this.w + i,
          dx = this.x(c) - s.c[0],
          dz = this.z(c) - s.c[2];
        let lo = -1e9,
          hi = 1e9;
        for (let k = 0; k < 3 && lo <= hi; k++) {
          const a = s.ax[k],
            o = dx * a[0] + dz * a[2],
            dy = a[1];
          if (Math.abs(dy) < 1e-5) {
            if (Math.abs(o) > h[k]) hi = -1e10;
            continue;
          }
          const t1 = (-h[k] - o) / dy,
            t2 = (h[k] - o) / dy;
          lo = Math.max(lo, Math.min(t1, t2));
          hi = Math.min(hi, Math.max(t1, t2));
        }
        if (lo <= hi) put(c, s.c[1] + lo, s.c[1] + hi);
      }
  }
  setFixed(s: Solid[]) {
    this.fixedSolids = s;
  }

  /** Returns true when any cell changed between walkable and blocked. */
  rebuild(solids: Solid[], tick: number): boolean {
    const all = this.fixedSolids.concat(solids);
    const ids = all.map((s) => {
      let i = this.index.get(s.id);
      if (i === undefined) {
        i = this.names.length;
        this.names.push(s.id); this.stuff.push(matter(s.id));
        this.index.set(s.id, i);
      }
      return i;
    });
    const fill = (r: number) => {
      for (let c = 0; c < this.n; c++) this.spans[c].length = 0;
      all.forEach((s, i) => {
        // Keep the track out of the floor height. Infantry negotiate runners
        // in the movement controller. Posts and the actual cart stay solid.
        if (!r && s.rail) return;
        this.raster(s, r, (c, lo, hi) => this.spans[c].push({ lo, hi, id: ids[i], mv: s.moving, teeth: s.teeth, rail:s.rail, low: s.low, roof: s.roof, step: s.step }));
      });
    };
    fill(0); this.closeSeams(all, ids); let floors = this.tall ? 2 : 1, changed = false;
    for (let c = 0; c < this.n; c++) {
      let h = this.base[c], who = -1, low = 0, step = 0;
      const sp = this.spans[c];
      if (sp.length > 1) sp.sort((a, b) => a.lo - b.lo);
      for (const s of sp) {
        if (s.lo > h + HEADROOM) break;
        if (s.hi > h) { h = s.hi; who = s.id; low = +!!s.low; step = +!!s.step; }
      }
      this.steep[c] = step; this.height[c] = h; this.top[c] = who; this.low[c] = low;
      if (!this.tall) continue;
      for (let l = 1, under = h; l < LEVELS; l++) {
        let up = NONE, on = -1; low = 0; const a = c + l * this.n;
        if (under !== NONE) for (const s of sp) { if (s.roof || s.lo <= under + HEADROOM) continue; if (on >= 0 && s.lo > up + HEADROOM) break; if (s.hi > up) { up = s.hi; on = s.id; low = +!!s.low; } }
        if (Math.abs(this.height[a] - up) > STEP) changed = true; this.low[a] = low; this.height[a] = up; this.top[a] = on; under = up; if (on >= 0 && l >= floors) floors = l + 1;
      }
    }
    const levels = Math.max(floors, this.levels); this.levels = floors;
    const keen = this.heedless ? [] : all.filter(s => s.sharp), points = new Map<number, Point[]>(), walls = new Set<string>(); this.thorns.clear();
    /** The points that someone standing at y in a cell would meet: beside them, or under their feet. */
    const pricks = (c: number, y: number, room: number) => points.get(c)?.find(s => s.lo <= y + room && (s.hi > y + 0.05 || (s.up && s.hi >= y - 0.05)));
    for (let k = 0; k < (this.colossi ? 4 : this.giants ? 3 : 2); k++) {
      if (k === 2 && !this.giants) continue;
      if (k !== 2) fill(RADII[k]); const room = k === 3 ? COLOSSUS : k === 2 ? GIANT : HEADROOM;
      const bl = this.blocked[k], gaps = this.gaps[k], thorn = this.thorn[k]; thorn?.fill(0); points.clear();
      if (thorn) for (const s of keen) this.raster(s, RADII[k] + POINTS, (c, lo, hi) => { const p = { lo, hi, id: this.index.get(s.id)!, up: s.sharp === 2 }, l = points.get(c); if (l) l.push(p); else points.set(c, [p]); });
      const next = gaps && new Set<number>();
      for (let c = 0; c < this.n; c++) {
        const h = this.height[c];
        // The normal height here may be the TOP of a suspended beam.
        // Check the entire column from the actual ground, including posts
        // within shoulder width and the tips of any hanging spikes.
        if (next && this.spans[c].length && this.base[c] >= 0) {
          let gap = Infinity;
          for (const s of this.spans[c]) {
            if (s.hi <= this.base[c] + .04) continue;
            const clearance = s.lo - (s.teeth ?? 0) - this.base[c];
            if (clearance > HEADROOM) continue;
            if (s.mv || this.stuff[s.id] >= ENGINE || this.names[s.id] === 'bell') { gap = 0; break; }
            gap = Math.min(gap, clearance);
          }
          if (gap !== Infinity && gap >= 2 * RADII[k] + .1) {
            next.add(c);
            if (!gaps.has(c)) changed = true;
          }
        }
        // deep water stops everyone until something fills it or spans it
        let b = h < DEEP || this.bank[k][c] || (k > 1 && h < STEP && this.brink(c)) ? 1 : 0,
          who = -1;
        if (this.top[c] >= 0 && this.stuff[this.top[c]] >= ENGINE) { b = 1; who = this.top[c]; } // nobody walks about on an engine or a building
        const onStep = k === 3 && this.steep[c] > 0; let was = 0, low = 0;
        for (const s of this.spans[c]) {
          if ((s.rail === 'runner' && k < 2) || s.lo > h + room || s.hi < h + 0.05) continue;
          // a golem is wider than a tread is deep: it always has the one after next against its shins, and that is no wall
          if (k === 3 && (s.step || onStep) && s.hi <= h + 2 * STEP) continue;
          if (s.hi > h + (s.low && k < 2 && h <= this.base[c] + SCALE ? SCALE : STEP) || s.mv) {
            b = 1;
            // on top of a gate the arch is too low, but it is the gate that stands in the way of a troll or a golem
            const by = k > 1 && this.top[c] >= 0 && s.lo > Math.max(h + STEP, this.base[c] + room) ? this.top[c] : s.id;
            if (k === 3) {
              const soft = +(this.stuff[by] === SOFT);
              // stone before wood, and of either the lowest: a wall goes down at its foot, not at its battlements
              if (who < 0 || soft < was || (soft === was && s.lo < low)) { who = by; was = soft; low = s.lo; }
              continue;
            }
            who = by;
            if (this.stuff[who] !== SOFT) break; // where wood and stone overlap, the stone is what matters
          }
        }
        if (keen.length && thorn) {
          const s = b ? undefined : pricks(c, h, room); if (b && who >= 0) walls.add(this.names[who]);
          if (s) { b = thorn[c] = 1; who = s.id; if (s.hi <= this.base[c] + STEP) this.thorns.add(this.names[who]); }
        }
        if (b !== bl[c]) {
          changed = true;
          bl[c] = b;
        }
        if (k === 3) this.wide[c] = b ? who : -1;
        else if (b && (k < 2 || !this.blocked[1][c])) {
          this.lastBlockTick[c] = tick;
          this.lastBlocker[c] = who;
        }
        if (k === 1) this.owner[c] = b ? who : -1;
        if (!this.tall) continue;
        for (let a = c + this.n; a < levels * this.n; a += this.n) {
          const y = this.height[a]; let shut = y === NONE || this.bank[k][c] || this.stuff[this.top[a]] >= ENGINE ? 1 : 0;
          if (!shut) for (const s of this.spans[c]) if ((s.rail !== 'runner' || k >= 2) && s.lo <= y + room && s.hi >= y + 0.05 && (s.hi > y + (s.low && k < 2 ? SCALE : STEP) || s.mv)) { shut = 1; (k === 3 ? this.wide : this.lastBlocker)[a] = s.id; break; }
          const s = shut || !points.size || y === NONE ? undefined : pricks(c, y, room); if (s) { shut = thorn[a] = 1; this.lastBlocker[a] = s.id; }
          if (shut !== bl[a]) { changed = true; bl[a] = shut; }
        }
      }
      if (next) {
        if (gaps.size !== next.size) changed = true;
        this.gaps[k] = next;
      }
    }
    for (const id of walls) this.thorns.delete(id);
    return changed;
  }
  /** Fills the seams between stones and between the boards of a floor, for the walking height alone. */
  private closeSeams(all: Solid[], ids: number[]) {
    const beside = new Map<number, Nav['spans'][number]>();
    all.forEach((s, i) => {
      if (!s.low && !s.laid) return;
      this.raster(s, s.low ? SEAM : 2 * SEAM + .01, (c, lo, hi) => { if (!this.spans[c].some(o => o.id === ids[i])) beside.set(c, [...(beside.get(c) ?? []), { lo, hi, id: ids[i], mv: s.moving, low: s.low }]); });
    });
    for (const [c, near] of beside) for (const s of near) if (near.some(o => o !== s && Math.min(o.hi, s.hi) - Math.max(o.lo, s.lo) > (s.low ? .1 : .02) /* boards are thin, and a loaded one gives a little */)) this.spans[c].push(s);
  }
  /** Whether open water lies right beside a cell. Someone as wide as a troll would have a foot over the edge there. */
  brink(c: number) { return this.shore[c % this.n] > 0 && this.beside(c % this.n, this.height); }
  private beside(c: number, ground: Float32Array) {
    const i = c % this.w;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const q = c + dj * this.w + di; if (i + di >= 0 && i + di < this.w && q >= 0 && q < this.n && ground[q] < DEEP) return true; }
    return false;
  }
  /** Whether someone of size k gets from one height to the other: a step, or over a stone. */
  mounts(a: number, b: number, k: number) { const d = this.height[a] - this.height[b]; return d <= STEP && d >= -STEP || k < 2 && d <= SCALE && d >= -SCALE && !!this.low[d > 0 ? a : b]; }
  /** Whether a cell keeps out someone of size k. */
  shut(c: number, k: number, nimble = false) { return !!this.blocked[k][c] && !(nimble && this.thorn[k]?.[c]); }
  passable(a: number, b: number, k: number, nimble = false) {
    return !this.shut(b, k, nimble) && this.mounts(a, b, k);
  }

  /** Where the bell can be reached from, for small and for large people. raiders.ts keeps it fresh. */
  open: Uint8Array[] | null = null; bell: [number, number] = [0, 0];
  /** Fewest steps from each cell to the bell, which points a search up the right stairs. Only kept for great castles. */
  steps: Uint16Array[] | null = null; get great() { return this.n > 45000; }
  /** A* towards goal(x,z) radius. If unreachable, returns the path to the closest reachable cell with ok=false. */
  path(sx: number, sz: number, gx: number, gz: number, gr: number, size: number, seed: number, opt: PathOptions = {}): PathResult {
    const { through, fear = 1, links = true, map = this.danger, y0, y1, crush, own, wade, nimble } = opt, no = opt.shun && size < 3 ? this.shun : null;
    let s = y0 === undefined ? this.cell(sx, sz) : this.stand(sx, sz, y0, opt.parked);
    if (s < 0) return { cells: [], ok: false, cost: Infinity, breach: [] };
    if (this.shut(s, size, nimble) && !through) s = this.nearestFree(s, size);
    const blocker = size === 3 ? this.wide : this.lastBlocker;
    const toll = (c: number) => (through && this.blocked[size][c] ? (this.height[c] < DEEP ? wade?.(c) ?? Infinity : blocker[c] >= 0 ? through(this.names[blocker[c]]) : wade && this.brink(c) ? .1 : Infinity) : 0);
    // the top of a wall counts as the wall: going "through" it costs what its own piece costs
    const rise = (a: number, m: number) => (this.height[m] > this.height[a] && !this.mounts(a, m, size) && this.top[m] >= 0 ? through!(this.names[this.top[m]]) : 0);
    const hop = links && this.links.length ? new Map<number, NavLink[]>() : null;
    if (hop) for (const l of this.links) if (size <= (l.most ?? LINKS)) hop.set(l.a, [...(hop.get(l.a) ?? []), l]);
    const run = ++this.run,
      heap: number[] = [],
      key: number[] = [];
    const push = (c: number, f: number) => {
      let i = heap.length;
      heap.push(c);
      key.push(f);
      while (i) {
        const p = (i - 1) >> 1;
        if (key[p] <= f) break;
        heap[i] = heap[p];
        key[i] = key[p];
        i = p;
      }
      heap[i] = c;
      key[i] = f;
    };
    const pop = () => {
      const top = heap[0],
        c = heap.pop()!,
        f = key.pop()!;
      const n = heap.length;
      if (n) {
        let i = 0;
        for (;;) {
          let l = 2 * i + 1;
          if (l >= n) break;
          if (l + 1 < n && key[l + 1] < key[l]) l++;
          if (key[l] >= f) break;
          heap[i] = heap[l];
          key[i] = key[l];
          i = l;
        }
        heap[i] = c;
        key[i] = f;
      }
      return top;
    };
    // in a great castle a near enough route will do: full searches for a hundred people would not keep up
    const great = this.great && !through, lean = great ? 1.5 : 1, home = great && links && !!this.open && Math.hypot(gx - this.bell[0], gz - this.bell[1]) < 1, lost = home && !this.open![size][s], can = home && !lost && this.steps ? this.open![size] : null, steps = this.steps?.[size]; let since = 0;
    const H = (c: number) => this.tall && y1 !== undefined && Math.abs(this.height[c] - y1) > 1 ? Math.max(0.5, far(c)) : far(c);
    const far = (c: number) => can ? (can[c] ? steps![c] * 1.3 : 5000) : (Math.max(0, Math.hypot(this.x(c) - gx, this.z(c) - gz) - gr) / CELL) * lean;
    this.g[s] = 0;
    this.from[s] = -1;
    this.stamp[s] = run;
    const estimate = this.estimate;
    estimate[s] = H(s);
    push(s, estimate[s]);
    let best = s,
      bestH = estimate[s],
      goal = -1;
    const relax = (c: number, m: number, w: number) => {
      const g = this.g[c] + w;
      if (this.closed[m] === run || (this.stamp[m] === run && g >= this.g[m])) return;
      if (this.stamp[m] !== run) estimate[m] = H(m);
      this.stamp[m] = run; this.g[m] = g; this.from[m] = c; push(m, g + estimate[m]);
    };
    while (heap.length) {
      const c = pop();
      if (this.closed[c] === run) continue;
      this.closed[c] = run;
      const h = estimate[c];
      if (h < bestH) {
        bestH = h;
        best = c; since = 0;
      } else if (lost && ++since > 2500) break;
      if (h === 0) {
        goal = c;
        break;
      }
      const i = c % this.w, j = ((c % this.n) / this.w) | 0, tc = toll(c);
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const ni = i + di, nj = j + dj;
          if (ni < 0 || nj < 0 || ni >= this.w || nj >= this.d) continue;
          const mb = nj * this.w + ni, m = this.lift(c, mb);
          if (this.closed[m] === run || no && no[mb] && !no[c % this.n]) continue;
          let t = 0;
          if (!this.passable(c, m, size, nimble) || tc) {
            if (!through || (di && dj)) continue;
            t = toll(m) || rise(c, m);
            if (t === Infinity || (!t && !tc && this.height[c] <= this.height[m] + STEP)) continue;
          } else if (di && dj && (!this.passable(c, this.lift(c, j * this.w + ni), size, nimble) || !this.passable(c, this.lift(c, nj * this.w + i), size, nimble))) continue;
          // per-raider preference: stable noise on coarse tiles so similar routes split the crowd
          const tile = ((ni >> 3) * 73856093) ^ ((nj >> 3) * 19349663) ^ (seed * 83492791), noise = ((tile >>> 0) % 997) / 997;
          relax(c, m, (di && dj ? 1.4142 : 1) * (1 + noise * 0.3 + this.crowd[mb] * 0.5 + map[mb] * fear + (crush?.cells.has(mb) ? crush.each : 0) + (this.height[m] !== this.height[c] && !t ? this.height[m] > this.height[c] + STEP ? OVER : 0.6 : 0)) + t);
        }
      if (hop) for (const l of hop.get(c) ?? []) relax(c, l.b, l.id === own ? 1 : l.cost + (l.queue ?? 0) * WAIT);
    }
    const end = goal < 0 ? best : goal, cells: number[] = [], breach: string[] = [];
    for (let c = end; c >= 0; c = this.from[c]) cells.push(c);
    cells.reverse();
    if (through) for (const c of cells) if (this.blocked[size][c] || (this.top[c] >= 0 && this.height[c] > this.base[c] + 1)) { const w = this.names[this.blocked[size][c] ? blocker[c] : this.top[c]]; if (w && !breach.includes(w)) breach.push(w); }
    return { cells, ok: goal >= 0, cost: this.g[end], breach };
  }
  /** Connected walking ground, ignoring ladders. A narrow lane may fit only small bodies. */
  regions(out: Int32Array, size: number, no = this.shun) {
    const q = this.queue, blocked = this.blocked[size], w = this.w;
    const count = this.n * this.levels;
    out.fill(0);
    let id = 0;
    for (let start = 0; start < count; start++) {
      if (out[start] || blocked[start]) continue;
      out[start] = ++id;
      let top = 0;
      q[top++] = start;
      while (top) {
        const c = q[--top], base = this.tall ? c % this.n : c, x = base % w;
        for (let e = 0; e < 4; e++) {
          if ((e === 0 && !x) || (e === 1 && x === w - 1)) continue;
          const neighbor = e === 0 ? base - 1 : e === 1 ? base + 1 : e === 2 ? base - w : base + w;
          if (neighbor < 0 || neighbor >= this.n) continue;
          const m = this.lift(c, neighbor);
          if (out[m] || !this.passable(c, m, size) || no && no[neighbor] !== no[base]) continue;
          out[m] = id;
          q[top++] = m;
        }
      }
    }
  }
  /** Marks every cell someone of this size can walk or climb from to get within r of (x, z). With `from` it marks the cells they can get to from there. */
  flood(out: Uint8Array, x: number, z: number, r: number, size: number, from = false, steps?: Uint16Array) {
    const no = size < 3 ? this.shun : null; out.fill(0); const q = this.queue, b = this.blocked[size], w = this.w, k = Math.ceil(r / CELL) + 1, s = this.cell(x, z); let head = 0, tail = 0; if (s < 0) return;
    let far = 0; const put = (c: number) => { if (!out[c]) { out[c] = 1; q[tail++] = c; if (steps) steps[c] = far; } };
    for (let dj = -k; dj <= k; dj++) for (let di = -k; di <= k; di++) { const i = (s % w) + di, j = ((s / w) | 0) + dj, c = j * w + i; if (i >= 0 && j >= 0 && i < w && j < this.d && !b[c] && Math.hypot(this.x(c) - x, this.z(c) - z) <= r) put(c); }
    const ok = (a: number, m: number) => !b[m] && !(no && no[m % this.n]) && this.mounts(a, m, size);
    while (this.tall && head < tail) { // the same on several levels
      const c = q[head++], i = c % w, o = c % this.n, j = (o / w) | 0; if (steps) far = steps[c] + 1; const at = (di: number, dj: number) => { if (i + di < 0 || i + di >= w || j + dj < 0 || j + dj >= this.d) return -1; const m = this.lift(c, o + dj * w + di); return ok(c, m) ? m : -1; }, l = at(-1, 0), e = at(1, 0), u = at(0, -1), d = at(0, 1);
      for (const m of [l, e, u, d, l >= 0 && u >= 0 ? at(-1, -1) : -1, e >= 0 && u >= 0 ? at(1, -1) : -1, l >= 0 && d >= 0 ? at(-1, 1) : -1, e >= 0 && d >= 0 ? at(1, 1) : -1]) if (m >= 0) put(m);
      for (const n of this.links) if (size <= (n.most ?? LINKS)) { if (from ? n.a === c : n.b === c) put(from ? n.b : n.a); }
    }
    while (head < tail) {
      const c = q[head++], i = c % w, j = (c / w) | 0; if (steps) far = steps[c] + 1; const l = i > 0 && ok(c, c - 1), e = i < w - 1 && ok(c, c + 1), u = j > 0 && ok(c, c - w), d = j < this.d - 1 && ok(c, c + w);
      if (l) put(c - 1); if (e) put(c + 1); if (u) put(c - w); if (d) put(c + w);
      if (l && u && ok(c, c - w - 1)) put(c - w - 1); if (e && u && ok(c, c - w + 1)) put(c - w + 1); if (l && d && ok(c, c + w - 1)) put(c + w - 1); if (e && d && ok(c, c + w + 1)) put(c + w + 1);
      for (const n of this.links) if (size <= (n.most ?? LINKS)) { if (from ? n.a === c : n.b === c) put(from ? n.b : n.a); }
    }
  }
  /** Distance in metres from every cell to the nearest standing wall the defender built. */
  wallDistance(out: Float32Array) {
    const w = this.w, n = this.n; for (let c = 0; c < n; c++) { const t = this.top[c]; out[c] = t >= 0 && this.stuff[t] <= HARD && this.height[c] > 1 ? 0 : 99; }
    const D = CELL, E = CELL * 1.4142;
    for (let c = 0; c < n; c++) { const i = c % w; let v = out[c]; if (i) v = Math.min(v, out[c - 1] + D); if (c >= w) { v = Math.min(v, out[c - w] + D); if (i) v = Math.min(v, out[c - w - 1] + E); if (i < w - 1) v = Math.min(v, out[c - w + 1] + E); } out[c] = v; }
    for (let c = n - 1; c >= 0; c--) { const i = c % w; let v = out[c]; if (i < w - 1) v = Math.min(v, out[c + 1] + D); if (c < n - w) { v = Math.min(v, out[c + w] + D); if (i) v = Math.min(v, out[c + w - 1] + E); if (i < w - 1) v = Math.min(v, out[c + w + 1] + E); } out[c] = v; }
  }
  /** Adds cost to a map around a point, fading towards the edge. */
  splash(map: Float32Array, x: number, z: number, r: number, cost: number) {
    const i0 = Math.max(0, Math.floor((x - r - this.yard.x0) / CELL)), i1 = Math.min(this.w - 1, Math.floor((x + r - this.yard.x0) / CELL)), j0 = Math.max(0, Math.floor((z - r - this.yard.z0) / CELL)), j1 = Math.min(this.d - 1, Math.floor((z + r - this.yard.z0) / CELL));
    // A collapsing wall can paint hundreds of overlapping danger discs.
    // Compare squared distances, keeping the old tie break on either rim.
    const inner = r * .7, outer2 = r * r, inner2 = inner * inner, rim = outer2 * 1e-14;
    for (let j = j0; j <= j1; j++) {
      const row = j * this.w, dz = this.z(row) - z, dz2 = dz * dz;
      for (let i = i0; i <= i1; i++) {
        const dx = this.yard.x0 + (i + .5) * CELL - x, d2 = dx * dx + dz2;
        if (Math.abs(d2 - outer2) <= rim || Math.abs(d2 - inner2) <= rim) {
          const d = Math.hypot(dx, dz);
          if (d < r) map[row + i] += cost * (d < inner ? 1 : .5);
        } else if (d2 < outer2) map[row + i] += cost * (d2 < inner2 ? 1 : .5);
      }
    }
  }
  /** The same along a line. */
  streak(map: Float32Array, x0: number, z0: number, x1: number, z1: number, r: number, cost: number) {
    const dx = x1 - x0, dz = z1 - z0, L2 = dx * dx + dz * dz || 1; const i0 = Math.max(0, Math.floor((Math.min(x0, x1) - r - this.yard.x0) / CELL)), i1 = Math.min(this.w - 1, Math.floor((Math.max(x0, x1) + r - this.yard.x0) / CELL)), j0 = Math.max(0, Math.floor((Math.min(z0, z1) - r - this.yard.z0) / CELL)), j1 = Math.min(this.d - 1, Math.floor((Math.max(z0, z1) + r - this.yard.z0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = j * this.w + i, px = this.x(c) - x0, pz = this.z(c) - z0, t = Math.max(0, Math.min(1, (px * dx + pz * dz) / L2)); if (Math.hypot(px - dx * t, pz - dz * t) < r) map[c] += cost; }
  }
  /** The narrowest way through on a route, no further than r from a point: every cell across it, or nothing where the ground is open. */
  narrows(route: number[], x: number, z: number, r: number, wide: number): number[] | null {
    const shut = (px: number, pz: number) => { const c = this.cell(px, pz); return c < 0 || !!this.blocked[1][c]; }, across = (px: number, pz: number, dx: number, dz: number) => { let d = 0; while (d <= wide && !shut(px + dx * d, pz + dz * d)) d += CELL / 2; return d; };
    let best: { x: number; z: number; dx: number; dz: number; a: number; b: number } | null = null, bs = 1e9;
    for (const c of route) {
      const px = this.x(c), pz = this.z(c), far = Math.hypot(px - x, pz - z); if (far > r) continue;
      for (let k = 0; k < 12; k++) { const t = k * Math.PI / 12, dx = Math.cos(t), dz = Math.sin(t), a = across(px, pz, dx, dz), b = across(px, pz, -dx, -dz), s = a + b + far * 0.15; if (a + b <= wide && s < bs) { bs = s; best = { x: px, z: pz, dx, dz, a, b }; } }
    }
    if (!best) return null; const cells = new Set<number>(), { a, b, dx, dz } = best;
    for (let d = -b - CELL; d <= a + CELL; d += CELL / 3) for (const e of [-CELL, -CELL / 2, 0, CELL / 2, CELL]) { const c = this.cell(best.x + dx * d - dz * e, best.z + dz * d + dx * e); if (c >= 0) cells.add(c); }
    return [...cells];
  }
  /** On top of an engine, where no route starts. */
  onEngine(c: number) { return c >= 0 && this.top[c] >= 0 && this.stuff[this.top[c]] === ENGINE; }
  /** On top of something no route leads to or from: an engine, or a building such as a farm with its raised edge. */
  aloft(c: number) { return c >= 0 && this.top[c] >= 0 && this.stuff[this.top[c]] >= ENGINE; }
  nearestFree(c: number, size: number) {
    const i = c % this.w,
      j = ((c % this.n) / this.w) | 0;
    const high = this.height[c] > this.base[c % this.n] + HEADROOM;
    let best = c,
      bd = 1e9;
    for (let dj = -4; dj <= 4; dj++)
      for (let di = -4; di <= 4; di++) {
        const a = i + di,
          b = j + dj;
        if (a < 0 || b < 0 || a >= this.w || b >= this.d) continue;
        const m = this.lift(c, b * this.w + a),
          // on a floor the top of its parapet comes last
          dd = di * di + dj * dj + (high && Math.abs(this.height[m] - this.height[c]) > STEP ? 99 : 0);
        if (!this.blocked[size][m] && dd < bd && Math.abs(this.height[m] - this.height[c]) < 1) {
          bd = dd;
          best = m;
        }
      }
    return best;
  }
  /** Straight walk between cells with no blocked cell on the way. */
  /** Something too high to climb by hand stands on the straight line between the two. */
  walled(a: number, b: number) {
    const x = this.x(a), z = this.z(a), dx = this.x(b) - x, dz = this.z(b) - z, n = Math.ceil(Math.hypot(dx, dz) / (CELL * .5)), top = Math.max(this.height[a], this.height[b]) + SCALE; let p = a;
    for (let i = 1; i < n; i++) { const c = this.cell(x + dx * i / n, z + dz * i / n); if (c < 0) return true; p = this.lift(p, c); if (this.height[p] > top) return true; }
    return false;
  }
  clear(a: number, b: number, size: number) {
    const x0 = this.x(a),
      z0 = this.z(a),
      dx = this.x(b) - x0,
      dz = this.z(b) - z0,
      n = Math.ceil(Math.hypot(dx, dz) / (CELL * 0.5));
    let p = a;
    for (let i = 1; i <= n; i++) {
      let c = this.cell(x0 + (dx * i) / n, z0 + (dz * i) / n); if (c >= 0) c = this.lift(p, c);
      if (c < 0 || (c !== p && (!this.passable(p, c, size) || Math.abs(this.height[c] - this.height[p]) > 0.1))) return false;
      p = c;
    }
    return !this.tall || p === b;
  }
}
