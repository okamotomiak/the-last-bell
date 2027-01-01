// The dwarven vanguard: a small, heavy fighter with two axes and a steam engine on his back. He shoots two cables into whatever is far bigger
// than he is, swings round it and comes down on it with his whole weight. That takes limbs off, as a boulder would. When the boiler runs low,
// he keeps out of the way of the big ones and fights the small ones like a guard.
// The same cables take him up to places without stairs. See "Dwarven vanguard" in DESIGN.md.
import { told } from './chase.ts';
import { label, type V3 } from './model.ts';
import { canPull, spendSteam } from './steam.ts';
import { ANIM, HZ } from './tune.ts';
import { clamp, qo, rot, wrap, yawQ } from './math.ts';
import { footing } from './air.ts';
import { LIMBS, lost, type Limb } from './wounds.ts';
import { heart, lies, vast } from './golem.ts';
import { G, approach, highGrip, hookOf, haul, kick, launch, loose, plan, roomy, skid, skids, speed, tied, wind, type Flight } from './flight.ts';
import { land, under, unseen } from './irregulars.ts';
import { travel, travels } from './travel.ts';
import { afterLaunch, lostPerch, refuge, retreatReserve, watch } from './watch.ts';
import { bare, chop, GOES, grabbed, latch, nape, NECK, ROUND, striking, throws, unlatch } from './neck.ts';
import { brawl, clearOf, climbs, GRIP, HOOK, leaves, manned, OVER as RAIL, seize, sideOf, spot } from './boarding.ts';
import { able, type Person, type Units } from './units.ts';
import { claimed, escape, failure, grips, help, recruitTeam } from './takedown.ts';
import { behind, catchBack, roundBack } from './rear.ts';

/** What the recording shows him doing. The codes are free ones that mean something else on other people. */
export const REEL = { aim: ANIM.crank, fly: ANIM.leap, smash: ANIM.sweep, flip: ANIM.vault, alight: ANIM.work, /** the same, still on the cables */ slide: ANIM.wall, /** coming down behind a neck and hooking on */ latch: ANIM.roof, /** one round up there, see ROUND in neck.ts */ cling: ANIM.pull, /** over the rail of a Dornak's platform, see boarding.ts */ rail: ANIM.shield, /** and holding on up there while it rears */ brace: ANIM.cower } as const;
/** Ticks each move takes, those of his clips. Both axes land at `HIT` of the smash. */
export const REELS = { aim: 33, smash: 60, flip: 57, alight: 54, latch: 36, /** ROUND.all in neck.ts, which cannot be asked while these files are still loading each other */ cling: 110, /** OVER in boarding.ts, for the same reason */ rail: 66 } as const;
export const HIT = .55;
/** Metres the cables reach, and how far from his post he goes after something. */
export const CABLE = { reach: 14, near: 1.6, hop: 17, post: 19, back: 7 } as const;
/** What the blow brings: its force in newton seconds (a golem's limb takes 1300 in all, a troll's comes off at 550) and its harm. */
export const WRECK = { force: 760, harm: 3, /** how often it goes for an arm or a leg of something of flesh */ limb: .45 } as const;
/** How often a big one that is looking his way swats him out of the air, and how often one that is not, and what that costs him. */
export const SWAT = { front: .35, else: .12, harm: 2 } as const;
/** How far he keeps from the big ones while the boiler fills. */
const CLEAR = 5.2, WAIT = 10, PASSES = 4.6;
/** The last leap at it starts from no farther than this from where he strikes, and he may hit it this fast. Then the ticks he takes to get over an edge, how fast he goes round its body to the neck and up a wall, in metres a second, and what his legs give him as he kicks himself off. */
const /** the highest breast wall along an edge that he climbs on to, and the ticks it takes him */ BREAST = 1.5, MOUNT = 34, BRINK = .55, LAST = 4.2, HITS = 13, OVER = 34, BOOTS = 14, ROUNDS = 3.2, UP = 3.6, KICK = { up: 2.3, out: 4.2 };

const HUGE: ReadonlySet<string> = new Set(['troll', 'siegeGiant', 'golem', 'dornak', 'zombear', 'wyvern', 'pitLord', 'infernalGolem']);
export const isHuge = (o: { type?: string }) => !!o.type && HUGE.has(o.type);
export const strikeDistance = (us: Units, u: Person, o: Person, from?: V3) =>
  Math.hypot(o.x - (from?.[0] ?? u.x), us.feet(o) + (o.hh + o.r) * 1.96 - (from?.[1] ?? u.y), o.z - (from?.[2] ?? u.z));
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
export const middle = (u: Person) => u.hh + u.r + .02;
const turned = (u: Person) => u.b.rb.setRotation(qo(yawQ(u.yaw)), true);
const begin = (us: Units, u: Person, step: string | null) => { u.mem.step = step; u.mem.from = us.sim.tick; };
export const face = (u: Person, x: number, z: number, most = .2) => { if (Math.hypot(x - u.x, z - u.z) > .05) u.yaw = wrap(u.yaw + clamp(wrap(Math.atan2(x - u.x, z - u.z) - u.yaw), -most, most)); };
/** Holds him where the cables have him. */
export function hang(u: Person, p: V3) {
  const rb = u.b.rb; rb.setTranslation({ x: p[0], y: p[1], z: p[2] }, true); rb.setLinvel({ x: 0, y: 0, z: 0 }, true); rb.setAngvel({ x: 0, y: 0, z: 0 }, true); rb.setRotation(qo(yawQ(u.yaw)), true);
  u.x = p[0]; u.y = p[1]; u.z = p[2]; u.vx = u.vz = 0;
}

/** Which of a golem's limbs they go for: the most cracked, and to begin with an arm, for they come from above. */
const limbOf = (o: Person) => { const worn = (l: Limb) => Number(o.mem[l] ?? 0) + (l.startsWith('arm') ? 1 : 0) + (l.endsWith(o.seed % 2 ? 'L' : 'R') ? .5 : 0); return LIMBS.filter(l => !lost(o.wounds, l)).reduce<Limb | null>((a, b) => a && worn(a) >= worn(b) ? a : b, null); };
/** Where on it the axes go in: that limb, the shoulders of anything else, and the back of whatever lies. */
export function weakness(us: Units, o: Person): V3 {
  if (o.type === 'golem') { const l = lies(o) ? null : limbOf(o); if (!l) return [o.x, heart(o) + .5, o.z]; const [x, y, z] = l.startsWith('arm') ? [1.6, 3.1, -.35] : [1.05, 1.3, -.1], f = rot(yawQ(o.yaw), [l.endsWith('R') ? -x : x, 0, z]); return [o.x + f[0], us.feet(o) + y, o.z + f[2]]; }
  return [o.x, us.feet(o) + (o.hh + o.r) * 2 * (o.type === 'dornak' ? .95 : .78), o.z];
}
/** Where he is himself at that moment: level with it, on the side he comes from. */
function contact(us: Units, u: Person, o: Person, side: V3): V3 {
  const w = weakness(us, o); let x = w[0] - o.x, z = w[2] - o.z; const L = Math.hypot(side[0] - o.x, side[2] - o.z) || 1, k = o.type === 'golem' ? .7 : o.r + .75;
  x = x * .8 + (side[0] - o.x) / L; z = z * .8 + (side[2] - o.z) / L; const n = Math.hypot(x, z) || 1;
  return [w[0] + x / n * k, w[1] - .05, w[2] + z / n * k];
}
/** Where the hooks go in: the top of its shoulders on his side, for a cable pulls only toward them. */
function hold(us: Units, u: Person, o: Person): V3 { if (u.mem.latch === 'deck') return spot(us, o, HOOK, Number(u.mem.side)); const L = far(o, u) || 1, k = o.r * .6 / L; return [o.x + (u.x - o.x) * k, us.feet(o) + (o.hh + o.r) * 2 * .98, o.z + (u.z - o.z) * k]; }
/** Where he goes for the rail of its platform, on the side he comes from, and where he skids to first when that is too far: clear of its flank. */
const rail = (us: Units, u: Person, o: Person): V3 => spot(us, o, GRIP, Number(u.mem.side)), beside = (us: Units, u: Person, o: Person): V3 => spot(us, o, [GRIP[0] + 2.4, 0, GRIP[2]], Number(u.mem.side));
/** Pull up the back, to just below the hooks. He is already on this
 * side of the shoulders before the cables leave the reels. */
