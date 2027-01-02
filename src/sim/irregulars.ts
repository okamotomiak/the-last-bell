// The raiders with a trade of their own, all on foot: the sapper, the grappler, the powder goblin, the siege giant and the necromancer.
// Each is a short list of steps kept in mem, so a moment later anyone can see what stage they were at. A brain here returns true while
// it has them busy, and false to let the ordinary raider or guard carry on. See "Reinforcements" in DESIGN.md.
import { bedScale, stoneSection, wallStone } from './stoneBreach.ts';
import { blastWear } from './timberBreach.ts';
import type { V3 } from './model.ts';
import { isBow, isPlated, label, SPEC } from './model.ts';
import { ANIM, HZ } from './tune.ts';
import { ballistic, clamp, qinv, qo, rot, v, wrap, yawQ } from './math.ts';
import { isPiece, isRoof, type Body, type Simulation } from './sim.ts';
import { breakable } from './golem.ts';
import { chopTime, nearest } from './raiders.ts';
import { fallHurts } from './zombear.ts';
import { mow } from './fantasy.ts';
import { armed, bears, clubImpact, CLUBS, crowd, grabs, letGo, lowerClub, LOWER, pole, RELEASE, seek, shows, SMASH, SWEEPS } from './clubs.ts';
import { able, type Person, type Units } from './units.ts';
import { vanguard } from './vanguard.ts';
import { demolition, demolitionBefore } from './demolition.ts';
import { mountain, mountainBefore } from './mountain.ts';
import { chargesBefore, crack } from './fuse.ts';
import { releaseSmoke } from './smoke.ts';
import { infernal } from './infernal.ts';
import { KNIVES } from './grapplerGear.ts';
import { CELL, HEADROOM, STEP } from './nav.ts';

/** What the recording shows them doing. The codes are free ones that mean something else on other people. */
export const DOES = { crawl: ANIM.wall, cast: ANIM.roof, rope: ANIM.work, knife: ANIM.crank, flip: ANIM.leap, ring: ANIM.wall, fuse: ANIM.wall, lift: ANIM.wall, hold: ANIM.work, hurl: ANIM.roof, pitch: ANIM.shield } as const;
/** Ticks each takes. A blow, a throw or a release falls at 55% of its own. */
export const TAKES = { cast: 84, knife: 66, alight: 48, fuse: 60, lift: 130, hurl: 76, pitch: 176, ring: 170, cut: 50 } as const;
/** The giant's other throw. How far into it the stone gives way between his hands and when the pieces leave them, how many there are and what each weighs at most, in kg:
 *  enough to knock a man over, too little to hurt a wall, or to be worth picking up again. He throws at `knot` people or more who stand close together. Walking with a stone at his chest he is `bears` into his stride. */
export const PITCH = { cracks: .3, goes: .72, pieces: 7, mass: 24, knot: 3, near: 5, far: 22, /** with a stone he brought he comes this close first */ walks: 14, pace: 17, /** so much harm while he is at it, and he drops it: an arrow is 1 */ stops: 3, bears: .8, /** how many giants in a hundred come with a stone in their arms */ brings: 33 } as const;
/** Where his right hand is in it, in metres: across him (to his right is less than 0), up from his soles and ahead. The pieces go where the hand goes, so the picture reads the same rows. */
const PALM: readonly (readonly [number, number, number, number])[] = [[0, 0, 2.35, .9], [.3, 0, 2.35, .9], [.4, -.12, 4.15, .3], [.46, -.12, 4.2, .15], [.55, -.35, 2.75, .55], [.62, -1.15, 2.2, -.75], [.68, -1.3, 3.45, -.6], [.72, -.62, 4, 1.05], [.79, .5, 1.75, 1.75], [.87, .35, 1.35, 1.35], [1, -.62, 1.7, .3]];
/** Ticks from when the stone breaks until the last of it is on its way. */
export const IN_FIST = Math.ceil((PITCH.goes - PITCH.cracks) * TAKES.pitch) + 4;
export function palm(p: number): V3 { let k = 0; while (k < PALM.length - 2 && p > PALM[k + 1][0]) k++; const a = PALM[k], b = PALM[k + 1], u = clamp((p - a[0]) / (b[0] - a[0]), 0, 1), e = p > .62 && p < .79 ? u : u * u * (3 - 2 * u); return [mix(a[1], b[1], e), mix(a[2], b[2], e), mix(a[3], b[3], e)]; }
/** The goblin throws itself at them for the last half second of its fuse. */
export const LEAPS = 30;
const HIT = .55, BLAST = 2.7, /** how far a keg reaches what is built, its push on a square metre of face right beside it, and the wear it leaves */ BREACH = 3, PUSH = 17000, /** the fastest it throws anything, m/s */ FLING = 13, KEG = { stone: .42, gate: 1.7 }, /** what it brings to a ready-made castle's own masonry, where a dwarf's barrel brings 2000 */ MASONRY = 800, SPOT = 1.05, CLIMB = 1.05;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
export const step = (us: Units, u: Person, s: string) => { u.mem.step = s; u.mem.from = us.sim.tick; };
const busy = (u: Person) => { u.mem.job = 'own'; };
/** How far through a deed of so many ticks they are, drawn as such. */
const deed = (us: Units, u: Person, pose: number, ticks: number) => { const k = us.sim.tick - Number(u.mem.from), p = k / ticks; u.pose = pose; u.poseT = Math.min(.99, p); return k; };
/** The first solid thing under a point, people and traps aside. */
export function under(us: Units, x: number, y: number, z: number, most = 30): { y: number; b?: Body; handle: number } | null {
  const S = us.sim, h = S.w.castRay(new S.R.Ray({ x, y, z }, { x: 0, y: -1, z: 0 }), most, true, undefined, undefined, undefined, undefined, c => { const o = S.bodyOf(c); return !o || (o.kind !== 'unit' && o.kind !== 'ladder' && o.kind !== 'trap' && o.kind !== 'bolt'); });
  return h && { y: y - h.timeOfImpact, b: S.bodyOf(h.collider), handle: h.collider.handle };
}
/** Off the ground: nothing holds them down and nothing bumps into them until they let go. topple sees to that too. */
export function lift(u: Person) { u.mem.ride = 'air'; u.climb = null; u.goal = null; u.b.rb.setGravityScale(0, true); u.b.col.setCollisionGroups(0); u.b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); }
export function land(us: Units, u: Person) { u.mem.ride = null; u.mem.job = undefined; u.pose = 0; u.b.rb.setGravityScale(1, true); u.b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); u.b.col.setCollisionGroups(0x0001ffff); u.path = []; u.goal = null; u.plannedAt = -1; u.next = us.sim.tick; u.mem.chose = undefined; u.px = u.x; u.pz = u.z; }
const place = (u: Person, p: V3) => { u.b.rb.setTranslation({ x: p[0], y: p[1], z: p[2] }, true); u.b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); u.b.rb.setRotation(qo(yawQ(u.yaw)), true); u.x = p[0]; u.y = p[1]; u.z = p[2]; u.vx = u.vz = 0; };

/** Well above the bare ground, stairs or no stairs. */
const upThere = (us: Units, o: Person) => { const n = us.sim.nav, c = n.cell(o.x, o.z); return us.feet(o) > (c < 0 ? 0 : n.base[c]) + 1.1; };

// ---- the sapper ----
/** How much would come down with this post: what lies on its top, and who stands there, shared among everything that holds it up. */
export function burden(us: Units, b: Body): number {
  const S = us.sim, c = S.pos(b), top: V3 = [c[0], c[1] + b.dims[1] / 2, c[2]], up = (k: Body) => k.kind === 'log' && Math.abs(S.rotation(k)[0]) + Math.abs(S.rotation(k)[2]) < .2 && k.dims[1] > 1; let sum = 0;
  for (const k of S.bodies) {
    if (k === b || k.gone || k.frame || !isPiece(k) || up(k)) continue; const p = S.pos(k); if (p[1] < top[1] - .2 || Math.hypot(p[0] - top[0], p[2] - top[2]) > Math.max(...k.dims)) continue;
    const q = nearest(S, k, top); if (Math.hypot(q[0] - top[0], q[1] - top[1], q[2] - top[2]) > .3) continue;
    const props = S.bodies.filter(o => !o.gone && !o.frame && o !== k && isPiece(o) && (up(o) || o.kind === 'stone')).filter(o => { const e = S.pos(o), t: V3 = [e[0], e[1] + o.dims[1] / 2, e[2]], n = nearest(S, k, t); return t[1] < p[1] + .2 && Math.hypot(n[0] - t[0], n[1] - t[1], n[2] - t[2]) < .3; }).length || 1;
    const on = us.list.filter(o => o.side !== 'raid' && able(o) && upThere(us, o) && Math.hypot(o.x - top[0], o.z - top[2]) < 1.8).length;
    sum += (1 + on) / (props * props);
  }
  return sum;
}
/** The upright log that the most hangs on, if any is worth the work, near enough and with a side to get at. */
export function pillar(us: Units, u: Person, far = 24, side?: (b: Body, d: number) => number): Body | undefined {
  const S = us.sim; let best = .2, pick: Body | undefined;
  const posts = S.bodies.filter(b => !b.gone && !b.frame && b.side !== 'raid' && b.kind === 'log' && b.fire < .3 && b.dims[1] > 1 && Math.abs(S.pos(b)[1] - b.dims[1] / 2) < .25).map(b => ({ b, d: Math.hypot(S.pos(b)[0] - u.x, S.pos(b)[2] - u.z) })).filter(k => k.d < far).sort((a, b) => a.d - b.d).slice(0, 24);
  for (const { b, d } of posts) { const w = burden(us, b) - d * .012; if (w <= best || (side && side(b, d) < 0)) continue; best = w; pick = b; }
  return pick;
}
/** Picks the post that most depends on and goes at it with the pick. The blows themselves are the axeman's: the same wear, the same fall. */
export function sap(us: Units, u: Person): boolean {
  const S = us.sim, t = S.tick, W = us.war; if (u.mem.job === 'chop') { const b = S.body(u.mem.piece as string); if (b && !b.gone && (!b.shifted || u.mem.lean)) return true; u.mem.job = ''; u.mem.retry = t + 60; us.note(u, 'breach', 'Watching what falls'); return true; }
  if (t < Number(u.mem.retry ?? 0)) return false; u.mem.retry = t + 150 + u.seed % 30;
  const comp = W.at(u); let c = -1;
  const b = pillar(us, u, 24, (b, d) => { const p = S.pos(b), l = Math.max(d, .01), k = W.beside(u, b, [p[0] + (u.x - p[0]) / l, 0, p[2] + (u.z - p[2]) / l], k => W.comp[k] === comp); if (k >= 0) c = k; return k; }); if (!b) return false;
  u.mem.job = 'chop'; u.mem.piece = b.id; u.mem.chose = t; u.mem.lean = +b.shifted; /* one that leans may still hold the rest up */ us.go(u, { x: S.nav.x(c), z: S.nav.z(c), r: .15, why: `Going for ${label(b.id)}` }, {}); us.note(u, 'breach', `Going for ${label(b.id)}, which holds the rest up`); return true;
}

// ---- the grappler ----
/** The deepest she lets herself down in one go: four courses of cut stone, and a hand's breadth for a wall that has settled. She takes no harm from it. */
export const DROP = 4 * SPEC.stone.size[1] + .1;
/** How much farther she goes for a wall with a way down inside, how far out from where she stands she can come down, how far out she would like to, how fast she hops off, ticks to straighten up again, ticks at a gate's winch and how far she goes for one. */
const DETOUR = 10, REACH = 1.25, CLEAR = 1, SPRING = 1.6, RISE = 34, WINCH = 150, ERRAND = 16;
/** Shut gates that keep others of the raid out there, each with the cell inside from which she can work it. */
function winches(us: Units, u: Person, outer: number): { b: Body; c: number }[] {
  const S = us.sim, W = us.war, n = S.nav; if (u.mem.opened || !us.list.some(o => o !== u && o.side === u.side && able(o) && o.state !== 'retreat' && !o.mem.ride && W.at(o) === outer && !W.reach(o))) return [];
  return S.bodies.filter(b => b.kind === 'gate' && !b.gone && !b.frame && b.side !== 'raid' && !b.fitting?.gear && S.gateOpen(b.id) < .1 && !S.realm?.jams.has(b.id)).flatMap(b => {
    const p = S.pos(b), low = p[1] - b.dims[1] / 2, side = (ok: (k: number) => boolean) => W.beside(u, b, p, k => !!W.comp[k] && Math.abs(n.height[k] - low) < .6 && ok(W.comp[k])), c = side(k => k !== outer); return c >= 0 && side(k => k === outer) >= 0 ? [{ b, c }] : [];
  });
}
/** The first drop on the cheapest way from up there to ground with a way to the bell, or to a gate she can open. Along walls and decks she walks,
 *  and no single drop is deeper than DROP, or the length of her rope if she has one to let down. From cell a she comes down on cell b. Nothing if there is no such way. */
