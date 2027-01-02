// What defenders decide to do. See "Defenders" and "Commands" in DESIGN.md.
import { isBlade, isBow, isPlated, label, type V3 } from './model.ts';
import { add, dist, rot } from './math.ts';
import { CELL } from './nav.ts';
import { ANIM, HZ } from './tune.ts';
import { isPiece, isWooden, type Body, type Link, type Simulation } from './sim.ts';
import type { FastenKind } from './model.ts';
import { able, type Person, type Units } from './units.ts';
import { called, job, post, walk, guardApproach } from './duty.ts';
import { inCamp, marchOut, venture } from './camp.ts';
import { ahead, chased, keepUp, told, wayTo } from './chase.ts';
import { strike, raiderStrike } from './melee.ts';
import { isMount, isRaiderKind } from './roster.ts';
import { burrowed } from './sapping.ts';
import { pounce, sweep } from './fantasy.ts';
import { dornakBrain, ride } from './dornak.ts';
import { ridden } from './neck.ts';
import { tossing } from './fuse.ts';
import { airborne } from './air.ts';
import { mounted, mountOf } from './saddle.ts';
import { irregular, sawRope, unseen } from './irregulars.ts';
import { reroute } from './travel.ts';
import { sendUp } from './vanguard.ts';
import { loaded } from './demolition.ts';
import { broke, grounded, heaves, isMage, source, trusts } from './mountain.ts';
import { pikeBrain } from './pikes.ts';
import { Formations, SHAPES, type Form } from './formations.ts';
import { loosed, reload, SPAN } from './spanning.ts';
import { zombearBrain } from './zombear.ts';
import { awaken, clear, golemBrain, heart, lies, ROOM, SKIRT, vast } from './golem.ts';
import { ROCKS } from './engines.ts';
import { nearest } from './raiders.ts';
import { behind, shelter, shows } from './cover.ts';
import { mods, GAIN } from './veterans.ts';
import { BRACE, bracingBefore, plug, plugging, prop, shaky, survey } from './bracing.ts';
import { formation, plungingShot, VOLLEY_DISTANCE } from './longbow.ts';
import { aimError, bowReach } from './ranges.ts';

interface Tie { id: string; a: string | null; b: string; p: V3; kind: FastenKind }
/** Every fastening as it was tied, so a mason can tie it again. */
const ties = new WeakMap<Simulation, Tie[]>();
export const REPAIR = 5 * HZ;

export const remember = (S: Simulation, l: Link) => { if (!l.retainer) ties.get(S)?.push(asTie(S, l)); };
export const forget = (S: Simulation, id: string) => { const t = ties.get(S); if (t) ties.set(S, t.filter(x => x.id !== id)); };
const asTie = (S: Simulation, l: Link): Tie => ({ id: l.id, a: l.a?.id ?? null, b: l.b.id, p: add(S.pos(l.b), rot(S.rotation(l.b), l.pb)), kind: l.kind as FastenKind });
export function defenderInit(us: Units, u: Person) { u.mem.job = ''; u.reason = 'On watch'; if (u.type === 'golem') awaken(us, u); }
export function defendersBefore(us: Units) {
  const S = us.sim; bracingBefore(us); if (ties.has(S) || !us.home.some(u => u.type === 'mason')) return;
  survey(S); ties.set(S, S.links.filter(l => !l.retainer && l.kind !== 'hook' && l.kind !== 'frame').map(l => asTie(S, l)));
}

