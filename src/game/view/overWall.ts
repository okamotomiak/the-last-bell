// Over the wall: from the last rungs of a ladder, the ramp of a siege tower or the backs of the horde across the edge and down
// inside. The battle moves everybody along that way at one even pace. Here that pace is only the clock: hands go to the edge, he
// pulls himself up on to it, gets over it low, lets himself down by the arms, lets go, falls and lands. Everything is worked out
// from the recorded way and the shape of the wall, so any tick looks the same however it was reached.
//
// A place is written across the wall: l to his left as he comes, y above the top, z past the near face. A leg is written from the
// hip: how far the ankle is ahead of it and how far below. Lengths of the body are for a man of ordinary size.
import * as THREE from 'three';
import { ANIM, QP, QS, STRIDE, type BodyMeta, type SimEvent } from '../../sim/tune.ts';
import { alive, frameAt, pose, POSE, since, terrainAt, type Index, type Recording } from '../recording.ts';
import { HP, HW, HY, LA, LE, LH, LK, LX, LY, LZ, RA, RE, RH, RK, RX, RY, RZ, TP, TR, TY, WL, WR } from './people.ts';
import { WorkPose } from './work.ts';
import { rampAt } from './engines.ts';

const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, PI = Math.PI;
const ease = (u: number) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }, seg = (v: number, a: number, b: number) => ease((v - a) / (b - a));
/** The hips stand this high. Below them a leg with a little bend left, as it meets the ground. */
const HIP = .84, LEG = .75, G = 9.81;
/** From the last rungs on. */
const REACH = 1.25;
/** When he is up on all fours, as a part of the way from the edge to letting go. A broad top is crossed like that. */
const UP = .2, NARROW = .9;
/** From a wall higher than himself nobody shoves off sitting: he turns round on the edge, hangs by his hands and lets go. */
const TALL = 2.1;

/** Columns: when, hips z (from the near face, and by the width), y, turned by, bent forward, leaning, head, right and left ankle, right and left hand (z by the width and from there, l). */
const T = 0, Z = 1, ZW = 2, Y = 3, YAW = 4, BEND = 5, ROLL = 6, HEAD = 7, RF = 8, RD = 9, LF = 10, LD = 11, HR = 12, HL = 15, COLS = 18;
type Key = readonly number[];
const PRESS: Key = [0, -.2, 0, .12, 0, .95, 0, -.6, .25, .05, .06, .74, 0, .2, -.22, 0, .2, .22];
const FOURS: Key = [UP, 0, .5, .35, .1, 1.3, 0, -.75, -.25, .24, -.2, .25, 1, -.05, -.2, 1, -.09, .22];
/** On hands and knees he turns along the edge, shins tucked under him. One leg goes back over it and hangs, he follows round on the other knee with his belly on the edge, that leg slides over too, and he lets himself down facing the wall, knees bent and soles against it. */
const BELLY: Key[] = [PRESS, FOURS,
  [.32, -.04, .62, .37, .7, 1.2, 0, -.6, -.24, .32, -.24, .32, 1, -.05, -.2, .45, 0, .42],
  [.44, 0, .86, .39, 1.5, 1.2, -.06, -.5, -.28, .33, -.26, .34, 1, -.08, .4, .45, 0, .42],
  [.55, .05, 1, .38, 1.85, 1.2, -.16, -.45, -.4, .4, -.26, .33, 1, -.08, .4, .45, 0, .42],
  [.65, .1, 1, .24, 2.6, 1.3, -.05, -.4, -.12, .64, -.28, .24, 1, -.1, .3, .45, 0, .3],
  [.75, .2, 1, -.1, 3.1, .95, 0, -.3, .08, .64, -.16, .5, 1, -.1, .22, 1, -.1, -.2],
  [.84, .3, 1, -.5, PI, .4, 0, -.2, .14, .63, .16, .52, 1, -.1, .2, 1, -.09, -.2],
  [.91, .34, 1, -.9, PI, .16, 0, .15, .2, .6, .22, .42, 1, -.1, .2, 1, -.09, -.2],
  [1, .34, 1, -.9, PI, .16, 0, .25, .17, .64, .21, .46, 1, -.1, .2, 1, -.09, -.2]];
/** One leg after the other across the edge, and down on to it only to slide on over: he looks where he will land, leans out and pushes off. */
const SIT: Key[] = [PRESS, FOURS,
  [.33, .1, .5, .4, .14, 1.05, 0, -.2, .12, .12, -.26, .26, 1, -.08, -.3, 1, -.1, .28],
  [.52, -.14, .9, .3, .2, .78, -.12, .2, .46, .3, -.24, .2, 1, -.16, -.3, 1, -.16, .3],
  [.7, -.08, 1, .23, .14, .72, -.1, .5, .4, .46, .24, .2, 1, -.1, -.28, 1, -.1, .29],
  [.82, .03, 1, .15, -.1, .62, .06, .55, .26, .5, .4, .4, 1, -.05, -.28, 1, -.05, .28],
  [.91, .06, 1, .13, -.06, .74, .03, .5, .22, .52, .3, .46, 1, -.03, -.27, 1, -.03, .27],
  [1, .13, 1, .19, 0, .42, 0, .4, .16, .58, .24, .52, 1, -.02, -.27, 1, -.02, .27]];
/** Crouches on the edge, puts one hand down and swings both legs over beside it. */
const VAULT: Key[] = [PRESS, FOURS,
  [.33, 0, .45, .43, 0, 1, 0, -.1, .04, .33, -.1, .33, 1, -.06, -.16, 1, -.07, .3],
  [.5, 0, .5, .4, .05, .95, -.06, .1, .02, .3, -.12, .3, 1, -.02, -.12, 1, -.06, .36],
  [.63, .03, .7, .47, .1, .5, -.8, .1, .3, .36, .2, .42, 1, .2, -.05, 1, -.07, .46],
  [.77, .16, 1, .24, .6, .3, -.5, .15, .2, .52, .08, .58, 1, .4, -.1, 1, -.05, .42],
  [.89, .25, 1, .24, 1.2, .24, -.3, .25, .1, .6, .16, .56, 1, .5, .1, 1, -.05, .32],
  [1, .32, 1, .18, 1.35, .2, -.1, .3, .06, .66, .15, .6, 1, .5, .2, 1, -.05, .28]];
/** A low wall: up on it in a crouch and hop down. */
const HOP: Key[] = [PRESS, FOURS,
  [.45, -.1, .8, .42, 0, 1.1, 0, -.3, .02, .33, -.18, .3, 1, -.05, -.2, 1, -.05, .22],
  [.75, -.05, 1, .42, 0, .95, 0, 0, .06, .33, -.04, .32, 1, -.03, -.24, 1, -.03, .24],
  [1, .16, 1, .4, 0, .7, 0, .1, .1, .36, .02, .4, 1, .1, -.32, 1, .1, .32]];
/** Knees up under him, a hand out, and up again: how far the arms hang from the hips. */
const FALLING = [.2, .36, .42], WIDE = [.27, .24, .38], FLUNG = [.45, .34, .3], FLOWN = [.47, .24, .24], CROUCHED = [.3, -.24, .46], KNEE = [.24, .02, .34], HANGING = [.3, -.05, .06], READY = [.29, .12, .33];
/** Ticks from the edge to letting go, at least. How far he hurries ahead of the battle over the edge, how far he gets out of the way of the next one once he is down, and in how many ticks the battle catches up with that. */
const OVER = 66, ROLLS = 80, AHEAD = .24, ASIDE = .55, CATCH = 45, /** no fall from a ladder takes longer */ FALL = 90;

