// The Infernal Golem and the three Imps on its back. The clips come from art/infernal/infernalGolem.
import * as T from 'three';
import { ANIM, HZ } from '../../../sim/tune.ts';
import { INFERNAL_RIDERS } from '../../../sim/model.ts';
import { flinch, RISING, stand, yaw, type ClipRig, type Joint, type Look, type Unit } from '../infernalPlay.ts';

const { atan2, cos, sin, min, max, PI } = Math, ease = T.MathUtils.smoothstep, Y = new T.Vector3(0, 1, 0);
/** Metres in one loop of the walk: 1.09 model units. */
export const STRIDE = 2.56;
/** Which clip empties which seat. The last seat filled goes first. */
export const THROWS = ['Throw_Middle', 'Throw_Left', 'Throw_Right'] as const;
/** What is left of the get-up once the battle has the body on its feet, of a throw after the release, in seconds. */
const STRAIGHTEN = .9, FOLLOW = 1.3;
const lower = (j: string) => /^(base|hip|knee|foot|toe|bell|rag|flap)/.test(j), upper = (j: string) => !lower(j);

/** The tick on which this blow began. The same for every picture of it, so that a blow stays the blow it is. */
export function began(l: Look) {
  const at = (t: number) => l.then(t)?.[8];
  let t = l.tick, p = l.code + l.phase;
  for (let i = 0; i < 24; i++) { const a = at(t - 6); if (a === undefined || Math.floor(a + .001) !== l.code || a > p + .001) break; p = a; t -= 6; }
  let a = t - 6, b = t; while (b - a > .5) { const m = (a + b) / 2, v = at(m); if (v === undefined || Math.floor(v + .001) !== l.code || v > p + .001) a = m; else b = m; }
  return b;
}
/** Two blows for people by turns, a third with both fists once nothing rides on its back. Left and right for a wall. */
export function blow(l: Look) {
  const n = Math.round(began(l) / 102) + l.body.slot, wall = l.state === 'breach', kinds = wall ? ['Punch_Right', 'Punch_Left'] : l.broken ? ['Smash', 'Hook', 'Strike'] : ['Strike', 'Hook'];
  return kinds[n % kinds.length];  // a swing is 102 ticks, so blows that follow each other alternate
}

const up = new T.Vector3();
/** How far over it is falling, and where to. 0 is on its face, 1 on its back, and `turn` is what is missing between that and the way the body really goes. */
function falling(l: Look) {
  const go = l.last('down'), fell = l.last('fall'), rose = l.last('recover'), from = fell && (!rose || rose.tick < fell.tick) ? fell.tick : go?.tick ?? l.since, was = l.then(from - 1), Q = new T.Quaternion();
  const face = yaw(was ? Q.set(was[3], was[4], was[5], was[6]) : l.turned); up.set(0, 1, 0).applyQuaternion(l.turned);
  const far = Math.hypot(up.x, up.z); if (far < .02) return { back: 0, turn: 0 };
  let a = atan2(up.x, up.z) - face; a = atan2(sin(a), cos(a)); const back = Math.abs(a) > PI * .6 ? 1 : 0;
  if (back) a = atan2(sin(a - PI), cos(a - PI));
  return { back, turn: a * ease(far, .1, .8) };
}
function swivel(rig: ClipRig, turn: number) { if (!turn) return; const q = new T.Quaternion().setFromAxisAngle(Y, turn), b = rig.joints.base; b.p.applyQuaternion(q); b.q.premultiply(q); }
/** One clip on its face, the other on its back, and which of them only shows once it has begun to tip. */
function lay(rig: ClipRig, l: Look, front: string, back: string, at: number) { const f = falling(l); rig.play(f.back ? back : front, at); return f; }

