// The dwarven demolitionist: a vanguard who left his axes at home and carries a barrel of powder in both arms instead. He waits until the player shows him a target. Then he has his
// steam cables pull him in beside it, sets the barrel down with the fuse burning, turns round and lets the cables tear him away before it goes up. One barrel for each wave. After that he has a hand axe.
// Every choice about him is one of the numbers below. See "Dwarven demolitionist" in DESIGN.md.
import { label, type V3 } from './model.ts';
import { HZ } from './tune.ts';
import { clamp, qo, rot, wrap, yawQ } from './math.ts';
import { footing } from './air.ts';
import { heart, vast } from './golem.ts';
import { charges, explode, HALF, letGo, POWDER } from './fuse.ts';
import { haul, launch, loose, plan, SKID, speed, tied, type Flight } from './flight.ts';
import { land, unseen } from './irregulars.ts';
import { nearest } from './raiders.ts';
import { BOILER, CABLE, face, HIT, isHuge, middle, REEL, REELS, swatted, thrown, vanguard } from './vanguard.ts';
import type { Engine } from './engines.ts';
import { able, type Person, type Units } from './units.ts';

/** Who picks what the barrel is for: `player` waits for an order, `dwarf` goes for the best thing in reach by `WORTH`. */
export const PICKS: 'player' | 'dwarf' = 'player';
/** What he goes for first when he picks for himself, and how many raiders close together count as a target. */
export const WORTH: Readonly<Record<string, number>> = { bastion: 90, tower: 80, ram: 70, trebuchet: 65, catapult: 60, mangonel: 55, volley: 50, ballista: 45, golem: 40, dornak: 40, siegeGiant: 35, troll: 30, crowd: 20 }, CROWD = 5;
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
const AHEAD = .47, BESIDE = .26, TURNS = Math.round(REELS.smash * .8);
/** He walks up to this many metres from a target when he has no clear leap from where he is. */
const NEARS = 5.5;
/** Ticks from the turn until he leaps: the hooks are away at HIT of an aim. */
const HOOKS = 26;

const demolishes = (u: { type: string }) => u.type === 'demolitionist';
export const loaded = (u: Person) => demolishes(u) && !u.mem.spent;
/** New barrels for the next wave. */
export function rearm(us: Units) { for (const u of us.home) if (demolishes(u)) u.mem.spent = u.mem.boom = 0; }
const begin = (us: Units, u: Person, step: string | null) => { u.mem.step = step; u.mem.from = us.sim.tick; };

