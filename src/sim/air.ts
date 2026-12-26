// Everything that flies, and whoever it carries. In the air a body has no weight and touches nobody: it steers over whatever stands below, and
// only `down` puts it back among the others, on clear footing. One field, mem.caught, says who carries someone, so nobody is ever carried twice.
// Raiders: bats, harpy, wyvern. The castle: the giant eagle. The griffin shares the flight and lives in saddle.ts.
import { isBow, label, type V3 } from './model.ts';
import { ANIM, HZ } from './tune.ts';
import { clamp, qo, wrap, yawQ } from './math.ts';
import { land, lift, under, unseen } from './irregulars.ts';
import { covers, braced, pointed } from './pikes.ts';
import { beneath, flatten, type Blow } from './slam.ts';
import { able, type Person, type Units } from './units.ts';

/** What the recording shows a flyer doing. On the ground it uses the ordinary codes. */
export const WING = { fly: ANIM.wall, dive: ANIM.roof, land: ANIM.work, clutch: ANIM.crank, shove: ANIM.sweep } as const;
export const FLOCK = 5, BATS_STAY = 20 * HZ, DAZED = 55, LONELY = 2.4;
const SPEED: Record<string, number> = { batSwarm: 6, harpy: 5.4, wyvern: 6, giantEagle: 8.5, griffin: 6 }, ROOM: Record<string, number> = { batSwarm: 1.1, harpy: 2, wyvern: 2.2, giantEagle: 2.4, griffin: 1.8 };
export const flyer = (u: { type: string }) => u.type in SPEED;
export const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const middle = (u: Person) => u.hh + u.r + .03, foes = (us: Units, u: Person, pick: (o: Person) => boolean) => us.list.filter(o => o.side !== u.side && able(o) && !o.b.animal && !o.mem.hidden && o.state !== 'retreat' && !unseen(o, u) && pick(o));

/** Steers through the air towards the middle of `to`, over anything in between. Returns how far there is to go. `touch` allows it down to the height asked for. */
export function soar(us: Units, u: Person, to: V3, touch = false, k = 1): number {
  const S = us.sim, rb = u.b.rb, p = rb.translation(), lv = rb.linvel(), dx = to[0] - p.x, dz = to[2] - p.z, d = Math.hypot(dx, dz), sp = SPEED[u.type] * k; if (!u.mem.ride) lift(u);
  if ((S.tick + u.i) % 3 === 0 || u.mem.over === undefined) { let top = 0; for (const a of [0, .7, 1.5, 2.4]) { const e = Math.min(a, d) / (d || 1), h = under(us, p.x + dx * e, 18, p.z + dz * e); if (h) top = Math.max(top, h.y); } u.mem.over = top; }
  const near = touch && d < .9, clear = Number(u.mem.over) + ROOM[u.type] * (touch ? clamp(d / 3, .2, 1) : 1) + middle(u), y = near ? to[1] : Math.max(clear, to[1] + (touch ? Math.min(2.5, d * .4) : 0)), low = clear - p.y;
  const go = Math.min(sp, d * 2.4 + (touch ? .15 : .5)) * clamp(1.5 - low * 1.2, .06, 1), want: V3 = [d > .02 ? dx / d * go : 0, clamp((y - p.y) * (u.mem.stoop ? 6 : 2.6), u.mem.stoop ? -8 : touch ? -2.6 : -5, 4.2), d > .02 ? dz / d * go : 0], q = u.type === 'batSwarm' ? .16 : .075;
  const nx = lv.x + (want[0] - lv.x) * q, ny = lv.y + (want[1] - lv.y) * q * 1.4, nz = lv.z + (want[2] - lv.z) * q, hs = Math.hypot(nx, nz); rb.setLinvel({ x: nx, y: ny, z: nz }, true); rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
  if (hs > .7) u.yaw = wrap(u.yaw + clamp(wrap(Math.atan2(nx, nz) - u.yaw), -.075, .075)); rb.setRotation(qo(yawQ(u.yaw)), true);
  u.pose = near || (touch && d < 2) ? WING.land : WING.fly; u.poseT = clamp(.4 + ny * .16 + (hs < 1.5 ? .2 : 0), 0, .99); return Math.hypot(d, to[1] - p.y);
}
/** Footing that somebody of this size can come down on: level, solid, and with nobody standing there. The height of it, or null. With `on` it
 *  comes down on top of its enemies all the same, as a griffin always does (slam.ts), unless they weigh more than it does. */
