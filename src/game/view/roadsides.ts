// Plant only the margins of the campaign yards. The wagons, bell, tactical
// grid and attack lanes need uninterrupted ground even on the lowest camera.
import { rise } from '../../sim/hills.ts';
import { Matrix4, Vector3, Mesh, Raycaster, type BufferGeometry } from 'three';
import { chapter, roadZ } from '../../sim/campaign.ts';
import { inRect, type Box, type Scenario } from '../../sim/model.ts';
import { hash } from '../../sim/math.ts';
import type { Tuft } from '../campaign/meadow.ts';
import type { Planting } from '../campaign/foliage.ts';
import { placeOf } from './places.ts';

// Stagger the Wolf Road sentries on the raised shelves. Keep the inner
// edge clear of the two braziers and the front free of overhanging crowns.
export function wolfTrees(s: Scenario): Matrix4[] {
  if (chapter(s.id) !== 6) return [];
  const trees: Matrix4[] = [];
  for (const { c, h } of s.terrain) {
    if (h[0] < 1) continue; // a standing stone, not a shelf
    const side = Math.sign(c[0]);
    for (const [i, [across, along]] of [[-0.45, -0.77], [0.37, -0.65], [0.64, -0.04], [-0.18, -0.16], [0.19, 0.34], [0.71, 0.69]].entries()) {
      const scale = 0.61 + 0.24 * hash(s.seed + side, i);
      trees.push(new Matrix4().makeRotationY(i * 2.4 + side)
        .scale(new Vector3(scale, scale, scale))
        .setPosition(c[0] + side * h[0] * across, c[1] + h[1] - 0.08, c[2] + h[2] * along));
    }
  }
  return trees;
}

// These are the same local coordinates as the ledges in World.installKit.
// Sample only at construction, so vines follow the lip from every view.
/** `crag` is the unit rock that every ledge is stretched from, or says where the front of each ledge is. */
export function ledgeIvy(s: Scenario, crag: BufferGeometry | ((t: Box) => (x: number, y: number) => number)): Planting[] {
  const result: Planting[] = [];
  const own = typeof crag === 'function' ? crag : null;
  const mesh = new Mesh(typeof crag === 'function' ? undefined : crag);
  const ray = new Raycaster();
  for (const t of s.terrain) {
    const { c, h, as } = t;
    if (as || h[1] < 1.1 || h[1] > 3 || Math.abs(c[0]) < 4) continue;
    const face = own?.(t) ?? ((x: number, y: number) => {
      ray.ray.origin.set((x - c[0]) / (2 * h[0]), (y - c[1]) / (2 * h[1]), 1);
      ray.ray.direction.set(0, 0, -1);
      const hit = ray.intersectObject(mesh, false)[0];
      return c[2] + (hit?.point.z ?? 0.46) * 2 * h[2] + 0.035;
    });
    const side = Math.sign(c[0]);
    for (const [tile, offset, width, rise] of [
      [1, -0.17, 0.89, 0.61],
      [0, 0.34, 0.87, 0.91],
    ]) {
      result.push({
        tile,
        x: c[0] + offset * h[0] * side,
        y: (1.91 - rise * 2) * h[1],
        z: c[2] + h[2],
        w: side * h[0] * width,
        h: rise * 2 * h[1],
        yaw: 0,
        face,
        tint: own ? 0x9db07e : 0xdbedac,
      });
    }
  }
  return result;
}

