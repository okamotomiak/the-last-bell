// How a dwarf goes down. His own clip has one way: a step back, on his knees, on his face. These are the others, made here out of a few poses each: on his back, on his face and on either side, by a light blow and by a heavy one.
// They are laid on the ground by his own sculpt, frame by frame, and then play like any other clip of his, so they mix with whatever he was doing.
import * as T from 'three';
import type { Clip, Name } from './clips.ts';

type V3 = [number, number, number];
/** One pose: how far along the fall, the trunk as a whole (bent forward, rolled to his right, turned round its own length), and each joint from the one it hangs on: bent forward or back, turned, spread. up: off the ground, in metres. */
interface Key { u: number; root: V3; spine?: V3; head?: V3; armL: V3; armR: V3; elL: number; elR: number; legL: V3; legR: V3; knL: number; knR: number; /** how far the soles are flat on the ground */ stands?: number; up?: number }
const READY: Key = { u: 0, root: [.02, 0, 0], armL: [-.35, 0, .05], armR: [-.35, 0, -.05], elL: -.8, elR: -.8, legL: [-.25, 0, .06], legR: [.12, 0, -.06], knL: .4, knR: .3, stands: 1 };
/** Knocked back a step, his knees give, he sits down hard and goes over on his back. */
const BACK: Key[] = [READY,
  { u: .13, root: [-.16, 0, 0], spine: [-.2, 0, .05], head: [.35, 0, 0], armL: [-.9, 0, .4], armR: [-.7, 0, -.4], elL: -.7, elR: -.6, legL: [-.15, 0, .08], legR: [.4, 0, -.08], knL: .25, knR: .45, stands: 1 },
  { u: .36, root: [-.34, 0, .04], spine: [.12, 0, 0], head: [.15, 0, 0], armL: [-1.1, 0, .5], armR: [-1, 0, -.5], elL: -.6, elR: -.6, legL: [-.85, 0, .12], legR: [-.45, 0, -.12], knL: 1.3, knR: 1.2, stands: 1 },
  { u: .56, root: [-.72, 0, .06], spine: [.35, 0, 0], head: [.3, 0, 0], armL: [.1, 0, .8], armR: [.3, 0, -.7], elL: -.5, elR: -.4, legL: [-1.25, 0, .18], legR: [-1, 0, -.18], knL: 1.35, knR: 1.15, stands: .5 },
  { u: .74, root: [-1.3, 0, .08], spine: [.12, 0, 0], head: [.35, 0, 0], armL: [-.2, 0, 1], armR: [0, 0, -.95], elL: -.5, elR: -.5, legL: [-.85, 0, .22], legR: [-.65, 0, -.2], knL: 1, knR: .7, stands: .15 },
  { u: .84, root: [-1.5, 0, .1], head: [-.2, .1, 0], armL: [-.05, 0, 1.15], armR: [0, 0, -.9], elL: -.3, elR: -.6, legL: [-.65, 0, .26], legR: [-.3, 0, -.24], knL: .95, knR: .35 },
  { u: 1, root: [-1.5, 0, .12], head: [-.05, .45, 0], armL: [0, 0, 1.05], armR: [0, 0, -.7], elL: -.3, elR: -.75, legL: [-.6, 0, .34], legR: [-.08, 0, -.26], knL: 1, knR: .15 }];
