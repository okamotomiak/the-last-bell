// Engines that roll: the ram and the siege tower. They go straight at what they chose, and whatever lies in the way stops them.
import { hitStone, resistance, wallStone } from './stoneBreach.ts';
import { ramWear } from './timberBreach.ts';
import { inRect, label, type V3 } from './model.ts';
import { add, arr, clamp, dist, qo, rot, sub, v, wrap, yawQ } from './math.ts';
import { rise, WHEELS } from './hills.ts';
import { ENGINE, HZ, SETTLE } from './tune.ts';
import { CELL, type NavLink } from './nav.ts';
import { isPiece, isRigid, isWooden, type Body } from './sim.ts';
import type { Engine, Engines, Lane } from './engines.ts';
import { APART, backOf, INNER, SILL } from './bastion-plan.ts';
import { towerBuild, isTower } from './belfry.ts';
import { beside, type Gap } from './widening.ts';

/** Where it is going. `to` is the spot on the wall face, `land` where people come down behind it. */
export interface Course { phase: 'idle' | 'turn' | 'go' | 'stuck' | 'work' | 'back' | 'done'; who: string; to: V3; yaw: number; top: number; land: V3 | null; since: number; told: string; left: number; lost: number; /** The line a ram drives on along once the log meets nothing more but the bell is still shut off: through what it broke, to the next wall. */ on?: number | null; /** The hole a ram has made. It goes on to what stands beside it. */ gap?: Gap; /** Where it backs to, to come at the next piece square on. */ slip?: V3; /** the piece it has backed away for */ squared?: string }
interface Hit { handle?: number; d: number; b: Body | null; name: string }
/** half widths and heights checked ahead, stopping gap, metres a second */
/** How much of its width an engine needs firm ground under, where a moat was filled up. A ram gets over one section if it comes straight at it. */
const TRACK = 0.72;
export const MOVE = { ram: { hw: 1.35, hi: 2, gap: 0.35, speed: 0.8, push: 1.3 }, tower: { hw: 1.15, hi: 5, gap: 0.6, speed: 0.6, push: 1.1 }, /** as wide and as slow as stone makes it */ bastion: { hw: 1.65, hi: 5, gap: 0.6, speed: 0.45, push: 1.1 } };
/** A tower is for walls. What people can walk past with no more than this many metres of going round is none. */
const ROUND = 4;
/** How far past its own hole a ram looks for the next wall. */
const AHEAD = 20;
export const TURN = 0.35, SWING = 2, RAMP = 2.5, REACH = 1.1;
const still = (): Course => ({ phase: 'idle', who: '', to: [0, 0, 0], yaw: 0, top: 0, land: null, since: 0, told: '', left: 0, lost: 0 });

export class Roll {
  E: Engines;
  constructor(E: Engines) { this.E = E; }
  private get S() { return this.E.sim; }
  /** A taller tower looks as far up, and is as much wider, as it was built. */
  private M(e: Engine): typeof MOVE.tower { const m = MOVE[e.type as keyof typeof MOVE], t = this.tall(e); return t?.rises ? { ...m, hw: m.hw + (t.dims[0] - ENGINE[e.type].dims[0]) / 2, hi: m.hi + t.rises } : m; }
  private tall(e: Engine) { return isTower(e.type) ? towerBuild(e.type, e.b.storeys) : undefined; }
  private yaw(e: Engine) { const f = rot(this.S.rotation(e.b), [0, 0, 1]); return Math.atan2(f[0], f[2]); }
  private nose(e: Engine, yaw: number): V3 { const p = this.S.pos(e.b), d = e.b.dims, x = p[0] + Math.sin(yaw) * d[2] / 2, z = p[2] + Math.cos(yaw) * d[2] / 2; return [x, this.S.s.hills ? rise(this.S.s, x, z) : p[1] - d[1] / 2, z]; }
  /** How far the land climbs in each metre, over the next L metres. */
  private climb(n: V3, yaw: number, L: number) { return this.S.s.hills ? (rise(this.S.s, n[0] + Math.sin(yaw) * L, n[2] + Math.cos(yaw) * L) - n[1]) / L : 0; }