export function defenderBrain(us: Units, u: Person) {
  const own = chased(us, u);
  if (burrowed(u)) { us.saps.delve(u); return; }
  if (mounted(us, u) || airborne(us, u) || ridden(us, u) || tossing(us, u)) return;
  if (u.mem.ride === 'air') { irregular(us, u); return; }
  if (u.mem.ride) return ride(us, u);
  if (u.type === 'dornak') return dornakBrain(us, u);
  if (u.type === 'golem') return golemBrain(us, u);
  if (u.type === 'zombear') return zombearBrain(us, u);
  if (u.sweep) return sweep(us, u);
  if (u.type === 'villager') return us.sim.realm?.think(u); const S = us.sim; u.pose = 0; u.poseT = 0; const due = (S.tick + u.i) % 6 === 0;
  if (S.traps.operate(u) || S.rigging.operate(u) || S.machines.operate(u)) return;
  if (ledge(us, u, due)) return;
  if (irregular(us, u)) return; if (u.mem.job === 'own') u.mem.job = '';
  if (!isBow(u.type) && sawRope(us, u)) return;
  if (due) { if (!us.high(u) && !(u.mem.job === 'mend' && works.get(u)?.kind === 'douse') && !trusts(us, u) && us.war.dodge(u)) return; if (u.state === 'dodge') { u.mem.job = ''; u.state = 'guard'; u.reason = ''; } } if (u.state === 'dodge') return;
  if (venture(us, u, due)) return;
  if (us.saps.delve(u)) return;
  if (S.realm?.rescue.think(S.realm, u)) return;
  // whoever fights an engine by hand goes at it as a guard does
  if (own?.engine && !u.engine && (u.type === 'troll' || u.type === 'warg' || u.type === 'pikeman')) { u.mem.set = undefined; return guard(us, u, due); }
  if (u.type === 'troll' || u.type === 'warg') {
    const troll = u.type === 'troll';
    const f = us.foe(u, troll ? 2.14 : 1.35, o => S.shots.sees(us.at(u), us.at(o)));
    if (f) {
      us.go(u, null); u.face = us.at(f); us.note(u, 'fight', 'Fighting ' + us.name(f));
      if (troll) sweep(us, u, f);
      else { us.root(u); raiderStrike(us, u, f); }
    } else if (due) {
      guardApproach(us, u, troll ? 1.65 : .93);
      if (!troll && u.face && !called(us, u)) pounce(us, u);
    }
    return;
  }
  if (isBow(u.type)) archer(us, u, due);
  else if (u.type === 'mason') mason(us, u, due);
  else if (u.type === 'pikeman') pikeBrain(us, u);
  else if (isMage(u)) mage(us, u, due);
  else if (loaded(u)) bearer(us, u, due);
  else guard(us, u, due);
}
/** With both arms round a barrel nobody can fight: he waits at his post, and gets away from whoever comes close. */
function bearer(us: Units, u: Person, due: boolean) {
  if (!due) return; const near = us.perched(u) ? null : close(us, u, 3.4), B = us.sim.s.bell; u.face = null;
  if (near) { us.quit(u); job(us, u, 'flee', 'return', `Keeping the barrel away from ${us.name(near)}`); return walk(us, u, B[0] + (u.x > B[0] ? 1.2 : -1.2), B[2] - .8, .4, 'Getting clear'); }
  post(us, u, 'Holding the barrel until there is a target');
}
/** Up on a deck there are no routes. When it burns they feel their way along it to boards that do not, or else jump down on the bell's side. */
function ledge(us: Units, u: Person, due: boolean): boolean {
  const S = us.sim, t = S.tick, W = us.war; if (u.mem.lx == null) {
    if (!due || t < ((u.mem.ledge as number) ?? 0) || us.feet(u) < 1.2 || !W.burning(u.x, u.z, u.y - 0.9, 0, 0.1)) return false; u.mem.ledge = t + 30; const y = us.feet(u); let best = 9, b: [number, number] | null = null;
    for (let k = 0; k < 16; k++) for (let d = 0.25, dx = Math.sin((k * Math.PI) / 8), dz = Math.cos((k * Math.PI) / 8); d < Math.min(best, 3.6); d += 0.25) {
      const x = u.x + dx * d, z = u.z + dz * d, h = S.w.castRay(new S.R.Ray({ x, y: y + 0.5, z }, { x: 0, y: -1, z: 0 }), 0.8, true, undefined, undefined, undefined, undefined, c => { const o = S.bodyOf(c); return !o || (o.kind !== 'unit' && o.kind !== 'ladder' && o.kind !== 'trap' && o.kind !== 'bolt'); });
      if (!h) { const c = S.nav.cell(x + dx * 0.8, z + dz * 0.8), g = c < 0 ? -9 : S.nav.height[c]; const far = d + 4 + (Math.hypot(x - S.s.bell[0], z - S.s.bell[2]) > Math.hypot(u.x - S.s.bell[0], u.z - S.s.bell[2]) ? 2 : 0); if (g > -0.2 && y - g < 3.2 && !S.nav.blocked[u.size][c] && far < best && W.ground(x + dx * 0.8, z + dz * 0.8) === W.ground(S.s.bell[0], S.s.bell[2] + 0.9)) { best = far; b = [x + dx * 0.8, z + dz * 0.8]; } break; }
      if (h.timeOfImpact < 0.2 || us.list.some(o => o !== u && !o.b.gone && o.state !== 'down' && Math.abs(o.y - u.y) < 1 && Math.hypot(o.x - x, o.z - z) < 0.6)) break; if (!W.burning(x, z, y, 0.5, 0.1)) { best = d; b = [x, z]; }
    }
    if (!b) return false; us.quit(u); [u.mem.lx, u.mem.lz] = b; u.mem.until = t + 180; u.mem.mark = null; u.mem.job = 'dodge'; u.face = null; u.hold = 0; us.go(u, null); us.note(u, 'dodge', 'Getting away from the flames');
  }
  const dx = (u.mem.lx as number) - u.x, dz = (u.mem.lz as number) - u.z, d = Math.hypot(dx, dz); if (d > 0.12 && t < (u.mem.until as number) && able(u)) { const k = Math.min(1, 1 / d); u.seat = [u.x + dx * k, 0, u.z + dz * k]; return true; }
  u.seat = null; u.mem.lx = null; u.mem.job = ''; u.state = 'guard'; u.reason = ''; return false;
}
const gap = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
/** Where somebody sent to a point would stand, or -1. */
export function standing(us: Units, x: number, y: number, z: number) { const n = us.sim.nav; if (!n.tall) { n.tall = true; us.sim.refresh(); } let at = n.node(x, z, y); if (at >= 0 && n.blocked[1][at]) at = n.nearestFree(at, 1); return at < 0 || n.blocked[1][at] || Math.abs(n.height[at] - y) > 1 ? -1 : at; }
/** Sends soldiers to new posts around a point. They spread out over ground that is joined to it. */
export function march(us: Units, ids: string[], x: number, y: number, z: number, quiet = false, form?: Form, fight = false, run = false) {
  const S = us.sim, n = S.nav, W = us.war, at = standing(us, x, y, z);
  let who = us.home.filter(u => ids.includes(u.id) && u.type !== 'villager' && u.state !== 'down' && !u.b.gone), here: V3 = [x, y, z], no = (m: string) => S.emit('noway', 'bell', m, here); if (!who.length) return;
  // a griffin needs no stairs: it goes wherever there is room to land
  const fly = who.filter(u => u.type === 'griffinKnight' && mountOf(us, u)); for (const u of who) { u.mem.attack = null; u.mem.held = 0; u.mem.fight = fight ? 1 : 0; u.mem.run = run ? 1 : 0; } for (const u of fly) { u.mem.order = 1; u.mem.ox = x; u.mem.oy = y; u.mem.oz = z; }
  if (fly.length) { who = who.filter(u => !fly.includes(u)); if (!who.length) return; }
  if (at < 0) { if (!inCamp(us, x, z)) return no('Nobody can stand there'); if (!marchOut(us, who, x, z)) no('No way out there'); return; }
  const hole = quiet || form ? null : us.saps.at(x, z); for (const u of who) { u.mem.into = hole?.id ?? null; u.mem.shun = null; } // pointed at a hole: down it
  // where no stairs lead a dwarf goes by cable
  for (const u of who) if (u.type === 'demolitionist') u.mem.prey = u.mem.postx = null;
  const up = who.filter(u => (u.type === 'vanguard' || u.type === 'demolitionist') && W.at(u) !== W.comp[at]);
  for (const [i, u] of up.entries()) {
    const to: V3 = [x + Math.ceil(i / 2) * .9 * (i % 2 ? 1 : -1), y, z];
    reroute(u, to); sendUp(u, ...to);
  }
  if (up.length) { S.emit('moved', 'bell', `Order: ${up.length === 1 ? label(up[0].id) : `${up.length} dwarves`} to go by cable`, here); who = who.filter(u => !up.includes(u)); if (!who.length) return; }
  // whoever is too broad for a door on the way, or for the place itself, is not sent to stand in front of it
  const fits = (u: Person, c: number) => u.size < 2 || !n.blocked[u.size][c] && n.path(u.x, u.z, n.x(c), n.z(c), .3, u.size, u.seed, { y0: us.feet(u), y1: n.height[c] }).ok;
  const room = (u: Person) => { if (u.size < 2) return true; const c = n.blocked[u.size][at] ? n.nearestFree(at, u.size) : at; return c >= 0 && Math.hypot(n.x(c) - x, n.z(c) - z) < 3 && fits(u, c); };
  const go = who.filter(u => W.at(u) === W.comp[at] && room(u)), taken = us.home.filter(u => !ids.includes(u.id) && u.type !== 'villager' && u.state !== 'down').map(u => u.home); if (!go.length) return no(n.height[at] > us.feet(who[0]) + 0.6 ? 'No way up. Build stairs' : us.high(who[0]) ? 'No way down. Build stairs' : 'No way there');
  if (form && SHAPES.includes(form.shape) && Number.isFinite(form.yaw)) {
    const got = us.ranks.form(go, [x, n.height[at], z], form); if (!got.length) return no('No room there');
    for (const u of got) reroute(u, u.home);
    if (!quiet) S.emit('moved', 'bell', `Order: ${got.length === 1 ? label(got[0].id) : `${got.length} soldiers`} into formation${got.length < who.length ? `. ${who.length - got.length} cannot get there` : ''}`, [n.x(at), n.height[at], n.z(at)]); return;
  }
  us.ranks.leave(go);
  const free: number[] = []; for (let dj = -16; dj <= 16; dj++) for (let di = -16; di <= 16; di++) { const i = (at % n.w) + di, j = (((at % n.n) / n.w) | 0) + dj; if (i < 0 || j < 0 || i >= n.w || j >= n.d) continue; const c = n.node(n.x(j * n.w + i), n.z(j * n.w + i), n.height[at]); if (W.comp[c] === W.comp[at] && Math.abs(n.height[c] - n.height[at]) < 0.6 && !(Math.abs(n.height[c] - n.height[at]) > 0.2 && n.names[n.top[c]]?.startsWith('stairs')) /* nobody waits on the stairs, in everybody's way */) free.push(c); }
  const far = (c: number) => Math.hypot(n.x(c) - x, n.z(c) - z); free.sort((a, b) => far(a) - far(b) || a - b);
  go.sort((a, b) => gap(a, { x, z }) - gap(b, { x, z }) || a.i - b.i); let sent = 0;
  for (const u of go) {
    const c = free.find(c => taken.every(h => Math.abs(h[1] - n.height[c]) > 1 || Math.hypot(h[0] - n.x(c), h[2] - n.z(c)) >= 1) && (u.size < 2 || !n.blocked[u.size][c])); if (c === undefined) { if (u.size < 2) break; continue; } if (!fits(u, c)) continue;
    u.home = [+n.x(c).toFixed(3), +n.height[c].toFixed(3), +n.z(c).toFixed(3)]; reroute(u, u.home); taken.push(u.home); us.quit(u); u.mem.moved = u.mem.sent = u.mem.march = 1; u.mem.work = u.mem.mark = null; if (u.mem.job !== 'dodge') u.mem.job = ''; sent++;
  }
  if (!sent) return no('No room there'); if (!quiet) S.emit('moved', 'bell', `Order: ${sent === 1 ? label(go[0].id) : `${sent} soldiers`} to ${run ? 'run to ' : ''}${hole ? 'the hole of the sappers' : 'a new post'}${sent < who.length ? `. ${who.length - sent} cannot get there` : ''}`, [n.x(at), n.height[at], n.z(at)]);
}
/** Within reach of a blow. A bear is longer than a man and has to be met a step sooner. */
const facing = (us: Units, u: Person, r: number, pick?: (o: Person) => boolean) => us.foe(u, r, pick) ?? us.foe(u, 1.62, o => o.type === 'zombear');
/** Raiders who could be walked up to: near their own level and not behind a wall. */
const close = (us: Units, u: Person, r: number) => { const n = us.sim.nav, c = us.cell(u); return us.foe(u, r, o => o.state !== 'retreat' && (gap(o, u) < 1 || (c >= 0 && (n.clear(c, us.cell(o), u.size) || (o.mem.job === 'sack' && us.war.at(o) === us.war.at(u)))))); };

