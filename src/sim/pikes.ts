// Pikemen. A pike reaches farther than anything else in a fist, but it points one way, takes time to swing round and is no use
// to its owner once somebody is past the point. In ranks the points of the second stand between the shoulders of the first,
// and what runs onto two or more of them stops there. See "Pikemen" in DESIGN.md.
import { guardApproach, called, post, walk } from './duty.ts';
import { strike } from './melee.ts';
import { ANIM } from './tune.ts';
import { jar, spent } from './wind.ts';
import { clamp, wrap } from './math.ts';
import { flinch } from './dornak.ts';
import { ahead, keepUp, chased, wayTo } from './chase.ts';
import { able, type Person, type Units } from './units.ts';

/** Length of the pike, how far the point is ahead of the man who holds it, and how near a foe has to be to have passed it. */
export const PIKE = 3.8, POINT = 2.75, INSIDE = 1.25;
/** The point covers this much to either side, and swings round this far in a tick. */
const ARC = .34, TURN = .02;
/** Ticks of standing still before the butt is set against the ground, and ticks from one thrust to the next. */
const SET = 40, THRUST = 66;

/** Set, with the point where he looks. */
export const braced = (us: Units, u: Person) => u.type === 'pikeman' && able(u) && !u.climb && !u.vault && !u.mem.hidden && us.sim.tick - Number(u.mem.set ?? Infinity) >= SET;
const shoulder = (us: Units, u: Person, o: Person) => o !== u && o.side === u.side && braced(us, o) && Math.abs(wrap(o.yaw - u.yaw)) < .4 && Math.abs(us.feet(o) - us.feet(u)) < .6 && Math.hypot(o.x - u.x, o.z - u.z) < 1.45;
/** He has at least one more braced pike beside or behind him. */
export const ranked = (us: Units, u: Person) => us.list.some(o => shoulder(us, u, o));
/** How far ahead of him along the pike, and how far to its left, somebody stands. */
const along = (u: Person, o: { x: number; z: number }): [number, number] => { const dx = o.x - u.x, dz = o.z - u.z, s = Math.sin(u.yaw), c = Math.cos(u.yaw); return [dx * s + dz * c, dx * c - dz * s]; };
/** Somebody braced stands before him, so his pike goes over their shoulder. */
const behind = (us: Units, u: Person) => us.list.some(o => { if (!shoulder(us, u, o)) return false; const [f, a] = along(u, o); return f > .45 && Math.abs(a) < .85; });
/** On the point of his pike, and not past it. */
export const covers = (us: Units, u: Person, o: Person, far = POINT) => { const [f, a] = along(u, o); return f > INSIDE && f < far + o.r && Math.abs(a) < Math.max(.3, f * ARC) + o.r * .5 && Math.abs(o.y - o.hh - (u.y - u.hh)) < 1.6 && us.sim.shots.sees(us.eye(u), [o.x, o.y, o.z]); };

/** How many enemy pikes point at a place, or would with half a step and a small turn. Above the points, behind the men and at their sides there are none. With `set`, only those that are braced already and on it as they are. */
export const pointed = (us: Units, side: string, x: number, z: number, y: number, set = false) => us.list.filter(k => {
  if (set && !braced(us, k)) return false; if (k.type !== 'pikeman' || k.side === side || !able(k) || k.climb || k.mem.hidden || Math.abs(us.feet(k) - y) > 1.6) return false;
  const [f, a] = along(k, { x, z }); return set ? f > INSIDE && f < PIKE + .6 && Math.abs(a) < Math.max(.5, f * .42) : f > 0 && f < PIKE + .6 && Math.abs(a) < Math.max(.9, f * .7);
}).length;

/** Runs before everyone moves: whatever comes at speed onto set points meets them, whoever's turn it is to think. */
export function points(us: Units) {
  const S = us.sim, t = S.tick, men = us.list.filter(u => braced(us, u) && !spent(us, u)); if (!men.length) return;
  for (const o of us.list) {
    if (o.b.gone || o.hp <= 0 || o.state === 'down' || o.mem.ride || t < Number(o.mem.spitted ?? 0)) continue;
    const heavy = o.type === 'dornak', pace = Math.hypot(o.vx, o.vz); const quick = !!o.leap || heavy || pace >= 2.6; if (heavy ? pace <= .3 : pace < 1) continue;
    // a Dornak's middle is well behind its brow, and the brow is what arrives
    const nose = heavy ? { ...o, x: o.x + Math.sin(o.yaw) * 1.6, z: o.z + Math.cos(o.yaw) * 1.6 } as Person : o;
    const on = men.filter(u => { if (u.side === o.side) return false; const d = Math.hypot(nose.x - u.x, nose.z - u.z) || 1, closing = (o.vx * (u.x - nose.x) + o.vz * (u.z - nose.z)) / d; return closing > (heavy ? .15 : quick ? 1 : .6) && covers(us, u, nose); });
    if (!on.length) continue;
    const u = on[0], held = on.length > 1 && on.some(k => ranked(us, k)); if (!quick && !held) continue; // one man can be walked round
    o.mem.spitted = t + (heavy ? 60 : 45);
    const say = held ? 'Ran onto a wall of pikes' : 'Ran onto a pike', dir: [number, number, number] = [Math.sin(u.yaw), 0, Math.cos(u.yaw)];
    S.exchange({ tick: t, from: u.b.slot, to: o.b.slot, bash: false, result: 'hit', pos: [(u.x + nose.x) / 2, o.y + .1, (u.z + nose.z) / 2] });
    u.mem.jolt = t; for (const k of on.slice(0, 2)) jar(us, k);
    const wings = quick && u.equipment === 'pikeman' ? 2 : 0;
    if (heavy) { us.hurt(o, (held ? 4 : 1.5) + wings, u.id, say, 'cut', 'body', dir); if (held && o.hp > 0) { us.root(o, 45); flinch(us, o, 'Stopped by a wall of pikes'); } continue; }
    if (held) { const v = o.b.rb.linvel(); o.b.rb.setLinvel({ x: v.x * .1 + dir[0] * .8, y: Math.min(v.y, 0), z: v.z * .1 + dir[2] * .8 }, true); o.leap = undefined; }
    us.hurt(o, (held && quick ? 3 : 1) + wings, u.id, say, 'cut', 'body', dir); if (held && quick && o.hp > 0) us.topple(o, say, u.id);
  }
}

