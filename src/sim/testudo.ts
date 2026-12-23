// The testudo: six or more shield bearers lock shields just before arrow range and walk in as one block, others sheltered in the middle.
// The block itself walks the route. Everyone in it has a standing place that moves along, as crews have behind a ram.
import { label, type V3 } from './model.ts';
import { clamp, wrap } from './math.ts';
import { CELL } from './nav.ts';
import { ANIM, HZ } from './tune.ts';
import { LOCK, type Lock } from './shields.ts';
import { able, type Person, type Units } from './units.ts';
import { prey } from './raiders.ts';

/** left and ahead of the middle of the block. lock is how the shield is held there, none for the sheltered. */
export interface Slot { left: number; ahead: number; lock: Lock | null }
interface Block { x: number; z: number; yaw: number; files: number; place: Map<Person, Slot>; path: number[]; pi: number; routed: number; since: number; marching: boolean; /** when someone last came or went */ changed: number; /** close the gap at this tick */ close: number; lost: number[]; /** who found it */ id: string }

export const FEWEST = 6, FILE = 0.72, RANK = 0.74, SNUG = 0.64;
const MOST = 16, HOLD = 5, REACH = 9, SIGHT = 27, SPEED = 1.15, TURN = 0.7;
/** Who is let into the middle, the most wanted first. Ladders are longer than the block. */
const SHELTERED = ['captain', 'axeman', 'mason', 'torch', 'footman'];

/** Places for so many bearers and guests: a front, closed sides, and lids behind, each lid long enough to cover the one ahead as well. */
export function layout(bearers: number, guests: number): { files: number; slots: Slot[] } {
  const files = bearers >= 10 ? 4 : 3, rows: (Lock | null)[][] = [Array(files).fill('front')]; let left = bearers - files;
  while (left > 0) {
    if (guests > 0 && left >= files + 2) { const inside = Array.from({ length: files - 2 }, (_, i): Lock | null => (i < guests ? null : 'lid')); rows.push(['left', ...inside, 'right']); left -= files - inside.filter(l => !l).length; guests -= files - 2; const n = Math.min(left, files); rows.push(['left', ...Array(Math.max(0, n - 2)).fill('lid'), 'right']); left -= Math.max(2, n); }
    else { const n = Math.min(left, files); rows.push(n < 3 ? n === 1 ? ['lid'] : ['left', 'right'] : ['left', ...Array(n - 2).fill('lid'), 'right']); left -= n; }
  }
  // the sheltered stand closer, so the lids behind them reach over
  const slots: Slot[] = [], back: number[] = []; rows.forEach((row, r) => back.push(r ? back[r - 1] + (row.includes(null) || rows[r - 1].includes(null) ? SNUG : RANK) : 0));
  rows.forEach((row, r) => row.forEach((lock, i) => slots.push({ left: ((row.length - 1) / 2 - i) * (row.length === 2 && files > 2 ? 1 : FILE), ahead: back[rows.length - 1] / 2 - back[r], lock })));
  return { files, slots };
}

export class Testudos {
  list: Block[] = []; private of = new Map<Person, Block>(); private us: Units;
  constructor(us: Units) { this.us = us; }
  has(u: Person) { return this.of.has(u); }

