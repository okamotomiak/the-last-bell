// The stone siege tower as it is drawn. The masonry is one model, /siege/bastion.glb. The ramp, its two chains and the grate at the back
// move with how far it has let its ramp down.
import * as T from 'three';
import { BACK, HATCH, INNER, LADDER, LOFT, SILL } from '../../sim/bastion-plan.ts';
import { ANIM } from '../../sim/tune.ts';
import { alive, frameAt, pose, POSE, type Index, type Recording } from '../recording.ts';
import { COL, LADDER_RUNGS, type Kit } from './shapes.ts';
import { towerLook, type TowerLook } from './towers.ts';

const { clamp, lerp, smoothstep: smooth } = T.MathUtils;
/** What is the same at every height. The rest is in towers.ts. */
export const FORT = {
  /** how the ramp lies with no wall under it */ flat: .1, /** how far the grate drops */ drop: 1.62,
  /** the poles of the two banners */ poles: [[1.165, .905], [-1.25, -1.47]], /** the face of the wall it stops at */ face: 2.2,
} as const;

const FIRST = towerLook('bastion');
/** The tilt of the ramp once it lies on a wall that high. On a lower one its tip rests, on a higher one its middle, on the edge. */
export function bastionRamp(landing?: number, { hinge, ramp } = FIRST) {
  if (landing === undefined) return FORT.flat; const rise = landing - hinge[0];
  return rise > 0 ? -Math.atan2(rise, FORT.face - hinge[1]) : Math.asin(clamp(-rise / ramp, 0, .95));
}
/** The same as rampAt in engines.ts gives for the wooden tower. */
export function bastionRampAt(landing: number, k: TowerLook) {
  const a = bastionRamp(landing, k), { hinge, ramp } = k, long = landing > hinge[0] ? FORT.face + .1 - hinge[1] : ramp * Math.cos(a);
  return { tip: hinge[1] + long, long, slope: Math.tan(a) };
}
/** It hangs back on its chains, tips, and comes down faster and faster. */
export function bastionPitch(w: number, landing?: number, k = FIRST) { const u = clamp((w - HATCH) / (1 - HATCH), 0, 1); return lerp(k.up, bastionRamp(landing, k), u ** 2.4); }

const m = new T.Matrix4(), hub = new T.Vector3();
/** Poses its parts as articulate in siege.ts does for the others. */
export function bastionParts(rig: Map<string, T.Matrix4>, root: T.Matrix4, w: number, travel?: { distance: number; yaw: number }, time = 0, landing?: number, k = FIRST) {
  const { wheel, hinge } = k;
  for (const [name, out] of rig) {
    if (name.startsWith('wheel')) {
      const x = (name[5] === 'L' ? -1 : 1) * wheel[0], y = wheel[1], z = (name[6] === 'F' ? 1 : -1) * wheel[2];
      out.multiplyMatrices(root, m.makeRotationX(travel ? (travel.distance - x * travel.yaw) / y : 0).setPosition(x, y, z)); out.setPosition(hub.set(-x, -y, -z).applyMatrix4(out));
    } else if (name === 'bridge') out.multiplyMatrices(root, m.makeRotationX(bastionPitch(w, landing, k)).setPosition(0, hinge[0], hinge[1]));
    else if (name === 'grate') out.multiplyMatrices(root, m.makeTranslation(0, -FORT.drop * smooth(w, 0, HATCH), 0));
    else if (name.startsWith('flag')) { // a banner swings about its pole
      const n = Number(name[4]), [x, z] = FORT.poles[n]; m.makeRotationY(.26 * Math.sin(time * 1.9 + n * 2) + .1 * Math.sin(time * 5.3 + n)).setPosition(x, 0, z);
      out.multiplyMatrices(root, m); out.setPosition(hub.set(-x, 0, -z).applyMatrix4(out));
    } else out.copy(root);
  }
}

/** Coming apart, each of its sides leans out and goes over. Standing in each other's way they would stay up, being as wide as they are. */
export function bastionFalls(label: string, root: T.Matrix4, by: number) {
  const side = /^(?:wall|par|pal|post)([LRFB])/.exec(label)?.[1]; if (!side) return;
  const out = new T.Vector3(side === 'L' ? -1 : side === 'R' ? 1 : 0, 0, side === 'F' ? 1 : side === 'B' ? -1 : 0).transformDirection(root), high = label.startsWith('wall') ? label.endsWith('0') ? .35 : .8 : label.startsWith('post') ? .6 : 1.2;
  return { velocity: out.clone().multiplyScalar(high * (1.1 + .5 * by)).setY(-.1), spin: new T.Vector3(out.z * (.5 + .5 * by), .3 * (by - .5), -out.x * (.5 + .5 * by)) };
}

