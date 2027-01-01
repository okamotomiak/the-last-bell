// A demolitionist's barrel once it has left his hands: it falls, lies there with its fuse burning, and blows up. A troll, a siege giant, a golem or one of the two giants of the Infernal Host that sees it in time
// kicks it or throws it back toward the castle, where it goes up among the wrong people. Out of sight behind its back it is safer. See "Dwarven demolitionist" in DESIGN.md.
import { label, type V3 } from './model.ts';
import { HZ } from './tune.ts';
import { add, axisQ, ballistic, clamp, dist, qinv, qmul, qo, rot, sub, wrap, yawQ } from './math.ts';
import { lies } from './golem.ts';
import { burst, under } from './irregulars.ts';
import { armed } from './clubs.ts';
import { nearest } from './raiders.ts';
import { isHuge } from './vanguard.ts';
import type { Body, Simulation } from './sim.ts';
import { able, type Person, type Units } from './units.ts';
import { mods, GAIN } from './veterans.ts';

/** Seconds the fuse burns once the barrel has left his hands. */
export const FUSE = 3;
/** What it does. `reach` in metres for people and engines. Harm right beside it and at the edge, for people, and the same for engines. `walls` is how many kegs of a powder goblin it is worth to what is built. */
export const POWDER = { reach: 3.8, harm: [15, 2], engine: [7, 1], /** as hard as it gets within this many metres */ full: 1, /** newton seconds, for a golem's limbs */ force: 2400, walls: 1.7, /** what it brings to the castle's own masonry, where a catapult's stone brings 1300 */ stone: 2000, /** whether his own side and their walls are hurt as well */ own: true } as const;
/** How a giant sends it back: ticks from the moment it sees the barrel until its foot or its fist meets it, or until it has picked it up (`grabs`) and lets go of it, and how long all of it takes. */
export const TOSS = { kick: { at: 36, all: 72 }, swat: { at: 44, all: 90 }, throw: { grabs: 24, at: 54, all: 86 } } as const;
/** How far ahead of its middle the barrel has to lie for that. It steps up to it first, or back from it. */
export const STANCE = { kick: 1.1, swat: 1.5, throw: .95 } as const;
export type Toss = keyof typeof TOSS;
export const TOSSES: Readonly<Partial<Record<string, Toss>>> = { troll: 'kick', siegeGiant: 'throw', golem: 'swat', /** with the flat of his axe */ pitLord: 'swat', infernalGolem: 'swat' };
/** How often it sees the barrel in time: when it lies before its eyes, when it is busy fighting, and when it lies behind its back. It needs `takes` ticks for that, and `near` metres is as far as it goes for one. */
export const NOTICE = { front: .55, busy: .4, back: .1, takes: 10, near: 2.6 } as const;
/** How far it sends it at most, how far off the mark it lands, and seconds it is in the air. */
const FAR = 13, WILD = 1.1, AIR = 1.05;
/** The barrel lies on its side: half its thickness, half its length, and its weight. */
export const HALF = .172, LONG = .4, KEG_KG = 38;