  before() {
    const S = this.us.sim, t = S.tick;
    if (t % 20 === 9) this.gather();
    for (const b of [...this.list]) this.walk(b);
  }
  /** Fit to stand in a block: nothing else to do, and not running or shaken. */
  private free(u: Person, bearer: boolean) {
    const j = u.mem.job, r = u.resolve?.reaction?.kind;
    return u.side === 'raid' && able(u) && !this.of.has(u) && (bearer ? u.type === 'shield' : SHELTERED.includes(u.type)) && !u.engine && !u.seat && !u.mem.load && !u.mem.turn && !u.via && u.state !== 'retreat' && u.state !== 'capture' && u.state !== 'dodge' && r !== 'hesitate' && r !== 'regroup'
      && u.hold < 8 && u.limp > 0.6 && this.us.sim.tick > Number(u.mem.lone ?? -1) && (!j || j === 'go' || j === 'muster' || j === 'screen');
  }
  /** Where the band is heading, if there is a place to walk to at all. */
  private goal(u: Person): [number, number, number] | null {
    const W = this.us.war, B = this.us.sim.s.bell; if (W.reach(u)) return [B[0], B[2], 1.05];
    return W.plan.kind === 'chop' || W.plan.kind === 'ladder' ? [W.plan.x, W.plan.z, 1.6] : null;
  }
  private gather() {
    const us = this.us, W = us.war, n = us.sim.nav; if (!W.eyes.length) return;
    const idle = us.list.filter(u => this.free(u, true));
    while (idle.length >= FEWEST) {
      const lead = idle.shift()!, near = idle.filter(u => Math.hypot(u.x - lead.x, u.z - lead.z) < REACH && W.at(u) === W.at(lead)).sort((a, b) => Math.hypot(a.x - lead.x, a.z - lead.z) - Math.hypot(b.x - lead.x, b.z - lead.z)).slice(0, MOST - 1);
      if (near.length + 1 < FEWEST) continue; const men = [lead, ...near], x = men.reduce((s, u) => s + u.x, 0) / men.length, z = men.reduce((s, u) => s + u.z, 0) / men.length;
      if (!W.eyes.some(e => Math.hypot(e.x - x, e.z - z) < SIGHT) || this.list.some(b => Math.hypot(b.x - x, b.z - z) < 4)) continue;
      const g = this.goal(lead); if (!g) continue; const r = n.path(x, z, g[0], g[1], g[2], 1, 7), half = this.half(men.length), i = r.cells.findIndex(c => W.wall[c % n.n] >= half);
      if (i < 0 || this.room(r.cells, i, half) * CELL < 5) continue; // too short a way to be worth it
      const c = r.cells[i], q = r.cells[Math.min(r.cells.length - 1, i + 8)], b: Block = { x: n.x(c), z: n.z(c), yaw: Math.atan2(n.x(q) - n.x(c), n.z(q) - n.z(c)), files: 3, place: new Map(), path: r.cells, pi: i, routed: us.sim.tick, since: us.sim.tick, marching: false, changed: us.sim.tick, close: 0, lost: [], id: lead.id };
      this.list.push(b); for (const u of men) { b.place.set(u, { left: 0, ahead: 0, lock: null }); this.of.set(u, b); if (u !== lead) idle.splice(idle.indexOf(u), 1); } this.arrange(b);
      us.sim.emit('muster', lead.id, 'Shield bearers lock their shields into a testudo', [b.x, 0, b.z], { inferred: 'Archers are in range', testudo: 'forms' });
    }
  }
  private half(men: number) { return ((men >= 10 ? 4 : 3) * FILE) / 2 + 0.25; }
  /** How many cells of the route from i on are wide enough. */
  private room(path: number[], i: number, half: number) { const n = this.us.sim.nav, W = this.us.war; let k = i; while (k < path.length && W.wall[path[k] % n.n] >= half && (k === i || Math.abs(n.height[path[k]] - n.height[path[k - 1]]) < 0.3)) k++; return k - i; }