/** At their post or a step from it with no orders to go elsewhere: free to look for cover there. */
const free = (us: Units, u: Person) => !called(us, u) && !u.mem.march && Math.hypot(u.x - u.home[0], u.z - u.home[2]) < 1.2;
// ---- archers ----
/** Metres from a target at which an archer stops walking up to it, seen or not. */
const NEARER = 6;
/** Metres at which somebody told to fight on the way turns aside for a raider. */
const MEETS = 6;
function archer(us: Units, u: Person, due: boolean) {
  const S = us.sim, t = S.tick, near = facing(us, u, 1.35); if (near) { u.mem.mark = null; job(us, u, 'fight', 'fight', `Fighting off ${us.name(near)}`); return strike(us, u, near); }
  // Stop drawing immediately. Keep moving, taking cover and winding spent crossbows.
  const held = S.orders.holdFire;
  if (held) u.mem.mark = null;
  const meets = !held && !!u.mem.march && !!u.mem.fight; if (meets && due && (t + u.i * 7) % 30 < 6) mark(us, u);
  if ((u.mem.march && !(meets && u.mem.mark)) || (called(us, u) && !us.perched(u))) { if (due && post(us, u, 'On watch')) { u.mem.mark = null; return; } if (u.mem.job === 'post' && u.state === 'return') return; }
  if (!held && due && (t + u.i * 7) % 30 < 6) mark(us, u);
  const own = held ? null : chased(us, u);
  if (own && u.mem.mark !== own.id && !us.high(u)) { // not in their sights: nearer, until it is
    const way = wayTo(us, u, own);
    if (way && Math.hypot(way[0] - u.x, way[2] - u.z) > NEARER) { u.mem.mark = null; if (due) { us.quit(u); u.face = null; walk(us, u, way[0], way[2], NEARER - .5, 'Getting within bowshot', .6, way[1]); job(us, u, 'near', 'return', `Getting within bowshot of ${own.person ? us.name(own.person) : label(own.id)}`); } return; }
  }
  if (u.type === 'crossbow' && typeof u.mem.wound === 'number' && free(us, u)) {
    const o = us.find(u.mem.mark as string), kicks = t - Number(u.mem.loosed) < SPAN.aim * (SPAN.kick - .55) * HZ;
    if (shelter(us, u, u.home, o?.id ?? '', o ? [o.x, heart(o) + 0.15, o.z] : null, true) && !kicks && !behind(u)) return job(us, u, 'shoot', 'shoot', 'Getting behind cover');
  }
  if (u.type === 'crossbow' && reload(us, u)) { const o = us.find(u.mem.mark as string); if (o) u.face = [o.x, heart(o) + 0.15, o.z]; if (u.goal) us.go(u, null); return job(us, u, 'shoot', 'shoot', 'Winding the crossbow'); }
  const m = u.mem.mark as string | null; if (!m) { if (free(us, u) && shelter(us, u, u.home, '', null)) return job(us, u, 'post', 'guard', 'Keeping behind cover'); if (due) { u.face = null; post(us, u, held ? 'Holding fire' : 'Watching the yard'); } return; }
  const f = us.find(m), e = f ? null : S.engines.find(m), pool = f || e ? null : S.body(m), every = ((u.type === 'crossbow' ? SPAN.aim : u.type === 'longbow' ? 3.4 : 2.88) * HZ) / (S.T.fireRate * (S.realm?.knows('fletching') && (u.type === 'archer' || u.type === 'longbow') ? 1.25 : 1)); if (f ? f.b.gone || f.state === 'down' : pool ? pool.gone || pool.aux || pool.fire || !S.orders.fire : !e?.alive) { u.mem.mark = null; return; }
  if (u.goal) us.go(u, null); const at: V3 = f ? [f.x, heart(f) + 0.15, f.z] : S.pos(pool ?? e!.b), fire = S.orders.fire || (!!e && safe(us, at)); if (S.shots.shrouded(us.eye(u), at)) { u.mem.mark = null; us.quit(u); return; } if (u.mem.plunge || !free(us, u) || !shelter(us, u, u.home, m, at)) us.root(u); u.face = at; job(us, u, 'shoot', 'shoot', `${u.mem.plunge ? fire ? 'Rain of fire arrows on' : 'Rain of arrows on' : fire ? 'Fire arrows at' : 'Shooting at'} ${label(m)}${u.mem.why ? `, ${u.mem.why}` : ''}`);
  us.swing(u, every, ANIM.shoot, () => { const d = dist(us.eye(u), at), up = Math.max(0, Math.min(3, u.y - 0.9 - (at[1] - 0.9))); if (us.loose(u, at, f && !f.climb ? f : null, aimError('post', d) * (1 - 0.06 * up), fire, !!u.mem.plunge) && u.type === 'crossbow') loosed(us, u); });
}
/** A mountain mage with no stone on its way to him: he throws rocks from where he stands, and with his bare fists he only keeps somebody off him. */
function mage(us: Units, u: Person, due: boolean) {
  const S = us.sim, near = facing(us, u, 1.35); if (near) { job(us, u, 'fight', 'fight', `Fighting off ${us.name(near)}`); return strike(us, u, near); }
  const held = S.orders.holdFire, meets = !!u.mem.march && !!u.mem.fight; if ((u.mem.march && !meets) || (called(us, u) && !us.perched(u))) { if (due && post(us, u, 'On watch')) return; if (u.mem.job === 'post' && u.state === 'return') return; }
  if (heaves(us, u)) return; const own = held ? null : chased(us, u);
  if (own && !us.high(u)) { const way = wayTo(us, u, own); if (way && Math.hypot(way[0] - u.x, way[2] - u.z) > 2 * NEARER) { if (due) { u.face = null; walk(us, u, way[0], way[2], 2 * NEARER - .5, 'Getting within reach', .6, way[1]); job(us, u, 'near', 'return', `Getting within reach of ${own.person ? us.name(own.person) : label(own.id)}`); } return; } }
  if (due) { u.face = null; post(us, u, held ? 'Holding back' : broke(us, u) ? 'No money left for rocks from the pile' : source(us, u) ? 'Listening to the ground' : grounded(us, u) ? 'No loose rock up here. He needs a rock pile beside him' : 'He feels no stone under these planks'); }
}
/** No timber of our own close enough to catch. */
const safe = (us: Units, p: V3) => !us.sim.bodies.some(b => !b.gone && !b.frame && (isPiece(b) || b.kind === 'building') && isWooden(b) && Math.hypot(b.home[0] - p[0], b.home[2] - p[2]) < 3.5);
function mark(us: Units, u: Person) {
  const S = us.sim, want = told(us, u), eye = u.mem.nook ? [shows(u)[0], u.y + 0.62, shows(u)[2]] as V3 : us.eye(u), range = bowReach(u.type, u.y - 0.9, S.weather.rain, u.career, u.equipment), hunts = mods(u.type, u.career).hunts, list: { id: string; s: number; p: V3; why: string; fallback?: boolean }[] = [];
  for (const o of us.list) {
    if (o.side !== 'raid' || o.b.gone || o.state === 'down') continue;
    if (unseen(o, u)) continue;
    const d = dist([o.x, o.y, o.z], eye); if (d > range) continue; let s = d, why = '';
    if (u.type === 'longbow' && d >= VOLLEY_DISTANCE) s -= formation(us, o) * 2;
    if (o.state === 'climb') { s -= 14; why = 'climbing'; } else if (o.mem.job === 'chop' && o.hold) { s -= 10; why = 'at the timber'; } else if (o.mem.job === 'ladder') { s -= 8; why = 'carrying a ladder'; } else if (o.engine) { s -= 5; why = 'working an engine'; } else if (o.type === 'captain') { s -= 7; why = 'giving the orders'; }
    if (hunts && (o.type === 'captain' || o.engine || o.mem.step === 'ring')) s -= 14;
    if (o.mem.step === 'rope') { s -= 14; why = 'on a rope'; } else if (o.type === 'infernalGolem' && o.mem.riders) { s -= 8; why = 'carrying Imps'; } else if (o.type === 'powderGoblin' || o.type === 'cinderborn') { s -= 9; why = 'carrying powder'; } else if (o.mem.step === 'ring') { s -= 14; why = 'calling up the dead'; }
    if (o.type === 'zombear') { s -= 9; why ||= 'a zombie bear'; }
    if (o.state === 'capture') { s -= 20; why = 'at the bell'; } if (o.state === 'retreat') s += 25; if (o.state === 'fallen') s += 6; if (o.type === 'shield') s += 5; if (u.mem.mark === o.id) s -= 2; if (want === o.id || (o.engine && want === o.engine)) { s -= u.mem.attack ? 200 : 40; why = 'as ordered'; }
    list.push({ id: o.id, s, fallback: isPlated(o.type) && u.type !== 'crossbow' && u.mem.attack !== o.id, p: [o.x, heart(o) + 0.25, o.z], why });
  }
  for (const e of S.engines.list) if (e.alive && e.side === 'raid') { const p = S.pos(e.b), d = dist(p, eye), told = want === e.id; if (d < range && (S.orders.fire || safe(us, p))) list.push({ id: e.id, s: told && u.mem.attack ? -200 : told && S.orders.fire ? -60 : told ? d - 30 : d + (S.engines.lame(e) ? 60 : 16), p: add(p, [0, 0.3, 0]), why: told ? 'as ordered' : '' }); }
  // fire arrows at oil once a raider is in it or a step away
  if (S.orders.fire) for (const b of S.bodies) if (b.type === 'oil' && !b.gone && !b.aux && !b.fire) { const p = S.pos(b), d = dist(p, eye); if (d < range && us.list.filter(o => o.side === 'raid' && !o.b.gone && o.state !== 'down' && Math.hypot(o.x - p[0], o.z - p[2]) < b.dims[0] / 2 + 1).length) list.push({ id: b.id, s: d - 60, p: add(p, [0, 0.1, 0]), why: 'to light it under them' }); }
  list.sort((a, b) => Number(!!a.fallback) - Number(!!b.fallback) || a.s - b.s); u.mem.plunge = 0;
  const f = list.find(k => {
    if (u.type !== 'longbow') return S.shots.visible(eye, k.p, [k.id]);
    if (S.shots.shrouded(eye, k.p)) return false;
    const distance = Math.hypot(k.p[0] - eye[0], k.p[2] - eye[2]);
    const direct = distance <= bowReach('archer', u.y - .9, S.weather.rain) && S.shots.sees(eye, k.p, [k.id]);
    if (distance < VOLLEY_DISTANCE && direct) return true;
    if (distance >= 7 && plungingShot(S, eye, k.p, [0, 0, 0], k.id)) {
      u.mem.plunge = 1;
      return true;
    }
    return direct;
  }); u.mem.mark = f?.id ?? null; u.mem.why = f?.why ?? '';
}

