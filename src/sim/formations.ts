// Soldiers who stand and march in a formation. A formation is an order: a shape, where the middle of its front stands and which
// way it faces. Everyone in it has a place of their own, which becomes their post. They walk there side by side, face the same
// way, close up when somebody falls, and come back to their place after a fight.
import type { V3 } from './model.ts';
import { clamp } from './math.ts';
import { called } from './duty.ts';
import { CELL } from './nav.ts';
import { isBow } from './model.ts';
import { able, type Person, type Units } from './units.ts';

export const SHAPES = ['wall', 'line', 'column', 'wedge', 'square', 'loose'] as const;
export type Shape = typeof SHAPES[number];
/** The part of an order to move that makes it a formation. yaw is where it faces, wide how many stand side by side. */
export interface Form { shape: Shape; yaw: number; wide?: number; /** given again after a break, so nobody has to be told */ again?: true }
/** Left of and ahead of the middle of the front. turn is how far somebody there looks away from the front. rank 0 is the first. */
export interface Place { left: number; ahead: number; turn: number; rank: number }

/** Steps between neighbours, and from one rank to the next. The pikes of a second rank reach past the first only this close. */
export const STEP: Record<Shape, [file: number, rank: number]> = { wall: [.85, .95], line: [1.1, 1.3], column: [1, 1.2], wedge: [1.05, 1], square: [.9, .95], loose: [2.2, 1.9] };
/** These stay put and let the enemy come to them. */
const FIRM = new Set<Shape>(['wall', 'square']);
export const MOST_WIDE = 30;
/** Whether it can be made wider and narrower. */
export const widens = (s: Shape) => s !== 'wedge' && s !== 'square';
export const fileStep = (s: Shape) => STEP[s][0];
/** How many stand side by side unless the player says otherwise. */
export const usualWidth = (s: Shape, n: number) => clamp(s === 'wall' ? Math.ceil(n / 2) : s === 'line' ? n : s === 'column' ? (n > 8 ? 3 : 2) : Math.ceil(Math.sqrt(n * 2)), 1, Math.min(16, Math.max(1, n)));

/** Points evenly spaced on a square around the middle, looking outwards. The first one is in the middle of the front. */
function ring(n: number, half: number, rank: number): Place[] {
  return Array.from({ length: n }, (_, i) => {
    const s = (i / n) * 8, side = Math.floor((s + 1) / 2) % 4, k = s + 1 - 2 * Math.floor((s + 1) / 2) - 1; // -1 to 1 along the side
    const [left, ahead] = [[-k, 1], [-1, -k], [k, -1], [1, k]][side], corner = Math.abs(k) > .99 ? Math.sign(k) * Math.PI / 4 : 0;
    return { left: left * half, ahead: ahead * half, turn: -side * Math.PI / 2 - corner, rank };
  });
}
/** Everyone's place, front rank first. `free` says where somebody can stand: where the ground is narrow the ranks get shorter and there are more of them. */
export function places(shape: Shape, n: number, wide = usualWidth(shape, n), free: (p: Place) => boolean = () => true): Place[] {
  const [file, deep] = STEP[shape], out: Place[] = []; if (n <= 0) return out;
  if (shape === 'square') {
    if (n < 4) return places('line', n, n, free).map((p, i) => ({ ...p, turn: n === 1 ? 0 : i * 2 * Math.PI / n }));
    const outer = n < 16 ? n : Math.ceil((n + 8) / 2), half = Math.max(.75, outer * file / 6.6); // corners are cut, so a little more than a side each. From 16 on there is a second rank inside
    return [...ring(outer, half, 0), ...(outer < n ? ring(n - outer, half - deep, 1) : [])].filter(free);
  }
  const files = clamp(Math.round(wide), 1, MOST_WIDE);
  for (let rank = 0; out.length < n && rank < n + 12; rank++) {
    const left = n - out.length, row = shape === 'wedge' ? rank + 1 : files, k = Math.min(row, left), shift = shape === 'loose' && rank % 2 ? file / 2 : 0;
    const at = (count: number) => Array.from({ length: count }, (_, i): Place => ({ left: ((count - 1) / 2 - i) * file + shift, ahead: -rank * deep, turn: 0, rank }));
    const whole = at(k), ok = whole.every(free) ? whole : at(row).filter(free).sort((a, b) => Math.abs(a.left) - Math.abs(b.left)).slice(0, left);
    out.push(...ok);
  }
  return out;
}
/** A place in the yard. */
export const spot = (p: Pick<Place, 'left' | 'ahead'>, x: number, z: number, yaw: number): [number, number] => { const s = Math.sin(yaw), c = Math.cos(yaw); return [x + p.left * c + p.ahead * s, z - p.left * s + p.ahead * c]; };