export function wayIn(us: Units, u: Person, start: number, outer: number, pocket = false, most = DROP): { a: number; b: number } | null {
  const n = us.sim.nav, W = us.war, H = n.height, shut = n.blocked[u.size], open = W.open[u.size]; if (start < 0) return null; if (shut[start]) start = n.nearestFree(start, u.size); if (shut[start]) return null;
  const yards = new Set(winches(us, u, outer).map(k => W.comp[k.c])), here = pocket ? toBell(us, u.x, u.z) : 0, there = (c: number) => !!open[c] || (W.comp[c] > 0 && (yards.has(W.comp[c]) || pocket && W.comp[c] !== outer && W.comp[c] !== W.at(u) && H[c] < H[start] - 1 && toBell(us, n.x(c), n.z(c)) < here));
  const cost = new Map<number, number>([[start, 0]]), from = new Map<number, number>(), done = new Set<number>(), line: number[][] = [[start]];
  const put = (a: number, m: number, w: number) => { const g = cost.get(a)! + w; if (done.has(m) || g >= (cost.get(m) ?? Infinity)) return; cost.set(m, g); from.set(m, a); (line[g] ??= []).push(m); };
  const taken = (c: number) => us.list.some(o => o !== u && !o.b.gone && o.state !== 'down' && Math.abs(us.feet(o) - H[c]) < 1.5 && Math.hypot(o.x - n.x(c), o.z - n.z(c)) < .6);
  for (let g = 0; g < line.length && done.size < 6000; g++) for (let q = 0; q < (line[g]?.length ?? 0); q++) {
    const c = line[g][q]; if (done.has(c)) continue; done.add(c);
    if (c !== start && there(c)) { let b = c, a = from.get(b)!, hop: { a: number; b: number } | null = null; for (; a !== undefined; b = a, a = from.get(b)!) if (H[a] - H[b] > STEP) hop = { a, b }; return hop; }
    const o = c % n.n, i = o % n.w, j = (o / n.w) | 0; let edge = false;
    const at = (di: number, dj: number) => { if (i + di < 0 || j + dj < 0 || i + di >= n.w || j + dj >= n.d) return -1; const m = n.lift(c, o + dj * n.w + di); if (n.passable(c, m, u.size)) return m; edge ||= H[m] < H[c] - STEP; return -1; }, l = at(-1, 0), r = at(1, 0), f = at(0, -1), k = at(0, 1);
    for (const [m, w] of [[l, 10], [r, 10], [f, 10], [k, 10], [l >= 0 && f >= 0 ? at(-1, -1) : -1, 14], [r >= 0 && f >= 0 ? at(1, -1) : -1, 14], [l >= 0 && k >= 0 ? at(-1, 1) : -1, 14], [r >= 0 && k >= 0 ? at(1, 1) : -1, 14]]) if (m >= 0 && (W.comp[m] !== outer || open[m])) put(c, m, w);
    if (!edge) continue;
    for (let e = 0; e < 16; e++) for (let d = CELL * 2; d <= REACH; d += CELL / 2) {
      const b = n.cell(n.x(c) + Math.sin(e * Math.PI / 8) * d, n.z(c) + Math.cos(e * Math.PI / 8) * d); if (b < 0) break; const levels = Array.from({ length: n.levels }, (_, l) => b + (n.levels - 1 - l) * n.n);
      if (levels.some(m => H[m] > H[c] + .1 && H[m] < H[c] + HEADROOM)) break; const m = levels.find(m => H[m] <= H[c] + .1 && H[m] > -.3)!; if (m === undefined || H[c] - H[m] <= STEP || H[c] - H[m] > most || shut[m]) continue;
      if ((W.comp[m] !== outer || open[m]) && !taken(m)) put(c, m, (H[c] - H[m] > DROP ? 80 : 20) + Math.round(Math.abs(Math.hypot(n.x(m) - n.x(c), n.z(m) - n.z(c)) - CLEAR) * 80)); // far enough out not to scrape down the face of the wall
    }
  }
  return null;
}
/** Construction pieces use their body ID. A castle hook holds one specific
 * stone, never the entire bay or the bare terrain underneath it. */
function anchor(us: Units, hook: V3, court = false) {
  const hit = under(us, hook[0], hook[1] + .3, hook[2], .8);
  if (!hit) return null;
  if (hit.b) return hit.b.id;
  if (Math.abs(hit.y - hook[1]) > .15) return null;
  if (court && us.sim.courtHandles.has(hit.handle)) return hit.handle;
  return us.sim.fortress?.grappleStone(hit.handle) ? hit.handle : null;
}

/** A rope that hangs from a caught hook, whoever threw it. It stays when its owner is gone, and any grappler may climb it. */
export interface Line { by: string; on: string | number; hook: V3; foot: V3; flanking: number; /** let down on the inside of a wall */ down?: true; gone?: 'cut' | 'loose' }
function holds(us: Units, l: Line) {
  const S = us.sim;
  if (typeof l.on === 'number') return S.courtHandles.has(l.on) || !!S.fortress?.grappleStone(l.on);
  const b = S.body(l.on);
  return !!b && !b.gone && Math.abs(nearest(S, b, l.hook)[1] - l.hook[1]) < .4;
}
const lineOf = (us: Units, u: Person) => us.lines.get(u.mem.line as string);
/** Everybody else hanging on the same rope. */
const climbers = (us: Units, u: Person) => us.list.filter(o => o !== u && !o.b.gone && o.mem.ride && o.mem.step === 'rope' && o.mem.line === u.mem.line);
/** How many share one rope at a time, how near it must hang, how much room they leave each other on it, and how long one hangs below a crowded edge. */
const SHARE = 3, BESIDE = 8, ROOM = 1.6, HANG = 240, /** no two ropes hang closer together than this */ APART = 2.4;
/** Those on their way to a rope, throwing one or climbing it. */
const roping = (us: Units, u: Person) => us.list.filter(o => o !== u && o.type === 'stealthGrappler' && o.side === u.side && able(o) && (o.mem.step === 'sneak' || o.mem.step === 'cast' || o.mem.step === 'rope'));
const within = (o: Person, h: V3, r: number) => Math.hypot(+o.mem.hx! - h[0], +o.mem.hz! - h[2]) < r;
const toBell = (us: Units, x: number, z: number) => Math.hypot(x - us.sim.s.bell[0], z - us.sim.s.bell[2]);
/** A rope that already hangs close by. Climbing it saves the hook for the next wall. */
function hanging(us: Units, u: Person, full = false): Line | null {
  const n = us.sim.nav, m = u.mem, mates = roping(us, u); let best: Line | null = null, least = full ? 60 : m.hookSpent ? 40 : BESIDE;
  for (const l of us.lines.values()) {
    if (l.gone || l.down || us.find(l.by)?.side === 'home' || Math.abs(l.foot[1] - us.feet(u)) > .65) continue;
    if (m.past && toBell(us, l.hook[0], l.hook[2]) > toBell(us, u.x, u.z)) continue;
    const c = n.node(l.foot[0], l.foot[2], l.foot[1]), users = mates.filter(o => within(o, l.hook, APART)).length, d = Math.hypot(l.foot[0] - u.x, l.foot[2] - u.z) + (full || m.hookSpent ? users * 4 : 0);
    if (d >= least || c < 0 || us.war.comp[c] !== us.war.at(u)) continue;
    if (us.list.some(o => o.side !== u.side && able(o) && Math.hypot(o.x - l.hook[0], us.feet(o) - l.hook[1], o.z - l.hook[2]) < SPOT + .2)) continue;
    if (!full && !m.hookSpent && users >= SHARE) continue;
    best = l; least = d;
  }
  return best;
}
function take(u: Person, l: Line) {
  const m = u.mem; m.line = l.by; m.flanking = l.flanking; m.deep = undefined;
  [m.hx, m.hy, m.hz] = l.hook; [m.fx, m.fy, m.fz] = l.foot;
}
function board(us: Units, u: Person, l: Line) {
  const m = u.mem; us.go(u, null); m.on = l.on; m.sawn = 0; m.dir = 0; m.hung = 0; m.aside = 0; m.back = 0;
  u.yaw = Math.atan2(l.hook[0] - u.x, l.hook[2] - u.z); lift(u); m.job = 'own'; step(us, u, 'rope'); m.top = l.hook[1] + u.hh + u.r + .03;
}
/** Smoke against the archers: on the ground around those who wait, or up on the wall just before she climbs in over it. One cloud does for everybody there. */
function cover(us: Units, u: Person) {
  const S = us.sim, t = S.tick, m = u.mem, up = m.step === 'rope'; if (m.smokeEnd || m.dir === -1 || (t + u.i) % 10) return;
  const left = +m.top! - u.y; if (up && (left > 2.6 || left < .4)) return;
  const at: V3 = up ? [+m.hx!, +m.hy! + .1, +m.hz!] : [u.x, us.feet(u) + .45, u.z];
  if (S.shots.clouds.some(c => t - c.start < 5 * HZ && Math.hypot(c.origin[0] - at[0], c.origin[1] - at[1], c.origin[2] - at[2]) < 3)) return;
  if (!us.list.some(o => o.side !== u.side && able(o) && isBow(o.type) && far(o, u) < 20 && S.shots.visible(us.eye(o), us.eye(u)))) return;
  m.smokeEnd = t + 2 * HZ; m.inSmoke = 1; [m.smokeX, m.smokeY, m.smokeZ] = [u.x, u.y, u.z]; releaseSmoke(S, u.id, at, true);
}
/** Up on the wall she makes room for whoever comes up the same rope. */
function aside(us: Units, u: Person): boolean {
  const n = us.sim.nav, t = us.sim.tick, m = u.mem;
  if (m.aside) {
    if (t < Number(m.aside) && !us.arrived(u, .15) && !us.foe(u, 1.35)) { busy(u); u.face = null; us.note(u, 'fight', 'Making room at the rope'); return true; }
    m.aside = 0; us.go(u, null); return false;
  }
  if (m.throwing || (t + u.i) % 12 || Math.hypot(u.x - +m.hx!, u.z - +m.hz!) > 1 || !us.list.some(o => o !== u && able(o) && o.mem.line === m.line && (o.mem.step === 'rope' && o.mem.dir !== -1 || o.mem.step === 'sneak' && Math.hypot(o.x - +m.fx!, o.z - +m.fz!) < 4))) return false;
  if (!n.tall) { n.tall = true; us.sim.refresh(); return false; }
  const here = us.cell(u); if (here < 0) return false;
  for (const r of [1.5, 2.3, 3.1, 1.1]) for (let k = 0; k < 16; k++) {
    const c = n.node(u.x + Math.sin(k * Math.PI / 8) * r, u.z + Math.cos(k * Math.PI / 8) * r, us.feet(u)); if (c < 0 || n.blocked[u.size][c] || Math.abs(n.height[c] - us.feet(u)) > .5 || !n.clear(here, c, u.size)) continue;
    const p = { x: n.x(c), z: n.z(c) }; if (Math.hypot(p.x - +m.hx!, p.z - +m.hz!) < 1 || us.list.some(o => o !== u && able(o) && far(o, p) < .8 && Math.abs(o.y - u.y) < 1.4)) continue;
    m.aside = t + 150; u.seat = null; us.go(u, { x: p.x, y: n.height[c], z: p.z, r: .1, why: 'Making room at the rope' }, { fear: 0, links: false }); busy(u); return true;
  }
  return false;
}

/** Look ahead along the actual route. A defended rise or a queue at a
 * narrow opening is worth spending the hook on, a crowd in a field isn't.
 * Behind nobody but her own mates she waits, if defenders hold a place farther on: she will want the hook there. */
function choke(us: Units, u: Person): V3 | null {
  const n = us.sim.nav, feet = us.feet(u);
  const nearby = us.list.filter(o => o !== u && able(o) && !o.mem.ride && far(o, u) < (o.side === u.side ? 15 : 24));
  if (nearby.length < 2) return null; let queue: V3 | null = null;
  for (let i = u.pi; i < Math.min(u.path.length, u.pi + 110); i += 3) {
    const c = u.path[i], x = n.x(c), z = n.z(c), y = n.height[c];
    const crowd = nearby.filter(o => Math.abs(us.feet(o) - y) < 1.4 && Math.hypot(o.x - x, o.z - z) < 2.2);
    const held = crowd.some(o => o.side !== u.side), close = i < u.pi + 52; if (crowd.length < 2 || !held && (queue || !close || crowd.length < 3)) continue;
    const end = u.path[Math.min(i + 18, u.path.length - 1)];
    const dx = n.x(end) - x, dz = n.z(end) - z, d = Math.hypot(dx, dz);
    if (!d) continue;
    const narrow = [-1, 1].every(k => {
      const a = n.node(x + k * dz * 2.6 / d, z - k * dx * 2.6 / d, y);
      return a < 0 || n.blocked[u.size][a] || Math.abs(n.height[a] - y) > STEP;
    });
    if (narrow || Math.max(y, n.height[end]) - feet > 1.1) { if (held) return close ? [x, y, z] : null; queue = [x, y, z]; }
  }
  return queue;
}

