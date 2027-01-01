// Riders and what they ride: horse archers, relief knights and griffin knights. The mount is a body of its own that walks, flies and gets hurt by itself;
// the rider is the one who thinks and gives it somewhere to go. Either can be lost without the other. Also the two calls for help, the horn and the eagle.
import { DRIVE, jar, tire, weary } from './wind.ts';
import { chased } from './chase.ts';
import type { Engine } from './engines.ts';
import { LEVELS } from './nav.ts';
import { isBow, label, type V3 } from './model.ts';
import { ANIM, CAMP, HZ } from './tune.ts';
import { clamp, qo, wrap, yawQ } from './math.ts';
import { isMount } from './roster.ts';
import { down, far, footing, hunting, soar } from './air.ts';
import { land } from './irregulars.ts';
import { bowl, beneath, flatten, type Blow } from './slam.ts';
import { sight } from './raiders.ts';
import { aimError } from './ranges.ts';
import { called } from './duty.ts';
import { pointed } from './pikes.ts';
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
export const RELIEF = { knights: 6, stays: 8 * HZ, /** metres beyond the open end of the yard they set off from, and between two abreast */ out: 22, wide: 2.6 } as const;
/** How much faster than its trot a warhorse goes with the lance down. */
const GALLOP = 2.1;
const TURN: Record<string, number> = { bayHorse: .055, warhorse: .045, griffin: .06 };

export function mountUp(us: Units, u: Person) {
  const m = us.follow(u, MOUNTS[u.type as Rider]); m.nerve = Infinity; m.yaw = u.yaw; m.mem.rider = u.id; u.mem.ride = m.id; u.b.col.setCollisionGroups(0); u.b.rb.setGravityScale(0, true); seat(us, u, m);
}
export const mountOf = (us: Units, u: Person) => rides(u.type) && u.mem.ride && u.mem.ride !== 'air' ? us.find(u.mem.ride as string) : undefined;
const seat = (us: Units, u: Person, m: Person) => { const p = m.b.rb.translation(), y = p.y - m.hh - m.r + SEAT[m.type as keyof typeof SEAT] + u.hh + u.r; u.b.rb.setTranslation({ x: p.x, y, z: p.z }, true); u.b.rb.setLinvel(m.b.rb.linvel(), true); u.b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true); u.b.rb.setRotation(qo(yawQ(u.yaw)), true); u.x = p.x; u.y = y; u.z = p.z; u.vx = m.vx; u.vz = m.vz; u.air = 0; };
/** A mount turns before it gathers speed. It never slides sideways. */
export function rein(u: Person, wx: number, wz: number): number { if (!wx && !wz) return 1; const by = wrap(Math.atan2(wx, wz) - u.yaw), hs = Math.hypot(u.vx, u.vz), most = TURN[u.type] * (hs < 1.2 ? 1 : .62); u.yaw = wrap(u.yaw + clamp(by, -most, most)); return clamp(Math.cos(by) * 1.1, .08, 1); }
/** How much wider a shot at somebody goes for the way they ride, in radians: nothing on foot or at a walk, and more the faster the horse goes under them.
 * This is what a rider pays for, so whatever stops the horse makes them an easy mark again. */
export const evade = (us: Units, f: Person) => mountOf(us, f) || isMount(f.type) ? .04 * clamp(Math.hypot(f.vx, f.vz) - 1.5, 0, 4) : 0;
/** Keeps riders in the saddle, and throws them when the mount goes down. */
export function saddles(us: Units) {
  for (const u of us.list) if (rides(u.type) && u.mem.ride && u.mem.ride !== 'air' && !u.b.gone && u.state !== 'down') { const m = us.find(u.mem.ride as string); if (!m || m.b.gone || !able(m)) us.topple(u, 'Thrown from the saddle', m?.id ?? null); else seat(us, u, m); }
}
/** Down off its back, on whichever side there is room. */
function dismount(us: Units, u: Person, m: Person) { const S = us.sim; let at: V3 | null = null; for (const s of [1, -1]) for (const d of [.75, 1]) { const x = u.x + Math.cos(m.yaw) * s * d, z = u.z - Math.sin(m.yaw) * s * d, y = footing(us, u, x, z, us.feet(m) + 1.4, .3, .5); if (y !== null && !at) at = [x, y, z]; } if (!at) return false; u.b.rb.setTranslation({ x: at[0], y: at[1] + u.hh + u.r + .03, z: at[2] }, true); land(us, u); us.note(u, u.side === 'home' ? 'guard' : 'seek', 'Down from the saddle'); m.mem.rider = null; S.emit('recover', u.id, `${label(u.id)} got down`, at); return true; }
/** Inside the yard, or in the camp behind it. */
const lands = (us: Units, x: number, z: number) => { const Y = us.sim.s.yard; return us.sim.nav.cell(x, z) >= 0 || (x > Y.x0 + .6 && x < Y.x1 - .6 && z > Y.z1 - .5 && z < Y.z1 + CAMP); };
/** Out there, or on the way in or out, it or a horse of ours goes straight for where it is going. */
const astray = (us: Units, m: Person, x = m.x, z = m.z) => (m.type === 'griffin' || m.side === 'home') && (us.sim.nav.cell(m.x, m.z) < 0 || us.sim.nav.cell(x, z) < 0);
const send = (us: Units, m: Person, x: number, z: number, r: number, why: string) => {
  if (astray(us, m, x, z)) { const dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz), k = Math.min(1, Math.max(0, d - r) / (d || 1)); if (m.goal) us.go(m, null); m.seat = d > r && lands(us, m.x + dx * k, m.z + dz * k) ? [m.x + dx / d * Math.min(1, d - r), m.y, m.z + dz / d * Math.min(1, d - r)] : null; return; }
  us.go(m, { x, z, r, why }, { links: false, ...(m.side === 'home' ? { map: us.sim.nav.homeDanger, fear: .2 } : {}) });
};
const halt = (us: Units, m: Person) => { if (astray(us, m)) { m.seat = null; if (m.goal) us.go(m, null); us.root(m); return; } us.go(m, { x: m.x, z: m.z, r: 1, why: 'Standing' }, { links: false }); us.root(m); };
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
/** They pull up in time when the way they are going leads into their own bell. */
function reins(us: Units, m: Person) { const B = us.sim.s.bell, dx = B[0] - m.x, dz = B[2] - m.z, d = Math.hypot(dx, dz), hs = Math.hypot(m.vx, m.vz); if (d > 7.5 || hs < 1) return; const on = (dx * m.vx + dz * m.vz) / hs, off = Math.abs(dx * m.vz - dz * m.vx) / hs; if (on > 0 && off < 1.9) m.slow = Math.min(m.slow, d < 3.5 ? .5 : 1); }
/** A blow from the saddle at whoever is beside the horse. */
function hack(us: Units, u: Person, m: Person): boolean {
  const f = us.foe(u, 2.05, o => o.state !== 'retreat' && !isMount(o.type)); if (!f) return false; u.face = us.at(f); u.yaw += wrap(Math.atan2(f.x - u.x, f.z - u.z) - u.yaw) * .14; us.note(u, 'fight', `Fighting ${us.name(f)} from the saddle`);
  us.swing(u, 62, ANIM.strike, () => { if (far(f, u) < 2.3 && f.state !== 'down' && us.sim.rand(us.sim.tick, u.i + 71) < .62 * us.combat(u).hit) us.hurt(f, 1, u.id, `Struck by ${us.name(u)}`, 'cut'); }, f); return true;
}

