// A dwarven vanguard on the back of a Dornak. His cables take him up its flank to the rail of the platform, he pulls himself over it, and up there he fights
// the bowmen it carries, who go for him with their knives. The beast wants him off as well: every so often it rears up and comes down hard, and then everybody has to hold on.
// When nobody is left up there it has no reason to stay, and he jumps clear of it. See "Dwarven vanguard" in DESIGN.md.
import { label, type V3 } from './model.ts';
import { ANIM, HZ } from './tune.ts';
import { clamp, qo, rot, sub, wrap, yawQ } from './math.ts';
import { aboard, DEED, LANDS, onDeck, type Deed } from './dornak.ts';
import { able, type Person, type Units } from './units.ts';

/** Ticks from the rail to his feet on the boards, and the part of them at which whoever is up there can still kick him off it. */
export const OVER = 66, KICKED = .5;
/** Where he takes hold, out from its middle, up and forward of the body it walks with: his own middle, as he hangs with both hands on the rail. And where on the rail the hooks go in. */
export const GRIP: V3 = [1.18, 2.3, -.45], HOOK: V3 = [.78, 3.05, -.45];
/** Between two blows of his, how often one lands, its harm, and how often it sends whoever it hits over the rail. */
export const BLOW = { every: 54, hits: .72, harm: 1, off: .5 } as const;
/** What the bowmen do about it, who are no swordsmen: the first of them needs a moment to understand. */
export const KNIFE = { every: 78, hits: .3, harm: 1, wakes: 40, /** one kicks at his hands as he comes over the rail */ kicks: .15 } as const;
/** How long until it first tries to shake him off, then how long between two tries, and how often one gets rid of him. */
export const REARS = { first: 2.6, every: 5.5, off: .25 } as const;
/** How far he may go up there, sideways, back and forward, how near he keeps to whoever he fights, and how fast he moves, in metres a second. */
const ROOM = [.4, -.95, .12] as const, NEAR = .66, PACE = .9;
/** When everybody up there has to hold on: from and to which part of what it does. */
const HOLDS: Partial<Record<Deed, readonly [number, number]>> = { ram: [.3, .85], toss: [.3, .8], tail: [.1, .8], stomp: [.05, .85], bellow: [0, .6] };
const E = (x: number) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

/** Those of its bowmen who are still up there and on their feet. */
export const crew = (us: Units, o: Person) => aboard(us, o).filter(f => !f.mem.off && able(f));
/** Whether there is somebody on its back to go for, and nobody else on his way to them. */
export const manned = (us: Units, u: Person, o: Person) => o.type === 'dornak' && able(o) && o.deed?.kind !== 'kneel' && crew(us, o).length > 0 && !us.list.some(x => x !== u && x.type === 'vanguard' && x.mem.board === o.id && able(x));
/** Whoever has boarded it. */
export const boarder = (us: Units, o: Person) => { const u = o.mem.boarder ? us.find(o.mem.boarder as string) : undefined; return u && able(u) && u.mem.board === o.id && (u.mem.step === 'rail' || u.mem.step === 'deck') ? u : undefined; };
/** A place on it as seen from the beast: out to its left, up from the ground, forward. */
export const from = (us: Units, o: Person, p: V3): V3 => rot(yawQ(-o.yaw), sub(p, [o.x, us.feet(o), o.z]));
/** Which side of it he is on. */
export const sideOf = (us: Units, u: Person, o: Person) => from(us, o, us.at(u))[0] >= 0 ? 1 : -1;
export const spot = (us: Units, o: Person, at: V3, side: number): V3 => onDeck(us, o, [at[0] * side, at[1], at[2]]);
/** Whether a way through the air keeps clear of its body, the last bit up to the rail aside. */
export const clearOf = (us: Units, o: Person, way: V3[]) => way.every((p, k) => { if (k > way.length - 3) return true; const q = from(us, o, p); return Math.abs(q[0]) > 1.35 || q[2] > 2.7 || q[2] < -2.6 || q[1] > 3.9; });