/** How far to either side she looks for a way round a crowd, and how close to a pike is within its reach. */
const ROUND = 12, PIKE = 4.6;
/** Somewhere to throw the hook: an edge high up with nobody close by, and the ground under it. */
function hold(us: Units, u: Person, flank: V3 | null, inner = false): { hook: V3; foot: V3 } | null {
  const S = us.sim, n = S.nav, comp = us.war.at(u), marks: V3[] = [], d = inner ? toBell(us, u.x, u.z) : Infinity, onward = (p: V3) => toBell(us, p[0], p[2]) < d; // never back to a wall she has left behind
  if (flank) {
    // Sample both shoulders of the approach, including permanent court edges.
    for (const rim of S.fortress?.grappleTops(flank[0], flank[2]) ?? []) {
      if (Math.hypot(rim[0] - flank[0], rim[2] - flank[2]) < ROUND) marks.push(rim);
    }
    for (let i = 0; i < 16; i++) for (const r of [3.5, 5.5, 8, 10.5]) {
      const x = flank[0] + r * Math.sin(i * Math.PI / 8), z = flank[2] + r * Math.cos(i * Math.PI / 8);
      const h = under(us, x, us.feet(u) + 7.2, z, 6.1);
      if (h && anchor(us, [x, h.y, z], true) !== null) marks.push([x, h.y, z]);
    }
  } else {
    for (const o of us.list) if (o.side !== u.side && able(o) && upThere(us, o) && far(o, u) < 24) marks.push([o.x, us.feet(o), o.z]);
    marks.sort((a, b) => Math.hypot(a[0] - u.x, a[2] - u.z) - Math.hypot(b[0] - u.x, b[2] - u.z)); marks.length = Math.min(marks.length, 6);
    // the top of any wall in the way will do too, the nearest first
    const tops: V3[] = []; if (!us.war.reach(u)) for (const b of S.bodies) if (!b.gone && !b.frame && !b.shifted && b.side !== 'raid' && !isRoof(b) && (b.kind === 'board' || b.kind === 'stone')) { const p = S.pos(b), y = p[1] + Math.min(...b.dims) / 2; if (y > 1.3 && y < 6.5 && Math.hypot(p[0] - u.x, p[2] - u.z) < 20 && Math.abs((under(us, p[0], y + .5, p[2], .6)?.y ?? 99) - y) < .06 && onward(p)) tops.push([p[0], y, p[2]]); }
    marks.push(...tops.sort((a, b) => Math.hypot(a[0] - u.x, a[2] - u.z) - Math.hypot(b[0] - u.x, b[2] - u.z)).slice(0, 10));
    // farther along the same wall as well: right beside a sentry is no place to come up
    for (const m of [...marks]) for (let k = 0; k < 8; k++) for (const d of [1.5, 2.6]) { const x = m[0] + Math.sin(k * Math.PI / 4) * d, z = m[2] + Math.cos(k * Math.PI / 4) * d, h = under(us, x, m[1] + .6, z, 1.1); if (h && Math.abs(h.y - m[1]) < .3) marks.push([x, h.y, z]); }
    // Check the fort itself even when there are no sentries to aim at.
    if (S.fortress && !us.war.reach(u)) {
      const rims = S.fortress.grappleTops(u.x, u.z).filter(onward);
      marks.push(...rims.sort((a, b) => Math.hypot(a[0] - u.x, a[2] - u.z) - Math.hypot(b[0] - u.x, b[2] - u.z)).slice(0, 24));
    }
  }
  const all: { hook: V3; foot: V3; s: number }[] = [], mates = roping(us, u);
  for (const m of marks) if (onward(m)) for (let k = 0; k < 16; k++) {
    const dx = Math.sin(k * Math.PI / 8), dz = Math.cos(k * Math.PI / 8); let edge = -1;
    for (let d = .15; d < 4; d += .15) { const h = under(us, m[0] + dx * d, m[1] + .6, m[2] + dz * d, 1.1); if (!h || Math.abs(h.y - m[1]) > .45) { edge = h && h.y > m[1] + .45 ? -1 : d - .15; break; } }
    if (edge < 0) continue; const hook: V3 = [m[0] + dx * edge, m[1], m[2] + dz * edge], foot: V3 = [0, 0, 0]; let c = -1;
    for (let d = .4; d < 1.3; d += .1) { foot[0] = hook[0] + dx * d; foot[2] = hook[2] + dz * d; c = n.cell(foot[0], foot[2]); if (c >= 0 && !n.blocked[u.size][c] && us.war.comp[c] === comp) break; }
    if (c < 0 || n.blocked[u.size][c] || us.war.comp[c] !== comp || m[1] - n.height[c] < 1.2 || m[1] - n.height[c] > 7) continue;
    if (us.list.some(o => o.side !== u.side && able(o) && Math.hypot(o.x - hook[0], o.y - o.hh - o.r - hook[1], o.z - hook[2]) < SPOT + .2)) continue;
    if (flank) {
      const landing = n.node(hook[0] - dx * 1.1, hook[2] - dz * 1.1, m[1]);
      if (landing < 0 || !us.war.open[u.size][landing] || Math.abs(n.height[landing] - m[1]) > 1.55) continue;
      const side = Math.hypot(hook[0] - flank[0], hook[2] - flank[2]);
      if (side < 2.6 || m[1] < flank[1] - .5 || side > ROUND || us.list.some(o => o.side !== u.side && o.type === 'pikeman' && able(o) && Math.abs(us.feet(o) - m[1]) < 2 && far(o, { x: hook[0], z: hook[2] }) < PIKE) || Math.abs(n.height[c] - us.feet(u)) > .65) continue;
      const vx = foot[0] - u.x, vz = foot[2] - u.z;
      const along = clamp(((flank[0] - u.x) * vx + (flank[2] - u.z) * vz) / (vx * vx + vz * vz + .001), 0, 1);
      if (Math.hypot(u.x + along * vx - flank[0], u.z + along * vz - flank[2]) < 1.7) continue;
      if (us.list.some(o => o !== u && able(o) && !roping(us, u).includes(o) && Math.hypot(o.x - hook[0], o.z - hook[2]) < 1.8)) continue;
    }
    if (mates.length && mates.filter(o => within(o, hook, APART)).length >= SHARE) continue; // enough of them there: farther along the wall
    if (anchor(us, hook, !!flank) === null || !S.shots.sees([foot[0], n.height[c] + 1.2, foot[2]], [foot[0], m[1] + .2, foot[2]])) continue;
    foot[1] = n.height[c];
    all.push({ hook, foot, s: Math.hypot(foot[0] - u.x, foot[2] - u.z) + edge * .6 });
  }
  // rather a longer walk to a wall with a way down on the other side than one she would only have to climb back down again
  all.sort((a, b) => a.s - b.s); const first = all[0]; if (!first || !inner && us.war.reach(u)) return first ?? null; const tried: V3[] = [];
  for (const k of all) {
    if (k.s > first.s + DETOUR || tried.length >= 6) break; if (tried.some(p => Math.hypot(p[0] - k.hook[0], p[1] - k.hook[1], p[2] - k.hook[2]) < 2)) continue; tried.push(k.hook);
    const c = n.node(k.hook[0] - (k.foot[0] - k.hook[0]) * .3, k.hook[2] - (k.foot[2] - k.hook[2]) * .3, k.hook[1]); // Castle navigation uses the walk beneath the raised battlement stones.
    if (c >= 0 && Math.abs(n.height[c] - k.hook[1]) < (S.fortress ? .7 : .3) && wayIn(us, u, c, comp, false, LET)) return k;
  }
  return inner ? null : first;
}
/** On her belly nobody sees her from farther off than an arm's length. */
export const unseen = (o: Person, from: { x: number; z: number }) => o.mem.sly === 1 && far(o, from) > SPOT;
const shown = (us: Units, u: Person) => { u.mem.sly = 0; u.mem.seen = us.sim.tick; };
const fly = (us: Units, u: Person, what: 'hook', to: V3) => us.sim.shots.toss(u.id, u.side, us.eye(u), to, .7, what);
/** How far from the wall she hangs, and how much of the climb is left when her hands are on the edge and she pushes herself up on it. */
const OFF = .55, PRESS = 1.45;
/** From no higher than this she lets go and turns over backwards, and how fast she pushes herself up and off for it. */
const FLIP = 2.4, HOP = 1.6;
/** Off the rope she let down, and inside: the outside of the first wall is still where she came from. */
function gotIn(us: Units, u: Person) { const m = u.mem; m.let = null; m.shun = null; m.line = null; m.dir = 0; [m.fx, m.fz] = [m.ofx!, m.ofz!]; m.on = null; m.inside = m.past = 1; m.look = 0; step(us, u, 'inside'); return true; }
export function grapple(us: Units, u: Person): boolean {
  const S = us.sim, t = S.tick, m = u.mem, away = u.state === 'retreat'; let s = m.step as string | undefined;
  if ((s === 'rope' || s === 'flip' || s === 'drop' || s === 'leap') && !m.ride) { s = undefined; m.step = null; m.retry = t + 240; } // she fell off it
  if (s === 'flip') { // the way out is even, a little quicker at first, or she would brush the edge
    const g = S.T.gravity, h = +m.fall!, all = Math.round((HOP + Math.sqrt(HOP * HOP + 2 * g * h)) / g * HZ), k = t - Number(m.from), c = Math.min(1, k / all), w = 1 - (1 - c) ** 1.6, at = k / HZ; u.pose = DOES.flip; u.poseT = c * .499; us.note(u, 'ladder', 'Letting go of the wall');
    place(u, [mix(+m.ax!, +m.bx!, w), Math.max(+m.ay! - h, +m.ay! + HOP * at - g * at * at / 2), mix(+m.az!, +m.bz!, w)]); if (c < 1) return true; land(us, u); if (m.let) return gotIn(us, u); step(us, u, 'alight'); return true;
  }
  if (s === 'drop') { // over the edge and down inside, feet first
    const g = S.T.gravity, h = +m.fall!, all = Math.round((SPRING + Math.sqrt(SPRING * SPRING + 2 * g * h)) / g * HZ), k = t - Number(m.from), c = Math.min(1, k / all), w = 1 - (1 - c) ** 1.6, at = k / HZ; u.yaw += wrap(Math.atan2(+m.bx! - +m.ax!, +m.bz! - +m.az!) - u.yaw) * .3; u.pose = 0; u.poseT = 0; us.note(u, 'fight', 'Dropping inside');
    place(u, [mix(+m.ax!, +m.bx!, w), Math.max(+m.ay! - h, +m.ay! + SPRING * at - g * at * at / 2), mix(+m.az!, +m.bz!, w)]); if (c < 1) return true; land(us, u); m.on = null; m.inside = m.past = 1; m.look = 0; step(us, u, 'inside'); return true;
  }
  if (s === 'top' || s === 'edge') { // pushed off the wall: she goes on from where she came down
    const y = us.feet(u), was = Number(m.stood ?? y); m.stood = Math.max(y, was);
    if (was - y > 1) { m.stood = null; m.let = null; u.seat = null; us.go(u, null); if (us.war.at(u) === us.war.ground(+m.fx!, +m.fz!)) { m.step = null; m.line = null; m.retry = t + 120; return false; } m.inside = m.past = 1; m.look = 0; step(us, u, 'inside'); return true; }
  } else m.stood = null;
  if (s === 'leap') {
    const all = 34, c = Math.min(1, (t - Number(m.from)) / all); u.yaw += wrap(Math.atan2(+m.bx! - +m.ax!, +m.bz! - +m.az!) - u.yaw) * .3; u.pose = 0; u.poseT = 0; us.note(u, 'fight', 'Leaping to the next wall');
    place(u, [mix(+m.ax!, +m.bx!, c), mix(+m.ay!, +m.by!, c) + 2.4 * c * (1 - c), mix(+m.az!, +m.bz!, c)]); if (c < 1) return true; land(us, u); m.look = 0; step(us, u, 'top'); return true;
  }
  if (s === 'inside') { // a moment to straighten up, then on to the next edge, the gate or the bell
    const k = t - Number(m.from); if (k < RISE && !us.foe(u, 1.35)) { busy(u); us.root(u); u.pose = DOES.flip; u.poseT = .5 + .49 * k / RISE; us.note(u, 'fight', 'Down inside the wall'); return true; }
    const outer = us.war.ground(+m.fx!, +m.fz!), mine = us.war.at(u), near = winches(us, u, outer).filter(k => us.war.comp[k.c] === mine && Math.hypot(S.nav.x(k.c) - u.x, S.nav.z(k.c) - u.z) < ERRAND)[0];
    if (near) { m.gate = near.b.id; m.cx = S.nav.x(near.c); m.cz = S.nav.z(near.c); step(us, u, 'gate'); }
    else if (us.war.reach(u)) { m.step = null; m.retry = t + 9e5; return false; }
    else if (nextWall(us, u)) return true;
    else step(us, u, 'top'); return true;
  }
  if (away && s === 'gate') { m.step = null; m.winds = 0; }
  if (s === 'gate' && !away) {
    const b = S.body(m.gate as string); if (!b || b.gone || S.gateOpen(b.id) > .1 || t - Number(m.from) > 1200) { m.step = null; m.retry = t + (us.war.reach(u) ? 9e5 : 600); return false; }
    if (us.foe(u, 1.35)) { m.winds = 0; return false; } busy(u); const d = Math.hypot(+m.cx! - u.x, +m.cz! - u.z); m.sly = 0;
    if (d > .45) { m.winds = 0; us.go(u, { x: +m.cx!, z: +m.cz!, r: .2, why: 'Going to open the gate' }, { fear: 0 }); u.face = null; us.note(u, 'seek', `Going to open ${label(b.id)}`); return true; }
    us.root(u); u.face = S.pos(b); m.winds = Number(m.winds ?? 0) + 1; u.pose = ANIM.repair; u.poseT = Number(m.winds) % 50 / 50; us.note(u, 'breach', `Opening ${label(b.id)} from inside`);
    if (m.winds === 1) S.emit('chop', u.id, `${label(u.id)} is at the winch of ${label(b.id)}`, S.pos(b), { other: b.id });
    if (Number(m.winds) >= WINCH) { m.opened = 1; S.driveGate({ id: b.id, open: true }); m.step = null; m.retry = t + 9e5; } return true;
  }
  if (s === 'alight') { const k = t - Number(m.from); if (k >= TAKES.alight || us.foe(u, 1.35)) { m.step = null; m.dir = 0; m.retry = t + ([...us.lines.values()].some(l => l.down && !l.gone) ? 300 : 9e5) /* others have found a way in */; return false; } busy(u); us.root(u); u.pose = DOES.flip; u.poseT = .5 + .49 * k / TAKES.alight; us.note(u, 'ladder', 'Back on the ground'); return true; }
  if (away && s !== 'rope') { if (s === 'edge' || s === 'inside') { m.step = null; m.retry = t + 9e5; } m.sly = 0; return false; }
  const near = us.list.some(o => o.side !== u.side && able(o) && far(o, u) < SPOT && Math.abs(o.y - u.y) < 1.4);
  if (s === 'cast') {
    cover(us, u);
    busy(u); us.root(u); const k = deed(us, u, DOES.cast, TAKES.cast), hook: V3 = [+m.hx!, +m.hy!, +m.hz!]; u.face = hook; if (k === 1) shown(us, u);
    if (k === Math.round(TAKES.cast * HIT)) { m.hookSpent = 1; fly(us, u, 'hook', hook); S.emit('climb', u.id, `${label(u.id)} threw a hook up to the wall`, us.at(u)); }
    if (k >= TAKES.cast + 12) { const on = anchor(us, hook, !!m.flanking); if (on === null) { m.step = null; m.retry = t + 200; return true; } const l: Line = { by: u.id, on, hook, foot: [+m.fx!, +m.fy!, +m.fz!], flanking: Number(m.flanking) }; us.lines.set(u.id, l); m.line = u.id; board(us, u, l); }
    us.note(u, 'ladder', 'Throwing a hook'); return true;
  }
  if (s === 'rope') {
    cover(us, u);
    const hook: V3 = [+m.hx!, +m.hy!, +m.hz!], down = m.dir === -1, ground = +m.fy! + u.hh + u.r + .03, v0 = CLIMB * u.limp / HZ, out = Math.atan2(hook[0] - +m.fx!, hook[2] - +m.fz!); u.yaw = out;
    if (down && u.y - ground < FLIP && u.y - ground > 1.1) { // room behind her to come down in?
      for (const d of [1.35, 1]) { const x = hook[0] - Math.sin(out) * d, z = hook[2] - Math.cos(out) * d, c = S.nav.cell(x, z); if (c < 0 || S.nav.blocked[u.size][c] || Math.abs(S.nav.height[c] - (ground - u.hh - u.r)) > .3 || !S.shots.sees([x, ground, z], [x, u.y + .6, z])) continue; [m.ax, m.ay, m.az] = [u.x, u.y, u.z]; m.bx = x; m.bz = z; m.fall = u.y - ground; step(us, u, 'flip'); return true; }
    }
    const above = down ? [] : climbers(us, u).filter(o => o.y > u.y || o.y === u.y && o.i < u.i), crowded = !down && Number(m.hung) < HANG && us.list.some(o => o !== u && able(o) && !o.mem.ride && Math.abs(us.feet(o) - hook[1]) < .8 && Math.hypot(o.x - hook[0] - Math.sin(out) * .3, o.z - hook[2] - Math.cos(out) * .3) < .6);
    if (!down && u.y >= +m.top! - .02) { // up on the edge and in
      const y = +m.top! - u.hh - u.r, deep = m.deep ??= [.5, .35, .2].find(k => Math.abs((under(us, hook[0] + Math.sin(out) * (k + .1), y + .5, hook[2] + Math.cos(out) * (k + .1), 1)?.y ?? 99) - y) < .15) ?? .1; // no farther than the wall is thick
      const d = Math.hypot(u.x - (hook[0] + Math.sin(out) * +deep), u.z - (hook[2] + Math.cos(out) * +deep)); u.pose = DOES.rope; u.poseT = .9 + .09 * clamp(1 - d / (OFF + +deep), 0, 1);
      if (d < .04) { land(us, u); step(us, u, 'top'); us.note(u, 'fight', 'Over the wall'); return true; }
      const q = Math.min(d, .9 / HZ); place(u, [u.x + Math.sin(out) * q, +m.top!, u.z + Math.cos(out) * q]); return true;
    }
    const y = down ? Math.max(ground, u.y - v0 * 1.7) : Math.max(u.y, Math.min(+m.top! - (crowded ? PRESS : 0), u.y + v0, ...above.map(o => o.y - ROOM))); if (crowded && y === u.y) m.hung = Number(m.hung) + 1; { const q = 1 - .2 * u.limp; place(u, [hook[0] - Math.sin(out) * OFF + (u.x - hook[0] + Math.sin(out) * OFF) * q, y, hook[2] - Math.cos(out) * OFF + (u.z - hook[2] + Math.cos(out) * OFF) * q]); } u.pose = DOES.rope; const rise = +m.top! - y; u.poseT = rise < PRESS ? .8 + .099 * (1 - rise / PRESS) : (y * .62 % 1 + 1) % 1 * .78; us.note(u, 'ladder', down ? 'Going back down the rope' : 'Climbing the rope');
    if (down && y <= ground + .01) { land(us, u); if (m.let) return gotIn(us, u); m.step = null; m.dir = 0; m.retry = t + ([...us.lines.values()].some(l => l.down && !l.gone) ? 300 : 9e5) /* others have found a way in */; } return true;
  }
  if (s === 'edge') { // along the wall to where she can let herself down
    if (us.foe(u, 1.35, o => o.state !== 'retreat') || t - Number(m.from) > (m.let && us.lines.get(m.let as string) && !u.ok ? 300 : m.let ? 900 : 420)) { us.go(u, null); if (m.let && !us.foe(u, 1.35)) m.shun = m.let; m.let = null; m.look = t + 90; step(us, u, 'top'); return true; }
    const n = S.nav, y = us.feet(u), d = Math.hypot(+m.tx! - u.x, +m.tz! - u.z); busy(u); m.sly = 0; u.face = null;
    if (d > .2 && !u.ok && t - Number(m.from) > 45) { // the map has no path along a wall this thin: she edges along it
      const X = (+m.tx! - u.x) / d, Z = (+m.tz! - u.z) / d, on = (k: number) => Math.abs((under(us, u.x + X * k, y + .4, u.z + Z * k, 1)?.y ?? 99) - y) < .25, q = 1.1 / HZ;
      if (on(Math.min(d, .25)) && !us.list.some(o => o !== u && !o.b.gone && Math.abs(o.y - u.y) < 1 && (o.x - u.x) * X + (o.z - u.z) * Z > 0 && far(o, u) < .75)) { us.go(u, null); us.root(u); u.path = []; u.ok = false; place(u, [u.x + X * q, u.y, u.z + Z * q]); us.note(u, 'fight', 'Edging along the wall'); return true; }
    }
    if (d > (m.let ? .45 : .2)) { us.go(u, { x: +m.tx!, z: +m.tz!, y: +m.ty!, r: .1, why: 'Going to drop inside' }, { fear: 0, links: false }); us.note(u, 'fight', 'Looking for a way down inside'); return true; }
    if (m.let) {
      us.go(u, null); us.root(u); let l = us.lines.get(m.let as string); if (l?.gone) { m.let = null; step(us, u, 'top'); return true; }
      if (us.list.some(o => o !== u && !o.b.gone && o.mem.ride && o.mem.line === m.let && u.y - o.y < ROOM)) { us.note(u, 'wait', 'Waiting for a turn on the rope'); return true; }
      if (!l) { const own = lineOf(us, u); if (!own || own.gone || Math.hypot(own.hook[0] - u.x, own.hook[2] - u.z) > 6) m.hookSpent = 1; us.lines.set(m.let as string, l = { by: m.let as string, on: m.onto as string | number, hook: [+m.kx!, +m.ky!, +m.kz!], foot: [+m.jx!, +m.jy!, +m.jz!], flanking: 0, down: true }); }
      fly(us, u, 'hook', l.hook); [m.ofx, m.ofz] = [m.fx!, m.fz!]; m.line = m.let; [m.hx, m.hy, m.hz] = l.hook; [m.fx, m.fy, m.fz] = l.foot; board(us, u, l); m.dir = -1; m.top = Math.max(+m.top!, u.y); S.emit('climb', u.id, `${label(u.id)} is letting down a rope inside the wall`, us.at(u)); return true;
    }
    us.go(u, null); us.root(u); u.path = []; const x = +m.bx!, z = +m.bz!, c = n.node(x, z, +m.by!), ground = n.height[c], fall = y - ground, over = y + .9;
    if (c < 0 || n.blocked[u.size][c] || fall < STEP || fall > DROP + .05 || !S.shots.sees([u.x, over, u.z], [x, over, z]) || !S.shots.sees([x, over, z], [x, ground + .1, z])) { m.look = t + 60; step(us, u, 'top'); return true; }
    [m.ax, m.ay, m.az] = [u.x, ground + u.hh + u.r + .03 + fall, u.z]; m.fall = fall; lift(u); m.job = 'own'; step(us, u, 'drop'); S.emit('climb', u.id, `${label(u.id)} is dropping down inside the wall`, us.at(u)); return true;
  }
  if (s === 'top') {
    if (u.b.rb.linvel().y < -.8) { m.throwing = null; m.ready = t + 25; busy(u); us.root(u); u.pose = DOES.rope; u.poseT = .997; us.note(u, 'fight', 'Dropping inside'); return true; } // no knives on the way down
    return aside(us, u) || knives(us, u);
  }
  if (u.side === 'home') return knives(us, u);
  // on the way there: upright while nobody is about, then on elbows and knees
  if (m.throwing || m.evadeUntil || near || m.job === 'fight') {
    if (s === 'sneak') m.step = null;
    shown(us, u);
    return knives(us, u, true);
  }
  const seen = t - Number(m.seen ?? -999) < 150, danger = us.list.some(o => o.side !== u.side && able(o) && far(o, u) < 15);
  if (s !== 'sneak') {
    if (m.hookSpent && !us.lines.size && !roping(us, u).length || t < Number(m.retry ?? 0)) return knives(us, u, true);
    const open = us.war.reach(u);
    if (open && !u.path.length && u.plannedAt < 0) return false;
    m.retry = t + 90;
    const flank = open ? choke(us, u) : null;
    const l = hanging(us, u), needs = !open || !!flank, h = m.hookSpent || l && needs ? null : hold(us, u, flank, !!m.past), busyOne = l || h || !needs ? null : hanging(us, u, true);
    if (l && (needs || h)) take(u, l);
    else if (h) aim(us, u, h, !!flank);
    else if (busyOne) take(u, busyOne); // no room anywhere else: she waits her turn
    else if (flank && m.hookSpent && Math.hypot(flank[0] - u.x, flank[2] - u.z) < 7 && t - Number(m.awaits ?? t) < 12 * HZ && roping(us, u).some(o => o.mem.flanking && far(o, u) < 16)) { m.awaits ??= t; if (knives(us, u, true)) return true; m.retry = t + 20; busy(u); us.go(u, null); us.root(u, 21); us.note(u, 'wait', 'Waiting for a rope round the side'); return true; }
    else return knives(us, u, true);
    m.inside = 0; m.look = 0; step(us, u, 'sneak');
  }
  if (!m.line && (!((t + u.i) % 20) || Math.hypot(u.x - +m.fx!, u.z - +m.fz!) < .4)) { const l = hanging(us, u); if (l) take(u, l); }
  const line = m.line ? lineOf(us, u) : undefined; if (m.line && (!line || line.gone)) { m.step = null; m.line = null; m.retry = t + 30; return false; }
  busy(u); m.sly = +(danger && !seen); const gap = Math.hypot(u.x - +m.fx!, u.z - +m.fz!), ahead = line ? us.list.filter(o => o !== u && able(o) && o.mem.step === 'sneak' && o.mem.line === m.line && Math.hypot(o.x - +m.fx!, o.z - +m.fz!) < gap).length : 0;
  if (gap < 3) cover(us, u);
  if (ahead && gap < 1 + ahead * .7) { us.go(u, null); us.root(u); u.face = line!.hook; u.pose = m.sly ? DOES.crawl : 0; us.note(u, 'wait', 'Waiting for a turn on the rope'); if (t - Number(m.from) > 2400) { m.step = null; m.line = null; m.retry = t + 300; } return true; }
  us.go(u, { x: +m.fx!, y: +m.fy!, z: +m.fz!, r: ahead ? .8 + ahead * .7 : .2, why: 'Creeping to the wall' }, {}); u.face = null;
  us.note(u, 'seek', line ? `Going to ${line.by === u.id ? 'the' : label(line.by) + "'s"} rope` : m.flanking ? 'Flanking the crowd by rope' : m.sly ? 'Creeping up unseen' : 'Making for the wall'); if (m.sly) { u.pose = DOES.crawl; u.slow = Math.min(u.slow, .55); }
  if (Math.hypot(u.x - +m.fx!, u.z - +m.fz!) < .4) { us.go(u, null); if (us.list.some(o => o.side !== u.side && able(o) && Math.hypot(o.x - +m.hx!, o.z - +m.hz!) < SPOT)) { us.root(u); u.pose = m.sly ? DOES.crawl : 0; us.note(u, 'wait', 'Waiting for the sentry to pass'); if (t - Number(m.from) > 1500) { m.step = null; m.line = null; } return true; }
    if (line) {
      if (climbers(us, u).some(o => o.mem.dir === -1 || o.y - u.y < ROOM)) { us.root(u); u.face = line.hook; us.note(u, 'wait', 'Waiting for a turn on the rope'); return true; }
      board(us, u, line); S.emit('climb', u.id, `${label(u.id)} is climbing ${line.by === u.id ? 'back up the' : label(line.by) + "'s"} rope`, us.at(u), { line: line.by }); return true;
    }
    if (us.list.some(o => o !== u && able(o) && o.side === u.side && o.mem.step === 'cast' && within(o, [+m.hx!, 0, +m.hz!], APART))) { us.root(u); us.note(u, 'wait', 'Waiting for the rope'); return true; }
    step(us, u, 'cast'); }
  else if (t - Number(m.from) > 2400 || (u.plannedAt > 0 && !u.ok && t - Number(m.from) > 200)) { m.step = null; m.line = null; m.retry = t + 300; m.sly = 0; return false; }
  return true;
}
function aim(us: Units, u: Person, h: { hook: V3; foot: V3 }, flank: boolean) {
  const m = u.mem, o = roping(us, u).find(o => within(o, h.hook, APART) && Math.abs(+o.mem.fy! - h.foot[1]) < .3); // the same spot as whoever is on the way there, so that one rope will do
  if (o) h = { hook: [+o.mem.hx!, +o.mem.hy!, +o.mem.hz!], foot: [+o.mem.fx!, +o.mem.fy!, +o.mem.fz!] };
  m.line = null; m.flanking = +flank; m.deep = undefined; [m.hx, m.hy, m.hz] = h.hook; [m.fx, m.fy, m.fz] = h.foot; }
