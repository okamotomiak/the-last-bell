// The Dornak: a slow, scaled grazer that carries three bowmen on its back, breaks the way open with its brow and tusks, and lets them down inside.
// It is no fighter by nature. With nobody left on its back it calms and walks home. What it is doing travels in the ordinary pose channel.
import { guardApproach } from './duty.ts';
import { MOAT, label, type V3 } from './model.ts';
import type { Harm, Part } from './wounds.ts';
import type { Body } from './sim.ts';
import type { Person, Units } from './units.ts';
import { CELL, COLOSSUS } from './nav.ts';
import { ANIM, HZ } from './tune.ts';
import { add, arr, clamp, hash, len, mul, qo, rot, sub, v, wrap, yawQ } from './math.ts';
import { breakable, knock, partAt, smash, standing } from './golem.ts';
import { chopTime, nearest, sight } from './raiders.ts';
import { aimError } from './ranges.ts';
import { boarder, bucks, defends, leaves, wantsOff } from './boarding.ts';

export type Deed = 'ram' | /** a sweep of the tusks at whoever stands in its face */ 'toss' | /** the tail, at whoever comes up behind it */ 'tail' | /** up on its hind legs and down with both forefeet, on a crowd */ 'stomp' | /** hurt */ 'bellow' | /** its last rider is gone */ 'settle' | 'kneel' | 'rise';
/** Length of each deed in ticks. The drawn movement stretches to fit. */
export const DEED: Record<Deed, number> = { ram: 138, toss: 84, tail: 90, stomp: 108, bellow: 96, settle: 108, kneel: 84, rise: 84 };
/** The part of a ram, a toss, a swipe or a stomp at which it lands, the same as any other blow. */
export const LANDS = .55;
/** A Dornak never climbs, shoots or works, so those codes are free for what it does do. */
export const DORNAK_POSE: Record<Deed, number> & { stroll: number; charge: number } = { ram: ANIM.sweep, toss: ANIM.pull, tail: ANIM.crank, stomp: ANIM.water, bellow: ANIM.work, settle: ANIM.cower, kneel: ANIM.carry, rise: ANIM.repair, stroll: ANIM.shield, charge: ANIM.leap };
/** Ticks from its death to its forelegs giving way, to its side meeting the ground, and to the end of the carcass. */
export const BUCKLES = 34, FALLS = 118, LIES = 40 * HZ;
/** The drawn animal's own middle lies this far behind the body it walks with, which stands under its shoulders. */
export const BEHIND = 1;
/** Floor of the platform above the ground, how much of that it gives up kneeling, and where the three stand: left and forward of the body it walks with. */
export const DECK = 2.478, KNEELS = .62, POSTS: readonly (readonly [number, number])[] = [[.4, .02], [-.4, .02], [0, -.92]];
/** Ticks one of them takes over the rail and down its side, and from one to the next. */
export const DOWN = 100, NEXT = 42;
/** The most it turns in one tick, walking and charging, and how much that can change from one tick to the next. It is long and heavy: a half turn takes it five seconds. */
export const TURN = .011, WHEEL = .018, HEAVE = .0006;
/** From its middle to its brow, and how near a thing must be to ram it. */
export const BROW = 2.45, REACH = 2.75;
/** Nothing small gets through the scales. Where they end, an arrow or a sword does about half its work. Weight and fire count in full. */
const HIDE: Record<Harm, number> = { arrow: .5, bolt: .5, cut: .35, spike: .5, burn: 1, blow: 1 };
export const hide = (amount: number, how: Harm) => amount > 2 ? amount : amount * HIDE[how];
const CHARGE = 1.5;
/** Why it leaves when it has been beaten, and not when it has done what it came for. */
export const ALONE = 'Nobody left on its back';

// ---- its body ----
/** Lines so thick through points so far to its left, up, and forward of the middle of the body it walks with, read off the model. The right side mirrors the left. */
const FLESH: { part: Part; r: number; at: [V3, V3] }[] = [
  { part: 'body', r: .72, at: [[0, 1.6, -1.5], [0, 1.68, .45]] }, { part: 'head', r: .4, at: [[0, 1.66, 1.05], [0, 1.45, 1.95]] },
  { part: 'armL', r: .28, at: [[.75, 1.5, .4], [.86, .35, .85]] }, { part: 'armR', r: .28, at: [[-.75, 1.5, .4], [-.86, .35, .85]] },
  { part: 'legL', r: .27, at: [[.52, 1.4, -1.4], [.57, .35, -1.75]] }, { part: 'legR', r: .27, at: [[-.52, 1.4, -1.4], [-.57, .35, -1.75]] },
];
/** Half extents and middle of the platform's planked sides, from the frame under the floor to the rail. */
const BOX: [V3, V3] = [[.8, .38, 1], [0, 2.56, -.41]];
export function* flesh(): Generator<[Part, V3, V3, number]> { for (const f of FLESH) yield [f.part, f.at[0], f.at[1], f.r]; }
/** Gives it the shape it is drawn with, for arrows alone. It walks with one narrow capsule like everyone else. */
function shape(us: Units, u: Person) {
  const S = us.sim, y0 = -u.hh - u.r, put = (d: ReturnType<typeof S.R.ColliderDesc.capsule>) => S['byCol'].set(S.w.createCollider(d.setMass(0).setCollisionGroups(0), u.b.rb).handle, u.b);
  for (const { at: [a, b], r } of FLESH) { const m = mul(add(a, b), .5), d = sub(b, a), L = len(d), h = Math.hypot(d[0], d[2]); put(S.R.ColliderDesc.capsule(L / 2, r).setTranslation(m[0], m[1] + y0, m[2]).setRotation(qo(tilt(d, L, h)))); }
  put(S.R.ColliderDesc.cuboid(...BOX[0]).setTranslation(BOX[1][0], BOX[1][1] + y0, BOX[1][2]));
}
/** The turn that lays an upright capsule along d. */
const tilt = (d: V3, L: number, h: number): [number, number, number, number] => { const a = Math.acos(clamp(d[1] / L, -1, 1)) / 2, k = h ? Math.sin(a) / h : 0; return [d[2] * k, 0, -d[0] * k, Math.cos(a)]; };
/** Scales cover its brow, its shoulders and its spine, and planks its platform. Throat, belly and legs are bare. */
export function scaled(us: Units, u: Person, at: V3) {
  const q = rot(yawQ(-u.yaw), [at[0] - u.x, at[1] - us.feet(u), at[2] - u.z]);
  return q[2] > 1.1 ? q[1] > 1.62 : q[1] > 1.5;
}
/** An arrow or a crossbow bolt has met it at this place. */
export function pricked(us: Units, u: Person, at: V3, amount: number, by: string, how: string, kind: Harm, dir: V3) {
  if (scaled(us, u, at)) { u.mem.glanced = Number(u.mem.glanced ?? 0) + 1; return; }
  us.hurt(u, amount, by, how, kind, partAt(us, u, at), dir);
}