// ---- the horse archer ----
/** Places on a ring that the horse can get to. */
function ring(us: Units, m: Person, x: number, z: number, r: number) { const n = us.sim.nav, comp = us.war.at(m), out: (V3 | null)[] = []; for (let k = 0; k < 16; k++) { const px = x + Math.sin(k * Math.PI / 8) * r, pz = z + Math.cos(k * Math.PI / 8) * r, c = n.cell(px, pz); out.push(c >= 0 && !n.blocked[m.size][c] && us.war.comp[c] === comp ? [px, 0, pz] : null); } return out; }
function skirmish(us: Units, u: Person, m: Person) {
  if (Number(m.mem.shyUntil) > us.sim.tick) {
    const dx = m.x - Number(m.mem.shyX), dz = m.z - Number(m.mem.shyZ);
    const k = 3 / Math.max(.1, Math.hypot(dx, dz)), yard = us.sim.s.yard;
    send(us, m, clamp(m.x + dx * k, yard.x0 + .6, yard.x1 - .6), clamp(m.z + dz * k, yard.z0 + .6, yard.z1 - .6), .4, 'Shying from arrows');
    u.pose = SEATED.ride; us.note(u, 'seek', 'Steadying the horse under a volley');
    return;
  }
  const S = us.sim, t = S.tick, w = u.mem; w.born ??= t; const f = sight(us, u), all = enemies(us, u); if (f) w.sawAt = t;
  const alone = u.side === 'raid' && !us.list.some(o => o !== u && o !== m && o.side === 'raid' && able(o) && o.state !== 'retreat' && !isMount(o.type) && !o.mem.ride);
  if (u.side === 'raid' && ((t - Number(w.sawAt ?? w.born) > 12 * HZ) || t - Number(w.born) > 80 * HZ || (alone && t - Number(w.born) > 30 * HZ)) && t >= Number(w.off ?? 0)) { halt(us, m); w.off = t + 60; if (Math.hypot(m.vx, m.vz) < .6 && dismount(us, u, m)) return; }
  if ((t + u.i) % 45 === 0 || w.cx === undefined) { const o = all.sort((a, b) => far(a, u) - far(b, u))[0], home = u.side === 'home' ? u.home : null; if (o && (!home || Math.hypot(o.x - home[0], o.z - home[2]) < 16)) { w.cx = o.x; w.cz = o.z; } else if (home) { w.cx = home[0]; w.cz = home[2]; } else { const B = us.objective(u); w.cx = B[0]; w.cz = B[2]; } }
  // round and round on open ground. Where fewer than half the ring is open the horse has no room, and they pull back towards where they came in
  if ((t + u.i) % 20 === 0 || !m.goal) {
    let way: V3 | undefined; for (const r of [8, 6.5]) { const spots = ring(us, m, +w.cx!, +w.cz!, r), open = spots.filter(Boolean).length; if (open < 7) continue; const at = Math.round(Math.atan2(u.x - +w.cx!, u.z - +w.cz!) / (Math.PI / 8)); w.turn ??= 1; /* the bow hand is on the left: they keep the enemy on that side */ const next = (d: number) => [2, 3, 1].map(k => spots[(((at + d * k) % 16) + 16) % 16]).find(Boolean); way = next(+w.turn!) ?? undefined; if (!way) { way = next(-w.turn!) ?? undefined; if (way) w.turn = -w.turn!; /* and not when there is no way round on this ring at all: they would turn about for ever on one spot */ } if (way) break; }
    w.tight = +!way; const e = S.s.entry; if (way) send(us, m, way[0], way[2], .5, 'Circling'); else { const x = (e.x0 + e.x1) / 2 + Math.sin(t * .011 + u.i) * Math.min(4, (e.x1 - e.x0) / 2 - 1), z = (e.z0 + e.z1) / 2; send(us, m, x, z, .6, 'Falling back to open ground'); }
  }
  if (!f) { u.yaw += wrap(m.yaw - u.yaw) * .1; u.pose = SEATED.ride; us.note(u, 'seek', w.tight ? 'No room to turn, falling back' : 'Riding round'); return; }
  // the horse keeps its line, only the archer turns. An arrow flies where `loose` sends it, whatever the horse is doing
  u.yaw += wrap(Math.atan2(f.x - u.x, f.z - u.z) - u.yaw) * .14; us.note(u, 'shoot', `Shooting at ${us.name(f)} from the saddle`); const d = far(f, u);
  us.swing(u, 224 / S.T.fireRate, ANIM.shoot, () => us.loose(u, [f.x, f.y + .15, f.z], f, aimError('saddle', d), u.side === 'home' && S.orders.fire)); if (u.pose !== ANIM.shoot) u.pose = SEATED.ride;
}

// ---- the relief knights ----
/** One charge after another. `every` is the least time from one blow to the next, and `again` the wait after a run that came to nothing; `breaks` is the chance that a lance breaks on
 *  the man it hits. What a lance does, and what a sword does once it is broken. `runs` is how far off they would like to start, the farthest first, and `patience` how long a run may take. */
