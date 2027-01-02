// What a mason does for a wall while it is under attack: props what is being hit, and drags what has fallen into the hole. See "Masons" in DESIGN.md.
import { isBow, label, type V3 } from './model.ts';
import { add, clamp, qa, qmul, qo, rot, v, yawQ, axisQ } from './math.ts';
import { CELL } from './nav.ts';
import { ANIM, HZ } from './tune.ts';
import { isPiece, type Body, type Link, type Simulation } from './sim.ts';
import { PROP } from './stoneBreach.ts';
import { nearest } from './raiders.ts';
import { flyer } from './air.ts';
import { able, type Person, type Units } from './units.ts';

/** Ticks to prop one piece, and for how long a blow is remembered: what was hit will be hit again. */
export const BRACE = 2.5 * HZ, FELT = 30 * HZ;
/** How near to a blow it is worth propping, and how near to where they will come, m. */
const NEAR = 1.6, AHEAD = 2.6;
/** What one mason brings along, kg: in his arms, and at the most, with a rope round it. A great stone whole is over a tonne. */
const HOLD = 60, DRAG = 260;
/** How far he goes for something to fill a hole with, m. */
const FETCH = 7;
/** Shorter than this nothing stands up by itself, and longer than this it does not go round a corner, m. */
const TALL = .95, LONG = 3.4;
/** Ticks to get hold of something, and to set it up. */
const LIFT = 30, SET = 45;
/** One after another along a hole, near enough together that nobody gets through between them, m. */
const APART = .7;
/** People step over stones lower than this, so a second one goes on top. See SCALE in nav.ts. */
const SHUT = .8;

/** A part of the wall that stood on the ground, where a hole would open without it. */
interface Spot { of: Body; x: number; z: number; x0: number; z0: number; /** along the wall */ ax: [number, number]; not: number }
interface Haul { b: Body; s: Spot; step: 'go' | 'lift' | 'bring' | 'set'; at: number; from: V3; q: [number, number, number, number]; groups: number; gravity: boolean; c: number }
interface Site { spots: Spot[]; hauls: Map<Person, Haul>; way: number[][]; looked: number; /** when each piece was last hit, and where */ hits: { p: V3; at: number }[]; /** where they will come up against the wall */ ahead: V3 | null; asked: number }
const sites = new WeakMap<Simulation, Site>();

/** Notes what the wall is made of before anything has been broken. Only where there is a mason. */
export function survey(S: Simulation) {
  const spots: Spot[] = [];
  for (const b of S.bodies) {
    if (b.gone || b.frame || b.shifted || b.side === 'raid' || !(b.kind === 'gate' || isPiece(b)) || b.fitting || S.bp.pieces.some(p => p.id === b.id && (p.sling || p.cargo))) continue;
    const p = S.pos(b), q = S.rotation(b), log = b.kind === 'log', h: V3 = log ? [b.dims[0], b.dims[1] / 2, b.dims[0]] : [b.dims[0] / 2, b.dims[1] / 2, b.dims[2] / 2], axes = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as V3[]).map(a => rot(q, a));
    const low = p[1] - axes.reduce((n, a, i) => n + Math.abs(a[1]) * h[i], 0), high = 2 * p[1] - low, c = S.nav.cell(p[0], p[2]); if (c < 0 || low - S.nav.base[c] > .3 || high - S.nav.base[c] < .45) continue;
    let k = -1; axes.forEach((a, i) => { if (Math.abs(a[1]) < .5 && (k < 0 || h[i] > h[k])) k = i; }); if (k < 0) continue; const a = axes[k], l = Math.hypot(a[0], a[2]), ax: [number, number] = [a[0] / l, a[2] / l], n = Math.max(1, Math.round(2 * h[k] / APART));
    for (let i = 0; i < n; i++) { const off = ((i + .5) / n - .5) * 2 * h[k], x = p[0] + ax[0] * off, z = p[2] + ax[1] * off; spots.push({ of: b, x, z, x0: x, z0: z, ax, not: 0 }); }
  }
  sites.set(S, { spots, hauls: new Map(), way: [], looked: -999, hits: [], ahead: null, asked: -999 });
}
/** Something struck the castle here. */
export function felt(S: Simulation, p: V3) { const k = sites.get(S); if (!k) return; const h = k.hits.find(h => Math.hypot(h.p[0] - p[0], h.p[2] - p[2]) < .5); if (h) h.at = S.tick; else k.hits.push({ p: [...p], at: S.tick }); }