export function footing(us: Units, u: Person, x: number, z: number, from: number, r = .55, alone = r + .7, on = u.type === 'griffin'): number | null {
  const h = under(us, x, from, z); if (!h || h.y < -.05) return null; for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r]]) { const k = under(us, x + a, h.y + 1, z + b, 1.6); if (!k || Math.abs(k.y - h.y) > .28) return null; }
  return us.list.some(o => o !== u && o.mem.ride !== u.id && !o.b.gone && o.state !== 'down' && !(on && o.side !== u.side && o.mass < u.mass) && Math.abs(us.feet(o) - h.y) < 1.4 && Math.hypot(o.x - x, o.z - z) < alone) ? null : h.y;
}
/** Comes down at a spot. True once it stands there; the spot is looked at again on the way, and `null` says it is no longer any good. */
export function down(us: Units, u: Person, at: V3, r = .55, alone = r + .7): boolean | null {
  const d = soar(us, u, [at[0], at[1] + middle(u), at[2]], true); if (d < 2.6 && (us.sim.tick + u.i) % 6 === 0 && footing(us, u, at[0], at[2], at[1] + 1.2, r, alone, u.type === 'griffin' || !!u.mem.smash) === null) return null;
  if (d > .16) return false; land(us, u); u.mem.over = undefined; return true;
}
/** Away, over the edge the raiders come from or behind the bell. */
export function leave(us: Units, u: Person, why: string) {
  const S = us.sim, e = S.s.entry, y = S.s.yard, x = (e.x0 + e.x1) / 2 + (u.seed % 7 - 3), z = u.side === 'raid' ? e.z1 + 1 : y.z0 - 1; if (u.mem.prey) letDown(us, us.find(u.mem.prey as string), 'Let go');
  us.note(u, 'retreat', why); const d = soar(us, u, [x, 7, z]); if (d < 2.5) S.later(() => S.remove(u.b));
}

// ---- carried through the air ----
/** How far the head of whoever is carried comes up between the legs of what carries them, so that the claws close on the shoulders. */
const GRIP = .34;
export function seize(us: Units, u: Person, o: Person) {
  const was = o.mem.caught ? us.find(o.mem.caught as string) : undefined; if (was) { was.mem.prey = null; was.mem.retry = us.sim.tick + 5 * HZ; } us.quit(o); if (o.cap > 0) us.letGo(o); lift(o); o.path = []; o.seat = null; o.mem.job = 'own'; o.mem.caught = u.id; u.mem.prey = o.id;
}
/** Lets go of someone in mid air. What the fall does to them is settled once, on the ground (irregularsBefore). */
export function letDown(us: Units, o: Person | undefined, why: string) {
  if (!o?.mem.caught) return; const by = us.find(o.mem.caught as string); if (by) by.mem.prey = null; o.mem.caught = null; if (o.b.gone || !able(o)) return; o.mem.high = us.feet(o); o.mem.drop = us.sim.tick; us.topple(o, why, by?.id ?? null);
}
/** Puts someone down on their feet. */
const setDown = (us: Units, o: Person) => { const by = us.find(o.mem.caught as string); if (by) by.mem.prey = null; o.mem.caught = null; land(us, o); o.mem.job = ''; us.note(o, o.side === 'home' ? 'guard' : 'seek', 'Back on their feet'); };
export function airBefore(us: Units) {
  for (const o of us.list) if (o.mem.caught && !o.b.gone) {
    const by = us.find(o.mem.caught as string); if (o.state === 'down' || o.state === 'fallen') { if (by) by.mem.prey = null; o.mem.caught = null; continue; }
    if (!by || by.b.gone || !able(by) || by.mem.prey !== o.id) { letDown(us, o, by ? `Dropped by ${us.name(by)}` : 'Dropped'); continue; }
    const p = by.b.rb.translation(), l = by.b.rb.linvel(); o.b.rb.setTranslation({ x: p.x - l.x * .045, y: p.y - by.hh - by.r - o.hh - o.r + GRIP, z: p.z - l.z * .045 }, true); o.b.rb.setLinvel(l, true); o.b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true); o.yaw = by.yaw; o.b.rb.setRotation(qo(yawQ(o.yaw)), true);
  }
}

/** Raiders with wings see to people first: the bell is for when nobody is left, or when they could get at nobody for a while. */
export const hunting = (us: Units, u: Person) => u.side === 'raid' && (flyer(u) || u.type === 'griffinKnight') && us.sim.tick - Number(u.mem.sated ?? us.sim.tick) < 20 * HZ && us.list.some(o => o.side !== u.side && able(o) && !o.b.animal && !o.mem.hidden && !flyer(o));