export interface Charge {
  id: string; b: Body | null; by: string; side: 'raid' | 'home'; at: V3; vel: V3 | null; yaw: number; roll: number;
  /** tick it goes up, tick it came to lie, and whether any giant has had its chance */ due: number; lay: number; seen: boolean; /** who holds it */ held: string | null;
}
const lying = new WeakMap<Units, { n: number; list: Charge[] }>();
/** The barrels whose fuses are burning. */
export const charges = (us: Units) => lying.get(us)?.list ?? [];
const turn = (c: Charge) => qmul(yawQ(c.yaw), qmul(axisQ([1, 0, 0], c.roll), axisQ([0, 0, 1], Math.PI / 2)));
/** He has set it down at `to`, fuse alight. */
export function letGo(us: Units, u: Person, to: V3): string {
  const S = us.sim, all = lying.get(us) ?? { n: 0, list: [] }; lying.set(us, all); let id = `barrel-${++all.n}`; while (S.body(id)) id = `barrel-${++all.n}`;
  const c: Charge = { id, b: null, by: u.id, side: u.side, at: to, vel: null, yaw: u.yaw, roll: 0, due: S.tick + FUSE * HZ, lay: S.tick, seen: false, held: null };
  all.list.push(c); S.later(() => { if (!all.list.includes(c)) return; const b = c.b = S.make(id, u.id, 'bolt', [HALF, LONG, HALF], c.at, turn(c), false, { type: 'barrel', side: u.side, mass: KEG_KG, mode: 'kinematic' }); b.col.setCollisionGroups(0); }); return id;
}
/** Every tick, whoever's turn it is to think: they fall, lie, fly and blow up. */
export function chargesBefore(us: Units) {
  const S = us.sim, t = S.tick, all = lying.get(us); if (!all?.list.length) return;
  for (const c of all.list) {
    if (c.held) { const o = us.find(c.held); if (!o || !able(o) || o.mem.toss !== 'throw') { c.held = null; c.vel = [0, 0, 0]; } else c.at = inHands(us, o); }
    else if (c.vel) fall(us, c);
    if (!c.held && !c.vel && !c.seen && t - c.lay >= NOTICE.takes) notice(us, c);
    if (c.b && !c.b.gone) { c.b.rb.setTranslation({ x: c.at[0], y: c.at[1], z: c.at[2] }, true); c.b.rb.setRotation(qo(turn(c)), true); }
  }
  const up = all.list.filter(c => t >= c.due); if (!up.length) return; all.list = all.list.filter(c => t < c.due);
  for (const c of up) { const b = c.b; if (b) S.later(() => { if (!b.gone) S.remove(b); }); if (c.held) c.at = inHands(us, us.find(c.held)!); explode(us, c.at, c.by, c.side, c.id); }
}
function fall(us: Units, c: Charge) {
  const S = us.sim, v = c.vel!, was = c.at; v[1] -= 9.81 / HZ; let to: V3 = [was[0] + v[0] / HZ, was[1] + v[1] / HZ, was[2] + v[2] / HZ]; const flat = Math.hypot(v[0], v[2]); if (flat > .5) c.roll += flat / HZ / .3;
  if (flat > .3 && !S.shots.sees(was, [to[0] + v[0] / flat * .2, to[1], to[2] + v[2] / flat * .2], [c.id])) { v[0] *= -.15; v[2] *= -.15; to = [was[0], to[1], was[2]]; } // a wall stops it
  const h = v[1] < 0 ? under(us, to[0], was[1] + .1, to[2]) : null; if (h && to[1] <= h.y + HALF || to[1] < -3) { to[1] = (h?.y ?? 0) + HALF; c.vel = null; c.lay = S.tick; } c.at = to;
}

