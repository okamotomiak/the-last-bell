// Figures: shared limbs, gear per type, and poses from ANIM codes. Right hand is at -x, forward is +z.
import * as THREE from 'three';
import type { RaiderType, UnitKind } from '../../sim/model.ts';
import { ANIM } from '../../sim/tune.ts';
import { clamp, hash } from '../../sim/math.ts';
import type { Wound } from '../../sim/wounds.ts';
import { Batch, pen } from './batch.ts';
import { Kit, COL, arrowGeo, cordGeo } from './shapes.ts';
import { joint, span } from './engines.ts';
import { fxCloth } from './material.ts';

const kit = (f: (k: Kit) => void) => { const k = new Kit(); f(k); return k.done(); }, PI = Math.PI, HIP = 0.84;
const lathe = (pts: [number, number][], n = 9, z = 1) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n).scale(1, 1, z);
const shapes = {
  torso: () => kit(k => { k.geo(lathe([[0.275, -0.26], [0.23, -0.04], [0.19, 0.06], [0.215, 0.3], [0.235, 0.46], [0.15, 0.56], [0.07, 0.6]], 9, 0.74), { c: '#ffffff', tint: true }).geo(lathe([[0.2, 0.0], [0.212, 0.01], [0.212, 0.075], [0.2, 0.085]], 9, 0.78), { c: COL.dark, s: 'skin' }).box(0.07, 0.065, 0.03, { c: COL.ochre, s: 'bronze', at: [0, 0.042, 0.165] }, 0.008).pole(0.06, 0.075, 0.1, 6, { c: COL.skin, s: 'skin', at: [0, 0.6, 0] }); }),
  head: () => kit(k => k.geo(new THREE.IcosahedronGeometry(0.132, 1).scale(0.92, 1.1, 1), { c: COL.skin, s: 'skin', at: [0, 0.13, 0.01] }).box(0.035, 0.05, 0.045, { c: '#c9906a', s: 'skin', at: [0, 0.115, 0.14] }, 0.01).box(0.035, 0.022, 0.02, { c: COL.soot, at: [-0.05, 0.15, 0.125] }, 0.003).box(0.035, 0.022, 0.02, { c: COL.soot, at: [0.05, 0.15, 0.125] }, 0.003)),
  thigh: () => kit(k => k.pole(0.098, 0.075, 0.46, 7, { c: '#ffffff', tint: true, at: [0, -0.2, 0] })),
  shin: () => kit(k => k.pole(0.074, 0.06, 0.36, 7, { c: '#ffffff', tint: true, at: [0, -0.16, 0] }).pole(0.078, 0.07, 0.2, 7, { c: COL.dark, s: 'skin', at: [0, -0.27, 0] }).box(0.12, 0.1, 0.25, { c: COL.dark, s: 'skin', at: [0, -0.37, 0.045] }, 0.028)),
  upper: () => kit(k => k.geo(new THREE.IcosahedronGeometry(0.095, 1), { c: '#ffffff', tint: true, at: [0, -0.01, 0] }).pole(0.082, 0.066, 0.27, 7, { c: '#ffffff', tint: true, at: [0, -0.14, 0] })),
  fore: () => kit(k => k.pole(0.064, 0.05, 0.22, 7, { c: '#ffffff', tint: true, at: [0, -0.1, 0] }).geo(new THREE.IcosahedronGeometry(0.066, 0), { c: COL.skin, s: 'skin', at: [0, -0.255, 0.005] })),
  helm: () => kit(k => k.geo(lathe([[0.155, 0.12], [0.16, 0.19], [0.12, 0.29], [0.0, 0.4]], 8), { c: COL.ironL, s: 'iron' }).geo(lathe([[0.155, 0.12], [0.172, 0.125], [0.172, 0.16], [0.155, 0.17]], 8), { c: COL.iron, s: 'iron' }).box(0.032, 0.14, 0.025, { c: COL.iron, s: 'iron', at: [0, 0.1, 0.165] }, 0.005)),
  kettle: () => kit(k => k.geo(lathe([[0.25, 0.165], [0.16, 0.2], [0.15, 0.27], [0.08, 0.34], [0, 0.35]], 10), { c: COL.ironL, s: 'iron' }).geo(lathe([[0.15, 0.17], [0.25, 0.155], [0.25, 0.168]], 10), { c: COL.iron, s: 'iron' })),
  hood: () => kit(k => k.geo(lathe([[0.21, -0.06], [0.175, 0.04], [0.165, 0.16], [0.13, 0.27], [0.03, 0.34]], 8), { c: '#ffffff', tint: true, at: [0, 0, -0.035] }).geo(new THREE.ConeGeometry(0.075, 0.24, 6), { c: '#e0e0e0', tint: true, at: [0, 0.26, -0.15], r: [-1.9, 0, 0] })),
  cap: () => kit(k => k.geo(lathe([[0.15, 0.15], [0.155, 0.2], [0.11, 0.27], [0, 0.29]], 8), { c: '#ffffff', tint: true }).geo(lathe([[0.15, 0.14], [0.17, 0.15], [0.168, 0.195], [0.15, 0.2]], 8), { c: '#cfc8ba', tint: true })),
  plume: () => kit(k => { k.geo(lathe([[0.155, 0.0], [0.165, 0.12], [0.16, 0.22], [0.1, 0.32], [0, 0.35]], 9), { c: COL.ironL, s: 'iron', at: [0, 0.02, -0.012] }).box(0.2, 0.035, 0.03, { c: COL.ochre, s: 'bronze', at: [0, 0.17, 0.15] }, 0.008); for (let i = 0; i < 6; i++) { const a = -0.75 + i * 0.42; k.box(0.06, 0.2 - Math.abs(i - 2) * 0.016, 0.11, { c: i % 2 ? '#d65a35' : COL.ember, at: [0, 0.27 + Math.cos(a) * 0.2, -0.02 - Math.sin(a) * 0.23], r: [-a, 0, 0] }, 0.02); } }),
  beard: () => kit(k => k.box(0.17, 0.16, 0.08, { c: '#8a4a24', at: [0, 0.03, 0.11], r: [0.15, 0, 0] }, 0.03).geo(lathe([[0.14, 0.12], [0.148, 0.2], [0.1, 0.27], [0, 0.285]], 7), { c: '#8a4a24', at: [0, 0, -0.018] })),
  fur: () => kit(k => { for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2; k.geo(new THREE.ConeGeometry(0.1, 0.2, 5), { c: i % 2 ? '#4a3a2e' : '#5d4a3a', at: [Math.cos(a) * 0.2, 0.47, Math.sin(a) * 0.15], r: [PI + Math.sin(a) * 0.5, 0, Math.cos(a) * 0.55] }); } }),
  apron: () => kit(k => k.box(0.3, 0.36, 0.035, { c: '#ffffff', tint: true, at: [0, 0.27, 0.165], r: [0.06, 0, 0] }, 0.012).box(0.36, 0.36, 0.035, { c: '#ffffff', tint: true, at: [0, -0.12, 0.19], r: [-0.12, 0, 0] }, 0.012).box(0.12, 0.09, 0.03, { c: COL.dark, at: [0.06, -0.06, 0.215] }, 0.01)),
  tabard: () => kit(k => { for (const z of [1, -1]) k.box(0.27, 0.82, 0.025, { c: COL.chalk, at: [0, 0.12, z * 0.185], r: [z * -0.02, 0, 0] }, 0.01).box(0.075, 0.46, 0.02, { c: COL.verdD, at: [0, 0.24, z * 0.201] }, 0.004).box(0.21, 0.075, 0.02, { c: COL.verdD, at: [0, 0.3, z * 0.202] }, 0.004); }),
  pauldron: () => kit(k => { for (const x of [-0.25, 0.25]) k.geo(new THREE.SphereGeometry(0.125, 7, 4, 0, PI * 2, 0, PI * 0.55), { c: COL.ironL, s: 'iron', at: [x, 0.48, 0], r: [0, 0, x * -1.6] }); }),
  cape: () => kit(k => k.cloth(0.95, 0.46, { c: '#ffffff', tint: true, r: [0, 0, -PI / 2] }, 'square', 0.7)),
  rope: () => kit(k => { for (let i = 0; i < 3; i++) k.geo(new THREE.TorusGeometry(0.22 + i * 0.012, 0.026, 5, 14).scale(1, 1.25, 1), { c: i % 2 ? '#bfa573' : COL.rope, s: 'rope', at: [0.02, 0.26, 0.02 + (i - 1) * 0.045], r: [PI / 2 - 1.35, PI / 2, 0.5] }); }),
  quiver: () => kit(k => { k.pole(0.065, 0.05, 0.42, 7, { c: COL.hide, s: 'skin', at: [0.06, 0.28, -0.2], r: [0, 0, -0.45] }); for (let i = 0; i < 5; i++) k.box(0.014, 0.2, 0.03, { c: i % 2 ? COL.chalk : COL.ember, at: [0.15 + (i % 3) * 0.022, 0.55 - (i % 3) * 0.02, -0.2 + (i - 2) * 0.016], r: [0, 0, -0.45] }, 0.002); }),
  sword: () => kit(k => k.box(0.035, 0.018, 0.62, { c: '#a9b6bd', s: 'iron', at: [0, 0, 0.4] }, 0.006).box(0.16, 0.035, 0.04, { c: COL.ochre, s: 'bronze', at: [0, 0, 0.08] }, 0.008).pole(0.02, 0.02, 0.15, 6, { c: COL.dark, at: [0, 0, 0], r: [PI / 2, 0, 0] })),
  axe: () => kit(k => { k.pole(0.022, 0.026, 1.02, 6, { c: COL.sawn, s: 'wood', ax: 2, at: [0, 0, 0.28], r: [PI / 2, 0, 0] }).box(0.05, 0.13, 0.12, { c: COL.iron, s: 'iron', at: [0, -0.01, 0.7] }, 0.01); for (const s of [1, -1]) { const x = 0.018 * s, w = (a: number[][]) => (s > 0 ? a : [...a].reverse()); k.raw(w([[x, -0.05, 0.64], [x, -0.05, 0.77], [0, -0.25, 0.86]]), { c: COL.ironL, s: 'iron' }).raw(w([[x, -0.05, 0.64], [0, -0.25, 0.86], [0, -0.28, 0.7]]), { c: '#a9b6bd', s: 'iron' }).raw(w([[x, -0.05, 0.64], [0, -0.28, 0.7], [0, -0.23, 0.53]]), { c: COL.ironL, s: 'iron' }); } }),
  spear: () => kit(k => k.pole(0.018, 0.02, 2.0, 6, { c: COL.sawn, s: 'wood', ax: 2, at: [0, 0, 0.2], r: [PI / 2, 0, 0] }).geo(new THREE.ConeGeometry(0.048, 0.26, 4).scale(1, 1, 0.45), { c: '#a9b6bd', s: 'iron', at: [0, 0, 1.31], r: [PI / 2, 0, 0] }).box(0.12, 0.02, 0.03, { c: COL.ochre, s: 'bronze', at: [0, 0, 1.16] }, 0.005)),
  hammer: () => kit(k => k.pole(0.018, 0.022, 0.46, 6, { c: COL.sawn, s: 'wood', ax: 2, at: [0, 0, 0.14], r: [PI / 2, 0, 0] }).box(0.085, 0.2, 0.09, { c: COL.ironL, s: 'iron', at: [0, 0, 0.36] }, 0.014)),
  bow: () => kit(k => { const p = (i: number): [number, number, number] => { const a = (i / 8) * 2 - 1; return [0, -0.07 + a * a * 0.2, a * 0.66]; }; for (let i = 0; i < 8; i++) k.bar(p(i), p(i + 1), 0.018 - Math.abs(i - 3.5) * 0.0018, { c: i === 3 || i === 4 ? COL.dark : COL.sawn, s: 'wood', ax: 2 }, 5); }),
  round: () => kit(k => { k.pole(0.3, 0.3, 0.035, 12, { c: '#ffffff', tint: true, r: [PI / 2, 0, 0] }).geo(new THREE.TorusGeometry(0.3, 0.02, 5, 12), { c: COL.iron, s: 'iron' }).geo(new THREE.SphereGeometry(0.085, 7, 4, 0, PI * 2, 0, PI / 2), { c: COL.ironL, s: 'iron', at: [0, 0, 0.015], r: [PI / 2, 0, 0] }); for (const a of [0.785, -0.785]) k.box(0.52, 0.06, 0.012, { c: COL.soot, at: [0, 0, 0.02], r: [0, 0, a] }, 0.003); }),
  tower: () => kit(k => { for (const s of [-1, 1]) k.box(0.36, 1.22, 0.05, { c: '#ffffff', tint: true, s: 'wood', at: [s * 0.17, 0, -0.04], r: [0, s * 0.3, 0] }, 0.02); k.box(0.07, 1.26, 0.07, { c: COL.iron, s: 'iron', at: [0, 0, 0.005] }, 0.012); for (const y of [-0.45, 0.45]) for (const s of [-1, 1]) k.box(0.37, 0.06, 0.06, { c: COL.iron, s: 'iron', at: [s * 0.17, y, -0.036], r: [0, s * 0.3, 0] }, 0.008); k.box(0.26, 0.26, 0.03, { c: COL.soot, at: [0, 0.02, 0.04], r: [0, 0, 0.785] }, 0.004).box(0.13, 0.13, 0.03, { c: COL.ochre, s: 'bronze', at: [0, 0.02, 0.056], r: [0, 0, 0.785] }, 0.004); }),
  heater: () => kit(k => { const o: [number, number][] = [[-0.24, 0.32], [0.24, 0.32], [0.23, 0.02], [0.14, -0.22], [0, -0.38], [-0.14, -0.22], [-0.23, 0.02]]; for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length]; k.raw([[0, 0, 0.055], [b[0], b[1], 0], [a[0], a[1], 0]], { c: '#ffffff', tint: true }).raw([[0, 0, -0.005], [a[0], a[1], 0], [b[0], b[1], 0]], { c: COL.dark }).bar([a[0], a[1], 0], [b[0], b[1], 0], 0.016, { c: COL.ironL, s: 'iron' }, 4); } k.box(0.075, 0.5, 0.02, { c: COL.chalk, at: [0, 0.02, 0.05] }, 0.004).box(0.32, 0.075, 0.02, { c: COL.chalk, at: [0, 0.1, 0.05] }, 0.004); }),
  bannerPole: () => kit(k => k.pole(0.018, 0.022, 2.1, 6, { c: COL.dark, s: 'wood', at: [0, 1.15, -0.2] }).box(0.05, 0.14, 0.05, { c: COL.ochre, s: 'bronze', at: [0, 2.24, -0.2] }, 0.018)),
  banner: () => kit(k => { k.cloth(0.62, 0.8, { c: '#ffffff', tint: true }, 'tail'); }),
  sash: () => kit(k => k.box(0.07, 0.66, 0.36, { c: COL.chalk, at: [0, 0.27, 0], r: [0, 0, 0.68] }, 0.02)),
  arrow: arrowGeo,
  band: () => kit(k => k.geo(lathe([[0.98, -0.5], [1.06, -0.42], [1.06, 0.42], [0.98, 0.5]], 8), { c: COL.chalk }).box(0.3, 0.5, 0.5, { c: '#cfc7b0', at: [0, 0, 1.02] }, 0.06)),
  stain: () => kit(k => { const o = Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * PI * 2, r = i % 3 === 0 ? 1 : 0.66 + (i % 2) * 0.14; return [Math.cos(a) * r, Math.sin(a) * r, 0]; }); for (let i = 0; i < 9; i++) k.raw([[0, 0, 0.22], o[i], o[(i + 1) % 9]], { c: '#ffffff', tint: true, s: 'skin' }); }),
  stump: () => kit(k => k.pole(0.06, 0.055, 0.05, 7, { c: '#7a1512', s: 'skin' }).pole(0.022, 0.022, 0.07, 5, { c: '#e6dcc4', s: 'skin' })),
  wrap: () => kit(k => k.geo(lathe([[0.135, 0.15], [0.146, 0.16], [0.146, 0.205], [0.135, 0.215]], 8), { c: COL.chalk })),
};
type Shape = keyof typeof shapes;
interface Look { tunic: string; sleeve: string; leg: string; head: Shape; headC?: string; extra: [Shape, string?][]; right?: Shape; shield?: Shape; shieldC?: string; bow?: boolean; banner?: boolean; cape?: string; k?: number }
const LOOK: Record<RaiderType | UnitKind, Look> = {
  footman: { tunic: '#b5452f', sleeve: '#8f3526', leg: '#3b3230', head: 'helm', extra: [], right: 'sword', shield: 'round', shieldC: '#a23a26' },
  axeman: { tunic: '#3a322e', sleeve: '#5a4030', leg: '#4d2a22', head: 'beard', extra: [['fur']], right: 'axe', k: 1.06 },
  shield: { tunic: '#7c2a20', sleeve: '#59605f', leg: '#2b2727', head: 'kettle', extra: [['pauldron']], right: 'sword', shield: 'tower', shieldC: '#b8452e', k: 1.04 },
  ladder: { tunic: '#8c6238', sleeve: '#b5452f', leg: '#3f3129', head: 'cap', headC: '#b5452f', extra: [['rope']] },
  bowman: { tunic: '#4a2f2a', sleeve: '#33292a', leg: '#2e2a2a', head: 'hood', headC: '#8f3526', extra: [['quiver']], bow: true, k: 0.97 },
  captain: { tunic: '#8e2f1f', sleeve: '#59605f', leg: '#2b2523', head: 'plume', extra: [['pauldron'], ['bannerPole']], right: 'sword', banner: true, cape: '#c04a2c', k: 1.09 },
  crew: { tunic: '#b59a72', sleeve: '#b59a72', leg: '#5a3d2c', head: 'cap', headC: '#7c2a20', extra: [['apron', '#6b4a30']], right: 'hammer' },
  archer: { tunic: '#e0d8c2', sleeve: '#3d8570', leg: '#5b5a4c', head: 'hood', headC: '#3d8570', extra: [['quiver']], bow: true },
  guard: { tunic: '#4f9c82', sleeve: '#7b858b', leg: '#4a5154', head: 'kettle', extra: [['tabard'], ['pauldron']], right: 'spear', shield: 'heater', shieldC: '#3d8570', k: 1.04 },
  mason: { tunic: '#e0d8c2', sleeve: '#e0d8c2', leg: '#54665f', head: 'cap', headC: '#3d8570', extra: [['apron', '#c78b3e']], right: 'hammer' },
  crossbow: { tunic: '#2f6f5e', sleeve: '#e0d8c2', leg: '#4a5154', head: 'kettle', extra: [['quiver']], bow: true },
  knight: { tunic: '#e9e2cf', sleeve: '#7b858b', leg: '#59605f', head: 'helm', extra: [['tabard'], ['pauldron']], right: 'sword', shield: 'heater', shieldC: '#e0a04a', k: 1.08 },
  villager: { tunic: '#c9b184', sleeve: '#e0d8c2', leg: '#6b5a45', head: 'cap', headC: '#a9803f', extra: [], right: 'axe' },
  torch: { tunic: '#2e2523', sleeve: '#b5452f', leg: '#2b2727', head: 'hood', headC: '#6d2219', extra: [], right: 'hammer' },
};
const look = Object.fromEntries(Object.entries(LOOK).map(([k, l]) => [k, { ...l, T: new THREE.Color(l.tunic), S: new THREE.Color(l.sleeve), L: new THREE.Color(l.leg), H: new THREE.Color(l.headC ?? '#fff'), D: new THREE.Color(l.shieldC ?? '#fff'), C: new THREE.Color(l.cape ?? '#fff'), X: l.extra.map(([s, c]) => ({ s, c: new THREE.Color(c ?? '#fff') })) }])) as unknown as Record<string, Look & Record<'T' | 'S' | 'L' | 'H' | 'D' | 'C', THREE.Color> & { X: { s: Shape; c: THREE.Color }[] }>;
const CORD = new THREE.Color('#e9e2cf'), EMB = new THREE.Color(COL.ember);