// ---- bats ----
/** One hire is a whole flock. */
export function flock(us: Units, u: Person) { u.nerve = Infinity; u.mem.n = 0; for (let i = 1; i < FLOCK; i++) { const o = us.follow(u, 'batSwarm'); o.nerve = Infinity; o.mem.flock = u.id; o.mem.n = i; } }
function bat(us: Units, u: Person) {
  const S = us.sim, t = S.tick, m = u.mem; m.born ??= t; const age = t - Number(m.born), n = Number(m.n ?? 0);
  if (u.side === 'raid' && (age > BATS_STAY || u.state === 'retreat')) return leave(us, u, 'Flying off');
  if ((t + u.i) % 30 === 0 || !m.mark) { const near = foes(us, u, o => far(o, u) < (u.side === 'home' ? 14 : 60)).filter((o, _, all) => !flyer(o) || all.every(flyer)), bows = near.filter(o => isBow(o.type)), score = (o: Person) => bows.filter(k => far(k, o) < 2.5).length * 6 - far(o, u); m.mark = (bows.length ? bows : near).sort((a, b) => score(b) - score(a))[n % 2 && bows.length > 1 ? 1 : 0]?.id ?? null; }
  const f = m.mark ? us.find(m.mark as string) : undefined, a = t * (.034 + n * .004) * (n % 2 ? 1 : -1) + n * 1.26, bob = Math.sin(t * .07 + n * 2.1);
  if (!f || !able(f)) { m.mark = null; us.note(u, u.side === 'home' ? 'guard' : 'seek', 'Circling'); const c = u.side === 'home' ? u.home : us.objective(u); soar(us, u, [c[0] + Math.sin(a) * 2.2, 3 + bob * .5, c[2] + Math.cos(a) * 2.2]); return; }
  const beat = (t + n * 31) % 96, swoop = beat < 40; us.note(u, 'fight', `Flying in ${us.name(f)}'s face`); if (beat === 0) m.bit = 0;
  const to: V3 = swoop ? [f.x, f.y + .55, f.z] : [f.x + Math.sin(a) * (1.7 + bob * .5), f.y + 1.5 + bob * .5, f.z + Math.cos(a) * (1.7 + bob * .5)], d = Math.hypot(to[0] - u.x, to[1] - u.y, to[2] - u.z); m.over = 0;
  // small enough to go between people, so it does not have to stay above them
  const rb = u.b.rb, lv = rb.linvel(); if (!m.ride) lift(u); if (d > 4) soar(us, u, to); else { const sp = SPEED.batSwarm * (swoop ? 1 : .75), w = [0, 1, 2].map(i => (to[i] - [u.x, u.y, u.z][i]) / Math.max(d, .3) * sp), x = lv.x + (w[0] - lv.x) * .13, y = lv.y + (w[1] - lv.y) * .13, z = lv.z + (w[2] - lv.z) * .13; rb.setLinvel({ x, y, z }, true); u.yaw = Math.atan2(x, z); rb.setRotation(qo(yawQ(u.yaw)), true); u.pose = swoop ? WING.dive : WING.fly; u.poseT = .6; }
  if (swoop && d < .8 && !m.bit) { m.bit = 1; f.mem.dazed = t + DAZED; if (f.hp > 1 && S.rand(t, u.i + 51) < .05) us.hurt(f, 1, u.id, 'Bitten by a bat', 'cut'); }
}
/** Something in their face: they cannot aim. */
export const dazed = (us: Units, u: Person) => us.sim.tick < Number(u.mem.dazed ?? -1);