// ---- sent back ----
/** Metres ahead of it and above its soles that the barrel is, so many ticks into its throw: up from the ground and over its head, and from there forward. */
export function heldAt(k: number): [number, number] { const up = clamp((k - TOSS.throw.grabs) / 20, 0, 1), rise = up * up * (3 - 2 * up), go = clamp((k - TOSS.throw.at + 6) / 6, 0, 1); return [STANCE.throw - (STANCE.throw + .25) * rise + .75 * go * go, HALF + 4 * rise]; }
const inHands = (us: Units, o: Person): V3 => { const f = rot(yawQ(o.yaw), [0, 0, 1]), [out, high] = heldAt(us.sim.tick - Number(o.mem.tossAt)); return [o.x + f[0] * out, us.feet(o) + high, o.z + f[2] * out]; };
/** The first one big enough to come near it has one chance to see it. */
function notice(us: Units, c: Charge) {
  const S = us.sim, gap = (o: Person) => Math.hypot(o.x - c.at[0], o.z - c.at[2]) - o.r;
  const o = us.list.filter(o => o.side !== c.side && TOSSES[o.type] && able(o) && !o.b.gone && !o.mem.rider && !o.mem.ride && !o.mem.toss && !o.castAt && !o.engine && !o.mem.stone && !lies(o) && !us.packs.busy(o) && gap(o) < NOTICE.near && Math.abs(us.feet(o) - c.at[1]) < 1).sort((a, b) => gap(a) - gap(b))[0]; if (!o) return; c.seen = true;
  const front = Math.cos(wrap(Math.atan2(c.at[0] - o.x, c.at[2] - o.z) - o.yaw)) > .1, busy = !!o.act || !!o.sweep || o.mem.job === 'fight', sees = !front ? NOTICE.back : busy ? NOTICE.busy : NOTICE.front; if (o.act && o.act.kind !== 'strike' || S.rand(S.tick, o.i + 241) >= sees) return;
  const how = armed(o) && TOSSES[o.type] === 'throw' ? 'kick' : TOSSES[o.type]!; // with a post in its fists it uses its foot
  if (c.due - S.tick < TOSS[how].at + 12) return; o.act = undefined; o.sweep = undefined; o.mem.toss = how; o.mem.tossAt = null; o.mem.tossed = c.id; o.path = []; o.goal = null; us.duels.quit(us, o);
}
/** Where it sends the barrel: at whoever of the castle's people is nearest that way, or else toward the bell. */
function castleward(us: Units, o: Person, side: string): V3 {
  const S = us.sim, B = us.objective(o), way = Math.atan2(B[0] - o.x, B[2] - o.z), d = (k: { x: number; z: number }) => Math.hypot(k.x - o.x, k.z - o.z);
  const f = us.list.filter(k => k.side === side && able(k) && k.mem.ride !== 'air' && d(k) > 4 && d(k) < FAR && Math.cos(wrap(Math.atan2(k.x - o.x, k.z - o.z) - way)) > .3).sort((a, b) => d(a) - d(b))[0], L = Math.min(FAR, Math.max(5, Math.hypot(B[0] - o.x, B[2] - o.z))), n = (k: number) => (S.rand(S.tick, o.i + k) * 2 - 1) * WILD, x = (f ? f.x : o.x + Math.sin(way) * L) + n(251), z = (f ? f.z : o.z + Math.cos(way) * L) + n(257);
  return [x, (f ? us.feet(f) : S.floor(x, z)) + HALF, z];
}
/** True while it is busy with a barrel. */
export function tossing(us: Units, o: Person): boolean {
  const m = o.mem, how = m.toss as Toss | null | undefined; if (!how) return false; const S = us.sim, T = TOSS[how], c = charges(us).find(c => c.id === m.tossed), end = () => { m.toss = null; if (c?.held === o.id) { c.held = null; c.vel = [0, 0, 0]; } o.plannedAt = -1; o.next = S.tick; if (o.state === 'hesitate') { o.state = 'wait'; o.reason = ''; } m.job = ''; };
  if (m.tossAt == null) { // it goes up to it first
    if (!c || !able(o) || c.due - S.tick < T.at + 26) { end(); return false; } const x = c.at[0] - o.x, z = c.at[2] - o.z, d = Math.hypot(x, z) || 1, left = d - STANCE[how], f = d < .2 ? o.yaw : Math.atan2(x, z);
    o.goal = null; o.path = []; o.face = [c.at[0], o.y, c.at[2]]; o.pose = o.poseT = 0; us.note(o, 'hesitate', 'Going for the barrel'); if (Math.abs(wrap(f - o.yaw)) > .05) { o.yaw = wrap(o.yaw + clamp(wrap(f - o.yaw), -.09, .09)); o.b.rb.setRotation(qo(yawQ(o.yaw)), true); }
    if (Math.abs(left) > .12) { m.aims = S.tick; m.ax = o.x + Math.sin(f) * left * 4; m.az = o.z + Math.cos(f) * left * 4; return true; } if (Math.abs(wrap(f - o.yaw)) > .3) { us.root(o); return true; }
    m.tossAt = S.tick; S.emit('boot', o.id, `${us.name(o)} ${how === 'throw' ? 'is picking up the barrel' : 'saw the barrel'}`, c.at, { other: c.id, inferred: how });
  }
  const k = S.tick - Number(m.tossAt); if (k >= T.all || !able(o) || k < T.at && !c) { end(); return false; }
  us.root(o); o.goal = null; o.path = []; o.face = null; o.pose = o.poseT = 0; us.note(o, 'hesitate', how === 'throw' ? 'Throwing the barrel back' : 'Kicking the barrel away');
  if (k <= 1) [m.tox, m.toy, m.toz] = castleward(us, o, c!.side); const to = k < (how === 'throw' ? TOSS.throw.grabs : T.at * .3) && c ? c.at : [+m.tox!, 0, +m.toz!]; o.yaw = wrap(o.yaw + clamp(wrap(Math.atan2(to[0] - o.x, to[2] - o.z) - o.yaw), -.09, .09)); o.b.rb.setRotation(qo(yawQ(o.yaw)), true);
  if (how === 'throw' && k === TOSS.throw.grabs && c) { c.held = o.id; c.vel = null; }
  if (k === T.at && c && (how !== 'throw' || c.held === o.id)) {
    c.held = null; const at: V3 = [+m.tox!, +m.toy!, +m.toz!]; c.yaw = Math.atan2(at[0] - c.at[0], at[2] - c.at[2]); c.vel = ballistic(c.at, at, how === 'throw' ? AIR * .85 : AIR); S.emit('boot', o.id, `${us.name(o)} ${how === 'throw' ? 'threw' : how === 'kick' ? 'kicked' : 'knocked'} the barrel back`, c.at, { power: .12, other: c.id });
  }
  return true;
}