// ---- those on its back ----
export const aboard = (us: Units, u: { id: string }) => us.list.filter(o => o.mem.ride === u.id);
/** It comes with its crew, or with as many as a save says were left. */
export function harness(us: Units, u: Person, crew = POSTS.length) {
  u.nerve = Infinity; shape(us, u);
  for (let i = 0; i < Math.min(crew, POSTS.length); i++) {
    const o = us.rider(u); o.mem.ride = u.id; o.mem.post = i; o.yaw = u.yaw;
    o.b.col.setCollisionGroups(0); o.b.rb.setGravityScale(0, true);
  }
  carry(us, u);
  if (u.side === 'home') us.note(u, 'guard', 'Watching the approach with three bowmen');
  else us.note(u, 'seek', 'Carrying bowmen to the wall');
}
const ease = (k: number) => { const c = clamp(k, 0, 1); return c * c * (3 - 2 * c); };
/** How far down it has knelt, from 0 to 1. */
const bent = (u: Person, t: number) => u.deed?.kind === 'kneel' ? ease((t - u.deed.start) / DEED.kneel) : u.deed?.kind === 'rise' ? 1 - ease((t - u.deed.start) / DEED.rise) : 0;
/** The way down for one of them, `u` of it: how far out to his side, how high his feet are, and how far he has turned from looking ahead to looking at the scales.
 *  To the rail, over it one leg at a time, down at arm's length with both hands on it, and a short drop. The view and the gallery use the same. */
export function descent(u: number, x: number, side: number, high: number): [number, number, number] {
  const near = ease(u / .16), over = ease((u - .16) / .3), low = ease((u - .46) / .34), fall = clamp((u - .8) / .15, 0, 1) ** 2, hang = Math.min(HANG, high);
  return [x + (side * .54 - x) * near + side * (.38 * over + .4 * low + .2 * fall), high + (hang - high) * low - hang * fall, ease((u - .1) / .4)];
}
/** How far out from its middle that ends. */
const OUT = 1.52;
/** How high his feet still are when his arms are straight and he lets go. */
const HANG = .4;
/** How far the platform has gone down with it, kneeling or dying. */
const sinks = (u: Person, t: number) => u.state === 'down' ? .9 * ease((t - u.since) / BUCKLES) : KNEELS * bent(u, t);
/** A place on it, so far to its left, up from the ground and forward. `board` measures from the floor of the platform instead. */
export function onDeck(us: Units, u: Person, at: V3, board = false): V3 { const p = us.at(u); return add([p[0], us.feet(u) + (board ? DECK - sinks(u, us.sim.tick) : 0), p[2]], rot(yawQ(u.yaw), at)); }
/** What it meets while it wades: all but the edge of the bank (BANK in moat.ts). */
const WADER = 0x0040ffff, DRY = 0x0001ffff, /** from its forelegs to its hind legs */ SPAN = 2.4;
/** Runs every tick. Deep water comes up to its shoulders and leaves the platform dry. It goes down one bank and up the other forelegs first, tipped (`mem.tilt`) as far as the hind legs stand higher or lower. */
function wade(us: Units, u: Person) {
  const S = us.sim, m = u.mem, n = S.nav; if (!S.s.moats?.length && !m.wade) return;
  const s = Math.sin(u.yaw), c = Math.cos(u.yaw), feet = us.feet(u), l = u.b.rb.linvel();
  /** How deep it stands at a pair of legs so far forward. */
  const legs = (at: number) => { let deep = 0; for (let k = -2; k <= 2; k++) { const f = at + k * .4, a = n.cell(u.x + s * f, u.z + c * f); if (a >= 0) deep -= Math.min(0, n.height[a]); } return MOAT.depth * ease(deep / 5 / MOAT.depth); };
  const fore = legs(.3), hind = legs(.3 - SPAN), tilt = Number(m.tilt ?? 0);
  if (!fore && !hind && feet > -.04 && Math.abs(tilt) < .02) { if (m.wade) { m.wade = m.tilt = 0; u.b.col.setCollisionGroups(DRY); } return; }
  if (!m.wade) { m.wade = 1; u.b.col.setCollisionGroups(WADER); m.splash = 0; }
  if (S.tick >= Number(m.splash) && feet < MOAT.water && Math.hypot(u.vx, u.vz) > .2) { S.emit('splash', u.id, `${label(u.id)} is wading ${m.splash ? 'on' : 'across'}`, us.at(u), { power: m.splash ? .5 : 1 }); m.splash = S.tick + 50; }
  m.tilt = tilt + (clamp(Math.atan2(fore - hind, SPAN), -.5, .5) - tilt) * .1;
  u.b.rb.setLinvel({ x: l.x, y: clamp((.02 - fore - feet) * 5, -2, 2) + S.T.gravity / HZ, z: l.z }, true);
}
/** Stands its riders where the platform now is. They have no weight of their own up there, so nothing can shake or slide them. */
function carry(us: Units, u: Person) {
  const S = us.sim, t = S.tick, p = us.at(u), feet = us.feet(u), turn = yawQ(u.yaw), sunk = sinks(u, t);
  for (const o of aboard(us, u)) {
    const [x, z] = POSTS[Number(o.mem.post)], off = o.mem.off ? (t - Number(o.mem.off)) / DOWN : 0; let q: V3 = [x, DECK - sunk, z];
    if (off) {
      const side = Number(o.mem.side), lx = Number(o.mem.landX), g = Number(o.mem.landY), lz = Number(o.mem.landZ), [out, up, round] = descent(off, x, side, q[1] - g), k = ease((off - .46) / .49);
      q = [out + (lx - side * OUT) * k, g + up, z + (lz - z) * k]; o.yaw = wrap(u.yaw - side * Math.PI / 2 * round);
    }
    const w = add([p[0], feet, p[2]], rot(turn, q)), y = w[1] + o.hh + o.r + .02;
    o.b.rb.setTranslation({ x: w[0], y, z: w[2] }, true); o.b.rb.setLinvel(u.b.rb.linvel(), true); o.b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true); o.b.rb.setRotation(qo(yawQ(o.yaw)), true);
    o.x = w[0]; o.y = y; o.z = w[2]; o.vx = u.vx; o.vz = u.vz; o.air = 0;
    if (off >= 1) { alight(o); u.mem.landed = 1; us.note(o, 'seek', 'Off its back, into the fight'); }
  }
}
/** Back on their own feet, with weight again. */
function alight(o: Person) {
  o.mem.ride = o.mem.off = null; o.mem.job = undefined; o.pose = 0; o.b.rb.setGravityScale(1, true); o.b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); o.b.col.setCollisionGroups(0x0001ffff); o.path = []; o.goal = null; o.plannedAt = -1; o.next = 0; o.mem.chose = undefined;
}
/** Something has knocked them off, dead or alive: out over the nearer rail, clear of its flank. */
export function unseat(us: Units, o: Person) {
  const u = us.find((o.mem.board ?? o.mem.ride) as string), away = Number(o.mem.away ?? 0); alight(o); o.mem.away = null; if (o.mem.board) leaves(us, o, u, 'thrown'); if (!u) return; if (away) o.mem.falls = us.feet(o); // struck off by a boarder, who does not let them down gently
  const side = away || Math.sign((o.x - u.x) * Math.cos(u.yaw) - (o.z - u.z) * Math.sin(u.yaw)) || (o.seed % 2 ? 1 : -1), k = 2.6;
  // head over heels outward, but not rolling half across the yard
  o.b.rb.setAngularDamping(1.6); o.b.rb.setAngvel({ x: -Math.sin(u.yaw) * side * 3.6, y: 0, z: -Math.cos(u.yaw) * side * 3.6 }, true);
  o.b.rb.setLinvel({ x: Math.cos(u.yaw) * side * k + u.vx, y: 1.6, z: -Math.sin(u.yaw) * side * k + u.vz }, true);
}
/** What a bowman does up there: picks his mark as he would on the ground, and crouches while the beast strikes. */
export function ride(us: Units, o: Person) {
  const S = us.sim, u = us.find(o.mem.ride as string), t = S.tick; o.pose = 0; o.poseT = 0;
  if (!u || u.b.gone) { if (o.state === 'retreat') S.later(() => S.remove(o.b)); else alight(o); return; }
  if (o.mem.off) { o.pose = ANIM.climb; o.poseT = Math.min(.99, (t - Number(o.mem.off)) / DOWN); return; }
  const a = u.deed, p = a ? (t - a.start) / DEED[a.kind] : 0;
  if (u.state === 'down' || (a && (a.kind === 'ram' ? p > .3 && p < .85 : a.kind === 'toss' ? p > .3 && p < .8 : a.kind === 'bellow' && p < .6)) || boarder(us, u) && bucks(us, u) >= 0) { o.pose = ANIM.cower; o.poseT = .5; return us.note(o, 'shoot', 'Holding on'); }
  if (defends(us, o, u)) return;
  const f = o.state === 'retreat' ? undefined : sight(us, o), aim = f ? Math.atan2(f.x - o.x, f.z - o.z) : u.yaw;
  o.yaw += wrap(aim - o.yaw) * .12;
  if (!f) { if (o.state !== 'retreat') us.note(o, 'seek', 'Riding on the Dornak'); return; }
  us.note(o, 'shoot', `Shooting at ${us.name(f)} from the Dornak`);
  const d = Math.hypot(f.x - o.x, f.z - o.z);
  us.swing(o, 190 / S.T.fireRate, ANIM.shoot, () => us.loose(o, [f.x, f.y + .15, f.z], f, aimError('raid', d), o.side==='home' && S.orders.fire));
}
/** Stones and engine bolts that pass where a rider stands. They weigh nothing up there, so nothing would run into them by itself. */
export function sweep(us: Units, u: { id: string; side: Person['side'] }) {
  const S = us.sim, crew = aboard(us, u); if (!crew.length) return;
  for (const b of S.bodies) {
    if (b.gone || (b.kind !== 'boulder' && b.kind !== 'bolt') || b.side === u.side) continue;
    const w = arr(b.rb.linvel()), pace = len(w); if (pace < 3) continue;
    const p = S.pos(b), d = mul(w, 1 / HZ), q = sub(p, d), L2 = d[0] * d[0] + d[2] * d[2] || 1, r = b.kind === 'bolt' ? .08 : b.dims[0];
    for (const o of crew) {
      if (o.mem.struck === b.id || !o.mem.ride) continue;
      const k = clamp(((o.x - q[0]) * d[0] + (o.z - q[2]) * d[2]) / L2, 0, 1), at: V3 = [q[0] + d[0] * k, q[1] + d[1] * k, q[2] + d[2] * k];
      if (Math.hypot(at[0] - o.x, at[2] - o.z) > o.r + r || Math.abs(at[1] - o.y) > o.hh + o.r + r) continue;
      o.mem.struck = b.id; if (b.kind === 'bolt') S.engines.throwing.meet(b, o, { part: 'body', at }); else us.struck(o.b, { J: b.rb.mass() * pace, perp: 0, at, by: b.id, incoming: w });
    }
  }
}

