// The Gargoyle flies, and the recording says little about it: a dive and a rake hold their phase still, and it calls the whole way to a target a dive.
// So what he does in the air is read from where he went over the last second and a half. art/infernal/gargoyle has his clips.
import * as T from 'three';
import { ANIM, HZ } from '../../../sim/tune.ts';
import { usual, type ClipRig, type Look, type Unit } from '../infernalPlay.ts';

const { sin, max, min, abs, atan2 } = Math, seg = T.MathUtils.smoothstep, clamp = T.MathUtils.clamp;
const X = new T.Vector3(1, 0, 0), Z = new T.Vector3(0, 0, 1), up = new T.Vector3(), q = new T.Quaternion();
const FLYING = new Set<number>([ANIM.wall, ANIM.roof, ANIM.work]), STEP = 3, BACK = 96;
/** The rake goes in this many seconds into its clip. */
const LANDS = .27;
/** Seconds to a wingbeat. All clips that beat go by one clock, so they can be mixed. */
const BEAT = .567;

interface Moment { tick: number; code: number; y: number; vy: number; v: number; air: boolean }
/** The last moments, newest first. */
function past(l: Look) {
  const all: Moment[] = []; let before: Float32Array | undefined;
  for (let t = l.tick; t >= l.tick - BACK - STEP; t -= STEP) {
    const a = l.then(t); if (!a) break;
    const code = Math.floor(a[8] + .001), last = all[all.length - 1];
    if (last && before) { last.vy = (before[1] - a[1]) * HZ / STEP; last.v = Math.hypot(before[0] - a[0], before[2] - a[2]) * HZ / STEP; }
    all.push({ tick: t, code, y: a[1], vy: last?.vy ?? 0, v: last?.v ?? 0, air: FLYING.has(code) }); before = a;
  }
  // A strike is a rake if he came to it on the wing.
  for (let i = all.length - 2; i >= 0; i--) if (all[i].code === ANIM.strike) all[i].air = all[i + 1].air;
  if (all.length && all.every(m => m.code === ANIM.strike)) for (const m of all) m.air = abs(l.phase - .55) < .002;
  return all;
}
/** The moment what holds now began to hold, to the tick for an act; undefined if it has all along. */
const since = (all: Moment[], is: (m: Moment) => boolean) => { let i = 0; while (i < all.length && is(all[i])) i++; return i < all.length ? all[max(0, i - 1)].tick : undefined; };
/** The tick on which the strike that was still on at `t` ended: between two moments, so to the tick. */
const ended = (l: Look, t: number) => { for (let n = 1; n < STEP; n++) { const a = l.then(t + n); if (a && Math.floor(a[8] + .001) !== ANIM.strike) return t + n; } return t + STEP; };
const mean = (all: Moment[], key: 'v' | 'vy', from = 0, n = 4) => { let s = 0, k = 0; for (let i = from; i < min(all.length, from + n); i++) { s += all[i][key]; k++; } return k ? s / k : 0; };

