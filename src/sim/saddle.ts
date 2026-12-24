// Riders and what they ride: horse archers, relief knights and griffin knights. The mount is a body of its own that walks, flies and gets hurt by itself;
// the rider is the one who thinks and gives it somewhere to go. Either can be lost without the other. Also the two calls for help, the horn and the eagle.
import { label, type V3 } from './model.ts';
import { ANIM, HZ } from './tune.ts';
import { clamp, qo, wrap, yawQ } from './math.ts';
import { isMount } from './roster.ts';
import { down, far, footing, soar } from './air.ts';
import { land } from './irregulars.ts';
import { sight } from './raiders.ts';
import { called } from './duty.ts';
import { able, type Person, type Units } from './units.ts';

export const MOUNTS = { mountedArcher: 'bayHorse', reliefCavalry: 'warhorse', griffinKnight: 'griffin' } as const;
export type Rider = keyof typeof MOUNTS;
export const rides = (type: string): type is Rider => type in MOUNTS;
/** How far the rider's soles hang above the ground the mount stands on. */
export const SEAT = { bayHorse: .56, warhorse: .68, griffin: .72 } as const;
/** Who a save has to list. A mount, a dornak's bowmen and the rest of a flock come back with whoever they belong to. */
export const saved = (u: Person) => !isMount(u.type) && !u.mem.flock && !(u.mem.ride && u.mem.post !== undefined && u.mem.post !== null);
/** Codes on a rider that mean something else on foot. */
export const SEATED = { ride: ANIM.leap, lance: ANIM.wall } as const;
export const RELIEF = { knights: 6, apart: 26, waits: 12 * HZ, stays: 8 * HZ } as const;
const TURN: Record<string, number> = { bayHorse: .055, warhorse: .045, griffin: .06 };

export function mountUp(us: Units, u: Person) {
  const m = us.follow(u, MOUNTS[u.type as Rider]); m.nerve = Infinity; m.yaw = u.yaw; m.mem.rider = u.id; u.mem.ride = m.id; u.b.col.setCollisionGroups(0); u.b.rb.setGravityScale(0, true); seat(us, u, m);
}
export const mountOf = (us: Units, u: Person) => rides(u.type) && u.mem.ride && u.mem.ride !== 'air' ? us.find(u.mem.ride as string) : undefined;
const seat = (us: Units, u: Person, m: Person) => { const p = m.b.rb.translation(), y = p.y - m.hh - m.r + SEAT[m.type as keyof typeof SEAT] + u.hh + u.r; u.b.rb.setTranslation({ x: p.x, y, z: p.z }, true); u.b.rb.setLinvel(m.b.rb.linvel(), true); u.b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true); u.b.rb.setRotation(qo(yawQ(u.yaw)), true); u.x = p.x; u.y = y; u.z = p.z; u.vx = m.vx; u.vz = m.vz; u.air = 0; };
/** A mount turns before it gathers speed. It never slides sideways. */
export function rein(u: Person, wx: number, wz: number): number { if (!wx && !wz) return 1; const by = wrap(Math.atan2(wx, wz) - u.yaw), hs = Math.hypot(u.vx, u.vz), most = TURN[u.type] * (hs < 1.2 ? 1 : .62); u.yaw = wrap(u.yaw + clamp(by, -most, most)); return clamp(Math.cos(by) * 1.1, .08, 1); }
/** Keeps riders in the saddle, and throws them when the mount goes down. */
export function saddles(us: Units) {
  for (const u of us.list) if (rides(u.type) && u.mem.ride && u.mem.ride !== 'air' && !u.b.gone && u.state !== 'down') { const m = us.find(u.mem.ride as string); if (!m || m.b.gone || !able(m)) us.topple(u, 'Thrown from the saddle', m?.id ?? null); else seat(us, u, m); }
}
/** Down off its back, on whichever side there is room. */
function dismount(us: Units, u: Person, m: Person) { const S = us.sim; let at: V3 | null = null; for (const s of [1, -1]) for (const d of [.75, 1]) { const x = u.x + Math.cos(m.yaw) * s * d, z = u.z - Math.sin(m.yaw) * s * d, y = footing(us, u, x, z, us.feet(m) + 1.4, .3, .5); if (y !== null && !at) at = [x, y, z]; } if (!at) return false; u.b.rb.setTranslation({ x: at[0], y: at[1] + u.hh + u.r + .03, z: at[2] }, true); land(us, u); us.note(u, u.side === 'home' ? 'guard' : 'seek', 'Down from the saddle'); m.mem.rider = null; S.emit('recover', u.id, `${label(u.id)} got down`, at); return true; }
const send = (us: Units, m: Person, x: number, z: number, r: number, why: string) => us.go(m, { x, z, r, why }, { links: false, ...(m.side === 'home' ? { map: us.sim.nav.homeDanger, fear: .2 } : {}) });
const halt = (us: Units, m: Person) => { us.go(m, { x: m.x, z: m.z, r: 1, why: 'Standing' }, { links: false }); us.root(m); };
const enemies = (us: Units, u: Person) => us.list.filter(o => o.side !== u.side && able(o) && o.state !== 'retreat' && !o.mem.hidden && !o.b.animal && !isMount(o.type));

