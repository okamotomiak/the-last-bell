import * as T from 'three';
import { ANIM, HZ } from '../../../sim/tune.ts';
import { flinch, RISING, usual, yaw, type ClipRig, type Look, type Unit } from '../infernalPlay.ts';

const { atan2, cos, floor, min, PI, sin } = Math, ease = T.MathUtils.smoothstep, clamp = T.MathUtils.clamp;
const Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1), up = new T.Vector3(), q = new T.Quaternion();
const LEGS = /^(base|hip|knee|foot|toe|tail)/, TAIL = ['tail', 'tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6'];
/** Seconds of the landing the simulation holds him for. The roll runs on past it. */
const ROLL = .35;

/** The tick this blow began. Its phase goes back to nought when the next one starts. */
function began(l: Look) {
  const at = (t: number) => { const a = l.then(t); return a && floor(a[8] + .001) === ANIM.strike ? a[8] - ANIM.strike : -1; };
  let b = l.tick, p = l.phase;
  for (let a = b - 6; a > l.tick - 150; a -= 6) {
    const k = at(a); if (k >= 0 && k <= p + .001) { b = a; p = k; continue; }
    while (b - a > .1) { const m = (a + b) / 2, x = at(m); if (x >= 0 && x <= p + .001) b = m; else a = m; }
    break;
  }
  return b;
}
/** Both hands and all his weight for timber, two sorts of blow for people. */
function blow(rig: ClipRig, l: Look) {
  rig.phase(which(l), l.phase);
}
const which = (l: Look) => l.state === 'breach' ? 'Chop' : l.rec && (floor(began(l) / 7 + .5) * 7919 >> 2) % 5 < 2 ? 'Strike2' : 'Strike';
/** Whoever dies of it is gone for the simulation as the pick lands. The pick still swings through, out of the wood or round him. */
function through(rig: ClipRig, l: Look, was: { code: number; at: number }) {
  const from = Math.round(was.at), end = l.before(from - 1), a = l.then(from - 13), b = l.then(from - 5);
  if (!end || !a || !b || end.code !== ANIM.strike || end.phase < .5 || end.dead || end.state === 'fallen') return;
  const at = end.phase + (l.tick - from + 1) * clamp((b[8] - a[8]) / 8, .01, .03);
  if (at < 1) rig.phase(which(end), at, 1 - ease(at, .75, 1));
}
/** How far over the body is at a tick, and which way, from the way he faced: 0 is on his face. */
function tips(l: Look, tick: number, face: number) {
  const a = l.then(tick); if (!a) return { over: 0, way: 0 };
  up.copy(Y).applyQuaternion(q.set(a[3], a[4], a[5], a[6])); const way = atan2(up.x, up.z) - face;
  return { over: Math.hypot(up.x, up.z), way: atan2(sin(way), cos(way)) };
}
/** Down, dead or getting up. The body tips the way the battle pushes it, so he goes on his face or his back, turned that way. */
function felled(rig: ClipRig, l: Look) {
  const fall = l.last('fall'), rose = l.last('recover'), down = l.dead ? l.last('down') : undefined, from = fall && (!rose || rose.tick < fall.tick) ? fall.tick : down?.tick ?? fall?.tick ?? l.since;
  if (!Number.isFinite(from)) return;
  const was = l.then(from - 1) ?? l.then(from), face = was ? yaw(q.set(was[3], was[4], was[5], was[6])) : 0, rising = l.state === 'recovering' && !l.dead;
  const k = rising ? clamp((l.tick - l.since) / RISING, 0, 1) : 0, back = cos(tips(l, min(l.tick, from + 4), face).way) < 0;
  const now = tips(l, rising ? l.since : l.tick, face), t = (l.tick - from) / HZ, end = back ? '_Back' : '';
  if (rising) rig.phase('Rise' + end, k); else rig.play((l.dead ? 'Death' : 'Fall') + end, l.dead && down && down.tick > from ? Infinity : t);
  // he lies along the body: at most a quarter turn from where he faced
  let turn = back ? now.way - PI * Math.sign(now.way || 1) : now.way; turn = clamp(turn, -PI / 2, PI / 2) * ease(now.over, .1, .7) * (1 - ease(k, .15, .75));
  const b = rig.joints.base; q.setFromAxisAngle(Y, turn); b.q.premultiply(q); b.p.applyQuaternion(q);
  l.standing = true; return true;
}

