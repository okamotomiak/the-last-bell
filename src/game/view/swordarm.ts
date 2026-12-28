// What falls when a knight has taken the raised sword arm off a shield bearer (bearer.ts): the push that brings him down, the arm that flies off with the sword still in its fist, and the tall
// shield that drops onto its rim and goes over on its face. The body itself is ragdoll.ts, and headsman.ts puts all of it together. No clock and no chance in it.
import * as T from 'three';
import { arm, armOf, BALL, bones, clamp, curve, FA, fist, handOf, lerp, M, pointing, Q, Qs, smoothstep, stand, step, trunk, turned, turnOf, UA, UP, upright, V, written, type Boot, type Death, type Loose, type Pair, type Posed } from './posing.ts';
import { JOINTS } from './ragdoll.ts';
import { SWORD } from './shorn.ts';

/** He is on one knee by then and on his way over: to his left, where the shield hangs on him, and away from the knight. */
export const push = (to: number) => ({ push: [-Math.cos(to) * .42 + Math.sin(to) * .74, 0, Math.sin(to) * .42 + Math.cos(to) * .74] as [number, number, number], at: JOINTS.indexOf('shoulderR'), kneels: true as const });
/** For how long after the cut he still holds himself up. */
export const REELS = 18;
/** What the cut does to him first, on from how he stood at 0. The blade lifts his right shoulder and throws it back, and him a step with it. The shield, all the weight he has left, swings him round the other way and drops onto its rim; that knee goes, he hangs on the shield bent over the wound, and goes over past it. His hips: how far from where they were, how high, turn bend lean; and his chest and his head. */
const HIPS = [[2, .01, .75, -.04, -7, -6, -5], [5, .02, .735, -.13, -5, -6, -5], [8.5, .02, .63, -.20, 10, 3, -3], [11.5, .02, .495, -.215, 22, 10, -2], [14, .035, .455, -.20, 28, 15, -4], [16.5, .075, .475, -.20, 30, 9, -11], [19, .13, .455, -.215, 33, 6, -20]], CHEST = [[2.5, -24, -17, -14], [5, -20, -12, -11], [8.5, 6, 9, -4], [11.5, 32, 34, -3], [14, 42, 43, -8], [16.5, 44, 30, -20], [19, 47, 18, -30]], FACE = [[3, -34, -20, -6], [7.5, -38, 10, 2], [11.5, -10, 46, 0], [14, 14, 56, -4], [16.5, 24, 30, -16], [19, 32, 12, -22]];
/** The shield all the while: the middle of it from between his feet, and which way it faces. */
const DOOR = [[3, .53, .92, .05, 56, 2], [6.5, .56, .77, -.01, 66, 5], [10, .57, .63, -.05, 78, 6], [12.5, .575, .62, -.06, 81, 9], [15.5, .575, .62, -.07, 84, 1], [19, .58, .615, -.075, 86, -10]];
/** Him, so long after the cut. `was`: how he stands at 0, whatever has brought him there. */
export function reels(was: Posed, { death }: Pair): (t: number) => Posed {
  const { feet, row, shield, weapon } = was, q = (j: keyof typeof Qs) => Q().fromArray(row, Qs[j]), angles = (q: T.Quaternion) => { const e = new T.Euler().setFromQuaternion(q, 'YXZ'); return [e.y, e.x, e.z].map(T.MathUtils.radToDeg); }, from = (keys: number[][], was: number[]) => curve([[0, ...was], ...keys]);
  const boots = (['ftR', 'ftL'] as const).map((j, i): Boot => { const [yaw, heel] = angles(q(j)), at = V().set(0, BALL[0], BALL[1]).applyQuaternion(q(j)).add(V().fromArray(row, 3 + i * 3)); return { x: at.x, z: at.z, yaw, heel, up: 0 }; }), mid = [(boots[0].x + boots[1].x) / 2, (boots[0].z + boots[1].z) / 2];
  const board = M().copy(feet).invert().multiply(shield!), c0 = V().setFromMatrixPosition(board), n0 = V().set(0, 0, 1).applyQuaternion(turnOf(board)), hips = from(HIPS, [0, row[1], 0, ...angles(q('pelvis'))]), chest = from(CHEST, angles(q('chest'))), face = from(FACE, angles(q('head'))), door = from(DOOR, [c0.x - mid[0], c0.y, c0.z - mid[1], Math.atan2(n0.x, n0.z) * T.MathUtils.RAD2DEG, Math.asin(n0.y) * T.MathUtils.RAD2DEG]), j0 = handOf(was, 'R'), hand0 = V().setFromMatrixPosition(M().copy(feet).invert().multiply(j0)).sub(trunkOf(row)).applyQuaternion(q('chest').invert()), fist0 = V().set(0, 0, 1).applyQuaternion(q('haR'));
  return t => {
    if (t <= 0) return was; const h = hips(t), d = door(t), b0 = boots[0]; let r = step(b0, t, 1.2, 8, b0.x - .06, b0.z - .34, b0.yaw + 34, .07), l = boots[1]; r = { ...r, heel: r.heel + 66 * smoothstep(t, 6.5, 14) }; l = { ...l, yaw: l.yaw + 24 * smoothstep(t, 7, 14) };
    stand([row[0] + h[0], h[1], row[2] + h[2], h[3], h[4], h[5]], turned(...chest(t) as [number, number, number]), turned(...face(t) as [number, number, number]), [r, l]);
    const front = pointing(d[3], d[4]), at = V().set(mid[0] + d[0], d[1], mid[1] + d[2]), turn = upright(front), hold = V().copy(at).addScaledVector(front, -death!.grips!), drops = smoothstep(t, 0, 8);
    arm('R', V().copy(hand0).lerp(V().set(-.27, -.12, .12), drops).applyQuaternion(bones.chest.q).add(trunk(0, .37, 0)), fist0, 1, .5); arm('L', hold, V().set(0, 1, 0).applyQuaternion(turn), 0, .1 + .3 * drops); at.add(bones.haL.p).sub(hold);
    return { feet, row: written(), weapon, shield: M().compose(at, turn, V().set(1, 1, 1)).premultiply(feet) };
  };
}
/** The blade throws the first of it up and out to that side, the way it goes itself. Then it pumps out of him for as long as he holds himself up and as he goes over, each time weaker, and it is dark. A little of it lies where he knelt, and most where he comes to lie. */
export const bleeds: Death['bleeds'] = { at: 'shoulderR', pulses: [[6, .66], [13, .54], [21, .42], [30, .3], [41, .2], [53, .12]], dark: .5, pools: [[9, .42, 26, 16], [34, 1.35, 60, 58]], flung: to => V().set(Math.cos(to) * 1.05 + Math.sin(to) * .3, .22, -Math.sin(to) * 1.05 + Math.cos(to) * .3) };
/** His left hand lets go of the shield. */
export const shuts = (t: number) => 1 - .6 * smoothstep(t, REELS + 12, REELS + 20);
/** The arm as it lies on the end of the sword, as SWORD.lies has that, x up: which way the forearm and the upper arm go from the hand. */
const FORE = V().set(0, .7, -.7).normalize(), UPPER = V().set(0, .25, -.97).normalize(), THICK = .045, HEFT = V().set(0, .08, -.06);
/** Where the sword touches what it falls on, from the hand: its point and both ends of the guard. */
const STEEL = [[0, 0, .7], [0, .08, .08], [0, -.08, .08]].map(p => V().fromArray(p));
/** What the fall needs to know of the weapon. */
export const ARM = { holds: 0, reels, until: REELS, grasps: 12 };
/** The arm in the air: how fast it goes out to his right on the whole, metres a second, and for how long it is up, seconds; how far its point is down as that strikes, radians, how many ticks later the hand is down too, and for how many it jumps after that, and how high. */
const /** which way that is on the ground: on from the one who struck him, as his blade does, and out past his shoulder */ AIMS = .5, /** and how much further round to his right the sword points as it comes down: from there it turns over with its point well up until the end */ YAWS = .9, FLIES = 4, UPFOR = .46, NOSE = .3, SLAPS = 4, JUMPS = 9, JUMP = .075, /** how soon the way it goes sideways slows down, seconds: it is off him at once and still does not go far */ SLOWS = .165, /** and how high all of it comes back up */ HOP = .07, TICKS = 90, HZ = 60, G = 9.81;
/** How far the elbow gives, 1 for as it lies: the blade carries the raw end up with it first, folds the arm over that, and then it swings open. */
const FOLDS = curve([[0, 0], [3, -.25], [6, -.3], [11, .3], [16, 1.15], [20, 1.3], [25, .85], [31, 1.03], [36, 1], [40, 1], [90, 1]]);
/** Half the shield, how far short of flat it lies on its boss, how fast it goes over as he does, radians a second, how fast its rim slides on the way it looks, and how far it rolls on its boss once it is down. */
const TALL = .62, WIDE = .36, BENT = .45, PROPPED = .085, TIPS = 4, LEAVES = 1.1, ROLLS = .13;
const WAYS = [0, .3, -.3, .6, -.6, .95, -.95, 1.35, -1.35, 1.75, -1.75].flatMap(turn => [1, 1.35, .65].map(fast => ({ turn, fast, odd: Math.abs(turn) * .2 + Math.abs(fast - 1) * .15 }))).sort((a, b) => a.odd - b.odd);
type Way = typeof WAYS[number];