/** Taken off his feet: he folds over the blow, his boots leave the ground, and he comes down flat on his back. */
const BACK_HARD: Key[] = [READY,
  { u: .14, root: [-.42, 0, 0], spine: [.4, 0, 0], head: [.35, 0, 0], armL: [-1.4, 0, .25], armR: [-1.3, 0, -.25], elL: -.35, elR: -.35, legL: [-.65, 0, .1], legR: [-.4, 0, -.1], knL: .45, knR: .55, stands: .3, up: .05 },
  { u: .32, root: [-1.05, 0, .05], spine: [.35, 0, 0], head: [.3, 0, 0], armL: [-1.6, 0, .45], armR: [-1.4, 0, -.5], elL: -.3, elR: -.3, legL: [-1, 0, .15], legR: [-.75, 0, -.18], knL: .5, knR: .75, up: .1 },
  { u: .48, root: [-1.52, 0, .07], head: [-.25, 0, 0], armL: [-.9, 0, .9], armR: [-.6, 0, -1], elL: -.3, elR: -.3, legL: [-.95, 0, .22], legR: [-.7, 0, -.24], knL: .6, knR: .8 },
  { u: .62, root: [-1.45, 0, .09], spine: [.1, 0, 0], head: [.15, .1, 0], armL: [-.1, 0, 1.3], armR: [0, 0, -1.35], elL: -.35, elR: -.2, legL: [-.45, 0, .3], legR: [-.2, 0, -.3], knL: .4, knR: .35, up: .02 },
  { u: .76, root: [-1.5, 0, .1], head: [-.1, .35, 0], armL: [0, 0, 1.35], armR: [0, 0, -1.4], elL: -.4, elR: -.2, legL: [-.08, 0, .32], legR: [-.1, 0, -.34], knL: .12, knR: .25 },
  { u: 1, root: [-1.5, 0, .1], head: [-.05, .6, 0], armL: [0, 0, 1.3], armR: [0, 0, -1.4], elL: -.45, elR: -.25, legL: [-.05, 0, .33], legR: [-.1, 0, -.36], knL: .1, knR: .3 }];
/** Struck from behind and hard: pitched on his face before his knees can bend, and his boots kick up behind him. */
const FACE_HARD: Key[] = [READY,
  { u: .14, root: [.24, 0, 0], spine: [-.35, 0, 0], head: [-.4, 0, 0], armL: [.5, 0, .5], armR: [.6, 0, -.5], elL: -.5, elR: -.5, legL: [-.35, 0, .06], legR: [.3, 0, -.06], knL: .4, knR: .4, stands: .7 },
  { u: .34, root: [.85, 0, 0], spine: [-.1, 0, 0], head: [-.35, 0, 0], armL: [-1.7, 0, .4], armR: [-1.5, 0, -.5], elL: -.4, elR: -.5, legL: [-.05, 0, .1], legR: [.3, 0, -.1], knL: .45, knR: .7, stands: .2 },
  { u: .5, root: [1.47, 0, 0], spine: [-.12, 0, 0], head: [-.35, .2, 0], armL: [-2, 0, .7], armR: [-1.3, 0, -1], elL: -.4, elR: -.7, legL: [.12, 0, .14], legR: [.1, 0, -.14], knL: .75, knR: 1.05 },
  { u: .68, root: [1.5, 0, 0], head: [-.2, .5, 0], armL: [-2.2, 0, .7], armR: [-.6, 0, -1], elL: -.6, elR: -.6, legL: [.02, 0, .18], legR: [0, 0, -.2], knL: .3, knR: .45 },
  { u: .82, root: [1.52, 0, 0], head: [-.12, .8, 0], armL: [-2.3, 0, .7], armR: [-.2, 0, -.85], elL: -.7, elR: -.4, legL: [0, 0, .2], legR: [0, 0, -.24], knL: .08, knR: .12 },
  { u: 1, root: [1.52, 0, 0], head: [-.1, .85, 0], armL: [-2.3, 0, .7], armR: [-.15, 0, -.8], elL: -.7, elR: -.35, legL: [0, 0, .2], legR: [0, 0, -.25], knL: .08, knR: .1 }];