/** Who goes in front: long points and big shields, then everyone who fights hand to hand, then the bows. Masons stay behind them. */
const role = (u: Person) => (u.type === 'pikeman' || u.type === 'shield' ? 0 : isBow(u.type) ? 2 : u.type === 'mason' ? 3 : 1);
interface Block { shape: Shape; wide?: number; at: V3; yaw: number; men: Person[]; /** close up at this tick */ close: number }

export class Formations {
  list: Block[] = []; private us: Units;
  constructor(us: Units) { this.us = us; }
  /** In a formation that waits for the enemy instead of running out to meet them. */
  static firm = (u: Person) => u.mem.firm === 1;

  /** Takes people out of whatever they stood in. */
  leave(men: Person[]) {
    for (const u of men) { if (u.mem.form == null) continue; u.mem.form = u.mem.firm = null; if (u.mem.stood) { u.mem.stood = 0; u.seat = null; } }
    for (const b of this.list) { const n = b.men.length; b.men = b.men.filter(u => !men.includes(u)); if (b.men.length < n) b.close = this.us.sim.tick + 60; } this.list = this.list.filter(b => b.men.length);
  }
  /** Puts them in formation around a point on ground they can all walk to. Gives back who found a place. */
  form(men: Person[], at: V3, form: Form): Person[] {
    const b: Block = { shape: form.shape, wide: form.wide, at, yaw: form.yaw, men, close: 0 }; this.leave(men); const got = this.arrange(b); b.men = got; if (got.length) this.list.push(b); return got;
  }
  private arrange(b: Block): Person[] {
    const us = this.us, n = us.sim.nav, W = us.war, at = n.node(b.at[0], b.at[2], b.at[1]), size = Math.max(1, ...b.men.map(u => u.size)); if (at < 0) return [];
    const taken = us.home.filter(u => !b.men.includes(u) && u.type !== 'villager' && u.state !== 'down').map(u => u.home), given: V3[] = [];
    const room = (x: number, z: number, near = .7): V3 | null => {
      const c = n.node(x, z, n.height[at]); if (c < 0 || n.blocked[size][c] || W.comp[c] !== W.comp[at] || Math.abs(n.height[c] - n.height[at]) > .6) return null;
      return [...taken, ...given].some(h => Math.abs(h[1] - n.height[c]) < 1 && Math.hypot(h[0] - x, h[2] - z) < near) ? null : [+x.toFixed(3), +n.height[c].toFixed(3), +z.toFixed(3)];
    };
    // a line does not go on behind a wall: every place can be walked to straight from the middle
    const seen = (x: number, z: number) => { const c = n.node(x, z, n.height[at]); return c >= 0 && n.clear(at, c, size); };
    const list = places(b.shape, b.men.length, b.wide, p => { const [x, z] = spot(p, b.at[0], b.at[2], b.yaw); return !!room(x, z) && seen(x, z); });
    // those in front stay in front, and nobody crosses over: each rank is filled from left to right
    const mx = b.men.reduce((s, u) => s + u.x, 0) / b.men.length, mz = b.men.reduce((s, u) => s + u.z, 0) / b.men.length, si = Math.sin(b.yaw), co = Math.cos(b.yaw);
    const ahead = (u: Person) => (u.x - mx) * si + (u.z - mz) * co, side = (u: Person) => (u.x - mx) * co - (u.z - mz) * si;
    const line = [...b.men].sort((p, q) => role(p) - role(q) || ahead(q) - ahead(p) || p.i - q.i), got: Person[] = [];
    const give = (u: Person, home: V3, turn: number) => {
      given.push(home); got.push(u); us.quit(u); u.home = home; u.mem.moved = u.mem.sent = u.mem.march = 1; u.mem.work = u.mem.mark = null; if (u.mem.job !== 'dodge') u.mem.job = '';
      u.mem.form = u.mem.lane = b.yaw + turn; u.mem.firm = FIRM.has(b.shape) ? 1 : null;
    };
    for (let rank = 0, last = Math.max(-1, ...list.map(p => p.rank)); rank <= last; rank++) {
      const row = list.filter(p => p.rank === rank), who = line.splice(0, row.length);
      if (b.shape === 'square') for (const p of row) { const d = (u: Person) => Math.hypot(side(u) - p.left, ahead(u) - p.ahead), u = who.reduce((a, c) => (d(c) < d(a) ? c : a), who[0]); if (!u) break; who.splice(who.indexOf(u), 1); const [x, z] = spot(p, b.at[0], b.at[2], b.yaw), h = room(x, z, .3); if (h) give(u, h, p.turn); else line.push(u); }
      else { row.sort((p, q) => p.left - q.left); who.sort((p, q) => side(p) - side(q) || p.i - q.i).forEach((u, i) => { const [x, z] = spot(row[i], b.at[0], b.at[2], b.yaw), h = room(x, z, .3); if (h) give(u, h, 0); else line.push(u); }); }
    }
    // whoever is left over stands as close by as there is room
    for (const u of line) {
      let h: V3 | null = null; for (let r = .8; r < 7 && !h; r += .4) for (let k = 0; k < 24 && !h; k++) h = room(b.at[0] + r * Math.sin(b.yaw + Math.PI + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 12), b.at[2] + r * Math.cos(b.yaw + Math.PI + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 12));
      if (h) give(u, h, 0);
    }
    return got;
  }