function grip(us: Units, u: Person, o: Person): V3 { // below the hooks, or there would be nothing to pull him up
  const p = nape(us, o);
  p[1] = Math.min(p[1], hold(us, u, o)[1] - 1.1);
  return p;
}
const open = (us: Units, ...but: string[]) => (way: V3[]) => way.every((p, k) => !k || us.sim.shots.sees(way[k - 1], p, but));
/** Somebody his cables can take him to at once. */
export function prey(us: Units, u: Person, reach: number = CABLE.reach): Person | null {
  const S = us.sim, home = u.side === 'home', back = home && S.orders.stance === 'back' && !u.mem.sent, B = back ? us.objective(u) : u.home, own = home ? u.mem.attack : null, aimed = home ? told(us, u) : null, first = aimed && us.find(us.find(aimed)?.mem.ride as string)?.id || aimed; /* or whoever carries them */ let best = Infinity, out: Person | null = null;
  for (const o of us.list) {
    if (o.side === u.side || !isHuge(o) || !able(o) || claimed(o) || o.b.animal || o.mem.hidden || o.mem.ride || o.state === 'retreat' || unseen(o, u)) continue;
    const d = far(o, u); if (d > reach || d < CABLE.near + o.r - .4 || o.act?.kind === 'crash') continue;
    if (own && o.id !== own || home && u.mem.held) continue; if (home && !own && Math.hypot(o.x - B[0], o.z - B[2]) > (back ? CABLE.back : CABLE.post)) continue;
    // several of them take the same one, for it is limbs that count
    const s = d - (vast(o) ? 3 : 0) - (o.hp < o.maxHp ? 3 : 0) - (first === o.id ? 40 : 0); if (s >= best || !canPull(us, u, strikeDistance(us, u, o)) || !S.shots.sees(us.eye(u), weakness(us, o)) || !approach(us, u, o, weakness(us, o))) continue; best = s; out = o;
  }
  return out;
}
/** How long he falls from there to there, having kicked himself off. */
const falls = (from: V3, to: V3) => { const h = from[1] - to[1], up = KICK.up; return (up + Math.sqrt(Math.max(0, up * up + 2 * G * h))) / G; };
/** Somewhere to come down after it: clear of its reach, away from the others and rather behind it. */
function clearing(us: Units, u: Person, from: V3, o: Person | undefined): V3 | null {
  let best = Infinity, out: V3 | null = null; const perch = refuge(u), back = u.side === 'home' ? perch ?? u.home : [Number(u.mem.ax), 0, Number(u.mem.az)];
  for (const r of [3.4, 4.4, 2.6]) for (let k = 0; k < 12; k++) {
    const a = k * Math.PI / 6 + u.seed % 7, x = from[0] + Math.sin(a) * r, z = from[2] + Math.cos(a) * r; let s = Math.abs(r - 3.4) * .6 + Math.hypot(x - back[0], z - back[2]) * (perch ? .55 : .16);
    if (o) { const d = Math.hypot(x - o.x, z - o.z); if (d < o.r + 1.5) continue; s += Math.max(0, 4 - d) * 1.5 + (1 + Math.cos(wrap(Math.atan2(x - o.x, z - o.z) - o.yaw))) * 1.1; }
    for (const f of us.list) if (f.side !== u.side && f !== o && able(f) && !f.mem.ride) s += Math.max(0, 3.2 - Math.hypot(f.x - x, f.z - z)) * (isHuge(f) ? 2 : 1);
    if (s >= best) continue; const h = footing(us, u, x, z, from[1] + 1, .45); if (h === null || from[1] - h > 7) continue; const p: V3 = [x, h + middle(u), z]; if (Math.hypot(x - from[0], z - from[2]) > falls(from, p) * KICK.out || !us.sim.shots.sees(from, p)) continue; best = s; out = p;
  }
  return out;
}

/** Off he goes, whoever or whatever did it. */
export function thrown(us: Units, u: Person, o: Person, how: string, fast = 3.6, by = o) {
  const m = u.mem, why = `${how} by ${us.name(by)}`; if (m.step === 'cling') unlatch(us, u, o, 'thrown'); if (m.board) leaves(us, u, us.find(m.board as string), 'thrown'); m.latch = null; begin(us, u, null); m.retryCable = us.sim.tick + HZ; if (m.ride) { land(us, u); m.high = us.feet(u); m.drop = us.sim.tick; }
  us.hurt(u, by === o ? SWAT.harm : SWAT.harm / 2, by.id, why, 'blow', undefined, [u.x - o.x, 0, u.z - o.z]); if (u.hp <= 0) return;
  us.topple(u, why, by.id); u.b.rb.setAngularDamping(3); m.flung = 1; const d = Math.hypot(u.x - o.x, u.z - o.z) || 1; u.b.rb.setLinvel({ x: (u.x - o.x) / d * fast, y: fast / 3, z: (u.z - o.z) / d * fast }, true);
}
/** Whether it swats him before he gets there. */
export function swatted(us: Units, u: Person, o: Person) {
  const facing = Math.cos(wrap(Math.atan2(u.x - o.x, u.z - o.z) - o.yaw)) > .3 && o.mem.job !== 'stagger' && o.mem.job !== 'torn' && o.mem.job !== 'crash';
  return us.sim.rand(us.sim.tick, u.i + 211) < failure(facing ? SWAT.front : SWAT.else, grips(o, u));
}
/** Both axes at once, with all the weight he has gathered. */
function smash(us: Units, u: Person, o: Person) {
  const S = us.sim, m = u.mem, at = weakness(us, o), dir: V3 = [at[0] - u.x, -.8, at[2] - u.z], how = `Smashed by ${label(u.id)}'s axes`;
  if (swatted(us, u, o)) return thrown(us, u, o, 'Swatted out of the air', 3.6);
  S.emit('slam', u.id, `${label(u.id)} smashed into ${us.name(o)}`, at, { power: .42, other: o.id }); m.struck = Number(m.struck ?? 0) + 1;
  const edged = u.equipment === 'vanguard', damage = edged ? 4 : WRECK.harm;
  if (o.type === 'golem') us.batter(o, damage, u.id, how, 'blow', at, dir, WRECK.force * (edged ? 1.35 : 1), `${u.id}/${m.struck}`);
  else { const limb = S.rand(S.tick, u.i + 223); us.hurt(o, damage, u.id, how, 'blow', limb < WRECK.limb ? LIMBS[Math.floor(limb / WRECK.limb * 4)] : undefined, dir, false, WRECK.force); if (o.hp > 0) us.push(o, dir, 2.4, u.id); }
}

/** Clear of the edge he leaves with his heels as well, or he would come down on it again. */
const over = (us: Units, u: Person) => (way: V3[]) => way.every((p, k) => { if (!k || k === way.length - 1) return true; const o = way[k - 1], L = Math.hypot(p[0] - o[0], p[2] - o[2]) || 1, back = u.r + .05; return [0, back].every(r => { const h = us.sim.floor(p[0] - (p[0] - o[0]) / L * r, p[2] - (p[2] - o[2]) / L * r, p[1]); return p[1] - middle(u) > h - .02; }); }) && roomy(us, u)(way);
/** There is no wall to plant his feet against under an open deck. Catch
 * it within arm's reach and slow enough to turn the corner. A low, fast
 * approach could carry him straight through the underside of the boards. */