/** Ticks over which he goes from standing to running. A body sets off in one, and he would snap into his stride. */
const SETS_OFF = 16, WALK = .55, RUN = 1.155;
/** How much he goes and how much of that is a run, the mean of the last few ticks. */
function strides(l: Look) {
  const at: (ArrayLike<number> | undefined)[] = []; for (let k = 0; k <= SETS_OFF + 24; k += 2) at.push(l.then(l.tick - k));
  let go = 0, run = 0, n = 0;
  for (let i = 0; i <= SETS_OFF / 2; i++) {
    const a = at[i], b = at[i + 12] ?? at.slice(i, i + 12).findLast(Boolean), v = l.rec ? a && b && a !== b ? Math.hypot(a[0] - b[0], a[2] - b[2]) * HZ / 24 : 0 : l.speed;
    go += ease(v, .05, .35); run += ease(v, .9, 1.4); n++;
  }
  return { go: go / n, run: run / n };
}
/** Standing, walking, running, and when nobody is near he cannot keep still. */
function about(rig: ClipRig, l: Look) {
  const { go, run } = strides(l), gait = (clip: string, stride: number, w: number) => rig.play(clip, l.walked / stride * rig.seconds(clip), w, true);
  rig.play('Idle', l.time, 1, true);
  const t = T.MathUtils.euclideanModulo(l.time, 11), long = rig.seconds('Cackle'), since = Number.isFinite(l.since) ? (l.tick - l.since) / HZ : 9, calm = l.state === 'fight' ? 1 - ease(since, 0, .25) : 1;
  if (t < long) rig.play('Cackle', t, (1 - go) * calm * ease(t, 0, .25) * ease(long - t, 0, .25));
  gait('Walk', WALK, go); gait('Run', RUN, run);
}

const unit: Unit = {
  gaits: [{ clip: 'Walk', stride: WALK, upTo: 1.15 }, { clip: 'Run', stride: RUN }],
  blend: .13,
  follow: false, // his own, below: it has to be the same blow of the three
  move(rig, l) {
    if ((l.dead || l.state === 'fallen' || l.state === 'recovering') && felled(rig, l)) return;
    const { code } = l, before = code === ANIM.vault || code === ANIM.move ? l.previous(60) : undefined;
    if (code === ANIM.move) about(rig, l); else usual(rig, l, unit);
    let over = true; // these lie over the flinch that `usual` gave him
    if (code === ANIM.strike) blow(rig, l);
    else if (code === ANIM.vault) { if (before?.code === ANIM.leap) rig.play('Roll', (l.tick - before.at) / HZ); else rig.phase('Vault', l.phase); }
    else if (code === ANIM.climb) rig.phase('Climb', l.phase * 2 % 1); // two hands up the ladder for each turn of the act
    else if (code === ANIM.repair || code === ANIM.crank || code === ANIM.work || code === ANIM.pull) rig.play('Repair', l.time, 1, true);
    else if (code === ANIM.push || code === ANIM.throw) { about(rig, l); rig.play('Carry', l.time, 1, true, j => !LEGS.test(j)); }
    else if (code === ANIM.move) {
      if (before?.code === ANIM.strike) through(rig, l, before);
      const since = before ? (l.tick - before.at) / HZ : Infinity;
      if (before?.code === ANIM.vault && since < .35) { // still coming out of the roll as the battle lets him go
        const a = l.then(before.at - ROLL * HZ - 4); if (a && floor(a[8] + .001) === ANIM.leap) rig.play('Roll', ROLL + since, 1 - ease(since, .12, .35));
      }
    }
    else over = false;
    if (over) flinch(rig, l);
    // into a bend he leans, and the tail swings out after him
    if (code === ANIM.move && l.speed > .5) {
      const w = clamp(l.turning(14), -5, 5) * ease(l.speed, .5, 2); if (Math.abs(w) > .02) {
        rig.joints.base.q.premultiply(q.setFromAxisAngle(Z, -w * .055)); for (const j of TAIL) rig.joints[j].q.premultiply(q.setFromAxisAngle(Y, -w * .05)); rig.joints.neck.q.premultiply(q.setFromAxisAngle(Y, w * .07));
      }
    }
  },
};
export default unit;