  // ---- moving ----
  drive(e: Engine) {
    const S = this.S, c = (e.course ??= still()), M = this.M(e); let speed = 0, turn = 0;
    if (S.tick > SETTLE && (e.rate || c.phase === 'back')) {
      if (c.phase === 'idle') { if (S.tick >= c.since) this.plan(e, c); }
      else if (c.phase === 'turn') { const d = wrap(c.yaw - this.yaw(e)); if (Math.abs(d) < 0.015) this.go(e, c, c.slip ? 'back' : 'go'); else turn = clamp(d * 4, -TURN, TURN) * e.rate; }
      else if (c.phase === 'go') { speed = M.speed * e.rate * (e.b.lost! & 4 ? 0.5 : 1); turn = clamp(wrap(c.yaw - this.yaw(e)) * 2, -0.2, 0.2); if (S.tick % 6 === 0) this.watch(e, c); if (c.phase !== 'go') speed = 0; else speed = Math.min(speed, 0.15 + c.left * 1.5); }
      else if (c.phase === 'stuck') { if (S.tick % 30 === 0) this.stuck(e, c); }
      else if (c.phase === 'work') { if (e.type === 'ram') this.swing(e, c); else this.lower(e, c); }
      else if (c.phase === 'back') { speed = -0.6; const p = S.pos(e.b); if (c.slip ? S.tick - c.since > 900 || (c.slip[0] - p[0]) * Math.sin(c.yaw) + (c.slip[2] - p[2]) * Math.cos(c.yaw) > 0 : S.tick - c.since > 210) { c.slip = undefined; if (c.gap && S.units.war.widening.backed()) { this.go(e, c, 'idle'); c.lost = 0; } else this.leave(e, c); } }
    }
    this.push(e, speed, turn, c.phase === 'go' || c.phase === 'turn' || c.phase === 'back');
  }
  /** The crew lets go and joins the attack. */
  private leave(e: Engine, c: Course) { this.go(e, c, 'done'); e.need = 0; this.E.dismiss(e); }
  private go(_e: Engine, c: Course, phase: Course['phase']) { c.phase = phase; c.since = this.S.tick; }
  /** Wheels: free along, stiff across, braked when parked. Rapier keeps the old friction on a resting contact, so grip is done here, not by changing the collider.
   *  The shove is limited to what a crew can give, so it never bulldozes a wall. */
  private push(e: Engine, speed: number, turn: number, rolling: boolean) {
    const S = this.S, rb = e.b.rb; if (rb.isSleeping() && !rolling) return; if (rot(S.rotation(e.b), [0, 1, 0])[1] < 0.9) return;
    const y = this.yaw(e), s = Math.sin(y), k = Math.cos(y), lv = rb.linvel(), m = rb.mass(), along = lv.x * s + lv.z * k, side = lv.x * k - lv.z * s, grip = (m * S.T.gravity * S.grip(0.8)) / HZ, cap = rolling ? (m * this.M(e).push) / HZ : grip, a = clamp((speed - along) * m, -cap, cap), b = clamp(-side * m, -grip, grip), w = rb.angvel();
    if (!rolling && Math.abs(along) + Math.abs(side) + Math.abs(w.y) < 1e-3) return;
    if (S.s.hills) { // the hands hold it on the slope: as much as the land leans, on average, under its four wheels
      const p = rb.translation(), [w, , d] = e.b.dims, g = (m * S.T.gravity) / HZ / 0.8; let gx = 0, gz = 0;
      for (const i of [-w / 2, w / 2]) for (const j of [-d / 2, d / 2]) { const x = p.x + s * j + k * i, z = p.z + k * j - s * i; gx += rise(S.s, x + 0.1, z) - rise(S.s, x - 0.1, z); gz += rise(S.s, x, z + 0.1) - rise(S.s, x, z - 0.1); }
      if (gx || gz) rb.applyImpulse({ x: gx * g, y: 0, z: gz * g }, true);
    }
    rb.applyImpulse({ x: s * a + k * b, y: 0, z: k * a - s * b }, true); rb.setAngvel({ x: w.x, y: w.y + clamp(turn - w.y, -0.05, 0.05), z: w.z }, true);
  }
  /** The first thing a box of this width meets going straight ahead from the nose: walls, rubble, beams, moats and traps. */
  private ahead(e: Engine, yaw: number, L: number, hw: number, lo: number, hi: number, wheels = true): Hit | null {
    const S = this.S, n = this.nose(e, yaw), f: V3 = [Math.sin(yaw), this.climb(n, yaw, L), Math.cos(yaw)]; let best: Hit | null = null;
    const h = S.w.castShape({ x: n[0] - f[0] * 0.1, y: n[1] + (lo + hi) / 2, z: n[2] - f[2] * 0.1 }, qo(yawQ(yaw)), v(f), new S.R.Cuboid(hw, (hi - lo) / 2, 0.04), 0, L + 0.1, true, undefined, undefined, undefined, e.b.rb, c => { if (S.hillHandles.has(c.handle)) return false; const b = S.bodyOf(c); return !(b && (b.kind === 'unit' || b.kind === 'ladder' || b.kind === 'bolt' || b.kind === 'trap' || (b.kind === 'boulder' && b.mass! < 100))); });
    if (h) { const b = S.bodyOf(h.collider) ?? null; best = { handle: h.collider.handle, d: Math.max(0, h.time_of_impact - 0.06), b, name: b ? label(b.id) : S.fortress?.section(h.collider.handle) ?? 'the rock' }; }
    if (!wheels) return best;
    for (const b of S.bodies) if (b.kind === 'trap' && b.type !== 'sand' && b.type !== 'moat' && !b.fitting && !b.gone && (b.aux < 1 || b.type === 'pit')) {
      const p = sub(S.pos(b), n), a = p[0] * f[0] + p[2] * f[2] - b.dims[2] / 2, l = Math.abs(p[0] * f[2] - p[2] * f[0]); if (a > -0.3 && a < L && l < hw * 0.8 + b.dims[0] / 2 && (!best || a < best.d)) best = { d: Math.max(0, a), b, name: label(b.id) };
    }
    const moats = S.s.moats; if (moats?.length) for (let a = 0, w = hw * (S.moats.any ? TRACK : 0.8); a < (best?.d ?? L); a += 0.2) if ([-w, 0, w].some(o => { const x = n[0] + f[0] * a + f[2] * o, z = n[2] + f[2] * a - f[0] * o; return moats.some(m => inRect(m, x, z)) && S.floor(x, z) < -0.2; })) { best = { d: a, b: null, name: 'the moat' }; break; }
    return best;
  }
  private look(e: Engine, yaw: number, L: number) { const M = this.M(e); return this.ahead(e, yaw, L, M.hw, 0.13, M.hi); }
  /** On the move: near enough, blocked, or is the target gone? */
  private watch(e: Engine, c: Course) {
    const M = this.M(e), n = this.nose(e, c.yaw), left = (c.to[0] - n[0]) * Math.sin(c.yaw) + (c.to[2] - n[2]) * Math.cos(c.yaw), h = this.look(e, this.yaw(e), Math.max(1, left + 1)), short = !!h && h.d < left - 0.9; c.left = short ? h!.d - 0.3 : Math.min(left, h?.d ?? 99) - M.gap;
    if (!h) { if (++c.lost > 5) { this.go(e, c, 'idle'); c.lost = 0; } return; } c.lost = 0;
    // The planner may have aimed at the centre of a deep timber or at a
    // piece behind it. Try the actual near face before declaring a blockage.
    if (short && isTower(e.type) && h.d <= M.gap + .03 && h.b && isPiece(h.b) && h.b.side !== 'raid') {
      const yaw = this.yaw(e), nose = this.nose(e, yaw);
      const to: V3 = [nose[0] + Math.sin(yaw) * h.d, nose[1], nose[2] + Math.cos(yaw) * h.d];
      const over = this.over(e, to, yaw);
      if (over) {
        Object.assign(c, { who: h.b.id, to, yaw, top: over.top, land: over.land });
        this.go(e, c, 'work'); e.work = 0; return;
      }
    }
    if (short) { if (h.d < 0.38 && !(h.b && !h.b.rb.isSleeping() && Math.hypot(...arr(h.b.rb.linvel())) > 0.5)) { this.go(e, c, 'stuck'); if (c.told !== h.name) { c.told = h.name; this.S.emit('blocked', e.id, `${label(e.id)} is stopped by ${h.name}`, this.S.pos(e.b), { other: h.b?.id, inferred: `It needs a clear, level path. ${h.name[0].toUpperCase() + h.name.slice(1)} lies in the way` }); } } return; }
    // broken wood under the wheels holds it a hand's breadth off the next piece: the log reaches that far
    const caught = !!c.gap && this.S.tick - c.since > 180 && Math.hypot(e.b.rb.linvel().x, e.b.rb.linvel().z) < 0.05 && h.d < REACH - 0.2;
    if (caught || h.d <= M.gap + 0.03) { this.go(e, c, 'work'); e.work = 0; }
  }
  private stuck(e: Engine, c: Course) {
    const h = this.look(e, c.yaw, 1.2); if (!h || h.d > 0.9) { this.go(e, c, 'go'); return; }
    if (h.name === 'the moat' && this.S.moats.any && this.S.units.war.filling.clears(this.moat(e, c.yaw))) { c.since = this.S.tick; return; } // others are filling it for them
    if (this.S.tick - c.since > 480) { this.plan(e, c, true); if (c.phase === 'idle') this.giveUp(e, c, `${label(e.id)} was left standing`, `${h.name} is still in the way and there is no other clear path`); }
  }
  /** The sections of moat it would have to roll over next, a little further than it can see. */
  private moat(e: Engine, yaw: number) {
    const n = this.nose(e, yaw), s = Math.sin(yaw), k = Math.cos(yaw), hw = this.M(e).hw * TRACK; let from = -1; const out = new Set<string>();
    for (let a = 0; a < 9; a += 0.2) { let wet = false; for (const o of [-hw, 0, hw]) { const r = this.S.moats.at(n[0] + s * a + k * o, n[2] + k * a - s * o); if (r) { wet = true; out.add(r.id); } } if (wet) from = from < 0 ? a : from; else if (from >= 0 || a > 2) break; }
    return this.S.moats.wet().filter(r => out.has(r.id));
  }
  giveUp(e: Engine, c: Course | null, what: string, why: string) { c ??= e.course = still(); c.phase = 'done'; e.need = 0; this.S.emit('blocked', e.id, what, this.S.pos(e.b), { inferred: why }); this.E.dismiss(e); }