// ---- harpy and eagle ----
const light = (o: Person) => !flyer(o) && !o.mem.ride && !o.mem.step && !o.engine && o.mass <= 112 && o.type !== 'warg' && o.type !== 'villager' && o.type !== 'knight' && o.type !== 'griffinKnight';
/** Out of reach of any friend. */
export const lonely = (us: Units, o: Person) => !us.list.some(k => k !== o && k.side === o.side && !k.b.gone && k.state !== 'down' && k.type !== 'villager' && !k.mem.ride && far(k, o) < LONELY && Math.abs(k.y - o.y) < 1.6);
/** Close enough above them for the claws to reach. */
const over = (u: Person, f: Person) => Math.hypot(f.x - u.x, f.y + f.hh + f.r + u.hh - u.y, f.z - u.z);
/** Stoops on someone and rakes them. True on the tick it strikes. */
function rake(us: Units, u: Person, f: Person, harm: number, why: string): boolean {
  const S = us.sim, t = S.tick, m = u.mem; if (t < Number(m.ready ?? 0)) { const a = t * .02 + u.i; soar(us, u, [f.x + Math.sin(a) * 3.4, f.y + 3.6, f.z + Math.cos(a) * 3.4]); return false; }
  const d = soar(us, u, [f.x + f.vx * .4, f.y + f.hh + f.r + u.hh, f.z + f.vz * .4], true, 1.25), k = Math.min(d, over(u, f)); u.pose = k < 1.6 ? ANIM.strike : WING.dive; u.poseT = k < 1.6 ? .55 : .5; us.note(u, 'fight', `Diving at ${us.name(f)}`); if (k > .75) return false;
  m.ready = t + 130; m.hits = Number(m.hits ?? 0) + 1; const l = u.b.rb.linvel(); us.hurt(f, harm, u.id, why, 'cut', undefined, [l.x, -1, l.z]); if (f.hp > 0 && !f.mem.ride && f.mass < 200) us.topple(f, why, u.id); return true;
}
function harpy(us: Units, u: Person) {
  const S = us.sim, t = S.tick, m = u.mem; m.born ??= t; if (u.state === 'retreat' || (u.side === 'raid' && t - Number(m.born) > 70 * HZ)) return leave(us, u, 'Flying off');
  const held = m.prey ? us.find(m.prey as string) : undefined;
  if (held?.mem.caught === u.id) {
    const e = S.s.entry, to: V3 = [clamp(u.x, e.x0 + 1, e.x1 - 1), 0, u.side === 'raid' ? Math.max(e.z0, Number(m.fz) + 6) : Number(m.fz) + 7], g = S.floor(to[0], to[2]), d = soar(us, u, [to[0], g + 1.9 + held.hh * 2 + held.r * 2 + middle(u), to[2]], false, .8), slow = t - Number(m.from) < 22; if (slow) u.b.rb.setLinvel({ x: 0, y: -.5, z: 0 }, true); // dips under the weight first
    u.pose = WING.clutch; u.poseT = .8; us.note(u, 'fight', `Carrying off ${us.name(held)}`); if (d < 1.2 || t - Number(m.from) > 8 * HZ) { letDown(us, held, 'Dropped by a harpy'); m.retry = t + 5 * HZ; } return;
  }
  m.prey = null; if (((t + u.i) % 20 === 0 || !m.mark) && t >= Number(m.retry ?? 0)) { const all = foes(us, u, light), bows = all.filter(o => isBow(o.type)); m.mark = (bows.length ? bows : all).filter(o => lonely(us, o)).sort((a, b) => far(a, u) - far(b, u))[0]?.id ?? null; } // archers before anybody else
  const f = m.mark ? us.find(m.mark as string) : undefined;
  if (f && able(f) && light(f) && t >= Number(m.retry ?? 0)) {
    if (!lonely(us, f)) { m.mark = null; m.retry = t + HZ; return; }
    const d = soar(us, u, [f.x, f.y + f.hh + f.r + u.hh + u.r + .02 - GRIP, f.z], far(f, u) < 3.4, 1.15); if (d < 2.4) { u.pose = WING.dive; u.poseT = clamp(1 - d / 2.4, 0, .99); } us.note(u, 'fight', `Coming for ${us.name(f)}`);
    if (d < .42) { seize(us, u, f); m.from = t; m.fz = f.z; m.mark = null; S.emit('climb', u.id, `${label(u.id)} carried off ${us.name(f)}`, us.at(f), { other: f.id }); us.note(f, 'hesitate', 'Carried off by a harpy'); } return;
  }
  const o = foes(us, u, k => u.side === 'raid' || far(k, u) < 24).sort((a, b) => far(a, u) - far(b, u) + 60 * (+isBow(b.type) - +isBow(a.type)))[0]; if (o && t - Number(m.born) > 6 * HZ) { rake(us, u, o, 1, 'Raked by a harpy'); return; }
  const c = u.side === 'home' ? u.home : o ? [o.x, 0, o.z] : us.objective(u), a = t * .02 + u.i; us.note(u, u.side === 'home' ? 'guard' : 'seek', 'Looking for somebody alone'); soar(us, u, [c[0] + Math.sin(a) * 3.5, 4.4, c[2] + Math.cos(a) * 3.5]);
}
/** They come two at a time and stay until the wave they were called for is over: nobody left for `quiet`, and nobody due within `lull`, for a longer wait is a
 *  wave of its own. In the Long Siege the next wave ends it too, unless it was less than `eve` seconds off when they were called. */
