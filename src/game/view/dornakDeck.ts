// The platform on a Dornak's back. Alive it is one piece on a bone of its own. When it bursts that piece gives way to the loose
// boards and posts it was made of, each with a bone of its own, hidden until then.
import * as T from 'three';
import { hash } from '../../sim/math.ts';
import { DECK } from '../../sim/dornak.ts';
import type { Body } from './beastRig.ts';

/** How high the rail stands over the floor. It was modelled at the height of a shin, and whoever stood behind it seemed to stand on top of it. */
export const HIGH = .6;
/** Loose pieces: the middle and half extents of each at rest, over the middle of the floor. */
export const PARTS: { at: T.Vector3; half: T.Vector3 }[] = [];
const part = (x: number, y: number, z: number, w: number, h: number, l: number) => { PARTS.push({ at: new T.Vector3(x, y, z), half: new T.Vector3(w / 2, h / 2, l / 2) }); };
for (let i = 0; i < 6; i++) { const x = (i - 2.5) * .25, cut = [0, .3, 0, -.25, .1, 0][i]; if (cut) { part(x, 0, .49 + cut / 2, .22, .045, .94 - cut); part(x, 0, -.49 + cut / 2, .22, .045, .94 + cut); } else part(x, 0, 0, .22, .045, 1.86); }
for (const s of [1, -1]) { part(s * .74, .2, .44, .045, .19, .98); part(s * .74, .42, -.3, .045, .17, 1.24); part(0, .24, s * .95, 1.42, .2, .045); for (const z of [.9, 0, -.9]) part(s * .74, .3, z, .1, .62, .1); }
export const BOARD = PARTS.map((_, i) => 'board' + i);

/** Finds the platform among the pieces of the model, raises its rail, and adds the boards it comes apart into. */
export function breakable({ geometry: g, userData: d }: Body) {
  if (d.joints.includes('deck') || !d.deck) return;
  const pos = g.attributes.position, idx = Array.from(g.index!.array), n = pos.count, key = new Map<string, number>(), up: number[] = [], of = new Int32Array(n), root = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < n; i++) { const k = `${Math.round(pos.getX(i) * 2e3)},${Math.round(pos.getY(i) * 2e3)},${Math.round(pos.getZ(i) * 2e3)}`; let j = key.get(k); if (j === undefined) { j = up.length; up.push(j); key.set(k, j); } of[i] = j; }
  for (let t = 0; t < idx.length; t += 3) { up[root(of[idx[t]])] = root(of[idx[t + 1]]); up[root(of[idx[t + 1]])] = root(of[idx[t + 2]]); }
  // what stands free of the body and wholly under or above the floor is platform. The straps stay on the beast
  const low = new Map<number, number>(); for (let i = 0; i < n; i++) { const r = root(of[i]); low.set(r, Math.min(low.get(r) ?? 9, pos.getY(i))); }
  const deck = d.joints.length, floor = DECK + .05, tall = DECK + HIGH, wood: number[] = []; let top = 0;
  for (let i = 0; i < n; i++) if (low.get(root(of[i]))! >= 2) { wood.push(i); top = Math.max(top, pos.getY(i)); }
  // each board is a box with its long side along the grain of the floor's planks in the picture
  const made: number[][] = [], add: number[] = [], P = new T.Vector3();
  PARTS.forEach((o, b) => {
    const h = o.half.toArray(), long = h.indexOf(Math.max(...h)), from = (hash(b, 5) - .5) * .6, mid = [o.at.x, DECK + o.at.y, d.deck![2] + o.at.z];
    for (let k = 0; k < 3; k++) for (const s of [1, -1]) {
      const u = (k + 1) % 3, v = (k + 2) % 3, base = n + made.length;
      for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const q = [0, 0, 0]; q[k] = s * h[k]; q[u] = a * h[u]; q[v] = c * h[v]; const x = .05 + q[long] / h[long] * .38, z = .45 + from + (long === u ? q[v] : long === v ? q[u] : a * h[u]);
        P.fromArray([0, 0, 0]).setComponent(k, s); made.push([...q.map((w, i) => w + mid[i]), P.x, P.y, P.z, .76 - .0755 * z - .025 * x, .634 - .0235 * z + .0745 * x, deck + 1 + b]);
      }
      add.push(...(s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map(i => base + i));
    }
  });
  const at: Record<string, number> = { position: 0, normal: 3, uv: 6 };
  for (const [name, a] of Object.entries(g.attributes)) {
    const w = a.itemSize, all = new T.BufferAttribute(new (a.array.constructor as Float32ArrayConstructor)((n + made.length) * w), w, a.normalized); all.array.set(a.array);
    made.forEach((q, j) => { for (let k = 0; k < w; k++) all.setComponent(n + j, k, name === 'skinIndex' ? k ? 0 : q[8] : name === 'skinWeight' ? k ? 0 : 1 : q[at[name] + k]); });
    for (const i of wood) {
      if (name === 'skinIndex' || name === 'skinWeight') for (let k = 0; k < w; k++) all.setComponent(i, k, k ? 0 : name === 'skinIndex' ? deck : 1);
      if (name === 'position' && a.getY(i) > floor) all.setY(i, floor + (a.getY(i) - floor) * (tall - floor) / (top - floor));
    }
    g.setAttribute(name, all);
  }
  g.setIndex([...idx, ...add]);
  const spine = d.joints.indexOf('spine2'), bone = (name: string, x: number, y: number, z: number) => { d.joints.push(name); d.parents.push(spine); d.rest.push(x, y, z); };
  bone('deck', 0, DECK, d.deck[2]); PARTS.forEach((o, i) => bone(BOARD[i], o.at.x, DECK + o.at.y, d.deck![2] + o.at.z));
}
