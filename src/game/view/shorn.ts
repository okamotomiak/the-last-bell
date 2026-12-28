// What falls when a knight has taken the shield arm off a footman (shieldman.ts): the push that brings him down, his sword, and the arm that goes down with the shield, lets go of it as
// the two strike the ground, and lies. The body itself is ragdoll.ts, and headsman.ts puts all of it together. No clock and no chance in it.
import * as T from 'three';
import { armOf, axes, clamp, FA, fist, jointsOf, lerp, M, Q, smoothstep, turnOf, UA, UP, V, type Loose, type Pair } from './posing.ts';
import { hash } from '../../sim/math.ts';
import { DROPS_FALL, type Drop } from './gore.ts';
import { JOINTS, shaped, type Dropping } from './ragdoll.ts';

const basis = (x: number[], y: number[], z: number[]) => M().makeBasis(V().fromArray(x), V().fromArray(y), V().fromArray(z));
/** A short sword: the pommel, the grip, both ends of the guard, the middle of the blade and its point. It lies on the flat of the blade, which is along its own y. */
export const SWORD = { /** for how many ticks he still has it */ holds: 2, shape: shaped([0, 0, .13], [[0, 0, -.12], [0, 0, 0], [0, .085, .08], [0, -.085, .08], [0, 0, .4], [0, 0, .7]], 1.6, [.05, .05, .006], [[0, 0, .1], [0, 0, .42]]), lies: basis([0, 1, 0], [-1, 0, 0], [0, 0, 1]) };
/** The blow goes down through his shoulder and takes that with it, and what is left of it wrenches him round to the side of the arm he has lost and away from the knight. */
export const push = (to: number) => ({ push: [Math.sin(to) * .82 - Math.cos(to) * .42, -1.1, Math.cos(to) * .82 + Math.sin(to) * .42] as [number, number, number], at: JOINTS.indexOf('shoulderL'), drags: 1 as const });

/** The shield: its rim, how thick that is, and how high its middle lies when it is down on its face, since the boss sinks into the grass. Then how it stands as it strikes, as the angle it leans over, and how fast it goes on over, radians a second. The blow sends it THROWN metres a second out to his open side, down onto the grass (LIFTS), and round to show its face (ROUND). */
const RIM = .3, THICK = .02, BOSS = .055, LEANS = .9, TIPS = 4.2, HZ = 60, STEPS = 6, H = 1 / HZ / STEPS, G = 9.81, THROWN = 6.2, LIFTS = -2.6, /** a little away from the knight as well, radians */ SLANT = 0, ROUND = .75, /** what the blade gives the raw end of the arm: out, away from whoever strikes, and down */ STRUCK = [6, 0, -6.5], /** by how many ticks after they strike the arm is at rest */ RESTS = 34, /** and by how many after all of it is down, if that is sooner */ SETTLES = 8, /** and how far round from right under the shield, radians, it hangs as that strikes */ HANGS = .6;
/** How hard the arm topples over, in weights of it, how thick it is at the shoulder, the elbow and the hand, and how straight and how bent an elbow can be, as shares of its length. */
const TOPPLES = 2.2, WIDE = [.062, .05, .045], REACH = [.8, .975];
type Way = { turn: number; fast: number };