type Mark = { id: string; x: number; z: number; r: number; /** ahead of itself this fast */ vx: number; vz: number; person?: Person; engine?: Engine };
function markOf(us: Units, id: string | null | undefined, side: string): Mark | null {
  if (!id) return null; const o = us.find(id); if (o) return o.side !== side && able(o) && !o.mem.hidden && !o.b.gone && o.mem.ride !== 'air' ? { id, x: o.x, z: o.z, r: o.r, vx: o.vx, vz: o.vz, person: o } : null;
  const e = us.sim.engines.find(id); if (!e?.alive || e.side === side || e.b.gone || e.haul !== undefined) return null; const p = us.sim.pos(e.b); return { id, x: p[0], z: p[2], r: Math.min(e.b.dims[0], e.b.dims[2]) / 2, vx: 0, vz: 0, engine: e };
}
/** Where the barrel should stand: on the ground against the side of an engine, or at somebody's feet, a little ahead of whoever walks. */
function place(us: Units, m: Mark, from: V3): V3 {
  const S = us.sim; if (m.engine) { const p = S.pos(m.engine.b), y = S.floor(p[0], p[2], p[1]) + HALF, q = nearest(S, m.engine.b, [from[0], y + .3, from[2]]), L = Math.hypot(from[0] - q[0], from[2] - q[2]) || 1, x = q[0] + (from[0] - q[0]) / L * BESIDE, z = q[2] + (from[2] - q[2]) / L * BESIDE; return [x, S.floor(x, z, y + .3) + HALF, z]; }
  const o = m.person!, L = Math.hypot(from[0] - m.x, from[2] - m.z) || 1, k = o.r + .3, x = m.x + (from[0] - m.x) / L * k + m.vx * LEAD, z = m.z + (from[2] - m.z) / L * k + m.vz * LEAD; return [x, S.floor(x, z, us.feet(o) + .3) + HALF, z];
}
/** Where he stands to set it down there. */
const beside = (rest: V3, from: V3): [number, number] => { const L = Math.hypot(from[0] - rest[0], from[2] - rest[2]) || 1; return [rest[0] + (from[0] - rest[0]) / L * AHEAD, rest[2] + (from[2] - rest[2]) / L * AHEAD]; };
/** A leap that ends in a skid at x, z: where his boots touch, and how he gets there. */
function skids(us: Units, u: Person, a: V3, to: readonly [number, number], hook: V3, legs: number): { f: Flight; c: V3 } | null {
  const S = us.sim, d = Math.hypot(to[0] - a[0], to[1] - a[2]) || 1, X = (to[0] - a[0]) / d, Z = (to[1] - a[2]) / d, h = footing(us, u, to[0], to[1], a[1] + .6, .15, 0); if (h === null) return null; let out: { f: Flight; c: V3 } | null = null;
  for (const part of [.25, .4, .55]) { let slide = d * part; for (let i = 0; i < 4; i++) {
    const x = to[0] - X * slide, z = to[1] - Z * slide, y = footing(us, u, x, z, a[1] + .6, .15, 0); if (y === null || Math.abs(y - h) > .3) break; const c: V3 = [x, y + middle(u), z];
    const f = plan(a, c, hook, { legs, fast: 9, free: way => way.every((p, k) => !k || S.shots.sees(way[k - 1], p) && (k === way.length - 1 || p[1] > S.floor(p[0], p[2], p[1]) + middle(u) - .08)) }); if (!f) break;
    out = { f, c }; const slid = Math.hypot(f.end[0], f.end[2]) ** 2 / (2 * SKID); if (Math.abs(slid - slide) < .25) break; slide = Math.min(slid, d * .6);
  } if (out) return out; }
  return null;
}
/** Boots on the ground and still going: they stop him by the time he is at `gx`, `gz`. */
function skid(us: Units, u: Person): boolean {
  const m = u.mem, v = speed(u); if (v < .15) return false; const left = (+m.gx! - u.x) * u.vx / v + (+m.gz! - u.z) * u.vz / v, a = Math.min(v * HZ, clamp(v * v / (2 * Math.max(.05, left)), SKID * .7, SKID * 1.5)) * u.mass / HZ;
  if (us.sim.tick % 6 === 0 && v > 2) us.sim.emit('skid', u.id, '', [u.x, us.feet(u), u.z], { power: .02 });
  u.b.rb.applyImpulse({ x: -u.vx / v * a, y: 0, z: -u.vz / v * a }, true); return true;
}