function fly(rig: ClipRig, l: Look, all: Moment[]) {
  const seed = l.body.slot * .37 % 1, beat = l.time / BEAT + seed, v = all.length > 2 ? mean(all, 'v') : l.speed, vy = mean(all, 'vy'), ago = (t: number | undefined) => t === undefined ? Infinity : (l.tick - t) / HZ;
  const code = all[0]?.code ?? l.code, wing = (clip: string, w: number) => rig.play(clip, beat * rig.seconds(clip), w, true);
  // Getting about: beating to climb, gliding when he has height to spend, now and then on the level too, and upright on the spot.
  const slow = 1 - seg(v, 1.3, 3.6), rests = seg(sin(l.time * 1.5 + seed * 40), .25, .7) * (1 - seg(vy, .1, .8)), glides = max(rests, 1 - seg(vy, -1.7, -.7));
  wing('Flap', 1); rig.play('Glide', l.time + seed * 9, glides, true); wing('Hover', slow);
  let dive = 0, rake = 0, flare = 0;
  if (code === ANIM.work) { flare = seg(ago(since(all, m => m.code === ANIM.work)), 0, .3) * (1 - seg(v, 3.4, 5.4)); wing('Flare', flare); }
  // A stoop: he makes for somebody and has begun to come down.
  const stoops = (i: number) => all[i].code === ANIM.roof && mean(all, 'vy', i) < -.7 || all[i].code === ANIM.strike;
  if (all.length && all[0].air && stoops(0)) { let i = 0; while (i + 1 < all.length && stoops(i + 1)) i++; const t = (l.tick - all[i].tick) / HZ; dive = seg(t, 0, .12); rig.play('Dive', t, dive); }
  // The rake: wound up while the recording shows the strike, and it goes in on the tick that ends it.
  let end = 0; while (end < all.length && all[end].code !== ANIM.strike && (all[end].air || end < 2)) end++;
  if (end < all.length && all[end].code === ANIM.strike && all[end].air) {
    let first = end; while (first + 1 < all.length && all[first + 1].code === ANIM.strike) first++;
    const t = end === 0 ? min(LANDS, (l.tick - all[first].tick) / HZ + .02) : LANDS + (l.tick - ended(l, all[end].tick)) / HZ;
    rake = seg((l.tick - all[first].tick) / HZ, -.03, .07) * (1 - seg(t, .72, 1.02)); rig.play('Rake', t, rake);
  }
  // Up off the ground.
  const from = since(all, m => m.air), born = all.length && all[all.length - 1].tick - STEP < l.body.born && all.every(m => m.air) ? l.body.born : undefined, t = ago(from ?? born), rises = 1 - seg(t, .3, .55);
  rig.play('TakeOff', t, rises);
  // He leans into his turns, noses up to climb and down the line he falls along.
  const free = (1 - rake) * (1 - flare) * (1 - rises), bank = clamp(-l.turning() * (.12 + .06 * v), -.8, .8) * free * (1 - .6 * slow), nose = free * (dive ? dive * clamp(-atan2(vy, max(1, v)) - .34, -.25, .75) : clamp(-vy * .07, -.24, .2) * (1 - slow));
  const j = rig.joints.base; j.q.premultiply(q.setFromAxisAngle(X, nose)).premultiply(q.setFromAxisAngle(Z, bank));
  // The air he cuts through shakes the ends of his shut wings.
  if (dive > .01) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) rig.joints[`g${i}${s}`].q.multiply(q.setFromAxisAngle(X, dive * (1 - rake) * .07 * sin(l.time * (41 + 5 * i) + i * 2 + s)));
}
/** Leads over from what he did on his feet before `tick`; `k` 1 is all the way into what is there. */
function lead(rig: ClipRig, l: Look, tick: number, k: number) {
  const now = rig.keep(), was = l.before(tick - STEP); if (!was || was.dead || /fallen|recovering/.test(was.state)) return;
  rig.reset(); usual(rig, was, unit); rig.ease(now, k);
}
/** On the ground, with what he did a moment ago led over into what he does. */
function walk(rig: ClipRig, l: Look, all: Moment[]) {
  usual(rig, l, all.some(m => m.air) ? unit : afoot);
  const act = since(all, m => m.code === l.code), t = act === undefined ? Infinity : (l.tick - act) / HZ, came = since(all, m => !m.air), down = came === undefined ? Infinity : (l.tick - came) / HZ;
  if (t < .16 && down > .2) { lead(rig, l, act!, seg(t, 0, .16)); }
  if (down < .95) rig.play('Touch', down, 1 - seg(down, l.speed > .3 || l.code !== ANIM.move ? .42 : .8, .95));
  if (down < .12) { const now = rig.keep(), was = l.before(came! - STEP); if (was) { rig.reset(); fly(rig, was, past(was)); rig.ease(now, seg(down, -.04, .12)); } }
}
const lying = (a: ArrayLike<number>) => up.set(0, 1, 0).applyQuaternion(q.set(a[3], a[4], a[5], a[6])).y < .6;
/** Out of the air: he drops, and `Crash` begins as his fall is stopped. False if he was on his feet. */
function drops(rig: ClipRig, l: Look, fell: number) {
  const a = l.then(fell - 1); if (!a || lying(a)) return false;
  const was = l.before(fell - 1); if (!was) return false; const then = past(was); if (!then[0]?.air) return false;
  let hit: number | undefined, y = a[1], gone = false;
  for (let t = fell + STEP; t <= l.tick; t += STEP) { const b = l.then(t); if (!b) break; const v = (b[1] - y) * HZ / STEP; if (v < -1.2) gone = true; if (v > -.7 && (gone || t > fell + 40)) { hit = t; break; } y = b[1]; }
  if (hit === undefined || l.tick < hit) { const t = (l.tick - fell) / HZ; fly(rig, was, then); rig.play('Drop', t, seg(t, 0, .22), true); }
  else { const t = (l.tick - hit) / HZ; if (t < .08) rig.play('Drop', (l.tick - fell) / HZ, 1, true); rig.play('Crash', t, seg(t, 0, .08)); }
  l.standing = true; return true;
}
const unit: Unit = {
  gaits: [{ clip: 'Walk', stride: 1.27 }], blend: 0, follow: false,
  move(rig, l) {
    if (l.dead || l.state === 'fallen') {
      const died = l.last('down')?.tick ?? (Number.isFinite(l.body.died) ? l.body.died : l.since), at = l.dead ? died : l.since; if (Number.isFinite(at) && drops(rig, l, at)) return;
      usual(rig, l, unit); if (l.tick - at < 8) lead(rig, l, at, seg(l.tick - at, 0, 8)); return;
    }
    if (l.state === 'recovering') return usual(rig, l, unit);
    const all = past(l), air = all.length ? all[0].air : FLYING.has(l.code) || l.code === ANIM.strike && abs(l.phase - .55) < .002;
    if (!air) return walk(rig, l, all);
    fly(rig, l, all); const hit = l.ago('hurt'); if (hit < rig.seconds('Hit')) rig.add('Hit', hit, .8, j => !/^(hip|knee|foot|toe|base)/.test(j));
  },
};
/** Only a blow struck on his feet is carried on to its end after a kill; the rake sees to its own. */
const afoot: Unit = { ...unit, follow: true };
export default unit;