/** The mount itself. With nobody in the saddle it runs, or flies, away. */
function mount(us: Units, m: Person) {
  const S = us.sim, u = m.mem.rider ? us.find(m.mem.rider as string) : undefined; m.pose = m.mem.ride ? m.pose : 0; if (u && !u.b.gone && u.mem.ride === m.id) { if (!m.mem.ride) us.note(m, m.side === 'home' ? 'guard' : 'seek', `Carrying ${us.name(u)}`); return; }
  const e = S.s.entry, x = clamp(m.x, e.x0 + .6, e.x1 - .6); m.mem.rider = null;
  m.mem.lost ??= S.tick; const gone = S.tick - Number(m.mem.lost);
  if (m.type === 'griffin') {
    if (gone < 3 * HZ && m.hp > 0 && !m.mem.off) { us.note(m, 'retreat', 'Landing without its rider'); if (!m.mem.ride) { us.root(m); us.go(m, { x: m.x, z: m.z, r: 1, why: 'Waiting' }, { links: false }); return; } if (m.mem.gx === undefined) { m.mem.gx = m.x; m.mem.gz = m.z; m.mem.gy = S.floor(m.x, m.z); } if (down(us, m, [+m.mem.gx!, +m.mem.gy!, +m.mem.gz!]) === null) m.mem.off = 1; return; }
    us.note(m, 'retreat', 'Flying home'); if (soar(us, m, [m.x, 8, S.s.yard.z0 - 1]) < 2.5) S.later(() => S.remove(m.b)); return;
  }
  if (m.state !== 'retreat') us.note(m, 'retreat', 'Running off without its rider'); us.go(m, { x, z: e.z1 - .8, r: .8, why: 'Running off' }, { links: false }); if (gone > 30 * HZ) S.later(() => S.remove(m.b));
}
/** Nobody rides flat out into their own bell. */
const shy = (us: Units, o: Person) => { const B = us.sim.s.bell; return Math.hypot(o.x - B[0], o.z - B[2]) < 3; };
/** A blow from the saddle at whoever is beside the horse. */
function hack(us: Units, u: Person, m: Person): boolean {
  const f = us.foe(u, 2.05, o => o.state !== 'retreat' && !isMount(o.type)); if (!f) return false; u.face = us.at(f); u.yaw += wrap(Math.atan2(f.x - u.x, f.z - u.z) - u.yaw) * .14; us.note(u, 'fight', `Fighting ${us.name(f)} from the saddle`);
  us.swing(u, 62, ANIM.strike, () => { if (far(f, u) < 2.3 && f.state !== 'down' && us.sim.rand(us.sim.tick, u.i + 71) < .62 * us.combat(u).hit) us.hurt(f, 1, u.id, `Struck by ${us.name(u)}`, 'cut'); }, f); return true;
}

