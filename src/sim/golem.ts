// The forest golem: slow, enormously heavy, and only siege stones, bolts and falling loads really hurt it.
// It commits to one act at a time. The act and its progress travel in the ordinary pose channel, so replays need nothing new.
import { label, type V3 } from './model.ts';
import type { Harm } from './wounds.ts';
import type { Body } from './sim.ts';
import type { Person, Units } from './units.ts';
import { ANIM, HZ } from './tune.ts';
import { dist } from './math.ts';
import { isPiece, isRigid } from './sim.ts';
import { chopTime, nearest } from './raiders.ts';

export type Act = 'awaken' | 'strike' | 'quake' | 'stagger';
/** Length of each act in ticks. The drawn clips stretch to fit. */
export const ACT: Record<Act, number> = { awaken: 240, strike: 150, quake: 276, stagger: 90 };
/** The part of an act at which the fists arrive. Taken from the clips. */
export const CONTACT = { strike: .57, quake: .52 };
/** A golem never climbs, shoots or works, so four of those codes are free for what it does do. */
export const GOLEM_POSE: Record<Act, number> = { awaken: ANIM.work, strike: ANIM.sweep, quake: ANIM.leap, stagger: ANIM.cower };
/** Ticks from its death to the ground, and to the heap of stone it leaves. */
export const FALLS = 120, CRUMBLES = 300;
const REACH = 3.5, SHOCK = 4.8;
/** What gets through the stone. A thrown stone or a falling log counts in full. */
const SOAK: Record<Harm, number> = { arrow: .15, bolt: .4, cut: .22, spike: .4, burn: .3, blow: 1 };
export const soak = (amount: number, how: Harm) => amount >= 99 ? amount : amount * (how === 'bolt' && amount > 2 ? .7 : SOAK[how]); // a ballista's bolt bites, a crossbow's does not
/** Hit points a moving load costs it. Its own rubble has to be heavy to count. */
export const battered = (o: Body, J: number) => o.kind === 'boulder' || o.kind === 'bolt' ? J / 360 : (J - 700) / 900;

function begin(us: Units, u: Person, kind: Act, yaw = u.yaw, to = u) {
  u.act = { kind, start: us.sim.tick, yaw, hit: false }; u.mem.job = kind; u.mem.jam = 0;
  if (kind === 'strike' || kind === 'quake') us.sim.exchange({ tick: us.sim.tick, from: u.b.slot, to: to.b.slot, bash: false, result: 'windup', pos: us.at(to) });
}
export function awaken(us: Units, u: Person) { begin(us, u, 'awaken'); us.note(u, 'seek', 'Waking'); }

/** Hard blows close together break its stride. It cannot be kept off balance for good. */
export function rattle(us: Units, u: Person, amount: number) {
  const t = us.sim.tick, m = u.mem, left = Math.max(0, Number(m.poise ?? 0) - (t - Number(m.poiseAt ?? t)) / HZ);
  m.poise = left + amount; m.poiseAt = t;
  if (amount >= 2.5 || left + amount >= 5) stagger(us, u, 'Staggered by heavy blows');
}
export function stagger(us: Units, u: Person, why: string) {
  const t = us.sim.tick; if (u.act?.kind === 'awaken' || u.act?.kind === 'stagger' || t < Number(u.mem.steady ?? 0)) return;
  u.mem.steady = t + ACT.stagger + 4 * HZ; u.mem.poise = 0; if (u.cap > 0) us.letGo(u);
  begin(us, u, 'stagger'); us.note(u, 'hesitate', why);
}