// ---- propping ----
/** Who goes over a wall and leaves it whole. */
const over = (u: Person) => flyer(u) || u.type === 'zombear' || u.type === 'stealthGrappler' || u.type === 'ladder';
/** While they are still on the way: what stands in front of the first of them who would have to break it. */
function ahead(us: Units, k: Site) {
  const S = us.sim, B = S.s.bell; if (S.tick - k.asked < 2 * HZ) return k.ahead; k.asked = S.tick; k.ahead = null;
  const first = us.list.filter(u => u.side === 'raid' && able(u) && u.state !== 'retreat' && !u.mem.ride && u.size < 2 && !isBow(u.type) && !over(u)).sort((a, b) => Math.hypot(a.x - B[0], a.z - B[2]) - Math.hypot(b.x - B[0], b.z - B[2]))[0]; if (!first) return null;
  // they come from beyond the edge of the yard, so it is looked up from where they will step onto it
  const Y = S.nav.yard, r = S.nav.path(clamp(first.x, Y.x0 + .6, Y.x1 - .6), clamp(first.z, Y.z0 + .6, Y.z1 - .6), B[0], B[2], 1.05, 1, 7, { fear: 0, through: () => 6 }), b = r.ok ? r.breach.map(id => S.body(id)).find(b => b && !b.gone && b.side !== 'raid' && (b.kind === 'gate' || isPiece(b))) /* not their own engine */ : undefined; if (b) k.ahead = S.pos(b); return k.ahead;
}
/** The pieces that are being hit, or that the raiders are about to go at, as far as a prop would help, and how far each is from there. */
export function shaky(us: Units): { b: Body; d: number }[] {
  const S = us.sim, k = sites.get(S); if (!k) return []; k.hits = k.hits.filter(h => S.tick - h.at < FELT);
  const at = k.hits.map(h => h.p), plan = us.war.plan; if (plan.kind === 'chop' || plan.kind === 'engine') at.push([plan.x, 0, plan.z]); const next = ahead(us, k); if (!at.length && !next) return [];
  const off = (b: Body, p: V3, r: number) => { const q = nearest(S, b, p), d = Math.hypot(q[0] - p[0], q[2] - p[2]); return d < r ? d : Infinity; }, d = (b: Body) => Math.min(next ? off(b, next, AHEAD) : Infinity, ...at.map(p => off(b, p, NEAR)));
  return S.bodies.filter(b => !b.gone && !b.frame && !b.shifted && !b.braced && b.side !== 'raid' && b.fire < .05 && !b.fitting && (b.kind === 'gate' || isPiece(b))).map(b => ({ b, d: d(b) })).filter(x => x.d < Infinity);
}
/** Joints that are stronger for it, so that none counts twice. */
const propped = new WeakSet<Link>(); export const held = (l: Link) => propped.has(l);
/** Half again as strong, and so is what holds it. */
export function prop(S: Simulation, b: Body) {
  b.braced = true;
  for (const l of S.links) if ((l.a === b || l.b === b) && !l.cable && !l.pivot && !l.retainer && l.kind !== 'hook' && l.kind !== 'frame' && !propped.has(l) && !S.rigging.strong(l)) { l.limit *= PROP; propped.add(l); }
}