/** To his left: the knee on that side goes, he drops on his hip and then on his shoulder. The other side is the same in a mirror. */
const SIDE: Key[] = [READY,
  { u: .14, root: [.05, -.12, 0], spine: [0, 0, -.25], head: [0, 0, .3], armL: [-.4, 0, .5], armR: [-.6, 0, -.7], elL: -.7, elR: -.6, legL: [-.5, 0, .1], legR: [.05, 0, -.1], knL: .85, knR: .35, stands: 1 },
  { u: .38, root: [.08, -.42, .1], spine: [.1, 0, -.15], head: [0, 0, .2], armL: [-.5, 0, .9], armR: [-.8, 0, -.6], elL: -.4, elR: -.7, legL: [-.9, 0, .15], legR: [-.2, 0, -.35], knL: 1.6, knR: .7, stands: .8 },
  { u: .58, root: [.08, -.95, .15], spine: [.12, 0, .12], head: [0, 0, .25], armL: [-1, 0, 1.1], armR: [-.8, 0, -.4], elL: -.4, elR: -.8, legL: [-.95, 0, .1], legR: [-.45, 0, -.2], knL: 1.5, knR: .85, stands: .3 },
  { u: .74, root: [.05, -1.42, .1], spine: [.1, 0, -.05], head: [.1, 0, -.15], armL: [-1.4, 0, .7], armR: [-.9, 0, 0], elL: -.5, elR: -.8, legL: [-.75, 0, .05], legR: [-.5, 0, 0], knL: 1.2, knR: .9 },
  { u: .86, root: [.03, -1.5, -.12], spine: [.1, 0, 0], head: [.05, 0, -.1], armL: [-1.5, 0, .5], armR: [-.9, 0, .1], elL: -.5, elR: -.6, legL: [-.6, 0, .05], legR: [-.35, 0, .05], knL: 1.05, knR: .7 },
  { u: 1, root: [.03, -1.5, -.18], spine: [.12, 0, 0], head: [.1, 0, -.12], armL: [-1.5, 0, .5], armR: [-.85, 0, .12], elL: -.55, elR: -.5, legL: [-.55, 0, .05], legR: [-.3, 0, .06], knL: 1, knR: .6 }];
/** The same, bowled over: both boots swept away, down on the shoulder and half round on his back. */
const SIDE_HARD: Key[] = [READY,
  { u: .14, root: [0, -.42, 0], spine: [0, 0, .3], head: [0, 0, .35], armL: [-.6, 0, .5], armR: [-.5, 0, -1.1], elL: -.6, elR: -.4, legL: [-.3, 0, .1], legR: [-.1, 0, -.4], knL: .6, knR: .4, stands: .3, up: .04 },
  { u: .32, root: [0, -1.08, 0], spine: [0, 0, .25], head: [0, 0, .3], armL: [-.9, 0, .8], armR: [-.4, 0, -1.4], elL: -.4, elR: -.3, legL: [-.45, 0, .05], legR: [-.25, 0, -.5], knL: .7, knR: .5, up: .09 },
  { u: .48, root: [0, -1.52, -.15], head: [0, 0, -.2], armL: [-1.3, 0, .8], armR: [-.4, 0, -1.2], elL: -.4, elR: -.3, legL: [-.45, 0, .05], legR: [-.3, 0, -.45], knL: .7, knR: .5 },
  { u: .66, root: [0, -1.5, -.75], spine: [.05, 0, 0], head: [.1, .2, 0], armL: [-.7, 0, 1], armR: [-.3, 0, -1.2], elL: -.4, elR: -.3, legL: [-.35, 0, .1], legR: [-.15, 0, -.25], knL: .6, knR: .4 },
  { u: .82, root: [0, -1.5, -1.05], head: [0, .3, 0], armL: [-.4, 0, 1.1], armR: [-.1, 0, -1.2], elL: -.4, elR: -.3, legL: [-.3, 0, .15], legR: [-.05, 0, -.25], knL: .55, knR: .25 },
  { u: 1, root: [0, -1.5, -1.12], head: [0, .4, 0], armL: [-.35, 0, 1.1], armR: [0, 0, -1.15], elL: -.45, elR: -.3, legL: [-.28, 0, .18], legR: [0, 0, -.25], knL: .5, knR: .15 }];