// pose slots
const HY = 0, TP = 1, TR = 2, TY = 3, HP = 4, RX = 5, RZ = 6, RE = 7, RY = 8, LX = 9, LZ = 10, LE = 11, LY = 12, RH = 13, RK = 14, LH = 15, LK = 16, WR = 17, WL = 18, SX = 19, SYY = 20, SZ = 21, SR = 22, HW = 23, N = 24;
const J = new Float32Array(N), ease = (x: number) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, seg = (p: number, a: number, b: number) => ease((p - a) / (b - a));
export interface Walk { d: number; tick: number; x: number; z: number; pose: Float32Array; fresh: boolean; code: number }
export const newWalk = (): Walk => ({ d: 0, tick: -1, x: 0, z: 0, pose: new Float32Array(N), fresh: true, code: -1 });

function setPose(type: string, code: number, p: number, gait: number, amp: number, time: number, seed: number, hurt: boolean, flop: number) {
  J.fill(0); const s = Math.sin(gait), c = Math.cos(gait), br = Math.sin(time * 1.7 + seed * 20), big = type === 'shield', two = type === 'axeman';
  J[RH] = -s * 0.62 * amp; J[LH] = s * 0.62 * amp; J[RK] = Math.max(0, c) * 0.95 * amp + 0.04; J[LK] = Math.max(0, -c) * 0.95 * amp + 0.04; J[HY] = -Math.abs(s) * 0.035 * amp; J[TP] = 0.04 + 0.13 * amp; J[TY] = s * 0.1 * amp; J[TR] = hurt ? 0.08 + s * 0.07 * amp : 0; J[HP] = -0.04 - 0.08 * amp; J[HW] = Math.sin(time * 0.6 + seed * 30) * 0.35 * (1 - amp);
  J[RX] = s * 0.45 * amp - 0.12; J[LX] = -s * 0.45 * amp - 0.12; J[RE] = -0.5 - 0.3 * amp + br * 0.03; J[LE] = -0.5 - 0.3 * amp; J[RZ] = -0.14; J[LZ] = 0.14;
  J[SX] = 0.3; J[SYY] = 0.16; J[SZ] = 0.16; J[SR] = 0.75; // shield at the side
  if (LOOK[type as UnitKind]?.shield) { J[LX] = -0.55; J[LE] = -1.1; J[LZ] = 0.2; }
  if (big) { J[SX] = 0.12; J[SYY] = 0.02; J[SZ] = 0.36; J[SR] = 0.1; J[LX] = -0.8; J[LE] = -0.9; J[LZ] = -0.05; J[TP] += 0.08; }
  if (two) { J[RX] = -0.45 + s * 0.12 * amp; J[RE] = -1.15; J[RZ] = -0.05; J[LX] = -0.75; J[LE] = -0.9; J[LZ] = -0.35; J[WR] = 0.45; }
  if (type === 'guard') { J[RX] = -0.35; J[RE] = -1.15; J[RZ] = -0.22; J[WR] = -0.02; }
  if (LOOK[type as UnitKind]?.bow) { J[LX] = -0.3 - s * 0.2 * amp; J[LE] = -0.7; J[WL] = 0.5; }
  if (type === 'captain' || type === 'footman') { J[RX] -= 0.15; J[RE] = -0.95; J[WR] = -0.35; }
  if (code === ANIM.strike) {
    const up = seg(p, 0, 0.45) * (1 - seg(p, 0.48, 0.62)), hit = seg(p, 0.46, 0.6) * (1 - seg(p, 0.72, 1));
    if (type === 'guard') { J[TY] = 0.35 * up - 0.45 * hit; J[RX] = -0.5 + 0.9 * up - 1.0 * hit; J[RE] = -1.2 * (1 - hit); J[WR] = 1.15 + 0.35 * hit; J[TP] = 0.1 + 0.25 * hit; J[RH] = 0.35 * hit; J[LH] = -0.5 * hit; J[LK] = 0.4 * hit; }
    else { J[RX] = -0.7 - 2.0 * up - 0.35 * hit; J[RE] = -0.9 * up - 0.35; J[WR] = -0.4 * up + 0.65 * hit; J[TP] = -0.16 * up + 0.42 * hit; J[TY] = 0.3 * up - 0.25 * hit; J[RH] = 0.22; J[LH] = -0.32; J[LK] = 0.3; J[RK] = 0.15; J[HY] = -0.05 - 0.05 * hit; if (two) { J[LX] = J[RX] - 0.1; J[LE] = J[RE] - 0.1; J[LZ] = -0.42; J[RZ] = 0.1; } }
  } else if (code === ANIM.shoot) {
    const d = seg(p, 0.05, 0.62) * (p > 0.72 ? 1 - seg(p, 0.72, 0.78) : 1); J[TY] = -0.7; J[HW] = 0.65; J[LY] = 0.72; J[LX] = -1.5; J[LE] = -0.06; J[LZ] = 0; J[WL] = 0; J[RX] = 0; J[RY] = 0.5; J[RZ] = -1.15 - 0.2 * d; J[RE] = -1.55 - 0.75 * d; J[RH] = 0.16; J[LH] = -0.24; J[TP] = 0.02; J[SX] = d;
  } else if (code === ANIM.climb) { const a = Math.sin(p * PI * 2); J[TP] = 0.16; J[RX] = -2.35 - a * 0.42; J[LX] = -2.35 + a * 0.42; J[RE] = -0.55 + a * 0.3; J[LE] = -0.55 - a * 0.3; J[RH] = -0.75 + a * 0.55; J[LH] = -0.75 - a * 0.55; J[RK] = 1.1 - a * 0.6; J[LK] = 1.1 + a * 0.6; J[HP] = -0.4; J[SX] = 0.05; J[SYY] = 0.25; J[SZ] = -0.26; J[SR] = PI; }
  else if (code === ANIM.push) { J[TP] = 0.5; J[HP] = -0.4; J[RX] = J[LX] = -1.75; J[RE] = J[LE] = -0.35; J[RZ] = -0.1; J[LZ] = 0.1; J[HY] = -0.07; J[RH] -= 0.2; J[LH] -= 0.2; if (amp < 0.2) { J[RH] = 0.45; J[LH] = -0.5; J[LK] = 0.6; } J[SX] = 0.05; J[SYY] = 0.25; J[SZ] = -0.26; J[SR] = PI; }
  else if (code === ANIM.capture) { const a = Math.sin(time * 4.4 + seed * 9); J[RX] = -2.55 + a * 0.35; J[LX] = -2.3 + a * 0.35; J[RE] = -0.5 - a * 0.3; J[LE] = -0.7 - a * 0.3; J[RZ] = 0.12; J[LZ] = -0.12; J[TP] = 0.05 + a * 0.13; J[HY] = -0.05 - a * 0.04; J[RK] = J[LK] = 0.22 + a * 0.16; J[RH] = J[LH] = -0.12 - a * 0.08; J[HP] = -0.35; J[SX] = 0.05; J[SYY] = 0.25; J[SZ] = -0.26; J[SR] = PI; }
  else if (code === ANIM.carry) { J[RX] = -2.75; J[LX] = -2.75; J[RE] = J[LE] = -0.35; J[TP] = 0.08 + 0.05 * amp; J[HP] = 0.05; }
  else if (code === ANIM.repair) { const h = Math.abs(Math.sin(p * PI * 4)); J[HY] = -0.36; J[RH] = -0.1; J[RK] = 1.5; J[LH] = -1.45; J[LK] = 1.45; J[TP] = 0.3; J[RX] = -1.1 - h * 0.8; J[RE] = -0.5 - h * 0.6; J[WR] = 0.5 - h * 0.5; J[LX] = -1.05; J[LE] = -0.5; J[HP] = 0.1; }
  else if (code === ANIM.shield) { J[HY] = -0.2; J[RH] = -0.5; J[LH] = -0.85; J[RK] = 1.15; J[LK] = 1.05; J[TP] = 0.28; J[HP] = big ? 0.1 : -0.15; J[SX] = 0.04; J[SYY] = big ? 0.06 : 0.34; J[SZ] = 0.4; J[SR] = 0; J[LX] = -1.2; J[LE] = -0.9; J[LZ] = -0.25; }
  else if (code === ANIM.throw) { const up = seg(p, 0, 0.5) * (1 - seg(p, 0.55, 0.72)), out = seg(p, 0.55, 0.7) * (1 - seg(p, 0.8, 1)); J[RX] = J[LX] = -0.8 - 2.0 * up - 0.5 * out; J[RE] = J[LE] = -0.7 * up - 0.2; J[RZ] = 0.1; J[LZ] = -0.1; J[TP] = -0.2 * up + 0.5 * out + 0.1; J[LH] = -0.35; J[RH] = 0.25; J[LK] = 0.3; }
  else if (code === ANIM.crank) { const a = p * PI * 2 + time * 0.001; J[TP] = 0.42 + Math.sin(a) * 0.14; J[HY] = -0.1; J[RX] = -1.05 + Math.cos(a) * 0.38; J[LX] = -1.05 - Math.cos(a) * 0.38; J[RE] = -0.6 + Math.sin(a) * 0.35; J[LE] = -0.6 - Math.sin(a) * 0.35; J[RH] = 0.15; J[LH] = -0.5; J[LK] = 0.55; J[RK] = 0.2; J[HP] = -0.15; }
  else if (code === ANIM.cower) { const a = Math.sin(time * 21 + seed * 30) * 0.02; J[HY] = -0.4; J[RH] = -1.35 + a; J[LH] = -1.5; J[RK] = 1.95; J[LK] = 1.95; J[TP] = 0.62 + a; J[HP] = 0.45; J[RX] = -2.5; J[LX] = -2.5; J[RE] = J[LE] = -1.75; J[RZ] = 0.2; J[LZ] = -0.2; }
  if (code === ANIM.down || flop > 0.01) { const f = code === ANIM.down ? Math.max(flop, 0.6) : flop, k = (i: number, v: number) => { J[i] += (v - J[i]) * f; }; k(HY, 0); k(TP, 0.1); k(TR, 0.12); k(RX, -0.5 - seed); k(LX, 0.2 - seed * 0.8); k(RZ, -0.95); k(LZ, 0.7); k(RE, -0.5); k(LE, -0.25); k(RH, -0.15); k(LH, 0.12 - seed * 0.4); k(RK, 0.5); k(LK, 0.25 + seed * 0.5); k(HP, 0.15); k(HW, 0.5); k(WR, 0.9); k(SX, 0.4); k(SYY, 0.05); k(SZ, 0.05); k(SR, 1.3); }
}
/** Bad legs drag and bad arms hang. g is the stride, amp how fast they go. */
function ail(code: number, ws: readonly Wound[], tick: number, gait: number, amp: number) {
  const has = (p: string) => { for (const w of ws) if (w.part === p && w.tick <= tick) return true; return false; };
  if (code === ANIM.move || code === ANIM.carry || code === ANIM.push) for (const r of [true, false]) if (has(r ? 'legR' : 'legL')) {
    const on = Math.max(0, (r ? 1 : -1) * Math.cos(gait)), hip = r ? RH : LH, knee = r ? RK : LK; J[hip] = J[hip] * 0.35 - 0.12 * (1 - amp); J[knee] = 0.12 + 0.2 * (1 - amp); J[HY] -= 0.02 + 0.075 * on * amp; J[TR] += (r ? -1 : 1) * (0.05 + 0.13 * on * amp); J[TP] += 0.06;
  }
  if (code !== ANIM.move) return;
  if (has('armR')) { J[RX] = 0.02 + 0.1 * Math.sin(gait) * amp; J[RE] = -0.22; J[RZ] = -0.04; J[RY] = 0; J[WR] = 0.75; } if (has('armL')) { J[LX] = -0.1; J[LE] = -0.3; J[LZ] = 0.05; }
}
/** A harm that may take a limb off in blood mode, when it is the last one. */
const SEVERS = new Set(['cut', 'bolt', 'blow']), RED = new THREE.Color('#8e1411'), DRY = new THREE.Color('#5a0f0d'), CHAR = new THREE.Color('#2b211c');
const DV = new THREE.Vector3(), PW = new THREE.Vector3(), SV = new THREE.Vector3(), QW = new THREE.Quaternion(), YUP = new THREE.Vector3(0, 1, 0), ZF = new THREE.Vector3(0, 0, 1), EW = new THREE.Euler(), NONE: readonly Wound[] = [];
const R0 = new THREE.Matrix4(), PV = new THREE.Matrix4(), M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), M3 = new THREE.Matrix4(), HR = new THREE.Matrix4(), HL = new THREE.Matrix4(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), O = new THREE.Vector3();