// ---- filling a hole ----
/** What has come down and can be moved by one man, but not what he has put in a hole already. */
const scrap = (us: Units, b: Body) => b.braced !== 'hole' && us.war.clearing.loose(b) && !us.war.clearing.has(b) && !b.fitting && !b.round && !b.spikes && b.rb.mass() <= DRAG && !us.sim.links.some(l => l.a === b || l.b === b) && Math.hypot(b.rb.linvel().x, b.rb.linvel().y, b.rb.linvel().z) < .4 && (b.kind === 'log' || b.kind === 'board' ? longest(b) >= TALL && longest(b) <= LONG : true);
const longest = (b: Body) => b.kind === 'log' ? b.dims[1] : Math.max(...b.dims);
/** Where the raiders come through. Looked up now and then, from the one who still has the farthest to go. */
function way(us: Units, k: Site) {
  const S = us.sim, B = S.s.bell; if (S.tick - k.looked < 90) return k.way; k.looked = S.tick; k.way = [];
  const far = us.list.filter(u => u.side === 'raid' && able(u) && u.state !== 'retreat' && !u.mem.ride && u.size < 2).sort((a, b) => Math.hypot(b.x - B[0], b.z - B[2]) - Math.hypot(a.x - B[0], a.z - B[2]))[0]; if (!far) return k.way;
  const r = S.nav.path(far.x, far.z, B[0], B[2], 1.05, 1, 7, { fear: 0 }); if (r.ok) k.way = r.cells.map(c => [S.nav.x(c), S.nav.z(c)]); return k.way;
}
/** Whether somebody still gets through there. The middle of what is left open is where the next piece goes. */
const open = (S: Simulation, s: Spot) => { const free = [0, -1, 1, -2, 2, -3, 3].map(i => [s.x0 + s.ax[0] * i * .12, s.z0 + s.ax[1] * i * .12]).filter(([x, z]) => { const c = S.nav.cell(x, z); return c >= 0 && !S.nav.blocked[1][c]; }); if (!free.length) return false;
  if (free.length < 7) { s.x = free.reduce((n, p) => n + p[0], 0) / free.length; s.z = free.reduce((n, p) => n + p[1], 0) / free.length; } else { s.x = s.x0; s.z = s.z0; }
  return  !S.bodies.some(b => !b.gone && b.braced === 'hole' && Math.hypot(S.pos(b)[0] - s.x, S.pos(b)[2] - s.z) < .3 && top(S, b) > SHUT); };
