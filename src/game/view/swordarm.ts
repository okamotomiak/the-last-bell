// What falls when a knight has taken the raised sword arm off a shield bearer (bearer.ts): the push that brings him down, the arm that flies off with the sword still in its fist, and the tall
// shield that drops onto its rim and goes over on its face. The body itself is ragdoll.ts, and headsman.ts puts all of it together. No clock and no chance in it.
import * as T from 'three';
import { armOf, clamp, curve, FA, fist, handOf, lerp, M, Q, smoothstep, turnOf, UA, UP, V, type Death, type Loose, type Pair } from './posing.ts';
import { JOINTS } from './ragdoll.ts';
import { SWORD } from './shorn.ts';

/** The arm goes with the blade at once, and what is left of the blow throws his right shoulder up and back: the left one goes down first, and he over that and away from the knight in one go. */
export const push = (to: number) => ({ push: [-Math.cos(to) * .48 + Math.sin(to) * .42, 0, Math.sin(to) * .48 + Math.cos(to) * .42] as [number, number, number], at: JOINTS.indexOf('shoulderR'), drags: 1 as const });
/** It is thrown out to that side and the way he falls, as fast as he goes down: thrown up after the blade, all of it hangs in the air and he is gone from under it. Then it pumps three times, each weaker than the last. */
export const bleeds: Death['bleeds'] = { at: 'shoulderR', pulses: [[7, .62], [15, .36], [24, .18]], flung: to => V().set(Math.cos(to) * .6 + Math.sin(to) * .9, -.3, -Math.sin(to) * .6 + Math.cos(to) * .9) };
/** His left hand lets go of the shield. */
export const shuts = (t: number) => 1 - .6 * smoothstep(t, 2, 9);
/** The arm as it lies on the end of the sword, as SWORD.lies has that, x up: which way the forearm and the upper arm go from the hand. */
const FORE = V().set(0, .7, -.7).normalize(), UPPER = V().set(0, .25, -.97).normalize(), THICK = .045, HEFT = V().set(0, .08, -.06);
/** Where the sword touches what it falls on, from the hand: its point and both ends of the guard. */
const STEEL = [[0, 0, .7], [0, .08, .08], [0, -.08, .08]].map(p => V().fromArray(p));
/** What the fall needs to know of the weapon. */
export const ARM = { holds: 0 };
/** The arm in the air: how fast it goes out to his right, metres a second, and for how long it is up, seconds; how far its point is down as that strikes, radians, how many ticks later the hand is down too, and for how many it jumps after that, and how high. */
const FLIES = 2.1, UPFOR = .52, NOSE = .3, SLAPS = 4, JUMPS = 7, JUMP = .075, TICKS = 90, HZ = 60, G = 9.81;
/** How far the elbow gives, 1 for as it lies: the blade carries the raw end up with it first, folds the arm over that, and then it swings open. */
const FOLDS = curve([[0, 0], [3, -.2], [6, -.18], [12, .35], [19, 1.06], [25, .96], [31, 1], [90, 1]]);
/** Half the shield, how far short of flat it lies on its boss, and how it goes over: how far it leans as the hand opens and how fast it is, radians and radians a second. How fast it leaves him the way it looks, and how far it rolls on its boss once it is down. */
const TALL = .62, WIDE = .36, PROPPED = .085, LEANS = .1, TIPS = 1.75, LEAVES = .75, ROLLS = .13;
const WAYS = [0, .3, -.3, .6, -.6, .95, -.95, 1.35, -1.35].flatMap(turn => [1, 1.35, .65].map(fast => ({ turn, fast, odd: Math.abs(turn) * .2 + Math.abs(fast - 1) * .15 }))).sort((a, b) => a.odd - b.odd);
type Way = typeof WAYS[number];

