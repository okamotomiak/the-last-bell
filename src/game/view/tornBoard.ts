// The broken ends of sawn timber: boards, beams and the great blocks that walls are made of. In metres across the grain, so that a splinter is as thick on a block as on a board.
// A cap is made for one section, one end and one side it was struck from. It lies in the timber's own frame: x runs out along the grain from 0, where the whole wood ends, to 1 or -1,
// y and z are those of the timber. So the weathered faces can carry on the picture of the timber they stand on: see kinds 5 and 6 in timberSkin.ts.
import * as T from 'three';
import { hash } from '../../sim/math.ts';
import type { How } from '../../sim/tears.ts';
import { FREE, KIND } from './timberSkin.ts';

export interface Section { how: How; /** the end at +x */ high: boolean; /** thickness, y */ thick: number; /** width, z */ wide: number; /** how many boards lie side by side in it */ boards: number; /** 1: struck on +y, -1: on -y, 2: on +z, -2: on -z */ from: number }
const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x)), ease = (x: number) => { const u = clamp(x); return u * u * (3 - 2 * u); }, mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** Smooth noise from 0 to 1 over the section. */
const noise = (y: number, z: number, seed: number) => { const i = Math.floor(y), j = Math.floor(z), u = ease(y - i), v = ease(z - j), at = (a: number, b: number) => hash((i + a) * 57 + seed, (j + b) * 131 + seed * 3); return mix(mix(at(0, 0), at(1, 0), u), mix(at(0, 1), at(1, 1), u), v); };

/** How far a cap reaches, in metres, for the thinner side of a section. */
export function reachOf(how: How, thin: number) {
  return how === 'bend' ? Math.min(.95, .24 + .55 * thin) : how === 'axe' ? Math.min(.85, .07 + .62 * thin) : how === 'fire' ? Math.min(.7, .12 + .5 * thin) : Math.min(.7, .12 + .36 * thin);
}
/** The side a board was struck on. A thin one has only its two broad sides. */
export function struck(side: number, thick: number, wide: number) {
  const y = Math.cos(side), z = Math.sin(side); return thick < .5 * wide || Math.abs(y) / thick >= Math.abs(z) / wide ? (y < 0 ? -1 : 1) : z < 0 ? -2 : 2;
}

