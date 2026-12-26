// How the volley cart moves: ten crossbows that go off one after another, a windlass that draws them again and bolts laid in one by one.
// The cart itself is /siege/volley.glb (art/volley). Bows, strings and bolts are drawn here because each has its own moment.
import * as THREE from 'three';
import { FAN, order } from '../../sim/volley.ts';
import type { Playhead } from './siege.ts';
import { COL, type Kit } from './shapes.ts';

/** Places on the cart in metres above the ground and ahead of its middle, the same as in art/volley/cart.py. */
export const CART = {
  wheel: [.86, .56, .44], axle: [.885, -.76], lever: [.0275, 1.055, -.448], /** the windlass goes round this far for one winding, in radians */ turns: 13.8,
  /** the eye at the end of a stock, from the middle of its beam */ butt: [.005, -.522],
  x: [-.84, -.42, 0, .42, .84], /** upper row, lower row */ seat: [1.852, 1.387], z: .38,
  /** where the bow sits on the stock, where the nut is, and how wide the bow is */ long: [.47, .164, 1.24], short: [.19, -.116, 1.06],
  /** angle of a limb slack and drawn, its tip, and the string behind the bow slack and drawn */ bend: [0, .245], tip: [.299, -.056], string: [-.091, -.306],
  /** share of the work that is winding. Then the bolts go in */ wound: .74, flag: [-.975, .38],
} as const;
export interface Bow { /** 0 slack, 1 drawn */ draw: number; /** how far its bolt is in */ loaded: number; /** the hook of the windlass is on the string */ hook: number }
const clamp = (x: number) => Math.max(0, Math.min(1, x)), ease = (x: number) => { const k = clamp(x); return k * k * (3 - 2 * k); };
const place = order.map((_, k) => order.indexOf(k)), PULL = 14;

/** Lays the crossbows higher or lower, each about the beam it lies on, and takes the ropes and chains at their butts along. They stay where they are at the windlass and the rails. */
export function tilted(name: string, tilt: number, m: THREE.Matrix4) {
  const s = Math.sin(tilt), c = Math.cos(tilt), lift = .08 * Math.abs(s);
  if (name.startsWith('bow')) { const y = CART.seat[+name.slice(3) < 5 ? 0 : 1], z = CART.z; return m.set(1, 0, 0, 0, 0, c, s, y + lift - c * y - s * z, 0, -s, c, z + s * y - c * z, 0, 0, 0, 1); }
  const tie = name === 'tie', top = (name[4] === '1' ? CART.seat[0] : CART.seat[1]) + (tie ? -.04 : .005), foot = tie ? 1.08 : name.endsWith('out') ? .71 : CART.axle[0] + .035, h = top - foot;
  const [y, z] = CART.butt, dy = (y * c + z * s + lift - y) / h, dz = (z * c - y * s - z) / h;
  return m.set(1, 0, 0, 0, 0, 1 + dy, 0, -dy * foot, 0, dz, 1, -dz * foot, 0, 0, 0, 1);
}
/** How far over the release lever is, in radians. */
export function leverAt(head: Pick<Playhead, 'idx' | 'body' | 'tick'>) {
  for (const e of head.idx.impacts.get(head.body.id) ?? []) { const age = head.tick - e.tick; if (e.type === (head.body.side === 'raid' ? 'impact' : 'fired') && e.power === FAN.bows && age >= -PULL && age < 80) return -.42 * ease((age + PULL) / PULL) * (1 - ease((age - 55) / 25)); }
  return 0;
}
/** Where every bow is at this moment, and how far over the release lever is. w is how far the engine is wound, 0 to 1. */
export function volleyState(w: number, head: Pick<Playhead, 'idx' | 'body' | 'tick'> | undefined, out: Bow[]): number {
  const drawn = clamp(w / CART.wound); let since = Infinity, lever = 0;
  if (head) for (const e of head.idx.impacts.get(head.body.id) ?? []) {
    if (e.type !== (head.body.side === 'raid' ? 'impact' : 'fired') || e.power !== FAN.bows) continue; const age = head.tick - e.tick; if (age < -PULL) break;
    since = age; lever = -.42 * ease((age + PULL) / PULL) * (1 - ease((age - 55) / 25));
  }
  for (let k = 0; k < FAN.bows; k++) {
    const b = out[k] ??= { draw: 0, loaded: 0, hook: 0 }, age = since - place[k] * FAN.gap;
    if (since < FAN.bows * FAN.gap + 24) { // going off: the string snaps home within three ticks and shivers
      b.draw = age < 0 ? 1 : age < 3 ? 1 - age / 3 : -.1 * Math.sin(age * 1.5) * Math.exp(-age / 7); b.loaded = age <= 0 ? 1 : 0; b.hook = 0;
    } else { b.draw = drawn; b.hook = w > .005 && w < CART.wound ? 1 : 0; b.loaded = ease((w - CART.wound - .023 * place[k]) / .05); }
  }
  return lever;
}