// ---- guards ----
/** A guard posted at a lever, a release cord or a rack of logs stays by it rather than step away to hide. */
const tends = (us: Units, u: Person) => us.sim.machines.near(u.home) || us.sim.rigging.near(u.home) || us.sim.traps.near(u.home);
function guard(us: Units, u: Person, due: boolean) {
  const S = us.sim, t = S.tick, back = called(us, u), perched = us.perched(u);
  if (due) decide(); else if (u.mem.nook && u.mem.job === 'post' && !u.mem.held && free(us, u) && !tends(us, u)) shelter(us, u, u.home, '', null);
  const j = u.mem.job;
  if (j === 'fight') {
    const f = us.find(u.mem.foe as string);
    if (f && !f.b.gone && f.state !== 'down' && (lies(f) ? clear(f, u.x, u.z).d < SKIRT : gap(f, u) < (vast(f) ? 1.95 : f.type === 'troll' || f.type === 'zombear' ? 1.66 : 1.35)) && Math.abs(f.y - u.y) < 1.6) {
      // Leave room for the giant's shoulders and club during the wind-up.
      if (f.type === 'troll' && gap(f, u) < 1.5) us.root(u);
      if (isRaiderKind(u.type)) raiderStrike(us, u, f); else strike(us, u, f);
    }
  }
  else if (j === 'shove') { const l = us.ladders.list.find(l => l.id === u.mem.piece), h = l && us.ladders.head(l); if (h && reach(h)) { us.root(u); u.face = h; u.pose = ANIM.push; u.poseT = l.shoved; us.ladders.shove(l, u.id); } }
  else if (j === 'tip') { const e = S.engines.find(u.mem.piece as string), f = us.find(u.mem.foe as string); if (e && f) { us.root(u); u.face = [f.x, f.y, f.z]; us.swing(u, 110, ANIM.throw, () => { const k = 0.5 * Math.sqrt(Math.max(0.5, u.y)); if (!S.engines.tip(e, [f.x + f.vx * k, 0, f.z + f.vz * k], u.id)) u.mem.dry = t + 120; }); } }
  else if (j === 'raid') { const e = S.engines.find(u.mem.piece as string); if (e?.alive) { const q = nearest(S, e.b, [u.x, u.y, u.z]); if (Math.hypot(q[0] - u.x, q[2] - u.z) < 1.15) { us.root(u); u.face = q; us.note(u, 'sally', `Wrecking ${label(e.id)}`); us.swing(u, 60, ANIM.strike, () => { if (u.type === 'torch' && !e.b.fire) S.fire.ignite(e.b, u.id); if (S.engines.damage(e, e.maxHp / (u.type === 'axeman' || u.type === 'orc' ? 7 : 10), u.id, 'Wrecked')) S.emit('sally', u.id, `${label(u.id)} wrecked ${label(e.id)}`, q, { other: e.id }); }); } } }

  function reach(h: V3) { return Math.hypot(h[0] - u.x, h[2] - u.z) < 1.7 && h[1] - (u.y - 0.87) < 2.5 && h[1] - (u.y - 0.87) > -0.6; }
  function decide() {
    if (back) us.quit(u);
    const own = u.engine ? null : chased(us, u), sally = (S.orders.sally || !!own) && !back && !perched && !u.mem.held, crew = !!u.engine && !sally; // a crew keeps to its engine and fights only who comes to it
    // somebody in arm's length comes first, climbers coming over the top included
    let f = facing(us, u, 1.3, o => o.state !== 'retreat') ?? us.list.find(o => o.climb && o.side === 'raid' && gap(o, u) < 1.3 && Math.abs(o.y - u.y) < 1.6) ?? null;
    if (u.mem.march && u.mem.fight && !f && !perched) f = close(us, u, MEETS);
    if (u.mem.march && !f) { u.face = null; if (post(us, u, 'Holding this spot')) return; }
    if (!own && !u.mem.held) for (const l of us.ladders.list) { // a ladder within a few steps
      const h = us.ladders.head(l), up = h ?? (l.state === 'raising' && !l.spot!.flat ? l.spot!.via[1] : null); if (!up || (f && !reach(up))) continue; if (h && reach(h)) { job(us, u, 'shove', 'fight', `Pushing ${label(l.id)} off the wall`); u.mem.piece = l.id; return; }
      const s = l.spot!, g = s.via[s.via.length - 1], d = Math.hypot(g[0] - u.x, g[2] - u.z); if (!perched && !back && !crew && d < 5.5 && up[1] < 2.4 && us.war.at(u) === us.war.ground(g[0], g[2])) { us.quit(u); job(us, u, 'run', 'fight', `Running to ${label(l.id)}`); const c = under(us, u, up); if (c >= 0) walk(us, u, S.nav.x(c), S.nav.z(c), 0.15, 'Getting to the ladder', 0.3); else { if (d < 1.3) us.note(u, 'fight', `Waiting where ${label(l.id)} comes down`); walk(us, u, g[0], g[2], 1, 'Getting to the ladder', 0.3); } return; }
    }
    if (!f && !perched && !crew && !own && !u.mem.held) { const p = back ? { x: us.objective(u)[0], z: us.objective(u)[2] } : { x: u.home[0], z: u.home[2] }, o = close(us, u, 5); if (o && (gap(o, p as Person) < (back ? 3.2 : Formations.firm(u) ? 1.8 : 5.5) || (sally && gap(o, u) < 2.5))) f = o; }
    const mark = own ? own.person : sally ? us.find(S.orders.target ?? '') : undefined; if (!f && mark && mark.side === 'raid' && !mark.mem.hidden && (own || able(mark) && mark.state !== 'retreat') && !us.perched(mark) && us.war.at(mark) === us.war.at(u)) { f = mark; if (u.mem.foe !== f.id) S.emit('sally', u.id, `${label(u.id)} ran out after ${us.name(f)}`, [u.x, 0, u.z], { other: f.id }); } // the one they were told to get
    if (!f && u.type === 'reliefCavalry') f = us.list.filter(o => o.side === 'raid' && able(o) && o.state !== 'retreat' && !o.mem.hidden && !isMount(o.type) && !us.perched(o) && us.war.at(o) === us.war.at(u)).sort((a, b) => gap(a, u) - gap(b, u))[0] ?? null; // thrown from the saddle, they go after them on foot
    if (f) { if (u.mem.job !== 'fight' || u.mem.foe !== f.id) { job(us, u, 'fight', sally ? 'sally' : 'fight', `Fighting ${us.name(f)}`); u.mem.foe = f.id; } u.face = [f.x, f.y, f.z]; if (f === own?.person && f.state === 'retreat') { us.quit(u); const [x, z] = ahead(us, u, f); walk(us, u, x, z, .3, 'Running them down', .3); keepUp(us, u); } else if (!perched) { if (lies(f) ? clear(f, u.x, u.z).d > ROOM + .1 : gap(f, u) > 1.1) { us.quit(u); walk(us, u, f.x, f.z, 0.85, 'Cutting them off', 0.3); if (f === own?.person) keepUp(us, u); } else us.go(u, { x: u.x, z: u.z, r: 0.5, why: 'Toe to toe' }); } return; }
    u.face = null;
    const pile = S.engines.list.find(e => e.type === 'rocks' && e.side === 'home' && e.alive && e.used < ROCKS.n && dist(S.pos(e.b), [u.x, u.y - 0.6, u.z]) < 1.6);
    // somebody on the move may be within reach by the time the rock is up
    if (pile && !(u.mem.dry && t < (u.mem.dry as number))) { const p = S.pos(pile.b), o = us.list.find(o => o.side === 'raid' && !o.b.gone && !o.mem.hidden && o.state !== 'down' && o.state !== 'retreat' && p[1] - o.y > 1 && Math.hypot(o.x - p[0], o.z - p[2]) < (Math.hypot(o.vx, o.vz) > 0.5 ? 2.8 : ROCKS.reach)); if (o) { job(us, u, 'tip', 'fight', `Tipping rocks on ${label(o.id)}`); u.mem.piece = pile.id; u.mem.foe = o.id; return; } }
    if (sally && !own?.person) {
      const want = own?.engine ?? S.engines.find(S.orders.target), e = want?.alive && want.side === 'raid' ? want : S.engines.list.filter(e => e.alive && e.side === 'raid').sort((a, b) => gap({ x: S.pos(a.b)[0], z: S.pos(a.b)[2] }, u) - gap({ x: S.pos(b.b)[0], z: S.pos(b.b)[2] }, u))[0];
      if (e) {
        const p = S.pos(e.b), Y = S.s.yard, off = S.nav.cell(p[0], p[2]) < 0; if (S.engines.outside(u) && u.mem.piece === e.id) return;
        // the yard ends before some engines do: out through the camp first, and on from its edge
        const g: V3 = off ? [Math.max(Y.x0 + 1, Math.min(Y.x1 - 1, p[0])), 0, Y.z1 - 0.6] : side(us, u, e.b), same = us.war.ground(g[0], g[2]) === us.war.at(u); if (!same) { if (!post(us, u, `No way out to ${label(e.id)}`)) us.note(u, 'guard', `No way out to ${label(e.id)}`); return; }
        us.quit(u); const fresh = u.mem.job !== 'raid' || u.mem.piece !== e.id; u.mem.piece = e.id; if (fresh) { u.mem.job = 'raid'; S.emit('sally', u.id, `${label(u.id)} ran out to wreck ${label(e.id)}`, [u.x, 0, u.z], { other: e.id }); us.note(u, 'sally', `Running out to wreck ${label(e.id)}`); }
        if (off) { if (Math.hypot(g[0] - u.x, g[2] - u.z) < 1.6 || S.nav.cell(u.x, u.z) < 0) S.engines.sortie(u, e); else if (fresh || !u.goal) walk(us, u, g[0], g[2], 0.8, 'Sallying out', 0.5); return; }
        const q = nearest(S, e.b, [u.x, u.y, u.z]); if (Math.hypot(q[0] - u.x, q[2] - u.z) > 1.1 && (fresh || !u.goal || gap(u.goal, { x: p[0], z: p[2] }) > 3.5)) { const c = us.war.beside(u, e.b, side(us, u, e.b), c => us.war.comp[c] === us.war.at(u)); if (c >= 0) walk(us, u, S.nav.x(c), S.nav.z(c), 0.15, 'Sallying out', 0.5); else walk(us, u, q[0], q[2], 0.8, 'Sallying out', 0.5); } return;
      }
    }
    if (!back && u.type !== 'zombie' && u.mem.form == null && man(us, u)) return;
    if (!u.engine && u.mem.form == null && !u.mem.held && free(us, u) && !tends(us, u) && shelter(us, u, u.home, '', null)) { if (u.goal) us.go(u, null); return job(us, u, 'post', 'guard', 'Keeping behind cover'); }
    post(us, u, 'Holding this spot');
  }
}
/** The nearest free footing on their own side from which the top of a ladder can be pushed, or -1. */
function under(us: Units, u: Person, h: V3): number {
  const n = us.sim.nav, W = us.war, s = n.cell(h[0], h[2]), mine = W.at(u); let best = -1, bd = 1e9; if (s < 0) return -1;
  for (let dj = -6; dj <= 6; dj++) for (let di = -6; di <= 6; di++) { const c = s + dj * n.w + di; if (c < 0 || c >= n.n || W.comp[c] !== mine || n.blocked[u.size][c]) continue; const x = n.x(c), z = n.z(c); if (Math.hypot(h[0] - x, h[2] - z) > 1.55 || us.home.some(o => o !== u && !o.b.gone && o.state !== 'down' && gap(o, { x, z }) < 0.75)) continue; const d = gap(u, { x, z }); if (d < bd) { bd = d; best = c; } } return best;
}
/** A point just outside an engine's box on the side someone comes from. */
const side = (us: Units, u: Person, b: Body): V3 => { const p = us.sim.pos(b), d = Math.hypot(u.x - p[0], u.z - p[2]) || 1, r = Math.max(b.dims[0], b.dims[2]) / 2 + 0.5; return [p[0] + ((u.x - p[0]) / d) * r, 0, p[2] + ((u.z - p[2]) / d) * r]; };
/** Works a home engine next to their post. */
function man(us: Units, u: Person): boolean {
  if (u.engine) { if (us.war.crew(u)) return true; us.quit(u); } const e = us.sim.engines.vacancy('home', u.mem.moved ? [u.home[0], u.home[1] + 0.9, u.home[2]] : [u.x, u.y, u.z], 2.5); if (!e || e.type === 'rocks' || e.b.fire > 0.05) return false; us.war.join(u, e); return true;
}