/** The longest way down a rope, and the widest gap between two wall tops she leaps, measured from where she stands to where she lands. */
const LET = 7, LEAP = 3;
/** Something to let herself down by from where she is: the rope she came up on, one that hangs inside already, or the hook she still has. */
const canLet = (us: Units, u: Person) => { const own = lineOf(us, u); return !u.mem.hookSpent || !!own && !own.gone && Math.hypot(own.hook[0] - u.x, own.hook[2] - u.z) < 6 || [...us.lines.values()].some(l => l.down && !l.gone && Math.abs(l.hook[1] - us.feet(u)) < .5 && Math.hypot(l.hook[0] - u.x, l.hook[2] - u.z) < 8); };
/** Down inside by rope where it is too deep to jump. The others who come this way use the same one. */
function letDown(us: Units, u: Person, way: { a: number; b: number }): boolean {
  const n = us.sim.nav, m = u.mem, y = n.height[way.a], a: V3 = [n.x(way.a), y, n.z(way.a)], b: V3 = [n.x(way.b), n.height[way.b], n.z(way.b)];
  const own = lineOf(us, u), canHang = !m.hookSpent || !!m.shun /* no way along to the others' rope: they pass her a spare one */ || !!own && !own.gone && Math.hypot(own.hook[0] - u.x, own.hook[2] - u.z) < 6;
  let l = [...us.lines.values()].find(l => l.down && !l.gone && l.by !== m.shun && Math.abs(l.hook[1] - y) < .5 && us.war.comp[n.node(l.foot[0], l.foot[2], l.foot[1])] === us.war.comp[way.b] && Math.hypot(l.hook[0] - u.x, l.hook[2] - u.z) < (us.list.some(o => o !== u && o.mem.let === l.by) && canHang ? 1.5 : 8));
  if (!l) {
    if (!canHang) return false; const d = Math.hypot(b[0] - a[0], b[2] - a[2]), X = (b[0] - a[0]) / d, Z = (b[2] - a[2]) / d; let k = 0; while (k < d && Math.abs((under(us, a[0] + X * (k + .05), y + .4, a[2] + Z * (k + .05), 1)?.y ?? 99) - y) < .2) k += .05;
    const hook: V3 = [a[0] + X * k, y, a[2] + Z * k], foot: V3 = [hook[0] + X * OFF, b[1], hook[2] + Z * OFF], on = anchor(us, [hook[0] - X * .1, y, hook[2] - Z * .1], true); if (k >= d || on === null) return false;
    l = { by: u.id + ' in', on, hook, foot, flanking: 0, down: true };
    for (const o of us.lines.values()) if (o.down && Math.hypot(o.hook[0] - hook[0], o.hook[2] - hook[2]) < .8) return false;
  }
  const X = l.hook[0] - l.foot[0], Z = l.hook[2] - l.foot[2]; [m.tx, m.ty, m.tz] = [l.hook[0] + X * .4, y, l.hook[2] + Z * .4]; m.let = l.by; [m.kx, m.ky, m.kz] = l.hook; [m.jx, m.jy, m.jz] = l.foot; m.onto = l.on; u.seat = null; step(us, u, 'edge'); return true;
}
/** Over a narrow gap on to the next wall, nearer the bell. */
function leap(us: Units, u: Person): boolean {
  const n = us.sim.nav, m = u.mem, feet = us.feet(u), here = toBell(us, u.x, u.z), outer = us.war.ground(+m.fx!, +m.fz!), top = (x: number, z: number) => under(us, x, feet + 1, z, 9)?.y ?? -9;
  let dead = false; // one look at the yard behind it is enough
  for (let r = 1; r <= LEAP; r += .25) for (let k = 0; k < 16; k++) {
    const X = Math.sin(k * Math.PI / 8), Z = Math.cos(k * Math.PI / 8), x = u.x + X * r, z = u.z + Z * r, y = top(x, z), c = n.node(x, z, y); if (Math.abs(y - feet) > .7 || here - toBell(us, x, z) < r * .5 || c < 0 || n.blocked[u.size][c] || Math.abs(n.height[c] - y) > .2) continue;
    let gap = false; for (let q = .3; q < r - .2; q += .15) if (top(u.x + X * q, u.z + Z * q) < Math.min(y, feet) - 1) gap = true; if (!gap || [-.15, .15].some(w => Math.abs(top(x + X * w, z + Z * w) - y) > .1)) continue;
    const over = Math.max(y, feet); if (!us.sim.shots.sees([u.x, over + .5, u.z], [x, over + .5, z]) || !us.sim.shots.sees([u.x, over + 1.1, u.z], [x, over + 1.1, z]) || us.list.some(o => o !== u && !o.b.gone && (o.mem.step === 'leap' ? Math.hypot(+o.mem.bx! - x, +o.mem.bz! - z) : Math.abs(us.feet(o) - y) < 1 ? Math.hypot(o.x - x, o.z - z) : 9) < .65)) continue;
    const there: Person = { ...u, x, z, y: y + u.hh + u.r }, hook = us.list.some(o => o.type === 'stealthGrappler' && o.side === u.side && able(o) && !o.mem.hookSpent && far(o, u) < 12) || [...us.lines.values()].some(l => l.down && !l.gone && toBell(us, l.hook[0], l.hook[2]) < here - .5 && Math.hypot(l.hook[0] - x, l.hook[2] - z) < 8); const most = hook ? LET : DROP; if (!wayIn(us, there, c, outer, false, most)) { if (dead) continue; const yard = wayIn(us, there, c, outer, true, most); if (!yard || !worth(us, u, yard.b)) { dead = true; continue; } }
    let w = 0; while (w < .8 && Math.abs(top(x + X * (w + .1), z + Z * (w + .1)) - y) < .1) w += .1; // to the middle of it, not its near edge
    [m.ax, m.ay, m.az] = [u.x, u.y, u.z]; [m.bx, m.by, m.bz] = [x + X * w / 2, y + u.hh + u.r + .03, z + Z * w / 2]; m.line = null; m.past = 1; u.seat = null; lift(u); m.job = 'own'; step(us, u, 'leap'); us.sim.emit('climb', u.id, `${label(u.id)} is leaping to the next wall`, us.at(u)); return true;
  }
  return false;
}
/** Past the first wall and stuck there: a rope that hangs on the next one, or the hook she has saved for it. */
function nextWall(us: Units, u: Person): boolean {
  const m = u.mem, was = m.past; m.past = 1; const l = hanging(us, u), h = l || m.hookSpent ? null : hold(us, u, null, true);
  if (l) take(u, l); else if (h) aim(us, u, h, false); else { m.past = was; return false; }
  m.inside = 0; m.look = 0; u.seat = null; step(us, u, 'sneak'); return true;
}
/** Break contact only along a clear stretch of the same floor. A narrow
 * rampart often leaves a sideways escape even when backing up would be fatal. */