/** One steel limb, bent back a little, from its root to the right. */
export const limbKit = (k: Kit) => {
  const n = 5, at = (i: number) => { const t = i / n; return [.299 * t, -.056 * t * (.45 + .55 * t)] as const; };
  for (let i = 0; i < n; i++) {
    const [x, z] = at(i), [X, Z] = at(i + 1), h = .048 - .02 * (i / n), L = Math.hypot(X - x, Z - z);
    k.box(L + .006, h, .016, { s: 'iron', c: '#77777a', at: [(x + X) / 2, 0, (z + Z) / 2], r: [0, Math.atan2(z - Z, X - x), 0] }, .003);
  }
};
/** A bolt laid in its groove: point forward, two pale vanes, its butt at the string. */
export const quarrelKit = (k: Kit) => {
  k.pole(.0075, .0075, .37, 5, { s: 'wood', c: COL.sawn, at: [0, 0, .19], r: [Math.PI / 2, 0, 0] }).geo(new THREE.ConeGeometry(.02, .07, 4), { s: 'iron', c: COL.ironL, at: [0, 0, .395], r: [Math.PI / 2, 0, 0] });
  for (const r of [.5, -.5]) k.box(.05, .003, .1, { c: '#d9d0bb', at: [0, .003, .07], r: [0, 0, r] }, 0);
};
/** The plain cart, shown until its own model is there. */
export const volleyKit = (k: Kit) => {
  for (const s of [-1, 1]) {
    k.timber([s * .6, .7, .9], [s * .6, .7, -1.7], .13, { c: COL.sawnB }).timber([s * .6, .66, -.9], [s * .6, 0, -.93], .12, { c: COL.sawn }).timber([s * .44, .66, .38], [s * .44, 1.2, .38], .12, { c: COL.sawn });
    k.timber([s * .975, 1.12, .38], [s * .975, 2, .38], .16, { c: COL.sawn }).timber([s * .47, 1.13, .32], [s * .6, .76, -.14], .09, { c: COL.dark }).wheel(.52, .1, { at: [s * CART.wheel[0], CART.wheel[1], CART.wheel[2]] });
  }
  for (const y of CART.seat) k.timber([-1.16, y - .127, .38], [1.16, y - .127, .38], .15, { c: COL.sawnB });
  for (const z of [.82, .38, -.42, -.97]) k.timber([-.56, .7, z], [.56, .7, z], .1, { c: COL.dark });
  k.bar([-.62, .885, -.76], [.62, .885, -.76], .032, { s: 'wood', c: COL.dark }).bar([-.86, .56, .44], [.86, .56, .44], .035, { s: 'iron', c: COL.iron });
  CART.seat.forEach(y => CART.x.forEach((x, i) => { const nose = i % 2 ? .2 : .48; k.timber([x, y, CART.z - .47], [x, y, CART.z + nose], .08, { c: '#7a4326' }); }));
};