export const CHARGE = { every: 7 * HZ, again: 4 * HZ, breaks: .4, lance: 3, sword: 2, runs: [13, 10, 7.5, 5.5], patience: 9 * HZ, /** how near somebody has to be to be in the way */ close: 2.6, /** sixteenths of a circle side by side that a horse gets out through */ gap: 3 } as const;
/** Somebody a horse can be ridden at: a rider only once nobody is left on foot, and nobody who sits up on a tower or in the air. */
function quarries(us: Units, u: Person, all: Person[]) { const foot = all.filter(o => !o.mem.ride); return foot.length ? foot : all.filter(o => o.mem.ride !== 'air' && us.feet(o) - us.sim.floor(o.x, o.z) < 1.3); }
/** Which sixteenths of the circle round the horse are open: ground to ride on, and nobody standing there. */
function ways(us: Units, m: Person, all: Person[]): boolean[] {
  const n = us.sim.nav, here = n.node(m.x, m.z, us.feet(m)), near = all.filter(o => far(o, m) < CHARGE.close && Math.abs(us.feet(o) - us.feet(m)) < 1.4);
  return Array.from({ length: 16 }, (_, k) => { const x = Math.sin(k * Math.PI / 8), z = Math.cos(k * Math.PI / 8), c = n.node(m.x + x * 2.5, m.z + z * 2.5, us.feet(m)); if (here >= 0 && (c < 0 || !n.clear(here, c, m.size))) return false; return !near.some(o => { const dx = o.x - m.x, dz = o.z - m.z, s = dx * x + dz * z; return s > 0 && Math.abs(dx * z - dz * x) < o.r + .45; }); });
}
/** The middle of the widest gap in the ring round them, or null while there is none a horse gets through. */
function gap(us: Units, m: Person, all: Person[]): number | null {
  const open = ways(us, m, all); if (open.every(Boolean)) return m.yaw; let most = 0, at = 0; for (let k = 0; k < 16; k++) if (open[k] && !open[(k + 15) % 16]) { let l = 0; while (open[(k + l) % 16]) l++; if (l > most) { most = l; at = k + (l - 1) / 2; } } return most >= CHARGE.gap ? at * Math.PI / 8 : null;
}
/** Where to start the next run from: a straight clear way to somebody, with others behind him, away from pikes, traps and the other knights. */
function runUp(us: Units, u: Person, m: Person, all: Person[]): { x: number; z: number; on: Person } | null {
  const S = us.sim, n = S.nav, comp = us.war.at(m), mates = us.list.filter(o => o !== u && o.type === u.type && able(o) && o.mem.rx != null); let best = -1e9, out: { x: number; z: number; on: Person } | null = null;
  for (const o of quarries(us, u, all).sort((a, b) => far(a, m) - far(b, m)).slice(0, 5)) {
    const c = n.node(o.x, o.z, us.feet(o)); if (c < 0 || shy(us, o)) continue; const shared = mates.filter(k => k.mem.foe === o.id).length;
    for (let k = 0; k < 16; k++) { const dx = Math.sin(k * Math.PI / 8), dz = Math.cos(k * Math.PI / 8); for (const r of CHARGE.runs) {
      const x = o.x + dx * r, z = o.z + dz * r, from = n.node(x, z, us.feet(o)); if (from < 0 || n.blocked[m.size][from] || us.war.comp[from] !== comp || !n.clear(from, c, m.size)) continue;
      if (mates.some(q => Math.hypot(+q.mem.rx! - x, +q.mem.rz! - z) < 2.4) || all.some(q => Math.hypot(q.x - x, q.z - z) < 3.5)) continue; let row = 0, fear = 0;
      for (const q of all) { const s = (o.x - q.x) * dx + (o.z - q.z) * dz; if (s > -1 && s < 5 && Math.abs((q.x - o.x) * dz - (q.z - o.z) * dx) < 1.2) row++; } for (let s = 0; s < r; s += .8) { const d = n.cell(o.x + dx * s, o.z + dz * s); if (d >= 0) fear = Math.max(fear, n.homeDanger[d]); }
      const pikes = pointed(us, m.side, o.x + dx * 2, o.z + dz * 2, us.feet(o)), s = Math.min(row, 4) * 1.5 + r * .35 - Math.hypot(x - m.x, z - m.z) * .3 - far(o, m) * .15 - shared * 2 - pikes * 4 - Math.min(fear, 20) * .3 + +(isBow(o.type) || !!o.engine) * 2; if (s > best) { best = s; out = { x, z, on: o }; } break;
    } }
  }
  return out;
}
/** Nothing between here and there, and no trap known of: a horse can go straight at it rather than from cell to cell. */
function open(us: Units, m: Person, x: number, z: number) { const n = us.sim.nav, a = n.node(m.x, m.z, us.feet(m)), b = n.node(x, z, us.feet(m)); if (a < 0 || b < 0 || !n.clear(a, b, m.size)) return false; for (let k = 0; k <= 1; k += .1) { const c = n.cell(m.x + (x - m.x) * k, m.z + (z - m.z) * k); if (c >= 0 && n.homeDanger[c] > 3) return false; } return true; }
/** Whoever the horse runs into is thrown; somebody in a saddle only takes the blow. */
const rams = (us: Units, u: Person, m: Person, o: Person, harm: number, why: string) => o.mem.ride ? us.hurt(o, harm, u.id, why, 'cut') : bowl(us, u, m, o, harm, why);
/** Rides at them, on through them, clear of them, and round for the next run. Whoever is hemmed in fights where they stand until there is a gap to ride out through. */
function charge(us: Units, u: Person, m: Person) {
  const S = us.sim, t = S.tick, w = u.mem, Y = S.s.yard; w.born ??= t; m.mem.out = 0; if (m.side === 'home') m.seat = null; const all = enemies(us, u), comp = us.war.at(m), rest = us.list.filter(o => o !== m && isMount(o.type) && o.side === m.side && able(o));
  // whoever can be got at before anyone who cannot, and not all at the same one
  const taken = (o: Person) => far(o, u) + 2 * us.list.filter(k => k !== u && k.type === u.type && able(k) && k.mem.foe === o.id).length + (S.nav.cell(m.x, m.z) >= 0 && S.nav.cell(o.x, o.z) >= 0 && us.war.ground(o.x, o.z, us.feet(o)) !== comp ? 60 : 0), prey = quarries(us, u, all);
  // somebody at the bell cannot wait for a run-up: the three nearest go for him where he stands, and stay on him
  const thief = prey.filter(o => shy(us, o) && taken(o) < 60).sort((a, b) => far(a, m) - far(b, m))[0], saves = thief && us.list.filter(k => k !== u && k.type === u.type && able(k) && far(k, thief) < far(u, thief)).length < 3, held = w.leg === 'charge' && w.on ? prey.find(o => o.id === w.on) : undefined /* once they are on their way they do not change their mind */, near = saves ? thief : held ?? prey.map(o => [o, taken(o)] as const).sort((a, b) => a[1] - b[1])[0]?.[0]; w.foe = near?.id ?? null;
  if (!near) { w.quiet ??= t; w.leg = w.leg ? 'clear' : null; w.rx = null; if (+w.sz! > Y.z1 && !w.in) { const z = Math.min(S.s.entry.z0 - 3, Y.z1 - 4); if (m.z < z + 1 || t - Number(w.born) > 14 * HZ) w.in = 1; send(us, m, m.x, z, .8, 'Riding in'); us.note(u, 'sally', 'Riding in'); m.slow = GALLOP * .7; }
    else if (w.called && t - Number(w.quiet) > RELIEF.stays && t > us.lastArrival) { send(us, m, +w.sx!, Math.min(+w.sz!, Y.z1 - .9), .8, 'Riding off'); m.mem.out = +(+w.sz! > Y.z1 && m.z > Y.z1 - 2.4); us.note(u, 'return', 'Riding off'); if (Math.hypot(m.x - +w.sx!, m.z - +w.sz!) < 1.6 || t - Number(w.quiet) > RELIEF.stays * 4) S.later(() => { S.remove(u.b); S.remove(m.b); }); } else { halt(us, m); us.note(u, 'guard', 'Waiting for more'); } u.pose = SEATED.ride; u.yaw += wrap(m.yaw - u.yaw) * .1; return; }
  w.quiet = null; w.in = 1; const d = far(near, m), hs = Math.hypot(m.vx, m.vz), leg = (to: string) => { w.leg = to; w.since = t; w.rx = w.way = null; }; if (!w.leg) { leg('charge'); w.fast = 0; w.on = null; }
  const level = (o: Person) => Math.abs(us.feet((o.mem.ride && us.find(o.mem.ride as string)) || o) - us.feet(m)) < .8;
  if (w.leg === 'charge') {
    // with the lance down, or with the sword once that is gone, in a straight line. Anything that takes the speed out of it spoils it
    if (w.sword) { u.pose = d < 6 ? ANIM.strike : SEATED.ride; u.poseT = clamp(.55 - (d - 1.6) / 9, .06, .54); } else { u.pose = SEATED.lance; u.poseT = clamp(1 - (d - 2) / 7, 0, .99); }
    u.yaw += wrap(m.yaw - u.yaw) * .2; us.note(u, 'sally', 'Charging'); if (d < 9) w.on ??= near.id; const soon = Math.min(1, d / 9), dx = near.x + near.vx * soon - m.x, dz = near.z + near.vz * soon - m.z, by = Math.abs(wrap(Math.atan2(dx, dz) - m.yaw)); send(us, m, m.x + dx * (1 + 1.5 / Math.max(d, .1)), m.z + dz * (1 + 1.5 / Math.max(d, .1)), .3, 'Charging'); m.slow = shy(us, near) ? 1 : GALLOP; if (open(us, m, m.x + dx, m.z + dz)) { m.mem.ax = m.x + dx; m.mem.az = m.z + dz; m.mem.aims = t; }
    if (hs > 2.6) w.fast = 1; const hit = all.filter(o => far(o, m) < 1.75 && level(o) && Math.abs(wrap(Math.atan2(o.x - m.x, o.z - m.z) - m.yaw)) < .8).sort((a, b) => far(a, m) - far(b, m))[0];
    if (hit && hs > 2.4) {
      leg('through'); jar(us, u, DRIVE); w.wheel = t + 50; w.next = t + Math.round(CHARGE.every * weary(us, u).time); /* out of breath, they take longer over the next one */ const fast = clamp((hs - 2.4) / 6, 0, 1), beside = all.filter(o => o !== hit && !o.mem.ride && far(o, hit) < 1 + .8 * fast && level(o)).sort((a, b) => far(a, hit) - far(b, hit)).slice(0, 2);
      const lance = w.sword ? 'gone' : S.rand(t, u.i + 137) < CHARGE.breaks ? 'broke' : 'whole', what = w.sword ? 'rode them down, sword in hand' : lance === 'broke' ? 'drove a lance home, and it broke' : 'drove a lance home'; w.cut = +(lance === 'gone'); w.sword = +(lance !== 'whole');
      S.emit('slam', u.id, `${label(u.id)} ${what}`, us.at(hit), { power: .3 + .4 * fast, other: hit.id, lance }); rams(us, u, m, hit, lance === 'gone' ? CHARGE.sword : CHARGE.lance, lance === 'gone' ? 'Cut down at the gallop' : 'Run down by a lance'); if (hs > 4) for (const o of beside) bowl(us, u, m, o, 1, 'Bowled over by the charge');
      // and on through them, as far as there is ground to ride on
      const n = S.nav, fx = m.vx / hs, fz = m.vz / hs, B = S.s.bell; for (const r of [7, 5, 3]) { const x = m.x + fx * r, z = m.z + fz * r, c = n.cell(x, z); if (c >= 0 && !n.blocked[m.size][c] && [.3, .6, 1].every(k => Math.hypot(m.x + fx * r * k - B[0], m.z + fz * r * k - B[2]) > 3)) { send(us, m, x, z, .6, 'Riding through'); break; } }
    } else if (w.fast && d < 6 && by > 1.3) { leg('clear'); w.next = t + HZ; } // he has got out of the way
    else if ((w.fast && hs < 1) || t - Number(w.since) > (w.next ? CHARGE.patience : 14 * HZ) || (hit && hs <= 2.4)) { leg(d < CHARGE.close + 1 ? 'press' : 'clear'); w.next = t + CHARGE.again; us.note(u, 'fight', 'The charge is broken'); }
    return;
  }
  if (w.leg === 'through') {
    if (t < Number(w.wheel)) { const k = .55 + (t - Number(w.since)) / 62; if (w.cut && k < 1) { u.pose = ANIM.strike; u.poseT = k; } else u.pose = SEATED.ride; m.slow = GALLOP * .8; if (hs > 4) for (const o of all) if (!o.mem.ride && far(o, m) < 1.1 && level(o) && (o.x - m.x) * m.vx + (o.z - m.z) * m.vz > 0) bowl(us, u, m, o, 1, 'Trampled by a warhorse'); return; }
    leg('clear');
  }
  // two horses do not fit in one place: whoever is behind goes round
  const close = () => { const jam = rest.some(o => far(o, m) < 1.9 && far(o, near) < d), k = jam ? (u.i % 2 ? 2.4 : -2.4) / Math.max(d, .1) : 0, gx = near.x + (near.z - m.z) * k, gz = near.z - (near.x - m.x) * k; if (hack(us, u, m)) { if (d < 1.75) halt(us, m); else send(us, m, gx, gz, 1, 'Closing in'); m.slow = .5; return; } u.pose = SEATED.ride; u.yaw += wrap(m.yaw - u.yaw) * .12; us.note(u, 'sally', `Riding at ${us.name(near)}`); send(us, m, gx, gz, 1, 'Closing in'); m.slow = shy(us, near) ? .4 : d < 4 ? .55 : .8; };
  if (saves && w.leg !== 'press') leg('press');
  if (w.leg === 'press') { // hemmed in: they fight, and look for a gap
    if (!saves && t - Number(w.since) > HZ && (t + u.i) % 10 === 0) { const way = gap(us, m, all); if (way !== null && runUp(us, u, m, all)) { leg('clear'); w.way = way; } }
    close(); return;
  }
  // clear of them, to where the next run starts
  if ((t + u.i) % (w.rx == null ? 12 : 45) === 0 || w.rx == null && t - Number(w.since) < 2) { const on = w.rx != null ? us.find(w.on as string) : undefined, at = on && able(on) && Math.hypot(on.x - +w.rx!, on.z - +w.rz!) > 5 && Math.hypot(on.x - +w.rx!, on.z - +w.rz!) < 15 && !all.some(o => Math.hypot(o.x - +w.rx!, o.z - +w.rz!) < 3) ? null : runUp(us, u, m, all); if (at) { w.rx = at.x; w.rz = at.z; w.on = at.on.id; w.ready = 0; } else if (!on || !able(on)) w.rx = null; }
  if (w.rx == null) { close(); return; } // no room for a run anywhere: they go at them as they are
  if (hs < 1 && t - Number(w.since) > HZ / 2 && all.some(o => far(o, m) < CHARGE.close && level(o)) && gap(us, m, all) === null) { leg('press'); return close(); }
  const off = Math.hypot(+w.rx - m.x, +w.rz! - m.z), at = us.find(w.on as string) ?? near; if (off < 1.4) w.ready = 1;
  if (!w.ready) { const out = w.way != null && t - Number(w.since) < .7 * HZ; if (out) send(us, m, m.x + Math.sin(+w.way!) * 3, m.z + Math.cos(+w.way!) * 3, .3, 'Breaking out'); else send(us, m, +w.rx, +w.rz!, .6, 'Riding clear'); if (!hack(us, u, m)) { u.pose = SEATED.ride; u.yaw += wrap(m.yaw - u.yaw) * .14; } us.note(u, 'sally', out ? 'Breaking out' : 'Riding clear for another charge'); m.slow = GALLOP * .75; }
  else { halt(us, m); const by = wrap(Math.atan2(at.x - m.x, at.z - m.z) - m.yaw); m.yaw = wrap(m.yaw + clamp(by, -.045, .045)); if (!hack(us, u, m)) { u.pose = SEATED.ride; u.yaw += wrap(m.yaw - u.yaw) * .14; } us.note(u, 'sally', 'Turning for another charge');
    if (Math.abs(by) < .25 && (t >= Number(w.next ?? 0) - 1.5 * HZ || d < 4.5 && t >= Number(w.next ?? 0) - 5 * HZ)) { leg('charge'); w.fast = 0; w.next ??= t; } else if (d < CHARGE.close) leg('clear'); }
}

