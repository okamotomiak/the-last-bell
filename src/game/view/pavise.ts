// What the crossbowman has besides his bow: the tall shield that stands on a leg of its own before him, and the windlass he winds the string back with.
// Read off the animated crossbowman, see scripts/pack-crossbow.mjs. Where the shield stops arrows is in sim/shields.ts.
import * as THREE from 'three';
import { ANIM } from '../../sim/tune.ts';
import { PAVISE } from '../../sim/shields.ts';
import { clamp } from '../../sim/math.ts';
import { joint } from './engines.ts';
import { COL, type Kit } from './shapes.ts';

type P3 = [number, number, number];
const TEAL = '#17393f', TEAL_B = '#193d43', CREAM = '#cbb98f', HIDE = '#8a6540';
/** Half the outline, from the middle of the foot up to the peak. */
const EDGE: [number, number][] = [[0, 0], [.222, 0], [.3, 1.012], [.24, 1.088], [.14, 1.158], [.06, 1.19], [.036, 1.235], [0, 1.25]];
/** How far the front stands out: a ridge down the middle. */
const out = (x: number) => .074 * (1 - Math.abs(x) / .3);
/** How wide it is at a height, to one side. */
const wide = (y: number) => { for (let i = 1; i < EDGE.length - 1; i++) { const [a, p] = EDGE[i], [b, q] = EDGE[i + 1]; if (y <= q) return a + (b - a) * (y - p) / (q - p); } return 0; };

/** Its foot at the origin, the painted side towards +z. */
export function paviseShape(k: Kit) {
  const YS = [0, .25, .5, .76, 1.012, 1.088, 1.158, 1.19, 1.235, 1.25];
  for (const s of [-1, 1]) {
    const at = (u: number, y: number, z = 0): P3 => { const x = s * u * wide(y); return [x, y, out(x) + z]; }, quad = (a: P3, b: P3, c: P3, d: P3, o: object) => { if (s > 0) k.raw([a, b, c, a, c, d], o); else k.raw([a, c, b, a, d, c], o); };
    for (let i = 0; i < YS.length - 1; i++) for (let j = 0; j < 2; j++) {
      const a = YS[i], b = YS[i + 1], u = j / 2, v = (j + 1) / 2; quad(at(u, a), at(v, a), at(v, b), at(u, b), { c: (i + j) % 2 ? TEAL_B : TEAL }); quad(at(v, a, -.03), at(u, a, -.03), at(u, b, -.03), at(v, b, -.03), { c: j ? COL.sawnB : COL.sawn, s: 'wood', ax: 1 });
    }
    // The cross, arms flared at the ends, painted over the ridge.
    const mark = (x: number, y: number): P3 => [s * x, y, out(x) + .005];
    quad(mark(0, .43), mark(.06, .43), mark(.034, .7), mark(0, .7), { c: CREAM }); quad(mark(0, .7), mark(.034, .7), mark(.034, .77), mark(0, .77), { c: CREAM }); quad(mark(0, .77), mark(.034, .77), mark(.06, .995), mark(0, .995), { c: CREAM });
    quad(mark(.034, .701), mark(.232, .661), mark(.232, .809), mark(.034, .769), { c: CREAM });
    for (let i = 0; i < EDGE.length - 1; i++) { const [x, y] = EDGE[i], [p, q] = EDGE[i + 1]; k.bar([s * x, y, out(x) - .014], [s * p, q, out(p) - .014], .02, { c: HIDE, s: 'skin' }, 6); }
    for (let i = 0; i < 6; i++) { const y = .09 + i * .17; k.box(.05, .012, .05, { c: COL.rope, s: 'rope', at: [s * wide(y), y, out(wide(y)) - .014], r: [0, 0, s * .08] }, .003); }
  }
  for (const y of [.3, .965]) k.box(.44, .03, .02, { c: COL.dark, s: 'wood', ax: 0, at: [0, y, -.012] }, .004);
  // the grip, and the leg it leans on
  k.box(.12, .03, .03, { c: COL.hide, s: 'skin', at: [0, .83, -.05] }, .008).box(.05, .05, .05, { c: COL.iron, s: 'iron', at: [0, .68, -.02] }, .006);
}
/** The leg, from its hinge down. It folds against the boards when he carries the shield. */
export const PROP = { y: .68, z: -.035, out: .29 };
export const propShape = (k: Kit) => { k.box(.032, .68, .022, { c: COL.sawn, s: 'wood', ax: 1, at: [0, -.33, 0] }, .004).box(.045, .06, .04, { c: COL.iron, s: 'iron', at: [0, -.34, 0] }, .005).box(.16, .03, .035, { c: COL.iron, s: 'iron', at: [0, -.67, 0] }, .006); };