export function explode(us: Units, at: V3, by: string, side: 'raid' | 'home', id?: string) {
  const shards = us.find(by)?.equipment === 'demolitionist' ? 1 : 0;
  const S = us.sim, p: V3 = [at[0], at[1] + .25, at[2]], trained = (m => ({ harm: 1 + GAIN.blast * m.blast, reach: m.wide ? 1.25 : 1 }))(((o?: Person) => mods(o?.type, o?.career))(us.find(by) ?? undefined)), R = POWDER.reach * trained.reach, how = `Blown up by ${label(by)}`, spares = (o: { side?: string }) => !POWDER.own && o.side === side, near = (d: number) => clamp((R - d) / (R - POWDER.full), 0, 1), much = (of: readonly [number, number], n: number) => trained.harm * (of[1] + (of[0] - of[1]) * n);
  S.emit('blast', by, `The barrel of ${label(by)} blew up`, p, { power: 1.6, ...(id && { other: id }) });
  for (const e of S.engines.list) { if (!e.alive || e.b.gone || spares(e)) continue; const q = nearest(S, e.b, p), d = dist(q, p); if (d < R && (d < .8 || S.shots.sees(p, q, [e.id]))) S.engines.blown(e, much(POWDER.engine, near(d)), by, how, p); }
  for (const o of [...us.list]) {
    if (o.b.gone || o.state === 'down' || o.mem.hidden || spares(o)) continue; const flat = Math.hypot(o.x - p[0], o.z - p[2]), foot = us.feet(o), high = Math.max(0, foot - p[1], p[1] - foot - (o.hh + o.r) * 2), d = Math.max(0, Math.hypot(flat, high) - o.r); if (d > R || !S.shots.sees(p, [o.x, Math.max(foot + .3, Math.min(o.y, p[1] + 1)), o.z], [o.id])) continue;
    const n = near(d), dir: V3 = [o.x - p[0], .4, o.z - p[2]]; if (o.type === 'golem') us.batter(o, much(POWDER.harm, n), by, how, 'blow', [p[0] + (o.x - p[0]) * .5, Math.max(p[1], foot + .6), p[2] + (o.z - p[2]) * .5], dir, POWDER.force * n, `barrel-${by}`); else us.hurt(o, much(POWDER.harm, n) + shards, by, how, 'blow', undefined, dir, false, 900 * n);
    if (o.hp > 0) { us.push(o, [dir[0], 0, dir[2]], 2.5 + 3 * n, by); if (n > .25 && !isHuge(o)) us.topple(o, 'Blown off their feet', by); }
  }
  burst(S, p, by, POWDER.walls, POWDER.own ? undefined : side); if (POWDER.own || side === 'raid') crack(S, p, by, POWDER.stone, POWDER.reach);
}
/** The castle's own masonry, round about: a blast wears the stones it reaches, `power` right beside it and less farther off, and enough of them gone from the foot of a tower brings the tower down. */
export function crack(S: Simulation, p: V3, by: string, power: number, reach: number) {
  if (!S.fortress) return; const hits: { handle: number; at: V3; d: number }[] = [];
  for (let k = 0; k < 16; k++) for (const up of [-.1, .35]) {
    const a = k * Math.PI / 8, L = Math.hypot(1, up), d = { x: Math.sin(a) / L, y: up / L, z: Math.cos(a) / L }, h = S.w.castRay(new S.R.Ray({ x: p[0], y: p[1], z: p[2] }, d), reach, true, undefined, undefined, undefined, undefined, c => S.bodyOf(c)?.kind !== 'unit'); if (!h) continue;
    const at: V3 = [p[0] + d.x * h.timeOfImpact, p[1] + d.y * h.timeOfImpact, p[2] + d.z * h.timeOfImpact]; if (!hits.some(o => dist(o.at, at) < 1.1)) hits.push({ handle: h.collider.handle, at, d: h.timeOfImpact });
  }
  for (const h of hits.sort((a, b) => a.d - b.d).slice(0, 5)) S.fortress.blow(h.handle, h.at, power * (1 - .6 * h.d / reach), by);
}
