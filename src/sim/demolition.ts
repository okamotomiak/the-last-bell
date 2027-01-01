// The dwarven demolitionist: a vanguard who left his axes at home and carries a barrel of powder in both arms instead. He waits until the player shows him a target. Then he has his
// steam cables pull him in beside it, sets the barrel down with the fuse burning, turns round and lets the cables tear him away before it goes up. One barrel for each wave. After that he has a hand axe.
// Every choice about him is one of the numbers below. See "Dwarven demolitionist" in DESIGN.md.
import { label, type V3 } from './model.ts';
import { HZ } from './tune.ts';
import { clamp, qo, rot, wrap, yawQ } from './math.ts';
import { heart, vast } from './golem.ts';
import { charges, explode, HALF, letGo, LONG, POWDER } from './fuse.ts';
import { approach, wide, grip, haul, hookOf, launch, loose, skid, skids, speed, tied } from './flight.ts';
import { land, unseen } from './irregulars.ts';
import { footing } from './air.ts';
import { standing } from './defenders.ts';
import { reroute, travels } from './travel.ts';
import { refuge } from './watch.ts';
import { nearest } from './raiders.ts';
import { canPull, spendSteam, steamCost } from './steam.ts';
import { CABLE, face, HIT, isHuge, middle, REEL, REELS, sendUp, swatted, thrown, vanguard } from './vanguard.ts';
import type { Engine } from './engines.ts';
import { able, type Person, type Units } from './units.ts';

/** Who picks what the barrel is for: `player` waits for an order, `dwarf` goes for the best thing in reach by `WORTH`. */
export const PICKS: 'player' | 'dwarf' = 'player';
/** What he goes for first when he picks for himself, and how many raiders close together count as a target. */
export const WORTH: Readonly<Record<string, number>> = { bastion: 90, tower: 80, ram: 70, trebuchet: 65, catapult: 60, mangonel: 55, volley: 50, ballista: 45, infernalGolem: 45, golem: 40, dornak: 40, pitLord: 38, siegeGiant: 35, troll: 30, crowd: 20 }, CROWD = 5;
/** Whether fire sets off the barrel in his arms. Arrows and blows never do. */
export const FIRE_LIGHTS = true;
/** How often his hand axe hits, next to a guard's sword, and how much slower he goes with the barrel. */
export const AFTER = { hits: .6, laden: .86 } as const;
/** Whoever walks gets it this many seconds of walking ahead of them, so that it goes up under them and not behind. */
const LEAD = 2;
/** Metres he wants between himself and the barrel by the time it goes up. */
const CLEAR = () => POWDER.reach + 2;
/** Metres from which the cables can bring him in beside a target, and how much of a leap he has left in him with the barrel in his arms and without it. */
export const LEAP = { reach: 9.5, laden: .85, light: 1 } as const;
/** How far before his boots he sets it down, how much room he leaves beside an engine, and the ticks after which he turns round to go: he lets go of it at HIT of the move. */
const AHEAD = .47, BESIDE = .26;
/** He walks up to this many metres from a target when he has no clear leap from where he is. */
const NEARS = 5.5;
/** Ticks from the turn until he leaps: the hooks are away at HIT of an aim. */
const HOOKS = 26;
/** Keep enough steam for the longest escape before committing a powder charge. */
const ESCAPE = 8.5, RESERVE = steamCost(ESCAPE);

const demolishes = (u: { type: string }) => u.type === 'demolitionist';
export const loaded = (u: Person) => demolishes(u) && !u.mem.spent;
/** New barrels for the next wave. */
export function rearm(us: Units) { for (const u of us.home) if (demolishes(u)) u.mem.spent = u.mem.boom = 0; }
const begin = (us: Units, u: Person, step: string | null) => { u.mem.step = step; u.mem.from = us.sim.tick; };