/** Clawing their way up the dead have their knees drawn up. So much lower they are, or the boots would tread on air. */
const TUCKED = .32, /** and what the bent legs take off besides */ BENT = .37, SINKS = 28;
/** How high the hands are lifted on the way from one place to the next. */
const STEP = [0, 0];
const row = new Float32Array(COLS), CRAWL = new Float32Array(COLS), HANDS = [new THREE.Vector3(), new THREE.Vector3()];
/** Between the keys without stopping at them and without shooting past. */
function between(keys: Key[], t: number) {
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][T]) i++;
  const a = keys[i], b = keys[i + 1], h = b[T] - a[T], u = clamp((t - a[T]) / h, 0, 1), p = keys[i - 1], n = keys[i + 2];
  for (const c of [HR, HL]) STEP[c === HR ? 0 : 1] = Math.min(.09, .3 * Math.hypot((b[c] - a[c]) * .7 + b[c + 1] - a[c + 1], b[c + 2] - a[c + 2])) * Math.sin(PI * u);
  for (let c = 1; c < COLS; c++) {
    const d = (b[c] - a[c]) / h, e = p ? (a[c] - p[c]) / (a[T] - p[T]) : 0, f = n ? (n[c] - b[c]) / (n[T] - b[T]) : 0;
    const m = d * e > 0 ? 2 * d * e / (d + e) : 0, o = d * f > 0 ? 2 * d * f / (d + f) : 0;
    row[c] = a[c] * (1 + 2 * u) * (1 - u) ** 2 + b[c] * u * u * (3 - 2 * u) + h * u * (1 - u) * (m * (1 - u) - o * u);
  }
}

interface Way {
  e: SimEvent; kind: 'ladder' | 'tower' | 'heap'; /** it still settles after its ramp is down: where his line and the hinge are in it */ tower?: { cart: BodyMeta; l: number; on: number }; /** the way up the ladder */ slant?: THREE.Vector3; /** past the near face, where the recording has his feet as high as the edge */ start: number; /** where his line meets the near face, and the way he goes */ x: number; z: number; yaw: number;
  /** where the right and the left hand find something to hold on to as he hangs, across the way */ holds?: number[]; /** how far to his right and to his left there is a top to put a hand on, and which way he had better turn on it */ room: number[]; turns: number; top: number; wide: number; /** a tower's ramp comes down to its tip like this */ slope: number; /** down to where he lands */ drop: number; keys: Key[]; rate: number; /** let go, or on a heap: when he comes on to the top */ off?: number; /** landed */ on?: number; /** how far on he steps once he is down */ steps?: number; /** how far to his left he jumps, not on to the spot of the one before */ aside?: number;
}
const SOLID = new Set(['log', 'board', 'stone', 'wedge', 'stairs', 'building', 'bridge']);
const buf = new Float32Array(POSE), P = new THREE.Vector3(), D = new THREE.Vector3(), q = new THREE.Quaternion(), turn = new THREE.Quaternion(), A = new THREE.Euler(0, 0, 0, 'YXZ');

/** How high things stand every few centimetres along his way, on two lines a body apart: one alone may run down a crack between two stones. */
function heights(r: Recording, tick: number, x: number, z: number, yaw: number, n: number, step: number) {
  const out = new Float32Array(n), fi = frameAt(r, tick), dx = Math.sin(yaw), dz = Math.cos(yaw);
  for (const t of terrainAt(r, tick)) for (let i = 0; i < n; i++) if (Math.abs(x + dx * i * step - t.c[0]) <= t.h[0] && Math.abs(z + dz * i * step - t.c[2]) <= t.h[2]) out[i] = Math.max(out[i], t.c[1] + t.h[1]);
  for (const b of r.bodies) {
    if (!b || !SOLID.has(b.kind) || !alive(b, tick) || !pose(r, b.slot, tick, fi, buf)) continue;
    const long = Math.hypot(b.dims[0], b.dims[1], b.dims[2] ?? 0); if (Math.hypot(buf[0] - x, buf[2] - z) > long + n * step) continue;
    q.set(-buf[3], -buf[4], -buf[5], buf[6]); D.set(0, -1, 0).applyQuaternion(q);
    const h = b.kind === 'log' ? [b.dims[0], b.dims[1] / 2, b.dims[0]] : [b.dims[0] / 2, b.dims[1] / 2, b.dims[2] / 2];
    for (let j = 0; j < 2 * n; j++) {
      const i = j >> 1, l = j & 1 ? .13 : -.13; P.set(x + dx * i * step + dz * l - buf[0], 20 - buf[1], z + dz * i * step - dx * l - buf[2]).applyQuaternion(q);
      let from = 0, to = 99;
      for (let k = 0; k < 3; k++) {
        const c = P.getComponent(k), d = D.getComponent(k);
        if (Math.abs(d) < 1e-6) { if (Math.abs(c) > h[k]) to = -1; continue; }
        from = Math.max(from, Math.min((-h[k] - c) / d, (h[k] - c) / d)); to = Math.min(to, Math.max((-h[k] - c) / d, (h[k] - c) / d));
      }
      if (from <= to) out[i] = Math.max(out[i], 20 - from);
    }
  }
  return out;
}

const codeOf = (r: Recording, i: number, slot: number) => { const f = r.frames[i]; return slot < f.n ? Math.floor(f.xf[slot * STRIDE + 8] * 2 / QS + 1e-3) : -1; };
/** How far the hip and the knee bend to have the ankle z ahead of the hip and y below it. */
function legTo(z: number, y: number) {
  const knee = Math.acos(clamp((y * y + z * z - .41 ** 2 - .333 ** 2) / (2 * .41 * .333), -.86, .996)); return [-Math.atan2(z, y) - Math.atan2(.333 * Math.sin(knee), .41 + .333 * Math.cos(knee)), knee];
}
/** What somebody on his way over a wall does with his body. The hands go where right and left say, as at work. */
export class OverPose extends WorkPose {
  /** 0 as on a ladder or walking, 1 all this. */ into = 0; /** what each leg and hand has left the ladder for */ legR = 0; legL = 0; handR = 0; handL = 0;
  readonly row = new Float32Array(COLS); point = 0; /** down on the ground inside, getting up */ landed = false; /** from slung on his back to in his hands: shield and weapon */ armed = 0; /** where he looks */ looks = 0;
  apply(J: Float32Array) {
    const { row, into } = this, to = (i: number, v: number, w = into) => { J[i] += (v - J[i]) * w; };
    to(HY, 0); to(TP, row[BEND]); to(TR, 0); to(TY, 0); to(HP, row[HEAD]); to(HW, this.looks); to(WR, -.3); to(WL, -.3);
    for (const r of [true, false]) {
      const z = row[r ? RF : LF], y = row[r ? RD : LD], w = into * (r ? this.legR : this.legL);
      const [hip, knee] = legTo(z, y), back = hip + knee;
      to(r ? RH : LH, hip, w); to(r ? RK : LK, knee, w); to(r ? RA : LA, mix(clamp(-back, -.6, .5), .75, Math.max(seg(back, .5, 1.1), .6 * this.point)), w);
      to(r ? RX : LX, -.1); to(r ? RE : LE, -.3); to(r ? RZ : LZ, r ? -.12 : .12); to(r ? RY : LY, 0);
    }
  }
}