function evade(us: Units, u: Person, threat: Person | null) {
  const S = us.sim, n = S.nav, t = S.tick, m = u.mem;
  if (m.evadeUntil && (t >= Number(m.evadeUntil) || us.arrived(u, .15))) {
    m.evadeUntil = 0; us.go(u, null);
  }
  if (!m.evadeUntil && threat && t >= Number(m.evadeAgain ?? 0)) {
    const here = us.cell(u), away = Math.atan2(u.x - threat.x, u.z - threat.z);
    let score = far(u, threat) + .6, best = -1;
    const enemies = us.list.filter(o => o.side !== u.side && able(o) && far(o, u) < 8 && Math.abs(o.y - u.y) < 1.4);
    for (const r of [3.6, 2.2, 1.4]) for (const turn of [0, 1, -1, 2, -2, 3, -3, 4, -4]) {
      const a = away + turn * Math.PI / 8;
      const c = n.node(u.x + Math.sin(a) * r, u.z + Math.cos(a) * r, us.feet(u));
      if (here < 0 || c < 0 || n.blocked[u.size][c] || !n.clear(here, c, u.size)) continue;
      const p = { x: n.x(c), z: n.z(c) };
      if (us.list.some(o => o !== u && able(o) && far(o, p) < .7 && Math.abs(o.y - u.y) < 1.4)) continue;
      const safety = enemies.reduce((d, o) => Math.min(d, far(o, p)), far(threat, p));
      if (safety > score) { best = c; score = safety; }
    }
    m.evadeAgain = t + 30;
    if (best < 0) return false;
    if (m.throwing && t - Number(m.from) >= Math.round(TAKES.knife * HIT)) m.ready = t + 70;
    m.throwing = null; m.evadeUntil = t + 110; m.evadeAgain = t + 150;
    u.seat = null; m.sly = 0;
    us.go(u, { x: n.x(best), y: n.height[best], z: n.z(best), r: .2, why: 'Making room to throw' }, { fear: 0, links: false });
  }
  if (!m.evadeUntil) return false;
  if (threat && !m.smokeEnd && far(u, threat) < 1.8) {
    m.smokeEnd = t + 2 * HZ; m.inSmoke = 1;
    [m.smokeX, m.smokeY, m.smokeZ] = [u.x, u.y, u.z];
    releaseSmoke(S, u.id, [u.x, us.feet(u) + .45, u.z], true);
  }
  busy(u); u.face = null; us.note(u, 'seek', m.inSmoke ? 'Slipping away in smoke' : 'Making room to throw');
  return true;
}

function down(us: Units, u: Person, way: { a: number; b: number }) { const n = us.sim.nav, m = u.mem; [m.tx, m.ty, m.tz] = [n.x(way.a), n.height[way.a], n.z(way.a)]; [m.bx, m.by, m.bz] = [n.x(way.b), n.height[way.b], n.z(way.b)]; u.seat = null; step(us, u, 'edge'); return true; }
/** Whether a yard between two walls leads any farther: a rope hangs there, or somebody still has a hook that would hold on the next wall. */
function worth(us: Units, u: Person, b: number) {
  const n = us.sim.nav, x = n.x(b), z = n.z(b), there: Person = { ...u, x, z, y: n.height[b] + u.hh + u.r, mem: { ...u.mem, past: 1 } };
  if (hanging(us, there)) return true;
  if (!us.list.some(o => o.type === 'stealthGrappler' && o.side === u.side && able(o) && !o.mem.hookSpent && far(o, u) < 12)) return false;
  return !!hold(us, there, null, true);
}
/** Three knives and no more. Each throw gives her away for a moment. */
function knives(us: Units, u: Person, ground = false): boolean {
  const S = us.sim, t = S.tick, m = u.mem, left = KNIVES - Number(m.thrown ?? 0), home = u.side === 'home';
  if (left > 0 && evade(us, u, us.foe(u, 2.35, o => o.state !== 'retreat' && S.shots.sees(us.eye(u), us.eye(o))))) return true;
  if (ground && !left && !m.throwing) { m.sly = 0; return false; }
  if (us.foe(u, 1.35, o => o.state !== 'retreat')) { m.throwing = null; m.sly = 0; if (home) return false; const f = us.foe(u, 1.35, o => o.state !== 'retreat')!; busy(u); us.root(u); u.face = us.at(f); us.note(u, 'fight', `Fighting ${us.name(f)}`); us.swing(u, 58, ANIM.strike, () => { if (far(u, f) < 1.4 && f.state !== 'down' && S.rand(t, u.i + 60) < .42) us.hurt(f, 1, u.id, `Struck by ${us.name(u)}`, 'cut'); }, f); return true; }
  if (m.throwing) {
    const f = us.find(m.throwing as string); if (!f || !able(f) || S.shots.shrouded(us.eye(u), us.at(f))) { m.throwing = null; return true; } busy(u); us.root(u); u.face = us.at(f); const k = deed(us, u, DOES.knife, TAKES.knife); us.note(u, 'shoot', `Throwing a knife at ${us.name(f)}`); if (k === 1) shown(us, u);
    if (k === Math.round(TAKES.knife * HIT)) { m.thrown = Number(m.thrown ?? 0) + 1; const from = us.eye(u), go = us.pace(f, S.rand(t + u.i, 11), S.rand(t + u.i, 12)), to: V3 = [f.x + go[0] * .3, f.y + .25, f.z + go[2] * .3], miss = (n: number) => (S.rand(t + u.i, n) - .5) * .07 * far(u, f); S.shots.toss(u.id, u.side, from, [to[0] + miss(3), to[1] + miss(5), to[2] + miss(7)], Math.max(.2, Math.hypot(to[0] - from[0], to[2] - from[2]) / 15), 'knife'); }
    if (k >= TAKES.knife) { m.throwing = null; m.ready = t + 70; } return true;
  }
  m.sly = +(!ground && t - Number(m.seen ?? -999) > 90 && !us.foe(u, 1.2));
  const loaded = t >= Number(m.ready ?? 0);
  if (left > 0) {
    const alone = (o: Person) => us.list.filter(k => k !== o && k.side === o.side && able(k) && far(k, o) < 2.5).length, f = us.list.filter(o => o.side !== u.side && able(o) && !o.b.animal && o.state !== 'retreat' && !isPlated(o.type) && far(o, u) < (ground ? 6 : 9) && far(o, u) > 1.2 && !unseen(o, u) && S.shots.visible(us.eye(u), [o.x, o.y + .25, o.z])).sort((a, b) => alone(a) - alone(b) || far(a, u) - far(b, u))[0];
    if (f && loaded) { m.throwing = f.id; m.from = t; busy(u); return true; }
    if (f) { busy(u); us.root(u); u.face = us.at(f); u.pose = m.sly ? DOES.crawl : 0; us.note(u, 'shoot', 'Drawing the next knife'); return true; } // every knife before she leaves the wall
  }
  if (ground) return false;
  if (home) { if (m.sly) { const d = Math.hypot(u.x - u.home[0], u.z - u.home[2]); if (d < .6 && !us.foe(u, 7)) { if (m.march) { m.march = 0; us.go(u, null); } us.root(u); u.pose = DOES.crawl; us.note(u, 'guard', 'Lying low'); return true; } } return false; }
  busy(u); us.root(u); u.pose = m.sly ? DOES.crawl : 0;
  if (!S.nav.tall && Math.abs(S.nav.height[Math.max(0, S.nav.cell(u.x, u.z))] - us.feet(u)) > .6) { S.nav.tall = true; S.refresh(); return true; } // on a deck: from now on the map tells it from the ground below
  if (us.war.at(u) === us.war.home || us.war.reach(u)) { m.step = null; m.retry = t + 9e5; m.sly = 0; return false; } // stairs, or down already: on to the bell
  if (t >= Number(m.look ?? 0)) { // nothing left to throw, or nobody to throw at: down inside, if there is a way
    m.look = t + 60; const n = S.nav, way = wayIn(us, u, us.cell(u), us.war.ground(+m.fx!, +m.fz!)); if (way) return down(us, u, way);
    if (canLet(us, u)) { const deep = wayIn(us, u, us.cell(u), us.war.ground(+m.fx!, +m.fz!), false, LET); if (deep) { if (n.height[deep.a] - n.height[deep.b] <= DROP) return down(us, u, deep); if (letDown(us, u, deep)) return true; } }
    if (nextWall(us, u) || leap(us, u)) return true;
    const court = wayIn(us, u, us.cell(u), us.war.ground(+m.fx!, +m.fz!), true, canLet(us, u) ? LET : DROP); if (court && worth(us, u, court.b)) { if (n.height[court.a] - n.height[court.b] <= DROP) return down(us, u, court); if (letDown(us, u, court)) return true; }
    if (m.inside && t - Number(m.from) > 240) { m.step = null; m.retry = t + (us.lines.size ? 120 : 600); m.sly = 0; return false; } // stuck halfway in: she fights on from here
  }
  const f = us.list.filter(o => o.side !== u.side && able(o) && Math.abs(us.feet(o) - us.feet(u)) < .5 && far(o, u) < 6).sort((a, b) => far(a, u) - far(b, u))[0];
  if (f && t - Number(m.from) < 1200) { const h = under(us, u.x + (f.x - u.x) / far(f, u) * .5, u.y, u.z + (f.z - u.z) / far(f, u) * .5, 2); if (h && Math.abs(h.y - us.feet(u)) < .3) { u.seat = [f.x, 0, f.z]; u.hold = 0; } us.note(u, 'fight', `After ${us.name(f)}`); return true; }
  u.seat = null; if (t - Number(m.from) > 240) { // nobody left up here: back down the way she came
    const d = Math.hypot(+m.fx! - u.x, +m.fz! - u.z); const l = lineOf(us, u); if (l && !l.gone && !climbers(us, u).length && d < 6) {
      if (!m.back && Math.hypot(u.x - l.hook[0], u.z - l.hook[2]) > .8) { m.back = 1; m.aside = t + 150; us.go(u, { x: l.hook[0], y: l.hook[1], z: l.hook[2], r: .5, why: 'Going back to the rope' }, { fear: 0, links: false }); return true; } // she had made room for the others
      u.y = +m.top!; m.dir = -1; lift(u); step(us, u, 'rope'); return true; } }
  us.note(u, 'wait', 'Crouching on the wall'); return true;
}
/** Somebody at the top with a blade saws through the rope. */
export function sawRope(us: Units, u: Person): boolean {
  if (u.mem.job === 'fight') return false; const S = us.sim;
  const o = us.list.find(o => o.side !== u.side && o.mem.step === 'rope' && o.mem.ride && Math.hypot(+o.mem.hx! - u.x, +o.mem.hz! - u.z) < 5 && Math.abs(us.feet(u) - +o.mem.hy!) < .6); if (!o) return false;
  const d = Math.hypot(+o.mem.hx! - u.x, +o.mem.hz! - u.z), p: V3 = [+o.mem.hx!, +o.mem.hy!, +o.mem.hz!]; u.face = p;
  if (d > 1.1) { const h = under(us, u.x + (p[0] - u.x) / d * .5, u.y, u.z + (p[2] - u.z) / d * .5, 2); if (!h || Math.abs(h.y - us.feet(u)) > .4) return false; u.seat = [p[0], 0, p[2]]; us.note(u, 'fight', 'Running to cut the rope'); return true; }
  u.seat = null; us.root(u); us.note(u, 'fight', 'Cutting the rope'); us.swing(u, TAKES.cut, ANIM.strike, () => { const n = Number(o.mem.sawn ?? 0) + 1; for (const k of [o, ...climbers(us, o)]) k.mem.sawn = n; S.emit('chop', u.id, `${us.name(u)} is cutting the rope`, p, { other: o.id }); }); return true;
}

