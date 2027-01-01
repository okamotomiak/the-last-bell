import { RAM_YOKE } from './ramPush.ts';
import type { Prop } from './crewWork.ts';
import { CRANK, spoke, spun, WINDLASS } from './windlass.ts';
import { suspension, WheelTrack } from './axles.ts';
export { WheelTrack } from './axles.ts';
import { LONG, PIVOT, SHORT, swing, swingAt, type Swing } from './trebuchet.ts';
import { SiegeBatch, type Playhead, type SiegeKind } from './siege.ts';
import { fitKit } from './field-kit.ts';
import { bastionKit, bastionPitch, bastionRampAt, bastionRoof, FORT, ladder, through } from './bastion.ts';
import { bridgePitch } from './siege.ts';
import { towerLook, TOWER_MODELS, type TowerLook } from './towers.ts';
import { isTower } from '../../sim/belfry.ts';
import { BACK, LINTEL, SILL } from '../../sim/bastion-plan.ts';
import type { RailPose } from '../../sim/railCrossing.ts';
import type { Ascent } from './ladder-grips.ts';
import { CART, limbKit, quarrelKit, volleyKit, volleyState, type Bow } from './volley.ts';
// Siege engines: a still frame plus moving parts posed from how far the arm is wound (0 at rest, 1 fully drawn).
import * as THREE from 'three';
import type { EngineType, Kind } from '../../sim/model.ts';
import { clamp, hash } from '../../sim/math.ts';
import { alive, frameAt, pose, POSE, type Index, type Recording } from '../recording.ts';
import { Batch, pen } from './batch.ts';
import { Kit, COL, cordGeo, LADDER_RUNGS } from './shapes.ts';
import { fxCloth } from './material.ts';

const kit = (f: (k: Kit) => void) => { const k = new Kit(); f(k); return k.done(); }, PI = Math.PI;
const E = new THREE.Euler(0, 0, 0, 'YXZ'), L = new THREE.Matrix4(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), Q = new THREE.Quaternion(), SC = new THREE.Vector3(), D = new THREE.Vector3();
/** out = parent × (move, then turn). Turns apply as yaw, then pitch, then roll. */
export function joint(out: THREE.Matrix4, parent: THREE.Matrix4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, k = 1) {
  if (k !== 1) { L.makeRotationFromEuler(E.set(rx, ry, rz)).scale(SC.set(k, k, k)).setPosition(x, y, z); return out.multiplyMatrices(parent, L); }
  // The same sums as those three calls in the same order, to the last bit. Most joints turn about one axis or none, and this is asked for some fifty times a person.
  const a = rx === 0 ? 1 : Math.cos(rx), b = rx === 0 ? rx : Math.sin(rx), c = ry === 0 ? 1 : Math.cos(ry), d = ry === 0 ? ry : Math.sin(ry), e = rz === 0 ? 1 : Math.cos(rz), f = rz === 0 ? rz : Math.sin(rz), ce = c * e, cf = c * f, de = d * e, df = d * f;
  const p = parent.elements, o = out.elements, p0 = p[0], p1 = p[1], p2 = p[2], p3 = p[3], p4 = p[4], p5 = p[5], p6 = p[6], p7 = p[7], p8 = p[8], p9 = p[9], p10 = p[10], p11 = p[11], p12 = p[12], p13 = p[13], p14 = p[14], p15 = p[15];
  let u = ce + df * b, v = a * f, w = cf * b - de;
  o[0] = p0 * u + p4 * v + p8 * w + p12 * 0; o[1] = p1 * u + p5 * v + p9 * w + p13 * 0; o[2] = p2 * u + p6 * v + p10 * w + p14 * 0; o[3] = p3 * u + p7 * v + p11 * w + p15 * 0;
  u = de * b - cf; v = a * e; w = df + ce * b;
  o[4] = p0 * u + p4 * v + p8 * w + p12 * 0; o[5] = p1 * u + p5 * v + p9 * w + p13 * 0; o[6] = p2 * u + p6 * v + p10 * w + p14 * 0; o[7] = p3 * u + p7 * v + p11 * w + p15 * 0;
  u = a * d; v = -b; w = a * c;
  o[8] = p0 * u + p4 * v + p8 * w + p12 * 0; o[9] = p1 * u + p5 * v + p9 * w + p13 * 0; o[10] = p2 * u + p6 * v + p10 * w + p14 * 0; o[11] = p3 * u + p7 * v + p11 * w + p15 * 0;
  o[12] = p0 * x + p4 * y + p8 * z + p12; o[13] = p1 * x + p5 * y + p9 * z + p13; o[14] = p2 * x + p6 * y + p10 * z + p14; o[15] = p3 * x + p7 * y + p11 * z + p15;
  return out;
}
/** Stamps a unit shape stretched between two world points. */
export function span(b: Batch, p: THREE.Vector3, q: THREE.Vector3, r: number) {
  D.subVectors(q, p); const n = D.length(); if (n < 1e-4) return; Q.setFromUnitVectors(UP, D.divideScalar(n)); L.compose(D.addVectors(p, q).multiplyScalar(0.5), Q, SC.set(r, n, r)); b.put(L);
}
const at = (v: THREE.Vector3, m: THREE.Matrix4, x: number, y: number, z: number) => v.set(x, y, z).applyMatrix4(m);