// ---- what it does ----
const STRIKES = new Set<Deed>(['ram', 'toss', 'tail', 'stomp']);
function begin(us: Units, u: Person, kind: Deed, yaw = u.yaw) {
  u.deed = { kind, start: us.sim.tick, yaw, hit: false }; u.pose = DORNAK_POSE[kind]; u.poseT = 0; u.face = null;
  if (STRIKES.has(kind)) us.sim.exchange({ tick: us.sim.tick, from: u.b.slot, to: u.b.slot, bash: false, result: 'windup', pos: us.at(u) });
}
/** Where a point lies from its middle: out to its left and forward. */
const local = (u: Person, x: number, z: number): [number, number] => { const dx = x - u.x, dz = z - u.z, s = Math.sin(u.yaw), c = Math.cos(u.yaw); return [dx * c - dz * s, dx * s + dz * c]; };
/** Brow and tusks arrive. A ram breaks what it meets, either one throws whoever stands there. */
function land(us: Units, u: Person, kind: 'ram' | 'toss') {
  const S = us.sim, x = Math.sin(u.yaw), z = Math.cos(u.yaw), feet = us.feet(u), P: V3 = [u.x + x * (BROW + .25), feet + 1.1, u.z + z * (BROW + .25)], charge = !!u.mem.until;
  for (const o of [...us.list]) {
    if (o.side === u.side || !standing(o)) continue; const [a, f] = local(u, o.x, o.z), up = us.feet(o) - feet;
    if (f < .6 || f > 3.3 || Math.abs(a) > 1.35 || up < -.9 || up > 1.4) continue;
    const s = a / 2.4, L = Math.hypot(1, s); knock(us, u, o, (x + s * z) / L, (z - s * x) / L, charge ? 6.5 : 4.6, 3.6, charge ? 3 : 2, 'Tossed by the Dornak', 'Tossed aside by the Dornak');
  }
  if (kind === 'toss') return S.emit('slam', u.id, 'The Dornak swept its tusks', P, { power: .15 });
  for (const b of S.bodies.filter(breakable)) {
    // what it aimed at is always met, even rubble already between its feet
    const at = nearest(S, b, P), d = b.id === u.mem.piece ? 0 : Math.hypot(at[0] - P[0], Math.max(0, Math.abs(at[1] - P[1]) - 1.1), at[2] - P[2]); if (d > 1.35) continue;
    const near = 1 - d / 1.35 * .7; smash(us, u, b, 34 * near, at, [x * 4.5 * near, .8 * near, z * 4.5 * near]);
  }
  // whatever gap comes of it is here, and it goes in as far as the blow nearest to the bell
  const B = us.objective(u), left = (x: number, z: number) => Math.hypot(x - B[0], z - B[2]); if (u.mem.ix === undefined || left(P[0], P[2]) < left(Number(u.mem.ix), Number(u.mem.iz))) { u.mem.ix = P[0]; u.mem.iz = P[2]; }
  u.mem.rams = Number(u.mem.rams ?? 0) + 1; u.mem.hx = P[0]; u.mem.hz = P[2]; u.mem.least = u.mem.gx = undefined; if (Math.hypot(P[0] - Number(u.mem.lx ?? 1e3), P[2] - Number(u.mem.lz)) > 2.5) { u.mem.lx = P[0]; u.mem.lz = P[2]; } S.emit('slam', u.id, 'The Dornak rammed with its brow', P, { power: .55 });
}
/** Within reach of its tail, and how far round its forefeet the ground jumps: under them it crushes, further out it only throws people off their feet. */
const behind = (a: number, f: number, wide = 2.1) => f < -1.5 && f > -4.4 && Math.abs(a) < wide, UNDER = 1.7, SHAKES = 3.1;
const foes = (us: Units, u: Person, near: (a: number, f: number) => boolean) => us.list.filter(o => o.side !== u.side && standing(o) && Math.abs(us.feet(o) - us.feet(u)) < 1.1 && near(...local(u, o.x, o.z)));
/** The tail comes round at the height of a man's hips and takes everyone behind it off his feet. */
function swipe(us: Units, u: Person) {
  const x = Math.sin(u.yaw), z = Math.cos(u.yaw), from = [u.x - x * 1.6, u.z - z * 1.6];
  for (const o of foes(us, u, (a, f) => behind(a, f, 2.4))) { const dx = o.x - from[0], dz = o.z - from[1], L = Math.hypot(dx, dz) || 1; knock(us, u, o, dx / L, dz / L, 4.4, 2.4, 1, "Struck by the Dornak's tail", "Swept off their feet by the Dornak's tail"); }
  us.sim.emit('slam', u.id, 'The Dornak swung its tail', [u.x - x * 3, us.feet(u) + .7, u.z - z * 3], { power: .12 });
}
/** Both forefeet come down together. */
function stomp(us: Units, u: Person) {
  const P: V3 = [u.x + Math.sin(u.yaw) * .9, us.feet(u), u.z + Math.cos(u.yaw) * .9];
  for (const o of foes(us, u, (a, f) => Math.hypot(a, f - .9) < SHAKES)) {
    const dx = o.x - P[0], dz = o.z - P[2], d = Math.hypot(dx, dz), L = d || 1, n = 1 - d / SHAKES, under = d < UNDER;
    knock(us, u, o, dx / L, dz / L, 1.6 + 2.6 * n, 1.4 + 1.6 * n, under ? 2 : 0, 'Stamped on by the Dornak', "Thrown down by the Dornak's stomp");
  }
  us.sim.emit('slam', u.id, 'The Dornak stomped', P, { power: .6 });
}
/** A blow that got through. It bellows, and it remembers who did it. */
export function sore(us: Units, u: Person, amount: number, by: string) {
  const t = us.sim.tick, m = u.mem; m.by = by; m.soreAt = t; m.ache = Math.max(0, Number(m.ache ?? 0) - (t - Number(m.acheAt ?? t)) / HZ * .5) + amount; m.acheAt = t;
  if (u.state === 'retreat' && u.deed?.kind !== 'settle' && !m.charged && Number(m.ache) >= 2.5) return provoked(us, u, by);
  if (amount >= 2.5) flinch(us, u, 'Bellowing with pain');
}
export function flinch(us: Units, u: Person, why: string) {
  const t = us.sim.tick; if (u.deed || t < Number(u.mem.steady ?? 0)) return; u.mem.steady = t + 8 * HZ;
  begin(us, u, 'bellow'); if (u.state !== 'retreat') us.note(u, 'hesitate', why); us.sim.emit('bellow', u.id, `${label(u.id)} bellowed`, us.at(u));
  // the sound of it goes through everyone who stands in front of it
  for (const o of us.list) if (o.side !== u.side && standing(o) && Math.hypot(o.x - u.x, o.z - u.z) < 7) us.daunt(o, 1.4);
}
/** Nobody left on its back: no reason to be here. From now on it holds nothing up and wants nothing. */
function calm(us: Units, u: Person, why: string) {
  if (why === ALONE && us.sim.realm) { us.sim.realm.s.downed++; u.mem.beaten = 1; }
  u.goal = null; u.path = []; u.plannedAt = -1; u.face = null; u.mem.job = ''; u.mem.ache = 0; us.note(u, 'retreat', why); begin(us, u, 'settle');
  us.sim.emit('retreat', u.id, `${label(u.id)} calmed down and turned for home`, us.at(u), { inferred: why });
}
/** Hurt on its way out it goes for whoever did it, once. */
function provoked(us: Units, u: Person, by: string) {
  const S = us.sim, b = S.body(by), from = S.body(b?.parent ?? '') ?? b; if (!from || from.gone || from.side !== 'home') return;
  u.mem.charged = 1; u.mem.prey = from.id; u.mem.until = S.tick + 7 * HZ; u.mem.job = 'charge'; u.deed = undefined; u.plannedAt = -1; u.pace *= CHARGE / .5;
  us.note(u, 'retreat', `Charging ${label(from.id)}`); S.emit('bellow', u.id, `${label(u.id)} turned on ${label(from.id)}`, us.at(u), { other: from.id });
}
/** Whoever it walks into is shouldered aside, and a foe under its forefeet is trampled. */
function trample(us: Units, u: Person) {
  const S = us.sim, t = S.tick, pace = Math.hypot(u.vx, u.vz), feet = us.feet(u), s = Math.sin(u.yaw), c = Math.cos(u.yaw);
  for (const o of us.list) {
    if (o === u || o.b.gone || o.mem.ride || o.mem.hidden || o.state === 'down' || o.climb || Math.abs(o.x - u.x) > 3.4 || Math.abs(o.z - u.z) > 3.4 || Math.abs(us.feet(o) - feet) > .8) continue;
    const [a, f] = local(u, o.x, o.z), wide = f > 1.3 ? .55 : 1.05; if (f < -2.1 || f > 2.4 || Math.abs(a) > wide + o.r) continue;
    const side = Math.sign(a) || o.lean, k = (wide + o.r - Math.abs(a)) * 5, foe = o.side !== u.side;
    if (o.state !== 'fallen') { const out = o.vx * c * side - o.vz * s * side, j = Math.min(.5, Math.max(0, Math.min(2.4, 1 + k) - out)) * o.mass, [x, z] = foe || !S.moats.any ? [c * side, -s * side] : S.moats.shy(o.x, o.z, c * side, -s * side); /* but never one of its own into the water */ o.b.rb.applyImpulse({ x: x * j, y: 0, z: z * j }, true); }
    if (!foe || pace < .35 || f < .2 || f > 2 || t < Number(o.mem.trod ?? 0) || !standing(o)) continue;
    o.mem.trod = t + 2 * HZ; us.hurt(o, 1, u.id, 'Trampled by the Dornak', 'blow', undefined, [s, 0, c]); if (o.hp > 0) us.topple(o, 'Trampled by the Dornak', u.id);
  }
  // those who march with it are the braver for it, as they are near a captain
  if (t % 30 === 0 && u.state !== 'retreat') for (const o of us.list) if (o !== u && o.side === u.side && !o.b.gone && Math.hypot(o.x - u.x, o.z - u.z) < 5) o.mem.led = t;
}
/** What it has to hit to be rid of a piece: the piece itself, or, where that is over its head, whatever stands nearest beneath. */
function foot(S: Units['sim'], b: Body, feet: number, way: V3[]): Body {
  const low = (o: Body, p: V3) => { const q = nearest(S, o, p); return q[1] - feet < 2.6 ? Math.hypot(q[0] - p[0], q[2] - p[2]) : Infinity; };
  if (!way.length || way.some(p => low(b, p) < Infinity)) return b;
  let best = b, far = 3; for (const o of S.bodies) if (breakable(o)) for (const p of way) { const d = low(o, p); if (d < far) { far = d; best = o; } } return best;
}
/** The nearest thing that really holds up a piece over its head, and open ground on its own side to ram it from. Rubble beneath and stumps hanging from the floor do not: what does stands on the ground and reaches up to it, a beam's height short at most. */
function prop(us: Units, u: Person, over: Body, feet: number, from: V3): [Body, number] | null {
  const S = us.sim, n = S.nav, R = REACH - .4, under = nearest(S, over, from)[1] - .5;
  const holds = (o: Body) => { if (o === over || !breakable(o)) return false; const p = S.pos(o); return nearest(S, o, [p[0], -1e3, p[2]])[1] < feet + .6 && nearest(S, o, [p[0], 1e3, p[2]])[1] > under; };
  const posts = S.bodies.filter(holds).map(o => { const q = nearest(S, o, from); return { o, q, d: Math.hypot(q[0] - u.x, q[2] - u.z) }; }).filter(p => p.d < 9).sort((a, b) => a.d - b.d);
  for (const { o, q } of posts) for (let k = 0; k < 11; k++) { // straight before it, then further and further round to either side
    const a = Math.atan2(u.x - q[0], u.z - q[2]) + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .26, c = n.cell(q[0] + Math.sin(a) * R, q[2] + Math.cos(a) * R);
    if (c >= 0 && !n.blocked[u.size][c] && n.height[c] <= Math.max(feet, 0) + .6) return [o, c];
  }
  return null;
}
/** Goes for whatever keeps it from a place, along the way a wrecker would choose. False when there is nothing it could break. */
function press(us: Units, u: Person, x: number, z: number, r: number, gentle = false): boolean {
  const S = us.sim, t = S.tick, n = S.nav, m = u.mem, feet = us.feet(u), from: V3 = [u.x, feet + 1.1, u.z];
  const reach = (b: Body, far = REACH) => { const q = nearest(S, b, from); return q[1] - feet < 2.6 && Math.hypot(q[0] - u.x, q[2] - u.z) < far ? q : null; };
  const go = (b: Body, q: V3) => {
    const yaw = Math.atan2(q[0] - u.x, q[2] - u.z); us.root(u, 7); u.face = q; m.job = 'breach'; m.piece = b.id;
    if (Math.abs(wrap(yaw - u.yaw)) < .16) { begin(us, u, 'ram', yaw); us.note(u, 'breach', `${gentle ? 'Pushing' : 'Ramming'} ${label(b.id)}${gentle ? ' out of its way' : ''}`); }
  };
  const was = m.job === 'breach' ? S.body(m.piece as string) : undefined, q = was && breakable(was) ? reach(was) : null;
  if (was && q) { go(was, q); return true; }
  // it makes up its mind once: only when it has got there and cannot reach, or has been at it for long, does it look again
  if (was && breakable(was) && t < Number(m.look ?? 0) && !(u.goal && us.arrived(u, .1))) return true; m.look = t + 8 * HZ; u.face = null;
  // where its first blow landed it goes on, rather than starting on the next piece along
  const begun = (b: Body) => { if (m.lx === undefined) return false; const p = b.rb.translation(); return Math.hypot(p.x - Number(m.lx), p.z - Number(m.lz)) < 1.7; };
  const memo = new Map<string, number>(), through = (id: string) => { let k = memo.get(id); if (k === undefined) { const b = S.body(id); memo.set(id, k = !b || !breakable(b) || (gentle && !b.shifted) ? Infinity : b.kind === 'engine' ? 8 : (2 + chopTime(b) * (b.kind === 'stone' || b.kind === 'wedge' ? 2 : 1)) * (begun(b) ? .25 : 1)); } return k; };
  // timber still settling and arrows on their way are little to it
  // water it wades, whatever drifts in it, but not where something stands in the water
  const afloat = (c: number) => { const o = n.wide[c] < 0 ? null : S.body(n.names[n.wide[c]]); return o === null || !!o && !o.frame && (o.shifted || o.type === 'fascine'); };
  const wet = (c: number) => n.height[c] < -.3, shut = (c: number) => !!n.blocked[u.size][c] && (wet(c) ? !afloat(c) : n.wide[c] >= 0);
  const opt = { through, fear: .2, wade: (c: number) => 1 + (afloat(c) ? 0 : through(n.names[n.wide[c]])) }, w = n.path(u.x, u.z, x, z, r, u.size, u.seed, opt); if (!w.ok) return false;
  const holds = (c: number) => (shut(c) ? n.names[n.wide[c]] : !n.blocked[u.size][c] && n.top[c] >= 0 && n.height[c] > n.base[c] + 1 ? n.names[n.top[c]] : undefined);
  const id = w.cells.map(holds).find(i => i !== undefined), first = id === undefined ? undefined : S.body(id), last = w.cells.findLastIndex(wet);
  if (!first) {
    if (last < 0) return false;
    const c = w.cells[Math.min(last + 8, w.cells.length - 1)]; // well clear of the bank
    m.job = 'ford'; m.piece = null; m.look = 0;
    us.go(u, { x: n.x(c), z: n.z(c), r: .3, why: 'Wading through the water' }, opt); us.note(u, 'seek', m.wade ? 'Wading through the water' : 'Making for the water'); return true;
  }
  let b = foot(S, first, feet, w.cells.filter(shut).slice(0, 12).map(c => [n.x(c), feet + 1.1, n.z(c)] as V3));
  const near = reach(b) ?? (m.piece === b.id && u.goal && us.arrived(u, .1) ? reach(b, REACH + .5) : null); if (near) { go(b, near); return true; }
  // it needs its own length to strike, so it stops well short
  const seen = (o: Body, c: number) => { const q = nearest(S, o, [n.x(c), feet + 1.1, n.z(c)]); return { off: Math.hypot(q[0] - n.x(c), q[2] - n.z(c)), over: q[1] - feet >= 2.6 }; }, off = (c: number) => seen(b, c).off;
  let i = w.cells.findIndex(c => shut(c) || n.height[c] > Math.max(feet, 0) + .6) - 1; while (i > 0 && off(w.cells[i]) <= REACH - .45) i--;
  // A floor over its head shuts the ground before it as well, and what holds that up may stand out of reach from there. Then it puts its head in under the edge, but not its riders: it halts a little short of the cell it makes for.
  if (b !== first && off(w.cells[Math.max(0, i)]) > REACH + .3) {
    const open = (c: number) => { const o = shut(c) ? S.body(n.names[n.wide[c]]) : null; return (o === null || !!o && seen(o, c).over) && n.height[c] <= Math.max(feet, 0) + .6; };
    const roofed = (c: number) => S.bodies.some(o => { if (!breakable(o)) return false; const q = seen(o, c); return q.over && q.off < .1; });
    for (i = Math.max(0, i); i + 1 < w.cells.length && off(w.cells[i]) > REACH - .1 && off(w.cells[i + 1]) < off(w.cells[i]) && open(w.cells[i + 1]) && !roofed(w.cells[i]);) i++;
  }
  let c = w.cells[Math.max(0, i)];
  // Where its way does not lead within reach of that, it goes round to something that does hold the floor up, rather than wait before rubble for ever.
  if (b !== first && off(c) > REACH + .3) { const p = prop(us, u, first, feet, from); if (p) [b, c] = p; }
  m.job = 'breach'; m.piece = b.id; us.go(u, { x: n.x(c), z: n.z(c), r: .2, why: `Going for ${label(b.id)}` }, opt);
  if (Math.hypot(n.x(c) - u.x, n.z(c) - u.z) < 2.2) u.face = nearest(S, b, from); // a step or two to the side, its eyes on the wall
  us.note(u, 'breach', `Making for ${label(b.id)}`); return true;
}
/** Stuck fast on rubble, or before something it cannot get at: it breaks whatever is nearest to its brow, as a golem does, a few times at most in one place. */
function budge(us: Units, u: Person): boolean {
  const S = us.sim, m = u.mem, feet = us.feet(u), P: V3 = [u.x + Math.sin(u.yaw) * .9, feet + .3, u.z + Math.cos(u.yaw) * .9];
  let best: Body | undefined, at = P, near = REACH - .9; for (const b of S.bodies) if (breakable(b)) { const q = nearest(S, b, P), d = Math.hypot(q[0] - P[0], q[2] - P[2]); if (q[1] - feet < 2.6 && d < near) { near = d; best = b; at = q; } }
  if (!best || Number(m.tries ?? 0) >= 4) return false;
  m.tries = Number(m.tries ?? 0) + 1; m.piece = best.id; m.job = ''; begin(us, u, 'ram', u.yaw + clamp(wrap(Math.atan2(at[0] - u.x, at[2] - u.z) - u.yaw), -.5, .5)); us.note(u, 'breach', `Ramming ${label(best.id)}`); return true;
}
/** Kneels where it stands and lets them down. */
function unload(us: Units, u: Person, why: string) { us.go(u, null); u.path = []; begin(us, u, 'kneel'); u.mem.job = ''; us.note(u, 'wait', why); us.sim.emit('kneel', u.id, `${label(u.id)} knelt to let its riders down`, us.at(u)); }