  // ---- choosing ----
  private plan(e: Engine, c: Course, again = false) {
    if (c.gap && !this.S.units.war.widening.backed()) { this.leave(e, c); return; }
    const S = this.S, p = S.pos(e.b), ram = e.type === 'ram', [low, high] = this.tall(e)?.rise ?? [0, 0], out: { b: Body; p: V3; s: number }[] = [], M = this.M(e);
    if (ram && c.on != null && !c.gap) { if (this.onward(e, c, c.on)) return; c.on = null; }
    const all = this.E.throwing.standing();
    for (const b of all) {
      const q = S.pos(b), D = Math.hypot(q[0] - p[0], q[2] - p[2]), turn = Math.abs(wrap(Math.atan2(q[0] - p[0], q[2] - p[2]) - this.yaw(e))); let s = D + turn * 4; if (c.gap) { const far = beside(c.gap, q); if (far === Infinity || b.shifted || this.S.units.ladders.on(q)) continue; /* right beside the hole it would stand in front of it, so that comes last */ s = far + (far < 1.5 ? 5 : 0) + 2 * Math.abs((q[0] - p[0]) * c.gap.fz - (q[2] - p[2]) * c.gap.fx); }
      const up = Math.abs(rot(S.rotation(b), [0, 1, 0])[1]), tall = b.kind === 'log' ? b.dims[1] / 2 * up + b.dims[0] : b.dims[1] / 2;
      if (ram) {
        const g = rise(S.s, q[0], q[2]);
        if (q[1] - tall - g > 1.2 || q[1] + tall - g < 0.8) continue;
        // A gate is still first choice. For a wall, weigh the remaining blows
        // against the distance to each possible breach.
        if (b.kind === 'gate') s -= 100;
        else if (b.kind === 'log') s += ((1 - b.wear) / ramWear(b) - 1 / .34) * S.T.woodStrength - b.wear;
        else if (isWooden(b)) s += ((1 - b.wear) / ramWear(b) - (1 - b.wear) / .34) * S.T.woodStrength - b.wear * 4; // a great block holds longer than a board
        else if (wallStone(b)) s += 4 + resistance(S, b, .14 * e.rate).work / .14;
        else s += 12 - b.wear * 8;
      }
      else { const top = q[1] + tall - rise(S.s, q[0], q[2]); if (top < low || top > high || isRigid(b)) continue; }
      out.push({ b, p: q, s });
    }
    out.sort((a, b) => a.s - b.s); let spare: Course | null = null, litter: Course | null = null;
    for (const t of out.slice(0, 24)) {
      // at a gap it goes for the far side of the next gate, so as to stand less in the way of those going in
      if (c.gap && t.b.kind === 'gate') { const g = c.gap, out = 0.6 * Math.sign((t.p[0] - g.x) * g.fz - (t.p[2] - g.z) * g.fx); t.p = [t.p[0] + g.fz * out, t.p[1], t.p[2] - g.fx * out]; }
      const back = c.gap && c.squared !== t.b.id && this.slip(e, c.gap, t.p); if (back === 'none') continue;
      if (!ram && this.past(t.p, Math.atan2(t.p[0] - p[0], t.p[2] - p[2]))) continue;
      const yaw = Math.atan2(t.p[0] - p[0], t.p[2] - p[2]), n = this.nose(e, yaw), far = (t.p[0] - n[0]) * Math.sin(yaw) + (t.p[2] - n[2]) * Math.cos(yaw), h = this.look(e, yaw, far + 0.5); if (!h) continue;
      const short = !h.b || h.b.kind === 'trap' || h.b.side === 'raid' || (h.d < far - 1.1 && !(c.gap && h.b === t.b));
      // bits of the last one lie before the next: they are broken up first
      if (short && c.gap && h.b?.shifted && isPiece(h.b) && beside(c.gap, S.pos(h.b)) < Infinity) { const k: Course = { ...still(), phase: 'turn', who: t.b.id, to: [n[0] + Math.sin(yaw) * h.d, n[1], n[2] + Math.cos(yaw) * h.d], yaw, since: S.tick, left: h.d - M.gap }; if (t.b.kind === 'gate') { Object.assign(c, k); this.said(e, c); return; } litter ??= k; }
      if (short) { if (!again && !c.gap && h.b?.side !== 'raid' && h.name !== 'the rock') litter ??= { ...still(), phase: 'turn', who: t.b.id, to: [n[0] + Math.sin(yaw) * far, n[1], n[2] + Math.cos(yaw) * far], yaw, since: S.tick, left: far }; continue; }
      if (back) { Object.assign(c, still(), { phase: 'turn', who: t.b.id, to: t.p, yaw: Math.atan2(p[0] - back[0], p[2] - back[2]), since: S.tick, told: c.told, slip: back, squared: t.b.id }); this.said(e, c); return; }
      const to: V3 = [n[0] + Math.sin(yaw) * h.d, n[1] + this.climb(n, yaw, h.d || 1) * h.d, n[2] + Math.cos(yaw) * h.d], k: Course = { ...still(), phase: 'turn', who: t.b.id, to, yaw, since: S.tick, told: c.told, left: h.d - M.gap };
      if (ram) { Object.assign(c, k); this.said(e, c); return; }
      const over = this.over(e, to, yaw); if (!over) continue; k.top = over.top; k.land = over.land; if (over.open) { Object.assign(c, k); this.said(e, c); return; } spare ??= k;
    }
    // A gate is still the first choice. A crew with a clear run to the
    // curtain wall can batter it, or dock a siege tower on its walk.
    if (S.fortress && !spare) for (const t of S.fortress.targets(p, false)) {
      if (c.gap && beside(c.gap, t.p, 3) === Infinity) continue; // towers stand out from the wall between them
      const yaw = Math.atan2(t.p[0] - p[0], t.p[2] - p[2]), n = this.nose(e, yaw);
      const h = this.look(e, yaw, Math.hypot(t.p[0] - n[0], t.p[2] - n[2]) + 0.5);
      // stones that fell out of the wall lie before the rest of it, and one blow each clears them away
      const fallen = !!c.gap && !!h?.b?.parent?.startsWith('masonry-');
      if (!h || (h.name !== t.target && !fallen && !(ram && h.name.startsWith('masonry-') && Math.abs(t.p[0]-p[0])<0.75))) continue;
      const to: V3 = [n[0] + Math.sin(yaw) * h.d, n[1] + this.climb(n, yaw, h.d || 1) * h.d, n[2] + Math.cos(yaw) * h.d];
      const over = ram ? null : this.over(e, to, yaw);
      if (!ram && !over) continue;
      Object.assign(c, still(), { phase: 'turn', who: fallen ? t.target : h.name, to, yaw, since: S.tick, left: h.d - M.gap, top: over?.top ?? 0, land: over?.land ?? null });
      this.said(e, c); return;
    }
    spare ??= litter; // nothing clear: they set out all the same, and find out what stops them
    if (spare) { Object.assign(c, spare); this.said(e, c); return; }
    c.phase = 'idle'; c.since = S.tick + 60; c.lost++;
    if (c.gap) { if (c.lost > 3) { S.emit('reroute', e.id, `${label(e.id)} has opened the wall as wide as it can`, p, { inferred: 'Its crew joins the attack' }); this.leave(e, c); } return; }
    if (c.lost > 10) this.giveUp(e, c, `${label(e.id)} has nothing to ${ram ? 'break' : 'climb'}`, ram ? 'No gate or wall it can get at' : 'No wall of the right height with a clear path to it and room behind');
  }
  /** A ram that came at the next piece from where it stands would lie across the hole it has made. Where to back to, so that it comes at it square on, or null when it is near enough in line already. 'none' when it has no room to. */
  private slip(e: Engine, g: Gap, to: V3): V3 | 'none' | null {
    const S = this.S, n = S.nav, p = S.pos(e.b), off = (to[0] - p[0]) * g.fz - (to[2] - p[2]) * g.fx, back = clamp(Math.abs(off) * 1.2, 1, 4); if (Math.abs(off) < 1.2) return null;
    const q: V3 = [p[0] + g.fz * off - g.fx * back, p[1], p[2] - g.fx * off - g.fz * back], c = n.cell(q[0] - g.fx * 1.5, q[2] - g.fz * 1.5); return c < 0 || n.blocked[1][c] || Math.abs(n.height[c] - (p[1] - e.b.dims[1] / 2)) > 0.3 ? (Math.abs(off) > 2.2 ? 'none' : null) : q;
  }
  /** Whether this only stands about, a brazier on its stand or a lone post, and the ground behind it is as good as reached already on foot. */
  private past(to: V3, yaw: number): boolean {
    const n = this.S.nav, fx = Math.sin(yaw), fz = Math.cos(yaw), g = rise(this.S.s, to[0], to[2]), free = (way: number): [number, number] | null => { for (let a = 0.4; a < 4.5; a += 0.2) { const x = to[0] + fx * a * way, z = to[2] + fz * a * way, c = n.cell(x, z); if (c < 0) return null; if (!n.blocked[1][c] && Math.abs(n.height[c] - g) < 0.7) return [x, z]; } return null; };
    const a = free(-1), b = free(1); if (!a || !b) return false; const r = n.path(a[0], a[1], b[0], b[1], 0.4, 1, 7, { fear: 0, links: false }); return r.ok && r.cost * CELL < Math.hypot(b[0] - a[0], b[1] - a[1]) + ROUND;
  }
  private said(e: Engine, c: Course) { c.lost = 0; this.S.emit('reroute', e.id, `${label(e.id)} is making for ${label(c.who)}`, this.S.pos(e.b), { other: c.who }); }
  /** Height of the wall at a face, and the first place behind it where someone can come down. */
  private over(e: Engine, to: V3, yaw: number): { top: number; land: V3; open: boolean } | null {
    const S = this.S, f = [Math.sin(yaw), Math.cos(yaw)], n = S.nav, B = S.s.bell, g = rise(S.s, to[0], to[2]), [low, high] = this.tall(e)!.rise, eye = Math.max(7, high + 1.4), down = (x: number, z: number) => { const h = S.w.castRay(new S.R.Ray({ x, y: eye + g, z }, { x: 0, y: -1, z: 0 }), eye + 3, true, undefined, undefined, undefined, undefined, c => { const b = S.bodyOf(c); return !(b && (b.kind === 'unit' || b.kind === 'trap' || b.side === 'raid')); }); return h ? eye + g - h.timeOfImpact : -9; };
    const top = Math.max(down(to[0] + f[0] * 0.12, to[2] + f[1] * 0.12), down(to[0] + f[0] * 0.25, to[2] + f[1] * 0.25), down(to[0] + f[0] * 0.4, to[2] + f[1] * 0.4)); if (top - g < low || top - g > high) return null;
    let spare: { top: number; land: V3; open: boolean } | null = null, level = 99;
    for (let a = 0.4; a < 4.5; a += 0.2) {
      const x = to[0] + f[0] * a, z = to[2] + f[1] * a, c = n.cell(x, z); if (c < 0) break; const y = down(x, z); if (y > top + 1) break;
      if (n.blocked[1][c] || Math.abs(y - n.height[c]) > 0.3 || y < -0.3 || Math.abs(y - level) < 0.4) continue; level = y;
      // the wall walk will do if stairs or a deck lead on from it, otherwise it has to be the ground behind
      const land: V3 = [n.x(c), n.height[c], n.z(c)], open = n.path(land[0], land[2], B[0], B[2], 1.05, 0, 1, { links: false, fear: 0 }).ok; if (open) return { top, land, open }; if (y < top - 0.8) spare ??= { top, land, open };
    }
    return spare;
  }