export class OverWall {
  private of?: Recording; private ways = new Map<SimEvent, Way | null>(); private readonly out = new OverPose();
  /** Dust where somebody has just landed, as Particles.prints takes it. */
  prints: [number, number, number, number, number][] = []; nPrints = 0;
  private stage = new Map<number, { tick: number; stage: number }>();
  private rec = new Float32Array(POSE); private was = new THREE.Vector3(); private from = new THREE.Vector3(); private wasTurned = new THREE.Quaternion();
  /** how much lower than recorded he lies, if he was already down inside when he was hit */ sunk = 0;
  /** 1 as he comes off the wall by a shot or a falling ladder, then back to 0: his hips do not drop on to the bent legs at once. */ slack = 0;
  begin() { this.nPrints = 0; }

  /** The tick is the same whenever he is first seen: a stone that shifts a finger's width later on would have him go over another way. */
  private find(r: Recording, idx: Index, b: BodyMeta, e: SimEvent, tick: number, seed: number, K: number): Way | null {
    const pier = idx.carts.some(c => c.id === e.other && (c.type === 'tower' || c.type === 'bastion')), up = e.other?.startsWith('ladder');
    const kind = pier ? 'tower' : up ? 'ladder' : 'heap'; if (kind === 'heap' && b.type !== 'zombie') return null;
    let x: number, z: number, yaw: number, top: number, wide = 0, slope = 0, tower: Way['tower'], slant: THREE.Vector3 | undefined;
    const docked = pier || up ? r.events.findLast(o => o.type === (pier ? 'docked' : 'ladder-up') && o.id === e.other && o.tick <= e.tick) : undefined;
    if (kind === 'heap') { x = this.rec[0]; z = this.rec[2]; yaw = PI; top = this.foot(b, this.rec) - .1; }
    else {
      if (!docked) return null; [x, top, z] = docked.pos;
      const cart = pier ? idx.carts.find(c => c.id === e.other) : undefined, t = pier ? tick : e.tick + 8; if (!pose(r, b.slot, t, frameAt(r, t), buf)) return null;
      yaw = 2 * Math.atan2(buf[4], buf[6]); top -= .05; slant = new THREE.Vector3(x - buf[0], top - this.foot(b, buf), z - buf[2]).normalize();
      if (cart) { // he leaves by the tip of the ramp, wherever the wall under it ends
        const side = buf[0], deep = buf[2]; if (!pose(r, cart.slot, tick, frameAt(r, tick), buf)) return null;
        yaw = 2 * Math.atan2(buf[4], buf[6]); top += .08; const s = Math.sin(yaw), c = Math.cos(yaw), l = (side - buf[0]) * c - (deep - buf[2]) * s, ramp = rampAt(docked.pos[1] - buf[1] + cart.dims[1] / 2, cart.type);
        wide = ramp.long; slope = ramp.slope; tower = { cart, l, on: ramp.tip - wide }; x = buf[0] + c * l + s * tower.on; z = buf[2] - s * l + c * tower.on;
      }
    }
    const step = .04, back = .3, from = pier ? wide : -back, H = heights(r, tick, x + Math.sin(yaw) * from, z + Math.cos(yaw) * from, yaw, pier ? 20 : 90, step);
    let far = pier ? 0 : H.findIndex(h => h > top - .3), by = 0;
    if (!pier) { const near = far < 0 ? Math.round((back + .08) / step) : far; far = near; while (far < 80 && H[far] > top - .3) far++; wide = Math.max(.1, (far - near) * step); by = near * step - back - step / 2; }
    // The recorded feet come level with the edge a little before the head of the ladder.
    const start = slant && !pier ? -by - .06 * (slant.x * Math.sin(yaw) + slant.z * Math.cos(yaw)) / slant.y : 0;
    const end = H.length - 1, drop = Math.max(0, top - Math.max(H[Math.min(end, far + 6)], H[Math.min(end, far + 9)]));
    const heavy = b.type === 'orc' || b.type === 'captain' || b.type === 'shield' || b.type === 'crew', pick = seed * 47 % 1;
    const hurt = idx.wounds.get(b.id)?.some(w => w.tick <= e.tick);
    const keys = drop < 1.1 * K ? HOP : drop > 2.8 * K ? BELLY : heavy || hurt ? pick < .3 && drop < TALL * K ? SIT : BELLY : pier ? pick < .5 ? SIT : BELLY : pick < .36 ? BELLY : pick < .68 && wide < NARROW ? VAULT : drop > TALL * K ? BELLY : SIT;
    // Beside a gap or the end of the wall a hand keeps away from it: there it would close on the air. If that leaves both the same place, they hold on side by side.
    let holds: number[] | undefined, room = [9, 9], turns = 0; if (!pier) {
      const s = Math.sin(yaw), c = Math.cos(yaw), out = by + wide - .12, n = 33, solid = heights(r, tick, x + s * out - c * .8, z + c * out + s * .8, yaw + PI / 2, n, .05), at = (i: number) => (i - 16) * .05;
      const free = [...solid.keys()].filter(i => solid[i] < top - .3), best = (want: number) => { let l = want, cost = 9; for (let i = 6; i < n - 6; i++) { const k = Math.abs(at(i) - want) + 3 * Math.max(0, .24 - Math.min(9, ...free.map(j => Math.abs(j - i) * .05))); if (k < cost) { cost = k; l = at(i); } } return l; };
      // On the top too they stay off the end of it, and he turns towards where there is more of it.
      const ends = [free.findLast(i => i < 16), free.find(i => i > 16)].map(i => i === undefined ? 9 : Math.abs(at(i)) - .025); if (!free.includes(16)) { room = ends.map(e => Math.max(.13, e - .18)); turns = Math.min(...ends) > .5 || Math.max(...ends) < .6 ? 0 : ends[1] > ends[0] ? 1 : -1; }
      holds = [best(.2 * K), best(-.2 * K)]; const close = (.17 - holds[0] + holds[1]) / 2; if (close > 0) { holds[0] += close; holds[1] -= close; }
    }
    return { e, kind, tower, slant, start, holds, room, turns, x: x + Math.sin(yaw) * by, z: z + Math.cos(yaw) * by, yaw, top, wide, slope, drop, keys, rate: pier ? 1.4 : 1.1 };
  }
  private foot(b: BodyMeta, a: ArrayLike<number>) { return a[1] - b.dims[0] - b.dims[1]; }
  /** When the recorded feet last came down past a height, or over a low wall got past its far side: not later than a tick. */
  private passed(r: Recording, b: BodyMeta, tick: number, y: number, across?: Way) {
    const o = b.slot * STRIDE, half = b.dims[0] + b.dims[1], of = (i: number) => { const f = r.frames[i].xf; return across ? -((f[o] / QP - across.x) * Math.sin(across.yaw) + (f[o + 2] / QP - across.z) * Math.cos(across.yaw)) : f[o + 1] / QP - half; };
    let i = frameAt(r, tick); while (i > 1 && r.frames[i - 1].tick > b.born && of(i - 1) <= y) i--;
    const p = r.frames[i - 1], n = r.frames[i]; if (!p || !n || p.n <= b.slot) return tick;
    const from = of(i - 1), to = of(i); return from <= to ? n.tick : p.tick + (n.tick - p.tick) * clamp((from - y) / (from - to), 0, 1);
  }