// ---- the horse archer ----
/** Places on a ring that the horse can get to. */
function ring(us: Units, m: Person, x: number, z: number, r: number) { const n = us.sim.nav, comp = us.war.at(m), out: (V3 | null)[] = []; for (let k = 0; k < 16; k++) { const px = x + Math.sin(k * Math.PI / 8) * r, pz = z + Math.cos(k * Math.PI / 8) * r, c = n.cell(px, pz); out.push(c >= 0 && !n.blocked[m.size][c] && us.war.comp[c] === comp ? [px, 0, pz] : null); } return out; }
function skirmish(us: Units, u: Person, m: Person) {
  const S = us.sim, t = S.tick, w = u.mem; w.born ??= t; const f = sight(us, u), all = enemies(us, u); if (f) w.sawAt = t;
  const alone = u.side === 'raid' && !us.list.some(o => o !== u && o !== m && o.side === 'raid' && able(o) && o.state !== 'retreat' && !isMount(o.type) && !o.mem.ride);
  if (u.side === 'raid' && ((t - Number(w.sawAt ?? w.born) > 12 * HZ) || t - Number(w.born) > 80 * HZ || (alone && t - Number(w.born) > 30 * HZ)) && t >= Number(w.off ?? 0)) { halt(us, m); w.off = t + 60; if (Math.hypot(m.vx, m.vz) < .6 && dismount(us, u, m)) return; }
  if ((t + u.i) % 45 === 0 || w.cx === undefined) { const o = all.sort((a, b) => far(a, u) - far(b, u))[0], home = u.side === 'home' ? u.home : null; if (o && (!home || Math.hypot(o.x - home[0], o.z - home[2]) < 16)) { w.cx = o.x; w.cz = o.z; } else if (home) { w.cx = home[0]; w.cz = home[2]; } else { const B = us.objective(u); w.cx = B[0]; w.cz = B[2]; } }
  // round and round on open ground. Where fewer than half the ring is open the horse has no room, and they pull back towards where they came in
  if ((t + u.i) % 20 === 0 || !m.goal) {
    let way: V3 | undefined; for (const r of [8, 6.5]) { const spots = ring(us, m, +w.cx!, +w.cz!, r), open = spots.filter(Boolean).length; if (open < 7) continue; const at = Math.round(Math.atan2(u.x - +w.cx!, u.z - +w.cz!) / (Math.PI / 8)); w.turn ??= 1; /* the bow hand is on the left: they keep the enemy on that side */ const next = (d: number) => [2, 3, 1].map(k => spots[(((at + d * k) % 16) + 16) % 16]).find(Boolean); way = next(+w.turn!) ?? undefined; if (!way) { w.turn = -w.turn!; way = next(+w.turn!) ?? undefined; } if (way) break; }
    w.tight = +!way; const e = S.s.entry; if (way) send(us, m, way[0], way[2], .5, 'Circling'); else { const x = (e.x0 + e.x1) / 2 + Math.sin(t * .011 + u.i) * Math.min(4, (e.x1 - e.x0) / 2 - 1), z = (e.z0 + e.z1) / 2; send(us, m, x, z, .6, 'Falling back to open ground'); }
  }
  if (!f) { u.yaw += wrap(m.yaw - u.yaw) * .1; u.pose = SEATED.ride; us.note(u, 'seek', w.tight ? 'No room to turn, falling back' : 'Riding round'); return; }
  // the horse keeps its line, only the archer turns. An arrow flies where `loose` sends it, whatever the horse is doing
  u.yaw += wrap(Math.atan2(f.x - u.x, f.z - u.z) - u.yaw) * .14; us.note(u, 'shoot', `Shooting at ${us.name(f)} from the saddle`); const d = far(f, u);
  us.swing(u, 224 / S.T.fireRate, ANIM.shoot, () => us.loose(u, [f.x, f.y + .15, f.z], [f.vx, 0, f.vz], .03 + d * .0012, u.side === 'home' && S.orders.fire)); if (u.pose !== ANIM.shoot) u.pose = SEATED.ride;
}