/** The middle of his chest, from which `trunk` measures. */
function trunkOf(row: Float32Array) { const at = V().fromArray(row, 0); for (const [j, y] of [['pelvis', .1], ['spine1', .14], ['spine2', .13]] as const) at.add(V().set(0, y, 0).applyQuaternion(Q().fromArray(row, Qs[j]))); return at; }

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
      const a = to + AIMS + turn, out = V().set(Math.sin(a), 0, Math.cos(a)), nose = out.clone().applyAxisAngle(UP, YAWS), far = FLIES * fast, end = c0.clone().addScaledVector(out, far * UPFOR), high = (d: number) => ground(end.x + nose.x * d, end.z + nose.z * d, c0.y), slope = Math.atan2(clamp(high(.7) - high(-.5), -.5, .5), 1.2), T0 = UPFOR * HZ;
      /** Turned as it lies, its point that far down. Whichever of its sides comes up sooner does. */
      const lying = (down: number, top: number, yaw = 0) => { const z = V().copy(nose).applyAxisAngle(UP, yaw).multiplyScalar(Math.cos(slope - down)).addScaledVector(UP, Math.sin(slope - down)), x = V().copy(UP).addScaledVector(z, -z.y).normalize().multiplyScalar(top); return Q().setFromRotationMatrix(M().makeBasis(x, V().crossVectors(z, x), z)); }, /* The blade takes the raw end with it, and the sword goes over behind that: most of once round. */ raw0 = V().setFromMatrixPosition(bones[0]).sub(c0), spins = [1, -1].flatMap(top => { const by = lying(NOSE, top).multiply(q0.clone().invert()), half = Math.sqrt(Math.max(1e-9, 1 - by.w * by.w)), axis = V().set(by.x, by.y, by.z).divideScalar(half), a = 2 * Math.acos(clamp(by.w, -1, 1)); return [a, a - 2 * Math.PI].map(a => ({ top, axis, a, odd: Math.abs(Math.abs(a) - 4.4) - 2 * V().crossVectors(axis, raw0).normalize().dot(out) * Math.sign(a) })); }).sort((a, b) => a.odd - b.odd)[0], top = spins.top;
      const rises = (high(.5) + (.012 + .76 * Math.sin(NOSE)) * K - c0.y) / UPFOR + G * UPFOR / 2, all: { weapon: T.Matrix4; limb: T.Matrix4[]; ends: T.Vector3[] }[] = [{ weapon: start.weapon, limb: bones, ends: [] }]; let hit: Loose['hits']['limb'];
      return { all, get hit() { return hit; }, grow(end: number) { for (let t = all.length; t <= end; t++) {
        const on = Math.max(0, t - T0), s = Math.min(t, T0) / HZ, down = NOSE * (1 - Math.min(1, on / SLAPS) ** 2) - JUMP * Math.sin(Math.PI * clamp((on - SLAPS) / JUMPS, 0, 1)), q = on ? lying(down, top, .22 * (1 - Math.exp(-on / 4))) : Q().setFromAxisAngle(spins.axis, spins.a * t / T0).multiply(q0);
        const c = c0.clone().addScaledVector(out, far * (UPFOR * (1 - Math.exp(-s / SLOWS)) / (1 - Math.exp(-UPFOR / SLOWS)) + .05 * (1 - Math.exp(-on / HZ / .07)))); c.y += rises * s - G * s * s / 2 - (on ? 9 : 0); const hand = HEFT.clone().multiplyScalar(-K).applyQuaternion(q).add(c);
        // The arm, on the hand: the elbow gives, and as it comes down the raw end is behind and slaps down last.
        const turn = q.clone().multiply(turnOf(back)), slack = smoothstep(t, 0, 14), late = top * .34 * smoothstep(t, 18, T0) * (1 - Math.min(1, on / (SLAPS + 2)) ** 2) + top * .1 * Math.sin(Math.PI * clamp((on - SLAPS - 2) / 6, 0, 1)), qs = bends.map(({ axis, by }, i) => { const r = Q().setFromAxisAngle(axis, by * (i ? slack : FOLDS(t)[0])).multiply(rel[i]); if (!i) { const y = V().set(0, 1, 0).applyQuaternion(r); r.premultiply(Q().setFromAxisAngle(V().crossVectors(y, lifts).normalize(), late)); } return r.premultiply(turn); });
        const elbow = V().set(0, FA * K, 0).applyQuaternion(qs[1]), raw = V().set(0, UA * K, 0).applyQuaternion(qs[0]).add(elbow), put = (p: T.Vector3, r: T.Quaternion) => M().compose(p.clone().add(hand), r, size);
        // Nothing of it is ever in the ground, and once it is down it lies on that.
        let lift = -Infinity; for (const [p, r] of [...STEEL.map(p => [V().copy(p).multiplyScalar(K).applyQuaternion(q), .012] as const), [V(), .035] as const, [elbow, THICK] as const, [raw, THICK] as const]) lift = Math.max(lift, ground(hand.x + p.x, hand.z + p.z, c0.y) + r * K - hand.y - p.y); if (lift > 0) { hand.y += lift + HOP * K * 4 * clamp((on - 1) / JUMPS, 0, 1) * (1 - clamp((on - 1) / JUMPS, 0, 1)); const { x, y, z } = STEEL[0].clone().multiplyScalar(K).applyQuaternion(q).add(hand); hit ??= { tick: t, x, y, z, speed: G * UPFOR - rises }; }
        all.push({ weapon: M().compose(hand, q, size).multiply(back), limb: [put(raw, qs[0]), put(elbow, qs[1]), ...fist(put(V(), turn.clone().multiply(rel[2])), lerp(1, .72, smoothstep(t, T0, T0 + 10)), -1)], ends: [raw.clone().add(hand), elbow.clone().add(hand), hand, V().set(0, 0, .7 * K).applyQuaternion(q).add(hand)] });
      } } };
    };
    let least = Infinity, way: ReturnType<typeof goes> | undefined;
    return { limb: [bones], tries(g: Way, clear: (t: number) => number[][]) {
      if (g.odd >= least) return; const d = goes(g); let bad = g.odd; for (let t = 8; t <= 48 && bad < least; t += t < 30 ? 3 : 6) { d.grow(t); const { ends } = d.all[t]; bad += crossed(ends, clear(t), t > 24 ? .12 : .05); if (t > 20) for (const e of ends) bad += ground(e.x, e.z, 99) > e.y + .25 ? .5 : 0; /* nor into a wall */ } if (bad < least) { least = bad; way = d; }
    }, best() { way!.grow(TICKS); return { weapon: way!.all.map(a => a.weapon), limb: way!.all.map(a => a.limb), hit: way!.hit }; } };
  }
  /** The shield. He has it for as long as he holds himself up, on its lower rim by then, and takes it over that with him: slowly first and then fast. It claps down on its boss, jumps once and rolls on that until it lies. */
  function topples() {
    const on = reels(start, p), held = Array.from({ length: REELS + 1 }, (_, t) => on(t).shield!), c0 = V(), q0 = Q(), size = V(); held[REELS].decompose(c0, q0, size); const K = size.x, looks = V().set(0, 0, 1).applyQuaternion(q0), front = looks.clone().setY(0).normalize(), upright = Q().setFromUnitVectors(looks, front).multiply(q0), leans = -Math.asin(looks.y); type Falls = { shield: T.Matrix4[]; hit: Loose['hits']['shield']; flat: Loose['hits']['flat'] }; let least = Infinity, found: Falls | undefined;
    /** the one who struck him, from his hips up as well */ const stands = [k.x, k.y, k.z, k.x, k.y + 1.4 * k.tall, k.z, .24], goes = ({ turn, fast }: Way): Falls => {
      const shield = [...held], h = front.clone().applyAxisAngle(UP, turn), rim = c0.clone().add(V().set(0, -TALL * K, 0).applyQuaternion(q0)), rate = Math.sqrt(1.5 * G / (2 * TALL * K)), foot = (t: number) => rim.clone().addScaledVector(h, LEAVES * fast ** 2 * .09 * (1 - Math.exp(-t / HZ / .09))), down = held.findIndex(m => { const r = V().set(0, -TALL, 0).applyMatrix4(m); return r.y < ground(r.x, r.z, c0.y) + .03; }), struck = down < 0 ? REELS : down, r0 = V().set(0, -TALL, 0).applyMatrix4(held[struck]), hit: Falls['hit'] = { tick: struck, x: r0.x, y: r0.y, z: r0.z, speed: 1.6 }; let flat: Falls['flat'], claps = Infinity;
      const lies = foot(TICKS), floor = ground(lies.x, lies.z, c0.y), top = V().copy(lies).addScaledVector(h, TALL * 2 * K), slope = clamp((ground(top.x, top.z, c0.y) - floor) / (2 * TALL * K), -.4, .6), end = Math.PI / 2 - Math.atan(slope) - PROPPED;
      for (let t = 1; t <= TICKS; t++) {
        const s = t / HZ, n = t - claps; let lean = leans * Math.cosh(rate * s) + TIPS / rate * Math.sinh(rate * s); if (lean >= end && claps === Infinity) { claps = t; flat = { tick: REELS + t, x: top.x, y: floor, z: top.z, speed: 4 }; } if (t >= claps) { const n = t - claps; lean = end - (n < 7 ? .075 * Math.sin(Math.PI * n / 7) : 0); }
        const at = foot(t); at.y = lerp(rim.y, ground(at.x, at.z, c0.y) + .012 * K, Math.min(1, t / 6));
        const rolls = n > 0 ? ROLLS * Math.sin(n * .5) * Math.exp(-n / 6) * (1 - smoothstep(n, 9, 17)) : 0, aims = front.clone().applyAxisAngle(UP, turn * smoothstep(t, 0, 12)) /* from the way he held it, without a jerk */, q = Q().setFromAxisAngle(V().set(aims.z, 0, -aims.x), lean).multiply(Q().setFromAxisAngle(UP, turn * smoothstep(t, 0, 16))).multiply(upright).multiply(Q().setFromAxisAngle(UP, rolls)); const m = M().compose(V().set(0, TALL * K, 0).applyQuaternion(q).add(at), q, size); let lift = 0; for (const x of [-WIDE, 0, WIDE]) for (const y of [-TALL, TALL]) { const p = V().set(x, y, Math.sqrt(BENT ** 2 - x * x) - BENT).applyMatrix4(m); lift = Math.max(lift, ground(p.x, p.z, c0.y) - p.y); } m.elements[13] += lift; shield.push(m); /* no corner of it is ever in the ground */
      } return { shield, hit, flat };
    };
    return { tries(g: Way, clear: (t: number) => number[][]) {
      if (g.odd >= least) return; const w = goes(g), at = V().setFromMatrixPosition(w.shield[60]); let bad = g.odd + 2 * Math.max(0, .1 - (at.x - c0.x) * Math.sin(to) - (at.z - c0.z) * Math.cos(to)) /* and not at the feet of the one who struck him */; for (let t = REELS + 2; t <= 62 && bad < least; t += 4) for (const x of [-WIDE, -WIDE / 2, 0, WIDE / 2, WIDE]) bad += (t > 40 ? 3 : 1) * crossed([-TALL, 0, TALL].map(y => V().set(x, y, Math.sqrt(BENT ** 2 - x * x) - BENT /* its edges come round behind it */).applyMatrix4(w.shield[t])), [...clear(t), stands], .04); if (bad < least) { least = bad; found = w; }
    }, best: () => found! };
  }
}
/** How deep a line of points is in what it should miss. Whatever is wider than a man is only a place, and he himself is where they come from: only later is he in their way. */
function crossed(ends: T.Vector3[], lines: number[][], room: number) {
  let bad = 0; for (const l of lines) { if (l[6] > .5) continue; const a = V().fromArray(l), d = V().fromArray(l, 3).sub(a), n = d.lengthSq() || 1; let near = Infinity; for (let i = 1; i < ends.length; i++) for (const u of [0, .5, 1]) { const q = V().lerpVectors(ends[i - 1], ends[i], u).sub(a); near = Math.min(near, q.addScaledVector(d, -clamp(q.dot(d) / n, 0, 1)).length()); } bad += 8 * Math.max(0, l[6] + room - near); } return bad;
}