// ---- the griffin knight ----
/** Towers nobody can walk up to and nobody is left on, near enough to raiders to matter. */
function lost(us: Units, g: Person): V3 | null {
  const S = us.sim, n = S.nav, raid = enemies(us, g).filter(o => !o.mem.ride); if (!raid.length) return null; let best = 1e9, out: V3 | null = null;
  for (const b of S.bodies) { if (b.gone || b.frame || b.side === 'raid' || (b.kind !== 'board' && b.kind !== 'stone')) continue; const p = S.pos(b), y = p[1] + Math.min(...b.dims) / 2, c = n.cell(p[0], p[2]); if (y < 1.6 || c < 0) continue; const near = Math.min(...raid.map(o => Math.hypot(o.x - p[0], o.z - p[2]))), s = near + Math.hypot(p[0] - g.x, p[2] - g.z) * .2; if (near > 10 || s >= best) continue;
    if (n.tall && us.war.ground(p[0], p[2], y) === us.war.home) continue; if (us.list.some(o => o.side === g.side && o !== g && o.mem.ride !== g.id && able(o) && Math.hypot(o.x - p[0], o.z - p[2]) < 2 && Math.abs(us.feet(o) - y) < .8)) continue; const h = footing(us, g, p[0], p[2], y + 1); if (h === null || Math.abs(h - y) > .3) continue; best = s; out = [p[0], h, p[2]]; }
  return out;
}
export const SLAM: Blow = { r: 2.8, under: 1.1, harm: 2, stun: 3 * HZ, rest: 10 * HZ, speed: 4, more: 3 };
/** Their spear is as long as a pike: how far from the saddle it reaches, how far round it can be pointed, ticks from one thrust to the next at somebody standing
 *  and at somebody on the ground, and what each does. Nobody who lies there can ward it off. */