export const EAGLE = { quiet: 3 * HZ, lull: 20 * HZ, eve: 15 } as const;
function waveOver(us: Units, u: Person): boolean {
  const S = us.sim, t = S.tick, m = u.mem, raid = S.realm?.raid(), foes = us.list.some(o => o.side !== u.side && !o.b.gone && o.state !== 'down' && o.state !== 'retreat') || S.engines.threat();
  if (raid) { m.wave ??= (foes || raid.pending) && raid.next > EAGLE.eve ? raid.n : raid.n + 1; if (raid.n !== m.wave) return raid.n > Number(m.wave); }
  if (foes || raid?.pending) { m.met = 1; m.calm = null; return false; } // called before anyone was there, they wait for the first to come
  const due = raid ? Infinity : us.nextArrival(); if (due - t < EAGLE.lull || (!m.met && due < Infinity)) { m.calm = null; return false; }
  m.calm ??= t; return t - Number(m.calm) >= EAGLE.quiet;
}
function eagle(us: Units, u: Person) {
  const S = us.sim, t = S.tick, m = u.mem, held = m.prey ? us.find(m.prey as string) : undefined, mate = us.list.find(o => o !== u && o.type === 'giantEagle' && o.side === u.side && able(o));
  if (held?.mem.caught === u.id && !held.b.gone) { // somebody who died of their wounds on the way is let go
    if (!m.tx) { const B = us.objective(u), tries: V3[] = [[held.home[0], held.home[1], held.home[2]]]; for (const r of [2, 3.2, 4.4]) for (let k = 0; k < 8; k++) tries.push([B[0] + Math.sin(k * .785) * r, 0, B[2] + Math.cos(k * .785) * r]); for (const p of tries) { const y = footing(us, held, p[0], p[2], p[1] + 2.5, .35, .7); if (y !== null) { [m.tx, m.ty, m.tz] = [p[0], y, p[2]]; break; } } }
    if (!m.tx) { [m.tx, m.ty, m.tz] = [u.x, S.floor(u.x, u.z), u.z]; } const at: V3 = [+m.tx!, +m.ty! + 2 * (held.hh + held.r) + .02 - GRIP + middle(u), +m.tz!]; const d = soar(us, u, at, true, .7); u.pose = WING.clutch; u.poseT = .9; us.note(u, 'fight', `Bringing ${us.name(held)} back`);
    if (d < .25 || (Math.hypot(at[0] - u.x, at[2] - u.z) < .3 && us.feet(held) < +m.ty! + .15)) { setDown(us, held); S.emit('recover', held.id, `${label(u.id)} set ${us.name(held)} down`, us.at(held)); } return;
  }
  m.prey = null; if (m.off || waveOver(us, u)) { m.off = 1; return leave(us, u, 'Flying home'); }
  const thief = us.list.find(o => o.side !== u.side && o.mem.prey && able(o)), prey = thief && us.find(thief.mem.prey as string);
  if (prey) { const d = soar(us, u, [prey.x + prey.vx * .45, prey.y + prey.hh + prey.r + middle(u) + .02 - GRIP, prey.z + prey.vz * .45], true, 1.3); u.pose = WING.dive; u.poseT = clamp(1 - d / 6, 0, .99); us.note(u, 'fight', `After ${us.name(thief!)}`); if (Math.hypot(prey.x - u.x, prey.z - u.z) < .8 && Math.abs(prey.y + prey.hh + prey.r + middle(u) - u.y) < .9) { const from = thief!; seize(us, u, prey); m.tx = null; from.mem.ready = t + 2 * HZ; S.emit('climb', u.id, `${label(u.id)} took ${us.name(prey)} back from ${us.name(from)}`, us.at(prey), { other: from.id }); us.note(prey, 'hesitate', 'Caught by the eagle'); } return; }
  // whoever stands about without a shield over them, engine crews before anyone
  if ((t + u.i) % 30 === 0 || !m.mark) { const open = foes(us, u, o => o.type !== 'shield' && o.mass < 200 && !us.skies.busy(o) /* its mate sees to those */), s = (o: Person) => far(o, u) - (o.engine ? 30 : isBow(o.type) ? 6 : 0); open.sort((a, b) => s(a) - s(b)); m.mark = (open.find(o => o.id !== mate?.mem.mark) ?? open[0])?.id ?? null; } // not the one its mate is after, unless there is nobody else
  const f = m.mark ? us.find(m.mark as string) : undefined; if (f && able(f) && !us.skies.busy(f)) { rake(us, u, f, 2, 'Struck by a giant eagle'); return; } const e = S.s.entry, a = t * .015 + (mate && mate.i < u.i ? Math.PI : 0); us.note(u, 'guard', 'Circling over the yard'); soar(us, u, [(e.x0 + e.x1) / 2 + Math.sin(a) * 5, 6, e.z0 - 4 + Math.cos(a) * 4]);
}