type Mark = { id: string; x: number; z: number; r: number; /** ahead of itself this fast */ vx: number; vz: number; person?: Person; engine?: Engine; /** a place the player chose: where the barrel lies, and where he stands to set it down */ spot?: { rest: V3; stand: V3 } };
/** What `mem.prey` says when the barrel is for a place and not for anybody. */
const SPOT = 'spot';
function markOf(us: Units, id: string | null | undefined, side: string, by?: Person): Mark | null {
  if (id === SPOT) { const m = by?.mem; return m?.spx == null ? null : { id, x: +m.spx, z: +m.spz!, r: 0, vx: 0, vz: 0, spot: { rest: [+m.spx, +m.spy!, +m.spz!], stand: [+m.stx!, +m.sty!, +m.stz!] } }; }
  if (!id) return null; const o = us.find(id); if (o) return o.side !== side && able(o) && !o.mem.hidden && !o.b.gone && o.mem.ride !== 'air' ? { id, x: o.x, z: o.z, r: o.r, vx: o.vx, vz: o.vz, person: o } : null;
  const e = us.sim.engines.find(id); if (!e?.alive || e.side === side || e.b.gone || e.haul !== undefined) return null; const p = us.sim.pos(e.b); return { id, x: p[0], z: p[2], r: Math.min(e.b.dims[0], e.b.dims[2]) / 2, vx: 0, vz: 0, engine: e };
}
/** Where the barrel should stand: on the ground against the side of an engine, or at somebody's feet, a little ahead of whoever walks. */
function place(us: Units, m: Mark, from: V3): V3 {
  const S = us.sim; if (m.spot) return m.spot.rest; if (m.engine) { const p = S.pos(m.engine.b), y = S.floor(p[0], p[2], p[1]) + HALF, q = nearest(S, m.engine.b, [from[0], y + .3, from[2]]), L = Math.hypot(from[0] - q[0], from[2] - q[2]) || 1, x = q[0] + (from[0] - q[0]) / L * BESIDE, z = q[2] + (from[2] - q[2]) / L * BESIDE; return [x, S.floor(x, z, y + .3) + HALF, z]; }
  const o = m.person!, L = Math.hypot(from[0] - m.x, from[2] - m.z) || 1, k = o.r + .3, x = m.x + (from[0] - m.x) / L * k + m.vx * LEAD, z = m.z + (from[2] - m.z) / L * k + m.vz * LEAD; return [x, S.floor(x, z, us.feet(o) + .3) + HALF, z];
}
/** Where he stands to set it down there. */
const beside = (rest: V3, from: V3): [number, number] => { const L = Math.hypot(from[0] - rest[0], from[2] - rest[2]) || 1; return [rest[0] + (from[0] - rest[0]) / L * AHEAD, rest[2] + (from[2] - rest[2]) / L * AHEAD]; };
const stands = (us: Units, m: Mark, from: V3): [number, number] => m.spot ? [m.spot.stand[0], m.spot.stand[2]] : beside(place(us, m, from), from);
/** The spot nearest to a point where a barrel can lie and he can stand beside it, on his side of it if there is a choice. A point on the face of a wall means its foot. */
function spotFor(us: Units, u: Person, p: V3, taken: readonly V3[]): { rest: V3; stand: V3 } | null {
  const S = us.sim, way = Math.atan2(u.x - p[0], u.z - p[2]), room = (x: number, y: number, z: number) => !S.w.intersectionWithShape({ x, y, z }, { x: 0, y: 0, z: 0, w: 1 }, new S.R.Ball(HALF), undefined, undefined, undefined, undefined, c => !['unit', 'bolt', 'trap'].includes(S.bodyOf(c)?.kind ?? ''));
  for (let r = 0; r <= 1.6; r += .2) for (let k = 0; k < (r ? 16 : 1); k++) {
    const a = way + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 8, x = p[0] + Math.sin(a) * r, z = p[2] + Math.cos(a) * r, y = S.floor(x, z, p[1] + .3); if (S.nav.cell(x, z) < 0 || y > p[1] + .6 || taken.some(t => Math.hypot(t[0] - x, t[2] - z) < LONG + .1) || !room(x, y + HALF + .06, z)) continue;
    for (let n = 0; n < 16; n++) { const b = way + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * Math.PI / 8, sx = x + Math.sin(b) * AHEAD, sz = z + Math.cos(b) * AHEAD, h = footing(us, u, sx, sz, y + .3, .2, .3); if (h !== null && Math.abs(h - y) < .3) return { rest: [x, y + HALF, z], stand: [sx, h, sz] }; }
  }
  return null;
}
/** An order to set the barrel down on a spot. Several of them put theirs side by side. */
function plant(us: Units, who: Person[], at: V3): null {
  const S = us.sim, taken: V3[] = []; if (!at.every(Number.isFinite)) return null; standing(us, ...at); // from now on floors above floors count
  for (const u of who) {
    const m = u.mem; if (m.step && m.step !== 'sling' && !refuge(u)) continue; const s = spotFor(us, u, at, taken); if (!s) break; taken.push(s.rest);
    if (refuge(u)) reroute(u);
    if (m.step === 'sling') begin(us, u, null); if (u.goal) us.go(u, null); if (m.postx != null) m.hopx = null; m.prey = SPOT; m.attack = null; m.asked = m.gap = null; [m.spx, m.spy, m.spz] = s.rest; [m.stx, m.sty, m.stz] = s.stand;
  }
  if (taken.length) S.emit('moved', 'bell', `Order: ${taken.length === 1 ? 'the barrel' : `${taken.length} barrels`} to go there`, [taken[0][0], taken[0][1] - HALF, taken[0][2]]); else S.emit('noway', 'bell', 'No room for a barrel there', at); return null;
}
/** Back to the post he had before he swung up somewhere with his barrel. */
function posted(u: Person) { const m = u.mem; if (m.postx == null) return; u.home = [+m.postx, +m.posty!, +m.postz!]; m.postx = m.hopx = null; }
/** An order to blow something up, or null to call it off, or to set the barrel down `at` a spot. */
export function blast(us: Units, ids: string[], id: string | null, at?: V3): string | null {
  const who = us.home.filter(u => ids.includes(u.id) && loaded(u) && able(u)); if (!who.length) return null; if (at) return plant(us, who, at); const m = markOf(us, id, 'home'); if (id && !m) return null;
  for (const u of who) if (!u.mem.step || u.mem.step === 'sling' || refuge(u)) {
    // A new order supersedes an automatic lookout. Finish a live flight
    // before starting the barrel run, just as for a move order.
    if (refuge(u)) reroute(u);
    posted(u); u.mem.prey = id; u.mem.attack = null; if (u.mem.step === 'sling') begin(us, u, null); if (u.goal) us.go(u, null);
  }
  return id ? `Order: ${who.length === 1 ? label(who[0].id) : `${who.length} demolitionists`} to blow up ${m!.person ? us.name(m!.person) : label(id)}` : 'Order: keep the barrel';
}
/** What he would choose himself. */
function choice(us: Units, u: Person): string | null {
  let best = 0, out: string | null = null; const S = us.sim, far = (x: number, z: number) => Math.hypot(x - u.x, z - u.z), mates = (x: number, z: number) => POWDER.own && us.list.some(o => o.side === u.side && able(o) && o !== u && Math.hypot(o.x - x, o.z - z) < POWDER.reach);
  for (const e of S.engines.list) { const m = markOf(us, e.id, u.side); if (!m || far(m.x, m.z) > CABLE.reach || mates(m.x, m.z)) continue; const s = (WORTH[e.type] ?? 0) - far(m.x, m.z); if (s > best) { best = s; out = e.id; } }
  for (const o of us.list) { if (!markOf(us, o.id, u.side) || o.state === 'retreat' || unseen(o, u) || far(o.x, o.z) > CABLE.reach || mates(o.x, o.z)) continue; const near = us.list.filter(k => k.side === o.side && able(k) && Math.hypot(k.x - o.x, k.z - o.z) < 2.5).length, s = (WORTH[o.type] ?? (near >= CROWD ? WORTH.crowd + near : 0)) - far(o.x, o.z); if (s > best) { best = s; out = o.id; } }
  return out;
}