export const SPEAR = { reach: 3, round: 2, every: 60, low: 66, harm: 1, sure: .95, finish: 3 } as const;
/** How far from their post they go for raiders: unasked, which is a little further than a soldier on foot, on the order to sally, and at the bell once told to fall back.
 *  How far off somebody on the ground is still worth riding to. */
export const HUNT = { post: 8, sally: 40, called: 6, ride: 8 } as const;
/** It comes down among them with its whole weight. */
function slam(us: Units, u: Person, g: Person, at: V3) {
  const hit = flatten(us, u, g, at, SLAM, `Crushed under ${us.name(u)}'s griffin`, `Knocked flat when ${us.name(u)} landed`); if (!hit.length) return;
  us.sim.emit('slam', g.id, `${us.name(u)} landed on ${hit.length === 1 ? us.name(hit[0]) : `${hit.length} of them`}`, at, { power: .6 });
}
const floored = (o: Person) => o.state === 'fallen' || o.state === 'recovering';
/** Everyone the spear is meant for, on their feet or not. */
const marks = (us: Units, u: Person, near: (o: Person) => boolean) => us.list.filter(o => o.side !== u.side && o.hp > 0 && !o.b.gone && o.state !== 'down' && (o.state !== 'retreat' || u.mem.attack === o.id) && !o.mem.hidden && !o.mem.caught && !o.b.animal && !isMount(o.type) && near(o));
/** On the ground the griffin stands on. Whoever lies there has their middle at their feet. */
const level = (us: Units, g: Person, o: Person) => floored(o) ? Math.abs(o.y - .3 - us.feet(g)) < .9 : Math.abs(us.feet((o.mem.ride && us.find(o.mem.ride as string)) || o) - us.feet(g)) < 1.1;
/** One thrust after another at whoever is in reach, first of all at those who are down. */
function spear(us: Units, u: Person, g: Person, all: Person[]): Person | null {
  const S = us.sim, t = S.tick, can = (o: Person) => far(o, g) < SPEAR.reach && level(us, g, o) && Math.abs(wrap(Math.atan2(o.x - g.x, o.z - g.z) - g.yaw)) < SPEAR.round && S.shots.sees(us.eye(u), [o.x, o.y + (floored(o) ? .1 : .3), o.z]);
  const was = u.mem.swung === t - 1 ? all.find(o => o.id === u.mem.foe && can(o)) : undefined, f = was ?? all.filter(can).sort((a, b) => +floored(b) - +floored(a) || far(a, g) - far(b, g))[0]; if (!was && Number(u.mem.swing) + .55 * Number(u.mem.every) > t) u.mem.swung = 0; /* somebody new: from the start */ u.mem.foe = f?.id ?? null; if (!f) return null;
  const low = floored(f); u.face = us.at(f); u.yaw += wrap(Math.atan2(f.x - u.x, f.z - u.z) - u.yaw) * .16; us.note(u, 'fight', low ? `Spearing ${us.name(f)} on the ground` : `Fighting ${us.name(f)} with the spear`);
  us.swing(u, low ? SPEAR.low : SPEAR.every, ANIM.strike, () => {
    if (f.b.gone || f.state === 'down' || far(f, g) > SPEAR.reach + .3) return; const lies = floored(f), dir: V3 = [f.x - u.x, lies ? -1 : 0, f.z - u.z];
    if (S.rand(t, u.i + 71) < (lies ? SPEAR.sure : .62 * us.combat(u).hit)) us.hurt(f, lies ? (f.mass > 112 ? SPEAR.finish - 1 : SPEAR.finish) : SPEAR.harm, u.id, lies ? `Speared on the ground by ${us.name(u)}` : `Struck by ${us.name(u)}’s spear`, 'cut', lies ? 'body' : undefined, dir); if (!lies && f.hp > 0) us.push(f, dir, 1.4, u.id);
  }, f); return f;
}
/** Where to come down among them: on as many as it can, not in the thick of all the others, and not where another griffin is about to. */
function swoop(us: Units, u: Person, g: Person, all: Person[]): boolean {
  const up = all.filter(o => able(o) && !o.mem.ride && o.mass < g.mass), others = us.list.filter(o => o !== u && o.type === u.type && o.side === u.side && able(o) && o.mem.fx != null), n = (o: Person, r: number) => up.filter(k => far(k, o) < r && Math.abs(us.feet(k) - us.feet(o)) < 1.4).length, s = (o: Person) => 2 * n(o, 2.3) - .5 * n(o, 5.5) + +isBow(o.type) - .1 * far(o, g);
  for (const [o] of up.map(o => [o, s(o)] as const).sort((a, b) => b[1] - a[1]).slice(0, 6)) { if (others.some(k => Math.hypot(+k.mem.fx! - o.x, +k.mem.fz! - o.z) < 3)) continue; const at = over(us, g, o); if (!at) continue; [u.mem.fx, u.mem.fy, u.mem.fz] = at; u.mem.hunts = o.id; u.mem.back = 0; return true; } return false;
}
/** The ground they will be on when it gets there, or right beside that. */
function over(us: Units, g: Person, o: Person): V3 | null { const k = Math.min(2.5, far(o, g) / 6 + (g.mem.ride ? .1 : .7)), y = us.feet(o); for (const lead of [k, 0]) for (const [a, b] of [[0, 0], [0, 1.1], [1.1, 0], [-1.1, 0], [0, -1.1]]) { const x = o.x + o.vx * lead + a, z = o.z + o.vz * lead + b, h = lands(us, x, z) ? footing(us, g, x, z, y + 1) : null; if (h !== null && Math.abs(h - y) < 1) return [x, h, z]; } return null; }
/** Somewhere to land a few steps from one too big to land on. */
function near(us: Units, g: Person, o: Person): V3 | null { const y = us.feet(o), a0 = Math.atan2(g.x - o.x, g.z - o.z); for (const r of [3.6, 5]) for (let k = 0; k < 12; k++) { const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 6, x = o.x + Math.sin(a) * r, z = o.z + Math.cos(a) * r, h = lands(us, x, z) ? footing(us, g, x, z, y + 1) : null; if (h !== null && Math.abs(h - y) < 1) return [x, h, z]; } return null; }
/** It stands with them on its right hand, where the spear is clear of its own neck, and comes round to that. */
const flanks = (us: Units, g: Person, f: Person) => { halt(us, g); const by = wrap(Math.atan2(f.x - g.x, f.z - g.z) + .6 - g.yaw); if (Math.abs(by) > .12) g.yaw = wrap(g.yaw + clamp(by, -.03, .03)); };
/** Down among them, then round those who lie there with the spear, and up again when it has its breath back. What it cannot throw down it leaves alone, unless told `heavy`.
 *  True while there is somebody to go for. */