export class PeopleArt {
  group = new THREE.Group(); /** blood and gore */ gore = false; private ws: readonly Wound[] = NONE; private tick = 0; private b = {} as Record<Shape, Batch>; private cord = new Batch(cordGeo(), { cap: 64, cast: false });
  constructor() { for (const k in shapes) this.b[k as Shape] = new Batch(shapes[k as Shape](), { cap: 48, mat: k === 'cape' || k === 'banner' ? fxCloth : undefined, cast: !['sash', 'wrap', 'quiver', 'rope', 'arrow', 'band', 'stain', 'stump'].includes(k) }); this.group.add(...this.all.map(b => b.mesh)); }
  get all() { return [...Object.values(this.b), this.cord]; }
  private put(s: Shape, m: THREE.Matrix4, c: THREE.Color | null, j = 1) { if (c) pen.tint(c, j); else pen.r = pen.g = pen.b = 1; this.b[s].put(m); }
  /** Everything that sticks in or is tied round one stretch of a limb. m is the limb, y0 to y1 the stretch, r its thickness. */
  private marks(part: string, seg: number, m: THREE.Matrix4, y0: number, y1: number, r: number) {
    for (const w of this.ws) {
      if (w.part !== part || w.tick > this.tick) continue; const k = w.tick * 13 + Math.round(w.yaw * 50), h = hash(k, 3); if (seg >= 0 && +(h > 0.55) !== seg) continue; const y = y0 + (y1 - y0) * hash(k, 5), c = Math.cos(w.pitch), age = this.tick - w.tick;
      DV.set(Math.sin(w.yaw) * c, Math.sin(w.pitch), Math.cos(w.yaw) * c); pen.r = pen.g = pen.b = 1;
      if (w.old) { this.band(m, y, r, w.how === 'burn'); continue; } const stuck = w.how === 'arrow';
      if (stuck) { QW.setFromUnitVectors(YUP, DV); PW.copy(DV).multiplyScalar(-r * 0.25); PW.y += y; pen.r = pen.g = pen.b = 1; this.b.arrow.put(M3.multiplyMatrices(m, M3.compose(PW, QW, SV.setScalar(0.85)))); }
      if (w.how === 'burn') { pen.tint(CHAR); this.blot(m, y, r, 0.1); } else if (this.gore) { pen.tint(age > 900 ? DRY : RED); this.blot(m, y, r, (stuck ? 0.06 : 0.1) + Math.min(0.05, age * 0.0002)); if (!stuck && age > 30) { y - 0.1 > y0 && this.blot(m, y - 0.08, r, 0.05); } } else if (!stuck) this.band(m, y, r, false);
    }
  }
  private band(m: THREE.Matrix4, y: number, r: number, dark: boolean) { pen.r = pen.g = pen.b = dark ? 0.75 : 1; QW.identity(); this.b.band.put(M3.multiplyMatrices(m, M3.compose(PW.set(0, y, 0), QW, SV.set(r * 1.06, 0.075, r * 1.06)))); }
  private blot(m: THREE.Matrix4, y: number, r: number, size: number) { size = Math.min(size, r * 0.8); DV.y *= 0.3; DV.normalize(); QW.setFromUnitVectors(ZF, DV.negate()); PW.copy(DV).multiplyScalar(r * 0.93); PW.y += y; this.b.stain.put(M3.multiplyMatrices(m, M3.compose(PW, QW, SV.set(size, size * 1.25, size * 0.5)))); }
  /** Arrows standing in a shield. */
  private caught(m: THREE.Matrix4, w0: number, h0: number) { pen.r = pen.g = pen.b = 1; for (const w of this.ws) { if (w.part !== 'shield' || w.tick > this.tick) continue; const k = w.tick * 13 + Math.round(w.yaw * 50), x = hash(k, 3) - 0.5, y = hash(k, 5) - 0.5; DV.set(-x * 0.5, Math.sin(w.pitch) + y * 0.3, -1).normalize(); QW.setFromUnitVectors(YUP, DV); PW.set(x * w0, y * h0, 0.02); this.b.arrow.put(M3.multiplyMatrices(m, M3.compose(PW, QW, SV.setScalar(0.85)))); } }
  /** Where a limb that came off is by now: thrown the way of the blow, then lying still. */
  private thrown(out: THREE.Matrix4, feet: THREE.Matrix4, w: Wound) {
    const e = feet.elements, k = w.tick * 17 + Math.round(w.yaw * 50), a = Math.atan2(e[8], e[10]) + w.yaw + (hash(k, 1) - 0.5) * 1.4, v = 1.2 + hash(k, 2) * 1.8, vy = 2 + hash(k, 3) * 1.6, g0 = e[13] - 0.02, T = (vy + Math.sqrt(vy * vy + 19.6 * 1.1)) / 9.8, s = Math.min((this.tick - w.tick) / 60, T);
    EW.set(s * (5 + hash(k, 4) * 6), a, s * 4 * (hash(k, 5) - 0.5) + (s >= T ? 1.4 : 0)); return out.makeRotationFromEuler(EW).setPosition(e[12] + Math.sin(a) * v * s, Math.max(g0 + 0.09, g0 + 1.2 + vy * s - 4.9 * s * s), e[14] + Math.cos(a) * v * s);
  }
  /** feet: matrix at the soles, facing +z. speed in m/s. w keeps stride and easing between frames. dt is real seconds. */
  draw(type: RaiderType | UnitKind, feet: THREE.Matrix4, code: number, prog: number, speed: number, w: Walk, time: number, dt: number, seed: number, hp: number, flop: number, windYaw: number, scale: number, ws: readonly Wound[] = NONE, tick = 0) {
    this.ws = ws; this.tick = tick; const L = look[type] ?? look.footman, hurt = hp < 0.67 && !ws.length, end = this.gore && code === ANIM.down ? ws[ws.length - 1] : undefined, off = end?.last && end.tick <= tick && SEVERS.has(end.how) && hash(end.tick, seed * 99 | 0) < 0.7 ? end : undefined; setPose(type, code, prog, w.d * 4.6, clamp(speed / 1.6, 0, 1), time, seed, hurt, flop); if (ws.length && flop < 0.3) ail(code, ws, tick, w.d * 4.6, clamp(speed / 1.6, 0, 1));
    const P = w.pose, k = w.fresh ? 1 : 1 - Math.exp(-dt * (code === ANIM.strike || code === ANIM.throw ? 26 : 13)); for (let i = 0; i < N; i++) P[i] += (J[i] - P[i]) * k; w.fresh = false;
    const j = 0.88 + seed * 0.24, K = (L.k ?? 1) * scale; joint(R0, feet, 0, 0, 0, 0, 0, 0, K); joint(PV, R0, 0, HIP + P[HY], 0, P[TP], P[TY], P[TR]);
    this.put('torso', PV, L.T, j); this.marks('body', -1, PV, 0.12, 0.44, 0.17); for (const x of L.X) this.put(x.s, PV, x.c, j);
    joint(M1, PV, 0, 0.58, 0.01, P[HP] - P[TP] * 0.5, P[HW], 0); if (off?.part === 'head') { joint(M2, PV, 0, 0.62, 0); this.put('stump', M2, null); this.thrown(M1, feet, off); } this.put('head', M1, null); this.put(L.head, M1, L.H, j); if (off?.part !== 'head') this.marks('head', -1, M1, 0.08, 0.2, 0.13); if (hurt) { this.put('wrap', M1, null); if (hp < 0.4) this.put('sash', PV, null); }
    for (const s of [-1, 1]) {
      const r = s < 0, hip = r ? P[RH] : P[LH], knee = r ? P[RK] : P[LK]; joint(M1, R0, s * 0.105, HIP + P[HY] + 0.01, 0, hip, 0, s * 0.05); this.put('thigh', M1, L.L, j); const leg = r ? 'legR' : 'legL', arm = r ? 'armR' : 'armL', gone = off?.part; this.marks(leg, 0, M1, -0.1, -0.34, 0.088); joint(M2, M1, 0, -0.41, 0, knee); if (gone === leg) { this.put('stump', M2, null); this.thrown(M2, feet, off!); } this.put('shin', M2, L.L, j); if (gone !== leg) this.marks(leg, 1, M2, -0.06, -0.26, 0.07);
      joint(M1, PV, s * 0.25, 0.48, 0, r ? P[RX] : P[LX], r ? P[RY] : P[LY], r ? P[RZ] : P[LZ]); this.put('upper', M1, L.S, j); this.marks(arm, 0, M1, -0.06, -0.22, 0.075); joint(M2, M1, 0, -0.27, 0, r ? P[RE] : P[LE]); if (gone === arm) { this.put('stump', M2, null); this.thrown(M2, feet, off!); } this.put('fore', M2, L.S, j); if (gone !== arm) this.marks(arm, 1, M2, -0.04, -0.18, 0.06); joint(r ? HR : HL, M2, 0, -0.255, 0, r ? P[WR] : P[WL]);
    }
    const free = code === ANIM.climb || code === ANIM.push || code === ANIM.capture || code === ANIM.carry || code === ANIM.throw;
    if (L.right && !(code === ANIM.crank)) { if (!free) this.put(L.right, HR, null); else if (L.right !== 'hammer') { joint(M3, PV, -0.12, 0.5, -0.2, 2.3, 0, 0.5); this.put(L.right, M3, null); } }
    if (L.shield) { joint(M3, PV, P[SX], P[SYY], P[SZ], type === 'shield' ? -P[TP] * 0.8 : 0, P[SR], 0); this.put(L.shield, M3, L.D, j); if (this.ws.length) { M1.copy(M3); this.caught(M1, type === 'shield' ? 0.5 : 0.32, type === 'shield' ? 1 : 0.36); } }
    if (L.bow) {
      const aim = code === ANIM.shoot; if (free) joint(M3, PV, 0.02, 0.3, -0.24, 0, 0.3, 0.6); this.put('bow', free ? M3 : HL, null); const B = free ? M3 : HL; V1.set(0, 0.13, 0.65).applyMatrix4(B); V2.set(0, 0.13, -0.65).applyMatrix4(B);
      if (aim && P[SX] > 0.05) { O.set(0, 0.13, 0).applyMatrix4(B); V3.setFromMatrixPosition(HR); V3.lerp(O, 1 - Math.min(1, P[SX])); } else V3.addVectors(V1, V2).multiplyScalar(0.5); pen.tint(CORD); span(this.cord, V1, V3, 0.006); span(this.cord, V3, V2, 0.006);
      if (aim && P[SX] > 0.15) { V2.set(0, -0.2, 0).applyMatrix4(B); span(this.cord, V3, V2, 0.011); }
    }
    if (L.cape) { joint(M3, PV, 0, 0.52, -0.17, 0.16 + clamp(speed, 0, 2) * 0.22, 0, 0); this.put('cape', M3, L.C, j); }
    if (L.banner) { V1.set(0, 1.78, -0.2).applyMatrix4(PV); const e = PV.elements, up = e[5]; if (up > 0.5) { M3.makeRotationY(windYaw).setPosition(V1); this.put('banner', M3, EMB); } }
  }
}
