// The dwarven vanguard: a small, heavy fighter with two axes and a steam engine on his back. He shoots two cables into whatever is far bigger
// than he is, swings round it and comes down on it with his whole weight. That takes limbs off, as a boulder would. Then the boiler is empty and
// he has to live on his own two feet until it is full again, so he keeps out of the way of the big ones and fights the small ones like a guard.
// The same cables take him up to places without stairs. See "Dwarven vanguard" in DESIGN.md.
import { label, type V3 } from './model.ts';
import { ANIM, HZ } from './tune.ts';
import { clamp, qo, rot, wrap, yawQ } from './math.ts';
import { footing } from './air.ts';
import { LIMBS, lost, type Limb } from './wounds.ts';
import { heart, lies, vast } from './golem.ts';
import { land, lift, unseen } from './irregulars.ts';
import { bare, chop, GOES, latch, nape, NECK, ROUND, throws, unlatch } from './neck.ts';
import { able, type Person, type Units } from './units.ts';

/** What the recording shows him doing. The codes are free ones that mean something else on other people. */
export const REEL = { aim: ANIM.crank, fly: ANIM.leap, smash: ANIM.sweep, flip: ANIM.vault, alight: ANIM.work, /** coming down behind a neck and hooking on */ latch: ANIM.roof, /** one round up there, see ROUND in neck.ts */ cling: ANIM.pull } as const;
/** Ticks each move takes, those of his clips. Both axes land at `HIT` of the smash. */
export const REELS = { aim: 33, smash: 60, flip: 57, alight: 54, latch: 36, /** ROUND.all in neck.ts, which cannot be asked while these files are still loading each other */ cling: 110 } as const;
export const HIT = .55;
/** Metres the cables reach, and how far from his post he goes after something. */
export const CABLE = { reach: 14, near: 1.6, hop: 17, post: 19, back: 7 } as const;
/** What the blow brings: its force in newton seconds (a golem's limb takes 1300 in all, a troll's comes off at 550) and its harm. */
export const WRECK = { force: 760, harm: 3, /** how often it goes for an arm or a leg of something of flesh */ limb: .45 } as const;
/** Seconds the boiler takes to fill: after an attack, and after a jump to somewhere. */
export const BOILER = { full: 6, hop: 3.5 } as const;
/** How often a big one that is looking his way swats him out of the air, and how often one that is not, and what that costs him. */
export const SWAT = { front: .35, else: .12, harm: 2 } as const;
/** How far he keeps from the big ones while the boiler fills. */
const CLEAR = 5.2, WAIT = 10, SPEED = 11.5;

