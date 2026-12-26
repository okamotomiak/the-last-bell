// The dwarven demolitionist: a vanguard who left his axes at home and carries a barrel of powder in both arms instead. He waits until the player shows him
// a target, swings over it on his steam cables, drops the barrel with the fuse burning, and swings away before it goes up. One barrel for each wave. After that he has a hand axe.
// Every choice about him is one of the numbers below. See "Dwarven demolitionist" in DESIGN.md.
import { label, type V3 } from './model.ts';
import { ENGINE, HZ } from './tune.ts';
import { add, clamp, dist, qo, rot, yawQ } from './math.ts';
import { footing } from './air.ts';
import { heart, vast } from './golem.ts';
import { charges, explode, HALF, letGo, POWDER } from './fuse.ts';
import { land, lift, unseen } from './irregulars.ts';
import { arc, BOILER, CABLE, face, hang, HIT, isHuge, middle, REEL, REELS, route, swatted, thrown, vanguard } from './vanguard.ts';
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
const CLEAR = POWDER.reach + 2;
/** How high over the barrel's place his middle is when he lets go, and ticks he hangs there afterwards. */
const OVER = 1.55, HANGS = 8, SPEED = 11.5;
/** The cables are fired for the way out at this part of the somersault. */
export const PARTS_AT = .45;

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
/** Top of an engine in its own space, where a barrel can lie. */
const DECK: Readonly<Partial<Record<string, readonly [number, number]>>> = { ballista: [1.1, 0], catapult: [.95, .3], mangonel: [1, 0], volley: [1.86, 0], ram: [2.13, 0], trebuchet: [3.2, 0], tower: [4.42, 0], bastion: [7.52, 0] };
export function deck(e: Engine): V3 { const h = ENGINE[e.type].dims[1], [up, out] = DECK[e.type] ?? [h + HALF, 0]; return [out, (e.type === 'tower' && e.b.lost! & 1 ? h * .7 + HALF : up) - h / 2, 0]; }
/** Where the barrel should come to lie: on the deck of an engine, or on the ground at somebody's feet, a little ahead of whoever walks. */
function place(us: Units, m: Mark, from: V3): V3 {
  const S = us.sim; if (m.engine) return add(S.pos(m.engine.b), rot(S.rotation(m.engine.b), deck(m.engine)));
  const o = m.person!, L = Math.hypot(from[0] - m.x, from[2] - m.z) || 1, k = o.r + .3, x = m.x + (from[0] - m.x) / L * k + m.vx * LEAD, z = m.z + (from[2] - m.z) / L * k + m.vz * LEAD; return [x, S.floor(x, z, us.feet(o) + .3) + HALF, z];
}
/** Where he hangs at the moment he lets go. */
const over = (rest: V3, from: V3, m: Mark): V3 => { const L = Math.hypot(from[0] - rest[0], from[2] - rest[2]) || 1, k = m.engine ? .3 : .45; return [rest[0] + (from[0] - rest[0]) / L * k, rest[1] + OVER, rest[2] + (from[2] - rest[2]) / L * k]; };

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
  if (step !== 'sling' && step !== 'over' && step !== 'leave') return seek(us, u) || vanguard(us, u);
  if (Number(m.seen) < t - 1) { begin(us, u, null); m.steam = Math.max(Number(m.steam ?? 0), t + 2 * HZ); m.seen = t; return false; } m.seen = t; // knocked down or carried off in the middle of it
  const k = t - Number(m.from), a: V3 = [+m.ax!, +m.ay!, +m.az!], f = markOf(us, m.prey as string, u.side); m.job = 'own';
  if (step === 'sling') {
    us.root(u); if (!f) { m.prey = null; begin(us, u, null); return false; } const here = us.at(u), rest = place(us, f, here); u.face = rest; u.pose = REEL.aim; u.poseT = Math.min(.99, k / REELS.aim);
    if (k === Math.round(REELS.aim * HIT)) S.emit('cable', u.id, `${label(u.id)} fired his steam cables`, hooked(f, rest, us), { other: f.id }); if (k < REELS.aim) return true;
    const c = over(rest, here, f), way = Math.hypot(rest[0] - here[0], rest[2] - here[2]) < CABLE.reach + 2 ? route(us, here, c, u.seed % 2 ? 1 : -1) : null; if (!way) { begin(us, u, null); m.steam = t + HZ; return false; }
    [m.ax, m.ay, m.az] = here; [m.gx, m.gy, m.gz] = c; [m.bulge, m.high] = way; m.take = Math.round(clamp((dist(here, c) + Math.abs(way[0]) + way[1]) / SPEED, .95, 1.8) * HZ); lift(u); u.path = []; m.job = 'own'; begin(us, u, 'over'); us.note(u, 'fight', `Swinging over ${nameOf(us, f)}`); return true;
  }
  if (step === 'over') {
    const n = Number(m.take), late = Math.round(REELS.smash * HIT), left = n - k;
    if (f && k < n) { const c = over(place(us, f, a), a, f); m.gx = +m.gx! + (c[0] - +m.gx!) * .2; m.gy = +m.gy! + (c[1] - +m.gy!) * .2; m.gz = +m.gz! + (c[2] - +m.gz!) * .2; }
    const c: V3 = [+m.gx!, +m.gy!, +m.gz!], s = Math.min(1, k / n), at = arc(a, c, +m.bulge!, +m.high!, s * (1.5 - .5 * s * s)), ahead = arc(a, c, +m.bulge!, +m.high!, Math.min(1, s + .15));
    if (k <= n) hang(u, at); face(u, s < .7 ? ahead[0] : c[0] + (c[0] - a[0]), s < .7 ? ahead[2] : c[2] + (c[2] - a[2]), .14); u.b.rb.setRotation(qo(yawQ(u.yaw)), true);
    if (left > late) { u.pose = REEL.fly; u.poseT = Math.min(.99, k / (n - late)); } else { u.pose = REEL.smash; u.poseT = clamp((late - left) / REELS.smash, 0, .99); }
    if (k === n) { if (f?.person && isHuge(f.person) && swatted(us, u, f.person)) { thrown(us, u, f.person, 'Swatted out of the air'); return true; } drop(us, u, f); }
    if (k >= n + HANGS) leave(us, u); return true;
  }
  // over backwards, a second shot of the cables, and away
  const n = Number(m.take), s = Math.min(1, k / n), c: V3 = [+m.gx!, +m.gy!, +m.gz!], ahead = arc(a, c, +m.bulge!, +m.high!, Math.min(1, s + .15)); hang(u, arc(a, c, +m.bulge!, +m.high!, s * (1.4 - .4 * s))); us.note(u, 'fight', 'Swinging clear of the barrel');
  if (k === Math.round(REELS.flip * PARTS_AT)) S.emit('cable', u.id, `${label(u.id)} fired his cables to get away`, [c[0], c[1] - .6, c[2]]);
  if (k > REELS.flip * .5) face(u, ahead[0], ahead[2], .16); u.b.rb.setRotation(qo(yawQ(u.yaw)), true);
  if (k < REELS.flip) { u.pose = REEL.flip; u.poseT = Math.min(.99, k / REELS.flip); } else { u.pose = REEL.fly; u.poseT = Math.min(.99, (k - REELS.flip) / Math.max(1, n - REELS.flip)); }
  if (k >= n) { land(us, u); m.job = 'own'; m.at = null; begin(us, u, 'alight'); u.pose = REEL.alight; u.poseT = 0; m.steam = t + BOILER.full * HZ; }
  return true;
}
const nameOf = (us: Units, m: Mark) => m.person ? us.name(m.person) : label(m.id);
/** What the hooks go into. */
const hooked = (m: Mark, rest: V3, us: Units): V3 => m.person ? [m.x, heart(m.person) + (vast(m.person) ? .5 : .2), m.z] : us.sim.pos(m.engine!.b)[1] > rest[1] ? rest : [rest[0], rest[1] - .3, rest[2]];
/** On his feet with a target: into reach, and off. */
function seek(us: Units, u: Person): boolean {
  const S = us.sim, t = S.tick, m = u.mem; if (m.step || !loaded(u) || t < Number(m.stunned ?? 0) || u.cap > 0) return false;
  if (PICKS === 'dwarf' && !m.prey && (t + u.i) % 12 === 0) m.prey = choice(us, u);
  if (!m.prey) return false; const f = markOf(us, m.prey as string, u.side); if (!f || S.orders.stance === 'back' && !m.sent) { m.prey = null; m.job = ''; us.go(u, null); us.note(u, 'guard', 'The target is gone'); return false; }
  m.job = 'own'; const d = Math.hypot(f.x - u.x, f.z - u.z), here = us.at(u), who = nameOf(us, f);
  if ((t + u.i) % 6 === 0 && t >= Number(m.steam ?? 0) && d < CABLE.reach) { const rest = place(us, f, here); if (d > CABLE.near + f.r && route(us, here, over(rest, here, f), u.seed % 2 ? 1 : -1)) { if (u.engine) us.quit(u); us.go(u, null); begin(us, u, 'sling'); m.seen = t; u.face = rest; us.note(u, 'fight', `Taking aim at ${who}`); return true; } }
  if (us.perched(u) || us.high(u)) { us.go(u, null); us.root(u); u.face = [f.x, u.y, f.z]; us.note(u, 'guard', d < CABLE.reach ? `Looking for a clear way over ${who}` : `Waiting for ${who} to come within ${CABLE.reach} metres`); return true; }
  u.face = null; const near = d < CABLE.near + f.r + 1 ? -4 : d - (CABLE.reach - 3); if (Math.abs(near) > .5 && ((t + u.i) % 30 === 0 || !u.goal)) { const L = Math.max(d, .1); us.go(u, { x: u.x + (f.x - u.x) / L * near, z: u.z + (f.z - u.z) / L * near, r: .6, why: 'Getting within reach' }, {}); }
  us.note(u, 'fight', `Getting within reach of ${who}`); return true;
}
/** Lets go of the barrel, its fuse alight. */
function drop(us: Units, u: Person, f: Mark | null) {
  const S = us.sim, a: V3 = [+u.mem.ax!, 0, +u.mem.az!]; let at: V3; if (f) at = place(us, f, a); else { const h = footing(us, u, u.x, u.z, u.y, .1) ?? S.floor(u.x, u.z, u.y); at = [u.x, h + HALF, u.z]; }
  const e = f?.engine; u.mem.spent = 1; u.mem.prey = null; const id = letGo(us, u, at, e?.id ?? null, e ? deck(e)[1] : 0);
  S.emit('plant', u.id, `${label(u.id)} dropped the barrel ${e ? 'on' : 'by'} ${f ? nameOf(us, f) : 'the ground'}`, at, { other: f?.id ?? id });
}
/** Off to his post if that is far enough away and the cables reach, or else to whatever clear spot is safest. */
function leave(us: Units, u: Person) {
  const m = u.mem, from: V3 = [u.x, u.y, u.z], c = charges(us).findLast(k => k.by === u.id)?.at ?? from; let best = Infinity, to: V3 | null = null, way: [number, number] | null = null;
  const tries: V3[] = [u.home]; for (const r of [7, 8.5, 6, 10]) for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6 + u.seed % 7; tries.push([c[0] + Math.sin(a) * r, from[1], c[2] + Math.cos(a) * r]); }
  for (const [i, p] of tries.entries()) {
    const away = Math.hypot(p[0] - c[0], p[2] - c[2]), d = Math.hypot(p[0] - from[0], p[2] - from[2]); if (away < CLEAR || d > CABLE.hop) continue; let s = i ? 6 + Math.hypot(p[0] - u.home[0], p[2] - u.home[2]) * .5 : 0;
    for (const f of us.list) if (f.side !== u.side && able(f) && !f.mem.ride) s += Math.max(0, 4 - Math.hypot(f.x - p[0], f.z - p[2])) * (isHuge(f) ? 4 : 2); if (s >= best) continue;
    const h = footing(us, u, p[0], p[2], i ? from[1] + 1 : p[1] + 1.2, .3, i ? undefined : .7) ?? (i ? footing(us, u, p[0], p[2], 2.5, .3) : null); if (h === null || from[1] - h > 13 || !i && Math.abs(h - p[1]) > .5) continue; const q: V3 = [p[0], h + middle(u), p[2]], w = route(us, from, q, 1); if (!w) continue; best = s; to = q; way = w;
  }
  if (!to || !way) { m.steam = us.sim.tick + BOILER.full * HZ; begin(us, u, null); m.high = us.feet(u); m.drop = us.sim.tick; land(us, u); return; }
  [m.ax, m.ay, m.az] = from; [m.gx, m.gy, m.gz] = to; [m.bulge, m.high] = way; m.take = Math.round(clamp((dist(from, to) + Math.abs(way[0]) + way[1]) / SPEED, 1.15, 1.9) * HZ); begin(us, u, 'leave');
}

/** Fire has got to him. */
export function scorched(u: Person) { if (FIRE_LIGHTS && loaded(u)) u.mem.boom = 1; }
/** Ticks at which another wave of a battle in the Sandbox sets out. */
export const waves = (groups: readonly { t: number; type?: string }[]) => { const seen = new Set<string | undefined>(), out: number[] = []; for (const g of [...groups].sort((a, b) => a.t - b.t)) { if (seen.has(g.type)) { seen.clear(); out.push(Math.round(g.t * HZ)); } seen.add(g.type); } return out; }; // the same kind coming again means another wave
/** Every tick: the barrel in burning arms goes up, and the Sandbox hands out new ones with each wave. */
export function demolitionBefore(us: Units) {
  const S = us.sim; if (S.s.id === 'sandbox' && us.home.some(demolishes) && waves(S.s.groups).includes(S.tick)) rearm(us);
  for (const u of us.home) if (u.mem.boom && loaded(u) && !u.b.gone) { u.mem.spent = 1; u.mem.boom = 0; const p: V3 = [u.x, u.y, u.z]; if (u.mem.ride === 'air') land(us, u); explode(us, p, u.id, u.side); us.hurt(u, 99, u.id, 'Blown up with the barrel in his arms', 'burn'); }
}