function catchRim(us: Units, u: Person, a: V3, hook: V3, x: number, z: number) {
  const free = roomy(us, u);
  for (const below of [.15, .48]) {
    const f = plan(a, [x, hook[1] - below, z], hook, { fast: 6, take: [26, 92], fine: true, free });
    if (f && f.end[1] > -1) return f;
  }
  return null;
}
/** Where the cables let him down to from a breast wall: out from its lip, on clear ground. */
function drop(us: Units, u: Person, stand: V3, hook: V3, X: number, Z: number, feet: number): V3 | null {
  for (const out of [1.3, 1.8, 2.4, 1, .75]) { const x = hook[0] + X * out, z = hook[2] + Z * out, y = footing(us, u, x, z, feet + .3, .2, .5); if (y === null || y > feet - .6) continue; const c: V3 = [x, y + middle(u), z]; if (plan(stand, c, hook, { fast: 7, brake: true, free: over(us, u) })) return c; }
  return null;
}
/** A breast wall runs along the edge: he climbs on to it and goes down from its outer lip. He looks a little to either side, for he stands squarely on a merlon or squarely in a gap. */
function parapet(us: Units, u: Person, to: V3): boolean {
  const S = us.sim, m = u.mem, a = us.at(u), feet = us.feet(u), dx = to[0] - a[0], dz = to[2] - a[2], d = Math.hypot(dx, dz), axis: [number, number][] = [[Math.sign(dx), 0], [0, Math.sign(dz)]]; if (Math.abs(dz) > Math.abs(dx)) axis.reverse();
  for (const [X, Z] of [[dx / d, dz / d], ...axis]) if (X * dx + Z * dz > d * .35) for (let i = 0; i < 19; i++) {
    const s = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .1;
    const at = (k: number, w = 0): [number, number] => [a[0] + X * k + Z * (s + w), a[2] + Z * k - X * (s + w)], top = (k: number, w = 0) => under(us, at(k, w)[0], feet + BREAST + .3, at(k, w)[1], BREAST + .8)?.y ?? -9;
    let k = 0; while (k < 4 && Math.abs(top(k + .1) - feet) < .35) k += .1; if (Math.abs(top(k) - feet) > .35) continue;
    const wall = top(k + .15), bare = wall < feet - .6, sill = bare ? feet : wall; if (!bare && (sill < feet + .35 || sill > feet + BREAST)) continue; let lip = bare ? k - .05 : k + .15; while (lip < k + 1.6 && Math.abs(top(lip + .05) - sill) < .1) lip += .05; if (top(lip + .1) > feet - .6) continue;
    if ([-1, 1].some(w => top(lip - .1, w * .15) < sill - .1 || top(lip - .1, w * u.r) > sill + .1)) continue; // something under both boots, and nothing in the way of his shoulders
    const [sx, sz] = at(lip - .1), [lx, lz] = at(lip), stand: V3 = [sx, sill + middle(u), sz], hook: V3 = [lx, sill + .02, lz];
    if (us.list.some(o => o !== u && able(o) && (bare || us.feet(o) > feet + .3) && Math.abs(us.feet(o) - sill) < 1.2 && Math.hypot(o.x - sx, o.z - sz) < u.r + o.r + .15)) continue;
    const c = drop(us, u, stand, hook, X, Z, feet); if (!c || !canPull(us, u, Math.hypot(c[0] - sx, c[1] - stand[1], c[2] - sz))) continue;
    const [bx, bz] = at(Math.max(-.5, k - u.r - .12)), off = Math.hypot(bx - a[0], bz - a[2]); us.go(u, null); m.job = 'own';
    if (off > .15) { if (!roomy(us, u)([a, [bx, a[1], bz]])) continue; m.bx = bx; m.bz = bz; m.most = 2 + off; [m.wx, m.wy, m.wz] = to; begin(us, u, 'brink'); us.note(u, 'return', 'Going to the edge'); return true; }
    [m.ax, m.ay, m.az] = a; [m.ox, m.oy, m.oz] = stand; [m.ex, m.ey, m.ez] = hook; m.wx = X; m.wz = Z; m.ride = 'air'; begin(us, u, 'mount'); us.note(u, 'return', 'Climbing on to the parapet'); return true;
  }
  return false;
}
/** Ways off an edge he already stands on: straight ahead first, then to either side, for right below may be rubble. */
const ASIDE = [0, 1, -1, 2, -2, 3, -3].map(k => k * Math.PI / 8);
/** Up to somewhere the stairs do not go, over to it, or back down. False when no cable gets him there. The hooks go into the edge up there, or into the edge he leaves. */
export function hop(us: Units, u: Person, to: V3): boolean {
  const S = us.sim, a = us.at(u), m = u.mem, firm = footing(us, u, to[0], to[2], to[1] + 1.2, .2, .7), h = firm ?? (us.feet(u) > to[1] + 1 ? to[1] : null) /* on the way down he walks the last of it */, d = Math.hypot(to[0] - a[0], to[2] - a[2]); if (h === null || Math.abs(h - to[1]) > .5 || d < .5) return false;
  const X = (to[0] - a[0]) / d, Z = (to[2] - a[2]) / d, feet = us.feet(u), rise = h - feet, at = (k: number): [number, number] => [a[0] + X * k, a[2] + Z * k]; let hook: V3 | null = null; m.at = null; m.up = 0;
  // A far order below a parapet only needs cable as far as the ground at
  // its foot. The rest of the journey will be planned once he lands.
  if (rise >= -.6 && (d > CABLE.hop || !canPull(us, u, Math.hypot(d, rise)))) return false;
  if (rise > .9) { // the edge on this side of it, the wall below that, and a clear way to its foot
    m.rim = null;
    let k = d; while (k > .2 && Math.abs(S.floor(...at(k - .1), h + .5) - h) < .35) k -= .1; const deck = k, solid = (q: number) => { const [x, z] = at(q); return !S.shots.sees([x, h + .3, z], [x, h - .45, z]); }; while (k > .2 && solid(k - .05)) k -= .05; /* beams and boards stick out past where one can stand, and he must not come up under them */ const [ex, ez] = at(k), [x, z] = at(k - u.r - .12), foot = S.floor(x, z, h - .4) + middle(u); if (k < u.r || !S.shots.sees([x, foot, z], [x, h + .3, z]) || !S.shots.sees([x, h + middle(u), z], [ex + X * .5, h + middle(u), ez + Z * .5])) return false;
    if (d > 2.5 && !S.shots.sees(a, [x, Math.max(foot, a[1]), z])) return false; m.up = 1; [m.ex, m.ey, m.ez] = hook = [ex, h + .05, ez];
    // An open deck has no wall to catch him below the lip. On retreat,
    // try catching the rim in flight before walking through the melee.
    // Looking squarely at a supporting post can make the open space
    // underneath a timber deck look like a continuous wall.
    const planks = refuge(u) && under(us, to[0], h + .4, to[2], .6)?.b?.kind === 'board';
    if (planks || [.35, .6].some(part => { const y = foot + (h - foot) * part; return S.shots.sees([x, y, z], [ex + X * .3, y, ez + Z * .3]); })) {
      const off = Math.hypot(x - a[0], z - a[2]);
      if (off <= .3) hook = [ex - X * (u.r + .08), h + .05, ez - Z * (u.r + .08)];
      else if (refuge(u) && off >= 1.7 && off <= 3.1 && S.shots.sees(a, hook) && catchRim(us, u, a, hook, x, z)) m.rim = 1;
      else {
        const short = refuge(u) && off > 3.1 ? 2 : 0;
        const e: V3 = [x - X * short, a[1], z - Z * short]; if (Math.abs(foot - a[1]) > .3 || !roomy(us, u)([a, e])) return false;
        m.bx = e[0]; m.bz = e[2]; m.most = 2 + off; [m.wx, m.wy, m.wz] = to;
        begin(us, u, 'brink'); m.job = 'own'; us.go(u, null); us.note(u, 'return', 'Going to the foot of it'); return true;
      }
    } [m.fx, m.fz] = [x, z]; { const on = deck - k + clamp(d - deck, .15, .5); [m.ox, m.oy, m.oz] = [ex + X * on, h + middle(u), ez + Z * on]; }
  } else {
    const c: V3 = [to[0], h + middle(u), to[2]], flat: V3 = [to[0], h + .1, to[2]];
    const high = rise >= -.6 ? highGrip(us, a, to[0], to[2], CABLE.reach) : null;
    const free = rise < -.6 ? over(us, u) : roomy(us, u);
    if (firm !== null && high && plan(a, c, high, { fast: 9, free })) hook = high;
    else if (firm !== null && d <= CABLE.hop && plan(a, c, flat, { free })) hook = flat;
    if (hook) [m.gx, m.gy, m.gz] = c;
    else if (rise < -.6) { // over the edge he stands on
      let k = 0; while (k < d && Math.abs(S.floor(...at(k + .1), feet + .3) - feet) < .35) k += .1; const [ex, ez] = at(k); const walks = k > BRINK, e: V3 = walks ? [ex - X * BRINK * .75, a[1], ez - Z * BRINK * .75] : a; if (walks && !roomy(us, u)([a, e])) return mantles(us, u, to) || parapet(us, u, to); // he may have to walk to it first
      look: for (const turn of walks ? [0] : ASIDE) for (const out of [1.3, 1.8, 2.4, 3]) { const C = Math.cos(turn), N = Math.sin(turn), x = ex + (X * C - Z * N) * out, z = ez + (X * N + Z * C) * out, y = footing(us, u, x, z, feet + .3, .2, .5); if (y === null || y > feet - .6) continue; const c: V3 = [x, y + middle(u), z], hold: V3 = [ex, feet + .02, ez]; if (!plan(e, c, hold, { fast: 7, brake: true, free: over(us, u) })) continue; if (walks) { m.bx = e[0]; m.bz = e[2]; m.most = 2 + k; [m.wx, m.wy, m.wz] = to; begin(us, u, 'brink'); m.job = 'own'; us.go(u, null); us.note(u, 'return', 'Going to the edge'); return true; } hook = hold; [m.gx, m.gy, m.gz] = c; m.up = -1; break look; }
    }
  }
  if (!hook) return rise < -.6 && (mantles(us, u, to) || parapet(us, u, to));
  // A descent may end on the first safe patch below the wall, short of the order.
  m.trip = m.up === 1 ? Math.hypot(d, rise) : Math.hypot(+m.gx! - a[0], +m.gy! - a[1], +m.gz! - a[2]);
  if (!canPull(us, u, Number(m.trip))) {
    if (m.hopx == null) return false;
    us.note(u, 'return', 'Building steam for the descent'); return true;
  }
  [m.hx, m.hy, m.hz] = hook; takeAim(us, u, hook, rise > .9 ? 'Hooking the cables up there' : 'Hooking the cables'); return true;
}
/** Battlements too close set to walk out between: both hands on top and up onto them, toward where he is going if he can. The cables take him down from there. */
function mantles(us: Units, u: Person, to: V3): boolean {
  const S = us.sim, a = us.at(u), m = u.mem, feet = us.feet(u), L = Math.hypot(to[0] - a[0], to[2] - a[2]), X = (to[0] - a[0]) / L, Z = (to[2] - a[2]) / L;
  for (let n = 0; n < 16; n++) {
    const turn = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * Math.PI / 8, C = Math.cos(turn), N = Math.sin(turn), U = X * C - Z * N, V = X * N + Z * C, way = (k: number): [number, number] => [a[0] + U * k, a[2] + V * k];
    let k = 0; while (k < L && Math.abs(S.floor(...way(k + .1), feet + .3) - feet) < .35) k += .1; if (k <= BRINK) continue; // at the edge already, or up on them
    const [ex, ez] = way(k), lift = [.3, .5, .7, .9, 1.1].find(h => S.shots.sees([a[0], feet + h, a[2]], [ex + U * .3, feet + h, ez + V * .3])); if (lift === undefined || lift < .5) continue;
    const e: V3 = [ex - U * u.r, a[1] + lift, ez - V * u.r], hold: V3 = [ex, feet + lift, ez];
    if (![1.3, 1.8, 2.4, 3].some(out => { const [x, z] = way(k + out), y = footing(us, u, x, z, feet + .3, .2, .5); return y !== null && y < feet - .6 && !!plan(e, [x, y + middle(u), z], hold, { fast: 7, brake: true, free: over(us, u) }); })) continue;
    [m.ax, m.ay, m.az] = a; [m.ox, m.oy, m.oz] = e; [m.ex, m.ey, m.ez] = hold; face(u, ex, ez, 7); us.go(u, null); begin(us, u, 'edge'); m.job = 'own'; us.note(u, 'return', 'Climbing over the battlements'); return true;
  }
  return false;
}
export function takeAim(us: Units, u: Person, at: V3, why: string) {
  if (u.engine) us.quit(u); us.go(u, null); begin(us, u, 'aim'); u.mem.job = 'own'; u.face = at; us.note(u, 'fight', why);
}
/** Whoever has no order and stands apart from his post, on ground that is not joined to it, swings home. */
function stranded(us: Units, u: Person): V3 | null {
  const m = u.mem; if (u.side !== 'home') return null;
  if (m.hopx != null) {
    // Rappelling off a parapet can put him on the right road, short of the
    // actual destination. Finish the order as a march, even with steam to spare.
    const at = us.war.at(u);
    if (!at || at !== us.war.ground(+m.hopx, +m.hopz!, +m.hopy!)) return [+m.hopx, +m.hopy!, +m.hopz!];
    m.hopx = null; m.march = 1;
  }
  if (Math.hypot(u.x - u.home[0], u.z - u.home[2]) < 1 && Math.abs(us.feet(u) - u.home[1]) < .6) return null; const n = us.sim.nav; if (!n.tall && Math.abs(us.feet(u) - u.home[1]) < .6) return null;
  return us.war.at(u) === us.war.ground(u.home[0], u.home[2], u.home[1]) ? null : u.home;
}
/** A wall stands in the way of one pull: up on to it first, or across to the next one. From there he looks again. */
function viaWall(us: Units, u: Person, to: V3): boolean {
  const feet = us.feet(u), dx = to[0] - u.x, dz = to[2] - u.z, d = Math.hypot(dx, dz), X = dx / d, Z = dz / d;
  for (const s of [0, .7, -.7, 1.4, -1.4, 2.1, -2.1, 2.8, -2.8]) {
    const at = (k: number): [number, number] => [u.x + X * k + Z * s, u.z + Z * k - X * s], top = (k: number) => under(us, at(k)[0], feet + 8, at(k)[1], 16)?.y ?? -9; let gap = feet < .6; if (!gap && Math.abs(top(.1) - feet) > .3) continue; // off to the side of his own wall
    for (let k = .5; k < Math.min(d, CABLE.reach); k += .1) {
      const y = top(k); gap ||= y < feet - .6; if (!gap || y < Math.max(feet - .6, .9) || y > 7) continue; // on the wall he stands on already, or open ground
      let w = 0; while (w < 1.2 && Math.abs(top(k + w + .1) - y) < .2) w += .1; const [x, z] = at(k + w / 2); if (Math.abs(y - to[1]) < .5 && Math.hypot(x - to[0], z - to[2]) < 3) break; // that is where he was sent, not a wall in the way
      const on = under(us, x, y + .3, z, .6); if (!on?.b && !(on && us.sim.fortress?.grappleStone(on.handle))) { k += w; continue; } // the bell house and the hills are no walls
      const low = Math.min(feet + .8, y - .4), [p, q] = [at(Math.max(0, k - .2)), at(k + w + .2)]; if (us.sim.shots.sees([p[0], low, p[1]], [q[0], low, q[1]])) { k += w; continue; } // a roof on posts: he goes under it
      if (y - feet > .6 && !canPull(us, u, Math.hypot(k, y - feet))) { us.note(u, 'return', 'Building steam for the climb'); return true; }
      if (hop(us, u, [x, y, z])) return true; break;
    }
  }
  return false;
}
/** Sent to a place with no way up: he goes there by cable as soon as there is steam. */
export function sendUp(u: Person, x: number, y: number, z: number) { u.mem.hopx = x; u.mem.hopy = y; u.mem.hopz = z; u.mem.tries = 0; u.mem.nx = null; u.home = [x, y, z]; u.mem.moved = u.mem.sent = 1; }