function prowl(us: Units, u: Person, g: Person, near: (o: Person) => boolean, heavy = false): boolean {
  const S = us.sim, t = S.tick, w = u.mem, all = marks(us, u, near), f = spear(us, u, g, all), low = all.filter(o => floored(o) && far(o, g) < HUNT.ride && level(us, g, o)).sort((a, b) => far(a, g) - far(b, g))[0];
  if (f) { w.sated = t; if (far(f, g) > 2.5 && !(low && !floored(f))) { send(us, g, f.x, f.z, 1.6, 'Closing in'); g.slow = .8; return true; } if (floored(f) || !low) { if (low || !(t >= Number(g.mem.rested ?? 0) && t >= Number(w.retry ?? 0) && (t + u.i) % 15 === 0 && swoop(us, u, g, all))) flanks(us, g, f); return true; } }
  if (low) { send(us, g, low.x, low.z, 1.5, 'Closing in'); g.slow = 2.2; if (!f) { u.yaw += wrap(g.yaw - u.yaw) * .14; us.note(u, 'fight', `Riding to spear ${us.name(low)}`); } w.sated = t; return true; }
  const walks = all.filter(o => able(o) && (heavy || o.mass < g.mass) && far(o, g) < HUNT.ride && level(us, g, o)).sort((a, b) => far(a, g) - far(b, g))[0];
  if (t >= Number(w.retry ?? 0) && (!walks || t >= Number(g.mem.rested ?? 0))) { w.retry = t + 30; if (swoop(us, u, g, all)) { w.sated = t; return true; } }
  if (!walks) return false; send(us, g, walks.x, walks.z, 1.6, 'Closing in'); g.slow = 1.6; u.yaw += wrap(g.yaw - u.yaw) * .14; us.note(u, 'fight', `Riding at ${us.name(walks)}`); return true;
}
function griffin(us: Units, u: Person, g: Person) {
  const S = us.sim, t = S.tick, w = u.mem; w.born ??= t; w.sated ??= t; u.pose = SEATED.ride; g.seat = null;
  if (w.order) w.passing = 0;
  if (w.order) { // sent somewhere, from the ground or in the middle of a flight: the nearest place to it with room to land that no other rider is making for
    w.order = 0; const x = +w.ox!, z = +w.oz!; let at: V3 | undefined;
    for (const r of [0, .8, 1.6, 2.4]) for (let k = 0; k < (r ? 12 : 1) && !at; k++) { const px = x + Math.sin(k * Math.PI / 6) * r, pz = z + Math.cos(k * Math.PI / 6) * r, y = footing(us, g, px, pz, +w.oy! + 1); if (y !== null && Math.abs(y - +w.oy!) < 1 && lands(us, px, pz) && !us.list.some(o => o !== u && o.type === u.type && able(o) && o.mem.fx != null && Math.hypot(+o.mem.fx - px, +o.mem.fz! - pz) < 2)) at = [px, y, pz]; }
    if (at) { [w.fx, w.fy, w.fz] = at; w.back = 0; w.hunts = null; w.sent = w.ordered = 1; us.quit(u); } else S.emit('noway', u.id, 'No room for the griffin to land there', [x, +w.oy!, z]);
  }
  if (w.fx !== undefined && w.fx !== null) {
    const prey = w.hunts ? us.find(w.hunts as string) : undefined; if (prey && able(prey) && (t + u.i) % 10 === 0 && far(g, prey) > 2.5) { const at = over(us, g, prey); if (at) [w.fx, w.fy, w.fz] = at; } // they do not wait for it
    u.yaw += wrap(g.yaw - u.yaw) * .2; if (w.hunts) us.note(u, 'fight', prey ? `Coming down on ${us.name(prey)}` : 'Coming down'); else us.note(u, 'return', w.back === 2 ? 'Flying back to the post' : w.back ? 'Turning back, no room to land' : w.ordered ? 'Flying to a new post' : 'Flying to the tower'); const at: V3 = [+w.fx, +w.fy!, +w.fz!]; if ((t + u.i) % 6 === 0) g.mem.stoop = far(g, { x: at[0], z: at[2] }) < 1.2 && beneath(us, g, at, SLAM.r).length ? 1 : 0; const r = down(us, g, at); if (r !== false) g.mem.stoop = 0; if (r) slam(us, u, g, at);
    if (r === null) { if (w.hunts && swoop(us, u, g, marks(us, u, reaches(us, u)))) return; if (w.back) { w.fx = +w.fx + 1; w.fy = S.floor(+w.fx, +w.fz!); } else { if (!w.hunts) S.emit('noway', u.id, `${label(u.id)} found no room to land`, at); w.back = w.hunts ? 2 : 1; w.hunts = null; const [x, y, z] = u.home; [w.fx, w.fy, w.fz] = [x, y, z]; } }
    else if (r) { const hunts = !!w.hunts; if (w.passing) w.passing = 0; else if (!w.back && !hunts) { u.home = at; w.moved = 1; S.emit('moved', u.id, `${label(u.id)} landed ${w.ordered ? 'at a new post' : 'on the tower'}`, at); } w.fx = null; w.back = 0; w.hunts = null; w.retry = t + (hunts ? 1.5 : 6) * HZ; if (u.side === 'raid' && !hunts && !hunting(us, u)) dismount(us, u, g); }
    return;
  }
  if (u.side === 'raid') {
    if (hunting(us, u)) { if (t - Number(w.born) > 60) { const walk = enemies(us, u).some(o => !o.mem.ride); /* riders only when nobody is on foot */ const near = (o: Person) => !walk || !o.mem.ride || far(o, g) < SPEAR.reach; if (prowl(us, u, g, near) || prowl(us, u, g, near, true)) return; } halt(us, g); return; }
    const B = us.objective(u); if (t - Number(w.born) > 60 && t >= Number(w.retry ?? 0)) { w.retry = t + 90; for (const r of [3.4, 4.6, 6]) for (let k = 0; k < 10; k++) { const x = B[0] + Math.sin(k * .628) * r, z = B[2] + Math.cos(k * .628) * r, y = footing(us, g, x, z, 3); if (y !== null && y < .5 && S.nav.cell(x, z) >= 0) { [w.fx, w.fy, w.fz] = [x, y, z]; return; } } } halt(us, g); spear(us, u, g, marks(us, u, () => true)); return;
  }
  const high = us.feet(g) > 1.2 && (!S.nav.tall || us.war.at(g) !== us.war.home), back = called(us, u);
  // told to go for one of them, wherever it is. Shown an engine, it goes for the people who work it
  const mark = t > 100 ? chased(us, u) : null, hands = mark?.engine ? marks(us, u, atWork(us, mark.engine)) : null, own = mark?.person ?? hands?.sort((a, b) => far(a, g) - far(b, g))[0]; if (hands && !own) w.attack = null;
  if (own) {
    if (prowl(us, u, g, hands ? o => hands.includes(o) : o => o === own, true)) return;
    if (t >= Number(w.retry ?? 0) && far(own, g) > 6) { w.retry = t + 30; const at = near(us, g, own); if (at) { [w.fx, w.fy, w.fz] = at; w.back = 0; w.hunts = null; w.passing = 1; return; } }
    halt(us, g); us.note(u, 'fight', `Going after ${us.name(own)}`); return;
  }
  if (high && w.ordered && !back) { halt(us, g); if (!spear(us, u, g, marks(us, u, () => true))) { u.yaw += wrap(g.yaw - u.yaw) * .12; us.note(u, 'guard', 'Holding the tower'); } return; } // told to hold it
  if (t > 100 && prowl(us, u, g, reaches(us, u))) return; u.yaw += wrap(g.yaw - u.yaw) * .12;
  if (!high && !w.ordered && !w.held && !back && t >= Number(w.tower ?? 0) && t > 100) { w.tower = t + 45; const at = lost(us, g); if (at) { [w.fx, w.fy, w.fz] = at; return; } }
  if (t > 100 && !high && prowl(us, u, g, reaches(us, u), true)) return;
  const B = us.objective(u), [hx, hy, hz] = back ? [B[0] + 1.5, us.feet(g), B[2] + 1.5] : u.home, d = Math.hypot(hx - g.x, hz - g.z);
  if (!back && t >= Number(w.retry ?? 0) && (d > 7 || Math.abs(hy - us.feet(g)) > 1)) { w.retry = t + 60; if (footing(us, g, hx, hz, hy + 1) !== null) { [w.fx, w.fy, w.fz] = u.home; w.back = 2; return; } }
  if (high) { halt(us, g); us.note(u, 'guard', 'Holding the tower'); } else if (d > .8) { send(us, g, hx, hz, .5, 'Back to the post'); us.note(u, 'return', 'Going back to their post'); } else { halt(us, g); us.note(u, 'guard', 'Looking for raiders'); }
}
/** The crew of an engine, and whoever else is right beside it. */
const atWork = (us: Units, e: Engine) => { const p = us.sim.pos(e.b); return (o: Person) => e.crew.includes(o.id) || Math.hypot(o.x - p[0], o.z - p[2]) < 4; };
/** Whom a castle's griffin goes for: anybody who comes near its post, whoever it is shown, nearly anybody on the order to sally, and only those at the bell once told to fall back. A raider's goes for everyone. */
function reaches(us: Units, u: Person) { if (u.side === 'raid') return () => true; if (u.mem.attack) { const e = us.sim.engines.find(u.mem.attack as string); return e ? atWork(us, e) : (o: Person) => o.id === u.mem.attack; } const back = called(us, u), [x, , z] = back ? us.objective(u) : u.home, r = back ? HUNT.called : u.mem.held ? SPEAR.reach : us.sim.orders.sally ? HUNT.sally : HUNT.post; return (o: Person) => Math.hypot(o.x - x, o.z - z) < r; }