/** Returns true while the barrel or the cables have him busy. */
export function demolition(us: Units, u: Person): boolean {
  const S = us.sim, t = S.tick, m = u.mem; if (loaded(u)) m.laden = AFTER.laden; else if (m.laden === AFTER.laden) m.laden = 0; const step = m.step as string | null | undefined;
  if (!['sling', 'over', 'brake', 'set', 'turn', 'leave', 'down'].includes(step ?? '')) return seek(us, u) || ducks(us, u) || vanguard(us, u);
  if (Number(m.seen) < t - 1) { begin(us, u, null); m.retryCable = t + HZ / 2; m.seen = t; m.job = ''; if (m.spent) runs(us, u); return false; } m.seen = t; // knocked down or carried off in the middle of it
  const k = t - Number(m.from), f = markOf(us, m.prey as string, u.side, u); m.job = 'own';
  if (step === 'sling') {
    us.root(u); if (!f) { m.prey = null; begin(us, u, null); return false; } const here = us.at(u), rest = place(us, f, here), hook = hooked(us, f, rest);
    if (f.person && isHuge(f.person) && !approach(us, u, f.person, hook)) {
      if (k > Math.round(REELS.aim * HIT)) S.emit('unhook', u.id, '', us.at(u));
      u.face = null; begin(us, u, null); m.retryCable = t + HZ / 2; return false;
    }
    u.face = hook; u.pose = REEL.aim; u.poseT = Math.min(.99, k / REELS.aim);
    if (k === Math.round(REELS.aim * HIT)) S.emit('cable', u.id, `${label(u.id)} fired his steam cables`, hook, { other: f.id }); if (k < REELS.aim) return true;
    const to = stands(us, f, here), way = leap(us, u, f, here, hook);
    if (!way || !spendSteam(us, u, Math.hypot(to[0] - u.x, to[1] - u.z), 'plant')) {
      S.emit('unhook', u.id, '', here); begin(us, u, null); m.retryCable = t + HZ / 2; return false;
    }
    launch(us, u, way.f, hook, f.person?.b ?? f.engine?.b); [m.gx, m.gz] = to; m.gy = way.c[1]; m.cx = way.c[0] - to[0]; m.cz = way.c[2] - to[1]; m.job = 'own'; begin(us, u, 'over'); us.note(u, 'fight', `Pulled over to ${nameOf(us, f)}`); return true;
  }
  if (step === 'over' || step === 'leave') {
    const n = Number(m.take), goes = step === 'over'; if (goes && f && k < n) { const to = stands(us, f, us.at(u)); m.gx = +m.gx! + (to[0] - +m.gx!) * .15; m.gz = +m.gz! + (to[1] - +m.gz!) * .15; }
    const hook = goes && f?.person && isHuge(f.person) && hookOf(u);
    if (hook && !S.shots.sees(us.at(u), hook)) {
      loose(us, u); S.emit('unhook', u.id, '', us.at(u));
    }
    haul(us, u, k, goes ? [+m.gx! + +m.cx!, +m.gy!, +m.gz! + +m.cz!] : undefined); face(u, u.x + u.vx, u.z + u.vz, .14); u.b.rb.setRotation(qo(yawQ(u.yaw)), true); u.pose = REEL.fly; u.poseT = Math.min(.99, k / n); if (!goes) us.note(u, 'fight', 'Pulled clear of the barrel');
    const h = S.floor(u.x, u.z, us.feet(u) + .3) + middle(u); if (k < 8 || u.y > h + .03 && k < n + HZ || goes && k < n && h > +m.gy! + .5) /* that is only the edge he leaves */ return true; loose(us, u); // his boots are down
    if (goes) { if (f?.person && isHuge(f.person) && Math.hypot(f.x - u.x, f.z - u.z) < f.r + 2.5 && swatted(us, u, f.person)) { thrown(us, u, f.person, 'Swatted out of the air'); return true; } begin(us, u, 'brake'); u.pose = REEL.alight; u.poseT = 0; }
    else { begin(us, u, 'down'); u.pose = REEL.alight; u.poseT = 0; } S.emit('skid', u.id, `${label(u.id)} came down`, [u.x, us.feet(u), u.z], { power: .1 }); return true;
  }
  if (step === 'brake') { // his boots plough to a stop before he bends down
    u.pose = REEL.alight; u.poseT = Math.min(.5, k / REELS.alight); if (f) { const p = place(us, f, us.at(u)); face(u, p[0], p[2], .1); } us.note(u, 'fight', f ? `Skidding to a stop by ${nameOf(us, f)}` : 'Skidding to a stop'); const goes = skid(us, u);
    if ((goes && speed(u) > .8) || k < 10) return true; land(us, u); m.job = 'own'; if (f?.spot && off(u, f.spot.stand) > NEAT) { begin(us, u, null); return seek(us, u); } /* the last step on foot */ begin(us, u, 'set'); u.pose = REEL.smash; u.poseT = 0; return true;
  }
  if (step === 'set') {
    const drops = Math.round(REELS.smash * HIT); u.pose = REEL.smash; u.poseT = Math.min(.99, k / REELS.smash); us.note(u, 'fight', f ? `Setting the barrel down by ${nameOf(us, f)}` : 'Setting the barrel down');
    us.root(u); if (f && k < drops) { const p = place(us, f, us.at(u)); face(u, p[0], p[2], .12); u.face = p; }
    if (k === drops) drop(us, u, f); if (k >= Math.round(REELS.smash * .8)) bolt(us, u); return true;
  }
  if (step === 'turn') {
    us.root(u); const to: V3 = [+m.kx!, +m.ky!, +m.kz!]; u.face = to; face(u, to[0], to[2], .16); u.b.rb.setRotation(qo(yawQ(u.yaw)), true); u.pose = REEL.aim; u.poseT = Math.min(.99, .2 + .8 * k / HOOKS); us.note(u, 'fight', 'Hooking the cables up to get away');
    if (k === Math.round(HOOKS * .45)) S.emit('cable', u.id, `${label(u.id)} fired his cables to get away`, to); if (k < HOOKS) return true;
    const way = skids(us, u, us.at(u), [+m.gx!, +m.gz!], to, LEAP.light);
    if (!way || !spendSteam(us, u, Math.hypot(+m.gx! - u.x, +m.gz! - u.z), 'escape')) {
      S.emit('unhook', u.id, '', us.at(u)); begin(us, u, null); m.job = ''; runs(us, u); return false;
    }
    launch(us, u, way.f, to); m.job = 'own'; begin(us, u, 'leave'); return true;
  }
  u.pose = REEL.alight; u.poseT = Math.min(.99, k / REELS.alight); us.note(u, 'fight', 'Clear of the barrel'); if (m.ride && !skid(us, u)) { land(us, u); m.job = 'own'; } if (!m.ride) us.root(u); if (k < REELS.alight) return true;
  if (m.ride) land(us, u); begin(us, u, null); m.at = null; m.job = ''; runs(us, u); return true;
}
/** His barrel still burns: he does not walk back to it before it has gone up. */
function ducks(us: Units, u: Person): boolean {
  const c = charges(us).find(k => k.by === u.id)?.at; if (!c || us.perched(u) || us.foe(u, 2)) return false; const d = (x: number, z: number) => Math.hypot(x - c[0], z - c[2]), far = d(u.x, u.z);
  if (far < CLEAR() - .4) { if (!u.goal || d(u.goal.x, u.goal.z) < CLEAR() - .4) runs(us, u); us.note(u, 'fight', 'Getting away from the barrel'); return true; } if (d(u.home[0], u.home[2]) >= far) return false;
  us.go(u, null); us.root(u); u.face = c; us.note(u, 'fight', 'Waiting for the barrel to go up'); return true;
}
/** On foot, if he is still too near to it. */
function runs(us: Units, u: Person) {
  const c = charges(us).findLast(k => k.by === u.id)?.at; if (!c) return; const x = u.x - c[0], z = u.z - c[2], d = Math.hypot(x, z) || 1; if (d < CLEAR()) us.go(u, { x: u.x + x / d * (CLEAR() - d + .5), z: u.z + z / d * (CLEAR() - d + .5), r: .5, why: 'Getting away from the barrel' }, {});
}
const nameOf = (us: Units, m: Mark) => m.spot ? 'the spot' : m.person ? us.name(m.person) : label(m.id);
/** What the hooks go into: the chest of somebody big, the frame of an engine, or the ground just behind anybody smaller. */
function hooked(us: Units, m: Mark, rest: V3): V3 {
  if (m.spot) { const [x, , z] = m.spot.stand, L = Math.hypot(rest[0] - x, rest[2] - z) || 1; return [rest[0] + (rest[0] - x) / L * .4, rest[1] - HALF + .1, rest[2] + (rest[2] - z) / L * .4]; }
  if (m.person && isHuge(m.person)) return [m.x, heart(m.person) + (vast(m.person) ? .5 : .2), m.z]; if (m.engine) { const p = us.sim.pos(m.engine.b); return [p[0] * .4 + rest[0] * .6, Math.min(p[1] + m.engine.b.dims[1] * .3, rest[1] + 1.9), p[2] * .4 + rest[2] * .6]; }
  return [m.x, us.feet(m.person!) + .1, m.z];
}
/** On his feet with a target: into reach, and off. */
function seek(us: Units, u: Person): boolean {
  const S = us.sim, t = S.tick, m = u.mem; if (m.step || !loaded(u) || t < Number(m.stunned ?? 0) || u.cap > 0) return false;
  if (PICKS === 'dwarf' && !m.prey && (t + u.i) % 12 === 0) m.prey = choice(us, u);
  if (m.nigh != null && m.prey !== SPOT) { m.nigh = null; u.seat = null; }
  if (!m.prey) return false; const f = markOf(us, m.prey as string, u.side, u); if (!f || !f.spot && S.orders.stance === 'back' && !m.sent) { m.prey = null; m.job = ''; us.go(u, null); us.note(u, 'guard', 'The target is gone'); return false; }
  m.job = 'own'; const d = Math.hypot(f.x - u.x, f.z - u.z), here = us.at(u), who = nameOf(us, f);
  if ((t + u.i) % 6 === 0 && t >= Number(m.retryCable ?? 0) && d < LEAP.reach + f.r && !(f.spot && lit(us, u, f.spot.rest))) { const rest = place(us, f, here); if (d > CABLE.near + f.r && leap(us, u, f, here, hooked(us, f, rest))) { if (u.engine) us.quit(u); us.go(u, null); begin(us, u, 'sling'); m.hopx = null; m.seen = t; u.face = rest; us.note(u, 'fight', `Taking aim at ${who}`); return true; } }
  if (f.spot) return walks(us, u, f.spot);
  if (us.perched(u) || us.high(u)) { us.go(u, null); us.root(u); u.face = [f.x, u.y, f.z]; us.note(u, 'guard', d < LEAP.reach ? `Looking for a clear way to ${who}` : `Waiting for ${who} to come within ${Math.floor(LEAP.reach)} metres`); return true; }
  u.face = null; const near = d < CABLE.near + f.r + 1 ? -4 : d - f.r - NEARS; if (Math.abs(near) > .5 && ((t + u.i) % 30 === 0 || !u.goal)) { const L = Math.max(d, .1); us.go(u, { x: u.x + (f.x - u.x) / L * near, z: u.z + (f.z - u.z) / L * near, r: .6, why: 'Getting within reach' }, {}); }
  if (d > LEAP.reach + f.r + 4 && (t + u.i) % 6 === 0 && t >= Number(m.retryCable ?? 0) && travels(us, u)) return true; // from nearer by he saves the steam for the target
  us.note(u, 'fight', `Getting within reach of ${who}`); return true;
}
/** How near to where he means to stand is near enough. */
const NEAT = .16, /** height at which nothing may be in his way */ SHIN = .3, /** seconds without getting any nearer before he gives it up */ GIVES = 12, off = (u: Person, to: V3) => Math.hypot(u.x - to[0], u.z - to[2]);
/** The leap to where he sets it down, if there is a clear one. To a spot the player chose it has to end on that very floor, with nothing between his skid and the place. */
function leap(us: Units, u: Person, f: Mark, here: V3, hook: V3) {
  if (f.person && isHuge(f.person) && !approach(us, u, f.person, hook)) return null;
  const to = stands(us, f, here);
  if (!canPull(us, u, Math.hypot(to[0] - u.x, to[1] - u.z), RESERVE)) return null;
  const way = skids(us, u, here, to, hook, LEAP.laden); if (!way || !f.spot) return way; const [x, y, z] = f.spot.stand, low = middle(u) - SHIN;
  return Math.abs(way.c[1] - middle(u) - y) < .3 && wide(us, u, [way.c[0], way.c[1] - low, way.c[2]], [x, y + SHIN, z]) ? way : null;
}
/** Somebody else's barrel burns there: not now. */
const lit = (us: Units, u: Person, at: V3) => charges(us).some(c => c.by !== u.id && us.sim.tick - c.lay > HZ / 2 && Math.hypot(c.at[0] - at[0], c.at[2] - at[2]) < CLEAR());
/** To a spot the player chose, as far as he has no clear leap at it: on foot, or by cable where no way leads. */
function walks(us: Units, u: Person, s: NonNullable<Mark['spot']>): boolean {
  const S = us.sim, t = S.tick, m = u.mem, W = us.war, d = off(u, s.stand), level = Math.abs(us.feet(u) - s.stand[1]) < .5;
  if (lit(us, u, s.rest) && d < CLEAR() + 2) { us.go(u, null); us.root(u); m.gap = null; us.note(u, 'fight', 'Waiting for the other barrel to go up'); return true; }
  const a: V3 = [u.x, s.stand[1] + SHIN, u.z], b: V3 = [s.stand[0], a[1], s.stand[2]]; if (level && d < 1.2 && (d < .5 ? S.shots.sees(a, b) : wide(us, u, a, b))) { // the last step, straight to it
    const ready = d < NEAT || t - Number(m.nigh ?? t) > 2 * HZ;
    if (ready && !canPull(us, u, ESCAPE)) {
      u.seat = null; m.nigh = null; us.go(u, null); us.root(u);
      us.note(u, 'fight', 'Saving steam to get clear of the barrel'); return true;
    }
    if (ready) { u.seat = null; m.nigh = null; us.go(u, null); us.root(u); u.face = s.rest; face(u, s.rest[0], s.rest[2], .12); if (Math.abs(wrap(Math.atan2(s.rest[0] - u.x, s.rest[2] - u.z) - u.yaw)) < .3 || d >= NEAT) { m.seen = t; begin(us, u, 'set'); u.pose = REEL.smash; u.poseT = 0; } return true; }
    m.nigh ??= t; us.go(u, null); const k = Math.min(1, .8 / d); u.hold = 0; u.seat = [u.x + (s.stand[0] - u.x) * k, 0, u.z + (s.stand[2] - u.z) * k]; us.note(u, 'fight', 'Carrying the barrel to its place'); return true;
  }
  u.seat = null; m.nigh = null; u.face = null; if (m.gap == null || d < +m.gap - .3 || m.hopx != null) { m.gap = d; m.since = t; }
  else if (t - +m.since! > GIVES * HZ) { m.prey = null; m.job = ''; us.go(u, null); posted(u); S.emit('noway', u.id, 'He cannot get there with the barrel', s.rest); return false; }
  if (W.at(u) !== W.ground(s.stand[0], s.stand[2], s.stand[1])) {
    if (m.hopx == null) { if (m.asked) { m.prey = null; m.job = ''; posted(u); return false; } m.asked = 1; if (m.postx == null) [m.postx, m.posty, m.postz] = u.home; sendUp(u, ...s.stand); }
    m.job = ''; return false; // the cables do the rest
  }
  m.hopx = null; if (!u.goal || t % 30 === 0) us.go(u, { x: s.stand[0], z: s.stand[2], y: s.stand[1], r: .3, why: 'Carrying the barrel to its place' }, {}); us.note(u, 'fight', 'Carrying the barrel to its place'); return true;
}
/** Sets the barrel down before him, its fuse alight. */
function drop(us: Units, u: Person, f: Mark | null) {
  const S = us.sim, w = rot(yawQ(u.yaw), [0, 0, AHEAD]), x = u.x + w[0], z = u.z + w[2], at: V3 = [x, S.floor(x, z, us.feet(u) + .3) + HALF, z]; u.mem.spent = 1; u.mem.prey = null; posted(u); const id = letGo(us, u, at);
  S.emit('plant', u.id, `${label(u.id)} set the barrel down ${f && !f.spot ? `by ${nameOf(us, f)}` : ''}`.trim(), at, { other: f && !f.spot ? f.id : id });
}
/** The barrel is down: where to, and what the cables can hold on to over there. */
function bolt(us: Units, u: Person) {
  const S = us.sim, m = u.mem, from = us.at(u), c = charges(us).findLast(k => k.by === u.id)?.at ?? from; let best = Infinity, to: [number, number] | null = null, hook: V3 | null = null;
  const home = Math.atan2(u.home[0] - c[0], u.home[2] - c[2]); if (m.ride) { land(us, u); m.job = 'own'; }
  for (const r of [ESCAPE, 7.5, 6.5]) for (let k = 0; k < 16; k++) {
    const a = home + k * Math.PI / 8, x = c[0] + Math.sin(a) * r, z = c[2] + Math.cos(a) * r; if (Math.hypot(x - from[0], z - from[2]) > r) continue; let s = (1 - Math.cos(a - home)) * 3 + (ESCAPE - r) * .8 + Math.abs(wrap(Math.atan2(x - from[0], z - from[2]) - u.yaw - Math.PI)) * .4;
    for (const f of us.list) if (f.side !== u.side && able(f) && !f.mem.ride) s += Math.max(0, 4 - Math.hypot(f.x - x, f.z - z)) * (isHuge(f) ? 4 : 2); if (s >= best) continue;
    const h = grip(us, from, x, z, CABLE.reach); if (!h || !skids(us, u, from, [x, z], h, LEAP.light)) continue; best = s; to = [x, z]; hook = h;
  }
  if (!to || !hook) { begin(us, u, null); m.job = ''; runs(us, u); return; }
  [m.gx, m.gz] = to; [m.kx, m.ky, m.kz] = hook; begin(us, u, 'turn'); u.pose = REEL.aim; u.poseT = .2;
}
/** Fire has got to him. */
export function scorched(u: Person) { if (FIRE_LIGHTS && loaded(u)) u.mem.boom = 1; }
/** Ticks at which another wave of a battle in the Sandbox sets out. */
export const waves = (groups: readonly { t: number; type?: string }[]) => { const seen = new Set<string | undefined>(), out: number[] = []; for (const g of [...groups].sort((a, b) => a.t - b.t)) { if (seen.has(g.type)) { seen.clear(); out.push(Math.round(g.t * HZ)); } seen.add(g.type); } return out; }; // the same kind coming again means another wave
/** Every tick: the barrel in burning arms goes up, and the Sandbox hands out new ones with each wave. */
const HANGS = new Set(['over', 'leave', 'fly', 'bound', 'slide', 'wall', 'glide', 'circle']);
export function demolitionBefore(us: Units) {
  const S = us.sim; for (const u of us.home) if (tied(u) && (!HANGS.has(u.mem.step as string) || !able(u))) loose(us, u); // nor does anybody who has been knocked over keep hanging on it
  if (S.s.id === 'sandbox' && us.home.some(demolishes) && waves(S.s.groups).includes(S.tick)) rearm(us);
  for (const u of us.home) if (u.mem.boom && loaded(u) && !u.b.gone) { u.mem.spent = 1; u.mem.boom = 0; const p: V3 = [u.x, u.y, u.z]; if (u.mem.ride === 'air') land(us, u); explode(us, p, u.id, u.side); us.hurt(u, 99, u.id, 'Blown up with the barrel in his arms', 'burn'); }
}