/** Everything standing that its fists could break. Never the bell or its frame. */
const breakable = (b: Body) => !b.gone && !b.frame && b.side !== 'raid' && (isPiece(b) || isRigid(b) || b.kind === 'building' || b.kind === 'engine');
/** A blow of so many seconds of axe work, less for stone and for a part that others hold up. */
function smash(us: Units, u: Person, b: Body, force: number, at: V3, push: V3) {
  const S = us.sim, stone = b.kind === 'stone' || b.kind === 'wedge';
  if (b.kind === 'engine') { const e = S.engines.find(b.id); if (e?.alive) S.engines.damage(e, force / 3, u.id, 'Smashed'); return; }
  const held = S.links.reduce((n, l) => n + +(l.a === b || l.b === b), 0), T = S.T;
  const amount = force * (stone ? .33 / T.stoneStrength : 1 / T.woodStrength) / (1 + .12 * Math.min(4, held)) / chopTime(b, 0) * T.chopRate;
  const broke = S.damage(b, amount, u.id, 'Smashed', at);
  if (b.kind === 'building' || (!broke && !isPiece(b))) return;
  for (const o of broke ? [S.body(b.id + 'a'), S.body(b.id + 'b')] : [b]) if (o && !o.gone && o.rb.isDynamic()) {
    const m = Math.min(o.rb.mass(), 160); o.rb.applyImpulseAtPoint({ x: push[0] * m, y: push[1] * m, z: push[2] * m }, { x: at[0], y: at[1], z: at[2] }, true);
  }
}
function knock(us: Units, u: Person, o: Person, x: number, z: number, speed: number, lift: number, harm: number, how: string) {
  const S = us.sim, heavy = o.type === 'knight' ? .65 : 1;
  o.b.rb.applyImpulse({ x: x * speed * heavy * o.mass, y: lift * heavy * o.mass, z: z * speed * heavy * o.mass }, true);
  if (harm > 0) us.hurt(o, Math.max(1, harm - +(o.type === 'knight')), u.id, how);
  if (o.hp > 0) { us.topple(o, 'Thrown by the golem', u.id); o.mem.flung = 1; }
  S.exchange({ tick: S.tick, from: u.b.slot, to: o.b.slot, bash: true, result: 'hit', pos: [o.x, o.y + .2, o.z] });
}
const standing = (o: Person) => !o.b.gone && !o.mem.hidden && o.hp > 0 && o.state !== 'down' && o.state !== 'fallen' && o.state !== 'recovering';

/** One arm across the front. Everyone and everything in the arc takes it. */
function strike(us: Units, u: Person) {
  const S = us.sim, { yaw } = u.act!, x = Math.sin(yaw), z = Math.cos(yaw), feet = us.feet(u), eye: V3 = [u.x, feet + 2.9, u.z];
  for (const o of [...us.list]) {
    if (o.side === u.side || !standing(o)) continue;
    const dx = o.x - u.x, dz = o.z - u.z, d = Math.hypot(dx, dz) || 1, up = us.feet(o) - feet;
    if (d > REACH || dx * x + dz * z < .25 * d || up < -.9 || up > 3.1 || !S.shots.sees(eye, [o.x, o.y + .3, o.z])) continue;
    knock(us, u, o, dx / d, dz / d, 7.5, 4.6, 3, 'Struck down by a golem');
  }
  const P: V3 = [u.x + x * 2.1, feet + 1.3, u.z + z * 2.1];
  for (const b of S.bodies.filter(breakable)) {
    // the fist comes through at every height from knee to chest
    const at = nearest(S, b, P), d = Math.hypot(at[0] - P[0], Math.max(0, Math.abs(at[1] - P[1]) - .9), at[2] - P[2]); if (d > 1.5) continue;
    const near = 1 - d / 1.5 * .8; smash(us, u, b, 17 * near, at, [x * 4 * near, near, z * 4 * near]);
  }
  S.emit('slam', u.id, 'The golem struck', P, { power: .4 });
}
/** Both fists into the ground. The shock runs along it, so what stands on it suffers and what is up high only falls when its footing goes. */
function quake(us: Units, u: Person) {
  const S = us.sim, { yaw } = u.act!, feet = us.feet(u), C: V3 = [u.x + Math.sin(yaw) * 2, feet, u.z + Math.cos(yaw) * 2];
  shock(us, u, C, SHOCK, 3, 'Crushed by the golem’s slam');
  for (const b of S.bodies.filter(breakable)) {
    const at = nearest(S, b, C), d = Math.hypot(at[0] - C[0], at[2] - C[2]); if (d > SHOCK || at[1] > feet + .7) continue;
    const near = (1 - d / SHOCK) ** 1.3, k = d || 1; smash(us, u, b, 21 * near, at, [(at[0] - C[0]) / k * 4 * near, 2 * near, (at[2] - C[2]) / k * 4 * near]);
  }
  S.realm?.mark(C, 'dent'); S.emit('slam', u.id, 'The golem slammed the ground', C, { power: 1 });
}
function shock(us: Units, u: Person, C: V3, radius: number, harm: number, how: string) {
  for (const o of [...us.list]) {
    if (o === u || o.type === 'golem' || !standing(o) || Math.abs(us.feet(o) - C[1]) > .6) continue;
    const dx = o.x - C[0], dz = o.z - C[2], d = Math.hypot(dx, dz) || 1, near = 1 - d / radius; if (near <= 0) continue;
    const foe = o.side !== u.side; if (!foe && near < .4) continue; // its own side only suffers up close, and only a tumble
    knock(us, u, o, dx / d, dz / d, 2.2 + 5.5 * near, 2.4 + 2.6 * near, foe ? Math.ceil(harm * near) : 0, how);
  }
}