// ---- the powder goblin ----
export function rush(us: Units, u: Person): boolean {
  const S = us.sim, t = S.tick, m = u.mem; if (m.blown || u.state === 'retreat') return false;
  if (m.step === 'fuse') {
    const k = deed(us, u, DOES.fuse, TAKES.fuse); busy(u); us.root(u); us.note(u, 'breach', k < LEAPS ? 'The fuse is burning' : 'Diving at the crowd');
    const f = m.mark ? us.find(m.mark as string) : undefined, g = m.wx != null ? { x: +m.wx, z: +m.wz! } : f; if (g && k < LEAPS) u.face = [g.x, 0, g.z];
    if (k === LEAPS) { const d = g ? far(g, u) : 0, a = g && d > .01 ? Math.atan2(g.x - u.x, g.z - u.z) : u.yaw, s = (m.wx != null ? 1.2 : clamp(d - .5, .3, 1.2)) * HZ / (TAKES.fuse - LEAPS); m.ax = Math.sin(a) * s; m.az = Math.cos(a) * s; }
    if (k >= LEAPS && k < TAKES.fuse) { u.face = null; u.b.rb.setLinvel({ x: +m.ax!, y: u.b.rb.linvel().y, z: +m.az! }, true); } // walls and people still stop it
    if (k < TAKES.fuse) return true;
    m.blown = 1; m.step = null; const p: V3 = [u.x, us.feet(u) + .6, u.z]; S.emit('blast', u.id, `${label(u.id)} blew up`, p, { power: 1 });
    for (const o of [...us.list]) { if (o === u || o.b.gone || o.state === 'down' || o.mem.hidden) continue; const d = Math.hypot(o.x - p[0], (o.y - p[1]) * .7, o.z - p[2]); if (d > BLAST || !S.shots.sees(p, [o.x, o.y, o.z])) continue; const n = 1 - d / BLAST; if (o.type !== u.type || o.side !== u.side) us.hurt(o, n > .45 ? 2 : 1, u.id, 'Caught in the blast', 'blow', undefined, [o.x - p[0], 0, o.z - p[2]]); if (o.hp > 0) { us.push(o, [o.x - p[0], 0, o.z - p[2]], 2 + 2.6 * n, u.id); if (n > .3) us.topple(o, 'Blown off their feet', u.id); } }
    burst(S, p, u.id); crack(S, p, u.id, MASONRY, BREACH);
    us.hurt(u, 99, u.id, u.type === 'cinderborn' ? 'Burst into cinders' : 'Blown up by its own keg', 'burn'); return true;
  }
  const reach = u.side === 'home' ? 9 : 40, crowd = (o: Person) => us.list.filter(k => k.side !== u.side && able(k) && !k.mem.ride && far(k, o) < 2).length;
  if ((t + u.i) % 12 === 0 || !m.mark) { let best = -1e9, f: Person | undefined; for (const o of us.list) { if (o.side === u.side || !able(o) || o.mem.ride || o.mem.hidden || unseen(o, u) || far(o, u) > reach || us.perched(o)) continue; const s = crowd(o) * 5 - far(o, u); if (s > best) { best = s; f = o; } } m.mark = f?.id ?? null; }
  const mark = m.mark ? us.find(m.mark as string) : undefined, f = mark && able(mark) ? mark : undefined;
  // With no crowd on the ground, a Cinderborn can still blast a route
  // through the weakest barrier on its way to the bell.
  const n = S.nav, W = us.war, barred = u.side === 'raid' && !W.reach(u);
  if (!f && (u.type !== 'cinderborn' || !barred)) return false;
  busy(u);
  // nobody with a keg on its back runs into another's blast
  const lit = us.list.find(o => o !== u && (o.type === 'powderGoblin' || o.type === 'cinderborn') && o.mem.step === 'fuse' && able(o) && far(o, u) < BLAST + 1.6);
  if (lit) { m.ax = undefined; us.root(u); u.face = us.at(lit); us.note(u, 'wait', 'Keeping clear of the blast'); return true; }
  // through what gives soonest: a gate before stone, and stone another has cracked before sound stone
  const weak = (id: string) => { const b = S.body(id); return !b || !breakable(b) ? Infinity : 2 + chopTime(b) * (b.kind === 'stone' || b.kind === 'wedge' ? 2 : 1); };
  const bell = us.objective(u), goal = f ?? { x: bell[0], z: bell[2] };
  let { x, z } = goal;
  if (barred) {
    if ((t + u.i) % 45 === 0 || m.ax === undefined) {
      const c = n.path(u.x, u.z, x, z, .8, u.size, u.seed, { through: weak }), i = c.cells.findIndex(k => n.blocked[u.size][k]);
      const k = i > 0 ? c.cells[i - 1] : c.cells.at(-1);
      if (k !== undefined) { m.ax = n.x(k); m.az = n.z(k); }
      const w = c.cells[i]; m.wx = i > 0 ? n.x(w) : null; m.wz = i > 0 ? n.z(w) : null;
    }
    if (!f && m.wx == null) return false;
    if (m.ax !== undefined) { x = +m.ax!; z = +m.az!; }
  }
  us.go(u, { x, z, r: .5, why: f ? 'Running at the crowd' : 'Running at the wall' }, { fear: 0 });
  u.face = null; us.note(u, 'seek', f ? `Running at ${us.name(f)}` : 'Running at the wall');
  const d = far(goal, u), stuck = Math.hypot(u.x - x, u.z - z) < .7; if ((f && d < 1.7 && Math.abs(f.y - u.y) < 1.5) || (stuck && far({ x, z }, goal) > .7)) { if (!stuck || d < 1.7) m.wx = null; us.go(u, null); step(us, u, 'fuse'); S.emit('smoulder', u.id, `${label(u.id)} lit its fuse`, us.at(u)); }
  return true;
}

// ---- the siege giant ----
const PALMS = 1.05, CHEST = 2.35, OVER = 4.5;
export const loose = (us: Units, b: Body) => { const S = us.sim; if (b.gone || b.frame || b.fire > .1 || (b.kind !== 'stone' && b.kind !== 'boulder') || (b.kind === 'stone' && !b.shifted) || S.rigged(b)) return false; const p = S.pos(b), m = b.rb.mass(); return m > 25 && m < 1300 && p[1] < 1.1 + S.floor(p[0], p[2], .5) && Math.hypot(...Object.values(b.rb.linvel()) as [number, number, number]) < .6 && !S.links.some(l => l.a === b || l.b === b); };
export const claimed = (us: Units, u: Person, id: string) => us.list.some(o => o !== u && o.type === 'siegeGiant' && o.mem.stone === id && !o.b.gone && o.state !== 'down');
/** A keg pushes on every face it can see. A joint takes its share of the push before it lets go, so a loose stone flies, a mortared one spends
 *  most of the push on cracking free, and what stands behind is only hit by what is thrown at it. */
export function burst(S: Simulation, p: V3, by: string, /** how many kegs' worth */ kegs = 1, /** a side whose own walls it spares */ spares?: 'raid' | 'home') {
  const BREACHES = BREACH * Math.sqrt(kegs);
  const hit = S.bodies.filter(b => !b.gone && !b.frame && !['unit', 'trap', 'bell'].includes(b.kind) && !(kegs !== 1 && b.kind === 'engine') && !(spares && b.side !== 'raid' && b.kind !== 'boulder' && !b.shifted)).flatMap(b => {
    const q = nearest(S, b, p), d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (d > BREACHES || !S.shots.sees(p, q, [b.id])) return [];
    const c = S.pos(b), l = Math.hypot(c[0] - p[0], c[1] - p[1], c[2] - p[2]) || 1, dir: V3 = [(c[0] - p[0]) / l, (c[1] - p[1]) / l, (c[2] - p[2]) / l], [x, y, z] = b.dims, n = (1 - d / BREACHES) ** 2 * kegs;
    const f = rot(qinv(S.rotation(b)), dir).map(Math.abs), face = Math.min(1.2, f[0] * y * z + f[1] * x * z + f[2] * x * y); return [{ b, q, dir, n, J: PUSH * n * face }];
  });
  for (const { b, q, dir, n, J } of hit) { if (b.gone) continue; let left = J;
    for (const l of S.links.filter(l => (l.a === b || l.b === b) && !l.cable && l.kind !== 'hook' && l.kind !== 'frame')) { const holds = S.T.mortarShock * S.T.fastenStrength * l.limit / S.T.mortar.limit * (l.kind === 'mortar' ? bedScale(b) : 1); if (left < holds) { left = 0; break; } left -= holds; S.release(l, by, J, 'Blown loose'); }
    const parts = S.damage(b, (b.kind === 'gate' ? KEG.gate : wallStone(b) ? KEG.stone / (stoneSection(b) * S.T.stoneStrength)
      : b.kind === 'stone' || b.kind === 'wedge' ? KEG.stone : blastWear(b)) * n, by, 'Blown up', q) ? S.bodies.filter(o => !o.gone && o.parent === b.id) : [b];
    for (const o of parts) if (!o.gone && o.rb.isDynamic() && left) { const j = Math.min(left / parts.length, o.rb.mass() * FLING); o.rb.applyImpulseAtPoint(v([dir[0] * j, (dir[1] + .25) * j, dir[2] * j]), v(parts.length > 1 ? S.pos(o) : q), true); }
  }
}
/** Whatever is in its hands goes wherever they are. */
function carry(us: Units, u: Person, b: Body, p: number, hurl = 0) {
  const e = (x: number) => { const c = clamp(x, 0, 1); return c * c * (3 - 2 * c); }, y0 = b.dims[1] / 2 + .05, lap = e((p - .3) / .3), chest = e((p - .62) / .3), up = e(hurl / .42), out = e((hurl - .42) / .13);
  const h = y0 + (1.15 - y0) * lap + (CHEST - 1.15) * chest + (OVER - CHEST) * up - .3 * out, f = PALMS + .1 * (1 - lap) - .15 * chest - .75 * up * (1 - out) + .55 * out, x = u.x + Math.sin(u.yaw) * f, z = u.z + Math.cos(u.yaw) * f, y = us.feet(u) + h;
  b.rb.setTranslation({ x, y, z }, true); b.rb.setLinvel({ x: u.vx, y: 0, z: u.vz }, true); b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
}
/** Lets go of it, wherever it is. Everything that ends a lift ends here, so a stone is never in two places. */
export function unhand(us: Units, u: Person, vel?: V3) {
  const b = us.sim.body(u.mem.stone as string); if (b && !b.gone && u.mem.holds) { b.rb.setGravityScale(1, true); b.col.setCollisionGroups(Number(u.mem.groups)); b.rb.setLinvel(vel ? v(vel) : { x: 0, y: -.5, z: 0 }, true); if (vel) b.rb.setAngvel({ x: 2.5 * Math.cos(u.yaw), y: 0, z: -2.5 * Math.sin(u.yaw) }, true); b.shifted = true; }
  for (const k of handful(us, u)) free(k, Number(u.mem.groups), [u.vx, -.5, u.vz]);
  u.mem.holds = 0; u.mem.stone = u.mem.pieces = null; u.mem.step = null;
}
// ---- the same giant, throwing at people ----
const handful = (us: Units, u: Person) => u.mem.pieces ? String(u.mem.pieces).split(' ').flatMap(id => { const b = us.sim.body(id); return b && !b.gone ? [b] : []; }) : [];
const free = (b: Body, groups: number, vel: V3) => { b.rb.setGravityScale(1, true); b.col.setCollisionGroups(groups); b.rb.setLinvel(v(vel), true); };
const embrace = (u: Person, b: Body) => { u.mem.holds = 1; u.mem.groups = b.col.collisionGroups(); b.col.setCollisionGroups(0); b.rb.setGravityScale(0, true); };
/** A piece of what a giant broke in his hands. */
export const shard = (b: Body) => b.kind === 'boulder' && b.rb.mass() <= PITCH.mass + .5 && !!b.parent?.startsWith('siegeGiant');
/** One in the middle and six round it, side by side and not into each other. */
const beside = (i: number): [number, number] => i ? [.38 * Math.cos(i * Math.PI / 3), .38 * Math.sin(i * Math.PI / 3)] : [0, 0];
/** Chest to knees, then down beside the right foot, clear of the bell.
 * The hands in the replay follow this same path in local metres. */