  // ---- the ram ----
  private swing(e: Engine, c: Course) {
    const S = this.S, M = this.M(e); e.work += e.rate / (SWING * HZ); e.b.aux = clamp(e.work, 0, 1); if (e.work < 1) return; e.work = 0; e.b.aux = 0;
    const yaw = this.yaw(e), f: V3 = [Math.sin(yaw), 0, Math.cos(yaw)], n = this.nose(e, yaw); let h = this.ahead(e, yaw, REACH, 0.3, 0.65, 1.35, false); e.shots++;
    // the log meets nothing, yet the frame is held up by what stands beside it: a gate set back between its posts
    if (!h) { if (!c.gap) { if (this.through(e, c)) { c.on = null; return; } c.on = yaw; } h = this.ahead(e, yaw, M.gap + 0.3, M.hw, 0.13, M.hi, false); } const fell = !!c.gap && this.fell(c.who); if (!h) { this.go(e, c, fell ? 'back' : 'idle'); return; }
    if (fell && h.b?.shifted) { this.go(e, c, 'back'); return; } // what is left are bits on the ground, and the ram stands in the way
    const at: V3 = [n[0] + f[0] * h.d, n[1] + 1, n[2] + f[2] * h.d], power = 1300 * e.rate;
    if (!h.b) {
      if (h.handle === undefined || !S.fortress?.struckByRam(h.handle, at, power, e.id)) this.go(e, c, 'idle');
      return;
    }
    const b = h.b; S.emit('chop', e.id, `${label(e.id)} struck ${label(b.id)}`, at, { other: b.id, power });
    for (const u of S.units.list) if (!u.b.gone && u.side === 'home') { const p = sub(S.units.at(u), at), a = p[0] * f[0] + p[2] * f[2], l = Math.abs(p[0] * f[2] - p[2] * f[0]); if (a > 0 && a < 1 && l < 0.7 && Math.abs(p[1]) < 1.2) S.units.push(u, f, 3.6, e.id); }
    if (!isRigid(b)) b.rb.applyImpulseAtPoint(v([f[0] * power, 0, f[2] * power].map(x => x * (isWooden(b) ? 0.3 : 1)) as V3), v(at), true);
    // and what already broke out of the wall does not hold up a ram on its way through
    if (b.parent?.startsWith('masonry-') || (c.on != null && b.shifted && wallStone(b) && b.parent)) {
      S.emit('fracture',b.id,'The ram crushed a loose stone',at,{other:e.id,power});
      S.remove(b);
    } else if (wallStone(b)) hitStone(S, b, .14 * e.rate, e.id, 'Battered', at);
    else if (b.kind === 'engine') { const o = this.E.find(b.id); if (o) this.E.damage(o, 0.5, e.id, 'Battered'); } else S.damage(b, (isRigid(b) ? 0.145 / S.T.woodStrength : isWooden(b) ? ramWear(b) / S.T.woodStrength : 0.14 / S.T.stoneStrength) * e.rate, e.id, 'Battered', at);
  }
  /** Straight on through its own hole. What its frame would catch on is broken first, and after that it is the next wall. */
  private onward(e: Engine, c: Course, yaw: number): boolean {
    const S = this.S, M = this.M(e), n = this.nose(e, yaw), h = this.look(e, yaw, AHEAD); if (!h?.b || h.b.frame || h.b.side === 'raid' || h.b.kind === 'trap') return false;
    const who = h.b.id, fresh = c.who !== who; Object.assign(c, still(), { phase: 'turn', who, to: [n[0] + Math.sin(yaw) * h.d, n[1] + this.climb(n, yaw, h.d || 1) * h.d, n[2] + Math.cos(yaw) * h.d], yaw, since: S.tick, told: c.told, left: h.d - M.gap, on: yaw }); if (fresh) this.said(e, c); return true;
  }
  /** What it went for no longer stands there. */
  private fell(who: string) { const b = this.S.body(who); return b ? !!b.gone || b.shifted : !this.S.fortress?.targets([0, 0, 0], false).some(t => t.target === who); }
  /** Nothing left in front of the log. Either the way is open and the ram backs off to let people by, or there is more to break. */
  private through(e: Engine, c: Course): boolean {
    const S = this.S, yaw = this.yaw(e), n = this.nose(e, yaw), B = S.s.bell, way = (x: number, z: number) => S.nav.path(x, z, B[0], B[2], 1.05, 0, 1, { fear: 0 }), r = way(n[0] + Math.sin(yaw) * 0.5, n[2] + Math.cos(yaw) * 0.5), u = S.units.find(e.crew[0]);
    // a corner between the rubble and the ram itself, which rolls back out of it: ask from where the crew stands instead
    const ok = r.ok || (r.cells.length < 4 && !!u && way(u.x, u.z).ok);
    if (ok) { S.emit('breach', e.id, `${label(e.id)} broke through at ${label(c.who.replace(/[a-z]+$/, ''))}`, n, { other: c.who }); c.gap = { x: n[0] + Math.sin(yaw) * .5, z: n[2] + Math.cos(yaw) * .5, fx: Math.sin(yaw), fz: Math.cos(yaw) }; this.go(e, c, 'back'); } return ok;
  }