const RAM_BARS = [.32, -.73], BAR_HEIGHT = 1.08;
// Fasteners live on the part they join, so the covers and axle supports
// still disappear independently when an engine breaks apart.
const ferrule = (k: Kit, x: number, y: number, z: number, w: number, h: number, d: number) => {
  k.box(w, h, d, { s: 'iron', c: COL.iron, at: [x, y, z] }, .01);
  for (const side of [-1, 1]) k.pole(.023, .03, .022, 6, {
    s: 'iron', c: '#99a2a4', at: [x + side * w / 2, y, z], r: [0, 0, -side * PI / 2],
  });
};
const frames: Record<string, () => THREE.BufferGeometry> = {
  catapult: () => kit(k => {
    for (const x of [-0.6, 0.6]) for (const z of [-1.03, 0.23, 1.04]) ferrule(k, x, 0.46, z, 0.185, 0.211, .084);
    for (const x of [-0.6, 0.6]) { k.box(0.17, 0.2, 2.35, { s: 'wood', ax: 2, c: COL.sawnB, at: [x, 0.46, 0] }, 0.025); k.timber([x, 0.5, 0.18], [x, 1.5, 0.3], 0.15, { c: COL.sawn }).timber([x, 0.55, 1.05], [x, 1.35, 0.34], 0.11, { c: COL.dark }).timber([x, 0.55, -0.6], [x, 1.1, 0.16], 0.1, { c: COL.dark }).box(0.21, 0.07, 0.21, { s: 'iron', c: COL.iron, at: [x, 1.3, 0.28] }, 0.01); }
    for (const z of [-1.05, 0.62, 1.08]) k.box(1.3, 0.16, 0.16, { s: 'wood', ax: 0, c: COL.sawn, at: [0, 0.46, z] }, 0.02); k.box(1.46, 0.2, 0.2, { s: 'wood', ax: 0, c: COL.dark, at: [0, 1.5, 0.3] }, 0.03).pole(0.14, 0.14, 0.62, 9, { s: 'hide', c: COL.hide, at: [0, 1.5, 0.21], r: [0, 0, PI / 2] });
    k.pole(0.13, 0.13, 1.06, 10, { s: 'rope', c: COL.rope, at: [0, 0.56, -0.02], r: [0, 0, PI / 2] }); for (const x of [-0.71, 0.71]) k.pole(0.17, 0.17, 0.07, 10, { s: 'iron', c: COL.iron, at: [x, 0.56, -0.02], r: [0, 0, PI / 2] }).box(0.05, 0.42, 0.06, { s: 'iron', c: COL.ironL, at: [x * 1.06, 0.56, -0.02], r: [0.5, 0, 0] }, 0.01);
    k.pole(0.06, 0.06, 1.34, 7, { s: 'wood', c: COL.dark, at: [0, 0.62, -1.02], r: [0, 0, PI / 2] }); for (const x of [-0.78, 0.78]) for (const a of [0, 1.57]) k.box(0.03, 0.5, 0.045, { s: 'wood', c: COL.cutWood, at: [x, 0.62, -1.02], r: [a + 0.4, 0, 0] }, 0.006);
  }),
  trebuchet: () => kit(k => {
    for (const x of [-0.95, 0.95]) for (const z of [-1.54, -0.5, 0.7, 1.55]) ferrule(k, x, 0.14, z, 0.24, 0.242, .084);
    for (const x of [-0.95, 0.95]) { k.box(0.22, 0.22, 3.6, { s: 'wood', ax: 2, c: COL.sawnB, at: [x, 0.14, 0] }, 0.03); for (const z of [-1.55, 1.55]) k.timber([x, 0.2, z], [x * 0.72, 3.02, 0], 0.19, { c: COL.sawn }); k.timber([x * 0.9, 0.95, -1.12], [x * 0.9, 0.95, 1.12], 0.12, { c: COL.dark }).timber([x * 0.8, 1.95, -0.6], [x * 0.8, 1.95, 0.6], 0.11, { c: COL.dark }).timber([x * 1.5, 0.18, 0], [x * 0.8, 2.1, 0], 0.13, { c: COL.dark }).box(0.28, 0.34, 0.4, { s: 'iron', c: COL.iron, at: [x * 0.72, 3.02, 0] }, 0.03); k.box(0.62, 0.16, 0.2, { s: 'wood', ax: 0, c: COL.sawnB, at: [x * 1.25, 0.11, 0] }, 0.02); }
    for (const z of [-1.7, -0.5, 0.7, 1.7]) k.box(2.1, 0.18, 0.18, { s: 'wood', ax: 0, c: COL.dark, at: [0, 0.14, z] }, 0.025); for (let i = 0; i < 4; i++) k.box(0.15, 0.05, 2.5, { s: 'wood', ax: 2, c: i % 2 ? COL.sawn : COL.cutWood, at: [(i - 1.5) * 0.16, 0.26, -0.45] }, 0.01);
    k.pole(0.09, 0.09, 1.8, 9, { s: 'iron', c: COL.ironL, at: [0, 3.02, 0], r: [0, 0, PI / 2] }).pole(0.1, 0.1, 1.7, 8, { s: 'wood', c: COL.sawn, at: [0, 0.55, -1.5], r: [0, 0, PI / 2] }).pole(0.15, 0.15, 0.5, 9, { s: 'rope', c: COL.rope, at: [0, 0.55, -1.5], r: [0, 0, PI / 2] }); for (const x of [-0.85, 0.85]) { k.timber([x, 0.2, -1.5], [x, 0.62, -1.5], 0.12, { c: COL.dark }); for (let i = 0; i < 3; i++) k.box(0.035, 0.95, 0.05, { s: 'wood', c: COL.cutWood, at: [x * 1.14, 0.55, -1.5], r: [(i * PI) / 3 + 0.2, 0, 0] }, 0.006); }
  }),
  /** the ballista's legs, which stay put while the bow turns */
  stand: () => kit(k => {
    for (const s of [-1, 1]) { k.timber([s * 0.42, 0, 0.5], [s * 0.08, 0.72, 0.1], 0.11, { c: COL.sawnB }).timber([s * 0.42, 0, -0.55], [s * 0.08, 0.72, -0.05], 0.11, { c: COL.sawnB }).timber([s * 0.36, 0.15, 0.42], [s * 0.36, 0.15, -0.46], 0.08, { c: COL.dark }); }
  }),
  ballista: () => kit(k => {
    for (const x of [0]) for (const z of [-0.65, -0.31, 0.71]) ferrule(k, x, 0.83, z, 0.26, 0.18, .084);
    k.box(0.24, 0.17, 1.75, { s: 'wood', ax: 2, c: COL.sawn, at: [0, 0.83, -0.03] }, 0.025).box(0.09, 0.05, 1.7, { s: 'iron', c: COL.iron, at: [0, 0.935, -0.03] }, 0.008); for (const y of [0.64, 1.2]) k.box(1.0, 0.09, 0.22, { s: 'wood', ax: 0, c: COL.dark, at: [0, y, 0.45] }, 0.02);
    for (const x of [-0.45, -0.17, 0.17, 0.45]) k.box(0.06, 0.6, 0.2, { s: 'wood', c: '#ffffff', tint: true, at: [x, 0.92, 0.45] }, 0.012); for (const x of [-0.31, 0.31]) { k.pole(0.085, 0.085, 0.6, 9, { s: 'rope', c: COL.rope, at: [x, 0.92, 0.45] }); for (const y of [0.6, 1.25]) k.pole(0.11, 0.11, 0.05, 9, { s: 'iron', c: COL.ironL, at: [x, y, 0.45] }); }
    k.pole(0.05, 0.05, 0.4, 7, { s: 'wood', c: COL.dark, at: [0, 0.83, -0.8], r: [0, 0, PI / 2] });
  }),
  mangonel: () => kit(k => {
    for (const x of [-0.46, 0.46]) for (const z of [-0.71, 0.12, 0.7]) ferrule(k, x, 0.1, z, 0.166, 0.184, .084);
    for (const x of [-0.46, 0.46]) k.box(0.15, 0.17, 1.6, { s: 'wood', ax: 2, c: COL.sawnB, at: [x, 0.1, 0] }, 0.02).timber([x, 0.15, 0.1], [x, 1.08, 0.22], 0.13, { c: COL.sawn }).timber([x, 0.15, 0.72], [x, 0.95, 0.26], 0.09, { c: COL.dark }).box(0.17, 0.06, 0.18, { s: 'bronze', c: COL.ochre, at: [x, 0.92, 0.2] }, 0.01);
    for (const z of [-0.72, 0.72]) k.box(1.06, 0.14, 0.14, { s: 'wood', ax: 0, c: COL.dark, at: [0, 0.1, z] }, 0.02); k.box(1.1, 0.16, 0.16, { s: 'wood', ax: 0, c: COL.dark, at: [0, 1.08, 0.22] }, 0.02).pole(0.11, 0.11, 0.46, 8, { c: COL.chalk, at: [0, 1.08, 0.15], r: [0, 0, PI / 2] }).pole(0.1, 0.1, 0.84, 9, { s: 'rope', c: COL.rope, at: [0, 0.28, -0.05], r: [0, 0, PI / 2] });
    for (const x of [-1, 1]) k.box(0.05, 0.5, 0.62, { c: '#ffffff', tint: true, at: [x * 0.555, 0.5, 0.42] }, 0.02).box(0.06, 0.3, 0.09, { c: COL.chalk, at: [x * 0.56, 0.5, 0.42] }, 0.01).box(0.06, 0.09, 0.32, { c: COL.chalk, at: [x * 0.56, 0.55, 0.42] }, 0.01);
  }),
  volley: () => kit(volleyKit),
  ram: () => kit(k => {
    for (const x of [-0.58, 0.58]) for (const z of [-1.445, 0, 1.453]) ferrule(k, x, 0.45, z, 0.168, 0.2, .084);
    for (const side of [-1, 1]) for (const z of RAM_BARS) {
      k.timber([side * .58, BAR_HEIGHT, z], [side * 1.44, BAR_HEIGHT, z], .07, { c: COL.sawn });
      k.timber([side * .58, .49, z], [side * .58, BAR_HEIGHT, z], .085, { c: COL.sawnB });
    }
    for (const x of [-0.58, 0.58]) { k.box(0.15, 0.18, 3.35, { s: 'wood', ax: 2, c: COL.sawnB, at: [x, 0.45, 0] }, 0.02); for (const z of [-1.45, 0, 1.45]) k.timber([x, 0.5, z], [x, 1.3, z], 0.12, { c: COL.sawn }).timber([x * 1.12, 1.26, z], [0, 1.94, z], 0.11, { c: COL.dark }); }
    for (const z of [-1.55, 1.55]) k.box(1.3, 0.13, 0.13, { s: 'wood', ax: 0, c: COL.dark, at: [0, 0.45, z] }, 0.02); k.box(0.12, 0.12, 3.5, { s: 'wood', ax: 2, c: COL.dark, at: [0, 1.95, 0] }, 0.02);
    for (const z of [-1.76, 1.76]) k.timber([-0.72, 1.16, z], [0, 1.9, z], 0.07, { c: COL.emberD, s: 'wood' }).timber([0.72, 1.16, z], [0, 1.9, z], 0.07, { c: COL.emberD, s: 'wood' });
  }),
  ramRoof: () => kit(k => {
    for (const side of [-1, 1]) {
      for (const z of [-1.674, -.85, 0, .85, 1.674]) {
        k.box(1.06, .034, .065, { c: COL.dark, s: 'hide', at: [side * .453, 1.718, z], r: [0, 0, -side * .66] }, .007);
        for (const d of [.115, .452, .81]) {
          k.ball(.022, { c: COL.ironL, s: 'iron', at: [side * d, 2.089 - d * .777, z] }, 0);
        }
      }
      k.box(.068, .086, 3.57, { c: COL.dark, s: 'wood', ax: 2, at: [side * .872, 1.338, 0] }, .016);
    }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) k.box(0.52, 0.045, 0.92, { s: 'hide', c: [COL.hide, COL.hideB, '#6b4a30', '#866244'][(i + j * 3 + (s > 0 ? 1 : 0)) % 4], at: [s * (0.24 + j * 0.42), 1.83 - j * 0.33 + (i % 2) * 0.012, (i - 1.5) * 0.86], r: [0, (hash(i, j + s) - 0.5) * 0.07, -s * 0.66] }, 0.018);
  }),
  ramWheels: () => kit(k => k.wheel(.36, .12)),
  catapultWheels: () => kit(k => k.wheel(.37, .12)),
  tower: () => kit(k => {
    for (const side of [-1, 1]) for (const y of [.62, 2.1, 3.55]) {
      for (const z of [-1.08, 1.08]) ferrule(k, 1.04 * side, y, z, .122, .185, .19);
    }
    k.timber([-1, BAR_HEIGHT, -1.13], [1, BAR_HEIGHT, -1.13], .075, { c: COL.sawn });
    const W = 1.0, Z = 1.1; for (const x of [-W, W]) for (const z of [-Z, Z]) k.timber([x, 0.35, z], [x * 0.96, 3.5, z * 0.96], 0.17, { c: COL.sawnB });
    for (const y of [0.62, 2.1, 3.55]) { k.box(2.1, 0.1, 2.3, { s: 'wood', ax: 0, c: COL.sawn, at: [0, y, 0] }, 0.02); for (const x of [-1.04, 1.04]) k.box(0.1, 0.16, 2.4, { s: 'wood', ax: 2, c: COL.dark, at: [x, y, 0] }, 0.015); for (const z of [-1.14, 1.14]) k.box(2.2, 0.16, 0.1, { s: 'wood', ax: 0, c: COL.dark, at: [0, y, z] }, 0.015); }
    for (const x of [-1.06, 1.06]) for (const [a, b] of [[0.7, 2.0], [2.2, 3.45]]) { const s = Math.sign(x); for (let i = 0; i < 5; i++) if (i !== 2) k.box(0.05, b - a, 0.42, { s: 'wood', c: [COL.sawn, COL.sawnB, '#8a6138'][i % 3], at: [x, (a + b) / 2, (i - 2) * 0.45] }, 0.01); k.timber([x + s * 0.04, a + 0.1, -1], [x + s * 0.04, b - 0.1, 1], 0.09, { c: COL.dark }); }
    for (const x of [-0.26, 0.26]) k.pole(0.035, 0.035, 5.1, 5, { s: 'wood', c: COL.cutWood, at: [x, 2.9, -1.28], r: [0.04, 0, 0] }); for (let i = 0; i < 12; i++) k.box(0.52, 0.045, 0.045, { s: 'wood', ax: 0, c: COL.cutWood, at: [0, 0.6 + i * 0.36, -1.37 + i * 0.015] }, 0.006);
  }),
  towerTop: () => kit(k => {
    for (const x of [-1, 1]) for (const z of [-1.1, 1.1]) k.timber([x * 0.96, 3.5, z * 0.96], [x * 0.94, 5.0, z * 0.94], 0.17, { c: COL.sawnB });
    for (const x of [-1.04, 1.04]) for (let i = 0; i < 4; i++) k.box(0.07, i % 2 ? 0.72 : 1.0, 0.56, { s: 'wood', c: i % 2 ? COL.sawnB : COL.sawn, at: [x, 3.95 + (i % 2 ? 0 : 0.14), (i - 1.5) * 0.58] }, 0.012);
    for (const x of [-0.94, 0.94]) k.pole(0.03, 0.03, 1.3, 5, { s: 'wood', c: COL.dark, at: [x, 5.5, -1.02] });
  }),
  towerFront: () => kit(k => {
    for (const x of [-1.025, -.36, .36, 1.025]) {
      k.box(.055, 3.045, .022, { c: COL.dark, s: 'hide', at: [x, 2.05, 1.262] }, .008);
      for (let i = 0; i < 9; i++) k.ball(.025, { c: COL.ironL, s: 'iron', at: [x, .62 + .358 * i, 1.28] }, 0);
    }
    for (let r = 0; r < 4; r++) for (let i = 0; i < 3; i++) k.box(0.78, 0.86, 0.05, { s: 'hide', c: [COL.hide, COL.hideB, '#6b4a30'][(i + r * 2) % 3], at: [(i - 1) * 0.72, 0.95 + r * 0.72, 1.2 + (r + i) % 2 * 0.02], r: [-0.05, 0, (hash(i, r) - 0.5) * 0.1] }, 0.02);
  }),
  bastion: () => kit(bastionKit), bastionTop: () => kit(bastionRoof),
  towerWheels: () => kit(k => k.wheel(.4, .15)),
};
const parts = {
  arm: () => kit(k => { k.box(0.15, 1.75, 0.17, { s: 'wood', c: COL.sawn, at: [0, 0.82, 0] }, 0.03); for (const y of [0.5, 1.1]) k.box(0.18, 0.1, 0.2, { s: 'rope', c: COL.rope, at: [0, y, 0] }, 0.01); k.geo(new THREE.SphereGeometry(0.27, 9, 5, 0, PI * 2, PI * 0.45, PI * 0.55), { s: 'wood', c: COL.dark, at: [0, 1.84, 0.06], r: [PI / 2, 0, 0] }).geo(new THREE.TorusGeometry(0.265, 0.035, 5, 11), { s: 'iron', c: COL.iron, at: [0, 1.84, 0.08] }); }),
  tArm: () => kit(k => { k.timber([0, -1.15, 0], [0, 1.1, 0], 0.26, { c: COL.sawn }).timber([0, 1.0, 0], [0, 3.35, 0], 0.17, { c: COL.sawn }); for (const y of [-0.7, -0.25, 0.35, 0.95, 1.6, 2.4]) k.box(y > 1 ? 0.2 : 0.3, 0.1, y > 1 ? 0.2 : 0.3, { s: y > 0.5 ? 'rope' : 'iron', c: y > 0.5 ? COL.rope : COL.iron, at: [0, y, 0] }, 0.012); k.box(0.05, 0.2, 0.05, { s: 'iron', c: COL.ironL, at: [0, 3.42, 0] }, 0.01); }),
  weight: () => kit(k => { for (const x of [-0.5, 0.5]) k.box(0.07, 0.62, 0.1, { s: 'iron', c: COL.iron, at: [x * 0.5, -0.28, 0] }, 0.01); k.box(1.05, 0.85, 0.9, { s: 'wood', ax: 0, c: COL.dark, at: [0, -0.95, 0] }, 0.03); for (const y of [-0.65, -1.22]) k.box(1.1, 0.1, 0.95, { s: 'iron', c: COL.iron, at: [0, y, 0] }, 0.012); for (let i = 0; i < 7; i++) k.ball(0.17, { s: 'stone', c: COL.boulder, at: [(hash(i, 1) - 0.5) * 0.75, -0.52, (hash(i, 2) - 0.5) * 0.6] }, 0, 0.2, i); }),
  pouch: () => kit(k => k.geo(new THREE.SphereGeometry(0.34, 8, 4, 0, PI * 2, PI * 0.5, PI * 0.4), { s: 'hide', c: COL.hide })),
  limb: () => kit(k => k.box(0.62, 0.075, 0.075, { s: 'wood', ax: 0, c: COL.cutWood, at: [0.29, 0, 0] }, 0.015).box(0.06, 0.11, 0.1, { s: 'iron', c: COL.iron, at: [0.58, 0, 0] }, 0.01)),
  prod: () => kit(limbKit), quarrel: () => kit(quarrelKit),
  ramLog: () => kit(k => { k.pole(0.2, 0.22, 3.5, 10, { s: 'wood', ax: 2, c: COL.bark, r: [PI / 2, 0, 0] }); for (const z of [-1.1, 0.2, 1.2]) k.pole(0.235, 0.235, 0.1, 10, { s: 'iron', c: COL.iron, at: [0, 0, z], r: [PI / 2, 0, 0] }); k.pole(0.2, 0.28, 0.34, 8, { s: 'iron', c: COL.ironL, at: [0, 0, 1.83], r: [PI / 2, 0, 0] }).geo(new THREE.ConeGeometry(0.2, 0.2, 8), { s: 'iron', c: COL.iron, at: [0, 0, 2.08], r: [PI / 2, 0, 0] }); for (const s of [-1, 1]) k.geo(new THREE.TorusGeometry(0.13, 0.035, 5, 8, PI * 1.2), { s: 'iron', c: COL.ironL, at: [s * 0.2, 0.06, 1.8], r: [0, PI / 2, 0] }); }),
  ramp: () => kit(k => { for (let i = 0; i < 6; i++) k.box(0.31, 2.05, 0.07, { s: 'wood', c: i % 2 ? COL.sawn : COL.cutWood, at: [(i - 2.5) * 0.32, 1.02, 0] }, 0.012); for (const y of [0.25, 1.0, 1.75]) k.box(1.92, 0.11, 0.07, { s: 'wood', ax: 0, c: COL.dark, at: [0, y, -0.06] }, 0.012); for (const x of [-0.7, 0, 0.7]) k.geo(new THREE.ConeGeometry(0.06, 0.26, 4), { s: 'iron', c: COL.ironL, at: [x, 2.14, 0] }); k.box(0.62, 0.62, 0.02, { c: COL.ember, at: [0, 1.28, 0.05], r: [0, 0, 0.785] }, 0.005).box(0.3, 0.3, 0.02, { c: COL.soot, at: [0, 1.28, 0.065], r: [0, 0, 0.785] }, 0.005); }),
  tray: () => kit(k => { k.box(0.8, 0.07, 0.8, { s: 'wood', ax: 0, c: COL.sawnB, at: [0, 0.035, 0] }, 0.012); for (const s of [-1, 1]) k.box(0.07, 0.13, 0.8, { s: 'wood', ax: 2, c: COL.dark, at: [s * 0.37, 0.1, 0] }, 0.012).box(0.8, 0.13, 0.07, { s: 'wood', ax: 0, c: COL.dark, at: [0, 0.1, s * 0.37] }, 0.012); }),
  rock: () => kit(k => k.ball(1, { s: 'stone', c: '#ffffff', tint: true }, 1, 0.3, 9)),
  flag: () => kit(k => k.cloth(0.62, 0.36, { c: '#ffffff', tint: true }, 'point')),
};
type Part = keyof typeof parts;
export const ROCKS: [number, number, number, number][] = [[-0.2, 0.2, -0.2, 0.17], [0.19, 0.2, -0.17, 0.18], [-0.17, 0.2, 0.2, 0.18], [0.2, 0.19, 0.2, 0.16], [0, 0.22, 0.02, 0.17], [-0.09, 0.44, -0.07, 0.16], [0.11, 0.44, 0.07, 0.16], [0.01, 0.61, 0, 0.13]];
const ember = new THREE.Color(COL.ember), verd = new THREE.Color(COL.verd), stone = new THREE.Color(COL.boulder), rope = new THREE.Color(COL.rope), white = new THREE.Color('#fff'), grey = new THREE.Color('#8d8a82');