const top = (S: Simulation, b: Body) => nearest(S, b, [S.pos(b)[0], 99, S.pos(b)[2]])[1];
/** The next thing to fetch and where it goes, or nothing worth doing. */
function choose(us: Units, u: Person, k: Site): Haul | null {
  const S = us.sim, n = S.nav, W = us.war, B = S.s.bell, mine = W.at(u), t = S.tick; if (!mine || S.orders.sally || !k.spots.some(s => s.not < t && (s.of.gone || s.of.shifted))) return null;
  const line = way(us, k); if (!line.length) return null; const taken = [...k.hauls.values()];
  // nobody of ours is shut out
  const out = (s: Spot) => us.home.some(o => able(o) && !us.perched(o) && W.at(o) === mine && (o.x - s.x) * (s.x - B[0]) + (o.z - s.z) * (s.z - B[2]) > 0 && Math.hypot(o.x - s.x, o.z - s.z) > 1.2 && Math.hypot(o.x - s.x, o.z - s.z) < 12);
  const holes = k.spots.filter(s => s.not < t && (s.of.gone || s.of.shifted) && open(S, s) && line.some(p => Math.hypot(p[0] - s.x, p[1] - s.z) < .6) && !taken.some(h => Math.hypot(h.s.x - s.x, h.s.z - s.z) < .5)).sort((a, b) => Math.hypot(a.x - u.x, a.z - u.z) - Math.hypot(b.x - u.x, b.z - u.z));
  for (const s of holes.slice(0, 4)) {
    if (danger(us, u, s.x, s.z) || out(s)) { s.not = t + 2 * HZ; continue; }
    const c = stand(us, u, s); if (c < 0) { s.not = t + 2 * HZ; continue; }
    const list = S.bodies.filter(b => scrap(us, b) && !taken.some(h => h.b === b) && Math.hypot(S.pos(b)[0] - s.x, S.pos(b)[2] - s.z) < FETCH)
      .map(b => { const p = S.pos(b), wood = b.kind === 'log' || b.kind === 'board'; return { b, s: Math.hypot(p[0] - u.x, p[2] - u.z) + 1.5 * Math.hypot(p[0] - s.x, p[2] - s.z) + b.rb.mass() / 60 + (wood ? 0 : 3) }; }).sort((a, b) => a.s - b.s);
    for (const { b } of list.slice(0, 5)) { const g = W.beside(u, b, [u.x, 0, u.z], c => W.comp[c] === mine), g2 = g >= 0 ? g : W.beside(u, b, S.pos(b), c => W.comp[c] === mine); if (g2 < 0 || danger(us, u, n.x(g2), n.z(g2))) continue; return { b, s, step: 'go', at: t, from: S.pos(b), q: qa(b.rb.rotation()), groups: 0, gravity: true, c: g2 }; }
    s.not = t + 4 * HZ;
  }
  return null;
}
/** Somebody hostile who could be at him in a moment. */
const danger = (us: Units, u: Person, x: number, z: number, /** with the piece in his hands he sees it through */ bold = false) => us.list.some(o => o.side === 'raid' && !o.b.gone && o.state !== 'down' && o.state !== 'retreat' && Math.hypot(o.x - x, o.z - z) < (bold ? 1.6 : isBow(o.type) ? 3 : 4) && us.war.at(o) === us.war.at(u)) || us.sim.nav.homeDanger[Math.max(0, us.sim.nav.cell(x, z))] > 4;
/** On the bell's side of the hole, an arm's length off. */
function stand(us: Units, u: Person, s: Spot) {
  const S = us.sim, n = S.nav, B = S.s.bell, m = n.cell(s.x, s.z), mine = us.war.at(u); let best = -1, bd = 1e9, side = [-s.ax[1], s.ax[0]]; if ((B[0] - s.x) * side[0] + (B[2] - s.z) * side[1] < 0) side = [-side[0], -side[1]];
  for (let dj = -6; dj <= 6; dj++) for (let di = -6; di <= 6; di++) { const c = m + dj * n.w + di; if (c < 0 || c >= n.n || us.war.comp[c] !== mine || n.blocked[u.size][c]) continue; const x = n.x(c) - s.x, z = n.z(c) - s.z, in_ = x * side[0] + z * side[1], d = Math.hypot(x, z); if (in_ < .6 || d > 1.35) continue; const e = Math.abs(d - .85) + .3 * Math.hypot(n.x(c) - u.x, n.z(c) - u.z); if (e < bd) { bd = e; best = c; } }
  return best;
}
/** Goes on with a hole, or takes one up. True while there is something to do. */
export function plugging(us: Units, u: Person): boolean {
  const S = us.sim, k = sites.get(S); if (!k) return false; const had = k.hauls.get(u);
  if (had) { if (had.b.gone || !open(S, had.s) || danger(us, u, had.s.x, had.s.z, had.step === 'bring' || had.step === 'set') || S.tick - had.at > 20 * HZ) { drop(us, u); return false; } return true; }
  if (us.perched(u)) return false; const h = choose(us, u, k); if (!h) return false;
  us.quit(u); k.hauls.set(u, h); u.mem.job = 'plug'; u.mem.work = null; u.mem.prog = 0; us.go(u, { x: S.nav.x(h.c), z: S.nav.z(h.c), r: .2, why: 'Going to fill the gap' }, { map: S.nav.homeDanger, fear: 1 }); us.note(u, 'repair', `Going to fetch ${label(h.b.id)}`); return true;
}
/** Every tick while he is at it. */
export function plug(us: Units, u: Person) {
  const S = us.sim, t = S.tick, k = sites.get(S), h = k?.hauls.get(u); if (!h) { u.mem.job = ''; return; } const b = h.b, name = label(b.id), next = (step: Haul['step']) => { h.step = step; h.at = t; };
  if (h.step === 'go') { const q = nearest(S, b, [u.x, u.y, u.z]); if (!u.goal || Math.hypot(u.goal.x - u.x, u.goal.z - u.z) > .35) return; if (Math.hypot(q[0] - u.x, q[2] - u.z) > 1.6) return drop(us, u, 3); next('lift'); h.from = S.pos(b); h.q = qa(b.rb.rotation()); h.groups = b.col.collisionGroups(); b.held = true; b.col.setCollisionGroups(0); b.rb.setGravityScale(0, true); }
  if (h.step === 'lift') { us.root(u); u.face = h.from; u.pose = ANIM.push; u.poseT = .3 * (t - h.at) / LIFT; us.note(u, 'repair', `Getting hold of ${name}`); if (t - h.at >= LIFT) { const c = stand(us, u, h.s); if (c < 0) return drop(us, u, 3); next('bring'); u.face = null; us.go(u, { x: S.nav.x(c), z: S.nav.z(c), r: .15, why: 'Filling the gap' }, { map: S.nav.homeDanger, fear: 1 }); } }
  if (h.step === 'bring') { u.pose = ANIM.push; u.poseT = .5; u.face = null; u.mem.laden = b.rb.mass() <= HOLD ? .8 : .55; us.note(u, 'repair', `Dragging ${name} into the gap`); if (u.goal && Math.hypot(u.goal.x - u.x, u.goal.z - u.z) < .3) { next('set'); u.mem.laden = 0; h.from = S.pos(b); h.q = qa(b.rb.rotation()); } }
  if (h.step === 'set') { us.root(u); u.face = [h.s.x, .8, h.s.z]; u.pose = ANIM.repair; u.poseT = (t % 60) / 60; us.note(u, 'repair', `Filling the gap with ${name}`); if (t - h.at >= SET) { const ok = place(us, u, h); k!.hauls.delete(u); u.mem.job = ''; u.mem.laden = 0; if (ok) us.service(u); else h.s.not = t + 8 * HZ; us.go(u, null); return; } }
  bear(us, u, h);
}
/** Where it ends up: wood on its end, stone on what is there already. */
function pose(S: Simulation, h: Haul): { p: V3; q: [number, number, number, number] } {
  const b = h.b, { x, z, ax } = h.s, c = S.nav.cell(x, z), g = S.nav.base[c], yaw = Math.atan2(-ax[1], ax[0]), d = b.dims;
  if (b.kind === 'log') return { p: [x, g + d[1] / 2 + .01, z], q: yawQ(yaw) };
  if (b.kind === 'board') { const long = d.indexOf(Math.max(...d)), thin = d.indexOf(Math.min(...d)); /* long side up, thin side across the way through */
    const up: V3 = [0, 0, 0], off: V3 = [0, 0, 0]; up[long] = 1; off[thin] = 1; return { p: [x, g + d[long] / 2 + .01, z], q: qmul(yawQ(yaw), turn(long, thin)) }; }
  return { p: [x, Math.max(g, S.nav.height[c]) + (b.kind === 'boulder' ? d[0] : d[1] / 2) + .02, z], q: yawQ(yaw) };
}
/** The turn that brings one axis of a board upright and another one to z. */
const turn = (long: number, thin: number): [number, number, number, number] => {
  const first = long === 0 ? axisQ([0, 0, 1], Math.PI / 2) : long === 2 ? axisQ([1, 0, 0], -Math.PI / 2) : [0, 0, 0, 1] as [number, number, number, number], a: V3 = [0, 0, 0]; a[thin] = 1; const w = rot(first, a);
  return Math.abs(w[2]) > .7 ? first : qmul(axisQ([0, 1, 0], Math.PI / 2), first);
};
function place(us: Units, u: Person, h: Haul) {
  const S = us.sim, b = h.b, wood = b.kind === 'log' || b.kind === 'board', { p, q } = pose(S, h), R = S.R; if (b.gone || !open(S, h.s)) { let_(S, h); return false; }
  const half: V3 = b.kind === 'log' ? [b.dims[0], b.dims[1] / 2, b.dims[0]] : b.kind === 'boulder' ? [b.dims[0], b.dims[0], b.dims[0]] : [b.dims[0] / 2, b.dims[1] / 2, b.dims[2] / 2];
  // nobody stands there, and it does not go into anything solid
  const shape = new R.Cuboid(...half.map(x => Math.max(.02, x - .05)) as V3), hit = S.w.intersectionWithShape(v(p), qo(q), shape, undefined, undefined, undefined, b.rb, c => { const o = S.bodyOf(c); return !!o && o !== b && !o.held && o.kind !== 'trap' && !(o.kind === 'unit' && (o.hp <= 0 || us.of(o)?.state === 'down')); });
  if (hit) { let_(S, h); return false; }
  let_(S, h); b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
  if (wood) {
    // A new part, so that the castle does not count it among its own. A foot in the ground is all that holds it.
    const k = S.make(b.id + 'x', b.id, b.kind, [...b.dims] as V3, p, q, false, { cut: b.cut, ends: b.ends, type: b.type, wear: Math.max(.25, b.wear), wreckPart: b.wreckPart }); k.origin = b.origin ?? b.parent ?? b.id; k.braced = 'hole'; S.remove(b); S.link(`plug-${k.id}`, null, k, [p[0], p[1] - half[b.kind === 'log' ? 1 : b.dims.indexOf(Math.max(...b.dims))], p[2]], 'rope');
  } else { b.rb.setTranslation(v(p), true); b.rb.setRotation(qo(q), true); b.braced = 'hole'; }
  S.emit('repair', u.id, `${label(u.id)} filled the gap with ${label(b.id)}`, p, { other: b.id }); S.later(() => S.refresh()); return true;
}
/** Out of his hands. */
function let_(S: Simulation, h: Haul) { const b = h.b; if (b.gone || !b.held) return; b.held = undefined; b.col.setCollisionGroups(h.groups); b.rb.setGravityScale(1, true); b.shifted = true; }
function drop(us: Units, u: Person, wait = 1) { const k = sites.get(us.sim), h = k?.hauls.get(u); if (!h) return; let_(us.sim, h); h.s.not = us.sim.tick + wait * HZ; k!.hauls.delete(u); u.mem.laden = 0; if (u.mem.job === 'plug') u.mem.job = ''; }
/** What he has hold of comes along with him: a light thing at his chest, a heavy one behind him over the ground. Then up on its end. */
function bear(us: Units, u: Person, h: Haul) {
  const S = us.sim, b = h.b, t = S.tick; if (b.gone) return; const ease = (x: number) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, light = b.rb.mass() <= HOLD, d = b.dims, long = b.kind === 'log' ? 1 : b.kind === 'boulder' ? 0 : d.indexOf(Math.max(...d)), L = b.kind === 'log' ? d[1] / 2 : b.kind === 'boulder' ? d[0] : d[long] / 2, flat = long === 1 ? axisQ([1, 0, 0], Math.PI / 2) : long === 0 ? axisQ([0, 1, 0], Math.PI / 2) : [0, 0, 0, 1] as [number, number, number, number];
  const thick = b.kind === 'log' || b.kind === 'boulder' ? d[0] : Math.min(...d.filter((_, i) => i !== long)) / 2, f = [Math.sin(u.yaw), Math.cos(u.yaw)], feet = us.feet(u), to: V3 = light ? [u.x + f[0] * (thick + .3), feet + 1, u.z + f[1] * (thick + .3)] : [u.x - f[0] * (L + .3), feet + thick + .1 + .12 * L, u.z - f[1] * (L + .3)];
  let q = light ? qmul(yawQ(u.yaw + Math.PI / 2), flat) : qmul(yawQ(u.yaw), flat), p = to, k = 1, from = h.from, fq = h.q;
  if (h.step === 'lift') k = ease((t - h.at) / LIFT); else if (h.step === 'set') { const end = pose(S, h); p = end.p; q = end.q as typeof q; k = ease((t - h.at) / (SET - 12)); }
  const s = fq[0] * q[0] + fq[1] * q[1] + fq[2] * q[2] + fq[3] * q[3] < 0 ? -1 : 1, m = fq.map((x, i) => x + (q[i] * s - x) * k), l = Math.hypot(...m) || 1;
  b.rb.setTranslation(v([from[0] + (p[0] - from[0]) * k, from[1] + (p[1] - from[1]) * k + (h.step === 'set' ? .25 * Math.sin(Math.PI * k) : 0), from[2] + (p[2] - from[2]) * k]), true); b.rb.setRotation(qo(m.map(x => x / l) as typeof q), true); b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
}
/** Whoever is down, or busy with something else, has let go. */
export function bracingBefore(us: Units) { const k = sites.get(us.sim); if (!k?.hauls.size) return; for (const u of [...k.hauls.keys()]) if (!able(u) || u.mem.job !== 'plug') drop(us, u); }