/** An order to blow something up, or null to call it off. */
export function blast(us: Units, ids: string[], id: string | null): string | null {
  const who = us.home.filter(u => ids.includes(u.id) && loaded(u) && able(u)); if (!who.length) return null; const m = markOf(us, id, 'home'); if (id && !m) return null;
  for (const u of who) if (!u.mem.step || u.mem.step === 'sling') { u.mem.prey = id; if (u.mem.step) begin(us, u, null); if (u.goal) us.go(u, null); }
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
  if (!['sling', 'over', 'brake', 'set', 'turn', 'leave', 'down'].includes(step ?? '')) return seek(us, u) || vanguard(us, u);
  if (Number(m.seen) < t - 1) { begin(us, u, null); m.steam = Math.max(Number(m.steam ?? 0), t + 2 * HZ); m.seen = t; m.job = ''; if (m.spent) runs(us, u); return false; } m.seen = t; // knocked down or carried off in the middle of it
  const k = t - Number(m.from), f = markOf(us, m.prey as string, u.side); m.job = 'own';
  if (step === 'sling') {
    us.root(u); if (!f) { m.prey = null; begin(us, u, null); return false; } const here = us.at(u), rest = place(us, f, here), hook = hooked(us, f, rest); u.face = hook; u.pose = REEL.aim; u.poseT = Math.min(.99, k / REELS.aim);
    if (k === Math.round(REELS.aim * HIT)) S.emit('cable', u.id, `${label(u.id)} fired his steam cables`, hook, { other: f.id }); if (k < REELS.aim) return true;
    const to = beside(rest, here), way = skids(us, u, here, to, hook, LEAP.laden); if (!way) { begin(us, u, null); m.steam = t + HZ; return false; }
    launch(us, u, way.f, hook, f.person?.b ?? f.engine?.b); [m.gx, m.gz] = to; m.gy = way.c[1]; m.cx = way.c[0] - to[0]; m.cz = way.c[2] - to[1]; m.job = 'own'; begin(us, u, 'over'); us.note(u, 'fight', `Pulled over to ${nameOf(us, f)}`); return true;
  }
  if (step === 'over' || step === 'leave') {
    const n = Number(m.take), goes = step === 'over'; if (goes && f && k < n) { const to = beside(place(us, f, us.at(u)), us.at(u)); m.gx = +m.gx! + (to[0] - +m.gx!) * .15; m.gz = +m.gz! + (to[1] - +m.gz!) * .15; }
    haul(us, u, k, goes ? [+m.gx! + +m.cx!, +m.gy!, +m.gz! + +m.cz!] : undefined); face(u, u.x + u.vx, u.z + u.vz, .14); u.b.rb.setRotation(qo(yawQ(u.yaw)), true); u.pose = REEL.fly; u.poseT = Math.min(.99, k / n); if (!goes) us.note(u, 'fight', 'Pulled clear of the barrel');
    const h = S.floor(u.x, u.z, us.feet(u) + .3) + middle(u); if (k < 8 || u.y > h + .03 && k < n + HZ) return true; loose(us, u); // his boots are down
    if (goes) { if (f?.person && isHuge(f.person) && Math.hypot(f.x - u.x, f.z - u.z) < f.r + 2.5 && swatted(us, u, f.person)) { thrown(us, u, f.person, 'Swatted out of the air'); return true; } begin(us, u, 'brake'); u.pose = REEL.alight; u.poseT = 0; }
    else { begin(us, u, 'down'); u.pose = REEL.alight; u.poseT = 0; } S.emit('skid', u.id, `${label(u.id)} came down`, [u.x, us.feet(u), u.z], { power: .1 }); return true;
  }
  if (step === 'brake') { // his boots plough to a stop before he bends down
    u.pose = REEL.alight; u.poseT = Math.min(.5, k / REELS.alight); if (f) { const p = place(us, f, us.at(u)); face(u, p[0], p[2], .1); } us.note(u, 'fight', f ? `Skidding to a stop by ${nameOf(us, f)}` : 'Skidding to a stop'); const goes = skid(us, u);
    if ((goes && speed(u) > .8) || k < 10) return true; land(us, u); m.job = 'own'; begin(us, u, 'set'); u.pose = REEL.smash; u.poseT = 0; return true;
  }
  if (step === 'set') {
    const drops = Math.round(REELS.smash * HIT); u.pose = REEL.smash; u.poseT = Math.min(.99, k / REELS.smash); us.note(u, 'fight', f ? `Setting the barrel down by ${nameOf(us, f)}` : 'Setting the barrel down');
    us.root(u); if (f && k < drops) { const p = place(us, f, us.at(u)); face(u, p[0], p[2], .12); u.face = p; }
    if (k === drops) drop(us, u, f); if (k >= TURNS) bolt(us, u); return true;
  }
  if (step === 'turn') {
    us.root(u); const to: V3 = [+m.kx!, +m.ky!, +m.kz!]; u.face = to; face(u, to[0], to[2], .16); u.b.rb.setRotation(qo(yawQ(u.yaw)), true); u.pose = REEL.aim; u.poseT = Math.min(.99, .2 + .8 * k / HOOKS); us.note(u, 'fight', 'Hooking the cables up to get away');
    if (k === Math.round(HOOKS * .45)) S.emit('cable', u.id, `${label(u.id)} fired his cables to get away`, to); if (k < HOOKS) return true;
    const way = skids(us, u, us.at(u), [+m.gx!, +m.gz!], to, LEAP.light); if (!way) { begin(us, u, null); m.steam = t + BOILER.full * HZ; m.job = ''; runs(us, u); return false; }
    launch(us, u, way.f, to); m.job = 'own'; begin(us, u, 'leave'); return true;
  }
  u.pose = REEL.alight; u.poseT = Math.min(.99, k / REELS.alight); us.note(u, 'fight', 'Clear of the barrel'); if (m.ride && !skid(us, u)) { land(us, u); m.job = 'own'; } if (!m.ride) us.root(u); if (k < REELS.alight) return true;
  if (m.ride) land(us, u); begin(us, u, null); m.at = null; m.job = ''; m.steam = t + BOILER.full * HZ; runs(us, u); return true;
}
/** On foot, if he is still too near to it. */
function runs(us: Units, u: Person) {
  const c = charges(us).findLast(k => k.by === u.id)?.at; if (!c) return; const x = u.x - c[0], z = u.z - c[2], d = Math.hypot(x, z) || 1; if (d < CLEAR()) us.go(u, { x: u.x + x / d * (CLEAR() - d + .5), z: u.z + z / d * (CLEAR() - d + .5), r: .5, why: 'Getting away from the barrel' }, {});
}
const nameOf = (us: Units, m: Mark) => m.person ? us.name(m.person) : label(m.id);
/** What the hooks go into: the chest of somebody big, the frame of an engine, or the ground just behind anybody smaller. */
function hooked(us: Units, m: Mark, rest: V3): V3 {
  if (m.person && isHuge(m.person)) return [m.x, heart(m.person) + (vast(m.person) ? .5 : .2), m.z]; if (m.engine) { const p = us.sim.pos(m.engine.b); return [p[0] * .4 + rest[0] * .6, Math.min(p[1] + m.engine.b.dims[1] * .3, rest[1] + 1.9), p[2] * .4 + rest[2] * .6]; }
  return [m.x, us.feet(m.person!) + .1, m.z];
}
/** On his feet with a target: into reach, and off. */
function seek(us: Units, u: Person): boolean {
  const S = us.sim, t = S.tick, m = u.mem; if (m.step || !loaded(u) || t < Number(m.stunned ?? 0) || u.cap > 0) return false;
  if (PICKS === 'dwarf' && !m.prey && (t + u.i) % 12 === 0) m.prey = choice(us, u);
  if (!m.prey) return false; const f = markOf(us, m.prey as string, u.side); if (!f || S.orders.stance === 'back' && !m.sent) { m.prey = null; m.job = ''; us.go(u, null); us.note(u, 'guard', 'The target is gone'); return false; }
  m.job = 'own'; const d = Math.hypot(f.x - u.x, f.z - u.z), here = us.at(u), who = nameOf(us, f);
  if ((t + u.i) % 6 === 0 && t >= Number(m.steam ?? 0) && d < LEAP.reach + f.r) { const rest = place(us, f, here); if (d > CABLE.near + f.r && skids(us, u, here, beside(rest, here), hooked(us, f, rest), LEAP.laden)) { if (u.engine) us.quit(u); us.go(u, null); begin(us, u, 'sling'); m.seen = t; u.face = rest; us.note(u, 'fight', `Taking aim at ${who}`); return true; } }
  if (us.perched(u) || us.high(u)) { us.go(u, null); us.root(u); u.face = [f.x, u.y, f.z]; us.note(u, 'guard', d < LEAP.reach ? `Looking for a clear way to ${who}` : `Waiting for ${who} to come within ${Math.floor(LEAP.reach)} metres`); return true; }
  u.face = null; const near = d < CABLE.near + f.r + 1 ? -4 : d - f.r - NEARS; if (Math.abs(near) > .5 && ((t + u.i) % 30 === 0 || !u.goal)) { const L = Math.max(d, .1); us.go(u, { x: u.x + (f.x - u.x) / L * near, z: u.z + (f.z - u.z) / L * near, r: .6, why: 'Getting within reach' }, {}); }
  us.note(u, 'fight', `Getting within reach of ${who}`); return true;
}
/** Sets the barrel down before him, its fuse alight. */
function drop(us: Units, u: Person, f: Mark | null) {
  const S = us.sim, w = rot(yawQ(u.yaw), [0, 0, AHEAD]), x = u.x + w[0], z = u.z + w[2], at: V3 = [x, S.floor(x, z, us.feet(u) + .3) + HALF, z]; u.mem.spent = 1; u.mem.prey = null; const id = letGo(us, u, at);
  S.emit('plant', u.id, `${label(u.id)} set the barrel down ${f ? `by ${nameOf(us, f)}` : ''}`.trim(), at, { other: f?.id ?? id });
}
/** The barrel is down: where to, and what the cables can hold on to over there. */
function bolt(us: Units, u: Person) {
  const S = us.sim, m = u.mem, from = us.at(u), c = charges(us).findLast(k => k.by === u.id)?.at ?? from; let best = Infinity, to: [number, number] | null = null, hook: V3 | null = null;
  const home = Math.atan2(u.home[0] - c[0], u.home[2] - c[2]); if (m.ride) { land(us, u); m.job = 'own'; }
  for (const r of [8.5, 7.5, 6.5]) for (let k = 0; k < 16; k++) {
    const a = home + k * Math.PI / 8, x = c[0] + Math.sin(a) * r, z = c[2] + Math.cos(a) * r; if (Math.hypot(x - from[0], z - from[2]) > r) continue; let s = (1 - Math.cos(a - home)) * 3 + (8.5 - r) * .8 + Math.abs(wrap(Math.atan2(x - from[0], z - from[2]) - u.yaw - Math.PI)) * .4;
    for (const f of us.list) if (f.side !== u.side && able(f) && !f.mem.ride) s += Math.max(0, 4 - Math.hypot(f.x - x, f.z - z)) * (isHuge(f) ? 4 : 2); if (s >= best) continue;
    const h = grip(us, from, x, z); if (!h || !skids(us, u, from, [x, z], h, LEAP.light)) continue; best = s; to = [x, z]; hook = h;
  }
  if (!to || !hook) { begin(us, u, null); m.steam = S.tick + BOILER.full * HZ; m.job = ''; runs(us, u); return; }
  [m.gx, m.gz] = to; [m.kx, m.ky, m.kz] = hook; begin(us, u, 'turn'); u.pose = REEL.aim; u.poseT = .2;
}
/** Something solid beyond x, z for the hooks: a wall within reach, or else the ground. */
function grip(us: Units, a: V3, x: number, z: number): V3 | null {
  const S = us.sim, L = Math.hypot(x - a[0], z - a[2]) || 1, X = (x - a[0]) / L, Z = (z - a[2]) / L, at = (d: number): V3 => [a[0] + X * d, a[1] + d * .12, a[2] + Z * d]; let near = L + 1.5, far: number = CABLE.reach; if (!S.shots.sees(a, at(near))) return null;
  if (!S.shots.sees(a, at(far))) { for (let i = 0; i < 7; i++) { const d = (near + far) / 2; if (S.shots.sees(a, at(d))) near = d; else far = d; } return at(far); }
  const g = L + 3.5, p = at(g); return [p[0], S.floor(p[0], p[2], a[1]) + .02, p[2]];
}