const sample = new Float32Array(POSE);

// Find the handle in the same recorded pose as the cart. The two crew
// slots along each side of a ram are separated by just over a metre.
export class CrewGrips {
  private center = new THREE.Vector3();
  private rotation = new THREE.Quaternion();
  private point = new THREE.Vector3();
  private bar = new THREE.Matrix4();
  at(r: Recording, idx: Index, worker: Float32Array, tick: number) {
    const fi = frameAt(r, tick);
    for (const cart of idx.carts) {
      if (cart.type === 'bastion' || !alive(cart, tick) || !pose(r, cart.slot, tick, fi, sample)) continue; // a giant leans on that one, see giant() in reinforcePoses.ts
      this.center.fromArray(sample);
      this.rotation.fromArray(sample, 3).invert();
      const q = this.point.fromArray(worker).sub(this.center).applyQuaternion(this.rotation);
      const look = cart.type === 'tower' ? towerLook('tower', cart.storeys) : undefined, height = BAR_HEIGHT - cart.dims[1] / 2;
      if (Math.abs(q.y - height) > .58) continue;
      if (cart.type === 'ram') {
        if (Math.abs(Math.abs(q.x) - 1.12) > .28) continue;
        const z = RAM_BARS[q.z < -.63 ? 1 : 0];
        if (z - q.z < .16 || z - q.z > .83) continue;
        q.set(Math.sign(q.x) * clamp(Math.abs(q.x), .95, 1.24), height, z);
      } else {
        const [, z, wide] = look!.bar; if (Math.abs(q.x) > wide - .17 || q.z > z - .17 || q.z < z - .91) continue;
        q.set(q.x, height, z);
      }
      if (sample[10] & 4) {
        q.y += cart.dims[1] / 2;
        q.applyMatrix4(suspension(look, r, cart.slot, tick));
        q.y -= cart.dims[1] / 2;
      }
      this.rotation.invert();
      q.applyQuaternion(this.rotation).add(this.center);
      return this.bar.makeRotationFromQuaternion(this.rotation).setPosition(q);
    }
  }
}