function going(rig: ClipRig, l: Look) {
  const bare = l.broken ? ease(l.ago('spill'), 0, 1.2) : 0, w = ease(l.speed, .05, .4), at = l.walked / STRIDE * rig.seconds('Walk');
  rig.play('Idle', l.time, 1, true); rig.play('Idle_Empty', l.time, bare, true);
  rig.play('Walk', at, w, true); rig.play('Walk_Empty', at, w * bare, true);
}
/** The battle ends a blow as it lands if it kills. The fist still goes all the way. */
function through(rig: ClipRig, l: Look) {
  const was = l.code === ANIM.move ? l.previous(60) : undefined; if (was?.code !== ANIM.strike) return;
  const from = Math.round(was.at), end = l.before(from - 1); if (!end || end.phase < .5 || end.state === 'fallen') return;
  const at = end.phase + (l.tick - from + 1) / 102; if (at < 1) rig.phase(blow(end), at, 1 - ease(at, .75, 1));
}
function move(rig: ClipRig, l: Look) {
  const s = (l.tick - l.since) / HZ;
  if (l.dead) {
    const fell = l.last('down')?.tick ?? (Number.isFinite(l.body.died) ? l.body.died : l.since), t = Number.isFinite(fell) ? (l.tick - fell) / HZ : Infinity;
    const lay0 = l.then(fell - 1), flat = !!lay0 && 1 - 2 * (lay0[3] ** 2 + lay0[5] ** 2) < .6;
    const f = lay(rig, l, 'Death', 'Death_Back', flat ? Infinity : t); swivel(rig, f.turn); l.standing = true; return;
  }
  if (l.state === 'fallen') {
    const f = lay(rig, l, 'Fall', 'Fall_Back', s), whole = rig.seconds('Fall');
    if (s > whole) rig.play(f.back ? 'Beetle' : 'Prone', s - whole, ease(s, whole, whole + .4), true);
    swivel(rig, f.turn); l.standing = true; return;
  }
  if (l.state === 'recovering') { const f = lay(rig, l, 'Rise', 'Rise_Back', min(1, (l.tick - l.since) / RISING) * .7); swivel(rig, f.turn); l.standing = true; return; }
  going(rig, l);
  const rose = l.ago('recover');
  if (rose < STRAIGHTEN && l.code !== ANIM.throw) {  // on its feet again, and still bent under the load
    const w = 1 - ease(rose, .3, STRAIGHTEN), lay = l.before(l.tick - Math.round(rose * HZ) - RISING + 2), clip = lay && falling(lay).back ? 'Rise_Back' : 'Rise';
    rig.play(clip, .7 + rose, w * (1 - ease(l.speed, .1, .5)), false, lower); rig.play(clip, .7 + rose, w, false, upper);
  }
  const thrown = l.ago('throw');
  if (thrown < FOLLOW && l.code === ANIM.move) {
    rig.play('Throw_After', thrown, (1 - ease(thrown, .9, FOLLOW)) * (1 - ease(l.speed, .1, .5)), false, lower); rig.play('Throw_After', thrown, 1 - ease(thrown, .75, FOLLOW), false, upper);
  }
  if (l.code === ANIM.throw && l.seats > 0) rig.phase(THROWS[min(l.seats, INFERNAL_RIDERS) - 1], l.phase);
  else if (l.code === ANIM.capture) rig.play('Bell', l.time, 1, true);
  else if (l.code === ANIM.strike || l.code === ANIM.repair || l.code === ANIM.sweep || l.code === ANIM.work) rig.phase(blow(l), l.phase);
  through(rig, l);
  const lost = l.ago('spill');
  if (l.code === ANIM.throw) rig.add('Hit', l.ago('hurt'), .35); else if (lost > .5) flinch(rig, l);
  if (lost < rig.seconds('Belfry_Breaks')) rig.add('Belfry_Breaks', lost);
}

