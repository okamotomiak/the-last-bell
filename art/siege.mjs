// node art/siege.mjs <directory with the four original segmented GLBs>
// Part numbers follow their scene traversal order (zero based). Bake corrections
// once. Rigid groups share a single atlas and a single instance palette.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import * as T from 'three';
import { read } from './tripo-source.mjs';
import { pack } from './packed-mesh.mjs';
const out = 'public/siege';
mkdirSync(out, { recursive: true });
const V = (...xyz) => new T.Vector3(...xyz);
const ease = (x) => T.MathUtils.smoothstep(x, 0, 1);
for (const [name, count] of Object.entries({ catapult: 60, trebuchet: 60, ram: 44, tower: 80 })) {
  const src = read(join(process.argv[2], name + '.glb')),
    box = new T.Box3();
  if (src.length !== count) throw Error('Wrong segmentation: ' + name);
  for (const m of src) box.union(new T.Box3().setFromArray(m.p));
  const mid = box.getCenter(V()),
    size = box.getSize(V()).z;
  for (const m of src) {
    for (let i = 0; i < m.p.length; i += 3) V().fromArray(m.p, i).sub(mid).divideScalar(size).toArray(m.p, i);
    const bounds = new T.Box3().setFromArray(m.p);
    m.c = bounds.getCenter(V());
    m.d = bounds.getSize(V());
  }
  const index = [],
    xyz = [],
    uv = [],
    bones = [],
    blend = [],
    groups = [],
    tiles = new Map();
  function add(label, bit, ids, fit, accept = () => true) {
    let group = groups.find((g) => g.label === label);
    if (!group) {
      group = { label, bit, ids: [] };
      groups.push(group);
    }
    const k = groups.indexOf(group);
    for (const id of ids) {
      const m = src[id],
        used = new Map();
      group.ids.push(id);
      if (!tiles.has(id)) tiles.set(id, []);
      for (let i = 0; i < m.idx.length; i += 3) {
        if (!accept(m, m.idx[i], m.idx[i + 1], m.idx[i + 2])) continue;
        for (let j = i; j < i + 3; j++) {
          const a = m.idx[j];
          if (!used.has(a)) {
            used.set(a, xyz.length / 3);
            const p = V().fromArray(m.p, 3 * a);
            xyz.push(...fit(p, id, m));
            tiles.get(id).push(uv.length);
            uv.push(m.uv[2 * a], m.uv[2 * a + 1]);
            bones.push(k, 0, 0, 0);
            blend.push(255, 0, 0, 0);
          }
          index.push(used.get(a));
        }
      }
    }
  }
  function wheels(id, x, y, z, width) {
    for (const side of [-1, 1])
      for (const end of [-1, 1]) {
        const r = y * 2;
        add('wheel' + (side < 0 ? 'L' : 'R') + (end < 0 ? 'B' : 'F'), end === 1 ? 4 : 0, [id], (p, i, { c, d }) => {
          p.sub(c).divide(d);
          return name === 'tower'
            ? [side * (x + p.z * width), p.y * r + y, end * z - side * p.x * r]
            : [side * (x + p.x * width), p.y * r + y, end * z + side * p.z * r];
        });
      }
  }
  if (name === 'catapult') {
    // Keep the cup with its arm. Discard the baked cord, corrupt wheels and
    // floating hubs, then replicate the one complete wheel on both axles.
    wheels(1, 0.762, 0.37, 0.85, 0.205);
    const point = (x, y, z) => V(-3.01 * x, 0.37 + 2.73 * (y + 0.154), -2.67 * (z + 0.042));
    add('arm', 1, [12, 13, 14, 34, 40], ({ x, y, z }) => {
      const h = z + 0.242,
        py = y + 0.067,
        c = Math.cos(0.374),
        s = Math.sin(0.374);
      return [-3.28 * x, 2.593 * (h * c + py * s), 3.05 * (py * c - h * s)];
    });
    add('drum', 0, [10, 11, 17, 20, 31], ({ x, y, z }, id, { c }) => {
      const u = point(x, y, z).sub(point(0, -0.037, 0.258));
      if (id === 10) return [-0.595 - (x - c.x) * 1.31, (y - c.y) * 1.34, -(z - c.z) * 1.34];
      if (id === 31) return [-0.203 - (x - c.x) * 1.42, (y - c.y) * 1.12, -(z - c.z) * 1.14];
      if (id === 11) return [-x * 1.73, (y - c.y) * 0.84, -(z - c.z) * 0.91];
      return [u.x * 0.86, u.y * 0.745, u.z * 0.76];
    });
    const frame = ({ x, y, z }, id) => {
      const u = point(x, y, z);
      if ([25, 27, 47, 58].includes(id)) {
        const t = ease((y + 0.143) / 0.082);
        u.y -= 0.113 * t;
        u.z -= 0.34 * t + 0.055;
      }
      if (id === 6) u.y -= 0.147 * (1 - ease((Math.abs(x) - 0.073) / 0.055));
      return u.toArray();
    };
    [
      [0, 30, 29],
      [2, 22, 28],
      [4, 8, 9, 26, 36, 55],
      [6, 7, 42],
      [25, 47, 58],
      [27, 49],
      [33, 23],
      [35, 37],
      [16, 39, 45, 48],
      [38, 46, 50, 51],
      [18, 54],
      [43, 59, 24],
    ].forEach((ids, i) => add('brace' + i, 0, ids, frame));
  }
  if (name === 'ram') {
    wheels(3, 0.708, 0.36, 1.2, 0.16);
    const frame = ({ x, y, z }) => [-5.18 * x, 0.46 + (y + 0.115) * 3.85, -4.29 * (z + 0.039)];
    // Cut the single hide sheet down its ridge. Rigid chain fragments are
    // replaced in the renderer with suspension pinned to the moving log.
    for (const sign of [-1, 1])
      add('roof' + sign, 1, [0], frame, (m, a, b, c) => sign * (m.p[a * 3] + m.p[b * 3] + m.p[c * 3]) >= 0);
    // Overlap the three log cuts under the chain collars.
    add('log', 2, [4, 5, 13], ({ x, y, z }, id) => [
      -3.72 * x,
      (y + 0.02) * 3.15,
      -4.31 * (id === 13 ? (z + 0.039) * 1.38 - 0.039 : z) + 0.025,
    ]);
    [
      [2, 18],
      [28, 29, 30, 33],
      [32, 43],
      [1, 31],
      [7, 37],
      [12, 21],
      [14, 16],
      [17, 19, 35],
      [20, 27],
      [24, 26, 36],
      [25, 39],
      [15],
    ].forEach((ids, i) => add('brace' + i, i < 3 ? 1 : 0, ids, frame));
  }
  if (name === 'tower') {
    // Part 0 is the back ladder AND a wheel. Rebuild its rungs in the open
    // aisle. The leading face is protected by removable hide panels.
    wheels(1, 1.08, 0.4, 0.792, 0.215);
    const frame = ({ x, y, z }) => [
      -3.36 * z,
      y < -0.52 ? 0.58 + 2 * (y + 0.52) : 0.58 + 2.88 * (y + 0.52),
      2.47 * (x + 0.195),
    ];
    add('bridge', 1, [3], (p, id, { c, d }) => {
      p.sub(c).divide(d);
      return [-p.z * 1.92, (p.x + 0.5) * 2.05, -p.y * 0.116];
    });
    // Vertical boards cover only the enemy side. The deck, back ladder and
    // both sides stay accessible and the cover has its own damage bit.
    for (let j = 0; j < 4; j++)
      add('screen' + j, 2, [3], (p, id, { c, d }) => {
        p.sub(c).divide(d);
        return [0.48 * (j - 1.5) - p.z * 0.465, 2.04 + p.x * 2.87, 1.12 - p.y * 0.065];
      });
    const top = [[6, 31, 60, 44, 78, 79], [38, 30, 46], [14, 72], [24, 35, 32, 75], [26], [12]];
    top.forEach((ids, i) => add('top' + i, 1, ids, frame));
    [
      [5, 11, 74],
      [9, 36, 40],
      [28, 63],
      [27, 61],
    ].forEach((ids, i) => add('face' + i, 0, ids, frame));
    [
      [8, 49],
      [13, 16],
      [10, 15],
      [17, 25],
      [33, 34, 58, 68, 70],
      [7, 18, 54],
      [19, 48, 53, 71, 76, 77],
      [20, 29, 50, 55, 69, 73],
      [21, 23, 45, 51],
      [22, 37, 43, 57],
      [39, 62],
      [47, 52],
    ].forEach((ids, i) => add('frame' + i, 0, ids, frame));
  }
  if (name === 'trebuchet') {
    // The source beam runs diagonally across the A-frame. Express each
    // half along +Y about its trunnion before driving the game's pivot.
    const beam = ({ x, y, z }) => {
      const h = (y - 0.096) * 0.37 - (z - 0.219) * 0.929;
      return [(x - 0.003) * 4.48, h * (h > 0 ? 4.55 : 4.85), ((y - 0.096) * 0.929 + (z - 0.219) * 0.37) * 4.6];
    };
    add('tip', 1, [32, 21, 40], beam);
    add('spar', 1, [43, 22, 19, 56, 2], beam);
    const box = ({ x, y, z }) => [x * 6.9, (y - 0.045) * 4.47, (z - 0.404) * 5.1];
    [[0], [17], [7, 25, 57], [29, 58, 59], [35, 38, 53, 54], [30, 34, 41, 51]].forEach((ids, i) =>
      add(i < 2 ? 'stone' + i : 'box' + i, 1, ids, box),
    );
    const frame = ({ x, y, z }) => [x * 8.07, 0.14 + 6.47 * (y + 0.35), 5.32 * (z - 0.22)];
    // The winding wheel is fixed to a transverse axle, the sling uses
    // live rope segments and the old painted straps would cross the beam.
    add('drum', 0, [9, 10, 31], (p, id, { c }) => {
      p.sub(c);
      return id === 10 ? [p.z * 3 + 0.96, p.y * 7, p.x * 7] : [p.x * 5.4, p.y * 4.5, p.z * 4.5];
    });
    [
      [3, 14, 42],
      [5, 15, 39],
      [4, 24, 36, 55],
      [6, 33, 50],
      [8, 16],
      [12, 20],
      [27, 44, 47],
      [18, 49, 52],
      [28, 48],
      [11, 13, 45],
      [23, 26, 46],
      [37],
    ].forEach((ids, i) => add('brace' + i, 0, ids, frame));
  }
  if (groups.length > 32 || xyz.length / 3 > 65535) throw Error('Palette or index overflow');
  // Fill a single padded atlas, with more pixels for large plates and beams.
  const width = 1536,
    layers = [];
  for (const [i, [id, vertices]] of [...tiles].sort(([a], [b]) => src[b].idx.length - src[a].idx.length).entries()) {
    const n = i < 3 ? 512 : i < 15 ? 256 : 128,
      j = i < 3 ? i : i < 15 ? i - 3 : i - 15;
    const left = (j * n) % width,
      top = (i < 3 ? 0 : i < 15 ? 512 : 1024) + Math.floor((j * n) / width) * n;
    const input = await sharp(src[id].tex)
      .resize(n - 8, n - 8, { fit: 'fill' })
      .extend({ top: 4, left: 4, right: 4, bottom: 4, extendWith: 'copy' })
      .png()
      .toBuffer();
    layers.push({ input, left, top });
    for (const k of vertices) {
      uv[k] = (left + 4 + uv[k] * (n - 8)) / width;
      uv[k + 1] = (top + 4 + uv[k + 1] * (n - 8)) / width;
    }
  }
  const tex = await sharp({ create: { width, height: width, channels: 3, background: '#493729' } })
    .composite(layers)
    .png()
    .toBuffer();
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  g.computeBoundingBox();
  await pack(out, name, g, g.attributes.normal.array, uv, bones, blend, index, tex, 1152, { groups, count });
  console.log(
    name,
    groups.length,
    index.length / 3,
    'replaced at fit',
    src
      .map((_, i) => i)
      .filter((i) => !tiles.has(i))
      .join(','),
  );
}