/** Where the ladder at the back is at a height, and where its poles are. */
const leans = (y: number, back = 0) => LADDER.foot - back + LADDER.lean * y;
export interface Rungs { step: number; low: number; z: (y: number) => number; tilt: number; poles: { from: number; x: number; spread: number; top: number } }
/** The two ladders as people climb them: 13 rungs each. Those above the last real one are where the hands go on the poles, from `from` metres along it, `x` out from the middle and further out by `spread`. No boot goes higher than `top`. */
export function ladder(on: 'back' | 'loft', y: number, k: TowerLook): Rungs {
  if (on === 'back') return { step: LADDER.step, low: LADDER.step / 2, z: y => leans(y, k.back), tilt: Math.atan(LADDER.lean), poles: { from: SILL - .1, x: .338, spread: .04, top: SILL - LADDER.step / 2 } };
  // The long ones inside are looked at 13 rungs at a time. Two by two they are left behind, so that each boot keeps its side.
  const deck = k.build.deck, step = (deck - SILL) / k.steps, first = 2 * clamp(Math.floor(((y - SILL) / step - 3) / 2), 0, Math.max(0, Math.ceil((k.steps + 3 - LADDER_RUNGS) / 2))), up = deck - SILL - first * step;
  return { step, low: SILL - step / 2 + first * step, z: () => LOFT.z, tilt: 0, poles: { from: up + step / 2 - .06, x: .34, spread: 0, top: up + step / 2 } };
}
/** Where somebody on the way through it is drawn, seen from the tower: up the ladder at the back, bent double in where the grate was, up the next one and over the ramp. Tells how high his feet are, which ladder he is on, and how low he has to bend. */
export function through(p: T.Vector3, landing: number, k: TowerLook): { walks: boolean; on?: 'back' | 'loft'; low?: number } {
  const { hinge, build: { deck: GALLERY } } = k, ramp = bastionRampAt(landing, k), OUT = BACK - k.back;
  if (p.z > hinge[1] - .3 && p.z < ramp.tip) p.y = Math.max(p.y, lerp(GALLERY, hinge[0] - ramp.slope * Math.max(0, p.z - hinge[1]), smooth(p.z, hinge[1] - .3, hinge[1])));
  if (p.y > GALLERY - .05 || p.z > 0) return { walks: true };
  const inn = p.z > OUT + .03 && Math.abs(p.y - SILL) < .1; // over the sill and across the landing
  if (p.z < OUT + .3) p.z = Math.max(p.z, leans(p.y, k.back) - .3); // at arm's length all the way up
  const low = smooth(p.z, OUT + .1, OUT + .3) * (1 - smooth(p.z, INNER - .3, INNER - .05));
  if (inn) { p.y = SILL; return { walks: true, low }; }
  return { walks: false, on: p.z < -1.4 ? 'back' : 'loft' };
}

/** What stands in for it until the model is there. */
export function bastionKit(k: Kit) {
  k.box(2.7, 3.3, 2.9, { s: 'stone', c: COL.chalk, at: [0, 2.5, 0] }, .03).box(3.1, .2, 3.2, { s: 'wood', ax: 0, c: COL.dark, at: [0, 4.2, 0] }, .02).box(2.6, .9, .12, { s: 'wood', ax: 0, c: COL.dark, at: [0, 4.75, -1.4] }, .02);
  for (const s of [-1, 1]) { k.box(.12, .9, 2.6, { s: 'wood', ax: 2, c: COL.dark, at: [s * 1.27, 4.75, 0] }, .02); for (const z of [-1.4, 1.4]) k.timber([s * 1.3, .6, z], [s * 1.15, 7.5, z * .92], .26, { c: COL.dark }); for (const z of [-.87, .87]) k.wheel(.74, .16, { at: [s * 1.6, .74, z] }); }
}
/** Its roof goes on its own. */
export function bastionRoof(k: Kit) { k.box(2.9, .2, 3, { s: 'wood', ax: 0, c: COL.dark, at: [0, 6.5, 0] }, .02); for (const s of [-1, 1]) k.box(.12, .8, 2.7, { s: 'wood', ax: 2, c: COL.dark, at: [s * 1.3, 7.05, 0] }, .02).box(2.5, .8, .12, { s: 'wood', ax: 0, c: COL.dark, at: [0, 7.05, s * 1.4] }, .02); }

const yaw = (q: T.Quaternion) => Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
const palms = [new T.Vector3(), new T.Vector3()] as const, tower = new Float32Array(POSE), turn = new T.Quaternion();
/** Whoever pushes it has his right hand on the grate at its back and the left one on the corner post. Two have both hands on the beam. */
export function handsOn(r: Recording, idx: Index, type: string | undefined, at: T.Vector3, code: number, tick: number) {
  if (code !== ANIM.push || type !== 'siegeGiant' && type !== 'troll') return;
  for (const cart of idx.carts) {
    if (cart.type !== 'bastion' || !alive(cart, tick) || !pose(r, cart.slot, tick, frameAt(r, tick), tower) || Math.hypot(tower[0] - at.x, tower[2] - at.z) > 5) continue;
    const k = towerLook('bastion', cart.storeys), y = (type === 'troll' ? 1.75 : 2.74) - cart.dims[1] / 2, more = .05 * k.D; turn.fromArray(tower, 3);
    if (k.two) { // each at his own half of the beam, a troll under it at the stays
      const s = (at.x - tower[0]) * Math.cos(yaw(turn)) - (at.z - tower[2]) * Math.sin(yaw(turn)) < 0 ? -1 : 1, z = k.bar[1] - .13; palms[0].set(s * 1.42 - .62, y + .02, z); palms[1].set(s * 1.42 + .62, y - .02, z);
    } else { palms[0].set(-.64 + .6 * more, y + .06, -1.52 - more); palms[1].set(1.29 + more, y, -1.64 - more); }
    for (const p of palms) { p.applyQuaternion(turn); p.x += tower[0]; p.y += tower[1]; p.z += tower[2]; }
    return palms;
  }
}