// ---- the relief knights ----
function charge(us: Units, u: Person, m: Person) {
  const S = us.sim, t = S.tick, w = u.mem; w.born ??= t; const all = enemies(us, u), rest = us.list.filter(o => o !== m && isMount(o.type) && o.side === m.side && able(o)), taken = (o: Person) => far(o, u) + 2 * us.list.filter(k => k !== u && k.type === u.type && able(k) && k.mem.foe === o.id).length, near = all.filter(o => !o.mem.ride).sort((a, b) => taken(a) - taken(b))[0]; w.foe = near?.id ?? null;
  if (!near) { w.quiet ??= t; if (w.called && t - Number(w.quiet) > RELIEF.stays && t > us.lastArrival) { send(us, m, +w.sx!, +w.sz!, .8, 'Riding off'); us.note(u, 'return', 'Riding off'); if (Math.hypot(m.x - +w.sx!, m.z - +w.sz!) < 1.6 || t - Number(w.quiet) > RELIEF.stays * 4) S.later(() => { S.remove(u.b); S.remove(m.b); }); } else { halt(us, m); us.note(u, 'guard', 'Waiting for more'); } u.pose = SEATED.ride; u.yaw += wrap(m.yaw - u.yaw) * .1; return; }
  w.quiet = null; const d = far(near, m), hs = Math.hypot(m.vx, m.vz);
  if (!w.spent) {
    // one run with the lance, along the line they came in on. Anything that takes the speed out of it breaks it
    u.pose = SEATED.lance; u.poseT = clamp(1 - (d - 2) / 7, 0, .99); u.yaw += wrap(m.yaw - u.yaw) * .2; us.note(u, 'sally', 'Charging'); send(us, m, near.x + (near.x - m.x) / Math.max(d, .1) * 1.5, near.z + (near.z - m.z) / Math.max(d, .1) * 1.5, .3, 'Charging'); m.slow = shy(us, near) ? .6 : 1;
    if (hs > 2.6) w.fast = 1; const hit = all.find(o => !o.mem.ride && far(o, m) < 1.75 && Math.abs(us.feet(o) - us.feet(m)) < .8 && Math.abs(wrap(Math.atan2(o.x - m.x, o.z - m.z) - m.yaw)) < .8);
    if (hit && hs > 2.4) { w.spent = 1; w.wheel = t + 50; const by: V3 = [m.vx, 0, m.vz]; us.hurt(hit, 3, u.id, 'Run down by a lance', 'cut', undefined, by, false, 500); if (hit.hp > 0) us.push(hit, by, 3.6, u.id); S.emit('slam', u.id, `${label(u.id)} drove a lance home`, us.at(hit), { power: .3, other: hit.id }); }
    else if ((w.fast && hs < 1) || t - Number(w.born) > 14 * HZ || (hit && hs <= 2.4)) { w.spent = 2; us.note(u, 'fight', 'The charge is broken'); }
    return;
  }
  // two horses do not fit in one place: whoever is behind goes round
  const jam = rest.some(o => far(o, m) < 1.9 && far(o, near) < d), k = jam ? (u.i % 2 ? 2.4 : -2.4) / Math.max(d, .1) : 0, gx = near.x + (near.z - m.z) * k, gz = near.z - (near.x - m.x) * k;
  if (t < Number(w.wheel ?? 0)) { u.pose = SEATED.ride; return; } if (hack(us, u, m)) { if (d < 1.75) halt(us, m); else send(us, m, gx, gz, 1, 'Closing in'); m.slow = .5; return; }
  u.pose = SEATED.ride; u.yaw += wrap(m.yaw - u.yaw) * .12; us.note(u, 'sally', `Riding at ${us.name(near)}`); send(us, m, gx, gz, 1, 'Closing in'); m.slow = shy(us, near) ? .4 : d < 4 ? .55 : .8;
}