const identity=new THREE.Matrix4();
export class EngineArt {
  private packs = {
    catapult:new SiegeBatch('catapult'),trebuchet:new SiegeBatch('trebuchet'),
    ram:new SiegeBatch('ram'),volley:new SiegeBatch('volley'),
  };
  /** One for each height a siege tower comes in. Its model is fetched when the first one is seen. */
  private towers = new Map(TOWER_MODELS.map(([type, n]) => { const b = new SiegeBatch(type, n); return [b.look!.model, b]; }));
  private packOf(type:string,storeys?:number):SiegeBatch|undefined { return isTower(type)?this.towers.get(towerLook(type,storeys).model):this.packs[type as keyof typeof this.packs]; }
  private links = new Batch(kit(k=>k.geo(new THREE.TorusGeometry(.034,.008,4,8),{s:'iron',c:COL.iron})),{cap:96});
  private fittings = new Batch(kit(k=>k.pole(1,1,1,8,{s:'wood',c:COL.dark})),{cap:64});
  private from=new THREE.Vector3(); private to=new THREE.Vector3(); private bend=new THREE.Vector3();
  private curved(a:THREE.Vector3,b:THREE.Vector3,sag:number,r=.016){
    const {from,to,bend}=this;
    from.copy(a);to.copy(b);bend.copy(a);
    for(let i=1;i<=5;i++){
      const t=i/5;
      C.lerpVectors(from,to,t); C.y-=4*t*(1-t)*sag;
      this.line(bend,C,r);bend.copy(C);
    }
  }
  private chain(a:THREE.Vector3,b:THREE.Vector3,k=1) {
    const {from,to}=this;
    from.copy(a); to.copy(b);
    const length=a.distanceTo(b), count=Math.max(1,Math.round(length/.053/k));
    Q.setFromUnitVectors(UP,D.subVectors(to,from).normalize());
    for(let i=0;i<count;i++){
      const t=(i+.5)/count;
      this.m.compose(C.lerpVectors(from,to,t),Q,SC.set(.74*k,length/count/.053,k));
      if(i%2)this.m.multiply(L.makeRotationY(PI/2));
      this.links.put(this.m);
    }
  }
  /** The inserted segmented arm is the visual replacement for this one
   * loose timber. Keep the original physics body and selection overlay. */
  replacesArm(type:string|undefined) {
    return (type==='catapult'||type==='trebuchet')&&this.packs[type].ready();
  }
  view?:THREE.Vector3;
  /** The two that hold the ramp of a siege tower. */
  private chains(base:THREE.Matrix4,ramp:THREE.Matrix4,{post,eye,type}:TowerLook){
    const near=this.near(base), k=type==='bastion'?1.9:1.2;
    for(const s of [-1,1]){
      at(A,base,s*post[0],post[1],post[2]);at(B,ramp,s*eye[0],eye[1],eye[2]);
      if(near)this.chain(A,B,k);else this.line(A,B,.016*k);
    }
  }
  private near(m:THREE.Matrix4) {
    return !this.view || this.view.distanceToSquared(this.bend.setFromMatrixPosition(m))<28*28;
  }
  /** The engine being drawn throws burning debris: a ball of pitch lies in the pouch. */
  private tarred = false;
  private sling(tip:THREE.Matrix4,base:THREE.Matrix4,sw:Swing,fall?:number){
    const {p,m,n}=this, loose=fall!==undefined, drop=loose?Math.min(1,fall/42):0, floor=loose?0:base.elements[13];
    joint(n,base,0,0,0);
    /** A point of the sling: ahead of the tip and up from it, and never in the ground. */
    const spot=(v:THREE.Vector3,o:[number,number],low:number)=>{
      const far=Math.hypot(...o)||1; at(A,tip,0,LONG,0); v.set(0,o[1],o[0]).transformDirection(n).multiplyScalar(far).add(A);
      if(loose){v.y-=drop*drop*2;v.x+=drop*.43;v.z+=drop*.63;}
      v.y=Math.max(floor+low,v.y); return v;
    };
    spot(D,sw.pouch,sw.loaded?.42:.08);
    n.setPosition(D.x,D.y+.10,D.z);
    pen.tint(white);p.pouch.put(n);
    if(sw.loaded){const {scorch,fire}=pen;pen.tint(stone);if(this.tarred){pen.scorch=1;pen.fire=.8;}p.rock.put(joint(m,n,0,-.1,0,0,0,0,.33));pen.scorch=scorch;pen.fire=fire;}
    // One rope is fast to the tip. The other slips off it at the throw and whips round behind the pouch.
    const whole=2.66, slack=(a:THREE.Vector3,b:THREE.Vector3)=>Math.min(Math.max(0,Math.min(a.y,b.y)-floor-.04),Math.sqrt(Math.max(0,whole**2-a.distanceToSquared(b)))*(sw.loaded?.08:.3));
    this.curved(A,D,slack(A,D)); spot(B,sw.end,.05); this.curved(D,B,slack(D,B));
  }
  // Read back the same rigid palette for flexible details. Rig coordinates
  // are metres above the chassis, in the recorded direction of travel.
  private mechanism(pack:SiegeBatch,base:THREE.Matrix4,w:number,lost:number,travel:WheelTrack|undefined,
    stop:number,landing:number|undefined,loaded:boolean|undefined,head?:Playhead,dead=false){
    const type=pack.type, ram=type==='ram',cat=type==='catapult';
    if(pack.look){
      const rig=pack.draw(base,w,lost,travel,stop,landing,head,dead);
      if(!dead&&!(lost&1))this.chains(base,rig.get('bridge')!,pack.look);
      return;
    }
    if(type==='volley'){this.volley(pack,base,w,lost,travel,head,dead);return;}
    const rig=pack.draw(base,w,lost,travel,stop,landing,head,dead);
    if(type==='trebuchet'&&(dead||lost&1)&&head){
      const e=head.idx.engineDamage.get(head.body.id)?.findLast(e=>e.tick<=head.tick&&e.type==='part')
        ??head.idx.engineDamage.get(head.body.id)?.find(e=>e.type==='wrecked');
      if(e)this.sling(rig.get('tip')!,identity,swing(0),head.tick-e.tick);
    }
    if(dead)return;
    const timber=(x:number,y:number,z:number,X:number,Y:number,Z:number,r=.052)=>{
      span(this.fittings,at(A,base,x,y,z),at(B,base,X,Y,Z),r);
    };
    if(ram||cat){
      const spread=ram?.708:.762, offset=ram?1.2:.85, h=ram?.36:.37;
      for(const z of [-offset,offset])timber(-spread,h,z,spread,h,z,.079);
    }
    if(cat){
      timber(-.66,.56,-.02,.66,.56,-.02,.11);
      this.windlass(base,'catapult',w);
      for(const x of [-.32,.32])timber(x,.32,-.98,x,.591,-1.223);
      if(lost&1)return;
      const arm=rig.get('arm')!;
      if(loaded??w>.88){ /* once it is down, see 'load' in folkCues.ts */ pen.tint(stone);this.p.rock.put(joint(this.n,arm,0,1.84,.16,0,0,0,.24)); }
      if(w>.03)this.curved(at(A,arm,0,1.45,-.053),at(B,base,0,.591,-1.223),.018+.14*(1-w));
    } else if(type==='trebuchet'){
      timber(-.82,3.02,0,.82,3.02,0,.105);
      this.windlass(base,'trebuchet',head?-swingAt(head.r,head.idx,head.body.id,head.tick,w).drum:-swing(w).drum);
      for(const x of [-.67,.67])timber(x,.15,-1.36,x,.64,-1.36,.07);
      if(lost&1)return;
      const arm=rig.get('tip')!,chest=rig.get('box2')!;
      for(const side of [-.29,.29]){
        this.line(at(A,arm,0,-1.02,0),at(B,chest,side,-.63,0),.037);
      }
      const sw=head?swingAt(head.r,head.idx,head.body.id,head.tick,w):swing(w);
      this.sling(arm,base,sw);
      if(sw.held)this.curved(at(A,arm,0,2.55,0),at(B,base,0,.64,-1.36),.09*(1-w));
    } else if(ram){
      for(const x of [-1,1])for(const z of RAM_BARS){
        timber(x*.58,.49,z,x*.58,BAR_HEIGHT,z);
        timber(x*.58,BAR_HEIGHT,z,x*1.44,BAR_HEIGHT,z,.04);
      }
      timber(0,1.88,-1.57,0,1.88,1.57,.082);
      for(const z of [-1.1,1.2])for(const x of [-.16,.16]){
        at(A,base,x*.3,1.88,z);
        if(lost&2)at(B,base,x*.3,1.61,z);
        else at(B,rig.get('log')!,x*1.2,.08,z);
        if(this.near(base)) this.chain(A,B);
        else this.line(A,B,.021);
      }
    }
  }
  /** The ten bows, their strings and bolts, drawn over the cart one by one: each has a moment of its own to go off. */
  private bows:Bow[]=[]; private seat=new THREE.Matrix4();
  private volley(pack:SiegeBatch|undefined,base:THREE.Matrix4,w:number,lost:number,travel:{distance:number;yaw:number}|undefined,head?:Playhead,dead=false){
    const {m,seat}=this, lever=volleyState(w,head,this.bows), tilt=head?.idx.tilt(head.body.id,head.tick)??0, lift=.08*Math.abs(Math.sin(tilt));
    pack?.draw(base,Math.min(1,w/CART.wound),lost,travel,lever,tilt,head,dead);
    if(dead||lost&1)return;
    this.bows.forEach((b,k)=>{
      const long=k%5%2===0, [prod,nut,wide]=long?CART.long:CART.short, a=CART.bend[0]+(CART.bend[1]-CART.bend[0])*b.draw;
      joint(seat,base,CART.x[k%5],CART.seat[k<5?0:1]+lift,CART.z,-tilt);
      pen.tint(white);
      for(const s of [-1,1]){
        joint(m,seat,s*.03,.026,prod,0,s>0?a:PI-a,0); m.scale(SC.set(wide,1,1)); this.p.prod.put(m);
        at(s>0?A:B,m,CART.tip[0],0,s*CART.tip[1]);
      }
      at(C,seat,0,.058,prod+CART.string[0]+(CART.string[1]-CART.string[0])*b.draw);
      this.line(A,C,.0042);this.line(B,C,.0042);
      if(b.hook>0){at(A,seat,0,.062,-.46);this.line(A,C,.0042);}
      if(b.loaded){joint(m,seat,0,.064,nut+.005+.12*(1-b.loaded)); this.p.quarrel.put(m);}
    });
  }
  /** The axle of a windlass and four handspikes at either end of it. `w`: how far the arm is drawn, or how far round it is. */
  private windlass(base:THREE.Matrix4,type:'catapult'|'trebuchet',w:number){
    const W=WINDLASS[type],turned=type==='catapult'?spun(type,w):w,far=W.x+.05;
    span(this.fittings,at(A,base,-far,W.y,W.z),at(B,base,far,W.y,W.z),.055);
    for(const s of [-1,1])for(let i=0;i<2;i++){
      const a=spoke(turned)+i*PI/2,y=Math.sin(a)*W.R,z=Math.cos(a)*W.R,x=s*W.x;
      span(this.fittings,at(A,base,x,W.y-y,W.z-z),at(B,base,x,W.y+y,W.z+z),.026);
    }
  }
  /** What the hands at an engine hold: ropes, poles, and the stone or bolt on its way in. */
  props(list:readonly Prop[],n:number){
    for(let i=0;i<n;i++){
      const q=list[i];
      if(q.kind==='rope')this.curved(q.a,q.b,q.k,.013);
      else if(q.kind==='pole')span(this.fittings,q.a,q.b,q.k);
      else if(q.kind==='stone'){pen.tint(stone);this.p.rock.put(this.m.makeScale(q.k,q.k,q.k).setPosition(q.a));}
      else if(q.k===1&&this.bolt){pen.tint(white);Q.setFromUnitVectors(UP,q.b);this.bolt.put(this.m.compose(q.a,Q,SC.set(.05,1.3,.05)));}
      else{pen.tint(white);Q.setFromUnitVectors(D.set(0,0,1),q.b);this.p.quarrel.put(this.m.compose(q.a,Q,SC.set(1,1,1)));}
    }
  }
  wreck(head:Playhead){
    const {body:b}=head,pack=this.packOf(b.type!,b.storeys);
    if(!pack?.ready())return;
    pen.reset();pen.wear=.65;pen.scorch=head.idx.scorch(b.id,head.tick);
    this.mechanism(pack,identity,0,7,undefined,b.type==='bastion'?0:.28,
      pack.look?landingAt(head.idx,b.id,0,head.tick,b):undefined,false,head,true);
  }