const HUGE: ReadonlySet<string> = new Set(['troll', 'siegeGiant', 'golem', 'dornak', 'zombear', 'wyvern']);
export const isHuge = (o: { type?: string }) => !!o.type && HUGE.has(o.type);
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
export const middle = (u: Person) => u.hh + u.r + .02;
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
/** Where he is himself at that moment: a little above it, on the side he comes from. */
function contact(us: Units, u: Person, o: Person, side: V3): V3 {
  const w = weakness(us, o); let x = w[0] - o.x, z = w[2] - o.z; const L = Math.hypot(side[0] - o.x, side[2] - o.z) || 1, k = o.type === 'golem' ? .7 : o.r + .75;
  x = x * .8 + (side[0] - o.x) / L; z = z * .8 + (side[2] - o.z) / L; const n = Math.hypot(x, z) || 1;
  return [w[0] + x / n * k, w[1] + .45, w[2] + z / n * k];
}
/** Up and out to one side, round, and down from above. */
export function arc(a: V3, c: V3, bulge: number, high: number, k: number): V3 {
  const dx = c[0] - a[0], dz = c[2] - a[2], d = Math.hypot(dx, dz) || 1, sx = dz / d * bulge, sz = -dx / d * bulge, top = Math.max(a[1], c[1]) + high, i = 1 - k;
  const p: V3 = [a[0] + dx * .2 + sx, a[1] + (top - a[1]) * .9, a[2] + dz * .2 + sz], q: V3 = [a[0] + dx * .82 + sx * 1.1, top + high * .5, a[2] + dz * .82 + sz * 1.1];
  return [0, 1, 2].map(n => i * i * i * a[n] + 3 * i * i * k * p[n] + 3 * i * k * k * q[n] + k * k * k * c[n]) as V3;
}
/** Whether nothing solid is in the way of it. */
function open(us: Units, a: V3, c: V3, bulge: number, high: number) {
  let was = a; for (let i = 1; i <= 7; i++) { const p = arc(a, c, bulge, high, i / 7); if (!us.sim.shots.sees(was, p)) return false; was = p; } return true;
}
/** A way there: which side he swings out to and how high, or null. `turn` is the side that comes round behind it. */
export function route(us: Units, a: V3, c: V3, turn: number): [number, number] | null {
  const d = Math.hypot(c[0] - a[0], c[2] - a[2]), wide = clamp(d * .3, .4, 3.2);
  for (const [b, h] of [[wide * turn, 1.2], [-wide * turn, 1.2], [wide * turn * .4, 2.2], [-wide * turn * .4, 2.2], [0, 3.2]]) if (open(us, a, c, b, h)) return [b, h];
  return null;
}
/** Somebody his cables can take him to at once. */
function prey(us: Units, u: Person): Person | null {
  const S = us.sim, home = u.side === 'home', back = home && S.orders.stance === 'back' && !u.mem.sent, B = back ? us.objective(u) : u.home, told = home ? S.orders.target : null; let best = Infinity, out: Person | null = null;
  for (const o of us.list) {
    if (o.side === u.side || !isHuge(o) || !able(o) || o.b.animal || o.mem.hidden || o.mem.ride || o.state === 'retreat' || unseen(o, u)) continue;
    const d = far(o, u); if (d > CABLE.reach || d < CABLE.near + o.r - .4) continue;
    if (home && Math.hypot(o.x - B[0], o.z - B[2]) > (back ? CABLE.back : CABLE.post)) continue;
    // several of them take the same one, for it is limbs that count
    const s = d - (vast(o) ? 3 : 0) - (o.hp < o.maxHp ? 3 : 0) - (told === o.id ? 40 : 0); if (s >= best || !S.shots.sees(us.eye(u), weakness(us, o))) continue; best = s; out = o;
  }
  return out;
}
/** Somewhere to come down after it: clear of its reach, away from the others and rather behind it. */
function clearing(us: Units, u: Person, from: V3, o: Person | undefined): V3 | null {
  let best = Infinity, out: V3 | null = null; const back = u.side === 'home' ? u.home : [Number(u.mem.ax), 0, Number(u.mem.az)];
  for (const r of [3.4, 4.4, 2.6]) for (let k = 0; k < 12; k++) {
    const a = k * Math.PI / 6 + u.seed % 7, x = from[0] + Math.sin(a) * r, z = from[2] + Math.cos(a) * r; let s = Math.abs(r - 3.4) * .6 + Math.hypot(x - back[0], z - back[2]) * .16;
    if (o) { const d = Math.hypot(x - o.x, z - o.z); if (d < o.r + 1.5) continue; s += Math.max(0, 4 - d) * 1.5 + (1 + Math.cos(wrap(Math.atan2(x - o.x, z - o.z) - o.yaw))) * 1.1; }
    for (const f of us.list) if (f.side !== u.side && f !== o && able(f) && !f.mem.ride) s += Math.max(0, 3.2 - Math.hypot(f.x - x, f.z - z)) * (isHuge(f) ? 2 : 1);
    if (s >= best) continue; const h = footing(us, u, x, z, from[1] + 1, .45); if (h === null || from[1] - h > 7) continue; const p: V3 = [x, h + middle(u), z]; if (!us.sim.shots.sees(from, p)) continue; best = s; out = p;
  }
  return out;
}