// ---- the griffin knight ----
/** Towers nobody can walk up to and nobody is left on, near enough to raiders to matter. */
function lost(us: Units, g: Person): V3 | null {
  const S = us.sim, n = S.nav, raid = enemies(us, g).filter(o => !o.mem.ride); if (!raid.length) return null; let best = 1e9, out: V3 | null = null;
  for (const b of S.bodies) { if (b.gone || b.frame || b.side === 'raid' || (b.kind !== 'board' && b.kind !== 'stone')) continue; const p = S.pos(b), y = p[1] + Math.min(...b.dims) / 2, c = n.cell(p[0], p[2]); if (y < 1.6 || c < 0) continue; const near = Math.min(...raid.map(o => Math.hypot(o.x - p[0], o.z - p[2]))), s = near + Math.hypot(p[0] - g.x, p[2] - g.z) * .2; if (near > 10 || s >= best) continue;
    if (n.tall && us.war.ground(p[0], p[2], y) === us.war.home) continue; if (us.list.some(o => o.side === g.side && o !== g && o.mem.ride !== g.id && able(o) && Math.hypot(o.x - p[0], o.z - p[2]) < 2 && Math.abs(us.feet(o) - y) < .8)) continue; const h = footing(us, g, p[0], p[2], y + 1); if (h === null || Math.abs(h - y) > .3) continue; best = s; out = [p[0], h, p[2]]; }
  return out;
}
function griffin(us: Units, u: Person, g: Person) {
  const S = us.sim, t = S.tick, w = u.mem; w.born ??= t; u.pose = SEATED.ride;
  if (w.fx !== undefined && w.fx !== null) {
    u.yaw += wrap(g.yaw - u.yaw) * .2; us.note(u, 'return', w.back ? 'Turning back, no room to land' : 'Flying to the tower'); const at: V3 = [+w.fx, +w.fy!, +w.fz!], r = down(us, g, at);
    if (r === null) { if (w.back) { w.fx = +w.fx + 1; w.fy = S.floor(+w.fx, +w.fz!); } else { w.back = 1; S.emit('noway', u.id, `${label(u.id)} found no room to land`, at); const [x, y, z] = u.home; [w.fx, w.fy, w.fz] = [x, y, z]; } }
    else if (r) { if (!w.back) { u.home = at; w.moved = 1; S.emit('moved', u.id, `${label(u.id)} landed on the tower`, at); } w.fx = null; w.back = 0; w.retry = t + 6 * HZ; if (u.side === 'raid') dismount(us, u, g); }
    return;
  }
  if (u.side === 'raid') { const B = us.objective(u); if (t - Number(w.born) > 60 && t >= Number(w.retry ?? 0)) { w.retry = t + 90; for (const r of [3.4, 4.6, 6]) for (let k = 0; k < 10; k++) { const x = B[0] + Math.sin(k * .628) * r, z = B[2] + Math.cos(k * .628) * r, y = footing(us, g, x, z, 3); if (y !== null && y < .5 && S.nav.cell(x, z) >= 0) { [w.fx, w.fy, w.fz] = [x, y, z]; return; } } } halt(us, g); hack(us, u, g); return; }
  const high = us.feet(g) > 1.2 && (!S.nav.tall || us.war.at(g) !== us.war.home); if (w.order) { w.order = 0; const y = footing(us, g, +w.ox!, +w.oz!, +w.oy! + 1); if (y !== null) { [w.fx, w.fy, w.fz] = [+w.ox!, y, +w.oz!]; return; } S.emit('noway', u.id, 'No room for the griffin to land there', [+w.ox!, +w.oy!, +w.oz!]); }
  if (!high && !called(us, u) && t >= Number(w.retry ?? 0) && t > 100) { w.retry = t + 45; const at = lost(us, g); if (at) { [w.fx, w.fy, w.fz] = at; return; } }
  if (hack(us, u, g)) { halt(us, g); return; } u.yaw += wrap(g.yaw - u.yaw) * .12; if (high) { halt(us, g); us.note(u, 'guard', 'Holding the tower'); return; }
  const back = called(us, u), B = us.objective(u), [hx, , hz] = back ? [B[0] + 1.5, 0, B[2] + 1.5] : u.home, f = enemies(us, u).filter(o => !o.mem.ride && Math.abs(us.feet(o) - us.feet(g)) < 1 && Math.hypot(o.x - hx, o.z - hz) < (S.orders.sally && !back ? 30 : 6)).sort((a, b) => far(a, u) - far(b, u))[0];
  if (f) { send(us, g, f.x, f.z, 1.2, 'Closing in'); us.note(u, 'fight', `Riding at ${us.name(f)}`); } else if (Math.hypot(hx - g.x, hz - g.z) > .8) { send(us, g, hx, hz, .5, 'Back to the post'); us.note(u, 'return', 'Going back to their post'); } else { halt(us, g); us.note(u, 'guard', 'Watching the towers'); }
}