// ---- wyvern ----
/** Coming down on people: like a griffin (SLAM in saddle.ts), with less behind it. It takes a knot of so many to be worth it, or some seconds of finding no other way to anybody. */
export const SMASH: Blow & { knot: number; patience: number } = { r: 1.8, under: .9, harm: 1, stun: 1.5 * HZ, rest: 14 * HZ, speed: 3.4, more: 2.2, knot: 3, patience: 10 * HZ };
/** So many pikes are a wall: it does not land before them, does not walk up to them, and is off again when they come round to it. */
const WALL = 2;
/** It gets in a bite or so before it minds them. */
const STAND = 1.4 * HZ;
/** Clear ground beside something, on whichever side the tail and wings have most room. */
export function beside(us: Units, u: Person, x: number, z: number, y: number, r0: number, wide = .75, alone = 1.5, most = 1.8): V3 | null {
  let best = 1e9, out: V3 | null = null; for (const r of [r0, r0 + .8, r0 + 1.8]) if (r <= r0 + most) for (let k = 0; k < 12; k++) { const px = x + Math.sin(k * Math.PI / 6) * r, pz = z + Math.cos(k * Math.PI / 6) * r, g = footing(us, u, px, pz, y + 2.4, wide, alone); if (g === null || Math.abs(g - y) > 1.2 || us.sim.nav.cell(px, pz) < 0) continue; const pikes = pointed(us, u.side, px, pz, g); if (pikes >= WALL) continue; const tail = [1.3, 2.4].filter(d => { const h = under(us, px + (px - x) / r * d, y + 2.4, pz + (pz - z) / r * d, 4); return !h || Math.abs(h.y - g) > .5; }).length, s = Math.hypot(px - u.x, pz - u.z) + r * 2 + tail * 5 + pikes * 6; if (s < best) { best = s; out = [px, g, pz]; } } return out;
}
function wyvern(us: Units, u: Person): boolean {
  const S = us.sim, t = S.tick, m = u.mem; m.born ??= t; m.sated ??= t; if (u.state === 'retreat') { leave(us, u, 'Flying off'); return true; }
  /** Waits for its next chance rather than walk to the bell. */
  const bides = () => { if (!hunting(us, u)) return false; us.root(u); m.job = 'own'; us.note(u, 'fight', 'Looking for prey'); return true; };
  if (!m.ride) { // on its feet: jaws and wings only now
    const near = us.foe(u, 2.5, o => o.state !== 'retreat' && !flyer(o)), engine = within(us, u), swinging = m.swung === t - 1 && Number(m.swing) < t - 1; u.face = null;
    // the points have come round to it: up and away, and down on them again from above later
    if (!swinging && t - Number(m.stood ?? t) > STAND && us.list.filter(k => k.side !== u.side && braced(us, k) && covers(us, k, u)).length >= WALL) { const at = quarry(us, u); if (at) aims(u, at); else m.tx = null; m.sated = t; m.stalk = undefined; soar(us, u, [u.x, us.feet(u) + 5, u.z]); us.note(u, 'fight', 'Away from the pikes'); return true; }
    // An engine it could get at from somewhere else is worth more than whoever stands before it: it bites once or twice, and is off.
    if (near && !engine && !swinging && t >= Number(m.retry ?? 0)) { const at = engineSpot(us, u); if (at) { m.sated = t; aims(u, at); soar(us, u, [at.p[0], at.p[1] + 3, at.p[2]]); us.note(u, 'fight', 'Taking off'); return true; } m.retry = t + 2 * HZ; }
    if (near && !engine) {
      m.idle = m.sated = t; m.stalk = undefined; m.job = 'own'; us.go(u, { x: u.x, z: u.z, r: .5, why: 'Standing over them' }); us.root(u); u.face = us.at(near); us.note(u, 'fight', `Snapping at ${us.name(near)}`); const shove = Math.floor((Number(m.blows ?? 0)) % 3) === 2;
      us.swing(u, shove ? 96 : 80, shove ? WING.shove : ANIM.strike, () => { m.blows = Number(m.blows ?? 0) + 1; for (const o of foes(us, u, o => far(o, u) < (shove ? 2.9 : 2.6) && Math.abs(us.feet(o) - us.feet(u)) < 1.2 && Math.abs(wrap(Math.atan2(o.x - u.x, o.z - u.z) - u.yaw)) < (shove ? 1.4 : .5)).slice(0, shove ? 9 : 1)) { const d: V3 = [o.x - u.x, 0, o.z - u.z]; if (!shove) us.hurt(o, 2, u.id, 'Bitten by a wyvern', 'cut', undefined, d); us.quit(o); if (o.hp > 0 && !o.mem.ride) us.push(o, d, shove ? 4.4 : 2.4, u.id); } }, near); return true;
    }
    // the engine before anybody, until it is a wreck. Every third blow is a sweep of its wings, if somebody stands close enough to get one
    if (engine) {
      const { e, p } = engine, on = Math.hypot(p[0] - u.x, p[2] - u.z) < .8, shove = !!near && Number(m.blows ?? 0) % 3 === 2 || swinging && u.pose === WING.shove;
      m.idle = m.sated = t; m.stalk = undefined; m.job = 'own'; us.go(u, { x: u.x, z: u.z, r: .5, why: 'Tearing at an engine' }); us.root(u); if (!on) u.face = p; us.note(u, 'work', `Tearing at ${label(e.id)}`);
      us.swing(u, shove ? 96 : 80, shove ? WING.shove : ANIM.strike, () => {
        m.blows = Number(m.blows ?? 0) + 1; if (shove) { sweep(us, u); return; }
        if (on || Math.abs(wrap(Math.atan2(p[0] - u.x, p[2] - u.z) - u.yaw)) < .6) S.engines.harm(e, .3, u.id, 'Torn apart by a wyvern');
      }); return true;
    }
    // nobody within reach: it walks, on its hind feet and the knuckles of its wings, to whoever is closest
    const prey = targets(us, u).length ? undefined : us.foe(u, 8, o => o.state !== 'retreat' && !flyer(o) && !o.mem.ride && Math.abs(us.feet(o) - us.feet(u)) < 1.2 && pointed(us, u.side, o.x + (u.x - o.x) / (far(o, u) || 1) * 1.9, o.z + (u.z - o.z) / (far(o, u) || 1) * 1.9, us.feet(o)) < WALL);
    if (prey && t >= Number(m.balk ?? 0)) {
      if (u.goal && u.plannedAt > 0 && !u.ok || t - Number(m.stalk ?? t) > 5 * HZ) { m.balk = t + 6 * HZ; m.stalk = undefined; } // it cannot get there on foot
      else { m.stalk ??= t; m.sated = t; m.job = 'own'; us.go(u, { x: prey.x, z: prey.z, r: 1.9, why: `Stalking ${us.name(prey)}` }); us.note(u, 'fight', `Stalking ${us.name(prey)}`); return true; }
    }
    if (t - Number(m.idle ?? t) < 2.5 * HZ && m.idle !== undefined) { us.root(u); m.job = 'own'; return true; }
    if (t < Number(m.retry ?? 0)) return bides(); const at = quarry(us, u), steps = at ? Math.hypot(at.p[0] - u.x, at.p[2] - u.z) : 0;
    // knocked back a step or two from an engine: it walks up to it again
    if (at && steps < 1.5 && steps > .3 && targets(us, u).length && Math.abs(at.p[1] - us.feet(u)) < .6 && t - Number(m.stalk ??= t) < 3 * HZ) { m.sated = t; m.job = 'own'; us.go(u, { x: at.p[0], z: at.p[2], r: .3, why: 'Stepping up to an engine' }); us.note(u, 'fight', 'Stepping up to an engine'); return true; }
    m.stalk = undefined; if (!at || steps < 1.5) { m.retry = t + 3 * HZ; return bides(); } m.sated = t; aims(u, at);
    soar(us, u, [at.p[0], at.p[1] + 3, at.p[2]]); us.note(u, 'fight', 'Taking off'); return true;
  }
  if (!m.tx || Math.hypot(+m.tx - u.x, +m.tz! - u.z) > 6) m.stalled = m.tx ? undefined : m.stalled; else m.stalled ??= t;
  if (!m.tx || ((t + u.i) % 90 === 0 && !m.struck)) { const at = quarry(us, u); if (at) aims(u, at); else m.tx = null; }
  if (!m.tx) { m.balks ??= t; const o = u.side === 'raid' ? foes(us, u, k => !flyer(k)).sort((a, b) => far(a, u) - far(b, u))[0] : undefined, c = u.side === 'home' ? u.home : o ? us.at(o) : us.objective(u), a = t * .016; soar(us, u, [c[0] + Math.sin(a) * 6, 6, c[2] + 3 + Math.cos(a) * 6]); us.note(u, 'seek', 'Looking for room to land'); return true; }
  const at: V3 = [+m.tx, +m.ty!, +m.tz!], off = Math.hypot(at[0] - u.x, at[2] - u.z);
  // pikes point forward, not up: it comes over them, and then straight down
  if (m.smash && off > .7 && !m.stoop && !m.struck) { us.note(u, 'fight', 'Coming down on them'); if ((t + u.i) % 10 === 0 && !knot(us, u, at)) m.tx = null; soar(us, u, [at[0], at[1] + 3.4 + middle(u), at[2]], false, 1.15); return true; }
  if (m.smash) m.stoop = +!m.struck; else if (off < 5 && (t + u.i) % 6 === 0 && pointed(us, u.side, at[0], at[2], at[1]) >= WALL) { m.tx = null; return true; } // they have turned that way
  // they are thrown as it hits them, and it settles where they stood
  if (m.stoop && !m.struck && us.feet(u) - at[1] < 1.5) {
    m.struck = 1; const hit = flatten(us, u, u, at, SMASH, 'Crushed under a wyvern', 'Knocked flat when a wyvern landed'); if (hit.length) S.emit('slam', u.id, `${label(u.id)} landed on ${hit.length === 1 ? us.name(hit[0]) : `${hit.length} of them`}`, at, { power: .55 }); else m.struck = 0; if (m.struck) m.stoop = 0; // and it brakes
  }
  us.note(u, 'fight', m.smash ? 'Coming down on them' : 'Coming in to land'); const done = down(us, u, [+m.tx!, +m.ty!, +m.tz!], Number(m.wide), Number(m.alone)); if (done === null) { m.tx = null; m.smash = m.stoop = m.struck = 0; } else if (done) { m.tx = null; m.balks = undefined; m.stood = t; m.stalled = undefined; m.idle = t; m.retry = t + 6 * HZ; us.root(u, 20);
    if (!m.struck) S.emit('slam', u.id, `${label(u.id)} landed`, us.at(u), { power: .4 }); m.smash = m.stoop = m.struck = 0; } return true;
}
/** A sweep of its wings throws off whoever stands before it. */
function sweep(us: Units, u: Person) {
  for (const o of foes(us, u, o => far(o, u) < 2.9 && Math.abs(us.feet(o) - us.feet(u)) < 1.2 && Math.abs(wrap(Math.atan2(o.x - u.x, o.z - u.z) - u.yaw)) < 1.4).slice(0, 9)) { us.quit(o); if (!o.mem.ride) us.push(o, [o.x - u.x, 0, o.z - u.z], 4.4, u.id); }
}
/** The engines it goes for, nearest first. */
const targets = (us: Units, u: Person) => us.sim.engines.list.filter(e => e.side !== u.side && e.alive && (e.type === 'ballista' || e.type === 'mangonel' || u.side === 'home')).map(e => ({ e, p: us.sim.pos(e.b) })).sort((a, b) => Math.hypot(a.p[0] - u.x, a.p[2] - u.z) - Math.hypot(b.p[0] - u.x, b.p[2] - u.z));
type Target = ReturnType<typeof targets>[number];
/** The engine it can tear at from where it stands: beside it, or on top of it. */
const within = (us: Units, u: Person) => targets(us, u).find(({ e, p }) => { const y = us.feet(u) - (p[1] - e.b.dims[1] / 2); return Math.hypot(p[0] - u.x, p[2] - u.z) < 2.9 + Math.max(e.b.dims[0], e.b.dims[2]) / 2 && y > -1.2 && y < e.b.dims[1] + .4; });
/** Where it comes down, and how much room that takes: level ground so far to each side, and nobody nearer than `alone`. */
type Spot = { p: V3; wide: number; alone: number; /** on top of whoever stands there */ smash?: true };
const aims = (u: Person, at: Spot) => { [u.mem.tx, u.mem.ty, u.mem.tz] = at.p; u.mem.struck = 0; u.mem.wide = at.wide; u.mem.alone = at.alone; u.mem.smash = +!!at.smash; u.mem.stoop = 0; };
/** So many people round an engine keep it from coming down there. */
const CROWD = 4;
/** Room at an engine: clear ground, or else a narrow place such as a wall walk, or else on top of the engine itself. If somebody on the ground
 *  has kept moving to where it would land for some seconds, it goes for the top at once. */