// ---- masons ----
const WIPES = 90, RISES = 52;
interface Work { id: string; b: Body; p: V3; kind: 'tie' | 'mend' | 'douse' | 'brace'; tie?: Tie; s: number; c: number }
function mason(us: Units, u: Person, due: boolean) {
  const S = us.sim, n = S.nav, t = S.tick, skill = mods('mason', u.career), foe = facing(us, u, 1.3, o => o.state !== 'retreat');
  if (foe) { job(us, u, 'fight', 'fight', `Fighting off ${us.name(foe)}`); u.mem.prog = 0; return strike(us, u, foe); }
  if (t < Number(u.mem.admire ?? 0)) { us.root(u); const k = t - Number(u.mem.admire) + 3 * HZ; /* on his knee over the work he wipes his brow, then he gets up off it: see reinforcePoses.ts */ u.pose = k < WIPES + RISES && u.mem.filledAt !== undefined ? ANIM.work : 0; if (u.pose) u.poseT = k < WIPES ? .249 * k / WIPES : .25 + .249 * (k - WIPES) / RISES; return; }
  if (due) {
    const scared = close(us, u, skill.bold ? 2 : 3.5) ?? us.foe(u, 6, o => o.type === 'zombear'), B = S.s.bell;
    if (scared && !us.perched(u)) { u.mem.work = null; us.quit(u); job(us, u, 'flee', 'return', `Keeping away from ${label(scared.id)}`); walk(us, u, B[0] + (u.x > B[0] ? 1.2 : -1.2), B[2] + 0.8, 0.4, 'Getting clear'); return; }
    if (called(us, u) || u.mem.march) { u.mem.work = null; us.quit(u); if (post(us, u, 'On watch') || !u.mem.sent) return; }
    const hole = S.units.saps.live().length && !us.perched(u) ? S.units.saps.reach(u) : null; if (hole) { if (u.mem.fills !== hole.h.id) { u.mem.fills = hole.h.id; u.mem.work = null; us.quit(u); } u.mem.job = 'fill'; walk(us, u, n.x(hole.c), n.z(hole.c), .15, 'Going to fill in the hole', 1); if (Math.hypot(n.x(hole.c) - u.x, n.z(hole.c) - u.z) > .4) return us.note(u, 'repair', 'Going to fill in the hole'); }
    else { u.mem.fills = null; if (u.mem.job === 'fill') u.mem.job = ''; }
    if (!hole && plugging(us, u)) return;
    if (!hole && (u.mem.job !== 'mend' || (t + u.i) % 60 < 6)) { const w = us.perched(u) ? null : pick(us, u); if (w) { us.quit(u); if (u.mem.work !== w.id || works.get(u)?.kind !== w.kind) { u.mem.work = w.id; u.mem.prog = 0; } works.set(u, w); u.mem.job = 'mend'; walk(us, u, S.nav.x(w.c), S.nav.z(w.c), 0.15, 'Going to work', 2); us.note(u, 'repair', `${w.kind === 'douse' ? 'Going to put out' : w.kind === 'brace' ? 'Going to brace' : 'Going to repair'} ${label(w.b.id)}`); } else { u.mem.work = null; u.mem.job = u.mem.job === 'mend' ? '' : u.mem.job; if (!man(us, u)) post(us, u, 'Nothing to mend, keeping watch'); } }
  }
  if (u.mem.job === 'fill') {
    const h = S.units.saps.live().find(k => k.id === u.mem.fills); if (!h) { u.mem.job = ''; u.mem.fills = null; us.go(u, null); return; } if (!u.goal || Math.hypot(u.goal.x - u.x, u.goal.z - u.z) > .4) return;
    us.root(u); u.face = Math.hypot(h.at[0] - u.x, h.at[2] - u.z) < 1.6 ? h.at : h.to; u.pose = ANIM.repair; u.poseT = (t % 60) / 60; us.note(u, 'repair', 'Filling in the hole'); if (S.units.saps.fill(h, u, (1 + GAIN.mend * skill.mend) * (u.equipment === 'mason' ? 1.35 : 1))) { us.service(u); u.mem.job = ''; u.mem.fills = null; } return;
  }
  if (u.mem.job === 'plug') return plug(us, u);
  const w = u.mem.job === 'mend' ? works.get(u) : undefined; if (!w || w.b.gone || !u.goal || Math.hypot(u.goal.x - u.x, u.goal.z - u.z) > 0.5) return;
  us.root(u); u.face = w.p; u.pose = ANIM.repair; u.mem.mends = w.b.id;
  if (w.kind === 'douse') { us.note(u, 'repair', `Putting out ${label(w.b.id)}`); u.poseT = (t % 50) / 50; if (t % 30 === 0) S.fire.douse(w.b, .25 * (1 + GAIN.water * skill.water), u.id); if (w.b.fire < 0.02) { us.service(u,true); u.mem.job = ''; } return; }
  const quick = (1 + GAIN.mend * skill.mend) * (u.equipment === 'mason' ? 1.35 : 1), p = (u.mem.prog = ((u.mem.prog as number) ?? 0) + quick); u.poseT = (p % 60) / 60;
  if (w.kind === 'brace') { us.note(u, 'repair', `Bracing ${label(w.b.id)}`); if (p < BRACE) return; u.mem.job = ''; u.mem.prog = 0; if (w.b.braced || !sound(S, w.b)) return; us.service(u); prop(S, w.b); S.emit('repair', u.id, `${label(u.id)} braced ${label(w.b.id)}`, w.p, { other: w.b.id }); return; }
  if (w.kind === 'mend') { us.note(u, 'repair', `Shoring up ${label(w.b.id)}`); w.b.wear = Math.max(0, w.b.wear - 0.1 * quick / HZ); if (w.b.wear < 0.02) { us.service(u); if (skill.mends) mendAround(S, w.b); S.engines.mended(w.b); S.emit('repair', u.id, `${label(u.id)} shored up ${label(w.b.id)}`, w.p, { other: w.b.id }); u.mem.job = ''; u.mem.prog = 0; } return; }
  us.note(u, 'repair', w.tie!.a ? `Tying ${label(w.b.id)} back in place` : `Digging ${label(w.b.id)} back into the ground`); if (p < REPAIR) return; const k = w.tie!, a = k.a ? S.body(k.a) : null; u.mem.job = ''; u.mem.prog = 0; if (a === undefined || !sound(S, w.b) || (a && !sound(S, a))) return;
  us.service(u); if (skill.mends) mendAround(S, w.b); S.link(k.id, a, w.b, k.p, k.kind); S.emit('repair', u.id, `${label(u.id)} tied ${label(w.b.id)} back to ${a ? label(a.id) : 'the ground'}`, k.p, { other: w.b.id });
}
/** A master builder leaves the pieces round his work sounder too. */
function mendAround(S: Simulation, at: Body) {
  const p = S.pos(at); for (const b of S.bodies) if (b !== at && !b.gone && isPiece(b) && b.wear > 0 && b.wear < 1 && dist(S.pos(b), p) < 3) b.wear = Math.max(0, b.wear - .3);
}
const works = new WeakMap<Person, Work>();
/** Still where it was built. */
const sound = (S: Simulation, b: Body) => { const up = rot(S.rotation(b), [0, 1, 0]), q = b.rb.linvel(); return !b.gone && dist(S.pos(b), b.home) < 0.16 && up[0] * b.up0[0] + up[1] * b.up0[1] + up[2] * b.up0[2] > 0.992 && Math.hypot(q.x, q.y, q.z) < 0.3; };
/** The most useful job they can do without walking out in front of anyone. */
function pick(us: Units, u: Person): Work | null {
  const S = us.sim, live = new Set(S.links.map(l => l.id)), out: Work[] = [], busy = new Set(us.list.filter(o => o !== u && o.mem.job === 'mend').map(o => o.mem.work));
  for (const k of ties.get(S) ?? []) { if (live.has(k.id) || busy.has(k.id)) continue; const b = S.body(k.b), a = k.a ? S.body(k.a) : null; if (!b || a === undefined || !sound(S, b) || (a && !sound(S, a))) continue; out.push({ id: k.id, b, p: k.p, kind: 'tie', tie: k, s: 0, c: -1 }); }
  for (const b of S.bodies) { if (b.gone || b.frame || b.side === 'raid' || !(isPiece(b) || isWooden(b)) || b.kind === 'ladder' || busy.has(b.id) || (b.fire < 0.05 && (b.shifted || b.wear < (u.mem.work === b.id ? 0.02 : 0.15)))) continue; const p = S.pos(b); out.push({ id: b.id, b, p, kind: b.fire >= 0.05 ? 'douse' : 'mend', s: b.fire >= 0.05 ? -8 : 3 - b.wear * 3, c: -1 }); }
  const w = handy(us, u, out); if (w?.kind === 'mend' && w.b.wear < .7 && !w.b.braced && sound(S, w.b) && shaky(us).some(x => x.b === w.b)) w.kind = 'brace'; /* while it is still being hit a prop comes first */ if (w || u.engine) return w;
  // with nothing to mend, what is being hit gets a prop. Nobody leaves an engine for that.
  out.length = 0; for (const { b, d } of shaky(us)) if (!busy.has(b.id) && sound(S, b) && nearest(S, b, [S.pos(b)[0], -9, S.pos(b)[2]])[1] < 2.2) out.push({ id: b.id, b, p: S.pos(b), kind: 'brace', /* the very one first, then its neighbours, but he finishes what he has begun */ s: u.mem.work === b.id ? -9 : 3 * d, c: -1 });
  return handy(us, u, out);
}
/** The nearest of these that can be got at from a safe place. */
function handy(us: Units, u: Person, out: Work[]): Work | null {
  const S = us.sim, n = S.nav, W = us.war, B = S.s.bell, mine = W.at(u);
  for (const w of out) w.s += gap({ x: w.p[0], z: w.p[2] }, u) - (u.mem.work === w.id ? 2 : 0); out.sort((a, b) => a.s - b.s);
  for (const w of out.slice(0, 6)) {
    // a spot on the bell's side of it, in reach, with nobody hostile about
    const s = n.cell(w.p[0], w.p[2]), far = Math.hypot(w.p[0] - B[0], w.p[2] - B[2]); if (s < 0) continue; let bd = 1e9;
    // for a fire: close enough to throw water, not to burn
    for (let dj = -6; dj <= 6; dj++) for (let di = -6; di <= 6; di++) { const c = s + dj * n.w + di; if (c < 0 || c >= n.n || W.comp[c] !== mine) continue; const x = n.x(c), z = n.z(c), q = nearest(S, w.b, [x, 1, z]), d = Math.min(Math.hypot(q[0] - x, q[2] - z), Math.hypot(w.p[0] - x, w.p[2] - z)), wet = w.kind === 'douse'; if (d > (wet ? 1.4 : 1.1) || (wet && d < 1.02) || Math.hypot(x - B[0], z - B[2]) > far + 0.1 || (!wet && n.homeDanger[c] > 4)) continue; const e = Math.hypot(di, dj) * CELL + gap({ x, z }, u) * 0.3 + n.homeDanger[c]; if (e < bd) { bd = e; w.c = c; } }
    if (w.c < 0) continue; const here: V3 = [n.x(w.c), n.height[w.c] + 1.2, n.z(w.c)]; if (us.list.some(o => o.side === 'raid' && !o.b.gone && o.state !== 'down' && o.state !== 'retreat' && Math.hypot(o.x - here[0], o.z - here[2]) < 5 && W.at(o) === mine)) continue; return w;
  }
  return null;
}