export function stoneAtBell(p: number, rest = .39): V3 {
  const ease = (a: number, b: number) => { const k = clamp((p - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const across = ease(.02, .52), lap = ease(.05, .46), low = ease(.37, RELEASE / LOWER - .018);
  return [-1.19 * across, CHEST - (CHEST - 1.28) * lap - (1.28 - rest) * low, PALMS - .15 + .08 * lap - .66 * across];
}
function lowerStone(us: Units, u: Person, k: number) {
  if (k > RELEASE) return;
  const S = us.sim, m = u.mem, b = m.stone ? S.body(m.stone as string) : undefined;
  const rocks = b && !b.gone ? [b] : handful(us, u);
  const s = Math.sin(u.yaw), c = Math.cos(u.yaw);
  for (let i = 0; i < rocks.length; i++) {
    const o = rocks[i], [dx, dz] = beside(i);
    // A loose block may have tipped over before it was picked up.
    let height = o.dims[0];
    if (o.kind !== 'boulder') {
      const up = rot(qinv(S.rotation(o)), [0, 1, 0]);
      height = o.dims.reduce((sum, d, j) => sum + Math.abs(up[j]) * d / 2, 0);
    }
    const [x, h, z] = stoneAtBell(k / LOWER, height + .075);
    o.rb.setTranslation({ x: u.x + (x + dx) * c + (z + dz) * s, y: us.feet(u) + h, z: u.z + (z + dz) * c - (x + dx) * s }, true);
    o.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
    o.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }
  if (k === RELEASE) {
    unhand(us, u);
    if (rocks.length) S.emit('drop', u.id, `${label(u.id)} set down the stone`, S.pos(rocks[0]), { other: rocks[0].id });
  }
}

/** Restart if interrupted with the load still in hand. Once it is on the
 * ground, a short interruption can neither skip nor restart the recovery. */
export function putDownLoad(us: Units, u: Person, ram?: V3) {
  const t = us.sim.tick, m = u.mem;
  const rising = m.lowerAt !== undefined && Number(m.lowerTick) >= Number(m.lowerAt) + RELEASE && t < Number(m.lowerAt) + LOWER;
  if (m.lowerTick !== t - 1 && !rising) {
    if (!armed(u) && !m.holds) return false;
    m.lowerAt = t;
    m.lowerPose = armed(u) ? ANIM.setDown : ANIM.setStone;
  }
  const k = t - Number(m.lowerAt), stone = m.lowerPose === ANIM.setStone;
  if (k >= LOWER || k < RELEASE && !(stone ? m.holds : armed(u))) return false;
  m.lowerTick = t;
  us.root(u); u.face = k > RELEASE ? (ram ?? us.objective(u)) : null;
  us.note(u, 'seek', `Setting down the ${stone ? 'stone' : 'log'} to ${ram ? 'push the ram' : 'ring the bell'}`);
  u.pose = Number(m.lowerPose); u.poseT = k / LOWER;
  if (stone) lowerStone(us, u, k);
  else lowerClub(us, u, k);
  if (k === RELEASE) m.scour = t + HZ * 2;
  return true;
}

/** Whoever of the other side stands in the thick of a knot of them that he can see, has room to throw at, and none of his own are in. */
function knot(us: Units, u: Person): Person | null {
  const S = us.sim, from: V3 = [u.x, us.feet(u) + 4, u.z], seen = us.list.filter(o => { if (o.side === u.side || !able(o) || o.mem.ride || unseen(o, u)) return false; const d = far(o, u); return d > PITCH.near && d < PITCH.far && S.shots.sees(from, [o.x, o.y + .4, o.z]); });
  if (seen.length < PITCH.knot) return null; let best = 0, out: Person | null = null;
  for (const o of seen) {
    const n = seen.filter(k => far(k, o) < 2.4 && Math.abs(k.y - o.y) < 1.6).length, worth = n - far(o, u) * .04;
    if (n >= PITCH.knot && worth > best && !us.list.some(k => k.side === u.side && able(k) && far(k, o) < 2.2)) { best = worth; out = o; }
  }
  return out;
}
/** Squeezes the stone until it gives way, winds up and throws what is left of it, all in one. */
function pitches(us: Units, u: Person, b: Body | undefined): boolean {
  const S = us.sim, m = u.mem, k = deed(us, u, DOES.pitch, TAKES.pitch), p = k / TAKES.pitch; busy(u); us.root(u); u.face = [+m.tx!, 0, +m.tz!]; us.note(u, 'breach', p < PITCH.cracks ? 'Crushing a stone in its hands' : 'Throwing broken stone');
  if (b && k < Math.round(TAKES.pitch * PITCH.cracks)) { carry(us, u, b, 1); return true; }
  if (b) {
    const at = S.pos(b), mass = Math.min(PITCH.mass, b.rb.mass() / PITCH.pieces), groups = Number(m.groups); S.emit('fracture', b.id, `${label(u.id)} crushed ${label(b.id)}`, at, { other: u.id }); S.remove(b); m.stone = null;
    m.pieces = Array.from({ length: PITCH.pieces }, () => { const n = S.boulder(at, [0, 0, 0], mass, u.side, u.id); n.col.setCollisionGroups(0); n.rb.setGravityScale(0, true); return n.id; }).join(' '); m.groups = groups;
  }
  const bits = m.holds ? handful(us, u) : [], [x, y, z] = palm(p), s = Math.sin(u.yaw), c = Math.cos(u.yaw), goes = k >= Math.round(TAKES.pitch * PITCH.goes), hand: V3 = [u.x + x * c + z * s, us.feet(u) + y, u.z - x * s + z * c];
  if (goes && m.holds) {
    const o = knot(us, u), to: V3 = o ? [o.x, o.y, o.z] : [+m.tx!, +m.ty!, +m.tz!], d = Math.hypot(to[0] - hand[0], to[2] - hand[2]), near = us.list.filter(q => q.side !== u.side && able(q) && far(q, { x: to[0], z: to[2] }) < 2.4);
    bits.forEach((q, i) => { // a fan as wide as the knot is: each piece at one of them, and none quite where it was meant to go
      const [a, up] = beside(i), r = (n: number) => S.rand(S.tick + u.i * 7, i * 5 + n) - .5, f = near[i % Math.max(near.length, 1)] ?? { x: to[0], y: to[1], z: to[2] }, at: V3 = [hand[0] + a * c, hand[1] + up, hand[2] - a * s];
      q.rb.setTranslation(v(at), true); free(q, Number(m.groups), ballistic(at, [f.x + r(1) * 1.7 + a * c, f.y + r(2) * .8, f.z + r(3) * 1.7 - a * s], Math.max(.35, d / PITCH.pace) * (1 + .3 * r(5)), S.T.gravity)); q.rb.setAngvel({ x: r(4) * 16, y: r(1) * 16, z: r(2) * 16 }, true); });
    if (bits.length) S.emit('fired', u.id, `${label(u.id)} threw a handful of broken stone`, hand, { other: bits[0].id, spray: Math.atan2(to[0] - hand[0], to[2] - hand[2]) }); m.sent = bits.map(q => q.id).join(' '); m.sentAt = S.tick; m.holds = 0; m.pieces = null;
  } else bits.forEach((q, i) => { const [a, up] = beside(i), w = .5; q.rb.setTranslation({ x: hand[0] + a * w * c, y: hand[1] + up * w, z: hand[2] - a * w * s }, true); q.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); });
  if (k >= TAKES.pitch) { m.step = null; m.scour = S.tick + 50; } return true;
}
/** One giant in three comes with a stone in his arms. Not the one who pushes a tower. */
function brings(us: Units, u: Person) {
  const S = us.sim, m = u.mem; m.dealt = 1; if (u.engine || m.stone || armed(u) || S.rand(u.i * 31 + 5, 977) * 100 >= PITCH.brings) return;
  const b = S.boulder([u.x, us.feet(u) + CHEST, u.z], [0, 0, 0], 180, u.side); m.stone = b.id; embrace(u, b); step(us, u, 'bear'); carry(us, u, b, 1);
}
/** At a wall that already gives under his blows. */
const pounding = (us: Units, u: Person) => { const b = u.mem.job === 'chop' ? us.sim.body(u.mem.piece as string) : undefined; return !!b && u.mem.on === b.id; };
export function quarry(us: Units, u: Person): boolean {
  const S = us.sim, t = S.tick, m = u.mem, s = m.step, b = m.stone ? S.body(m.stone as string) : undefined;
  if (m.stone && (!b || b.gone)) { m.holds = 0; m.stone = m.step = null; } if (u.state === 'retreat') { unhand(us, u); return false; }
  if (s === 'pitch') return pitches(us, u, b);
  if (s === 'bear' && b) { if (us.foe(u, 2.1, o => o.state !== 'retreat' && !o.mem.ride)) return stamp(us, u); if ((t + u.i) % 10) return false; const near = knot(us, u), to: V3 | null = near ? [near.x, near.y, near.z] : target(us, u); /* he is seen to come with it first, and does not throw from the edge of the field */ if (!to || Math.hypot(to[0] - u.x, to[2] - u.z) > (near ? PITCH.walks : 11) && m.job !== 'chop') return false; step(us, u, 'aim'); }
  if (s === 'lift' && b) {
    const k = deed(us, u, DOES.lift, TAKES.lift), p = k / TAKES.lift; busy(u); us.root(u); u.face = null; us.note(u, 'breach', `Lifting ${label(b.id)}`);
    if (!m.holds && p >= .3) { if (!loose(us, b)) { m.stone = m.step = null; return true; } m.holds = 1; m.groups = b.col.collisionGroups(); b.col.setCollisionGroups(0); b.rb.setGravityScale(0, true); b.rb.setEnabledRotations?.(true, true, true, true); }
    if (m.holds) carry(us, u, b, p); if (k >= TAKES.lift) step(us, u, 'aim'); return true;
  }
  if (s === 'aim' && b) {
    busy(u); u.pose = DOES.hold; u.poseT = 0; carry(us, u, b, 1); us.root(u); const people = m.pitched && target(us, u) || b.rb.mass() < 60 ? null : knot(us, u) /* every other stone is for the wall */, to: V3 | null = people ? [people.x, people.y, people.z] : target(us, u); if (!to) { if (t - Number(m.from) > 300) { unhand(us, u); m.spurns = t + 900; } us.note(u, 'breach', 'Looking for a wall to throw at'); return true; }
    [m.tx, m.ty, m.tz] = to; const by = wrap(Math.atan2(to[0] - u.x, to[2] - u.z) - u.yaw); u.face = to; us.note(u, 'breach', 'Taking aim'); if (Math.abs(by) < .12) { step(us, u, people ? 'pitch' : 'hurl'); m.pitched = +!!people; m.sound = u.hp; } return true;
  }
  if (s === 'hurl' && (b || !m.holds)) {
    const k = deed(us, u, DOES.hurl, TAKES.hurl), p = k / TAKES.hurl; busy(u); us.root(u); u.face = [+m.tx!, 0, +m.tz!]; us.note(u, 'breach', 'Throwing a stone');
    if (b && m.holds) { carry(us, u, b, 1, p); if (k >= Math.round(TAKES.hurl * HIT)) { const a = S.pos(b), to: V3 = [+m.tx!, +m.ty!, +m.tz!], d = Math.hypot(to[0] - a[0], to[2] - a[2]); m.sent = b.id; m.sentAt = t; unhand(us, u, ballistic(a, to, Math.max(.45, d / 12), S.T.gravity)); m.step = 'hurl'; S.emit('fired', u.id, `${label(u.id)} threw ${label(b.id)}`, a, { other: b.id }); } }
    if (k >= TAKES.hurl) { m.step = null; m.scour = t + 50; } return true;
  }
  if ((s === 'grab' || s === 'uproot') && grabs(us, u)) return true; const near = armed(u) ? 2.6 : 2.1; if (u.mem.mows != null && u.mem.swung === t - 1 && armed(u)) return stamp(us, u);
  if (u.side === 'raid' ? u.mem.job === 'fight' : us.foe(u, near, o => o.state !== 'retreat')) return stamp(us, u);
  if (us.foe(u, near - .1, o => o.state !== 'retreat' && !o.mem.ride)) return stamp(us, u);
  if (u.side === 'home' && !us.list.some(o => o.side === 'raid' && able(o) && far(o, u) < 26)) return false;
  // Whatever lies nearest: a stone to throw or a pole to hit things with. With a pole in hand he wants nothing else, and once his fists have cracked the wall he sees that through.
  if (!armed(u) && s !== 'fetch' && s !== 'pole' && t >= Number(m.scour ?? 0)) {
    m.scour = t + 40; const club = pole(us, u); let best = Math.min(13, club ? club.d : 13), f: Body | undefined; const aim = !!(target(us, u) ?? knot(us, u)); if (t >= Number(m.spurns ?? 0) && !pounding(us, u)) for (const k of S.bodies) { if (!loose(us, k) || claimed(us, u, k.id)) continue; const p = S.pos(k), off = Math.hypot(p[0] - u.x, p[2] - u.z), d = off - Math.min(2, k.rb.mass() / 250); if (!aim && off < 3) continue; /* nothing to throw it at from here */ const c = S.nav.cell(p[0], p[2]); if (d < best && c >= 0 && (us.war.comp[S.nav.nearestFree(c, u.size)] === us.war.at(u) || d < 2.2)) { best = d; f = k; } }
    if (f) { m.stone = f.id; step(us, u, 'fetch'); } else if (club) seek(us, u, club.b);
  }
  if (grabs(us, u)) return true;
  if (m.step === 'fetch' && m.stone) {
    const k = S.body(m.stone as string)!;
    // no way to it, though it lay near: he forgets about stones for a while and sees to the wall
    if (!u.ok && !u.seat && t - Number(m.from) > 2 * HZ && Math.hypot(u.vx, u.vz) < .1) { m.stone = m.step = null; m.scour = t + 15 * HZ; return true; }
    if (!loose(us, k) || t - Number(m.from) > 900) { m.stone = m.step = null; m.scour = t + 60; return true; }
    busy(u); const p = S.pos(k), d = Math.hypot(p[0] - u.x, p[2] - u.z), a = Math.atan2(p[0] - u.x, p[2] - u.z); u.face = p; us.note(u, 'breach', `Going for ${label(k.id)}`);
    if (d > PALMS + .45) { us.go(u, { x: p[0] - Math.sin(a) * PALMS, z: p[2] - Math.cos(a) * PALMS, r: .35, why: `Going for ${label(k.id)}` }, {}); if (d < 1.9 && Math.hypot(u.vx, u.vz) < .1 && t - Number(m.from) > 60) u.seat = [p[0], 0, p[2]]; }
    else { u.seat = null; us.go(u, null); us.root(u); if (Math.abs(wrap(a - u.yaw)) < .2) step(us, u, 'lift'); } return true;
  }
  u.seat = null; return false;
}
/** With two or more of them in reach, the club comes round level and takes them all, as a troll's does. Which blow it is he decides as he begins it, and it is seen through, whoever comes or runs. */
function sweeps(us: Units, u: Person): boolean {
  const S = us.sim, t = S.tick, m = u.mem, on = m.swung === t - 1 && (t - Number(m.swing)) % Number(m.every) !== 0; if (!on) m.mows = armed(u) ? crowd(us, u) : null;
  if (m.mows == null || !armed(u)) return false; const yaw = Number(m.mows); busy(u); us.root(u); u.face = [u.x + Math.sin(yaw), u.y, u.z + Math.cos(yaw)]; us.note(u, 'fight', 'Sweeping its club round');
  const f = on ? null : us.foe(u, SWEEPS);
  us.swing(u, SMASH, CLUBS.smash, () => {
    const mass = mow(us, u, yaw, SWEEPS, false, 'Flung back by a siege giant');
    if (mass) clubImpact(us, u, 'sweep', mass, [u.x + Math.sin(yaw) * SWEEPS, us.feet(u) + 1.4, u.z + Math.cos(yaw) * SWEEPS]);
  });
  if (m.swung === t) u.pose = CLUBS.sweep;
  if (f && m.swung === t) S.exchange({ tick: t, from: u.b.slot, to: f.b.slot, result: 'windup', bash: false, pos: us.at(f) }); return true;
}
/** Bare hands and feet, or the club, for whoever comes too near. */
function stamp(us: Units, u: Person): boolean {
  if (sweeps(us, u)) return true; const club = armed(u), arm = club ? 2.6 : 2.1, f = us.foe(u, arm, o => o.state !== 'retreat' && !o.mem.ride); if (!f) return false; if (u.mem.stone) unhand(us, u); busy(u); us.root(u); u.face = us.at(f); us.note(u, 'fight', `${club ? 'Swinging its club' : 'Swatting'} at ${us.name(f)}`);
  us.swing(u, SMASH, club ? CLUBS.smash : ANIM.strike, () => {
    let mass = 0;
    for (const o of us.list) {
      if (o.side === u.side || !able(o) || o.mem.ride || far(o, u) >= arm + .2 || Math.abs(wrap(Math.atan2(o.x - u.x, o.z - u.z) - u.yaw)) >= (club ? .6 : .8)) continue;
      mass += o.mass;
      us.hurt(o, 2, u.id, club ? 'Clubbed by a siege giant' : 'Swatted by a siege giant', 'blow', undefined, [o.x - u.x, 0, o.z - u.z], false, 500);
      if (o.hp > 0) { us.push(o, [o.x - u.x, 0, o.z - u.z], club ? 4.6 : 3.8, u.id); if (club) us.topple(o, 'Knocked flat by a club', u.id); }
    }
    if (club && mass) clubImpact(us, u, 'smash', mass, us.at(f));
  }, f);
  return true;
}
/** The nearest standing wall between it and the bell that it can get the height for, or a knot of people. */
function target(us: Units, u: Person): V3 | null {
  const S = us.sim, B = us.objective(u); let best = 1e9, out: V3 | null = null;
  if (u.side === 'raid') for (const b of S.bodies) { if (b.gone || b.frame || b.shifted || b.side === 'raid' || !(isPiece(b) || b.kind === 'gate')) continue; const p = S.pos(b), d = Math.hypot(p[0] - u.x, p[2] - u.z); if (d < 3 || d > 19 || p[1] + Math.max(...b.dims) / 2 < .8) continue; const s = d + Math.hypot(p[0] - B[0], p[2] - B[2]) * .6 - p[1]; if (s < best) { best = s; out = p; } }
  else for (const e of S.engines.list) if (e.side === 'raid' && e.alive) { const p = S.pos(e.b), d = Math.hypot(p[0] - u.x, p[2] - u.z); if (d > 4 && d < 22 && d < best) { best = d; out = p; } }
  if (!out) for (const o of us.list) if (o.side !== u.side && able(o) && !o.mem.ride && !unseen(o, u)) { const d = far(o, u); if (d > 4 && d < 19 && d < best) { best = d; out = [o.x, o.y, o.z]; } }
  return out;
}

// ---- the necromancer ----
const FLESH: ReadonlySet<string> = new Set(['footman', 'axeman', 'shield', 'ladder', 'bowman', 'captain', 'crew', 'torch', 'archer', 'longbow', 'guard', 'mason', 'crossbow', 'knight', 'blackKnight', 'pikeman', 'griffinKnight', 'vanguard', 'demolitionist', 'mountainMage', 'reliefCavalry', 'villager', 'orc', 'orcbow', 'sapper', 'stealthGrappler', 'mountedArcher']);
const RING = 8, CALLS = 3;
/** A body that can still get up: somebody who was a person, once, and once only. */
export const fallenFew = (o: Person) => o.state === 'down' && !o.b.gone && FLESH.has(o.type) && !o.mem.raised && !o.b.animal;
/** Bodies stay where they lie while a necromancer is about to use them. */
export const awaited = (us: Units, o: Person) => fallenFew(o) && us.sim.tick - o.since < 40 * HZ && us.list.some(k => k.type === 'necromancer' && able(k) && far(k, o) < 16);
export function toll(us: Units, u: Person): boolean {
  const S = us.sim, t = S.tick, m = u.mem; if (u.state === 'retreat' || m.job === 'fight') { m.step = null; return false; }
  const bodies = us.list.filter(o => fallenFew(o) && t - o.since > 50 && far(o, u) < RING * 2).sort((a, b) => far(a, u) - far(b, u));
  if (m.step === 'ring') {
    const k = deed(us, u, DOES.ring, TAKES.ring); busy(u); us.root(u); us.note(u, 'fight', 'Ringing for the fallen'); if (k === 40) S.emit('smoulder', u.id, `${label(u.id)} is ringing the cracked bell`, us.at(u));
    if (k === Math.round(TAKES.ring * .8)) for (const o of bodies.filter(o => far(o, u) < RING).slice(0, Math.min(CALLS, u.side === 'raid' ? us.raidRoom() : CALLS))) us.raise(o, u);
    if (k >= TAKES.ring) { m.step = null; m.retry = t + 420; } return true;
  }
  if (us.foe(u, 1.4, o => o.state !== 'retreat')) return false;
  const o = bodies[0]; if (o && t >= Number(m.retry ?? 0)) {
    if (far(o, u) < RING - 1) { us.go(u, null); step(us, u, 'ring'); busy(u); return true; }
    if (u.side === 'raid' && us.war.comp[S.nav.nearestFree(Math.max(0, S.nav.cell(o.x, o.z)), u.size)] === us.war.at(u)) { busy(u); const d = far(o, u); us.go(u, { x: u.x + (o.x - u.x) * (d - RING + 1.5) / d, z: u.z + (o.z - u.z) * (d - RING + 1.5) / d, r: .8, why: 'Going to the fallen' }, {}); us.note(u, 'seek', 'Going to the fallen'); return true; }
  }
  if (u.side === 'home') return false;
  // behind the others, out of reach, until somebody falls. Alone it walks on like anyone.
  const lead = us.list.filter(k => k.side === 'raid' && k !== u && able(k) && k.state !== 'retreat' && !k.mem.ride && k.type !== 'necromancer'); if (!lead.length) return false;
  const B = us.objective(u), mine = Math.hypot(u.x - B[0], u.z - B[2]), front = Math.min(...lead.map(k => Math.hypot(k.x - B[0], k.z - B[2]))); if (mine < front + 4) { busy(u); us.go(u, null); us.root(u); u.face = B; us.note(u, 'wait', 'Staying behind the others'); return true; }
  return false;
}

/** Everything that must happen each tick, whoever's turn it is to think. */
export function irregularsBefore(us: Units) {
  const S = us.sim, t = S.tick; demolitionBefore(us); chargesBefore(us); mountainBefore(us);
  for (const l of us.lines.values()) if (!l.gone) { // a rope is only as good as what it hangs from
    const cut = us.list.some(o => o.mem.step === 'rope' && o.mem.ride && o.mem.line === l.by && Number(o.mem.sawn ?? 0) >= 2); if (!cut && holds(us, l)) continue;
    l.gone = cut ? 'cut' : 'loose'; S.emit('drop', l.by, `${label(l.by)}'s rope ${cut ? 'was cut' : 'came loose'}`, l.hook, { line: l.by });
  }
  for (const u of us.list) {
    if (u.b.gone) continue; const m = u.mem;
    if (m.drop && (us.feet(u) < S.floor(u.x, u.z, .5) + .2 || t - Number(m.drop) > 200)) { const h = Number(m.high) - S.floor(u.x, u.z, .5); m.drop = 0; if (u.state !== 'down' && h > 1.5) us.hurt(u, fallHurts(h), 'ground', u.type === 'stealthGrappler' ? 'Fell from the rope' : 'Dropped from the air', 'blow', undefined, [0, -1, 0]); }
    if (u.type === 'siegeGiant') {
      if (m.dealt === undefined) brings(us, u);
      if ((m.stone || m.pieces) && (!able(u) || u.state === 'retreat')) unhand(us, u);
      const b = m.step === 'bear' ? S.body(m.stone as string) : undefined;
      if (b) {
        if (m.hauls) unhand(us, u);
        else if (m.lowerTick !== t - 1) carry(us, u, b, 1);
      }
      bears(us, u);
    }
    if (u.type === 'necromancer' && m.step === 'ring' && !able(u)) { m.step = null; m.retry = t + 240; }
    if ((u.type === 'powderGoblin' || u.type === 'cinderborn') && m.step === 'fuse' && !able(u)) m.step = null;
    if (u.type !== 'stealthGrappler') continue;
    if (m.inSmoke && (t >= Number(m.smokeEnd) || Math.hypot(u.x - Number(m.smokeX), u.y - Number(m.smokeY), u.z - Number(m.smokeZ)) > 2.2)) m.inSmoke = 0;
    if (!able(u)) { m.sly = 0; m.throwing = null; }
    const gone = lineOf(us, u)?.gone; if (gone && m.step === 'rope' && m.ride) { m.high = us.feet(u); m.drop = t; us.topple(u, gone === 'cut' ? 'Her rope was cut' : 'The wall came away with her rope', null); m.step = null; m.line = null; m.retry = t + 240; }
  }
}
/** What a hit undoes: a giant drops its stone, a ring starts over, a fuse goes out. */
export function jarred(us: Units, u: Person) {
  const m = u.mem, t = us.sim.tick; if (u.type === 'siegeGiant' && (m.step === 'lift' || m.step === 'pitch' && m.holds && Number(m.sound) - u.hp >= PITCH.stops)) { unhand(us, u); m.scour = t + 90; us.note(u, 'breach', 'Lost its grip on the stone'); }
  else if (u.type === 'necromancer' && m.step === 'ring') { m.step = null; m.retry = t + 240; us.note(u, 'wait', 'The ring was broken off'); }
  else if ((u.type === 'powderGoblin' || u.type === 'cinderborn') && m.step === 'fuse') { m.step = null; us.topple(u, 'Knocked down before the fuse ran out', null); }
}
/** Returns true while their own trade has them busy. */
export function irregular(us: Units, u: Person): boolean {
  switch (u.type) { case 'sapper': return us.saps.work(u); case 'stealthGrappler': return grapple(us, u); case 'cinderborn': case 'powderGoblin': return rush(us, u); case 'siegeGiant': { if (u.engine) { if (u.mem.stone) unhand(us, u); return false; } const m = u.mem, own = quarry(us, u); shows(u); if (m.step === 'bear' && u.pose === ANIM.move) u.poseT = PITCH.bears; return own; } case 'necromancer': return toll(us, u); case 'vanguard': return vanguard(us, u); case 'demolitionist': return demolition(us, u); case 'mountainMage': return mountain(us, u); default: return infernal(us, u); }
}