function perch(us: Units, u: Person, { e, p }: Target): Spot | null {
  const half = Math.max(e.b.dims[0], e.b.dims[2]) / 2, y = p[1] - e.b.dims[1] / 2, hurry = us.sim.tick - Number(u.mem.stalled ?? us.sim.tick) > 2 * HZ, open = !hurry && beside(us, u, p[0], p[2], y, 2.3 + half, .75, 1.5, 0 /* any further off and it could not reach */); if (open) return { p: open, wide: .75, alone: 1.45 };
  if (foes(us, u, o => far(o, { x: p[0], z: p[2] }) < 2.6 + half && Math.abs(us.feet(o) - y) < 1.2).length >= CROWD) return null;
  const narrow = !hurry && beside(us, u, p[0], p[2], y, .9 + half, .45, 1.1, .8); if (narrow) return { p: narrow, wide: .45, alone: 1.1 };
  const top = footing(us, u, p[0], p[2], y + e.b.dims[1] + 1.2, .25, .5); return top !== null && top - y < e.b.dims[1] + .4 && pointed(us, u.side, p[0], p[2], top) < WALL ? { p: [p[0], top, p[2]], wide: .25, alone: .5 } : null;
}
function engineSpot(us: Units, u: Person): Spot | null { for (const k of targets(us, u)) { const at = perch(us, u, k); if (at) return at; } return null; }
/** Enough people there to come down on, and it has the breath for it. After a while of circling one is enough. */
const knot = (us: Units, u: Person, at: V3) => us.sim.tick >= Number(u.mem.rested ?? 0) && beneath(us, u, at, SMASH.r).length >= (us.sim.tick - Number(u.mem.balks ?? us.sim.tick) > SMASH.patience ? 1 : SMASH.knot);
/** An engine first. If people keep it from every one of them, those who stand round the nearest; and with no engine left, the thickest knot of people. */
function quarry(us: Units, u: Person): Spot | null {
  const at = engineSpot(us, u); if (at) return at; const k = targets(us, u)[0], c = k && { x: k.p[0], z: k.p[2] };
  const all = foes(us, u, o => !flyer(o) && !o.mem.ride && (u.side === 'raid' || far(o, u) < 16)), n = (o: Person) => all.filter(k => far(k, o) < 3).length * 2 - far(o, u) * .3 + (c && far(o, c) < 4 ? 40 : 0);
  // those who stand close round an engine keep it off that: it does not come down where it could reach one
  const guarded = (p: V3) => targets(us, u).some(k => Math.hypot(k.p[0] - p[0], k.p[2] - p[2]) < 3.4 + Math.max(k.e.b.dims[0], k.e.b.dims[2]) / 2); all.sort((a, b) => n(b) - n(a));
  for (const o of all.slice(0, 5)) { const p: V3 = [o.x, us.feet(o), o.z]; if (o.mass >= u.mass || !knot(us, u, p) || guarded(p) || us.sim.nav.cell(o.x, o.z) < 0) continue; const g = footing(us, u, o.x, o.z, p[1] + 1, .6, 1.3, true); if (g !== null) return { p: [o.x, g, o.z], wide: .6, alone: 1.3, smash: true }; }
  for (const o of all.slice(0, 8)) { const p = beside(us, u, o.x, o.z, us.feet(o), 2.2); if (p) return { p, wide: .75, alone: 1.45 }; } return null;
}

/** True while they are in the air, or carried through it. */
export function airborne(us: Units, u: Person): boolean {
  if (u.mem.caught) { u.pose = ANIM.cower; u.poseT = .9; return true; } // past .8 they dangle
  switch (u.type) { case 'batSwarm': bat(us, u); return true; case 'harpy': harpy(us, u); return true; case 'giantEagle': eagle(us, u); return true; case 'wyvern': return wyvern(us, u); default: return false; }
}