  // ---- the tower ----
  private lower(e: Engine, c: Course) {
    const S = this.S; e.b.aux = Math.min(1, e.b.aux + e.rate / (RAMP * HZ)); if (e.b.aux < 1) return;
    const o = this.over(e, c.to, c.yaw); if (!o) { e.b.aux = 0; this.go(e, c, 'idle'); return; } c.top = o.top; c.land = o.land; this.go(e, c, 'done'); e.need = 0;
    e.b.col.setCollisionGroups(S.s.hills ? WHEELS - 1 : 0xfffffffe); // climbers pass inside it
    this.E.dismiss(e); this.linkUp(e, c);
    S.emit('docked', e.id, `${label(e.id)} lowered its ramp onto the wall`, [c.to[0], c.top, c.to[2]], { other: c.who });
  }
  /** Rear ground cell, up inside, over the ramp and down behind the wall. */
  private linkUp(e: Engine, c: Course): boolean {
    const S = this.S, n = S.nav, p = S.pos(e.b), q = S.rotation(e.b), [, h, d] = e.b.dims, f: V3 = [Math.sin(c.yaw), 0, Math.cos(c.yaw)], floor = p[1] - h / 2, tall = this.tall(e)!, BACK = backOf(tall.rises), GALLERY = tall.deck, top = c.top + 0.04, spot = (x: number, y: number, z: number): V3 => { const a = add(p, rot(q, [x, 0, z])); return [a[0], y, a[2]]; };
    let a = -1; for (const [x, z] of [[0, 0.5], [0.4, 0.5], [-0.4, 0.5], [0, 0.8], [0.7, 0.8], [-0.7, 0.8], [0, 1.2]]) { const s = spot(x, 0, -d / 2 - z), k = n.cell(s[0], s[2]); if (k >= 0 && !n.blocked[1][k]) { a = k; break; } }
    const L = c.land!, b = n.cell(L[0], L[2]); if (a < 0 || b < 0 || n.blocked[1][b]) return false;
    const via: V3[] = [[n.x(a), n.height[a], n.z(a)], ...(e.type === 'bastion' // up the ladder at the back, in where the grate was, up the next ladder and out through the gallery
        ? [spot(0, floor + 0.05, BACK), spot(0, floor + SILL, BACK), spot(0, floor + SILL, INNER), spot(0, floor + GALLERY, INNER), spot(0, floor + GALLERY, d / 2)]
        : [spot(0, floor + 0.3, -d / 2 + 0.3), spot(0, top, -d / 2 + 0.7), spot(0, top, d / 2)]), [c.to[0] + f[0] * 0.2, top, c.to[2] + f[2] * 0.2], [L[0], top, L[2]], [L[0], L[1], L[2]]].filter((x, i, A) => !i || dist(x as V3, A[i - 1] as V3) > 0.06) as V3[];
    let run = 0; for (let i = 1; i < via.length; i++) run += dist(via[i], via[i - 1]);
    const link: NavLink = { id: e.id, a, b, cost: (run / CELL) * 1.3, via, rate: 1.4, ...(e.type === 'bastion' && { most: 1, apart: APART, yaw: c.yaw }) }; this.unlink(e); n.links.push(link); S.navChangedAt = S.tick; return true;
  }
  unlink(e: Engine) { const n = this.S.nav, k = n.links.findIndex(l => l.id === e.id); if (k >= 0) { n.links.splice(k, 1); this.S.navChangedAt = this.S.tick; } }
  /** Keeps the way over honest as the wall and the rubble change. */
  keepLink(e: Engine) {
    const c = e.course, S = this.S; if (c?.phase !== 'done' || !c.land || S.tick % 30 !== e.i % 30) return;
    // a tower that gave up has its ramp up, and one shoved off the wall no longer reaches it
    const tip = this.nose(e, this.yaw(e)); if (e.b.aux < 1 || Math.hypot(tip[0] - c.to[0], tip[2] - c.to[2]) > this.M(e).gap + 0.6) { this.unlink(e); return; }
    const have = S.nav.links.find(l => l.id === e.id), o = this.over(e, c.to, c.yaw), n = S.nav;
    if (!o || Math.abs(o.top - c.top) > 0.5) { this.unlink(e); return; } c.top = o.top; const b = n.cell(o.land[0], o.land[2]); if (have && have.b === b && !n.blocked[1][have.a]) return; c.land = o.land; if (!this.linkUp(e, c)) this.unlink(e);
  }
  /** People keep out of the path of anything rolling. */
  lanes(): Lane[] {
    return this.E.list.filter(e => e.alive && e.course?.phase === 'go' && !e.course.gap).map(e => { const c = e.course!, M = this.M(e); return { id: e.id, side: e.side, from: this.S.pos(e.b), to: c.to, r: M.hw + 0.3, flat: true, eta: this.S.tick + Math.round((Math.max(0, c.left) / M.speed) * HZ) }; });
  }
}