/** Off he goes, whoever or whatever did it. */
export function thrown(us: Units, u: Person, o: Person, how: string, fast = 3.6) {
  const m = u.mem, why = `${how} by ${us.name(o)}`; if (m.step === 'cling') unlatch(us, u, o, 'thrown'); m.latch = null; begin(us, u, null); m.steam = us.sim.tick + BOILER.full * HZ; if (m.ride) { land(us, u); m.high = us.feet(u); m.drop = us.sim.tick; }
  us.hurt(u, SWAT.harm, o.id, why, 'blow', undefined, [u.x - o.x, 0, u.z - o.z]); if (u.hp <= 0) return;
  us.topple(u, why, o.id); u.b.rb.setAngularDamping(3); m.flung = 1; const d = Math.hypot(u.x - o.x, u.z - o.z) || 1; u.b.rb.setLinvel({ x: (u.x - o.x) / d * fast, y: fast / 3, z: (u.z - o.z) / d * fast }, true);
}
/** Whether it swats him before he gets there. */
export function swatted(us: Units, u: Person, o: Person) {
  const facing = Math.cos(wrap(Math.atan2(u.x - o.x, u.z - o.z) - o.yaw)) > .3 && o.mem.job !== 'stagger' && o.mem.job !== 'torn' && o.mem.job !== 'crash';
  return us.sim.rand(us.sim.tick, u.i + 211) < (facing ? SWAT.front : SWAT.else);
}
/** Both axes at once, with all the weight he has gathered. */
function smash(us: Units, u: Person, o: Person) {
  const S = us.sim, m = u.mem, at = weakness(us, o), dir: V3 = [at[0] - u.x, -.8, at[2] - u.z], how = `Smashed by ${label(u.id)}'s axes`;
  if (swatted(us, u, o)) return thrown(us, u, o, 'Swatted out of the air', 3.6);
  S.emit('slam', u.id, `${label(u.id)} smashed into ${us.name(o)}`, at, { power: .42, other: o.id }); m.struck = Number(m.struck ?? 0) + 1;
  if (o.type === 'golem') us.batter(o, WRECK.harm, u.id, how, 'blow', at, dir, WRECK.force, `${u.id}/${m.struck}`);
  else { const limb = S.rand(S.tick, u.i + 223); us.hurt(o, WRECK.harm, u.id, how, 'blow', limb < WRECK.limb ? LIMBS[Math.floor(limb / WRECK.limb * 4)] : undefined, dir, false, WRECK.force); if (o.hp > 0) us.push(o, dir, 2.4, u.id); }
}

/** Up to somewhere the stairs do not go, or back down. False when no cable gets him there. */
export function hop(us: Units, u: Person, to: V3): boolean {
  const a = us.at(u), h = footing(us, u, to[0], to[2], to[1] + 1.2, .2, .7), d = Math.hypot(to[0] - a[0], to[2] - a[2]); if (h === null || Math.abs(h - to[1]) > .5 || d > CABLE.hop || d < .5) return false;
  const c: V3 = [to[0], h + middle(u), to[2]]; for (const high of [1, 2.2, 3.6]) if (open(us, a, c, 0, high)) { const m = u.mem; m.at = null; m.gx = c[0]; m.gy = c[1]; m.gz = c[2]; m.bulge = 0; m.high = high; aim(us, u, [c[0], c[1] + .4, c[2]], 'Hooking the cables up there'); return true; }
  return false;
}
function aim(us: Units, u: Person, at: V3, why: string) {
  if (u.engine) us.quit(u); us.go(u, null); begin(us, u, 'aim'); u.mem.job = 'own'; u.face = at; us.note(u, 'fight', why);
}
/** Whoever has no order and stands apart from his post, on ground that is not joined to it, swings home. */
function stranded(us: Units, u: Person): V3 | null {
  const m = u.mem; if (u.side !== 'home') return null; if (m.hopx != null) return [Number(m.hopx), Number(m.hopy), Number(m.hopz)];
  if (Math.hypot(u.x - u.home[0], u.z - u.home[2]) < 1 && Math.abs(us.feet(u) - u.home[1]) < .6) return null; const n = us.sim.nav; if (!n.tall && Math.abs(us.feet(u) - u.home[1]) < .6) return null;
  return us.war.at(u) === us.war.ground(u.home[0], u.home[2], u.home[1]) ? null : u.home;
}
/** Sent to a place with no way up: he goes there by cable as soon as there is steam. */
export function sendUp(u: Person, x: number, y: number, z: number) { u.mem.hopx = x; u.mem.hopy = y; u.mem.hopz = z; u.mem.tries = 0; u.home = [x, y, z]; u.mem.moved = u.mem.sent = 1; }