export function tornBoard({ how, high, thick, wide, boards, from }: Section) {
  const pos: number[] = [], nor: number[] = [], what: number[] = [], col: number[] = [], out = high ? 1 : -1, seed = (high ? 11 : 37) + Math.round(thick * 40) * 3 + Math.round(wide * 40);
  type P = [number, number, number]; const A = new T.Vector3(), B = new T.Vector3(), N = new T.Vector3();
  /** `o` is a point on the outer side of the face, `old` the board whose weathered face it is, `light` goes with the corners. */
  const face = (ps: P[], light: number[], old: number, id: number, away: P) => {
    for (let i = 1; i + 1 < ps.length; i++) {
      const t = [0, i, i + 1]; A.fromArray(ps[t[1]]).sub(N.fromArray(ps[0])); B.fromArray(ps[t[2]]).sub(N); N.crossVectors(A, B); if (N.lengthSq() < 1e-14) continue;
      if (N.x * away[0] + N.y * away[1] + N.z * away[2] < 0) { N.negate(); t.reverse(); } N.normalize();
      for (const k of t) { pos.push(...ps[k]); nor.push(N.x, N.y, N.z); col.push(light[k], light[k], light[k]); if (old >= 0) what.push(KIND.skin, (old + .5) / boards - .5, boards > 1 ? old : FREE); else what.push(KIND.torn, 0, id); }
    }
  };
  const thin = Math.min(thick, wide), /* no more than some hundred fibres, however great the block */ cell = Math.max(.034 + .036 * thin, Math.sqrt(thick * wide / 600)), reach = reachOf(how, thin), per = Math.max(2, Math.round(wide / boards / cell)), nz = per * boards, ny = Math.max(how === 'bend' || how === 'crush' ? 3 : 4, Math.round(thick / cell));
  // one grid of crooked lines for everybody, so that no gap shows between two fibres; straight where two boards meet and along the faces
  const grid = (j: number, i: number): [number, number] => [(j / ny - .5 + (j % ny ? (hash(j * 31 + i, seed) - .5) * .62 / ny : 0)) * thick, (i / nz - .5 + (i % per ? (hash(j * 17 + i, seed + 5) - .5) * .62 / nz : 0)) * wide];
  /** 1 on the side that was struck, -1 on the far one; and -1 to 1 along that side */
  const over = (y: number, z: number): [number, number] => Math.abs(from) === 1 ? [from * y * 2 / thick, z * 2 / wide] : [Math.sign(from) * z * 2 / wide, y * 2 / thick];
  const lump = Math.max(.11, .24 * thin), root = -.05 / reach;

  if (how === 'bend' || how === 'crush') {
    const tip: number[] = [], neck: number[] = [], at = (j: number, i: number) => j * nz + i;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nz; i++) {
      const y = ((j + .5) / ny - .5) * thick, z = ((i + .5) / nz - .5) * wide, [u, v] = over(y, z), r = hash(at(j, i), seed + 1), r2 = hash(at(j, i), seed + 2), board = Math.floor(i / per), group = noise(y / lump + 40, z / lump + 40 + board * 7, seed) - .5;
      let h: number, taper: number;
      if (how === 'bend') { // long on one half where it is short on the other; most of it parts in bundles, and some fibres are drawn out of them
        const low = .2 + .42 * ease(.5 - (u * .72 + v * .4) * .66); h = (high ? low : .82 - low) + .5 * group + (r > .8 ? .34 * r2 + .08 : .16 * (r - .5)); taper = (r > .8 ? 7 : 2 + 3 * r2) * cell / reach;
      } else { h = .34 + .3 * (1 - u) / 2 + .62 * group + (r > .84 ? .26 * r2 + .06 : .2 * (r - .5)); taper = (r > .84 ? 4 : .8 + 1.4 * r2) * cell / reach; }
      h = clamp(h, .1, 1); tip.push(h); neck.push(Math.max(.03, h - Math.min(taper, h * .8)));
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nz; i++) {
      const c = at(j, i), h = tip[c], m = neck[c], sides = [[j, i, j, i + 1, -1, 0], [j, i + 1, j + 1, i + 1, 0, 1], [j + 1, i + 1, j + 1, i, 1, 0], [j + 1, i, j, i, 0, -1]], q = [grid(j, i), grid(j, i + 1), grid(j + 1, i + 1), grid(j + 1, i)];
      const mid: [number, number] = [(q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4], r = (k: number) => hash(c * 7 + k, seed + 9);
      // where the point sits over the fibre, and how blunt it is each way: fibres end in chisels more than in needles
      const edge = [j === 0, i === nz - 1, j === ny - 1, i === 0], aim: [number, number] = [mix(mid[0], q[r(1) > .5 ? 0 : 2][0], .7 * r(2)), mix(mid[1], q[r(3) > .5 ? 0 : 2][1], .7 * r(4))];
      if (edge[0] || edge[2]) aim[0] = q[edge[0] ? 0 : 2][0]; if (edge[1] || edge[3]) aim[1] = q[edge[3] ? 0 : 2][1];
      const blunt = how === 'bend' ? [.1 + .25 * r(5), .1 + .45 * r(6)] : [.35 + .4 * r(5), .35 + .4 * r(6)];
      // beaten wood spreads like a worn brush
      const fray = how === 'crush' ? .35 * cell : .12 * cell, dy = fray * (mid[0] / thick * 2 + (r(7) - .5)), dz = fray * (mid[1] / wide * 2 + (r(8) - .5));
      const top = q.map(([y, z], k): P => [out * clamp(h - .22 * Math.min(h - m, .3) * r(10 + k), 0, 1), mix(aim[0], y, blunt[0]) + dy, mix(aim[1], z, blunt[1]) + dz]), shoulder = q.map(([y, z]): P => [out * m, y, z]), foot = q.map(([y, z]): P => [out * root, y, z]), board = Math.floor(i / per);
      const tone = (how === 'crush' ? .86 : .96) * (.84 + .3 * r(9)), id = Math.floor(r(14) * 60);
      for (let e = 0; e < 4; e++) {
        const f = (e + 1) % 4, [, , , , sy, sz] = sides[e], nj = j + sy, ni = i + sz, other = edge[e] ? -1 : neck[at(nj, ni)], away: P = [0, sy, sz], skin = edge[e] ? board : -1;
        if (edge[e]) face([foot[e], foot[f], shoulder[f], shoulder[e]], [1, 1, 1, 1], board, 0, away);
        else if (other < m) { const from = Math.max(root, other - .02), low = q.map(([y, z]): P => [out * from, y, z]), dark = tone * .42; face([low[e], low[f], shoulder[f], shoulder[e]], [dark, dark, tone * .86, tone * .86], -1, id, away); }
        const bare = skin < 0 || r(20 + e) > .84, l = bare ? [tone * .8, tone * .8, tone * 1.06, tone * 1.06] : [1, 1, 1, 1];
        face([shoulder[e], shoulder[f], top[f], top[e]], l, bare ? -1 : skin, id, away);
      }
      face(top, [tone, tone, tone, tone].map(x => x * 1.1), -1, id, [out, 0, 0]);
    }
  } else {
    // one broken surface: hewn in strokes from one side, or eaten away by fire
    const stroke = .16, tall = (y: number, z: number, j: number, i: number) => {
      const [u, v] = over(y, z); if (how === 'fire') { const rho = Math.max(Math.abs(u), Math.abs(v)); return clamp((.95 - .6 * rho ** 2.2) * (.62 + .5 * noise(y / .09, z / .09, seed)) + .06 * (hash(j * 41 + i, seed) - .5), .05, 1); }
      // flat cuts, one below the other, each a little askew to the next; the last fibres on the far side tore when it fell
      const along = Math.abs(from) === 1 ? wide : thick, deep = Math.abs(from) === 1 ? thick : wide, down = (1 - u) / 2, lane = Math.floor(v * along / 2 / .3 + 50.3), row = Math.floor(down * deep / .24 + .5 * (lane % 2)), chip = hash(row + 50, lane + seed), k = Math.min(1, thin / .5);
      if (u < -.84) return clamp(.74 + .2 * hash(j * 13 + i, seed + 3));
      return clamp(.05 + .7 * down + k * (.07 * (chip - .5) + .12 * (hash(row, lane + seed + 9) - .5) * (v * along / 2 / .3 + 50.3 - lane - .5)) + .008 * (hash(j * 13 + i, seed + 3) - .5), .03, .84);
    };
    const p = (j: number, i: number): P => { const [y, z] = grid(j, i), h = tall(y, z, j, i), slim = how === 'fire' ? 1 - .16 * h : 1; return [out * h, y * slim, z * slim]; };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nz; i++) {
      const q = [p(j, i), p(j, i + 1), p(j + 1, i + 1), p(j + 1, i)], id = Math.floor(hash(Math.round(j / 3) * 9 + Math.round(i / 3), seed) * 60), tone = (.94 + .14 * hash(j * nz + i, seed + 4)) * (how === 'axe' ? 1.04 : .6); face(q, [tone, tone, tone, tone], -1, id, [out, 0, 0]);
      for (const [e, on, away] of [[0, j === 0, [0, -1, 0]], [1, i === nz - 1, [0, 0, 1]], [2, j === ny - 1, [0, 1, 0]], [3, i === 0, [0, 0, -1]]] as [number, boolean, P][]) if (on) {
        const a = q[e], b = q[(e + 1) % 4], g = [grid(j, i), grid(j, i + 1), grid(j + 1, i + 1), grid(j + 1, i)], f = (k: number): P => [out * root, ...g[k]]; face([f(e), f((e + 1) % 4), b, a], [1, 1, 1, 1], Math.floor(i / per), 0, away);
      }
    }
  }
  const g = new T.BufferGeometry(), n = pos.length / 3, put = (k: string, a: number[] | Float32Array, size: number) => g.setAttribute(k, new T.BufferAttribute(new Float32Array(a), size)), surf = new Float32Array(n * 4); for (let i = 0; i < n; i++) surf[i * 4] = 1;
  put('position', pos, 3); put('normal', nor, 3); put('aOff', new Float32Array(n * 3), 3); put('aWood', what, 3); put('aS', surf, 4); put('aCol', col, 3); put('uv', new Float32Array(n * 2), 2);
  return g;
}