export function roadsides(s: Scenario, high: boolean, crag?: BufferGeometry): Planting[] {
  const n = chapter(s.id);
  const result: Planting[] = [];
  if (!n) return result;
  const plants = placeOf(s)?.plants;
  const rng = (i: number) => hash(s.seed, i);
  let seed = 13;
  const rand = () => rng(++seed);
  const wall = (tile: number, x: number, y: number, z: number, w: number, h: number, yaw = 0) => {
    result.push({ tile, x, y, z, w, h, yaw, tint: 0xd6eaba });
  };
  // On the raised shelves, keep the understory inside the stone lip.
  if (n === 6) {
    for (const { c, h } of s.terrain) {
      if (h[0] < 1) continue;
      for (let i = 0; i < (s.snow ? 14 : 55); i++) {
        const w = 0.44 + 0.63 * rand();
        const x = c[0] + (2 * rand() - 1) * (h[0] - 0.58 * w);
        const z = c[2] + (2 * rand() - 1) * (h[2] - 0.58 * w);
        const yaw = rand() * 6.28;
        if ((!high && i % 2) || inRect(s.build, x, z, w * 0.55) || Math.hypot(Math.abs(x) - 6.21, z - 1.68) < 0.74) continue;
        result.push({ x, y: c[1] + h[1] - 0.03, z, w, h: w * 0.64, yaw,
          tile: s.snow ? 11 : [11, 8, 14, 12, 11][i % 5], tint: plants?.tint ?? 0xadc0a2 });
      }
    }
  }
  if (crag && (n === 1 || n === 5)) result.push(...ledgeIvy(s, crag));
  // Keep mesh footprints clear of permanent high ground, including its
  // walkable edges. Surface ivy is attached to vertical stone faces only.
  const margin = (x: number, z: number, radius: number, count: number, size: number, species: number[]) => {
    for (let i = 0; i < count * (plants?.share ?? 1); i++) {
      const angle = rand() * Math.PI * 2,
        reach = radius * Math.sqrt(rand());
      const u = x + Math.cos(angle) * reach,
        v = z + Math.sin(angle) * reach * 0.67,
        w = size * (0.7 + 0.54 * rand());
      const tile = species[Math.floor(rand() * species.length)],
        yaw = rand() * Math.PI;
      const pad = w * 0.5;
      if (
        (!high && i % 2) ||
        Math.abs(v - roadZ) < 1.16 + pad ||
        Math.abs(u) > 10.31 - pad ||
        Math.abs(u) < 3.7 + pad ||
        (n === 2 && u < -6 + pad && v > -3.42 - pad && v < 1.37 + pad) ||
        inRect(s.build, u, v, pad) ||
        inRect(s.entry, u, v, pad) ||
        s.moats?.some((m) => inRect(m, u, v, pad)) ||
        s.terrain.some((b) => Math.abs(u - b.c[0]) < b.h[0] + pad && Math.abs(v - b.c[2]) < b.h[2] + pad) ||
        s.engines?.some((e) => Math.hypot(e.x - u, e.z - v) < 2.08 + pad)
      )
        continue;
      result.push({ tile, x: u, z: v, w, y: -0.105 * w, h: w * (tile === 7 ? 0.94 : 0.81), yaw, ...(plants?.tint && { tint: plants.tint }) });
    }
  };
  for (const side of [-1, 1]) {
    if (n === 1) {
      wall(0, side * 6.11, 1.41, -1.53, side * 2.34, 1.97);
      wall(1, side * 4.12, 1.71, -0.076, side * 1.04, 0.54);
      wall(2, side * 4.53, 1.37, -2.67, 1.78, 1.84, (-side * Math.PI) / 2);
    }
    if (n === 2) {
      wall(0, side * 3.5, -0.05, -0.194, -side * 1.73, 2.26);
      wall(1, side * 2.77, 1.76, -0.19, side * 1.42, 1.11);
    }
    if (n === 3) {
      wall(1, side * 7.41, 0.37, 1.775, side * 2.57, 0.84);
      wall(2, side * 5.83, -0.02, 1.783, side * 1.18, 1.15);
    }
    const mix = plants?.mix ?? (n === 5 ? [4, 10, 13, 12] : n === 3 ? [9, 11, 11, 15] : n === 2 ? [13, 5, 12, 15] : [6, 12, 12, 15, 13]);
    for (const z of [-5.9, -3.7, -1.2, 0.6, 2.22, 4.6, 6.74, 9.82, 11.24]) {
      margin(side * (8.97 + 0.43 * rand()), z, 1.46, 16, 1.29, mix);
    }
    margin(side * 6.4, n === 5 ? 1.58 : n === 3 ? 2.38 : 1.17, 1.83, 20, 1.15, mix);
    margin(side * 6.2, 6.15, 1.36, 12, 0.84, mix);
    if (n === 1 || n === 5) {
      for (const x of [6.78, 7.61, 8.42]) {
        margin(side * x, 1.93, 1.17, 13, 1.23, plants?.mix ?? (n === 1 ? [8, 12, 15] : [4, 10, 12]));
      }
    }
    if (n === 3) {
      for (const z of [2.45, 4.28, 5.78, 7.1]) margin(side * 6.02, z, 0.49, 8, 0.96, [9, 11, 15]);
    }
    for (const z of [-6.3, -3.03, 1.88, 5.2, 8.63, 10.37]) margin(side * 9.05, z, 1.11, 6, 1.78, plants?.mix ?? [8, 12, 14]);
    if ((n === 2 || n === 4) && s.moats?.length) {
      for (const z of [s.moats[0].z0 - 0.72, s.moats[0].z1 + 0.72])
        for (const x of [6.58, 7.68, 9]) margin(side * x, z, 0.72, 10, 1.48, [7, 7, 15, 12]);
    }
  }
  if (n === 5) {
    wall(0, 8.34, 1.08, -1.137, -1.21, 2.22);
    wall(2, 5.62, 1.01, -0.905, 1.96, 3.58);
    wall(1, 5.62, 3.7, -0.907, -1.28, 1.07);
  }
  return result;
}