  bolt?: Batch;
  private fittedWeight = false;
  group = new THREE.Group(); private f: Record<string, Batch> = {}; private p = {} as Record<Part, Batch>; cord = new Batch(cordGeo(), { cap: 128 });
  constructor() {
    for (const k in frames) this.f[k] = new Batch(frames[k](), { cap: 6 }); for (const k in parts) this.p[k as Part] = new Batch(parts[k as Part](), { cap: 16, mat: k === 'flag' || k === 'pouch' ? fxCloth : undefined }); for (const b of [...Object.values(this.f), ...Object.values(this.p), this.fittings, this.links, this.cord]) b.bounded = true; this.group.add(...this.all.map(b => b.mesh));
  }
  installKit(kit: import('./retinue.ts').Retinue) {
    fitKit(kit, 'engine', this.f);
    fitKit(kit, 'part', this.p);
    this.fittedWeight = kit.has('part_weight');
  }
  /** The older wheels and ram of public/retinue.glb, which the yard no longer fetches: the kit has finer ones. */
  install(models: import('./retinue.ts').Retinue) {
    for (const name of ['ramWheels', 'towerWheels', 'catapultWheels']) {
      const model = models.get(name);
      if (model) this.f[name].install(model);
    }
    const log = models.get('ramLog');
    if (log) this.p.ramLog.install(log);
  }
  /** Whatever has its model in the kit. */
  get kitted() { return [...Object.values(this.f), ...Object.values(this.p)]; }
  get all() { return [...Object.values(this.f), ...Object.values(this.p), ...Object.values(this.packs), ...this.towers.values(), this.fittings, this.links, this.cord]; }
  private m = new THREE.Matrix4(); private n = new THREE.Matrix4();
  private line(a: THREE.Vector3, b: THREE.Vector3, r: number) { pen.tint(rope); span(this.cord, a, b, r); }
  /** base sits on the ground with +z forward. Returns false for kinds that are not engines. */
  draw(type: EngineType | Kind, home: boolean, base: THREE.Matrix4, w: number, time: number, windYaw: number, turn = 0, lost = 0, available?: number, travel?: WheelTrack, ramStop = .28, loaded?: boolean, landing?: number, head?: Playhead, storeys = head?.body.storeys): boolean {
    this.tarred = !!head?.body.hot; const { m, n, p, f } = this, team = home ? verd : ember; pen.tint(team); w = clamp(w, 0, 1); if (type === 'ballista') this.f.stand.put(base); if (turn) joint(base, base, 0, 0, 0, 0, turn);
    if (type === 'ballista' && head) { const up = head.idx.tilt(head.body.id, head.tick); if (up) joint(base, joint(base, base, 0, .83, 0, -up), 0, -.83, 0); }
    const pack=this.packOf(type,storeys),fitted=!!pack?.ready(), look=pack?.look;
    if (lost & 4) {
      if (fitted) base.multiply(suspension(look, head?.r, head?.body.slot, head?.tick));
      else joint(base, base, 0.04, -0.2, 0, 0.06, 0, 0.025);
    }
    if (look?.D && !fitted) base.scale(SC.set(1, look.build.dims[1] / (look.build.dims[1] - look.D), 1)); // until its model is there, the first size stands in for it
    if (!fitted && this.f[type]) this.f[type].put(base);
    if (type === 'ram') {
      const { half, y, z, radius } = RAM_YOKE;
      span(this.fittings, at(A, base, -half, y, z), at(B, base, half, y, z), radius);
      for (const x of [-.6, .6]) {
        span(this.fittings, at(A, base, x, .48, -1.42), at(B, base, x, y, z), .065);
        span(this.fittings, at(A, base, x, 1.31, -1.28), at(B, base, x, y, z), .06);
      }
    }
    if (type === 'volley') { // the wheels turn against each other as the cart is slewed round
      this.volley(fitted ? pack : undefined, base, w, lost, { distance: 0, yaw: turn }, head);
      { const P = CART.flag; this.line(at(A, base, P[0], 1.2, P[1]), at(B, base, P[0], 2.75, P[1]), .015); A.setFromMatrixPosition(joint(n, base, P[0], 2.6, P[1])); n.makeRotationY(windYaw).setPosition(A); pen.tint(team); p.flag.put(n); }
      return true;
    }
    const flag = (x: number, y: number, z: number, k = 1) => { A.setFromMatrixPosition(joint(n, base, x, y, z)); n.makeRotationY(windYaw).scale(SC.set(k, k, k)).setPosition(A); pen.tint(team); p.flag.put(n); };
    if (pack && fitted) {
      this.mechanism(pack,base,w,lost,travel,type==='bastion'?time:ramStop,landing,loaded,head);
      if(look && type==='tower' && !(lost&1)){const [x,y,z]=look.mast;for(const s of [-x,x])flag(s,y-.24,z,1.5);}
      if(type==='ram' || type==='trebuchet'){
        const ram=type==='ram',x=ram?0:.7,z=ram?-1.46:0;
        this.line(at(A,base,x,ram?1.86:3.02,z),at(B,base,x,ram?2.74:4.24,z),.022);
        flag(x,ram?2.56:4,z,ram?1:1.3);
      }
      return true;
    }
    if (type === 'bastion') { if (!(lost & 1)) { f.bastionTop.put(base); pen.tint(white); const [y, z] = FIRST.hinge, a = bastionPitch(w, landing === undefined ? undefined : landing - look!.D); p.ramp.put(joint(m, base, 0, y, z, a + PI / 2, 0, 0, 1.15)); this.chains(base, joint(m, base, 0, y, z, a), FIRST); } return true; }
    if ((type === 'ram' || type === 'tower' || type === 'catapult') && !(lost & 4)) {
      const tower = type === 'tower', ram = type === 'ram';
      const wheels = tower ? f.towerWheels : ram ? f.ramWheels : f.catapultWheels;
      const radius = tower ? .4 : ram ? .36 : .37, offset = tower ? .792 : ram ? 1.2 : .85;
      for (const s of [-1, 1]) {
        const x = s * (tower ? 1.08 : ram ? .58 * 1.22 : .6 * 1.27);
        const roll = travel ? (travel.distance - x * travel.yaw) / radius : 0;
        wheels.put(joint(m, base, x, radius, offset, roll));
        wheels.put(joint(m, base, x, radius, -offset, roll));
      }
    }
    if (type === 'ram') { if (!(lost & 1)) f.ramRoof.put(base); }
    else if (type === 'tower') { if (!(lost & 1)) f.towerTop.put(base); if (!(lost & 2)) f.towerFront.put(base); }
    else if (lost & 1) return true;
    if (type === 'catapult' || type === 'mangonel') {
      const big = type === 'catapult', k = big ? 1 : 0.68, px = big ? 0.56 : 0.28, pz = big ? -0.02 : -0.05, a = 0.14 - 1.52 * w; pen.tint(white); p.arm.put(joint(m, base, 0, px, pz, a, 0, 0, k));
      if (loaded ?? (w > 0.45)) { pen.tint(stone); p.rock.put(joint(n, m, 0, 1.84, 0.16, 0, 0, 0, 0.24)); } if (w > 0.03) this.line(at(A, m, 0, 1.45, -0.05), at(B, base, 0, big ? 0.62 : 0.2, big ? -1.02 : -0.7), 0.018);
      if (big) flag(0.6, 1.95, 0.3); else flag(-0.46, 1.55, 0.22, 0.8); this.line(at(A, base, big ? 0.6 : -0.46, big ? 1.5 : 1.0, big ? 0.3 : 0.22), at(B, base, big ? 0.6 : -0.46, big ? 2.14 : 1.72, big ? 0.3 : 0.22), 0.016);
    } else if (type === 'trebuchet') {
      const sw = head ? swingAt(head.r, head.idx, head.body.id, head.tick, w) : swing(w); pen.tint(white); p.tArm.put(joint(m, base, 0, PIVOT, 0, sw.arm, 0, 0)); at(A, m, 0, -SHORT, 0); joint(n, base, 0, 0, 0); n.setPosition(A); p.weight.put(n);
      if (this.fittedWeight) for (const side of [-.27, .27]) {
        this.line(at(A,n,side,0,0),at(B,n,side,-.57,0),.037);
      }
      this.sling(m, base, sw);
      flag(0.7, 4.0, 0, 1.3); this.line(at(A, base, 0.7, 3.1, 0), at(B, base, 0.7, 4.24, 0), 0.02);
    } else if (type === 'ballista') {
      { // two cranks, one arm up while the other is down
        const C0 = CRANK; span(this.fittings, at(A, base, -C0.x, C0.y, C0.z), at(B, base, C0.x, C0.y, C0.z), .03);
        for (const s of [-1, 1]) { const q = 2 * PI * C0.turns * w + (s < 0 ? 0 : PI), y = C0.y + C0.R * Math.sin(q), z = C0.z + C0.R * Math.cos(q); span(this.fittings, at(A, base, s * C0.x, C0.y, C0.z), at(B, base, s * C0.x, y, z), .02); span(this.fittings, at(A, base, s * (C0.x - .015), y, z), at(B, base, s * (C0.x + C0.grip), y, z), .018); }
      }
      const a = 0.12 + 0.95 * w; pen.tint(white); for (const s of [-1, 1]) { joint(m, base, s * 0.31, 0.95, 0.45, 0, s > 0 ? a : PI - a, 0); p.limb.put(m); at(s > 0 ? A : B, m, 0.58, 0, 0); } at(C, base, 0, 0.98, 0.22 - 0.72 * w); this.line(A, C, 0.011); this.line(B, C, 0.011);
      if (loaded ?? (w > 0.6)) {
        pen.tint(white);
        joint(m, base, 0, 1, .87 - .72 * w, PI / 2);
        if (this.bolt) this.bolt.put(m.scale(SC.set(.05, 1.3, .05)));
        else this.line(at(A, m, 0, -.65, 0), at(B, m, 0, .65, 0), .032);
      } if (home) { flag(0.45, 1.75, 0.45, 0.75); this.line(at(A, base, 0.45, 1.2, 0.45), at(B, base, 0.45, 1.9, 0.45), 0.013); }
    } else if (type === 'ram') {
      // The crew pulls slowly and releases into the impact at phase zero.
      // Follow the arc of the suspension so the ropes keep their length.
      const pull = w < .72 ? THREE.MathUtils.smoothstep(w, 0, .72) : Math.cos((w - .72) / .28 * PI / 2);
      const z = ramStop - (ramStop + .67) * pull, y = 1.8 - Math.sqrt(.98 ** 2 - z * z);
      pen.tint(white); joint(m, base, 0, y, z); if (!(lost & 2)) p.ramLog.put(m); if (!(lost & 2)) for (const e of [-1.1, 1.2]) for (const x of [-0.16, 0.16]) this.line(at(A, base, x * 0.3, 1.88, e), at(B, m, x * 1.2, 0.08, e), 0.02); flag(0, 2.55, -1.6); this.line(at(A, base, 0, 1.95, -1.6), at(B, base, 0, 2.74, -1.6), 0.018);
    } else if (type === 'tower') {
      if (lost & 1) return true; pen.tint(white); p.ramp.put(joint(m, base, 0, 3.62, 1.2, bridgePitch(w, landing === undefined ? undefined : landing - look!.D) + PI / 2, 0, 0)); for (const x of [-0.9, 0.9]) this.line(at(A, base, x, 5.0, 1.04), at(B, m, x, 1.8, 0), 0.017); flag(-0.94, 6.0, -1.02, 1.5); flag(0.94, 6.0, -1.02, 1.5);
    } else if (type === 'rocks') {
      pen.tint(white); p.tray.put(base); const left = available ?? Math.round(ROCKS.length * (1 - w)); for (let i = 0; i < left; i++) { const r = ROCKS[i]; pen.tint(i % 3 ? stone : grey); p.rock.put(joint(m, base, r[0], r[1], r[2], i, i * 2, 0, r[3])); }
    } else return false;
    return true;
  }
}
const FIRST = towerLook('bastion');
type Tower = { type?: string; storeys?: number };
const looks = (t: Tower) => towerLook(t.type === 'bastion' ? 'bastion' : 'tower', t.storeys);
/** How far the ramp reaches ahead of the tower's middle once it lies on a wall, how much of that is ramp, and how steep it is. */
export function rampAt(landing: number, tower: Tower) {
  const k = looks(tower); if (k.type === 'bastion') return bastionRampAt(landing, k);
  const long = k.ramp * Math.cos(bridgePitch(1, landing, k)); return { tip: k.hinge[1] + long, long, slope: (k.hinge[0] - landing) / long };
}