/** Holds him at a place on it, which carries him along. */
function carried(us: Units, u: Person, o: Person, at: V3) {
  const p = onDeck(us, o, at), rb = u.b.rb; [u.mem.dx, u.mem.dy, u.mem.dz] = at; rb.setTranslation({ x: p[0], y: p[1], z: p[2] }, true); rb.setLinvel(o.b.rb.linvel(), true); rb.setAngvel({ x: 0, y: 0, z: 0 }, true); rb.setRotation(qo(yawQ(u.yaw)), true);
  [u.x, u.y, u.z] = p; u.vx = o.vx; u.vz = o.vz;
}
/** He has the rail in his hands. */
export function seize(us: Units, u: Person, o: Person) {
  const S = us.sim, m = u.mem, q = from(us, o, us.at(u)); m.board = o.id; m.side = q[0] >= 0 ? 1 : -1; [m.gx, m.gy, m.gz] = q; m.foe = null; m.kicked = 0; o.mem.boarder = u.id; o.mem.boarded = S.tick; o.mem.rearAt = S.tick + OVER + REARS.first * HZ;
  u.b.rb.setGravityScale(0, true); u.b.col.setCollisionGroups(0); S.emit('latch', u.id, `${label(u.id)} got hold of the rail on the back of ${us.name(o)}`, us.at(u), { other: o.id });
}
/** He is off it, whichever way. */
export function leaves(us: Units, u: Person, o: Person | undefined, how: 'thrown' | 'done' | 'clear') {
  if (!u.mem.board) return; u.mem.board = null; if (o?.mem.boarder === u.id) o.mem.boarder = null; us.sim.emit('unlatch', u.id, `${label(u.id)} ${how === 'thrown' ? 'was thrown off' : 'jumped off'}`, us.at(u), { ...(o && { other: o.id }), inferred: how });
}
/** Over the rail: he hangs from it, pulls himself up till he has it under his belt, brings his legs over and drops to the boards. Returns who kicked him off it, if anybody did. */
export function climbs(us: Units, u: Person, o: Person, k: number): Person | null {
  const S = us.sim, m = u.mem, s = k / OVER, side = Number(m.side), mid = u.hh + u.r + .02, a = E(s / .16), up = E((s - .2) / .32), over = E((s - .46) / .36), down = E((s - .74) / .22);
  const hang: V3 = [+m.gx! + (side * GRIP[0] - +m.gx!) * a, +m.gy! + (GRIP[1] - +m.gy!) * a, +m.gz! + (GRIP[2] - +m.gz!) * a], floor = onDeckHeight(us, o) + mid, top = Math.max(HOOK[1] + .25, floor + .1);
  carried(us, u, o, [hang[0] + side * (-.16 * up) + (side * .4 - side * (GRIP[0] - .16)) * over, hang[1] + (top - hang[1]) * up + (floor - top) * down, hang[2]]);
  u.yaw = wrap(u.yaw + clamp(wrap(o.yaw - side * Math.PI / 2 - u.yaw), -.2, .2));
  if (m.kicked || s < KICKED) return null; m.kicked = 1; const f = crew(us, o).sort((p, q) => gap(p, u) - gap(q, u))[0]; return f && gap(f, u) < 1.1 && S.rand(S.tick, u.i + 229) < KNIFE.kicks ? f : null;
}
const onDeckHeight = (us: Units, o: Person) => onDeck(us, o, [0, 0, 0], true)[1] - us.feet(o);
const gap = (a: Person, b: Person) => Math.hypot(a.x - b.x, a.z - b.z);
/** What it is doing under them that they have to hold on for: how far along that is, or nothing. */
export function bucks(us: Units, o: Person): number { const d = o.deed, h = d && HOLDS[d.kind]; if (!d || !h) return -1; const p = (us.sim.tick - d.start) / DEED[d.kind]; return p >= h[0] && p < h[1] ? p : -1; }
/** One tick of the fight up there. 'thrown' when the beast has shaken him off, 'done' when there is nobody left. */
export function brawl(us: Units, u: Person, o: Person): 'fights' | 'holds' | 'thrown' | 'done' {
  const S = us.sim, m = u.mem, all = crew(us, o), mid = u.hh + u.r + .02, floor = onDeckHeight(us, o) + mid, at: V3 = [+m.dx!, floor, +m.dz!], p = bucks(us, o); u.pose = 0; u.poseT = 0;
  if (p >= 0) {
    carried(us, u, o, at); us.note(u, 'fight', `Holding on, ${us.name(o)} wants him off`); const d = o.deed!; if (d.kind === 'stomp' && m.bucked !== d.start && p >= LANDS) { m.bucked = d.start; if (S.rand(S.tick, u.i + 233) < REARS.off) return 'thrown'; } return 'holds';
  }
  if (!all.length) { carried(us, u, o, at); return 'done'; }
  let f = all.find(f => f.id === m.foe); if (!f) { f = all.sort((p, q) => gap(p, u) - gap(q, u))[0]; m.foe = f.id; }
  // up to him, as far as there is room
  const q = from(us, o, us.at(f)), x = at[0] - q[0], z = at[2] - q[2], L = Math.hypot(x, z) || 1, tx = clamp(q[0] + x / L * NEAR, -ROOM[0], ROOM[0]), tz = clamp(q[2] + z / L * NEAR, ROOM[1], ROOM[2]), D = Math.hypot(tx - at[0], tz - at[2]), go = Math.min(1, PACE / HZ / (D || 1)); if (D > .02) { at[0] += (tx - at[0]) * go; at[2] += (tz - at[2]) * go; }
  u.yaw = wrap(u.yaw + clamp(wrap(Math.atan2(f.x - u.x, f.z - u.z) - u.yaw), -.16, .16)); carried(us, u, o, at); us.note(u, 'fight', `Fighting ${us.name(f)} on the back of ${us.name(o)}`); if (gap(f, u) > 1.15) return 'fights';
  us.swing(u, BLOW.every, ANIM.strike, () => {
    if (!able(f) || f.mem.ride !== o.id || S.rand(S.tick, u.i + 239) >= BLOW.hits * us.combat(u).hit) return; const dir: V3 = [f.x - u.x, 0, f.z - u.z]; f.mem.away = Number(m.dx) > 0 ? -1 : 1; us.hurt(f, BLOW.harm, u.id, `Struck by ${label(u.id)}`, 'cut', undefined, dir);
    if (f.hp > 0 && S.rand(S.tick, u.i + 241) < BLOW.off) us.topple(f, `Knocked off ${us.name(o)} by ${label(u.id)}`, u.id);
  }); return 'fights';
}
/** A bowman with an axeman beside him up there puts his arrows away. False when there is none, or he cannot reach him. */
export function defends(us: Units, o: Person, beast: Person): boolean {
  const S = us.sim, u = boarder(us, beast); if (!u || u.mem.step !== 'deck' || S.tick - Number(u.mem.from) < KNIFE.wakes + o.seed % 25) return false;
  o.yaw = wrap(o.yaw + clamp(wrap(Math.atan2(u.x - o.x, u.z - o.z) - o.yaw), -.14, .14)); us.note(o, 'fight', `Fighting ${us.name(u)} on the back of ${us.name(beast)}`); if (gap(o, u) > 1.2) return true;
  us.swing(o, KNIFE.every, ANIM.strike, () => { if (able(u) && u.mem.board === beast.id && S.rand(S.tick, o.i + 251) < KNIFE.hits * us.combat(o).hit) us.hurt(u, KNIFE.harm, o.id, `Struck by ${label(o.id)}`, 'cut', undefined, [u.x - o.x, 0, u.z - o.z]); });
  return true;
}
/** Whether the beast now rears up to be rid of him. */
export function wantsOff(us: Units, o: Person): Person | null {
  const u = boarder(us, o); if (!u || us.sim.tick < Number(o.mem.rearAt ?? 0)) return null; o.mem.rearAt = us.sim.tick + REARS.every * HZ; return u;
}