/** Undergrowth for every yard outside the campaign: along both sides, at the foot of its ledges and on its moat banks. */
export function yardEdges(s: Scenario, high: boolean): Planting[] {
  const out: Planting[] = [], y = s.yard;
  if (chapter(s.id) || s.land === 'sea' || s.land === 'ice') return out;
  let seed = 13;
  const rand = () => hash(s.seed, ++seed);
  const clump = (x: number, z: number, spread: number, count: number, size: number, species: number[]) => {
    for (let i = 0; i < count; i++) {
      const u = x + (2 * rand() - 1) * spread, v = z + (2 * rand() - 1) * spread, w = size * (0.7 + 0.54 * rand()), pad = w / 2;
      const tile = species[Math.floor(rand() * species.length)], yaw = rand() * Math.PI;
      if (
        (!high && i % 2) ||
        u < y.x0 - 0.3 + pad || u > y.x1 + 0.3 - pad || v < y.z0 + pad || v > y.z1 - pad ||
        Math.hypot(u - s.bell[0], v - s.bell[2]) < s.ring + 0.8 + pad ||
        [s.build, s.entry, ...(s.moats ?? [])].some((m) => inRect(m, u, v, pad)) ||
        s.terrain.some((b) => Math.abs(u - b.c[0]) < b.h[0] + pad && Math.abs(v - b.c[2]) < b.h[2] + pad) ||
        s.engines?.some((e) => Math.hypot(e.x - u, e.z - v) < 2.08 + pad)
      ) continue;
      out.push({ tile, x: u, z: v, w, y: -0.105 * w, h: w * (tile === 7 ? 0.94 : 0.81), yaw });
    }
  };
  for (const [edge, inward] of [[y.x0, 1], [y.x1, -1]]) for (let z = y.z0 + 1; z < y.z1; z += 1.4 + 2.4 * rand()) clump(edge + inward * (0.5 + 1.3 * rand()), z, 0.6 + 0.9 * rand(), 6 + Math.floor(9 * rand()), 1.25, [6, 12, 15, 13, 8, 14]);
  for (const { c, h, as } of s.terrain) {
    if (as || h[1] < 1.1 || c[1] - h[1] > 0.1) continue;
    for (const side of [-1, 1]) {
      for (let x = c[0] - h[0]; x < c[0] + h[0]; x += 1.3) clump(x, c[2] + side * (h[2] + 0.6), 0.5, 4, 0.8, [12, 15, 11, 8]);
      for (let z = c[2] - h[2]; z < c[2] + h[2]; z += 1.3) clump(c[0] + side * (h[0] + 0.6), z, 0.5, 4, 0.8, [12, 15, 11, 8]);
    }
  }
  for (const m of s.moats ?? []) for (let x = m.x0; x <= m.x1; x += 1.2) for (const z of [m.z0 - 0.7, m.z1 + 0.7]) clump(x, z, 0.6, 5, 1.3, [7, 7, 15, 12]);
  return out;
}