/** One tick of turning: how fast it turns now, when it wants to go so far round. It takes a while to begin and to stop. */
export const swing = (by: number, now: number, most = TURN) => now + clamp(clamp(by * .035, -most, most) - now, -HEAVE, HEAVE);
/** Turns it a little further toward where it is going or what it is looking at, and says how much of its pace it can use meanwhile.
 *  It turns first and walks after, like anything so long. */
export function steer(u: Person, x: number, z: number): number {
  const to = u.deed ? u.deed.yaw : u.face ? Math.atan2(u.face[0] - u.x, u.face[2] - u.z) : x || z ? Math.atan2(x, z) : u.yaw, by = wrap(to - u.yaw), spin = swing(by, Number(u.mem.spin ?? 0), u.mem.until ? WHEEL : TURN);
  u.mem.spin = spin; u.yaw += spin; if (!x && !z) return 1; if (u.face) return .5;
  const k = clamp((Math.cos(by) - .35) / .5, 0, 1); if (k < .5) u.px = 1e3; // not stuck, only turning
  return k;
}
/** The wall is behind it with all its length, and nothing narrow is left on the way to the bell. */
function inside(us: Units, u: Person, far: number): boolean {
  const n = us.sim.nav, W = us.war.wall, m = u.mem, B = us.objective(u), c = n.cell(u.x, u.z);
  if (c >= 0 && W[c] < Number(m.least ?? 3)) { m.least = W[c]; m.gx = u.x; m.gz = u.z; } // the narrowest place it has come through
  if (far < 2.7) return true; // no nearer to the bell than this
  if (!u.ok || !u.path.length || u.plannedAt < 0 || (far >= 8 && m.gx === undefined && !m.rams)) return false;
  // clear of that place, of where its last blow landed and of the one furthest in: a floor takes blows from front to back, and the last of them may have gone to the side
  const by = (x: number, z: number, r: number) => [[m.gx, m.gz], [m.hx, m.hz], [m.ix, m.iz]].some(p => Math.hypot(x - Number(p[0] ?? 1e3), z - Number(p[1])) < r);
  if (by(u.x, u.z, 2.1)) return false;
  // nor under what is left of a floor, from its brow to its hind legs
  const feet = us.feet(u), sin = Math.sin(u.yaw), cos = Math.cos(u.yaw);
  for (const f of [2, 1, 0, -1, -1.75]) {
    const p: V3 = [u.x + sin * f, feet + 1.1, u.z + cos * f];
    if (us.sim.bodies.some(b => { if (!breakable(b)) return false; const q = nearest(us.sim, b, p), up = q[1] - feet; return up >= 2.6 && up < COLOSSUS && Math.hypot(q[0] - p[0], q[2] - p[2]) < .5; })) return false;
  }
  for (let i = u.pi; i < u.path.length; i++) { const x = n.x(u.path[i]), z = n.z(u.path[i]); if (Math.hypot(x - B[0], z - B[2]) > 2.7 && (W[u.path[i] % n.n] < 1.5 || by(x, z, 1.5))) return false; }
  return true;
}