export function golemBrain(us: Units, u: Person) {
  const S = us.sim, t = S.tick, a = u.act;
  if (a) {
    const p = (t - a.start) / (ACT[a.kind] * (a.kind === 'strike' ? 1 + (u.grip - 1) * .4 : 1));
    if (p >= 1) { u.act = undefined; u.mem.job = ''; u.pose = 0; u.next = t; u.plannedAt = -1; u.path = []; return; }
    us.root(u); u.pose = GOLEM_POSE[a.kind]; u.poseT = p;
    if (!a.hit && (a.kind === 'strike' || a.kind === 'quake') && p >= CONTACT[a.kind]) { a.hit = true; (a.kind === 'strike' ? strike : quake)(us, u); }
    return;
  }
  if (u.state === 'capture') return;
  u.pose = 0; u.poseT = 0; if ((t + u.i) % 6) return;
  const feet = us.feet(u), eye: V3 = [u.x, feet + 2.9, u.z], ready = t >= Number(u.mem.quakeAt ?? 0);
  const aim = (x: number, z: number) => Math.atan2(x - u.x, z - u.z);
  const slam = (yaw: number, why: string) => { u.mem.quakeAt = t + 14 * HZ; begin(us, u, 'quake', yaw); us.note(u, 'fight', why); };
  const foes = us.list.filter(o => o.side !== u.side && standing(o) && Math.hypot(o.x - u.x, o.z - u.z) < 4.4 && us.feet(o) - feet > -.9 && us.feet(o) - feet < 3.1 && S.shots.sees(eye, [o.x, o.y + .3, o.z]));
  if (foes.length) {
    const low = foes.filter(o => us.feet(o) - feet < .6), f = foes.reduce((a, b) => Math.hypot(a.x - u.x, a.z - u.z) <= Math.hypot(b.x - u.x, b.z - u.z) ? a : b);
    if (ready && low.length >= 3) return slam(aim(low.reduce((s, o) => s + o.x, 0) / low.length, low.reduce((s, o) => s + o.z, 0) / low.length), 'Raising both fists');
    if (Math.hypot(f.x - u.x, f.z - u.z) < 2.9) { begin(us, u, 'strike', aim(f.x, f.z), f); return us.note(u, 'fight', `Swinging at ${us.name(f)}`); }
  }
  const touch = (b: Body, r: number) => { const q = nearest(S, b, [u.x, feet + 1.3, u.z]); return q[1] - feet < 3.2 && Math.hypot(q[0] - u.x, q[2] - u.z) < r ? q : null; };
  const hit = (b: Body, q: V3) => {
    const many = S.bodies.filter(o => breakable(o) && isPiece(o) && dist(S.pos(o), q) < 3).length;
    if (ready && many >= 5) return slam(aim(q[0], q[2]), `Bringing its fists down by ${label(b.id)}`);
    begin(us, u, 'strike', aim(q[0], q[2])); us.note(u, 'breach', `Smashing ${label(b.id)}`);
  };
  for (const b of S.bodies) if ((b.kind === 'engine' || b.kind === 'building') && breakable(b)) { const q = touch(b, 2.6); if (q) return hit(b, q); }
  if (us.war.reach(u)) {
    if (Number(u.mem.jam ?? 0) > 1) { const b = S.bodies.find(b => breakable(b) && touch(b, 1.6)); if (b) return hit(b, touch(b, 1.6)!); }
    if (u.mem.job !== 'go') { u.mem.job = 'go'; us.go(u, null); u.state = 'wait'; u.reason = ''; }
    return;
  }
  const was = u.mem.job === 'breach' ? S.body(u.mem.piece as string) : undefined, q = was && touch(was, 2.4); if (was && q) return hit(was, q);
  if (was && t < Number(u.mem.look ?? 0)) return; u.mem.look = t + 60;
  const n = S.nav, B = us.objective(u), memo = new Map<string, number>();
  const through = (id: string) => { let k = memo.get(id); if (k === undefined) { const b = S.body(id); memo.set(id, k = !b || !breakable(b) ? Infinity : b.kind === 'engine' ? 8 : 2 + chopTime(b) * (b.kind === 'stone' || b.kind === 'wedge' ? 2 : 1)); } return k; };
  const r = n.path(u.x, u.z, B[0], B[2], 1.6, u.size, u.seed, { through }), b = r.ok && r.breach.length ? S.body(r.breach[0]) : undefined;
  if (!b) return us.war.muster(u, 'Looking for a way through');
  const i = r.cells.findIndex(c => n.blocked[u.size][c] || n.height[c] > feet + .6), c = r.cells[Math.max(0, i - 1)], near = touch(b, 2.4);
  if (near) return hit(b, near);
  u.mem.job = 'breach'; u.mem.piece = b.id; us.go(u, { x: n.x(c), z: n.z(c), r: .2, why: `Going for ${label(b.id)}` }, { through }); us.note(u, 'breach', `Making for ${label(b.id)}`);
}