// ---- the belfry comes apart. Each piece flies from where it was when the wood gave, and lies there for a while.
const PIECES: Record<string, { v: [number, number, number]; spin: [number, number, number]; turns: number; lies: [number, number, number]; high: number; arm: [number, number, number] }> = {
  // m/s in the golem's own axes, the axis and turns until it lies, how it lies at the end (Euler), how high its middle then is and where that middle is on the resting model
  tub0:     { v: [1.7, 1.9, .9],   spin: [.6, 0, 1],   turns: -1.1, lies: [PI / 2, 1.2, 0],    high: .47, arm: [.46, 1.819, .35] },
  tub1:     { v: [.2, 2.4, 1.6],   spin: [1, 0, .3],   turns: 1.2,  lies: [PI / 2, .4, 0],     high: .47, arm: [.103, 1.862, .363] },
  tub2:     { v: [-1.6, 2.1, 1.1], spin: [.3, 0, 1],   turns: 1.2,  lies: [-PI / 2, -.9, 0],   high: .47, arm: [-.257, 1.923, .367] },
  post1:    { v: [1.3, 1.2, -1.7], spin: [1, 0, .5],   turns: -.7,  lies: [-PI / 2, .1, .7],   high: .42, arm: [.404, 1.999, .164] },
  'post-1': { v: [-1.2, 1.6, -1.9], spin: [1, 0, -.4], turns: -.8,  lies: [-PI / 2, .1, -1.1], high: .4,  arm: [-.08, 2.102, .178] },
  roof:     { v: [.3, 1.9, -2.7],  spin: [1, .2, .2],  turns: -.9,  lies: [.25, .5, .3],       high: .4,  arm: [.215, 2.501, .232] },
  toll:     { v: [-.5, 2.6, 2.3],  spin: [1, .3, .2],  turns: 1.4,  lies: [1.45, .8, 0],       high: .34, arm: [.203, 2.248, .189] },
};
const LIES = 9, SINKS = 1.5, G = 9.81;
const start = new T.Matrix4(), here = new T.Matrix4(), M = new T.Matrix4(), P = new T.Vector3(), Q = new T.Quaternion(), R = new T.Quaternion(), S = new T.Vector3(), E = new T.Euler();
function wreck(rig: ClipRig, l: Look) {
  const event = l.last('spill'), age = event ? (l.tick - event.tick) / HZ : Infinity, was = event && age < LIES ? l.before(event.tick - 1) : undefined, gone = (j: Joint) => j.s.setScalar(.001);
  if (!was) { gone(rig.joints.basket); return; }
  was.standing = false; stand(was, start); stand(l, here).invert(); const floor = was.foot, face = yaw(was.turned), size = l.size;
  for (const [name, w] of Object.entries(PIECES)) {
    const j = rig.joints[name], reach = P.set(...w.arm).applyMatrix4(start), h = reach.y - floor - w.high, up = w.v[1], land = (up + Math.sqrt(up * up + 2 * G * max(.1, h))) / G, t = min(age, land), after = max(0, age - land);
    // one low hop after it lands, sliding to a stop
    const hop = min(after, .34), slide = t + .3 * (1 - Math.exp(-after * 5)), y = age < land ? reach.y + up * t - G * t * t / 2 : floor + w.high + max(0, .5 * G * hop * (.34 - hop)) * (w.high > .3 ? .8 : .4);
    const c = cos(face), s = sin(face); S.set(reach.x + (w.v[0] * c + w.v[2] * s) * slide, y - max(0, age - LIES + SINKS) * .6, reach.z + (w.v[2] * c - w.v[0] * s) * slide);
    const k = min(1, age / (land + .25)), e = 1 - (1 - k) ** 1.6; Q.setFromAxisAngle(up3.set(...w.spin).normalize(), w.turns * 2 * PI * (1 - e)); R.setFromEuler(E.set(...w.lies)); // turning on, it ends as it is to lie
    R.multiply(Q); const lean = ease(age, 0, .22); Q.identity().slerp(R, lean); Q.premultiply(R.setFromAxisAngle(Y, face));
    // to where the piece's own joint is, from its middle
    P.set(...w.arm).sub(j.origin).multiplyScalar(-size).applyQuaternion(Q).add(S); M.compose(P, Q, S.setScalar(size)).premultiply(here);
    const parent = j.parent!; M.premultiply(here2.copy(parent.world).invert()).decompose(j.p, j.q, j.s); rig.solve();
  }
}
const here2 = new T.Matrix4(), up3 = new T.Vector3();

function finish(rig: ClipRig, l: Look) {
  if (l.broken) wreck(rig, l);
}
export default { follow: false, gaits: [{ clip: 'Walk', stride: STRIDE }], blend: .2, move, finish } satisfies Unit as Unit;