  /** When a fall that began before from has ended on somebody else's back. */
  private stopped(r: Recording, b: BodyMeta, tick: number, from: number, under: number) {
    const o = b.slot * STRIDE + 1, y = (under + b.dims[0] + b.dims[1]) * QP; for (let i = frameAt(r, from) + 1; i < r.frames.length && r.frames[i].tick <= tick + 5; i++) if (r.frames[i - 1].xf[o] < y && r.frames[i].xf[o] > r.frames[i - 1].xf[o] - .02 * QP) return r.frames[i - 1].tick;
  }

  /** Moves V and Q, where he is drawn, and tells what his body does; nothing while a ladder or a walk will do. a: as recorded. */
  at(r: Recording, idx: Index, b: BodyMeta, a: Float32Array, tick: number, V: THREE.Vector3, Q: THREE.Quaternion, seed: number, K: number, down = false): OverPose | undefined {
    this.slack = this.sunk = 0; this.cue = undefined; if (this.of !== r) { this.of = r; this.ways.clear(); this.stage.clear(); }
    const trips = idx.climbs.get(b.id), soon = b.type === 'zombie' && !down ? trips?.[since(trips, Math.floor(tick))] : undefined, last = frameAt(r, tick);
    // Out of the heap: he lies as he lay until the climb begins, and does not swing round between two frames.
    if (soon && tick > r.frames[last].tick && r.frames[last + 1]?.tick >= soon.tick && codeOf(r, last, b.slot) === ANIM.cower && pose(r, b.slot, r.frames[last].tick, last, buf)) return void this.turned(b, V, Q, q.set(buf[3], buf[4], buf[5], buf[6]), 1);
    const e = trips?.[since(trips, Math.floor(tick) + 1) - 1]; if (!e || e.crossing || e.claws || b.type === 'zombear' || b.type === 'warg') return;
    if (tick - e.tick > 1500) return;
    let w = this.ways.get(e); if (w === null) return;
    const climbing = Math.floor(a[8] + 1e-3) === ANIM.climb;
    if (!w) {
      if (!climbing) { if (down && b.type === 'zombie') this.drops(r, b, tick, V, K); return; }
      if (!e.other?.startsWith('ladder') && !idx.carts.some(c => c.id === e.other)) {
        // The dead come off the heap and on to the top when they stop climbing. That is seen just before.
        const t = this.crests(r, b, tick); if (t === undefined) { if (b.type !== 'zombie') return; V.y -= TUCKED * K * seg(tick - e.tick, 0, 12); return this.claw(tick - e.tick, tick, seed, r, b, V, Q); }
        w = this.find(r, idx, b, e, t, seed, K); if (w) w.off = t;
      } else { if (tick < e.tick + 9) return; w = this.find(r, idx, b, e, e.tick + 9, seed, K); }
      this.ways.set(e, w); if (!w) return;
    }
    if (w.kind === 'heap' && down) return void this.hangs(w, r, b, tick, V, Q, seed, K);
    if (w.kind === 'heap') return this.tumble(w, r, b, tick, V, Q, seed, K, this.foot(b, a));
    if (climbing) return this.over(w, r, b, tick, V, Q, seed, K, true, this.foot(b, a));
    // Shot down, or the ladder went: from where he was drawn into the fall, not from where the battle had him.
    let i = frameAt(r, tick); while (i > 0 && tick - r.frames[i].tick < FALL && codeOf(r, i, b.slot) !== ANIM.climb) i--;
    const f = r.frames[i], gone = tick - f.tick; if (gone >= FALL || f.tick <= e.tick || f.n <= b.slot || !pose(r, b.slot, f.tick, i, this.rec)) return;
    this.was.set(this.rec[0], this.foot(b, this.rec), this.rec[2]); this.from.copy(this.was); const ground = w.top - w.drop, inside = this.was.y < ground + .3;
    // Down inside he is a step ahead of the battle. He walks on from there, and it catches up.
    if (gone >= CATCH && (down || inside)) return;
    const up = this.over(w, r, b, f.tick, this.was, this.wasTurned.set(this.rec[3], this.rec[4], this.rec[5], this.rec[6]), seed, K, false), k = 1 - ease(gone / 24); if (up) this.slack = k;
    if (inside && !down) { const by = (w.steps ?? 0) * (1 - ease(gone / CATCH)); const to = (w.aside ?? 0) * (1 - ease(gone / CATCH)), s = Math.sin(w.yaw), c = Math.cos(w.yaw); V.x += s * by + c * to; V.z += c * by - s * to; }
    const drawn = Math.max(this.was.y, ground); this.was.sub(this.from);
    // Already lower than the battle has him: he falls from there and is not lifted up again first. The living come down with the battle's fall, that much less high all the way.
    if (this.was.y < -.05 && !down && !inside) {
      V.y += (drawn - this.from.y) * clamp((this.foot(b, a) - ground) / (this.from.y - ground), 0, 1) * (1 - seg(gone, CATCH, FALL)); V.x += this.was.x * k; V.z += this.was.z * k; return;
    }
    const y = V.y; V.y = this.was.y < -.05 && !inside ? Math.min(y, Math.max(ground, drawn - G / 2 * (gone / 60) ** 2)) : y + this.was.y * k; this.sunk = V.y - y; if (!down && !inside) { V.x += this.was.x * k; V.z += this.was.z * k; }
  }
  /** How far on he steps once he is down, out of the way of the next one: not into anything, and not into anybody. Worked out as he lands. */
  private steps(w: Way, r: Recording, b: BodyMeta, /** where he comes down */ lands: number) {
    if (w.steps !== undefined) return w.steps; if (w.off === undefined || w.drop < 1) return 0;
    const at = Math.floor(w.off) + 1, s = Math.sin(w.yaw), c = Math.cos(w.yaw), out = w.wide + .55; if (at > r.frames[r.frames.length - 1].tick) return 0;
    const H = heights(r, at, w.x + s * (out + .1), w.z + c * (out + .1), w.yaw, 22, .04); let by = ASIDE; for (let i = 0; i < H.length; i++) if (H[i] > w.top - w.drop + .2) { by = Math.min(by, i * .04 - .25); break; }
    const fi = frameAt(r, at); for (const o of r.bodies) if (o?.kind === 'unit' && o.slot !== b.slot && alive(o, at) && codeOf(r, fi, o.slot) !== ANIM.climb && pose(r, o.slot, at, fi, buf) && Math.abs(buf[1] - (w.top - w.drop)) < 1.6) {
      const x = buf[0] - w.x, z = buf[2] - w.z, l = x * c - z * s, on = x * s + z * c; if (Math.abs(l) < .6 && on > out - .2) by = Math.min(by, on - out - .75);
    }
    // The battle may have him come down nearer the wall than he can.
    return w.steps = pose(r, b.slot, at, fi, buf) ? Math.max(0, by, lands - (buf[0] - w.x) * s - (buf[2] - w.z) * c) : 0;
  }
  /** One jumps a little to the left and the next a little to the right, where there is room. */
  private aside(w: Way, r: Recording) {
    if (w.aside !== undefined) return w.aside; if (w.off === undefined || w.drop < 1) return 0; const s = Math.sin(w.yaw), c = Math.cos(w.yaw), out = w.wide + .2; let n = 0; for (const e of r.events) { if (e.tick >= w.e.tick) break; if (e.type === w.e.type && e.other === w.e.other) n++; }
    for (const by of n % 2 ? [.27, -.27] : [-.27, .27]) if (heights(r, Math.floor(w.off), w.x + s * out + c * by * 1.6, w.z + c * out - s * by * 1.6, w.yaw, 26, .04).every(h => h < w.top - w.drop + .2)) return w.aside = by;
    return w.aside = 0;
  }
  private crests(r: Recording, b: BodyMeta, tick: number) {
    for (let i = frameAt(r, tick); i < r.frames.length && r.frames[i].tick <= tick + 16; i++) {
      const f = r.frames[i]; if (f.tick < tick || f.n <= b.slot) continue;
      if (codeOf(r, i, b.slot) !== ANIM.climb) { if (!pose(r, b.slot, f.tick, i, this.rec) || Math.floor(this.rec[8] + 1e-3) !== ANIM.move) return; return f.tick; }
    }
  }