/** Holds a line: point down the lane, thrusts at the nearest on it, and only drops back to fists when somebody is past the point. */
export function pikeBrain(us: Units, u: Person) {
  const S = us.sim, t = S.tick, home = u.side === 'home', due = (t + u.i) % 6 === 0; u.pose = 0; u.poseT = 0;
  const near = us.foe(u, INSIDE, o => o.state !== 'retreat');
  if (near) { u.mem.set = undefined; us.go(u, null); us.root(u); us.note(u, 'fight', `Too close for the pike: fighting off ${us.name(near)}`); u.mem.aim = Math.atan2(near.x - u.x, near.z - u.z); return strike(us, u, near); }
  const still = Math.hypot(u.vx, u.vz) < .35, firm = u.mem.firm === 1 && !called(us, u);
  // in a wall of pikes everyone keeps to the front: one who turned aside would open it
  const own = home ? chased(us, u)?.person : undefined, on = own && wayTo(us, u, { id: own.id, x: own.x, y: us.feet(own), z: own.z, person: own }) ? own : undefined;
  if (on?.state === 'retreat') { // no time to set the pike for somebody who runs: up to him and stab
    u.mem.set = undefined; if (Math.hypot(on.x - u.x, on.z - u.z) < 1.35 && Math.abs(on.y - u.y) < 1.6) { u.mem.aim = Math.atan2(on.x - u.x, on.z - u.z); us.note(u, 'fight', `Running down ${us.name(on)}`); strike(us, u, on); } else { u.face = null; u.mem.aim = u.yaw; }
    if (due) { const [x, z] = ahead(us, u, on); walk(us, u, x, z, .3, 'Running them down', .3); keepUp(us, u); } return;
  }
  const mark = on ? Math.hypot(on.x - u.x, on.z - u.z) < POINT ? on : null : us.foe(u, 7, o => { if (o.state === 'retreat') return false; const to = Math.atan2(o.x - u.x, o.z - u.z); return firm ? Math.abs(wrap(to - Number(u.mem.form))) < 1 : Math.abs(wrap(to - u.yaw)) < 1.9; });
  if (home && !mark) { if (due) { if (on || S.orders.sally && !u.mem.held && !called(us, u)) guardApproach(us, u, POINT - .4); else if (post(us, u, 'Holding the lane')) u.mem.set = undefined; } }
  else if (home && u.goal && (!u.mem.march || u.mem.fight) && !called(us, u)) us.go(u, null);
  // somebody who was standing has to be let go before he can walk
  if (u.goal && (home || !still)) { u.mem.set = undefined; u.face = null; u.mem.aim = u.yaw; return; }
  if (!still) { u.mem.set = undefined; return; }
  u.mem.set ??= t; if (home) us.root(u);
  // the pike comes round slowly, so that somebody at his side has time
  const lane = Number(u.mem.lane ??= u.yaw), at = mark ? Math.atan2(mark.x - u.x, mark.z - u.z) : lane, to = firm ? lane + clamp(wrap(at - lane), -.19, .19) : at, aim = Number(u.mem.aim ?? u.yaw) + clamp(wrap(to - Number(u.mem.aim ?? u.yaw)), -TURN, TURN);
  if (Math.abs(wrap(to - aim)) > .5) u.mem.set = t; // swinging it round is not holding it
  u.mem.aim = wrap(aim); u.face = [u.x + Math.sin(aim) * 3, u.y, u.z + Math.cos(aim) * 3]; if ((t + u.i) % 10 === 0 || u.mem.over === undefined) u.mem.over = +behind(us, u);
  // the first half of the pose is lowering and holding the pike, the second half is a thrust
  const hold = u.mem.over ? ANIM.roof : ANIM.wall; u.pose = hold; u.poseT = Math.min(.49, (t - Number(u.mem.set)) / SET / 2);
  const f = mark && covers(us, u, mark) ? mark : us.foe(u, POINT + .5, o => o.state !== 'retreat' && covers(us, u, o)); if (!f) { if (home) us.note(u, 'guard', braced(us, u) ? ranked(us, u) ? 'Braced in rank' : 'Braced alone' : 'Setting the pike'); return; }
  us.root(u); us.note(u, 'fight', `Holding off ${us.name(f)}`);
  us.swing(u, THRUST, ANIM.strike, () => {
    if (f.b.gone || f.state === 'down' || !covers(us, u, f, POINT + .15)) return;
    const n = ranked(us, u), hit = S.rand(t, u.i + 50) < (n ? .72 : .48) * us.combat(u).hit;
    if (hit) us.hurt(f, n ? 2 : 1, u.id, `Struck by ${us.name(u)}’s pike`, 'cut', undefined, [f.x - u.x, 0, f.z - u.z]);
    if (f.hp > 0) us.push(f, [f.x - u.x, 0, f.z - u.z], n ? 2 : 1.1, u.id);
  }, f);
  if (Number(u.pose) === ANIM.strike) { u.pose = hold; u.poseT = Math.min(.999, .5 + u.poseT / 2); }
}