/** Returns true while the cables have him busy. */
export function vanguard(us: Units, u: Person): boolean {
  const S = us.sim, t = S.tick, m = u.mem;
  if (m.step && Number(m.seen) < t - 1) {
    if (m.step === 'brink' || m.step === 'flank') u.seat = null;
    if (m.ride === 'air') land(us, u);
    m.at = m.latch = m.on = null;
    begin(us, u, null); m.retryCable = t + HZ / 2;
  }
  m.seen = t; // knocked down or carried off in the middle of it
  const k = t - Number(m.from ?? t), o = m.at ? us.find(m.at as string) : undefined, there = !!o && able(o) && !o.mem.ride;
  if (help(us, u)) return true;
  if (m.step === 'flank') {
    u.seat = null;
    if (there && !claimed(o) && !unseen(o, u) && bare(us, u, o) && o.state !== 'retreat' &&
        k < 9 * HZ && far(u, o) < CABLE.reach + 2 && canPull(us, u, strikeDistance(us, u, o), retreatReserve(us, u, o))) {
      if (behind(u, o, .65) && far(u, o) <= CABLE.reach && approach(us, u, o, weakness(us, o))) {
        takeAim(us, u, weakness(us, o), 'Taking aim at the back of ' + us.name(o)); return true;
      }
      if (roundBack(us, u, o)) return true;
    }
    m.at = m.latch = null; m.job = ''; begin(us, u, null); m.retryCable = t + HZ / 2;
    return false;
  }
  if (!m.at && (m.step === 'brink' || m.up === 1 && (m.step === 'aim' || m.step === 'bound' || m.step === 'slide' || m.step === 'wall' || m.step === 'edge'))
      && (k % 6 === 0 || k === REELS.aim) && lostPerch(us, u)) {
    if (m.step === 'brink' || m.step === 'aim') m.cancelAim = 1;
    else {
      loose(us, u); S.emit('unhook', u.id, '', us.at(u)); land(us, u);
      m.high = us.feet(u); m.drop = t; begin(us, u, null); m.retryCable = t + HZ / 2;
      return true;
    }
  }
  if (m.cancelAim) {
    m.cancelAim = null;
    if (m.step === 'aim' || m.step === 'brink') {
      if (m.step === 'aim' && k > Math.round(REELS.aim * HIT)) S.emit('unhook', u.id, '', us.at(u));
      u.face = u.seat = null; m.at = m.latch = null; m.job = ''; begin(us, u, null); return false;
    }
  }
  if (m.step === 'aim') {
    m.job = 'own'; us.root(u); if (o && m.latch && !(m.latch === 'deck' ? manned(us, u, o) : bare(us, u, o))) m.latch = null; const at: V3 = o ? hold(us, u, o) : [+m.hx!, +m.hy!, +m.hz!]; u.face = at; u.pose = REEL.aim; u.poseT = Math.min(.99, k / REELS.aim);
    // Its drawn shoulders stoop below the physical hold. Check both while it moves.
    const hit: V3 = o && m.latch !== 'deck' ? [at[0], at[1] - (o.hh + o.r) * .24, at[2]] : at;
    const metres = o ? strikeDistance(us, u, o) : Number(m.trip);
    if (!canPull(us, u, metres, o ? retreatReserve(us, u, o) : 0) || (m.at && (!o || !there || m.latch === 1 && !behind(u, o) ||
        far(o, u) > CABLE.reach + 2 || !approach(us, u, o, hit) || !S.shots.sees(us.at(u), at)))) {
      if (k > Math.round(REELS.aim * HIT)) S.emit('unhook', u.id, '', us.at(u));
      m.at = m.latch = null; m.job = ''; u.face = null; begin(us, u, null); m.retryCable = t + HZ / 2; return false;
    }
    if (k === Math.round(REELS.aim * HIT)) S.emit('cable', u.id, `${label(u.id)} fired his steam cables`, hit, o ? { other: o.id } : {});
    if (k < REELS.aim) return true;
    if (off(us, u, o, at)) {
      if (o) afterLaunch(u);
      if (o && m.latch === 1) catchBack(u, o);
      const action = o ? 'attack' : Number(m.up) > 0 ? 'climb' : Number(m.gy) < u.y - .6 ? 'drop' : 'travel';
      const dive = action === 'drop' && u.y - Number(m.gy) > 3;
      spendSteam(us, u, metres, action, dive ? {
        move: 'bank', side: u.i % 2 ? 1 : -1, linked: false, ticks: Number(m.take), release: Number(m.reel) + Number(m.late),
      } : undefined);
      return true;
    }
    S.emit('unhook', u.id, '', us.at(u));
    m.at = m.latch = null; m.job = ''; u.face = null;
    begin(us, u, null); m.retryCable = t + HZ / 2; return false;
  }
  if (o && (m.step === 'bound' || m.step === 'slide' || m.step === 'fly' && k <= Number(m.take))) {
    const hook = hookOf(u);
    if ((hook && !S.shots.sees(us.at(u), hook)) || (m.latch === 1 && !behind(u, o, .2))) {
      S.emit('unhook', u.id, '', us.at(u));
      if (m.step === 'slide') { slides(us, u); return true; }
      loose(us, u); m.at = m.latch = null; m.up = 0; m.step = 'fly'; // coast down under gravity
      return true;
    }
  }
  if (m.step === 'bound') {
    // Catch the wall on the same line while still airborne, without a second kick.
    if (!o && Number(m.up) > 0 && k >= 8 && tied(u) && Math.hypot(u.x - +m.fx!, u.z - +m.fz!) < .55 && us.feet(u) > S.floor(u.x, u.z, us.feet(u) + .3) + .12) {
      begin(us, u, 'wall'); return true;
    }
    haul(us, u, k, undefined, { keep: true }); m.job = 'own';
    // His first push can be away from the wall. Keep looking at the hold.
    if (!o && Number(m.up) > 0) face(u, +m.ex!, +m.ez!, .16);
    else face(u, u.x + u.vx, u.z + u.vz, .16);
    turned(u); u.pose = REEL.fly; u.poseT = Math.min(.99, k / Number(m.take));
    if (k < 8 || (u.b.rb.linvel().y > .15 || u.y > S.floor(u.x, u.z, us.feet(u) + .3) + middle(u) + .03) && k < Number(m.take) + HZ) return true;
    begin(us, u, 'slide'); S.emit('skid', u.id, `${label(u.id)} came down`, [u.x, us.feet(u), u.z], { power: .1 }); return true;
  }
  if (m.step === 'slide') { // his boots tear up the ground until he can leap at it
    m.job = 'own'; haul(us, u, 1e6, undefined, { keep: true }); u.pose = REEL.slide; u.poseT = Math.min(.5, k / REELS.alight); if (o && !there) { slides(us, u); return true; } if (o) face(u, o.x, o.z, .12); else face(u, +m.ex!, +m.ez!, .12); turned(u); const goes = skid(us, u); if (k >= 6 && (k % 3 === 0 || !goes) && off(us, u, o, null)) return true; if (k < (goes ? 70 : 40)) return true; slides(us, u); return true;
  }
  if (m.step === 'stand') { m.job = 'own'; us.root(u); u.pose = REEL.slide; u.poseT = Math.min(.99, .5 + k / REELS.alight); if (k < REELS.alight / 2) return true; m.job = ''; begin(us, u, null); }
  if (m.step === 'brink') { // on foot to the edge he means to go down from, for up here there may be no routes
    const x = +m.bx! - u.x, z = +m.bz! - u.z, d = Math.hypot(x, z), l = Math.min(1, 1 / (d || 1)); m.job = 'own'; u.pose = 0; u.face = null; if (d > .1 && k < Number(m.most) * HZ) { u.seat = [u.x + x * l, 0, u.z + z * l]; return true; }
    if (speed(u) > .25 && k < (Number(m.most) + 1) * HZ) { u.seat = null; us.root(u); return true; } // to a stand first
    u.seat = null; m.job = ''; begin(us, u, null); if (d < .3 && hop(us, u, [+m.wx!, +m.wy!, +m.wz!]) && (m.step !== 'brink' || (m.more = Number(m.more ?? 0) + 1) < 3)) { if (m.step !== 'brink') m.more = 0; return true; } m.more = 0; if (m.step) begin(us, u, null); m.job = ''; m.shy = t + 20 * HZ; /* then he takes the stairs */ m.retryCable = t + HZ / 2; return false;
  }
  if (m.step === 'hitch' || m.step === 'glide' || m.step === 'scud') return travel(us, u, k);
  if (m.step === 'wall') { // up the face of it, hand over hand on a taut cable
    m.job = 'own'; wind(us, u, UP); face(u, +m.ex!, +m.ez!, .2); turned(u); u.pose = REEL.fly; u.poseT = Math.min(.99, .5 + k % 72 / 150); us.note(u, 'fight', 'Winching himself up'); const left = +m.ey! - u.y; if (Math.hypot(u.x - +m.ex!, u.z - +m.ez!) < u.r + .5 && left < .3) { [m.ax, m.ay, m.az] = us.at(u); loose(us, u); begin(us, u, 'edge'); return true; }
    if (k < 5 * HZ && tied(u)) return true; loose(us, u); begin(us, u, null); m.high = us.feet(u); m.drop = t; land(us, u); m.retryCable = t + HZ / 2; return true;
  }
  if (m.step === 'edge') { // both arms on the edge, and over
    const s = Math.min(1, k / OVER), up = Math.min(1, s / .6), over = clamp((s - .25) / .75, 0, 1), e = (x: number) => x * x * (3 - 2 * x); m.job = 'own'; if (k < BOOTS) { u.pose = REEL.latch; u.poseT = s; } else { u.pose = REEL.alight; u.poseT = (k - BOOTS) / REELS.alight; } /* his boots are on it by then */ hang(u, [+m.ax! + (+m.ox! - +m.ax!) * e(over), +m.ay! + (+m.oy! - +m.ay!) * e(up), +m.az! + (+m.oz! - +m.az!) * e(over)]); if (k >= OVER) { touchdown(us, u); m.from = t - (OVER - BOOTS); u.poseT = (OVER - BOOTS) / REELS.alight; } return true;
  }
  if (m.step === 'mount') { // up on to it, and down again if the way below stays shut
    const back = k > 5 * HZ, n = back ? MOUNT - (k - 5 * HZ) : k, s = clamp(n / MOUNT, 0, 1), e = (x: number) => x * x * (3 - 2 * x), up = e(Math.min(1, s / .6)), out = e(clamp((s - .3) / .7, 0, 1)); m.job = 'own'; face(u, +m.ex!, +m.ez!, .2); u.pose = REEL.latch; u.poseT = Math.min(.99, s);
    hang(u, [+m.ax! + (+m.ox! - +m.ax!) * out, +m.ay! + (+m.oy! - +m.ay!) * up, +m.az! + (+m.oz! - +m.az!) * out]);
    if (!back && k >= MOUNT && (k - MOUNT) % 10 === 0) {
      const a = us.at(u), hook: V3 = [+m.ex!, +m.ey!, +m.ez!], c = drop(us, u, a, hook, +m.wx!, +m.wz!, +m.ay! - middle(u));
      if (c) { land(us, u); m.at = null; m.up = -1; [m.hx, m.hy, m.hz] = hook; [m.gx, m.gy, m.gz] = c; m.trip = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]); takeAim(us, u, hook, 'Hooking the cables'); return true; }
    }
    if (n > 0) return true; land(us, u); begin(us, u, null); m.job = ''; m.retryCable = t + HZ; return false;
  }
  if (m.step === 'fly') {
    const n = Number(m.take), left = n - k, late = m.latch ? REELS.latch : Math.round(REELS.smash * HIT); m.job = 'own';
    if (!o) {
      haul(us, u, k);
      if (Number(m.up) < 0) face(u, 2 * u.x - +m.hx!, 2 * u.z - +m.hz!, .14);
      else face(u, +m.gx!, +m.gz!, .14);
      turned(u); u.pose = REEL.fly;
      // Cable braking can put him on the road before the planned flight ends.
      // Unfold over the last two metres of a dive so his boots land first.
      const landing = Number(m.up) < 0 && u.b.rb.linvel().y < 0 ? .99 - Math.max(0, u.y - +m.gy! - .22) * .13 : 0;
      u.poseT = Math.min(.99, Math.max(k / n, landing));
      if (k > 8 && u.y <= S.floor(u.x, u.z, us.feet(u) + .3) + middle(u) + .03 || k > n + 2 * HZ) touchdown(us, u);
      return true;
    }
    if (k < n) {
      const c = there ? m.latch === 'deck' ? rail(us, u, o) : m.latch ? grip(us, u, o) : contact(us, u, o, [+m.ax!, 0, +m.az!]) : undefined; haul(us, u, k, c, { moves: true, keep: m.latch === 1 }); const w = there ? m.latch ? [o.x, 0, o.z] : weakness(us, o) : [+m.gx!, 0, +m.gz!]; if (c) [m.gx, m.gy, m.gz] = c; face(u, w[0], w[2], .16); turned(u);
      if (left > late) { u.pose = REEL.fly; u.poseT = Math.min(.99, k / Math.max(1, n - late)); us.note(u, 'fight', `Leaping at ${us.name(o)}`); } else { u.pose = m.latch ? REEL.fly : REEL.smash; u.poseT = m.latch ? Math.min(.99, .5 + k / n * .4) : clamp((late - left) / REELS.smash, 0, .99); } return true;
    }
    if (k === n) { // he is there, or he has missed it
      loose(us, u); if (!there || Math.hypot(u.x - +m.gx!, u.y - +m.gy!, u.z - +m.gz!) > 1.3) { m.latch = null; m.at = null; m.up = 0; m.take = 0; return true; }
      if (m.latch === 'deck') { if (swatted(us, u, o)) { thrown(us, u, o, 'Swatted out of the air'); return true; } m.latch = null; seize(us, u, o); begin(us, u, 'rail'); return true; }
      if (m.latch) { if (!bare(us, u, o) || !behind(u, o)) { m.latch = null; clear(us, u, o); return true; } if (swatted(us, u, o)) { thrown(us, u, o, 'Swatted out of the air'); return true; } grabbed(us, u, o); begin(us, u, 'scale'); return true; }
      smash(us, u, o); if (m.step !== 'fly') return true; m.rx = u.x - o.x; m.ry = u.y - o.y; m.rz = u.z - o.z;
    }
    if (there && k < n + 10) { hang(u, [o.x + +m.rx!, o.y + +m.ry!, o.z + +m.rz!]); u.pose = REEL.smash; u.poseT = Math.min(.99, (late + k - n) / REELS.smash); return true; } // his axes hold him
    clear(us, u, there ? o : undefined); return true;
  }
  if (m.step === 'rail') { // both hands on the rail of its platform, and over
    m.job = 'own'; if (!there) { leaves(us, u, o, 'clear'); clear(us, u, undefined); return true; } u.pose = REEL.rail; u.poseT = Math.min(.99, k / RAIL); us.note(u, 'fight', `Climbing on to the back of ${us.name(o)}`);
    const f = climbs(us, u, o, k); if (f) { thrown(us, u, o, 'Kicked off the rail', 3, f); return true; } if (k >= RAIL) { begin(us, u, 'deck'); us.sim.emit('board', u.id, `${label(u.id)} got on to the back of ${us.name(o)}`, us.at(u), { other: o.id }); } return true;
  }
  if (m.step === 'deck') { // among its bowmen
    m.job = 'own'; if (!there) { leaves(us, u, o, 'clear'); clear(us, u, undefined); return true; } const how = brawl(us, u, o); if (how === 'holds') { u.pose = REEL.brace; u.poseT = .5; }
    if (how === 'thrown') thrown(us, u, o, 'Shaken off', 4.2); else if (how === 'done' && k > 20) { leaves(us, u, o, 'done'); clear(us, u, o); } return true;
  }
  if (m.step === 'scale') { // pull the last few inches up the back
    m.job = 'own';
    if (!there || !bare(us, u, o) || !behind(u, o, .45) || k > 2 * HZ) {
      m.on = m.latch = null; clear(us, u, there ? o : undefined); return true;
    }
    const c = NECK[o.type]!, r = Math.hypot(u.x - o.x, u.z - o.z) || 1, a = Math.atan2(u.x - o.x, u.z - o.z), rest = wrap(o.yaw + Math.PI - a), go = clamp(rest, -ROUNDS / HZ / c.back, ROUNDS / HZ / c.back), k2 = r + clamp(c.back - r, -.05, .05), y = nape(us, o)[1]; m.near = Math.abs(rest) < .06 ? Number(m.near ?? 0) + 1 : 0;
    hang(u, [o.x + Math.sin(a + go) * k2, u.y + clamp(y - u.y, -.05, .05), o.z + Math.cos(a + go) * k2]); face(u, o.x, o.z, .2); const left = Math.abs(rest) * c.back / ROUNDS * HZ; if (left < REELS.latch && m.on == null && !striking(us, o) /* it carries its last blow through first */) m.on = t; const p = m.on == null ? 0 : (t - Number(m.on)) / REELS.latch; u.pose = m.on == null ? REEL.fly : REEL.latch; u.poseT = m.on == null ? .5 + k % 60 / 125 : Math.min(.99, p); us.note(u, 'fight', `Climbing up the back of ${us.name(o)}`);
    if (p >= 1 && Math.abs(rest) < .12) { m.on = null; latch(us, u, o); begin(us, u, 'cling'); } return true;
  }
  if (m.step === 'cling') {
    m.job = 'own'; const r = k % ROUND.all; u.pose = REEL.cling; u.poseT = r / ROUND.all; if (!there || lies(o)) { unlatch(us, u, o, 'clear'); clear(us, u, there ? o : undefined); return true; }
    const p = nape(us, o); hang(u, [u.x + (p[0] - u.x) * .4, u.y + (p[1] - u.y) * .4, u.z + (p[2] - u.z) * .4]); u.yaw = wrap(u.yaw + clamp(wrap(o.yaw - u.yaw), -.2, .2)); u.b.rb.setRotation(qo(yawQ(u.yaw)), true); us.note(u, 'fight', `Hacking at the neck of ${us.name(o)}`);
    if (r === ROUND.heave && throws(us, u, o)) { thrown(us, u, o, 'Thrown off', 5.4); escape(us, o, 'heaved'); return true; }
    if ((ROUND.chops as readonly number[]).includes(r) && chop(us, u, o)) { unlatch(us, u, o, 'done'); clear(us, u, undefined); } return true;
  }
  if (m.step === 'flip') { // nothing holds him now: a kick, and down he comes
    const n = Number(m.take); m.job = 'own'; u.pose = REEL.flip; u.poseT = Math.min(.99, k / n); us.note(u, 'fight', 'Jumping clear'); if (o) face(u, o.x, o.z, .1); turned(u);
    if (k > 8 && u.y <= S.floor(u.x, u.z, us.feet(u) + .3) + middle(u) + .03 || k > n + 2 * HZ) touchdown(us, u); return true;
  }
  if (m.step === 'alight') { m.job = 'own'; if (m.ride && !skid(us, u)) { land(us, u); m.job = 'own'; } if (!m.ride) us.root(u); u.pose = REEL.alight; u.poseT = Math.min(.99, k / REELS.alight); if (k < REELS.alight / 2) return true; if (m.ride) land(us, u); begin(us, u, null); m.at = null; m.job = ''; }
  return idle(us, u);
}
/** Whether he goes for its neck this time. */
const goes = (us: Units, u: Person, o: Person) => bare(us, u, o) && (Number(o.mem.neck ?? 0) > 0 || us.sim.rand(us.sim.tick, u.i + 219) < GOES);
/** Kicks himself off, over backwards, to somewhere clear of it. */
function clear(us: Units, u: Person, o: Person | undefined) {
  const m = u.mem, from: V3 = [u.x, u.y, u.z], a: V3 = [+m.ax!, +m.ay!, +m.az!], to = clearing(us, u, from, o) ?? (footing(us, u, a[0], a[2], a[1] + 1, .3, .6) !== null ? a : null); m.latch = null;
  if (!to) { m.retryCable = us.sim.tick + HZ; begin(us, u, null); m.high = us.feet(u); m.drop = us.sim.tick; land(us, u); us.topple(u, 'Found nowhere to come down', null); return; }
  const T = falls(from, to), n = Math.round(T * HZ); m.gx = to[0] + (to[0] - from[0]) * .15; m.gz = to[2] + (to[2] - from[2]) * .15; launch(us, u, { v: [(to[0] - from[0]) / T, KICK.up, (to[2] - from[2]) / T], pull: 0, on: 0, take: n, end: [0, 0, 0] }, null); m.job = 'own'; begin(us, u, 'flip');
}
/** The next leap on his cables, toward somebody or to the foot of a wall: at it, if he is near enough, or low over the ground to get there. `at` is where the hooks have just gone in; without it he hangs on to where they are. */
function off(us: Units, u: Person, o: Person | undefined, at: V3 | null): boolean {
  const m = u.mem, a = us.at(u), free = open(us, u.id, ...(o ? [o.id] : [])), go = (f: Flight, step: string) => { if (at || !tied(u)) launch(us, u, f, at ?? (o ? hold(us, u, o) : [+m.hx!, +m.hy!, +m.hz!]), o?.b); else kick(us, u, f); m.job = 'own'; begin(us, u, step); return true; }, run: V3 = at ? [0, 0, 0] : [u.vx, 0, u.vz], hook = at ?? hookOf(u) ?? (o ? hold(us, u, o) : [+m.hx!, +m.hy!, +m.hz!] as V3);
  if (o) {
    if (m.latch === 'deck') return up(us, u, o, a, at, hook, run, free, go);
    const c = m.latch ? grip(us, u, o) : contact(us, u, o, a), d = Math.hypot(c[0] - a[0], c[2] - a[2]);
    // From above he can dive straight onto a shoulder. A ground-level
    // approach would try to skid to a stop in midair beyond his own deck.
    const dive = at && a[1] > c[1] + .6;
    if (d < (dive ? CABLE.reach : LAST + .4)) {
      const f = plan(a, c, hook, { fast: HITS, run, take: [26, dive ? 92 : 66], fine: true, goes: [o.vx, 0, o.vz],
        free: dive ? way => free(way) && way.every((p, i) => !i || p[1] - middle(u) > us.sim.floor(p[0], p[2], p[1]) - .08) : free });
      if (f) { [m.ax, m.ay, m.az] = a; [m.gx, m.gy, m.gz] = c; return go(f, 'fly'); }
    }
    if (!at && speed(u) > .4) return false;
    const fx = c[0] + o.vx * 1.2 - a[0], fz = c[2] + o.vz * 1.2 - a[2], D = Math.hypot(fx, fz) || 1, X = fx / D, Z = fz / D; /* where it will be by the time he has stopped */ for (const short of [2.8, 2.2, 3.4, 5.5]) { const way = D - short; if (way < (at ? .6 : 2) || way > 9.5) continue; const f = skids(us, u, a, [a[0] + X * way, a[2] + Z * way], hook, 1); if (f) { m.gx = a[0] + X * way; m.gz = a[2] + Z * way; return go(f.f, 'bound'); } } return false;
  }
  if (Number(m.up) > 0) {
    if (at && m.rim) {
      const f = catchRim(us, u, a, hook, +m.fx!, +m.fz!);
      if (!f) return false;
      m.gx = m.fx; m.gz = m.fz;
      return go(f, 'bound');
    }
    const d = Math.hypot(+m.fx! - a[0], +m.fz! - a[2]); if (d < 1.7) return go({ v: [u.vx, 1.6, u.vz], pull: 1, on: 0, take: 9, end: [0, 0, 0] }, 'wall'); if (!at && speed(u) > .4) return false; const X = (+m.fx! - a[0]) / d, Z = (+m.fz! - a[2]) / d;
    // Catch as high on the face as the line will allow. When the top is
    // out of reach, aim partway up it before considering a skid at its foot.
    if (at && d < 9.5) {
      const room = roomy(us, u), rise = +m.ey! - a[1];
      for (const below of [.48, 1.1, rise * .38, rise * .65]) {
        const c: V3 = [+m.fx!, +m.ey! - below, +m.fz!];
        if (c[1] < a[1] + .3) break;
        const f = plan(a, c, hook, { fast: 9, take: [26, 92], fine: true, free: room });
        if (f) { [m.gx, m.gz] = [c[0], c[2]]; return go(f, 'bound'); }
      }
    }
    for (const short of [.8, 1.4, 2.5, 5]) { const way = d - short; if (way < .5 || way > 9.5) continue; const f = skids(us, u, a, [a[0] + X * way, a[2] + Z * way], hook, 1); if (f) { m.gx = a[0] + X * way; m.gz = a[2] + Z * way; return go(f.f, 'bound'); } } return false;
  }
  const c: V3 = [+m.gx!, +m.gy!, +m.gz!], f = plan(a, c, hook, { fast: Number(m.up) < 0 ? 7 : 9, brake: Number(m.up) < 0, free: Number(m.up) < 0 ? over(us, u) : free }); return f ? go(f, 'fly') : false;
}
/** How fast he may come in at a rail that he has to catch hold of: as gently as he can. */
const SOFT = [5, 6.5, 8] as const;
/** The same, up to the rail of a Dornak: from beside it, for from ahead or behind its own body is in the way. Where no such way is to be had he goes for its shoulders with his axes, as he would for anything huge. */
function up(us: Units, u: Person, o: Person, a: V3, at: V3 | null, hook: V3, run: V3, free: (way: V3[]) => boolean, go: (f: Flight, step: string) => boolean): boolean {
  const m = u.mem, c = rail(us, u, o), d = Math.hypot(c[0] - a[0], c[2] - a[2]), along: V3 = [o.vx, 0, o.vz], clears = (way: V3[]) => free(way) && clearOf(us, o, way);
  if (d < LAST + .6) { let f: Flight | null = null; for (const fast of SOFT) f ??= plan(a, c, hook, { fast, run, take: [26, 66], fine: true, goes: along, free: clears }); if (f) { [m.ax, m.ay, m.az] = a; [m.gx, m.gy, m.gz] = c; return go(f, 'fly'); } }
  if (!at && speed(u) > .4) return false; const b = beside(us, u, o), fx = b[0] + o.vx * 1.4 - a[0], fz = b[2] + o.vz * 1.4 - a[2], D = Math.hypot(fx, fz) || 1;
  for (const way of [D, D - .6, D - 1.2, 9.4, 8, 6.5]) { if (way < .6 || way > Math.min(D, 9.5)) continue; const x = a[0] + fx / D * way, z = a[2] + fz / D * way; if (!clearOf(us, o, [a, [(a[0] + x) / 2, a[1], (a[2] + z) / 2], [x, a[1], z], c, c])) continue; const f = skids(us, u, a, [x, z], hook, 1); if (f) { m.gx = x; m.gz = z; return go(f.f, 'bound'); } }
  if (!at) return false; m.latch = null; return off(us, u, o, hold(us, u, o));
}
/** He has come to a stop, and there is no leap from here. */
function slides(us: Units, u: Person) { const m = u.mem; loose(us, u); land(us, u); m.latch = null; m.at = null; m.job = 'own'; begin(us, u, 'stand'); m.retryCable = us.sim.tick + HZ / 2; }
function touchdown(us: Units, u: Person) {
  const m = u.mem; loose(us, u); if (m.step !== 'flip') land(us, u); m.job = 'own'; begin(us, u, 'alight'); u.pose = REEL.alight; u.poseT = 0;
  // An old hold on the wall is behind him now. Keep facing down the road.
  if (m.at == null) u.face = null;
  if (m.hopx != null && Math.abs(us.feet(u) - Number(m.hopy)) < .6 && Math.hypot(u.x - Number(m.hopx), u.z - Number(m.hopz)) < 1.5) { m.hopx = null; us.sim.emit('moved', u.id, `${label(u.id)} swung up to a new post`, us.at(u)); }
}
/** On his feet: the next jump, or out of the way until there is steam for it. */
function idle(us: Units, u: Person): boolean {
  const S = us.sim, t = S.tick, m = u.mem, ready = t >= Number(m.retryCable ?? 0) && canPull(us, u, 1), hunts = u.type === 'vanguard' /* a demolitionist has the same cables, but no axes to jump at anybody with */; if (us.sim.tick < Number(m.stunned ?? 0) || u.cap > 0 || u.engine) return false;
  if (m.nx != null) { // on his way to where the cables reach
    if (m.hopx == null || Math.hypot(u.x - +m.nx, u.z - +m.nz!) < 1 || t > Number(m.nears) || (t - Number(m.nfrom)) > 30 && !u.goal) { m.nx = null; m.job = ''; us.go(u, null); }
    else if (!us.foe(u, 1.6)) { m.job = 'own'; us.note(u, 'return', 'Getting within reach of the cables'); if ((t + u.i) % 6 === 0) { if (!u.goal) us.go(u, { x: +m.nx, z: +m.nz!, r: .4, why: 'Getting within reach' }, {}); if (ready) travels(us, u); } return true; }
  }
  if ((t + u.i) % 6 === 0 || m.job === 'clear') {
    const to = ready ? stranded(us, u) : null;
    const f = ready && hunts && m.hopx == null && (!m.march || m.fight) ? prey(us, u) : null;
    if (f && recruitTeam(us, u, f)) return help(us, u);
    if (watch(us, u, f, ready)) return true;
    if (ready) {
      // one after the other, not both into the same place at once
      if (f && us.list.some(o => o !== u && o.type === 'vanguard' && o.mem.at === f.id && (o.mem.step === 'aim' || o.mem.step === 'fly' && t - Number(o.mem.from) < 20))) return false;
      if (f && canPull(us, u, strikeDistance(us, u, f), retreatReserve(us, u, f))) {
        m.at = f.id; m.side = f.type === 'dornak' ? sideOf(us, u, f) : null;
        m.latch = f.hp > WRECK.harm && manned(us, u, f) ? 'deck' : goes(us, u, f) ? 1 : null;
        if (m.latch === 1 && !behind(u, f, .65)) {
          if (roundBack(us, u, f)) { begin(us, u, 'flank'); return true; }
          // Without a way round, strike a limb without trying to mount.
          m.latch = null;
        }
        takeAim(us, u, weakness(us, f), 'Taking aim at ' + us.name(f)); return true;
      }
      if (to) {
        const d = Math.hypot(u.x - to[0], u.z - to[2]);
        if (us.feet(u) - to[1] <= .6 && d <= CABLE.hop && !canPull(us, u, Math.hypot(d, us.feet(u) - to[1]))) {
          us.note(u, 'return', 'Building steam for the climb'); return true;
        }
        if (hop(us, u, to) || viaWall(us, u, to)) return true; if (m.hopx != null && nearer(us, u, to)) return true; m.retryCable = t + HZ; const queue = us.list.some(o => o !== u && o.side === u.side && o.mem.hopx != null && far(o, u) < 5); /* the others are still in his way */ if (queue) us.note(u, 'return', 'Waiting for a turn at the edge'); if (m.hopx != null && (m.tries = Number(m.tries ?? 0) + (queue ? .25 : 1)) > 4) { m.hopx = null; u.home = [u.x, us.feet(u), u.z]; S.emit('noway', u.id, 'The cables do not reach there', to); } }
      else if (!refuge(u) && travels(us, u)) return true;
    }
    const leaving = us.list.some(o => passing(o) && far(o, u) < PASSES); // on its way home it walks over whoever is in the way
    const short = hunts && !canPull(us, u, WAIT + 1);
    if ((leaving || short || !(ready && hunts)) && !us.perched(u) && u.side === 'home') {
      const big = us.list.filter(o => o.side !== u.side && isHuge(o) && able(o) && !o.mem.ride && (o.state !== 'retreat' || passing(o)) && (passing(o) || !hunts || !ready || !canPull(us, u, strikeDistance(us, u, o))) && far(o, u) < (passing(o) ? PASSES : WAIT) && Math.abs(us.feet(o) - us.feet(u)) < 2).sort((a, b) => far(a, u) - far(b, u))[0];
      if (big && !us.foe(u, 1.35, o => !isHuge(o))) {
        const near = far(big, u) < CLEAR; if (near && (m.job !== 'clear' || t >= Number(m.pick ?? 0))) { const at = away(us, u, big); if (!at) return false; m.pick = t + 40; us.go(u, { x: at[0], z: at[1], r: .4, why: 'Getting clear' }, {}); }
        if (!near && (u.goal ? Math.hypot(u.goal.x - u.x, u.goal.z - u.z) < .5 : m.job !== 'clear')) { us.go(u, null); us.root(u, 7); }
        m.job = 'clear'; u.face = u.goal ? null : us.at(big); us.note(u, 'fight', `Keeping clear of ${us.name(big)}${hunts ? ' until there is steam' : ''}`); return true;
      }
      if (m.job === 'clear') { m.job = ''; us.go(u, null); }
    }
  }
  return m.job === 'clear' && !(ready && hunts);
}
const passing = (o: Person) => o.type === 'dornak' && o.state === 'retreat' && able(o);
/** Too far off for the cables: to a place on this side of it from where they reach, if he can walk there. */
function nearer(us: Units, u: Person, to: V3): boolean {
  const n = us.sim.nav, m = u.mem, mine = us.war.at(u), way = Math.atan2(u.x - to[0], u.z - to[2]), d = Math.hypot(u.x - to[0], u.z - to[2]); if (d < CABLE.hop - 5) return false; let best = Infinity;
  for (let k = -4; k <= 4; k++) for (const r of [6, 8, 10]) { const a = way + k * Math.PI / 8, x = to[0] + Math.sin(a) * r, z = to[2] + Math.cos(a) * r, c = n.node(x, z, us.feet(u)); if (c < 0 || n.blocked[u.size][c] || us.war.comp[c] !== mine) continue; const s = Math.hypot(x - u.x, z - u.z) + Math.abs(k); if (s < best) { best = s; m.nx = x; m.nz = z; } }
  if (best === Infinity) return false; m.nears = us.sim.tick + 40 * HZ; m.nfrom = us.sim.tick; m.job = 'own'; us.go(u, { x: +m.nx!, z: +m.nz!, r: .4, why: 'Getting within reach' }, {}); return true;
}
function away(us: Units, u: Person, o: Person): [number, number] | null {
  const n = us.sim.nav, mine = us.war.at(u); let best = Infinity, out: [number, number] | null = null;
  for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, x = o.x + Math.sin(a) * (CLEAR + 1.6), z = o.z + Math.cos(a) * (CLEAR + 1.6), c = n.cell(x, z); if (c < 0 || n.blocked[u.size][c] || us.war.comp[c] !== mine) continue;
    let s = Math.hypot(x - u.x, z - u.z) + Math.hypot(x - u.home[0], z - u.home[2]) * .3; for (const f of us.list) if (f.side !== u.side && f !== o && able(f)) s += Math.max(0, 4 - Math.hypot(f.x - x, f.z - z)); if (s < best) { best = s; out = [x, z]; } }
  return out;
}