export function dornakBrain(us: Units, u: Person) {
  const S = us.sim, t = S.tick, m = u.mem, d = u.deed, out = u.state === 'retreat';
  wade(us, u); carry(us, u); trample(us, u);
  if (d) {
    const p = (t - d.start) / DEED[d.kind]; us.root(u); u.next = t + 12; u.pose = DORNAK_POSE[d.kind]; u.poseT = Math.min(.99, p);
    if (STRIKES.has(d.kind) && !d.hit && p >= LANDS) { d.hit = true; if (d.kind === 'tail') swipe(us, u); else if (d.kind === 'stomp') stomp(us, u); else land(us, u, d.kind as 'ram' | 'toss'); }
    if (p < 1) return;
    if (d.kind === 'kneel') { // one after another, on whichever side has room
      const crew = aboard(us, u), last = Math.max(0, ...crew.map(o => Number(o.mem.off ?? 0))), o = crew.find(o => !o.mem.off);
      if (o && t - Math.max(last, Number(m.sent ?? 0)) >= NEXT) {
        const [x, z] = POSTS[Number(o.mem.post)], side = room(us, u, x >= 0 ? 1 : -1, z);
        // not onto the head of the one before him
        if (!crew.some(c => c.mem.off && c.mem.side === side && POSTS[Number(c.mem.post)][1] === z)) { o.mem.off = m.sent = t; o.mem.side = side; [o.mem.landX, o.mem.landY, o.mem.landZ] = landing(us, u, side, z); us.note(o, 'seek', 'Climbing down'); }
      }
      if (crew.length) return; begin(us, u, 'rise'); return us.note(u, 'wait', 'Everyone is down, getting up');
    }
    u.deed = undefined; u.pose = 0; u.next = t; u.plannedAt = -1; u.path = []; m.quiet = t; if (out) u.goal = null;
    if (d.kind === 'rise') return calm(us, u, m.landed ? 'Its riders are down, walking home' : ALONE);
    if (d.kind === 'settle') return;
    if (m.until) return cool(us, u); if (out) m.job = '';
    // over the pain it goes on with what it was doing. Someone who hesitates finds no way
    else if (u.state === 'hesitate') { if (m.job === 'breach') us.note(u, 'breach', `Making for ${label(m.piece as string)}`); else us.note(u, 'wait', 'Carrying bowmen to the bell'); }
  }
  const on = wantsOff(us, u); if (on) { begin(us, u, 'stomp'); us.sim.emit('bellow', u.id, `${label(u.id)} reared up to shake off ${label(on.id)}`, us.at(u), { other: on.id }); if (!out) us.note(u, 'fight', `Rearing up to shake off ${us.name(on)}`); return; }
  if (out) return leave(us, u);
  u.pose = 0; u.poseT = 0; if ((t + u.i) % 6) return;
  if (u.side === 'home') {
    if (!gore(us, u)) guardApproach(us, u, 2.05);
    return;
  }
  if (!aboard(us, u).length) return calm(us, u, ALONE);
  if (gore(us, u)) return;
  const B = us.objective(u), far = Math.hypot(u.x - B[0], u.z - B[2]), firm = !m.wade || (far < 2.7 && us.feet(u) > -.1); // nobody gets down into the water
  if (t - Number(m.sat ?? t) > 7 * HZ && budge(us, u)) return;
  if (us.war.reach(u)) {
    if (m.job !== 'go') { m.job = 'go'; u.face = null; us.go(u, null); u.state = 'wait'; u.reason = ''; }
    if (firm && inside(us, u, far)) return unload(us, u, 'Kneeling to let them down');
    m.lost = null;
  } else if (press(us, u, B[0], B[2], 1.6)) m.lost = null;
  else { m.lost ??= t; us.war.muster(u, 'Looking for a way through'); }
  // nothing it can break, or wedged fast: they get down where they are
  if (Math.hypot(u.x - Number(m.sx ?? 99), u.z - Number(m.sz ?? 99)) > 1 || m.quiet === t) { if (m.quiet !== t) m.tries = 0; m.sx = u.x; m.sz = u.z; m.sat = t; }
  if (firm && ((m.lost && t - Number(m.lost) > 9 * HZ) || t - Number(m.sat) > 18 * HZ)) unload(us, u, 'No way on, letting them down here');
}
/** A crowd about its forefeet it stamps on, somebody at its face or the one who just hurt it gets the tusks, and whoever comes up behind it the tail. Each of them only once in a while. */
function gore(us: Units, u: Person): boolean {
  const S = us.sim, t = S.tick, m = u.mem;
  if (t >= Number(m.stompAt ?? 0)) { const n = foes(us, u, (a, f) => Math.hypot(a, f - .9) < 2.5).length; if (n > 1) { m.stompAt = t + 9 * HZ; begin(us, u, 'stomp'); us.note(u, 'fight', 'Stamping on the crowd at its feet'); return true; } }
  if (t >= Number(m.tailAt ?? 0)) { const f = foes(us, u, (a, f) => behind(a, f))[0]; if (f) { m.tailAt = t + 5 * HZ; begin(us, u, 'tail'); us.note(u, 'fight', `Swinging its tail at ${us.name(f)}`); return true; } }
  if (t < Number(m.tossAt ?? 0)) return false;
  const angry = t - Number(m.soreAt ?? -999) < 3 * HZ, feet = us.feet(u);
  const f = us.list.find(o => { if (o.side === u.side || !standing(o) || Math.abs(us.feet(o) - feet) > 1.2) return false; const [a, f] = local(u, o.x, o.z); return f > .9 && f < 3 && Math.abs(a) < (angry ? 1.5 : .8); }); if (!f) return false;
  m.tossAt = t + 5 * HZ; begin(us, u, 'toss', u.yaw + clamp(wrap(Math.atan2(f.x - u.x, f.z - u.z) - u.yaw), -.5, .5)); us.note(u, 'fight', `Sweeping ${us.name(f)} aside`); return true;
}
const cool = (us: Units, u: Person) => { if (u.mem.until) u.pace *= .5 / CHARGE; u.mem.until = null; u.mem.job = ''; u.goal = null; u.face = null; u.plannedAt = -1; us.note(u, 'retreat', 'Walking home'); };
function leave(us: Units, u: Person) {
  const S = us.sim, t = S.tick, m = u.mem;
  if (m.until) {
    const b = S.body(m.prey as string), o = b && us.of(b); u.pose = DORNAK_POSE.charge;
    if (!b || b.gone || o?.state === 'down' || t > Number(m.until)) return cool(us, u);
    const p = S.pos(b), q = nearest(S, b, [u.x, us.feet(u) + 1.1, u.z]), far = Math.hypot(q[0] - u.x, q[2] - u.z), yaw = Math.atan2(p[0] - u.x, p[2] - u.z);
    if (far < REACH) { u.face = p; if (Math.abs(wrap(yaw - u.yaw)) < .3) return begin(us, u, 'ram', yaw); us.root(u, 4); return; }
    if ((t + u.i) % 12 === 0) us.go(u, { x: p[0], z: p[2], r: 1.6, why: 'Charging' });
    return;
  }
  u.pose = DORNAK_POSE.stroll; if ((t + u.i) % 30) return;
  // shut in it pushes fallen timber and stones aside, but a wall that stands it leaves alone until it has waited a good while
  if (u.plannedAt >= 0 && !u.ok) {
    const e = S.s.entry, was = u.state; if (m.shut === undefined || Math.hypot(u.x - Number(m.wx), u.z - Number(m.wz)) > 1.5) { m.wx = u.x; m.wz = u.z; m.shut = t; }
    if (press(us, u, (e.x0 + e.x1) / 2, e.z1 - .8, .8, t - Number(m.shut) < 30 * HZ)) u.state = was; else us.note(u, 'retreat', 'Waiting for a way out');
  } else if (m.job === 'ford' && u.goal && !us.arrived(u, .3)) us.note(u, 'retreat', m.wade ? 'Wading through the water' : 'Making for the water');
  else { if (m.job === 'breach' || m.job === 'ford') { m.job = ''; u.goal = u.face = null; u.plannedAt = -1; } if (/^(Waiting|Making|Ramming|Pushing|Wading) /.test(u.reason)) u.reason = ''; }
  if (!u.reason) us.note(u, 'retreat', 'Walking home');
}
/** The side its rider can get down on: his own if the ground there is free, or else the other. */
function room(us: Units, u: Person, side: number, z: number) {
  const n = us.sim.nav, free = (s: number) => { const p = rot(yawQ(u.yaw), [s * 1.55, 0, z]), c = n.cell(u.x + p[0], u.z + p[2]); return c >= 0 && !n.blocked[0][c] && Math.abs(n.height[c] - us.feet(u)) < .5; };
  return free(side) || !free(-side) ? side : -side;
}