  /** Runs before everyone moves. */
  before() {
    const us = this.us, t = us.sim.tick;
    for (const b of [...this.list]) {
      const was = b.men.length; b.men = b.men.filter(u => !u.b.gone && u.state !== 'down'); if (!b.men.length) { this.list.splice(this.list.indexOf(b), 1); continue; }
      if (b.men.length < was) b.close = t + 90; // the gap is open for a moment
      if (b.close && t >= b.close) { b.close = 0; if (!b.men.some(u => called(us, u))) { const got = this.arrange(b), out = b.men.filter(u => !got.includes(u)); if (out.length) this.leave(out); } }
      // whoever is nearly there walks slower, so they arrive together
      const go = b.men.filter(u => u.mem.march && able(u) && !u.climb && u.path.length && u.state === 'return'), way = new Map(go.map(u => [u, Math.max((u.path.length - u.pi) * CELL, Math.hypot(u.home[0] - u.x, u.home[2] - u.z))]));
      if (go.length > 1) { const all = [...way.values()].sort((p, q) => p - q), far = Math.min(all[all.length - 1], all[all.length >> 1] + 4); for (const [u, d] of way) if (d < far - .5) u.slow *= clamp(1 - (far - d - .5) * .4, .35, 1); }
      for (const u of b.men) {
        const stand = u.mem.job === 'post' && able(u) && !u.climb && !u.leap && !u.engine && !called(us, u) && Math.hypot(u.home[0] - u.x, u.home[2] - u.z) < .9 && Math.abs(us.feet(u) - u.home[1]) < .5;
        if (stand) { u.seat = u.home; u.mem.stood = 1; } else if (u.mem.stood) { u.mem.stood = 0; u.seat = null; }
      }
    }
  }
}