  /** Gives everyone a place, nearest first, and lets in whoever stands close and has nothing better to do. */
  private arrange(b: Block) {
    const us = this.us, near = (u: Person) => Math.hypot(u.x - b.x, u.z - b.z), men = [...b.place.keys()], bearers = men.filter(u => u.type === 'shield'), guests = men.filter(u => u.type !== 'shield');
    const join = (bearer: boolean, r: number) => us.list.filter(u => near(u) < r && this.free(u, bearer) && us.war.at(u) === us.war.ground(b.x, b.z)).sort((p, q) => (bearer ? 0 : SHELTERED.indexOf(p.type) - SHELTERED.indexOf(q.type)) || near(p) - near(q));
    for (const u of join(true, b.marching ? 3.5 : REACH)) if (bearers.length < MOST) bearers.push(u);
    for (const u of join(false, b.marching ? 3.5 : REACH)) if (guests.length < 6) guests.push(u);
    const { files, slots } = layout(bearers.length, guests.length), si = Math.sin(b.yaw), co = Math.cos(b.yaw), were = b.place.size; b.files = files; const old = new Set(b.place.keys()); b.place.clear();
    for (const s of slots) {
      const from = s.lock ? bearers : guests; if (!from.length) continue; const [x, z] = [b.x + s.left * co + s.ahead * si, b.z - s.left * si + s.ahead * co];
      const u = s.lock ? from.reduce((p, q) => (Math.hypot(q.x - x, q.z - z) < Math.hypot(p.x - x, p.z - z) ? q : p)) : from[0]; from.splice(from.indexOf(u), 1); b.place.set(u, s); this.of.set(u, b); old.delete(u);
    }
    for (const u of old) this.release(u); if (b.place.size !== were) b.changed = us.sim.tick; b.close = 0;
  }
  private release(u: Person, wait = 0) {
    if (!this.of.delete(u)) return; u.mem.lone = this.us.sim.tick + wait; if (u.b.gone) return; u.seat = null;
    if (able(u) && u.state !== 'retreat') { u.mem.job = ''; u.face = null; u.goal = null; u.path = []; u.ok = false; u.plannedAt = -1; u.next = this.us.sim.tick; u.state = 'wait'; u.reason = ''; }
  }
  /** Everyone for himself. */
  scatter(b: Block, why: string, loud = false) {
    const S = this.us.sim, i = this.list.indexOf(b); if (i < 0) return; this.list.splice(i, 1); const men = [...b.place.keys()]; for (const u of men) { this.release(u, 10 * HZ); if (able(u)) this.us.note(u, 'seek', why); }
    if (loud) S.emit('muster', men[0]?.id ?? b.id, 'The testudo breaks apart', [b.x, 0, b.z], { inferred: why, testudo: 'breaks' });
  }

  private walk(b: Block) {
    const us = this.us, S = us.sim, W = us.war, n = S.nav, t = S.tick, si = Math.sin(b.yaw), co = Math.cos(b.yaw); let off = 0, worst = 0;
    for (const [u, s] of [...b.place]) {
      const d = Math.hypot(b.x + s.left * co + s.ahead * si - u.x, b.z - s.left * si + s.ahead * co - u.z), r = u.resolve?.reaction?.kind, behind = d > 1.4 && b.marching;
      u.mem.adrift = behind ? Number(u.mem.adrift ?? 0) + 1 : 0;
      if (!able(u) || u.state === 'retreat' || u.engine || u.mem.load || r === 'hesitate' || r === 'regroup' || Number(u.mem.adrift) > 1.5 * HZ) { b.place.delete(u); this.release(u, HZ); if (s.lock) b.lost.push(t); b.close ||= t + 55; continue; }
      if (!behind) { off += d; worst = Math.max(worst, d); }
    }
    b.lost = b.lost.filter(k => t - k < 3 * HZ); const men = b.place.size, shields = [...b.place.keys()].filter(u => u.type === 'shield').length;
    if (shields < HOLD) return this.scatter(b, 'Too few shields left to hold together', true);
    if (b.lost.length >= Math.max(3, Math.ceil(0.3 * (shields + b.lost.length)))) return this.scatter(b, 'The shields were knocked open', true);
    if ([...b.place.keys()].some(u => W.burning(u.x, u.z, u.y - 0.9)) || W.laneAt(b.x, b.z)) return this.scatter(b, 'Getting out of the way');
    // a hole stays open for a moment before the others close it
    if (b.close ? t >= b.close : !b.marching && t % 30 === 0) this.arrange(b);
    if (!b.marching) { if ((worst < 0.45 && t - b.changed > 50) || t - b.since > 7 * HZ) {
      b.marching = true; b.path = []; const guest = [...b.place].filter(([, s]) => !s.lock).map(([u]) => u).sort((p, q) => SHELTERED.indexOf(p.type) - SHELTERED.indexOf(q.type))[0], bearer = [...b.place.keys()].find(u => u.type === 'shield')!;
      S.emit('muster', bearer.id, 'The testudo sets off', [b.x, 0, b.z], { testudo: 'marches', other: guest?.id });
    } else return; }
    const lead = b.place.keys().next().value!, g = this.goal(lead); if (!g) return this.scatter(b, 'No way in for now');
    if (!b.path.length || t - b.routed > 90 || b.routed < S.navChangedAt) { b.path = n.path(b.x, b.z, g[0], g[1], g[2], 1, 7).cells; b.pi = 0; b.routed = t; }
    while (b.pi < b.path.length - 1 && Math.hypot(n.x(b.path[b.pi]) - b.x, n.z(b.path[b.pi]) - b.z) < 0.6) b.pi++;
    // at the gap or the foot of the wall there is no room for a block: open up and go in
    const deep = Math.max(...[...b.place.values()].map(s => s.ahead)), wide = this.room(b.path, b.pi, (b.files * FILE) / 2) * CELL; if (wide < deep + 0.7) return this.scatter(b, 'Close enough, opening the shields');
    const q = b.path[Math.min(b.path.length - 1, b.pi + 4)], want = Math.atan2(n.x(q) - b.x, n.z(q) - b.z), turn = wrap(want - b.yaw); b.yaw += clamp(turn, -TURN / HZ, TURN / HZ);
    const ahead = deep + 2.6; if (W.laneAt(b.x + si * ahead, b.z + co * ahead)) return; // their own stone lands there first
    const v = SPEED * Math.max(0, Math.cos(turn)) * clamp(1.6 - (off / Math.max(1, men)) * 2.6, 0, 1); b.x += (Math.sin(want) * v) / HZ; b.z += (Math.cos(want) * v) / HZ;
  }