// A nav link crosses at one constant wall height. The timber deck stays
// at a fixed height on the wagon, so its last planks slope to the landing.
export function landingAt(idx: Index, id: string, floor: number, tick: number, tower: Tower) {
  const events = idx.impacts.get(id);
  if (!events) return;
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (e.type !== 'docked' || e.tick > tick + 15) continue;
    // Live play normally queues 18 ticks. Blend the landing angle
    // only inside that window so replay and a growing stream agree.
    const { type, hinge, ramp } = looks(tower), neutral = hinge[0] - ramp * Math.sin(type === 'bastion' ? FORT.flat : .08);
    return THREE.MathUtils.lerp(neutral, e.pos[1] - floor, THREE.MathUtils.smoothstep(tick, e.tick - 15, e.tick));
  }
}

const BENT: RailPose = { track: undefined as never, bay: 0, across: 0, along: 0, vault: false, duck: true, weight: 1, height: 1, phase: 0, spacing: .8, transverse: 0 };
export class TowerCrossing {
  private grip = new THREE.Matrix4();
  private anchor = new THREE.Vector3();
  private hold = new THREE.Matrix4();
  private lean = new THREE.Matrix4();
  rail?: THREE.Matrix4;
  /** The ladder of the stone tower, for the hands and boots of whoever is on it. */
  readonly ascent: Ascent = { frame: new THREE.Matrix4(), length: 1, distance: 0, grip: 0 };
  /** He is bent double under the edge of the way in. */
  low?: RailPose;
  private a = new Float32Array(POSE);
  private local = new THREE.Vector3();
  private rotation = new THREE.Quaternion();