/** Where the drum of the windlass sits on the stock, how long its cranks are, and how far out the middle of a handle is. */
export const WINDLASS = { y: -.05, z: -.275, crank: .15, handle: .195 };
export const windlassShape = (k: Kit) => { k.box(.062, .085, .11, { c: COL.iron, s: 'iron', at: [0, 0, .045] }, .006).pole(.017, .017, .27, 8, { c: COL.ironL, s: 'iron', r: [0, 0, Math.PI / 2] }).pole(.024, .024, .1, 8, { c: COL.rope, s: 'rope', r: [0, 0, Math.PI / 2] }); };
export const crankShape = (k: Kit) => { for (const s of [-1, 1]) k.box(.014, .024, WINDLASS.crank + .03, { c: COL.ironL, s: 'iron', at: [s * .14, 0, -s * WINDLASS.crank / 2] }, .003).pole(.019, .019, .11, 7, { c: COL.sawn, s: 'wood', at: [s * WINDLASS.handle, 0, -s * WINDLASS.crank], r: [0, 0, Math.PI / 2] }); };

/** Acts during which it stands before him. For the rest it is on his back. */
const STANDS = new Set<number>([ANIM.move, ANIM.strike, ANIM.shoot, ANIM.shield, /** he winds */ ANIM.wall, ANIM.cower, ANIM.sweep]);
export const stands = (code: number, speed: number) => STANDS.has(code) && speed < .6;
const A = new THREE.Matrix4(), B = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Vector3(), S = new THREE.Vector3(), q = new THREE.Quaternion(), r = new THREE.Quaternion();
/** Where it is, from standing before him (0) to hanging on his back (1). feet: him from the soles up. chest: his trunk. On the way it goes round his left side, off the ground. */
export function paviseAt(m: THREE.Matrix4, feet: THREE.Matrix4, chest: THREE.Matrix4, by: number) {
  const { stand } = PAVISE; joint(A, feet, stand[0], 0, stand[2], -stand[4]!, stand[3]); if (by <= 0) return m.copy(A);
  joint(B, chest, 0, -.56, -.21, .03, Math.PI); if (by >= 1) return m.copy(B);
  const u = clamp(by, 0, 1), e = u * u * (3 - 2 * u), side = Math.sin(Math.PI * e); A.decompose(P, q, S); B.decompose(Q, r, S); P.lerp(Q, e); P.addScaledVector(Q.setFromMatrixColumn(feet, 0), .62 * side); P.y += .12 * side;
  return m.compose(P, q.slerp(r, e), S);
}
/** With nobody behind it any more it falls on its face, over its lower edge. ticks: since then. Where the ground is gone from under it, it drops. */
export function topples(m: THREE.Matrix4, stood: THREE.Matrix4, ticks: number, floor: number) {
  const u = clamp((ticks - 6) / 26, 0, 1), s = Math.max(0, ticks - 6) / 60, drop = stood.elements[13] - floor; joint(m, stood, 0, 0, 0, (Math.PI / 2 + .02) * u * u + .05 * Math.sin(Math.PI * clamp((ticks - 32) / 14, 0, 1)) * -1);
  m.elements[13] += .05 * u - (drop > .6 ? Math.min(drop, 4.9 * s * s) : 0); return m;
}