  /** Packed this close, whoever is hit by something heavy is thrown into the one behind. */
  bowl(u: Person, v: V3, by: string) {
    const b = this.of.get(u), L = Math.hypot(v[0], v[2]); if (!b || L < 1.5) return; let next: Person | undefined, best = 1.1;
    for (const o of b.place.keys()) { const dx = o.x - u.x, dz = o.z - u.z, d = Math.hypot(dx, dz); if (o !== u && able(o) && d < best && dx * v[0] + dz * v[2] > 0.6 * d * L) { next = o; best = d; } }
    if (next) { this.us.push(next, v, 1.6, by); this.us.topple(next, `Knocked over in the press by ${label(by)}`, by); }
  }

  /** Runs in place of their own thinking while they stand in a block. */
  hold(u: Person): boolean {
    const b = this.of.get(u), s = b?.place.get(u); if (!b || !s) return false; const us = this.us, S = us.sim;
    if ((S.tick + u.i) % 6 === 0) { const f = prey(us, u); if (f && Math.hypot(f.x - u.x, f.z - u.z) < 1.9) { this.scatter(b, `Breaking up to fight ${us.name(f)}`); return false; } }
    const si = Math.sin(b.yaw), co = Math.cos(b.yaw), x = b.x + s.left * co + s.ahead * si, z = b.z - s.left * si + s.ahead * co, d = Math.hypot(x - u.x, z - u.z), goal = { x, z, r: 0.2, why: 'Keeping in step' };
    if (d < 1.1) { u.seat = [x, 0, z]; u.goal = goal; } else { u.seat = null; us.go(u, goal, { fear: 0 }); if (!s.lock && d < 2.8) us.slip(u); } // the shields let the sheltered in
    u.stuck = 0; u.mem.jam = 0; u.mem.job = 'testudo'; u.mem.ward = null;
    // Those at the sides walk half turned, so the shield faces straight out.
    const yaw = b.yaw + (s.lock === 'left' ? Math.PI / 3 : s.lock === 'right' ? -Math.PI / 3 : 0); if (d < 1.1) u.face = [u.x + Math.sin(yaw) * 5, u.y, u.z + Math.cos(yaw) * 5]; else u.face = null;
    if (s.lock && d < 0.6) { u.pose = s.lock === 'lid' ? ANIM.roof : ANIM.wall; u.poseT = LOCK[s.lock]; }
    us.note(u, 'seek', s.lock ? (b.marching ? 'Marching in the testudo' : 'Locking shields') : `Sheltering in the testudo`); return true;
  }
}