/** Fire has got to him. */
export function scorched(u: Person) { if (FIRE_LIGHTS && loaded(u)) u.mem.boom = 1; }
/** Ticks at which another wave of a battle in the Sandbox sets out. */
export const waves = (groups: readonly { t: number; type?: string }[]) => { const seen = new Set<string | undefined>(), out: number[] = []; for (const g of [...groups].sort((a, b) => a.t - b.t)) { if (seen.has(g.type)) { seen.clear(); out.push(Math.round(g.t * HZ)); } seen.add(g.type); } return out; }; // the same kind coming again means another wave
/** Every tick: the barrel in burning arms goes up, and the Sandbox hands out new ones with each wave. */
export function demolitionBefore(us: Units) {
  const S = us.sim; for (const u of us.home) if (tied(u) && u.mem.step !== 'over' && u.mem.step !== 'leave') loose(us, u);
  if (S.s.id === 'sandbox' && us.home.some(demolishes) && waves(S.s.groups).includes(S.tick)) rearm(us);
  for (const u of us.home) if (u.mem.boom && loaded(u) && !u.b.gone) { u.mem.spent = 1; u.mem.boom = 0; const p: V3 = [u.x, u.y, u.z]; if (u.mem.ride === 'air') land(us, u); explode(us, p, u.id, u.side); us.hurt(u, 99, u.id, 'Blown up with the barrel in his arms', 'burn'); }
}