/** Where the one who climbs down there comes to stand, as seen from the beast: at its side, or a step from there if that is over water or against a wall. */
function landing(us: Units, u: Person, side: number, z: number): V3 {
  const n = us.sim.nav, feet = us.feet(u), w = rot(yawQ(u.yaw), [side * OUT, 0, z]), c = n.node(u.x + w[0], u.z + w[2], feet); if (c < 0) return [side * OUT, -feet, z];
  if (!n.blocked[0][c]) return [side * OUT, n.height[c] - feet, z];
  // clear of its flank, and rather a step from the edge of the water than on it
  let best = -1, far = 9; for (let dx = -1.5; dx <= 1.5; dx += CELL) for (let dz = -1.5; dz <= 1.5; dz += CELL) {
    const a = n.node(u.x + w[0] + dx, u.z + w[2] + dz, feet), d = Math.hypot(dx, dz) + (n.brink(a) ? .6 : 0); if (a >= 0 && d < far && !n.blocked[0][a] && Math.hypot(n.x(a) - u.x, n.z(a) - u.z) > u.r + .3 && Math.abs(n.height[a] - feet) < .8) { best = a; far = d; }
  }
  if (best < 0) return [side * OUT, Math.max(n.height[c], n.base[c]) - feet, z];
  const q = rot(yawQ(-u.yaw), [n.x(best) - u.x, 0, n.z(best) - u.z]); return [q[0], n.height[best] - feet, q[2]];
}