// The convoy, entry, objective and build zone keep their existing short turf.
// On the flat margins the grass can grow taller, especially near water.
export function yardGrass(s: Scenario, high: boolean, path: (z: number) => number): Tuft[] {
  const n = chapter(s.id),
    out: Tuft[] = [];
  const blade = placeOf(s)?.blade;
  if ((s.land === 'sea' && !placeOf(s)?.meadow) || s.land === 'ice') return out;
  // Sow a wide castle yard more thinly, so it costs about the same as a small one.
  const step = (high ? 0.258 : 0.414) * Math.max(1, Math.sqrt(((s.yard.x1 - s.yard.x0) * (s.yard.z1 - s.yard.z0)) / 600));
  let seed = 100;
  const rand = () => hash(s.seed, ++seed);
  for (let u = s.yard.x0 + 0.22; u < s.yard.x1 - 0.22; u += step)
    for (let v = s.yard.z0 + 0.22; v < s.yard.z1 - 0.22; v += step) {
      const x = u + rand() * step,
        z = v + rand() * step;
      if (
        inRect(s.build, x, z, 0.43) ||
        inRect(s.entry, x, z, 0.4) ||
        (n && Math.abs(z - roadZ) < 1.42) ||
        Math.abs(x - path(z)) < 1.63 ||
        Math.hypot(x - s.bell[0], z - s.bell[2]) < s.ring + 0.76
      )
        continue;
      if (s.terrain.some((t) => t.as !== 'hill' && Math.abs(x - t.c[0]) < t.h[0] + 0.32 && Math.abs(z - t.c[2]) < t.h[2] + 0.32)) continue;
      if (s.moats?.some((m) => inRect(m, x, z, 0.38))) continue;
      if (s.engines?.some((e) => Math.hypot(x - e.x, z - e.z) < 2.43)) continue;
      if (n === 3 && Math.abs(x) > 6.35 && z < 8.1) continue;
      const bank = s.moats?.some((m) => inRect(m, x, z, 1.2));
      const dry = n === 3;
      const patch = 0.46 + 0.24 * Math.sin(x * 1.52 + z * 0.87) + 0.24 * Math.sin(z * 2.31 - x * 0.63);
      if (!bank && rand() > patch + 0.28) continue;
      if (s.snow && rand() > 0.07) continue; // only the odd dead tuft stands out of the snow
      const kind = s.snow ? 'dry' : bank ? 'bank' : dry ? 'dry' : patch < 0.25 ? 'lawn' : 'meadow';
      const height = (0.53 + rand() * 0.51) * (bank ? 1.69 : 0.59 + 0.57 * patch);
      const tint = blade ?? (bank ? 0x658835 : dry ? 0xa19046 : patch > 0.61 ? 0x69823a : 0x899644);
      out.push({ x, y: rise(s, x, z), z, dx: 0, dz: 0, height, kind, tint });
    }
  // Short turf on the grassy tops of the ledges. The campaign's carry towers and stone instead.
  if (!n) for (const { c, h, as } of s.terrain) if (!as && h[1] >= 1.1)
    for (let i = 0, count = Math.min(high ? 260 : 90, h[0] * h[2] * (high ? 22 : 8)); i < count; i++) {
      const x = c[0] + (2 * rand() - 1) * (h[0] - 0.3), z = c[2] + (2 * rand() - 1) * (h[2] - 0.3);
      if (!inRect(s.build, x, z, 0.43)) out.push({ x, y: c[1] + h[1], z, dx: 0, dz: 0, height: 0.4 + rand() * 0.4, kind: 'lawn', tint: rand() > 0.5 ? 0x69823a : 0x899644 });
    }
  return out;
}