/** The new ways down. Death is his own clip. */
export type Way = 'Death' | 'Down_Back' | 'Down_Back_Hard' | 'Down_Face_Hard' | 'Down_L' | 'Down_R' | 'Down_L_Hard' | 'Down_R_Hard';
const WAYS: [Name, Key[], boolean][] = [['Down_Back', BACK, false], ['Down_Back_Hard', BACK_HARD, false], ['Down_Face_Hard', FACE_HARD, false], ['Down_L', SIDE, false], ['Down_R', SIDE, true], ['Down_L_Hard', SIDE_HARD, false], ['Down_R_Hard', SIDE_HARD, true]];

/** What goes limp as he lies, in this order: the joint it turns in, the far end of it, and how far it can. */
const LIMP: [string, string, number][] = [['neck', 'head', .5], ['upperL', 'foreL', .9], ['upperR', 'foreR', .9], ['foreL', 'handL', .8], ['foreR', 'handR', .8], ['thighL', 'shinL', .5], ['thighR', 'shinR', .5], ['shinL', 'footL', .6], ['shinR', 'footR', .6]];
const seg = (x: number, a: number, b: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const FRAMES = 40, ZERO: V3 = [0, 0, 0], E = new T.Euler(), v = new T.Vector3(), w = new T.Vector3(), flat = new T.Quaternion(), way = new T.Vector3(), Y = new T.Vector3(0, 1, 0), by = new T.Quaternion();
/** What of him may touch the ground, as a few of its outermost points: by joint, where each is from that joint at rest. */
type Hull = { joint: number; at: T.Vector3 }[];
function hullOf(g: T.BufferGeometry, rest: T.Vector3[], joints: string[]) {
  const { position, skinIndex, skinWeight } = g.attributes, most = joints.map(() => [] as [number, number][]), dirs: T.Vector3[] = []; for (let i = 0; i < 40; i++) { const y = 1 - (i + .5) / 20, r = Math.sqrt(1 - y * y), a = i * 2.39996; dirs.push(new T.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); }
  for (let i = 0; i < position.count; i++) { let k = 0; for (let c = 1; c < 4; c++) if (skinWeight.getComponent(i, c) > skinWeight.getComponent(i, k)) k = c; const l = most[skinIndex.getComponent(i, k)]; v.fromBufferAttribute(position as T.BufferAttribute, i); dirs.forEach((d, n) => { const far = v.dot(d); if (!l[n] || far > l[n][0]) l[n] = [far, i]; }); }
  return most.map((l, joint): Hull => [...new Set(l.map(x => x[1]))].map(i => ({ joint, at: new T.Vector3().fromBufferAttribute(position as T.BufferAttribute, i).sub(rest[joint]) })));
}
const curve = (a: number, b: number, c: number, d: number, t: number, ta: number, tb: number, tc: number, td: number) => { const h = tc - tb, m = (c - a) / (tc - ta || 1) * h, n = (d - b) / (td - tb || 1) * h, u = t, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * b + (u3 - 2 * u2 + u) * m + (3 * u2 - 2 * u3) * c + (u3 - u2) * n; };
/** The pose at `u`, drawn smoothly through the ones that are given. */
function between(keys: Key[], u: number): Required<Key> {
  let i = 0; while (i < keys.length - 2 && keys[i + 1].u < u) i++; const K = [keys[Math.max(0, i - 1)], keys[i], keys[i + 1], keys[Math.min(keys.length - 1, i + 2)]], t = (u - K[1].u) / (K[2].u - K[1].u), at = (f: (k: Key) => number) => curve(f(K[0]), f(K[1]), f(K[2]), f(K[3]), t, K[0].u, K[1].u, K[2].u, K[3].u), all = (f: (k: Key) => V3 | undefined): V3 => [0, 1, 2].map(n => at(k => (f(k) ?? ZERO)[n])) as V3, keep = (x: number) => Math.min(1, Math.max(0, x));
  return { u, root: all(k => k.root), spine: all(k => k.spine), head: all(k => k.head), armL: all(k => k.armL), armR: all(k => k.armR), elL: at(k => k.elL), elR: at(k => k.elR), legL: all(k => k.legL), legR: all(k => k.legR), knL: Math.max(0, at(k => k.knL)), knR: Math.max(0, at(k => k.knR)), stands: keep(at(k => k.stands ?? 0)), up: Math.max(0, at(k => k.up ?? 0)) };
}
/** All of them, for a body with these joints and this sculpt. */
export function falls(joints: string[], parents: number[], rest: T.Vector3[], g: T.BufferGeometry): Partial<Record<Name, Clip>> {
  const n = joints.length, id = (j: string) => joints.indexOf(j), hulls = hullOf(g, rest, joints), body = hulls.filter((_, j) => !/^(axe|tail|beard|barrel)/.test(joints[j])).flat(), q = joints.map(() => new T.Quaternion()), at = joints.map(() => new T.Vector3()), out: Partial<Record<Name, Clip>> = {};
  const trunk = hulls.filter((_, j) => /^(pelvis|spine|chest|gear)/.test(joints[j])).flat(), hangs = (i: number, j: number): boolean => i === j || i > 0 && hangs(parents[i], j), limbs = Object.fromEntries(LIMP.map(([j]) => [j, hulls.filter((_, i) => hangs(i, id(j)) && !/^(axe|tail|beard|barrel)/.test(joints[i])).flat()]));
  const place = () => { for (let i = 0; i < n; i++) { const p = parents[i]; if (p < 0) at[i].copy(rest[i]); else at[i].copy(rest[i]).sub(rest[p]).applyQuaternion(q[p]).add(at[p]); } }, low = (h: Hull) => { let y = Infinity; for (const { joint, at: p } of h) y = Math.min(y, v.copy(p).applyQuaternion(q[joint]).y + at[joint].y); return y; };
  /** Lets a limb down from its joint until something of it is on the ground, or takes it up out of it. */
  const sinks = (j: number, h: Hull, end: number, most: number, by1: number, y: number) => {
    way.subVectors(at[end], at[j]); way.crossVectors(way, Y); if (way.lengthSq() < 1e-6) way.set(1, 0, 0); way.normalize(); const was = q.map(x => x.clone()), turned = (a: number) => { by.setFromAxisAngle(way, -a); for (let i = j; i < n; i++) if (hangs(i, j)) q[i].copy(was[i]).premultiply(by); place(); }, free = () => low(h) + y >= .002;
    let a = free() ? 0 : -most, b = a ? 0 : most; for (let i = 0; i < 10; i++) { const m = (a + b) / 2; turned(m); if (free()) a = m; else b = m; } turned(a * by1);
  };
  for (const [name, keys, mirror] of WAYS) {
    const turn = new Int16Array(FRAMES * n * 4), move: number[] = []; let x0 = 0, z0 = 0, x = 0, z = 0;
    for (let f = 0; f < FRAMES; f++) {
      const k = between(keys, f / (FRAMES - 1)), local: Record<string, V3> = { spine: [k.spine[0] * .6, k.spine[1] * .6, k.spine[2] * .6], chest: [k.spine[0] * .4, k.spine[1] * .4, k.spine[2] * .4], neck: [k.head[0] * .4, k.head[1] * .4, k.head[2] * .4], head: [k.head[0] * .6, k.head[1] * .6, k.head[2] * .6], upperL: k.armL, upperR: k.armR, foreL: [k.elL, 0, 0], foreR: [k.elR, 0, 0], thighL: k.legL, thighR: k.legR, shinL: [k.knL, 0, 0], shinR: [k.knR, 0, 0] };
      q[0].setFromEuler(E.set(k.root[0], k.root[2], k.root[1], 'ZXY')); for (let i = 1; i < n; i++) { const l = local[joints[i]]; q[i].copy(q[parents[i]]); if (l) q[i].multiply(flat.setFromEuler(E.set(l[0], l[1], l[2], 'ZXY'))); }
      if (k.stands) for (const s of ['L', 'R']) { flat.identity(); const foot = id('foot' + s), toe = id('toe' + s); q[foot].slerp(flat, k.stands); q[toe].slerp(flat, k.stands); }
      // The more he is down, the more it is only his trunk that bears him, on the tanks he has on his back or on his chest, and his head, arms and legs sink to the ground by themselves.
      const limp = seg(k.u, .55, .95); place(); const y = k.up - low(body) * (1 - limp) - low(trunk) * limp;
      if (limp > 0) for (const [j, on, most] of LIMP) sinks(id(j), limbs[j], id(on), most, limp, y);
      // His soles stay where they were as long as he stands on them. After that he goes where the battle has him, and they slide along.
      const fx = (at[id('footL')].x + at[id('footR')].x) / 2, fz = (at[id('footL')].z + at[id('footR')].z) / 2; if (f) { x -= (fx - x0) * k.stands * .8; z -= (fz - z0) * k.stands * .8; } x0 = fx; z0 = fz;
      // An axe rolls over with the hand round the forearm until it lies on the ground, and never goes into it.
      for (const s of ['L', 'R']) { const axe = id('axe' + s), hand = id('hand' + s); if (axe < 0 || parents[axe] !== hand) continue; const h = hulls[axe], qa = q[axe].clone(), qh = q[hand].clone(), under = () => low(h) + y - .012, turned = (a: number) => { by.setFromAxisAngle(way, a); q[axe].copy(qa).premultiply(by); q[hand].copy(qh).premultiply(by); place(); };
        way.subVectors(at[hand], at[id('fore' + s)]).normalize(); const deep = under(); if (deep < 0 || limp > 0) { let best = 0, least = Infinity; for (const m of [1, -1]) for (let a = 0; a < 2.6; a += .1) { turned(m * a); if (under() >= 0 === deep < 0 && a < least) { least = a; best = m; } }
          if (best) { let a = Math.max(0, least - .1), b = least; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; turned(best * m); if (under() >= 0 === deep < 0) b = m; else a = m; } turned(best * (deep < 0 ? b : a * limp)); } else turned(0); }
        // What is still under it goes up at the wrist.
        if (under() < -.004) { let far = h[0], d0 = Infinity; for (const p of h) { const d = v.copy(p.at).applyQuaternion(q[axe]).y; if (d < d0) { d0 = d; far = p; } } w.copy(far.at).applyQuaternion(q[axe]).add(at[axe]).sub(at[hand]); way.crossVectors(w, Y).normalize(); qa.copy(q[axe]); qh.copy(q[hand]); let a = 0, b = 1.7; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; turned(m); if (under() < 0) a = m; else b = m; } turned(b); } }
      const swap = (j: number) => mirror ? Math.max(0, id(joints[j].replace(/[LR]$/, s => s === 'L' ? 'R' : 'L'))) : j, m = mirror ? -1 : 1;
      for (let i = 0; i < n; i++) { const from = q[joints[i] === 'axeL' && parents[i] === 0 ? 0 : swap(i)], o = (f * n + i) * 4; turn[o] = Math.round(from.x * 32767); turn[o + 1] = Math.round(from.y * m * 32767); turn[o + 2] = Math.round(from.z * m * 32767); turn[o + 3] = Math.round(from.w * 32767); }
      move.push(x * m, y, z);
    }
    out[name] = { frames: FRAMES, seconds: 1, loop: false, neck: [0, 0, 0, 0, 0, 0], rise: Array(FRAMES).fill(0), move, turn };
  }
  return out;
}