export function sheds(p: Pair, ground: (x: number, z: number, y: number) => number): Loose {
  const { knight: k, victim: v } = p, start = p.death!.pose(0, p), to = Math.atan2(v.x - k.x, v.z - k.z), lines: number[][][] = [], known = (clear: (t: number) => number[][], t: number) => lines[t] ??= clear(t);
  const arm = flies(), door = topples(); let next = 0;
  const loose: Loose = { limb: [arm.limb[0]], shield: [start.shield!], weapon: [start.weapon], hits: {}, to(clear, few = Infinity) {
    for (; few-- > 0; next++) {
      if (next < WAYS.length) { arm.tries(WAYS[next], t => known(clear, t)); door.tries(WAYS[next], t => known(clear, t)); continue; }
      const a = arm.best(), s = door.best(); Object.assign(loose, { limb: a.limb, weapon: a.weapon, shield: s.shield, hits: { limb: a.hit, shield: s.hit, flat: s.flat } }); return true;
    }
    return false;
  } }; return loose;

  /** The arm with the sword in its fist. It is thrown out to his right as one weight that falls as anything does and turns evenly: the sword comes over and its point down, strikes, the hand slaps down after it and the raw end last. */
  function flies() {
    const flat = SWORD.lies, back = flat.clone().invert(), turn0 = start.weapon.clone().invert(), K = v.tall, size = V().setScalar(K), bones = armOf(start, 1, 'R'), seen = (m: T.Matrix4) => turnOf(M().multiplyMatrices(turn0, m)), rel = [bones[0], bones[1], handOf(start, 'R')].map(seen), q0 = turnOf(start.weapon.clone().multiply(flat)), c0 = HEFT.clone().multiplyScalar(K).applyQuaternion(q0).add(V().setFromMatrixPosition(start.weapon));
    const bends = [UPPER, FORE].map((way, i) => { const from = V().set(0, 1, 0).applyQuaternion(rel[i]), on = way.clone().applyMatrix4(flat); return { axis: V().crossVectors(from, on).normalize(), by: from.angleTo(on) }; }), lifts = V().set(1, 0, 0).applyMatrix4(flat);
    const goes = ({ turn, fast }: Way) => {
      const a = to + Math.PI / 2 - .15 + turn, out = V().set(Math.sin(a), 0, Math.cos(a)), far = FLIES * fast, end = c0.clone().addScaledVector(out, far * UPFOR), high = (d: number) => ground(end.x + out.x * d, end.z + out.z * d, c0.y), slope = Math.atan2(clamp(high(.7) - high(-.5), -.5, .5), 1.2), T0 = UPFOR * HZ;
      /** Turned as it lies, its point that far down. Whichever of its sides comes up sooner does. */
      const lying = (down: number, top: number, yaw = 0) => { const z = V().copy(out).applyAxisAngle(UP, yaw).multiplyScalar(Math.cos(slope - down)).addScaledVector(UP, Math.sin(slope - down)), x = V().copy(UP).addScaledVector(z, -z.y).normalize().multiplyScalar(top); return Q().setFromRotationMatrix(M().makeBasis(x, V().crossVectors(z, x), z)); }, top = lying(NOSE, 1).angleTo(q0) < lying(NOSE, -1).angleTo(q0) ? 1 : -1;
      const rises = (high(.5) + (.012 + .76 * Math.sin(NOSE)) * K - c0.y) / UPFOR + G * UPFOR / 2, all: { weapon: T.Matrix4; limb: T.Matrix4[]; ends: T.Vector3[] }[] = [{ weapon: start.weapon, limb: bones, ends: [] }]; let hit: Loose['hits']['limb'];
      return { all, get hit() { return hit; }, grow(end: number) { for (let t = all.length; t <= end; t++) {
        const on = Math.max(0, t - T0), s = Math.min(t, T0) / HZ, down = NOSE * (1 - Math.min(1, on / SLAPS) ** 2) - JUMP * Math.sin(Math.PI * clamp((on - SLAPS) / JUMPS, 0, 1)), q = on ? lying(down, top, .22 * (1 - Math.exp(-on / 4))) : Q().copy(q0).slerp(lying(NOSE, top), t / T0);
        const c = c0.clone().addScaledVector(out, far * (s + .07 * (1 - Math.exp(-on / HZ / .07)))); c.y += rises * s - G * s * s / 2 - (on ? 9 : 0); const hand = HEFT.clone().multiplyScalar(-K).applyQuaternion(q).add(c);
        // The arm, on the hand: the elbow gives, and as it comes down the raw end is behind and slaps down last.
        const turn = q.clone().multiply(turnOf(back)), slack = smoothstep(t, 0, 14), late = top * .34 * smoothstep(t, 18, T0) * (1 - Math.min(1, on / (SLAPS + 2)) ** 2) + top * .1 * Math.sin(Math.PI * clamp((on - SLAPS - 2) / 6, 0, 1)), qs = bends.map(({ axis, by }, i) => { const r = Q().setFromAxisAngle(axis, by * (i ? slack : FOLDS(t)[0])).multiply(rel[i]); if (!i) { const y = V().set(0, 1, 0).applyQuaternion(r); r.premultiply(Q().setFromAxisAngle(V().crossVectors(y, lifts).normalize(), late)); } return r.premultiply(turn); });
        const elbow = V().set(0, FA * K, 0).applyQuaternion(qs[1]), raw = V().set(0, UA * K, 0).applyQuaternion(qs[0]).add(elbow), put = (p: T.Vector3, r: T.Quaternion) => M().compose(p.clone().add(hand), r, size);
        // Nothing of it is ever in the ground, and once it is down it lies on that.
        let lift = -Infinity; for (const [p, r] of [...STEEL.map(p => [V().copy(p).multiplyScalar(K).applyQuaternion(q), .012] as const), [V(), .035] as const, [elbow, THICK] as const, [raw, THICK] as const]) lift = Math.max(lift, ground(hand.x + p.x, hand.z + p.z, c0.y) + r * K - hand.y - p.y); if (lift > 0) { hand.y += lift; const { x, y, z } = STEEL[0].clone().multiplyScalar(K).applyQuaternion(q).add(hand); hit ??= { tick: t, x, y, z, speed: G * UPFOR - rises }; }
        all.push({ weapon: M().compose(hand, q, size).multiply(back), limb: [put(raw, qs[0]), put(elbow, qs[1]), ...fist(put(V(), turn.clone().multiply(rel[2])), lerp(1, .72, smoothstep(t, T0, T0 + 10)), -1)], ends: [raw.clone().add(hand), elbow.clone().add(hand), hand, V().set(0, 0, .7 * K).applyQuaternion(q).add(hand)] });
      } } };
    };
    let least = Infinity, way: ReturnType<typeof goes> | undefined;
    return { limb: [bones], tries(g: Way, clear: (t: number) => number[][]) {
      if (g.odd >= least) return; const d = goes(g); let bad = g.odd; for (let t = 8; t <= 48 && bad < least; t += t < 30 ? 3 : 6) { d.grow(t); const { ends } = d.all[t]; bad += crossed(ends, clear(t), t > 24 ? .12 : .05); if (t > 20) for (const e of ends) bad += ground(e.x, e.z, 99) > e.y + .25 ? .5 : 0; /* nor into a wall */ } if (bad < least) { least = bad; way = d; }
    }, best() { way!.grow(TICKS); return { weapon: way!.all.map(a => a.weapon), limb: way!.all.map(a => a.limb), hit: way!.hit }; } };
  }
  /** The shield. It leaves the open hand the way it looks, drops onto its lower rim and goes over that, slowly first and then fast, claps down on its boss, jumps once and rolls on that until it lies. */
  function topples() {
    const c0 = V(), q0 = Q(), size = V(); start.shield!.decompose(c0, q0, size); const K = size.x, looks = V().set(0, 0, 1).applyQuaternion(q0), front = looks.clone().setY(0).normalize(), upright = Q().setFromUnitVectors(looks, front).multiply(q0); type Falls = { shield: T.Matrix4[]; hit: Loose['hits']['shield']; flat: Loose['hits']['flat'] }; let least = Infinity, found: Falls | undefined;
    /** the one who struck him, from his hips up as well */ const stands = [k.x, k.y, k.z, k.x, k.y + 1.4 * k.tall, k.z, .24], goes = ({ turn, fast }: Way): Falls => {
      const shield = [start.shield!], h = front.clone().applyAxisAngle(UP, turn), over = V().set(h.z, 0, -h.x), q1 = Q().setFromAxisAngle(UP, turn).multiply(upright), rim = c0.clone().add(V().set(0, -TALL * K, 0).applyQuaternion(q0)), drops = Math.max(0, rim.y - ground(rim.x, rim.z, c0.y)), lands = Math.sqrt(2 * drops / G) * HZ, rate = Math.sqrt(1.5 * G / (2 * TALL * K)), foot = (t: number) => rim.clone().addScaledVector(h, LEAVES * fast ** 2 * (Math.min(t, lands) / HZ + .09 * (1 - Math.exp(-Math.max(0, t - lands) / HZ / .09)))); let hit: Falls['hit'], flat: Falls['flat'], claps = Infinity;
      const lies = foot(TICKS), floor = ground(lies.x, lies.z, c0.y), top = V().copy(lies).addScaledVector(h, TALL * 2 * K), slope = clamp((ground(top.x, top.z, c0.y) - floor) / (2 * TALL * K), -.4, .6), end = Math.PI / 2 - Math.atan(slope) - PROPPED;
      for (let t = 1; t <= TICKS; t++) {
        const s = t / HZ, n = t - claps; let lean = LEANS * (Math.cosh(rate * s) - 1) + TIPS / rate * Math.sinh(rate * s); if (lean >= end && claps === Infinity) { claps = t; flat = { tick: t, x: top.x, y: floor, z: top.z, speed: 4 }; } if (t >= claps) { const n = t - claps; lean = end - (n < 7 ? .075 * Math.sin(Math.PI * n / 7) : 0); }
        const at = foot(t); at.y = Math.max(ground(at.x, at.z, c0.y) + .012 * K, rim.y - G * s * s / 2); if (t >= lands && !hit) hit = { tick: t, x: at.x, y: at.y, z: at.z, speed: Math.sqrt(2 * drops * G) };
        const rolls = n > 0 ? ROLLS * Math.sin(n * .5) * Math.exp(-n / 6) * (1 - smoothstep(n, 9, 17)) : 0, q = Q().setFromAxisAngle(over, lean).multiply(Q().copy(q0).slerp(q1, smoothstep(t, 0, 16))).multiply(Q().setFromAxisAngle(UP, rolls)); shield.push(M().compose(V().set(0, TALL * K, 0).applyQuaternion(q).add(at), q, size));
      } return { shield, hit, flat };
    };
    return { tries(g: Way, clear: (t: number) => number[][]) {
      if (g.odd >= least) return; const w = goes(g); let bad = g.odd; for (let t = 8; t <= 48 && bad < least; t += t < 30 ? 3 : 6) for (const x of [-WIDE, -WIDE / 2, 0, WIDE / 2, WIDE]) bad += crossed([-TALL, 0, TALL].map(y => V().set(x, y, 0).applyMatrix4(w.shield[t])), [...clear(t), stands], .04); if (bad < least) { least = bad; found = w; }
    }, best: () => found! };
  }
}
/** How deep a line of points is in what it should miss. Whatever is wider than a man is only a place, and he himself is where they come from: only later is he in their way. */
function crossed(ends: T.Vector3[], lines: number[][], room: number) {
  let bad = 0; for (const l of lines) { if (l[6] > .5) continue; const a = V().fromArray(l), d = V().fromArray(l, 3).sub(a), n = d.lengthSq() || 1; let near = Infinity; for (let i = 1; i < ends.length; i++) for (const u of [0, .5, 1]) { const q = V().lerpVectors(ends[i - 1], ends[i], u).sub(a); near = Math.min(near, q.addScaledVector(d, -clamp(q.dot(d) / n, 0, 1)).length()); } bad += 8 * Math.max(0, l[6] + room - near); } return bad;
}