/** Runs while it lies dead: the ground shakes when it lands, and in the end only stone is left. */
export function collapse(us: Units, u: Person) {
  const S = us.sim, t = S.tick - u.since, x = Math.sin(u.yaw), z = Math.cos(u.yaw), feet = us.feet(u);
  if (t === FALLS) { const C: V3 = [u.x + x * 1.6, feet, u.z + z * 1.6]; shock(us, u, C, 2.8, 2, 'Crushed under the falling golem'); S.emit('slam', u.id, 'The golem crashed down', C, { power: .7 }); }
  if (t !== CRUMBLES) return;
  S.later(() => {
    S.remove(u.b); S.emit('slam', u.id, 'Only stone is left', [u.x + x, feet, u.z + z], { power: .45 });
    // ponytail: at most three heaps' worth of stone, fewer pieces once the yard is crowded
    const mass = [700, 500, 450, 350, 250, 150].slice(0, S.bodies.filter(b => !b.gone).length > 500 ? 3 : 6);
    mass.forEach((m, k) => {
      const f = [.9, 2, -.1, 1.5, 2.6, .5][k], s = [0, .55, .6, -.75, -.4, -.7][k];
      const b = S.boulder([u.x + x * f + z * s, feet + .5 - k * .04, u.z + z * f - x * s], [z * s, 0, -x * s], m, 'raid', u.id); b.rb.setAngularDamping(4);
    });
  });
}
