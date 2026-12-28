// The map, Rapier and replay use the same numbered stones. A bearing is the
// fraction of the stone's bed resting on a particular stone in the row below.
import { bottom, deep, top, type Bay } from './masonry.ts';
import type { Box, Scenario, V3 } from './model.ts';
import { hash } from './math.ts';

export interface Ashlar {
  key: number;
  c: V3;
  dims: V3;
  yaw: number;
  role: 'block' | 'ring' | 'deck' | 'merlon';
  bearing: [number, number][];
}
export const joint = 0.018;
export const taper = 0.6;
export function stones(b: Bay): Ashlar[] {
  const out: Ashlar[] = [],
    t = b.boxes[0],
    [x, , z] = t.c,
    [a, , d] = t.h;
  const put = (c: V3, dims: V3, yaw = 0, role: Ashlar['role'] = 'block', bearing: Ashlar['bearing'] = []) => {
    const stone = { key: out.length, c, dims, yaw, role, bearing };
    out.push(stone);
    return stone;
  };
  const wall = (box: Box, z0: number, depth: number, crown: boolean, lo = bottom(box), side = false) => {
    const length = box.h[side ? 2 : 0] * 2,
      start = box.c[side ? 2 : 0] - length / 2;
    const n = Math.max(1, Math.round(length / 1.18)),
      w = length / n;
    const rows = Math.max(1, Math.round((top(box) - lo) / 0.62)),
      h = (top(box) - lo) / rows;
    let bed: Ashlar[] = [];
    for (let row = 0; row < rows + Number(crown); row++) {
      const cap = row === rows,
        next: Ashlar[] = [],
        offset = row % 2 && !cap ? 0.5 : 0;
      for (let j = 0; j < n + offset; j++) {
        const left = start + Math.max(0, j - offset) * w,
          right = start + Math.min(n, j + 1 - offset) * w;
        const width = (right - left) * (cap ? 0.58 : 1),
          u = (right + left) / 2;
        const y = lo + row * h + (cap ? 0.31 : h / 2);
        const bearing: Ashlar['bearing'] = [];
        for (const lower of bed) {
          const v = lower.c[side ? 2 : 0],
            half = lower.dims[0] / 2;
          const overlap = Math.min(u + width / 2, v + half) - Math.max(u - width / 2, v - half);
          if (overlap > 0.001) bearing.push([lower.key, overlap / width]);
        }
        next.push(
          put(
            side ? [z0, y, u] : [u, y, z0],
            [width, cap ? 0.62 : h, depth],
            side ? Math.PI / 2 : 0,
            cap ? 'merlon' : 'block',
            bearing,
          ),
        );
      }
      bed = next;
    }
  };
  if (b.kind === 'wall') {
    if (deep(b.source[0])) for (const box of b.boxes) {
      const layers = box.as === 'wall' ? 2 : 1, depth = (box.h[0] * 2) / layers;
      for (let i = 0; i < layers; i++) wall(box, box.c[0] - box.h[0] + (i + 0.5) * depth, depth, box.as === 'parapet', bottom(box), true);
    } else for (const box of b.boxes) {
      const layers = box.as === 'wall' ? 2 : 1,
        depth = (box.h[2] * 2) / layers;
      for (let i = 0; i < layers; i++) wall(box, box.c[2] - box.h[2] + (i + 0.5) * depth, depth, box.as === 'parapet');
    }
  } else if (b.kind === 'parapet') {
    // The terrace is permanent rock. Only the courses above it are exposed.
    wall(t, z, d * 2, true, Math.max(b.base, b.crown - 0.78));
  } else if (b.kind === 'tower') {
    const n = Math.max(10, Math.round((2 * Math.PI * a) / 0.98)),
      step = (2 * Math.PI) / n;
    const r = a * Math.cos(step / 2),
      inner = r * taper,
      width = 2 * r * Math.tan(step / 2);
    const rows = Math.round((b.crown - b.base) / 0.62),
      h = (b.crown - b.base) / rows;
    for (let row = 0; row < rows; row++)
      for (let j = 0; j < n; j++) {
        const yaw = (j + 0.5 * (row % 2)) * step,
          mid = (r + inner) / 2;
        const below = (row - 1) * n,
          other = (j + n + (row % 2 ? 1 : -1)) % n;
        put(
          [x + mid * Math.sin(yaw), b.base + (row + 0.5) * h, z + mid * Math.cos(yaw)],
          [width, h, r - inner],
          yaw,
          'ring',
          row
            ? [
                [below + j, 0.5],
                [below + other, 0.5],
              ]
            : [],
        );
      }
    const rim = out.slice(-n);
    // Flat spanning stones close the hollow shaft, bearing at both ends.
    const strips = Math.ceil((inner * 2) / 0.72),
      pitch = (inner * 2) / strips;
    for (let i = 0; i < strips; i++) {
      const dz = -inner + (i + 0.5) * pitch,
        half = Math.sqrt(inner ** 2 - (Math.abs(dz) + pitch * 0.38) ** 2);
      const ends = [-1, 1].map((s) =>
        rim.reduce((p, q) => {
          const dist = (o: Ashlar) => Math.hypot(o.c[0] - x - s * half, o.c[2] - z - dz);
          return dist(p) < dist(q) ? p : q;
        }),
      );
      put(
        [x, b.crown - h / 2, z + dz],
        [2 * half, h, pitch],
        0,
        'deck',
        ends.map((o) => [o.key, 0.5]),
      );
    }
    for (const o of rim)
      if (o.key % 2 === 0 || t.roof) {
        const height = t.roof ? 1.84 : 0.92;
        put([o.c[0], b.crown + height / 2, o.c[2]], [width * 0.77, height, Math.min(0.46, r - inner)], o.yaw, 'merlon', [
          [o.key, 1],
        ]);
      }
  } else if (b.kind === 'keep' || b.kind === 'abbey') {
    const depth = 0.82,
      keep = b.kind === 'keep';
    const source = b.source[0];
    const left = Math.abs(x - a - (source.c[0] - source.h[0])) < 1e-6,
      right = Math.abs(x + a - (source.c[0] + source.h[0])) < 1e-6;
    // Round flanking towers occupy the outer ends of the keep.
    const cut = keep ? 1.6 : 0;
    const edge = a - (left || right ? cut / 2 : 0),
      mid = x + ((Number(left) - Number(right)) * cut) / 2;
    const face: Box = { c: [mid, t.c[1], z], h: [edge, t.h[1], d] };
    for (const sign of [-1, 1]) wall(face, z + sign * (d - depth / 2), depth, keep);
    const side: Box = { ...t, h: [a, t.h[1], d - depth] };
    if (left) wall(side, mid - edge + depth / 2, depth, keep, b.base, true);
    if (right) wall(side, mid + edge - depth / 2, depth, keep, b.base, true);
  }
  return out;
}

/** The colours of the cut stone in each country. */
export const STONE: Record<NonNullable<Scenario['land']>, string[]> = {
  gorge: ['#8e8d88', '#9a9890', '#84847f', '#a19d92'],
  sea: ['#c9b48f', '#bda782', '#d3c09c', '#b49e7b'],
  ice: ['#a9cfe2', '#93bfd8', '#bcdcea', '#83b2cf'],
};
export const stoneColor = (land: Scenario['land'], index: number, key: number) =>
  STONE[land ?? 'gorge'][Math.floor(hash(index * 31, key) * 4)];

export function stoneBox(o: Ashlar): Box {
  const [w, h, d] = o.dims,
    c = Math.abs(Math.cos(o.yaw)),
    s = Math.abs(Math.sin(o.yaw));
  return { c: o.c, h: [(c * w + s * d) / 2, h / 2, (s * w + c * d) / 2] };
}