  private over(w: Way, r: Recording, b: BodyMeta, tick: number, V: THREE.Vector3, Q: THREE.Quaternion, seed: number, K: number, seen: boolean, /** where the recording has his feet: on a ramp he is drawn higher */ foot = V.y): OverPose | undefined {
    const o = this.out, s = Math.sin(w.yaw), c = Math.cos(w.yaw);
    if (w.tower && pose(r, w.tower.cart.slot, tick, frameAt(r, tick), buf)) { w.x = buf[0] + c * w.tower.l + s * w.tower.on; w.z = buf[2] - s * w.tower.l + c * w.tower.on; }
    const dx = V.x - w.x, dz = V.z - w.z; let l = dx * c - dz * s, z = dx * s + dz * c, y = foot - w.top;
    if (w.kind === 'ladder' && w.slant) { // he hurries up the last rungs and over the edge, and has a moment more to get down for it
      const up = w.slant.y, along = Math.hypot(w.slant.x, w.slant.z), at = y < 0 && z < w.wide / 2 ? y / up : z - w.start, by = AHEAD * seg(at, Math.max(-2.4 * K, .3 - w.top / up), -.1) * (1 - seg(at, 0, w.wide + .35));
      if (by > 0) { const now = at + by; if (at < 0) { y = Math.min(.07, now * up); z += (Math.min(now, 0) - at) * along + Math.max(0, now); } else z += by; V.y += Math.max(0, y - (foot - w.top)); V.x = w.x + z * s + l * c; V.z = w.z + z * c - l * s; }
    }
    const falls = Math.max(0, this.last(w, K) + w.drop - LEG * K), long = Math.sqrt(2 * falls / G) * 60, gives = falls < .02 ? 0 : (.1 + .2 * Math.min(1, falls)) * K, speed = Math.sqrt(2 * G * falls), sinks = gives ? 2 * gives / speed * 60 : 0;
    // He lets go while the recording is still up there, as long before its end as he needs to fall and get up again.
    const thin = Math.min(w.wide, NARROW), hops = w.keys === HOP, past = w.kind === 'tower' ? .1 : .15, crawl = w.wide - thin, first = w.kind === 'tower' ? thin - .6 : w.start, level = thin + past - first + .05;
    const late = Math.min(w.drop * .8, w.rate / 60 * (long + sinks + 30 + 14 * Math.min(1, falls))), low = hops ? late : Math.max(late, w.drop - Math.max(.28, (w.keys === BELLY ? ROLLS : OVER) * w.rate / 60 - level)), whole = level + w.drop - low;
    const rising = z < w.wide / 2 && y < 0; let t: number, on = 0;
    if (rising && w.kind === 'ladder') { t = y / (REACH * K); if (t <= -1) { this.slip(w, V, y, seed, K); return; } t = Math.min(0, t); }
    else {
      // How far past the edge the recording takes him before it lets him down is anywhere from .2 to .55 m.
      const far = Math.min(z, w.wide + past) + (hops || w.kind === 'tower' ? 0 : .4 * clamp(z - w.wide - past, 0, .4)) - first, at = w.kind === 'tower' ? 0 : UP * whole;
      if (w.kind === 'tower' && far - crawl < 0) return;
      const walked = w.kind === 'tower' ? crawl : clamp(far - at, 0, crawl); on = w.kind === 'tower' ? crawl : walked;
      t = (far - walked) / whole; if (w.kind === 'tower') t = UP + (1 - UP) * t;
      if (z > w.wide / 2) t += (1 - t) * clamp((.02 - y) / (w.drop - low), 0, 1);
    }
    o.point = o.armed = o.looks = 0; o.landed = false;
    const side = w.turns || (seed * 91 % 1 < .5 ? 1 : -1), y1 = this.last(w, K);
    o.into = w.kind === 'tower' ? seg(t, UP, UP + .24) : seg(t, -1, -.72); o.legR = o.legL = o.handR = o.handL = 1;
    // One boot goes up on to the edge while the other still stands on a rung.
    const hr = w.kind === 'tower' ? 1 : seg(t, -.66, -.44), hl = w.kind === 'tower' ? 1 : seg(t, -.42, -.2), up = w.kind === 'tower' ? 1 : seg(t, -.4, -.02), after = w.kind === 'tower' ? 1 : seg(t * whole, .03, .24);
    o.legR = side > 0 ? up : after; o.legL = side > 0 ? after : up; o.handR = side > 0 ? hr : hl; o.handL = side > 0 ? hl : hr;
    between(w.keys, Math.max(0, t)); const m = o.row; m.set(row);
    if (side < 0) { m[YAW] *= -1; m[ROLL] *= -1; m[RF] = row[LF]; m[RD] = row[LD]; m[LF] = row[RF]; m[LD] = row[RD]; for (let i = 0; i < 3; i++) { const k = i === 2 ? -1 : 1; m[HR + i] = row[HL + i] * k; m[HL + i] = row[HR + i] * k; } }
    let hz = m[Z] * K + m[ZW] * thin + on, hy = m[Y] * K, yaw = m[YAW], roll = m[ROLL];
    // Let down by the arms: how far depends on the wall.
    if (w.keys === BELLY) {
      if (m[Y] < .17) hy = (.17 + (m[Y] - .17) * (y1 / K - .17) / -1.07) * K;
      m[BEND] = mix(m[BEND], .1 + .8 * seg(y1 / K, -.62, -.1), seg(t, .66, .9));
    }
    if (t < 0) { // still on the ladder: the hips come up more slowly than the recording has them, and over the edge
      const u = 1 + t, a = -REACH + HIP, h = 2 * u ** 3 - 3 * u * u + 1; hy = K * (h * a + (u ** 3 - 2 * u * u + u) * REACH + (1 - h) * PRESS[Y] + (u ** 3 - u * u) * .4); hz = mix(z, hz, u * u) - .11 * K * Math.sin(PI * seg(t, -.55, .0)); yaw = 0; // and hang back while the first knee comes up
      m[BEND] = mix(.3, m[BEND], u); m[HEAD] = mix(-.55, m[HEAD], u);
    } else if (w.kind === 'tower') { const u = seg(t, UP, UP + .24); hy = mix(HIP * K, hy, u); hz = mix(z, hz, u); yaw *= u; }
    if (w.holds && w.keys === BELLY) for (const i of [0, 1]) m[(i ? HL : HR) + 2] = mix(m[(i ? HL : HR) + 2], (w.holds[i] - l) / K, seg(t, .55, .74));
    const Y0 = m[Y], R0 = m[ROLL]; const down = (at: number) => w.slope * Math.max(0, w.wide - at); hy += down(hz);
    o.right.y = o.left.y = 0; if (w.kind !== 'tower' && on > 0 && on < crawl) this.scramble(on, seg(on, 0, .16) * seg(crawl - on, 0, .16));
    hy += (m[Y] - Y0) * K; roll += m[ROLL] - R0;
    let stage = t > .3 ? 1 : 0; if (w.keys === BELLY) o.looks = -.95 * side * seg(t, .74, .92); // over his shoulder, for the ground
    const local = (v: THREE.Vector3, at: readonly number[], left: boolean, k: number) => { D.set((left ? 1 : -1) * at[0], HIP + at[1], at[2]); v.lerp(D, k); };
    // From behind him a hand comes forward round his side, not through his back.
    const round = (v: THREE.Vector3, at: readonly number[], left: boolean, k: number) => { const behind = seg(.12 - v.z, 0, .2); local(v, at, left, k); v.x += (left ? 1 : -1) * .24 * behind * Math.sin(PI * k); };
    A.set(0, yaw, roll); turn.setFromEuler(A);
    // A knee does not go through the edge: he comes up as much as it takes, or hanging inside, off the wall.
    let lifted = 0, off = 0; if (w.kind === 'ladder') for (const right of [true, false]) {
      const hip = legTo(m[right ? RF : LF], m[right ? RD : LD])[0]; D.set(right ? -.1 : .1, -.41 * Math.cos(hip), -.41 * Math.sin(hip)).applyQuaternion(turn).multiplyScalar(K);
      const k = right ? o.legR : o.legL, deep = .05 - hy - D.y, back = w.wide + .05 - hz - D.z, hangs = seg(deep, .12, .3) * seg(hz, w.wide - .1, w.wide + .1);
      // He sinks again bit by bit as the knee nears the far edge, not all at once when it is past.
      lifted = Math.max(lifted, Math.min(deep, hz + D.z + .05) * (1 - seg(hz + D.z, w.wide - .35, w.wide + .06)) * k * (1 - hangs)); off = Math.max(off, Math.min(back, .25) * hangs * k);
    }
    hy += lifted; hz += off;
    for (const right of [true, false]) { // on the edge
      const v = right ? o.right : o.left, i = right ? HR : HL;
      let lift = v.y, z = m[i] * thin + m[i + 1] * K;
      // Up on to it he leans on one hand while the other is put down further in, and then the other way round. Neither slides.
      if (t > 0 && t < UP && !on && w.kind === 'ladder') { const own = right === side > 0, j = own ? HR : HL, u = own ? seg(t, 0, .45 * UP) : seg(t, .5 * UP, .95 * UP); z = mix(PRESS[j] * thin + PRESS[j + 1] * K, FOURS[j] * thin + FOURS[j + 1] * K, u); lift += .11 * Math.sin(PI * u); }
      if (t > UP && w.keys === BELLY) lift += STEP[right === side > 0 ? 0 : 1] * K;
      const at = clamp(z + on, .04, w.keys === VAULT || w.keys === HOP ? 9 : w.wide - .04); // as far as there is wall, or a hand put down ahead would be dragged along
      D.set(clamp(m[i + 2] * K + l, -w.room[0], w.room[1]) - l, .035 + lift + down(at), at).sub(P.set(0, hy, hz));
      if ((w.keys === VAULT && right === side > 0 && t > .5) || w.keys === HOP && t > .8) { const u = w.keys === HOP ? seg(t, .8, 1) : seg(t, .5, .68); D.y = mix(D.y, .3 * K, u); }
      v.copy(D.applyQuaternion(q.copy(turn).invert())).divideScalar(K); v.y += HIP;
      // Sitting on the edge he lets go with one hand as he leans out. The other shoves him off.
      if (w.keys === SIT && right === side > 0) round(v, FALLING, !right, seg(t, .86, 1));
    }
    if (w.drop < .45 ? z > w.wide + .1 : y < low + .02 - w.drop && z > w.wide / 2) {
      const off = w.off ??= w.drop < .45 ? this.passed(r, b, tick, -w.wide - .1, w) : this.passed(r, b, tick, low + .02 - w.drop + w.top), age = tick - off, landing = off + long; stage = 2;
      l += this.aside(w, r) * ease(age / Math.max(12, long)); const loose = ease(age / 9), fell = Math.min(age, long) / 60; m[BEND] = mix(m[BEND], .35, ease(age / 14)); m[HEAD] = mix(m[HEAD], .25, ease(age / 12));
      o.point = 1 - ease(age / Math.max(6, long)); hy = y1 - G / 2 * fell * fell; roll *= 1 - loose;
      // The knees come up under him on the way down, and stretch for the ground again.
      const prep = ease(age / Math.max(4, long)), gone = clamp(age / Math.max(4, long), 0, 1), high = seg(falls, .4, 1), tuck = high * seg(Math.cos(yaw), -.1, .6) * Math.sin(PI * gone ** .7) * seg(age, 0, 5); m[RF] = mix(m[RF], side > 0 ? .14 : -.1, prep); m[RD] = mix(m[RD], .655, prep); m[LF] = mix(m[LF], side > 0 ? -.1 : .14, prep); m[LD] = mix(m[LD], .66, prep);
      m[RF] += .06 * tuck; m[LF] += .06 * tuck; m[RD] -= (side > 0 ? .4 : .3) * tuck; m[LD] -= (side > 0 ? .3 : .4) * tuck; m[BEND] += .15 * tuck; // heels under him, or he would come down sitting
      round(o.right, side > 0 ? FALLING : WIDE, false, loose); round(o.left, side > 0 ? WIDE : FALLING, true, loose);
      // The air takes the arms up and out, and they come down ahead again to meet the ground.
      const fly = high * seg(gone, .1, .5) * (1 - seg(gone, .66, 1)); local(o.right, side > 0 ? FLUNG : FLOWN, false, fly); local(o.left, side > 0 ? FLOWN : FLUNG, true, fly);
      const turned = yaw * (1 - .22 * ease(age / Math.max(8, long))), wayIn = 2 * Math.atan2(Q.y, Q.w) - w.yaw, home = Math.atan2(Math.sin(wayIn), Math.cos(wayIn)); yaw = turned;
      const push = (w.keys === SIT ? .14 : .15 * Math.max(0, -Math.cos(yaw * .78))) * K, lands = hz + push; hz = mix(hz, Math.max(z, hz), ease(age / Math.max(20, long + 6))) + push * ease(age / Math.max(12, long)); // he pushes himself off the wall
      if (age >= long) {
        stage = 3; o.landed = true; const since = age - long, sunk = Math.min(1, sinks ? since / sinks : 1), deep = gives * (2 * sunk - sunk * sunk), stood = Math.min(LEG * K, y1 + w.drop);
        // Up into a half crouch and on out of the way, one step and another, not up and to attention. He stands up straight when the battle has him walk.
        const by = this.steps(w, r, b, lands), go = hops ? clamp(since / 26, 0, 1) : clamp((since - sinks * .7) / 30, 0, 1), last = 1 - seg(y + w.drop, .02, .2 + .3 * Math.min(1, falls)), got = Math.max(ease(go) * (hops ? 1 : .8), last), tall = stood - deep + ((HIP - .05) * K - stood + deep) * got;
        hy = -w.drop + tall; const bent = clamp((HIP - tall / K) / .45, 0, 1), into = ease(since / 7), waits = seg(since, sinks + 22, sinks + 40) * (1 - last), look = Math.sin((tick - landing) * .06 + seed * 6);
        m[BEND] = mix(m[BEND], 1.2 * bent + .1 * waits, into); m[HEAD] = mix(m[HEAD], -.55 * bent * (1 - .3 * got), into);
        o.looks = .75 * look * seg(since, sinks + 4, sinks + 26) * (1 - last); o.armed = hops ? 0 : clamp((since - sinks - 4) / 36, 0, 1);
        // Round to where he goes next with a step or two, not on the spot.
        yaw = turned + (home - turned) * seg(go, .06, .9);
        const from = hz, to = Math.max(z + by, hops ? hz : 0), legs = tall / K - .09, dir = Math.cos(yaw); hz = mix(from, to, seg(go, .1, 1));
        // Both boots stay where they are put down while the hips go over them, and end one ahead of the other.
        const tread = (right: boolean, left: number, end: number, u0: number, u1: number) => { const p = seg(go, u0, u1); m[right ? RF : LF] = mix(left, end * dir, p) + (mix(from, to, p) - hz) / K * dir; m[right ? RD : LD] = legs - .1 * Math.sin(PI * p); };
        tread(side > 0, .14, -.14, .08, .5); tread(side < 0, -.1, .15, .45, .95);
        const reach = ease(since / 12) * (1 - seg(go, .1, .6)); local(o.right, side > 0 ? CROUCHED : KNEE, false, reach); local(o.left, side > 0 ? KNEE : CROUCHED, true, reach);
        if (deep && reach) { const h = side > 0 ? o.right : o.left; h.y = mix(h.y, Math.max(.07 + HIP - tall / K, h.y - .2), reach); }
        const drop = seg(go, .1, .7); local(o.right, READY, false, drop * (1 - last)); local(o.left, READY, true, drop * (1 - last)); local(o.right, HANGING, false, last); local(o.left, HANGING, true, last);
        if (seen && gives && since < 48) { const f = this.prints[this.nPrints++] ??= [0, 0, 0, 0, 0]; f[0] = w.x + s * hz; f[1] = w.top - w.drop + .03; f[2] = w.z + c * hz; f[3] = since / 60; f[4] = b.slot * 13 + Math.floor(off); }
      }
    }
    const facing = Math.cos(yaw); if (stage > 1 && facing < -.2) for (const v of [o.right, o.left]) v.z = mix(v.z, Math.min(v.z, Math.max(-.15, ((hz - w.wide - .08) / K - v.x * Math.sin(yaw)) / -facing)), ease((tick - w.off!) / 9) * seg(-facing, .2, .6));
    V.x = w.x + hz * s + l * c; V.z = w.z + hz * c - l * s;
    this.stand(w, V, Q, yaw, roll, 0, hy, K); if (seen) this.note(b.slot, tick, stage); return o;
  }
  /** Across a broad top in a hurry on hands and feet, right hand with left foot, the knees off the ground and the back rolling with it. */
  private scramble(on: number, go: number) {
    const o = this.out, m = o.row, beat = on / .54; m[Y] += go * (.085 + .05 * Math.cos(4 * PI * beat)); m[BEND] += .06 * go; m[ROLL] += .24 * go * Math.sin(2 * PI * beat);
    for (const right of [true, false]) {
      // How far ahead of where it stands under him in the middle of its step, and how high.
      const step = (n: number) => { const u = ((beat + n) % 1 + 1) % 1; return u < .58 ? [.5 - u / .58, 0] : [-.5 + ease((u - .58) / .42), Math.sin(PI * (u - .58) / .42)]; };
      const f = step(right ? 0 : .5), h = step(right ? .5 : 0), i = right ? RF : LF, j = right ? HR : HL;
      m[i] = mix(m[i], .02 + f[0] * .31, go); m[i + 1] = mix(m[i + 1], m[Y] - .09 - f[1] * .15, go); m[j + 1] += h[0] * .31 * go; (right ? o.right : o.left).y = h[1] * .21 * go;
    }
  }
  /** On the ladder everybody stops for a moment somewhere, or a boot comes off a rung and he slides back a little. Then he makes up for it. */
  private slip(w: Way, V: THREE.Vector3, y: number, seed: number, K: number) {
    const long = w.top + .3, at = -w.top + long * (.12 + .25 * (seed * 57 % 1)), u = y - at, room = -REACH * K - at; if (!w.slant || room < .5 || u <= 0 || u >= room) return;
    V.addScaledVector(w.slant, -(seed * 23 % 1 < .35 ? .2 : .11) * seg(u, 0, .16) * (1 - seg(u, .2, Math.min(room, .9))));
  }
  /** How high the hips are as he lets go: at full length from a high wall, higher up on a low one. */
  private last(w: Way, K: number) {
    return w.keys === BELLY ? Math.max(.8 * K - .72 * w.drop, -.88 * K) : w.keys[w.keys.length - 1][Y] * K;
  }
  /** Puts the feet so that the hips come out at hy over the top, turned like that. */
  private stand(w: Way, V: THREE.Vector3, Q: THREE.Quaternion, yaw: number, roll: number, pitch: number, hy: number, K: number) {
    Q.setFromEuler(A.set(pitch, w.yaw + yaw, roll)); D.set(0, -HIP * K, 0).applyQuaternion(Q); V.x += D.x; V.z += D.z; V.y = w.top + hy + D.y;
  }