/** Runs while it lies dying: the forelegs give way, the riders jump or are thrown, and then it goes over on its side. */
export function perish(us: Units, u: Person) {
  const S = us.sim, t = S.tick - u.since, side = u.poseT > .5 ? 1 : -1, c = Math.cos(u.yaw), s = Math.sin(u.yaw);
  wade(us, u); carry(us, u);
  for (const o of aboard(us, u)) if (t >= 16 + Number(o.mem.post) * 13) us.topple(o, 'Thrown as the Dornak fell', u.id);
  if (t === FALLS) {
    for (const o of [...us.list]) {
      if (o === u || !standing(o)) continue; const [a, f] = local(u, o.x, o.z); if (f < -2 || f > 2.2 || a * side < -.4 || a * side > 2.3) continue;
      knock(us, u, o, c * side, -s * side, 3, 2, o.side !== u.side ? 2 : 0, 'Crushed under the falling Dornak', 'Knocked down by the falling Dornak');
    }
    S.emit('slam', u.id, 'The Dornak came down', [u.x + c * side, us.feet(u), u.z - s * side], { power: .8 });
  }
  if (t === LIES) S.later(() => S.remove(u.b));
}
/** The last of its strength goes. It falls to the side with more room. */
export function expire(us: Units, u: Person) {
  const n = us.sim.nav, clear = (s: number) => { let k = 0; for (const z of [-1.4, -.4, .6, 1.6]) for (const x of [1.2, 1.9]) { const p = rot(yawQ(u.yaw), [s * x, 0, z]), c = n.cell(u.x + p[0], u.z + p[2]); k += +(c < 0 || n.blocked[0][c] || n.height[c] > us.feet(u) + .4); } return k; };
  const l = clear(1), r = clear(-1); u.deed = undefined; u.poseT = l === r ? hash(u.seed, 3) < .5 ? .75 : .25 : l < r ? .75 : .25; u.path = []; u.goal = u.face = null; u.b.rb.setLinearDamping(6);
  for (let i = 1; i < u.b.rb.numColliders(); i++) u.b.rb.collider(i).setEnabled(false); // no arrow sticks in where it stood
}