  /** Whether somebody is at the back of the tower in `a` or on the ladder inside. */
  private behind(feet: THREE.Vector3, back: number) {
    const { a, local } = this; local.set(feet.x - a[0], 0, feet.z - a[2]).applyQuaternion(this.rotation.fromArray(a, 3).invert());
    return Math.abs(local.x) < 1.05 && local.z > back - .5 && local.z < 0;
  }
  /** Somebody who stops on the ramp to do something is still on its planks. Puts him there, and leaves everybody else alone. */
  stands(r: Recording, idx: Index, feet: THREE.Vector3, tick: number) {
    if (!idx.carts.some(c => (c.type === 'tower' || c.type === 'bastion') && alive(c, tick))) return false;
    const on = this.step(r, idx, this.stood.copy(feet), tick); this.rail = this.ascent.poles = this.low = undefined;
    if (on && this.stood.y > feet.y) { feet.copy(this.stood); return true; } return false;
  }
  private stood = new THREE.Vector3();
  // Return true only when the climber has reached walking height.
  step(r: Recording, idx: Index, feet: THREE.Vector3, tick: number) {
    this.rail = this.ascent.poles = this.low = undefined;
    const { a, local, rotation } = this;
    for (const cart of idx.carts) {
      if ((cart.type !== 'tower' && cart.type !== 'bastion') || !alive(cart, tick) || !pose(r, cart.slot, tick, frameAt(r, tick), a)) continue;
      const look = looks(cart), { hinge } = look, back = BACK - look.back, floor = a[1] - cart.dims[1] / 2, inside = cart.type === 'bastion' && this.behind(feet, back); // its archers climb down before the ramp is, too
      if (!inside && (a[8] % 2 < .99 || a[10] & 1)) continue;
      const landing = landingAt(idx, cart.id, floor, tick, cart) ?? (inside ? hinge[0] : undefined);
      if (landing === undefined) continue;
      local.set(feet.x - a[0], feet.y - floor, feet.z - a[2]).applyQuaternion(rotation.fromArray(a, 3).invert());
      if (cart.type === 'bastion') {
        if (Math.abs(local.x) > 1.05 || local.z < back - .5 || local.z > rampAt(landing, cart).tip) continue;
        this.anchor.copy(local); const { walks, on, low } = through(local, landing, look);
        rotation.invert(); feet.add(this.anchor.subVectors(local, this.anchor).applyQuaternion(rotation));
        if (low) this.low = Object.assign(BENT, { weight: low, height: LINTEL - SILL });
        if (on) {
          const l = ladder(on, local.y, look), up = this.ascent, long = up.length = l.step * LADDER_RUNGS, cos = Math.cos(l.tilt), along = (y: number) => (y - l.low) / cos;
          up.poles = l.poles; up.distance = along(local.y); up.grip = clamp(along(local.y + 1.32), .05, long - .05);
          this.grip.makeRotationFromQuaternion(rotation).multiply(this.lean.makeRotationX(l.tilt));
          const at = (m: THREE.Matrix4, y: number) => m.copy(this.grip).setPosition(this.anchor.set(-local.x, y - local.y, l.z(y) - local.z).applyQuaternion(rotation).add(feet));
          at(up.frame, l.low + long / 2 * cos); this.rail = at(this.hold, l.low + up.grip * cos);
        }
        return walks;
      }
      if (Math.abs(local.x) > 1.05 || local.z < -1.25 - .5 * (cart.dims[2] - 2.4) || local.z > hinge[1] + look.ramp) continue;
      // The navigation link cuts diagonally through the solid floor.
      // Follow its height on the rear ladder and ease onto the deck only
      // once the feet clear the lip. Keep the ramp landing at its nav point.
      if (local.z < 1.04) {
        const grab = THREE.MathUtils.smoothstep(local.y, .015, .32);
        const crest = THREE.MathUtils.smoothstep(local.y, landing - .36, landing + .04);
        const leave = THREE.MathUtils.smoothstep(local.z, -.52, 1.04);
        const rails = (y: number) => look.ladder.foot + look.ladder.lean * Math.min(y, look.ladder.top), held = rails(local.y + 1.51);
        const z = THREE.MathUtils.lerp(local.z, rails(local.y + .8) - .35 + .36*crest, grab*(1-leave));
        rotation.invert();
        feet.add(this.anchor.set(0,0,z - local.z).applyQuaternion(rotation));
        if (grab > .65 && local.y < landing - .28) {
          this.anchor.set(-local.x, 0, held-z).applyQuaternion(rotation).add(feet);
          this.rail = this.grip.makeRotationFromQuaternion(rotation).setPosition(this.anchor);
        }
      }
      const stride = THREE.MathUtils.clamp((local.z - hinge[1]) / rampAt(landing, cart).long, 0, 1);
      const rise = THREE.MathUtils.smoothstep(local.y, .3, landing + .04);
      feet.y += (hinge[0] - landing) * rise * (1 - stride);
      if (this.rail) {
        this.anchor.y = Math.min(floor + look.ladder.top + .07, feet.y + 1.51);
        this.rail.setPosition(this.anchor);
      }
      return local.y >= landing - .015;
    }
    return false;
  }
}