/** The arm with the shield in its fist from the cut on. The blade drives the raw end over, and the shield drags the hand away with it, turning and tipping over as it goes. It strikes on its rim and claps down onto its face, the hand still in the grip, and the arm topples out over the rim. Nothing leads them round anybody: they are let go a little otherwise if they would touch him or the one who struck. */
export function sheds(p: Pair, ground: (x: number, z: number, y: number) => number): Loose {
  const { knight: k, victim: v } = p, out = Math.atan2(v.x - k.x, v.z - k.z) - Math.PI / 2, start = p.death!.pose(0, p), arm = armOf(start), lines: number[][][] = []; let best: ReturnType<typeof goes> | undefined, least = Infinity, next = 0;
  const loose: Loose = { limb: [arm], shield: [start.shield!], hits: {}, to(clear, few = Infinity) {
    for (; few-- > 0; next++) {
      const g = WAYS[next], odd = g ? oddly(g) : Infinity; if (odd >= least || !g) { best!.grow(); const { limb, shield, hits } = best!; Object.assign(loose, { limb, shield, hits }); return true; }
      const way = goes(g), bad = odd + way.bad(t => lines[t] ??= clear(t), least - odd); if (bad < least) { least = bad; best = way; }
    }
    return false;
  } }; return loose;
  function goes({ turn, fast }: Way) {
    const board = start.shield!, c0 = V(), q0 = Q(), size = V(), K = board.decompose(c0, q0, size) && size.x, away = out + SLANT + turn, head = away + ROUND, h = V().set(Math.sin(head), 0, Math.cos(head)), off = V().set(Math.sin(away), 0, Math.cos(away)), over = V().crossVectors(h, UP).negate(), n0 = V().set(0, 0, 1).applyQuaternion(q0), n1 = V().copy(h).multiplyScalar(Math.cos(LEANS)).addScaledVector(UP, -Math.sin(LEANS));
    // It falls as anything does, to where its rim is on the ground.
    const go = V().copy(off).multiplyScalar(THROWN * fast), down = LIFTS, tall = (RIM * Math.cos(LEANS) + THICK) * K; let falls = .25; for (let i = 0; i < 4; i++) { const drop = Math.max(0, c0.y - tall - ground(c0.x + go.x * falls, c0.z + go.z * falls, c0.y)); falls = Math.max(5 / HZ, (down + Math.sqrt(down * down + 2 * G * drop)) / G); }
    const c1 = c0.clone().addScaledVector(go, falls); c1.y = ground(c1.x, c1.z, c0.y) + tall; const pull = 2 * (c1.y - c0.y - down * falls) / falls ** 2, q1 = Q().setFromUnitVectors(n0, n1).multiply(q0), /* it goes round so that his arm, which is the heavy side of it, is under it by then */ low = V().setFromMatrixPosition(arm[1]).applyMatrix4(board.clone().invert()).setZ(0).applyQuaternion(q1).normalize(), foot = c1.clone().addScaledVector(h, -RIM * K * Math.sin(LEANS)).setY(c1.y - RIM * K * Math.cos(LEANS)), q = Q(), c = V(); { const down = V().copy(UP).negate().addScaledVector(n1, n1.y).normalize(), by = Math.atan2(V().crossVectors(low, down).dot(n1), low.dot(down)); q1.premultiply(q.setFromAxisAngle(n1, Math.sign(by) * Math.max(0, Math.abs(by) - HANGS))); }
    const lies = (f: T.Vector3) => { const at = (d: number, up: number) => (ground(f.x + h.x * d, f.z + h.z * d, f.y + .3) + up * K - f.y) / d; return Math.acos(clamp(Math.max(at(RIM * K, BOSS), at(2 * RIM * K, THICK)), -.3, .8)); };
    /** How the shield is so long after the cut, once it stands on its rim leaning over by `lean`. */
    const boardAt = (t: number, lean: number) => { if (t < falls) { c.copy(c0).addScaledVector(go, t).setY(c0.y + down * t + pull * t * t / 2); q.copy(q0).slerp(q1, (t / falls) ** 1.4 /* its face is seen for most of the way */); } else { const slid = .3 * (1 - Math.exp((falls - t) / .1)); q.setFromAxisAngle(over, lean - LEANS).multiply(q1); c.copy(foot).addScaledVector(off, slid * fast).addScaledVector(h, RIM * K * Math.sin(lean)).addScaledVector(UP, RIM * K * Math.cos(lean)); c.y += ground(foot.x + off.x * slid * fast, foot.z + off.z * slid * fast, foot.y + .3) - ground(foot.x, foot.z, foot.y + .3); } return M().compose(c, q, size); };
    // The arm: shoulder, elbow and hand on two bones. The hand is where the grip is for as long as it holds that.
    const j = jointsOf(start), tallness = V().setFromMatrixScale(start.feet).x, x = [18, 21, 24].map(i => V().fromArray(j, i)), long = [UA * tallness, FA * tallness], whole = long[0] + long[1], hand = armOf(start, 0)[2], held = board.clone().invert().multiply(M().compose(x[2], turnOf(hand), size.clone().setScalar(tallness))), was3 = x.map((p, i) => p.clone().addScaledVector(V().copy(off).multiplyScalar(STRUCK[0]).add(V().set(Math.cos(out), 0, -Math.sin(out)).multiplyScalar(STRUCK[1])).setY(STRUCK[2]).lerp(V().copy(go).setY(down), i / 2), -H)), d = V(), e = M();
    /** The two bones, the elbow as it folds. */
    const boned = () => { const up = V().subVectors(x[0], x[1]).normalize(), on = V().subVectors(x[1], x[2]).normalize(), side = V().crossVectors(on, up).normalize(); return [axes(side, up), axes(side, on)]; }, rel = boned().map((q, i) => q.invert().multiply(turnOf(arm[i])));
    const limb = [arm], shield = [board], hits: Loose['hits'] = {}, opens = Math.ceil(falls * HZ); let lean = LEANS, tips = TIPS, claps = Infinity, end = 0, wrist: T.Quaternion | undefined; const strap = x[1].clone().applyMatrix4(e.copy(board).invert()), behind = Math.sign(held.elements[14]) || -1, /* the side of it his arm is on */ down3 = [false, false, false], /** what of it lay on something a tick ago */ touch = [false, false, false]; let laid = Infinity; const folded = Math.min(REACH[0], x[0].distanceTo(x[2]) / whole); strap.z = behind * Math.max(behind * strap.z, WIDE[1] + THICK + .01); const one = V().setScalar(tallness);
    /* only as far as anybody asks for it: most ways are in somebody's way early */ const far = opens + RESTS + 8, grow = (to = far) => { for (let tick = limb.length; tick <= Math.min(to, far); tick++) {
      if (laid === Infinity && touch.every(d => d)) laid = tick; touch.fill(false); const rest = 1 - Math.max(smoothstep(tick, opens + RESTS - 14, opens + RESTS), smoothstep(tick, laid + 1, laid + SETTLES)), bent = lerp(folded, REACH[0], smoothstep(tick, 0, 8)); let s = board;
      for (let n = 1; n <= STEPS; n++) {
        const t = (tick - 1 + n / STEPS) / HZ; if (t > falls) {
          if (!hits.shield) { hits.shield = { tick, x: foot.x, y: foot.y - THICK * K, z: foot.z, speed: -down - pull * falls }; end = lies(foot); }
          // Over it goes, the faster the further, and claps down. It rocks on its boss twice and lies.
          if (claps === Infinity) { tips += 4 / 5 * G / RIM / K * Math.sin(lean) * H; lean += tips * H; if (lean >= end) { claps = t; hits.flat = { tick, x: foot.x + h.x * RIM * K, y: foot.y, z: foot.z + h.z * RIM * K, speed: tips * RIM * K }; } }
          if (claps < Infinity) { const u = (t - claps) * HZ; lean = end - (u < 6 ? .11 * Math.sin(Math.PI * u / 6) : u < 10 ? .035 * Math.sin(Math.PI * (u - 6) / 4) : 0); }
        }
        s = boardAt(t, lean); const holds = tick <= opens; if (!rest) continue;
        x.forEach((p, i) => { d.copy(p).sub(was3[i]).multiplyScalar((i < 2 && holds ? .998 : .996) * (rest < 1 ? .9 + .1 * rest : 1)); if (i < 2 && down3[0] && d.y > 0) d.y *= .5; /* dead weight: neither end of it springs up as the hand lets go */ was3[i].copy(p); p.add(d); p.y -= G * H * H; });
        // A dead arm does not stand on its hand: that stays in the grip, the elbow gives, and the rest topples out over the rim, the end of it first.
        if (!holds && x[0].y > ground(x[0].x, x[0].z, x[0].y) + (WIDE[0] + .02) * tallness) { d.subVectors(x[1], x[2]).setY(0); if (d.lengthSq() < 1e-4) d.copy(h).negate(); d.setLength(TOPPLES * G * H * H); x[1].add(d); x[0].addScaledVector(d, 1.5); }
        for (let round = 0; round < 6; round++) {
          x[2].setFromMatrixPosition(e.multiplyMatrices(s, held)); if (claps < Infinity) touch[2] = true; if (holds) { /* his forearm is strapped to the back of it, and only what is left of the upper one swings */ x[1].lerp(d.copy(strap).applyMatrix4(s), smoothstep(tick, 0, 3) * (1 - smoothstep(tick, opens - 4, opens))); }
          const pair = (a: number, b: number, want: (far: number) => number) => { d.subVectors(x[b], x[a]); const far = d.length() || 1e-6, off = (want(far) - far) / far, [wa, wb] = holds || b === 2 ? [1, 0] : [.5, .5]; x[a].addScaledVector(d, -off * wa); x[b].addScaledVector(d, off * wb); };
          pair(0, 2, far => clamp(far, bent * whole, REACH[1] * whole)); pair(1, 2, () => long[1]); pair(0, 1, () => long[0]);
          /* no part of it goes through the board: what is over that lies on its back */ e.copy(s).invert(); x.forEach((p, i) => { if (i === 2 || holds && i) return; d.copy(p).applyMatrix4(e); const deep = WIDE[i] + THICK - behind * d.z, far = Math.hypot(d.x, d.y), most = RIM + (holds ? WIDE[i] : 0); if (deep <= 0 || far > most) return; if (behind * d.z < 0) { /* round the rim already */ if (behind * d.z > -WIDE[i] - THICK) { d.x *= most / far; d.y *= most / far; p.copy(d.applyMatrix4(s)); } return; } d.z += behind * deep; p.copy(d.applyMatrix4(s)); if (!holds && i) { down3[i] = touch[i] = true; was3[i].lerp(p, .08); } });
          x.forEach((p, i) => { const low = ground(p.x, p.z, p.y) + WIDE[i] * tallness; if (p.y >= low) return; touch[i] = true; const came = was3[i].y - p.y; if (!down3[i]) { down3[i] = true; if (i < 2 && !hits.limb) hits.limb = { tick, x: p.x, y: low - WIDE[i] * tallness, z: p.z, speed: came / H }; /* a little of it comes back, once */ p.y = low; was3[i].y = low - Math.min(came, 4 * H) * .2; } else { p.y = low; if (round === 5) was3[i].y = Math.max(was3[i].y, low - .3 * H); }
            // skin and cloth hold on to grass
            was3[i].x += (p.x - was3[i].x) * .08; was3[i].z += (p.z - was3[i].z) * .08; });
        }
      }
      shield.push(s); const [up, on] = boned().map((q, i) => q.multiply(rel[i])), upper = M().compose(x[0], up, one), elbow = V().set(0, -long[0], 0).applyQuaternion(up).add(x[0]), fore = M().compose(elbow, on, one), palm = V().set(0, -long[1], 0).applyQuaternion(on).add(elbow);
      const grip = turnOf(s.clone().multiply(held)); if (tick <= opens) wrist = on.clone().invert().multiply(grip); /* open, it falls back into line with the forearm */ const slack = smoothstep(tick, opens, opens + 14), turned = on.clone().multiply(wrist!.clone().slerp(SLACK, slack)); limb.push([upper, fore, ...fist(M().compose(palm, turned, one), lerp(1, .62, smoothstep(tick, opens - 1, opens + 6)))]);
    } };
    return { limb, shield, hits, grow, /** how much they are in the way of anybody, or somebody or something in theirs */ bad(clear: (tick: number) => number[][], /** more than this and it does not matter how much */ most: number) {
      let bad = 0; const least = (a: T.Vector3, b: T.Vector3, l: number[]) => { let m = Infinity; for (let i = 0; i <= 4; i++) { const px = lerp(a.x, b.x, i / 4), py = lerp(a.y, b.y, i / 4), pz = lerp(a.z, b.z, i / 4), dx = l[3] - l[0], dy = l[4] - l[1], dz = l[5] - l[2], u = clamp(((px - l[0]) * dx + (py - l[1]) * dy + (pz - l[2]) * dz) / (dx * dx + dy * dy + dz * dz || 1), 0, 1); m = Math.min(m, Math.hypot(px - l[0] - dx * u, py - l[1] - dy * u, pz - l[2] - dz * u)); } return m - l[6]; };
      for (let t = 2; t <= 48 && bad < most; t += t < 14 ? 1 : t < 30 ? 2 : 6) { grow(t); const n = Math.min(t, far), a = limb[n].slice(0, 3).map(m => V().setFromMatrixPosition(m)), s = shield[n], rim = [0, 1, 2, 3, 4, 5, 6, 7].map(i => V().set(RIM * Math.cos(i * Math.PI / 4), RIM * Math.sin(i * Math.PI / 4), 0).applyMatrix4(s)); for (const l of clear(t)) { if (l[6] > .5 || t < 6 && l[6] > .03 /* only the sword is that near him yet */) continue; const near = t < (l[6] > .03 ? 9 : 4) /* it leaves him first, and the blade sooner */ ? 9 : Math.min(least(a[0], a[1], l), least(a[1], a[2], l)); const gap = Math.min(...[0, 1, 2, 3].map(i => least(rim[i], rim[i + 4], l))); bad += 12 * Math.max(0, .07 - near) + (l[6] > .03 ? 6 : 40 /* never through the blade */) * Math.max(0, .05 - gap) + (t > 20 && l[6] > .1 ? Math.max(0, .3 - gap) : 0) /* and clear of whoever lies there, to be seen */; }
        if (t > 20) for (const r of [...rim, ...a]) bad += ground(r.x, r.z, 99) > r.y + .25 ? .5 : 0; /* nor into a wall */ } return bad;
    } };
  }
}
/** What runs out of a raw end: `wound` is where that is at a tick after the cut and which way it looks, `beats` when it pumps and how hard. Every drop leaves it where it is then and as fast as it goes, so that they hang together with it, and falls by itself. A few at a time are worked out, always the same ones. */
export function bleeder(key: number, at: number, wound: (t: number) => { p: T.Vector3; out: T.Vector3 }, ground: (x: number, z: number, y: number) => number, beats: readonly (readonly [number, number])[], /** which way the blade throws the first of it */ flung?: T.Vector3, /** how dark all of it is at least, and then no drop is large */ dusk = 0) {
  const drops: Drop[] = [], last = beats[beats.length - 1][0] + 26; let next = 1, owed = 0;
  return (tick: number): readonly Drop[] => {
    for (; next <= Math.min(tick - at, last); next++) {
      const a = wound(next - 1), b = wound(next), w = Math.max(...beats.map(([t, w]) => next < t ? 0 : w * Math.exp((t - next) / 2.2))), burst = flung && next < 5; owed += burst ? 84 / next ** 1.3 : .3 + 14 * w + (flung ? 5 * Math.exp((5 - next) / 4) /* and it runs on after that, so that the spray hangs on to him */ : 0); const n = Math.floor(owed); owed -= n;
      for (let i = 0; i < n; i++) {
        const h = (m: number) => hash(key + next * 31, i * 11 + m), first = burst && next === 1, u = first ? h(0) * .12 : h(0), fat = h(1) ** 3, fast = (.5 + 2.1 * w) * (.6 + .6 * h(2)) * (1 - .3 * fat), p = V().lerpVectors(a.p, b.p, u).add(V().set(h(3) - .5, h(4) - .5, h(5) - .5).multiplyScalar(.05)), wild = V().set(h(6) - .5, h(7) - (burst ? .8 : .5) /* down with him, or it hangs where he stood */, h(8) - .5).multiplyScalar(burst ? .7 : .55 + .4 * w + 5 * h(11) ** 5 /* a few go wide */) /* close together, or it is a cloud of specks and no spurt */, v = V().subVectors(b.p, a.p).multiplyScalar(HZ * .8).clampLength(0, burst ? 1.6 /* or all of it would fly off together with a shoulder that is struck */ : 3.2).addScaledVector(b.out, burst ? .4 : fast).add(wild); let edge = 0; if (burst) { /* a fan of it along the way the blade goes, from what hardly leaves him to what flies furthest, so that it draws out and comes apart: thick in the middle, and fine and dark at its edges */ const g = (m: number) => hash(key + next * 31 + 577, i * 5 + m), goes = (.7 + 6.6 * g(0) ** 1.2) * (1 - .3 * fat) * (1 - .12 * next), mid = 1 - .5 * fat, aside = (g(1) + g(2) - 1) * mid, up = (g(3) + g(4) - 1) * mid; edge = Math.min(1, Math.hypot(aside, up)); const way = V().copy(flung!).addScaledVector(V().set(-flung!.z, 0, flung!.x), .75 * aside); way.y += .75 * up; v.addScaledVector(way, goes); if (first) p.addScaledVector(way, .003 * goes); /* it is there with the blade, all along the way that goes */ }
        let t = .3, low = 0; for (let k = 0; k < 4; k++) { low = ground(p.x + v.x * t, p.z + v.z * t, p.y); t = (v.y + Math.sqrt(Math.max(0, v.y * v.y + 2 * DROPS_FALL * Math.max(0, p.y - low)))) / DROPS_FALL; }
        const born = at + next - 1 + u; drops.push({ at: born, p: [p.x, p.y, p.z], v: [v.x, v.y, v.z], size: (.007 + .008 * h(10) + (burst && !dusk ? .05 : .03) * fat) * (1 - .5 * edge), ...(flung && { dark: Math.min(1, dusk + .8 * edge + .5 * h(2) * (1 - fat)) /* no two beside each other are alike, or it is one flat patch */ }), lands: born + t * HZ, on: [p.x + v.x * t, low, p.z + v.z * t] });
      }
    }
    return drops;
  };
}
/** How far from the way they would go by themselves. */
const oddly = ({ turn, fast }: Way) => Math.abs(turn) * .12 + Math.abs(fast - 1) * .08;
/** How a hand lies on the end of an arm when nothing holds it. */
const SLACK = Q().setFromEuler(new T.Euler(.25, 0, .1)), WAYS: Way[] = [0, .3, -.3, .6, -.6, .95, -.95, 1.35, -1.35, 1.8, -1.8].flatMap(turn => [1, 1.3, .7, .4].map(fast => ({ turn, fast }))).sort((a, b) => oddly(a) - oddly(b));