/** True for a mount, and for anyone in a saddle. */
export function mounted(us: Units, u: Person): boolean {
  if (isMount(u.type)) { mount(us, u); return true; } const m = mountOf(us, u); if (!m) return false; u.pose = 0; u.poseT = 0; if (m.b.gone || !able(m)) return true;
  if (u.type === 'mountedArcher') skirmish(us, u, m); else if (u.type === 'reliefCavalry') charge(us, u, m); else griffin(us, u, m); return true;
}

// ---- calls for help ----
export type Call = 'horn' | 'eagle';
/** Blows the horn or whistles for the eagle, once for each one there is. A horn that nobody could ride in on is not used up. */
export function call(us: Units, who: Call, paid = false): boolean {
  const S = us.sim, left = paid ? 1 : (S.s.calls?.[who] ?? 0) - us.calls[who], at = S.pos(S.bell); if (left <= 0) return false;
  if (who === 'eagle') { if (us.list.some(o => o.type === 'giantEagle' && able(o))) return false; us.calls.eagle++; const y = S.s.yard, B = S.s.bell, u = us.summon('giantEagle', clamp(B[0] + 2, y.x0 + 1, y.x1 - 1), 7, y.z0 + .6); u.nerve = Infinity; soar(us, u, [B[0], 7, B[2]]); S.emit('order', 'bell', 'A giant eagle answers the call', at, { other: 'eagle' }); return true; }
  if (us.relief) return false; const n = S.nav, Y = S.s.yard, raid = us.list.filter(o => o.side === 'raid' && able(o) && !o.mem.ride), e = S.s.entry, to = raid.length ? raid.reduce((a, o) => [a[0] + o.x / raid.length, a[1] + o.z / raid.length], [0, 0]) : [(e.x0 + e.x1) / 2, e.z0]; let best = 1e9, pick: [number, number] | undefined;
  // with room for a run at them if there is any
  for (const near of [7, 3]) if (!pick) for (const x of [Y.x0 + .7, Y.x1 - .7]) for (let z = Math.min(e.z0, Y.z1 - 1); z > S.s.bell[2]; z -= 1.5) { const c = n.cell(x, z); if (c < 0 || n.blocked[1][c] || raid.some(o => Math.hypot(o.x - x, o.z - z) < near)) continue; const r = n.path(x, z, to[0], to[1], 1.6, 1, 1, { links: false }); if (r.ok && r.cost < best) { best = r.cost; pick = [x, z]; } }
  if (!pick) { S.emit('noway', 'bell', 'Both flanks are blocked. The relief knights cannot ride in', at); return false; }
  us.calls.horn++; us.relief = { x: pick[0], z: pick[1], left: RELIEF.knights, next: S.tick, until: S.tick + RELIEF.waits }; S.emit('order', 'bell', `The horn sounds. Relief knights on the ${pick[0] < (Y.x0 + Y.x1) / 2 ? 'left' : 'right'} flank`, at, { other: 'horn' }); return true;
}
/** One after another, each only when the last has cleared the way in. */
export function ridingIn(us: Units) {
  const r = us.relief, S = us.sim; if (!r) return; if (!r.left || S.tick > r.until) { if (r.left) S.emit('noway', 'bell', `${r.left} relief knights could not get in`, [r.x, 0, r.z]); us.relief = undefined; return; }
  if (S.tick < r.next || us.list.filter(o => o.side === 'home' && !o.b.gone && o.state !== 'down').length > 150) return; const c = S.nav.cell(r.x, r.z); if (c < 0 || S.nav.blocked[1][c] || us.list.some(o => !o.b.gone && o.state !== 'down' && Math.hypot(o.x - r.x, o.z - r.z) < 1.5)) return;
  const u = us.summon('reliefCavalry', r.x, 0, r.z, r.x < (S.s.yard.x0 + S.s.yard.x1) / 2 ? 90 : -90); u.mem.called = 1; u.mem.sx = r.x; u.mem.sz = r.z; u.nerve = Infinity; r.left--; r.next = S.tick + RELIEF.apart; r.until = S.tick + RELIEF.waits;
}