/** Returns true while the cables have him busy. */
export function vanguard(us: Units, u: Person): boolean {
  const S = us.sim, t = S.tick, m = u.mem;
  if (m.step && Number(m.seen) < t - 1) { begin(us, u, null); m.steam = Math.max(Number(m.steam ?? 0), t + 2 * HZ); } m.seen = t; // knocked down or carried off in the middle of it
  const k = t - Number(m.from ?? t), o = m.at ? us.find(m.at as string) : undefined, there = !!o && able(o) && !o.mem.ride;
  if (m.step === 'aim') {
    m.job = 'own'; us.root(u); const at: V3 = o ? weakness(us, o) : [+m.gx!, +m.gy!, +m.gz!]; u.face = at; u.pose = REEL.aim; u.poseT = Math.min(.99, k / REELS.aim); if (k === Math.round(REELS.aim * HIT)) S.emit('cable', u.id, `${label(u.id)} fired his steam cables`, at, o ? { other: o.id } : {}); if (k < REELS.aim) return true;
    const a = us.at(u); if (o) { if (!there || far(o, u) > CABLE.reach + 2) { begin(us, u, null); m.steam = t + 1.5 * HZ; return false; } m.latch = goes(us, u, o) ? 1 : null; let c = m.latch ? nape(us, o) : contact(us, u, o, a); const turn = Math.sin(wrap(Math.atan2(a[0] - o.x, a[2] - o.z) - o.yaw)) > 0 ? -1 : 1, first = route(us, a, c, turn); let way = first; if (!way && m.latch) { m.latch = null; c = contact(us, u, o, a); way = route(us, a, c, turn); } if (!way) { begin(us, u, null); m.steam = t + 2 * HZ; return false; } [m.gx, m.gy, m.gz] = c; [m.bulge, m.high] = way; }
    [m.ax, m.ay, m.az] = a; const c: V3 = [+m.gx!, +m.gy!, +m.gz!], long = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]) + Math.abs(+m.bulge!) + Number(m.high); m.take = Math.round(clamp(long / SPEED, .85, 1.7) * HZ);
    lift(u); u.path = []; m.job = 'own'; begin(us, u, 'fly'); us.note(u, 'fight', o ? `Swinging at ${us.name(o)}` : 'Swinging up on the cables'); return true;
  }
  if (m.step === 'fly') {
    const n = Number(m.take), a: V3 = [+m.ax!, +m.ay!, +m.az!]; if (there && k < n) { const c = m.latch ? nape(us, o!) : contact(us, u, o!, a); m.gx = +m.gx! + (c[0] - +m.gx!) * .18; m.gy = +m.gy! + (c[1] - +m.gy!) * .18; m.gz = +m.gz! + (c[2] - +m.gz!) * .18; }
    const c: V3 = [+m.gx!, +m.gy!, +m.gz!], s = Math.min(1, k / n), left = n - k, late = m.latch ? REELS.latch : Math.round(REELS.smash * HIT); m.job = 'own';
    if (k <= n) hang(u, arc(a, c, +m.bulge!, +m.high!, o ? .5 * s + .5 * s * s : s * (1.5 - .5 * s)));
    const w: V3 = !there ? c : m.latch ? [o!.x, c[1], o!.z] : weakness(us, o!), ahead = arc(a, c, +m.bulge!, +m.high!, Math.min(1, s + .15)); if (s < .55) face(u, ahead[0], ahead[2], .14); else face(u, w[0], w[2], .16); u.b.rb.setRotation(qo(yawQ(u.yaw)), true);
    if (!o) { u.pose = REEL.fly; u.poseT = Math.min(.99, s); if (k >= n) touchdown(us, u); return true; }
    if (left > late) { u.pose = REEL.fly; u.poseT = Math.min(.99, k / (n - late)); us.note(u, 'fight', `Swinging at ${us.name(o)}`); }
    else { u.pose = m.latch ? REEL.latch : REEL.smash; u.poseT = clamp((late - left) / (m.latch ? REELS.latch : REELS.smash), 0, .99); }
    if (k >= n && m.latch) { if (there && bare(us, u, o)) { if (swatted(us, u, o)) { thrown(us, u, o, 'Swatted out of the air'); return true; } latch(us, u, o); begin(us, u, 'cling'); } else { m.latch = null; clear(us, u, there ? o : undefined); } return true; }
    if (k === n && there) { smash(us, u, o); if (m.step !== 'fly') return true; }
    if (k < n + 10) return true;
    clear(us, u, there ? o : undefined); return true;
  }
  if (m.step === 'cling') {
    m.job = 'own'; const r = k % ROUND.all; u.pose = REEL.cling; u.poseT = r / ROUND.all; if (!there || lies(o)) { unlatch(us, u, o, 'clear'); clear(us, u, there ? o : undefined); return true; }
    const p = nape(us, o); hang(u, [u.x + (p[0] - u.x) * .4, u.y + (p[1] - u.y) * .4, u.z + (p[2] - u.z) * .4]); u.yaw = wrap(u.yaw + clamp(wrap(o.yaw - u.yaw), -.2, .2)); u.b.rb.setRotation(qo(yawQ(u.yaw)), true); us.note(u, 'fight', `Hacking at the neck of ${us.name(o)}`);
    if (r === ROUND.heave && throws(us, u, o)) { thrown(us, u, o, 'Thrown off', 5.4); return true; }
    if ((ROUND.chops as readonly number[]).includes(r) && chop(us, u, o)) { unlatch(us, u, o, 'done'); clear(us, u, undefined); } return true;
  }
  if (m.step === 'flip') {
    const T = REELS.flip / HZ, s = Math.min(1, k / REELS.flip), g = 11, dy = +m.gy! - +m.ay!, e = s * T; m.job = 'own'; u.pose = REEL.flip; u.poseT = Math.min(.99, s); us.note(u, 'fight', 'Swinging clear');
    if (o) face(u, o.x, o.z, .1); hang(u, [+m.ax! + (+m.gx! - +m.ax!) * s, +m.ay! + (dy / T + g * T / 2) * e - g * e * e / 2, +m.az! + (+m.gz! - +m.az!) * s]);
    if (k >= REELS.flip) touchdown(us, u); return true;
  }
  if (m.step === 'alight') { m.job = 'own'; us.root(u); u.pose = REEL.alight; u.poseT = Math.min(.99, k / REELS.alight); if (k < REELS.alight) return true; begin(us, u, null); m.at = null; m.job = ''; }
  return idle(us, u);
}
/** Whether he goes for its neck this time. */
const goes = (us: Units, u: Person, o: Person) => bare(us, u, o) && (Number(o.mem.neck ?? 0) > 0 || us.sim.rand(us.sim.tick, u.i + 219) < GOES);
/** Kicks himself off, over backwards, to somewhere clear of it. */
function clear(us: Units, u: Person, o: Person | undefined) {
  const m = u.mem, from: V3 = [u.x, u.y, u.z], a: V3 = [+m.ax!, +m.ay!, +m.az!], to = clearing(us, u, from, o) ?? (footing(us, u, a[0], a[2], a[1] + 1, .3, .6) !== null ? a : null); m.latch = null;
  if (!to) { m.steam = us.sim.tick + BOILER.full * HZ; begin(us, u, null); m.high = us.feet(u); m.drop = us.sim.tick; land(us, u); us.topple(u, 'Found nowhere to come down', null); return; }
  [m.ax, m.ay, m.az] = from; [m.gx, m.gy, m.gz] = to; begin(us, u, 'flip');
}
function touchdown(us: Units, u: Person) {
  const m = u.mem, by = !m.at; land(us, u); m.job = 'own'; begin(us, u, 'alight'); u.pose = REEL.alight; u.poseT = 0; m.steam = us.sim.tick + (by ? BOILER.hop : BOILER.full) * HZ;
  if (m.hopx != null && Math.hypot(u.x - Number(m.hopx), u.z - Number(m.hopz)) < 1.5) { m.hopx = null; us.sim.emit('moved', u.id, `${label(u.id)} swung up to a new post`, us.at(u)); }
}
/** On his feet: the next jump, or out of the way until there is steam for it. */
function idle(us: Units, u: Person): boolean {
  const S = us.sim, t = S.tick, m = u.mem, ready = t >= Number(m.steam ?? 0), hunts = u.type === 'vanguard' /* a demolitionist has the same cables, but no axes to jump at anybody with */; if (us.sim.tick < Number(m.stunned ?? 0) || u.cap > 0 || u.engine) return false;
  if ((t + u.i) % 6 === 0 || m.job === 'clear') {
    if (ready) {
      const to = stranded(us, u), f = m.hopx != null || !hunts ? null : prey(us, u);
      // one after the other, not both into the same place at once
      if (f && us.list.some(o => o !== u && o.type === 'vanguard' && o.mem.at === f.id && (o.mem.step === 'aim' || o.mem.step === 'fly' && t - Number(o.mem.from) < 20))) return false;
      if (f) { m.at = f.id; aim(us, u, weakness(us, f), `Taking aim at ${us.name(f)}`); return true; }
      if (to) { if (hop(us, u, to)) return true; m.steam = t + HZ; if (m.hopx != null && (m.tries = Number(m.tries ?? 0) + 1) > 4) { m.hopx = null; u.home = [u.x, us.feet(u), u.z]; S.emit('noway', u.id, 'The cables do not reach there', to); } }
    }
    if (!(ready && hunts) && !us.perched(u) && u.side === 'home') {
      const big = us.list.filter(o => o.side !== u.side && isHuge(o) && able(o) && !o.mem.ride && o.state !== 'retreat' && far(o, u) < WAIT && Math.abs(us.feet(o) - us.feet(u)) < 2).sort((a, b) => far(a, u) - far(b, u))[0];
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
function away(us: Units, u: Person, o: Person): [number, number] | null {
  const n = us.sim.nav, mine = us.war.at(u); let best = Infinity, out: [number, number] | null = null;
  for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, x = o.x + Math.sin(a) * (CLEAR + 1.6), z = o.z + Math.cos(a) * (CLEAR + 1.6), c = n.cell(x, z); if (c < 0 || n.blocked[u.size][c] || us.war.comp[c] !== mine) continue;
    let s = Math.hypot(x - u.x, z - u.z) + Math.hypot(x - u.home[0], z - u.home[2]) * .3; for (const f of us.list) if (f.side !== u.side && f !== o && able(f)) s += Math.max(0, 4 - Math.hypot(f.x - x, f.z - z)); if (s < best) { best = s; out = [x, z]; } }
  return out;
}