  /** Turns him so far towards another way of lying, about the middle of his body: on the heap that is at a slant. */
  private turned(b: BodyMeta, V: THREE.Vector3, Q: THREE.Quaternion, to: THREE.Quaternion, k: number) {
    const half = b.dims[0] + b.dims[1]; V.add(D.set(0, half, 0).applyQuaternion(Q)); Q.slerp(to, k); V.sub(D.set(0, half, 0).applyQuaternion(Q));
  }
  /** Up over the others' backs, bent forward, a hand and then the other dragging at whatever is in front. */
  private claw(age: number, tick: number, seed: number, r?: Recording, b?: BodyMeta, V?: THREE.Vector3, Q?: THREE.Quaternion): OverPose {
    const o = this.out, m = o.row, beat = tick * .13 + seed * 6; o.into = seg(age, 1, 13); o.legR = o.legL = o.handR = o.handL = 1; o.point = 0; o.landed = false;
    // The battle has him face the heap from one tick to the next.
    if (r && b && V && Q && age < 14) { const t = tick - age - 1, i = frameAt(r, t); if (pose(r, b.slot, codeOf(r, i, b.slot) === ANIM.cower ? r.frames[i].tick : t, i, buf)) this.turned(b, V, Q, q.set(buf[3], buf[4], buf[5], buf[6]), 1 - ease((age + 1) / 15)); }
    m[BEND] = .72 + .08 * Math.sin(beat * 2); m[HEAD] = -.75;
    for (const right of [true, false]) {
      const u = Math.sin(beat + (right ? 0 : PI)), up = Math.max(0, Math.cos(beat + (right ? 0 : PI)));
      m[right ? RF : LF] = .1 - .2 * u; m[right ? RD : LD] = .68 - .24 * up; (right ? o.right : o.left).set((right ? -1 : 1) * (.2 + .06 * up), HIP + .18 + .16 * u + .05 * up, .6 + .12 * u);
    }
    return o;
  }
  /** Struck down in the heap he sinks from where he was drawn, bent low, and does not first stand up out of it. */
  private drops(r: Recording, b: BodyMeta, tick: number, V: THREE.Vector3, K: number) {
    let i = frameAt(r, tick); while (i > 0 && tick - r.frames[i].tick < SINKS && codeOf(r, i, b.slot) !== ANIM.climb) i--;
    const k = 1 - ease((tick - r.frames[i].tick) / SINKS); if (k > 0) { V.y -= (TUCKED + BENT) * K * k; this.slack = k; }
  }
  /** And struck down on the edge, or on his way over it, he falls from where he hung. */
  private hangs(w: Way, r: Recording, b: BodyMeta, tick: number, V: THREE.Vector3, Q: THREE.Quaternion, seed: number, K: number) {
    let i = frameAt(r, tick); while (i > 0 && tick - r.frames[i].tick < SINKS && codeOf(r, i, b.slot) === ANIM.down) i--;
    const f = r.frames[i], k = 1 - ease((tick - f.tick) / SINKS); if (k <= 0 || f.tick <= w.e.tick || codeOf(r, i, b.slot) === ANIM.down || !pose(r, b.slot, f.tick, i, this.rec)) return;
    const half = b.dims[0] + b.dims[1]; this.wasTurned.set(this.rec[3], this.rec[4], this.rec[5], this.rec[6]); this.from.set(0, -half, 0).applyQuaternion(this.wasTurned); this.from.x += this.rec[0]; this.from.y += this.rec[1]; this.from.z += this.rec[2]; this.was.copy(this.from);
    if (!this.tumble(w, r, b, f.tick, this.was, this.wasTurned, seed, K, this.foot(b, this.rec))) return; V.addScaledVector(this.was.sub(this.from), k); this.slack = k;
  }
  /** The dead haul themselves on to the edge on their bellies and go over it head first. The battle lets them fall by themselves. */
  private tumble(w: Way, r: Recording, b: BodyMeta, tick: number, V: THREE.Vector3, Q: THREE.Quaternion, seed: number, K: number, foot: number): OverPose | undefined {
    const o = this.claw(tick - w.e.tick, tick, seed), t = tick - w.off!; V.y -= TUCKED * K * seg(tick - w.e.tick, 0, 12) * (1 - seg(t, -8, 2)); if (t < -16) return o;
    const ground = w.top - w.drop; if (w.on === undefined && t > 20) w.on = foot < ground + .06 ? this.passed(r, b, tick, ground + .06) : this.stopped(r, b, tick, w.off! + 20, w.top - .5);
    const landed = w.on !== undefined && tick >= w.on, since = landed ? tick - w.on! : -1; if (since > 22) return;
    const s = Math.sin(w.yaw), c = Math.cos(w.yaw), z = (V.x - w.x) * s + (V.z - w.z) * c, side = seed * 91 % 1 < .5 ? 1 : -1, m = o.row;
    const down = seg(t, -16, 4), past = z - w.wide, out = seg(past, -.15, .6), high = V.y - ground, fall = !landed ? clamp(1 - high / Math.max(.5, w.drop), 0, 1) : 1, land = since < 0 ? 0 : ease(since / 9);
    const into = seg(t, -16, -3); CRAWL.set(m); HANDS[0].copy(o.right); HANDS[1].copy(o.left);
    // Low over the edge, then the legs come up behind and over as the arms go first.
    const over = out * (1 - seg(fall, .35, .95)), pitch = .85 * over, hang = .7 * down * (1 - seg(fall, .05, .9));
    m[BEND] = mix(mix(1.35, .9, out), .5, seg(fall, .5, 1)); m[BEND] = mix(m[BEND], 1.1, land); m[HEAD] = mix(-.7, -.2, out); m[HEAD] = mix(m[HEAD], -.4, land);
    const kick = Math.sin(t * .33 + seed * 6), trail = down * (1 - seg(fall, .3, .9));
    m[RF] = mix(.1, -.62, trail) + .06 * kick; m[RD] = mix(.6, .08 + .12 * out, trail); m[LF] = mix(-.05, -.5, trail) - .06 * kick; m[LD] = mix(.64, .22 - .05 * out, trail);
    const sunk = land * (1 - seg(since, 8, 22)), tall = (HIP - .06 * seg(fall, .6, 1) - .34 * sunk) * K; m[RD] = mix(m[RD], tall / K - .09, land); m[LD] = mix(m[LD], tall / K - .09, land);
    for (const right of [true, false]) { // clawing at the far edge, then thrown out ahead
      const v = right ? o.right : o.left, first = right === side > 0, reach = first ? .52 : .3; v.set((right ? -1 : 1) * .24, .07 + HIP - .17, reach + .1);
      D.set((right ? -1 : 1) * mix(.34, .42, fall), HIP + .34 - .25 * fall + .07 * kick * (first ? 1 : -1), .42 - .08 * fall); v.lerp(D, out);
      D.set((right ? -1 : 1) * .3, HIP - tall / K + .07, .44); v.lerp(D, land * (1 - seg(since, 14, 22)));
    }
    if (into < 1) { for (let i = BEND; i <= LD; i++) m[i] = mix(CRAWL[i], m[i], into); o.right.lerpVectors(HANDS[0], o.right, into); o.left.lerpVectors(HANDS[1], o.left, into); }
    const heading = 2 * Math.atan2(Q.y, Q.w) - w.yaw, hy = V.y - w.top - hang * K + tall;
    // The battle may already be tipping him over. Only what this adds comes on top.
    q.copy(Q); this.was.copy(V); this.stand(w, V, Q, heading + .5 * side * over, .25 * side * over, pitch, hy, K); if (into < 1) { V.lerp(this.was, 1 - into); Q.slerp(q, 1 - into); } if (since >= 0) Q.slerp(q, seg(since, 4, 18));
    this.note(b.slot, tick, since >= 0 ? 3 : t > 0 ? 1 : 0); return o;
  }

  /** What there is to hear since the last picture: a scrape at the edge, boots on the ground. */
  cue: 'edge' | 'land' | undefined;
  private note(slot: number, tick: number, stage: number) {
    const s = this.stage.get(slot); this.cue = s && tick > s.tick && tick - s.tick < 8 && stage > s.stage ? stage === 1 ? 'edge' : stage === 3 ? 'land' : undefined : undefined;
    if (s) { s.tick = tick; s.stage = stage; } else this.stage.set(slot, { tick, stage });
  }
}