/** True for a mount, and for anyone in a saddle. */
export function mounted(us: Units, u: Person): boolean {
  if (isMount(u.type)) { mount(us, u); return true; } const m = mountOf(us, u); if (!m) return false; u.pose = 0; u.poseT = 0; if (m.b.gone || !able(m)) return true;
  if (u.type === 'mountedArcher') skirmish(us, u, m); else if (u.type === 'reliefCavalry') { charge(us, u, m); reins(us, m); tire(us, u, 0); /* the others tire as they walk, and nobody in a saddle does */ } else griffin(us, u, m); return true;
}

// ---- calls for help ----
export type Call = 'horn' | 'eagle';
/** Blows the horn or whistles for the two eagles, once for each one there is. A horn that nobody could ride in on is not used up. */
export function call(us: Units, who: Call, paid = false): boolean {
  const S = us.sim, left = paid ? 1 : (S.s.calls?.[who] ?? 0) - us.calls[who], at = S.pos(S.bell); if (left <= 0) return false;
  if (who === 'eagle') { if (us.list.some(o => o.type === 'giantEagle' && able(o))) return false; us.calls.eagle++; const y = S.s.yard, B = S.s.bell; for (const x of [2, -2]) { const u = us.summon('giantEagle', clamp(B[0] + x, y.x0 + 1, y.x1 - 1), 7, y.z0 + .6); u.nerve = Infinity; soar(us, u, [B[0] + x / 2, 7, B[2]]); } S.emit('order', 'bell', 'Two giant eagles answer the call', at, { other: 'eagle' }); return true; }
  if (us.relief) return false;
  // Always from behind the raiders: that end of every yard runs on into flat country, so they are at full gallop when they get here
  const from = lane(us); if (typeof from === 'string') { S.emit('noway', 'bell', from, at); return false; }
  us.calls.horn++; us.relief = { x: from.x, z: S.s.yard.z1 + RELIEF.out, abreast: from.abreast, left: RELIEF.knights }; S.emit('order', 'bell', 'The horn sounds. Relief knights are riding in from behind them', at, { other: 'horn' }); return true;
}
/** Where on the far edge of the yard they can ride in and get at somebody, three abreast or else in single file. The reason if there is no such place. */
function lane(us: Units): { x: number; abreast: 1 | 3 } | string {
  const S = us.sim, n = S.nav, Y = S.s.yard, e = S.s.entry, edge = Y.z1 - .7, raid = us.list.filter(o => o.side === 'raid' && able(o) && !o.mem.ride && !o.mem.hidden);
  const to = raid.length ? raid.reduce((a, o) => a + o.x / raid.length, 0) : (e.x0 + e.x1) / 2, comp = new Int32Array(n.n * LEVELS); n.regions(comp, 1, null);
  const grounds = new Set(raid.map(o => { const c = n.node(o.x, o.z, us.feet(o)); return c < 0 ? 0 : comp[c] || comp[n.nearestFree(c, 1)]; }).filter(Boolean)), beyond = raid.some(o => o.z > edge);
  // engines and wrecks stand beyond the edge too, where there is no grid to go by
  const parked = S.bodies.filter(b => !b.gone && b.kind === 'engine').map(b => ({ p: S.pos(b), r: Math.hypot(b.dims[0], b.dims[2]) / 2 })).filter(o => o.p[2] + o.r > edge);
  const clear = (x: number) => { const c = n.cell(x, edge); return c >= 0 && !n.blocked[1][c] && !parked.some(o => Math.abs(o.p[0] - x) < o.r + .8); };
  let open = false;
  for (const abreast of [3, 1] as const) {
    const side = abreast === 3 ? RELIEF.wide : 0, all: { x: number; off: number }[] = [];
    for (let x = Y.x0 + .75 + side; x <= Y.x1 - .75 - side; x += .5) {
      if (![-side, 0, side].every(d => clear(x + d))) continue; open = true; const c = n.cell(x, edge);
      if (raid.length && !beyond && !grounds.has(comp[c])) continue;
      all.push({ x, off: Math.abs(x - to) + (x < e.x0 || x > e.x1 ? 100 : 0) }); // where the raiders come in there is always a road
    }
    if (all.length) return { x: all.sort((a, b) => a.off - b.off)[0].x, abreast };
  }
  return open ? 'The raiders are where no horse can follow. The relief knights wait for another call' : 'Every way in is blocked. The relief knights cannot ride in';
}
/** All six set off at once from beyond the yard: two ranks of three, or one behind another where the way in is narrow. */
export function ridingIn(us: Units) {
  // one who lost his horse walks back to the edge when it is over, and leaves there like the rest
  const S = us.sim; if (S.tick % 30 === 0 && S.tick > us.lastArrival) for (const u of us.list) if (u.type === 'reliefCavalry' && u.mem.called && u.mem.sx !== undefined && !mountOf(us, u) && able(u) && u.z > S.s.yard.z1 - 1.8 && !enemies(us, u).length) S.later(() => S.remove(u.b));
  const r = us.relief; if (!r || us.list.filter(o => o.side === 'home' && !o.b.gone && o.state !== 'down').length > 150) return;
  for (let k = 0; k < r.left; k++) { const file = r.abreast === 1, x = file ? r.x : r.x + (k % 3 - 1) * RELIEF.wide, z = r.z + (file ? k * 3.4 : (k % 3 === 1 ? 0 : 1.6) + (k > 2 ? 5.5 : 0)), u = us.summon('reliefCavalry', x, 0, z, 180); u.mem.called = 1; u.mem.sx = r.x; u.mem.sz = r.z; u.nerve = Infinity; }
  us.relief = undefined;
}
