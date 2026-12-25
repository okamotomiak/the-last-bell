import * as T from 'three';
import { noise, rng, road, ss } from './land.js';
import { woodland } from './woodland.ts';

type Height = (x: number, z: number) => number;

// Fields follow the valleys, in small groups with shared headlands. Extents
// are half-widths in the local frame. The first six are in the burned march.
const plots = [
  [-35.4, 8.2, 3.4, 2.6, -0.19],
  [-36, 12.8, 2.7, 1.66, -0.19],
  [-31, 5.6, 2.4, 1.72, 0.15],
  [-27.5, 7.7, 1.87, 2.85, 0.19],
  [-29.9, 9, 1.48, 1.4, 0.22],
  [-38.4, 4.5, 2.4, 1.15, -0.31],
  [-16.6, 8.2, 2.94, 1.85, -0.14],
  [-12.8, 10.35, 1.68, 2.44, -0.16],
  [-25.8, 20.9, 2.51, 1.31, 0.39],
  [-29.7, 22.9, 2.38, 2.61, 0.39],
  [-32.8, 24.4, 1.04, 2.19, 0.39],
  [-28.6, 26.3, 1.89, 0.84, 0.39],
  [-7.3, 27.8, 2.71, 1.87, -0.19],
  [-3.4, 26.7, 1.02, 1.97, -0.19],
  [1.9, 25.3, 3.32, 1.54, 0.04],
  [2.8, 28.4, 4.1, 1.16, 0.04],
  [11.6, 13.1, 1.82, 3.81, 0.18],
  [14.8, 12.4, 1.04, 2.8, 0.18],
  [31.3, 7.7, 1.55, 2.59, -0.24],
  [37.6, 11.6, 2.72, 1.42, 0.32],
  [-41.2, 24.2, 2.77, 1.39, 0.14],
  [-41.4, 27.2, 2.76, 1.13, 0.14],
];

// Bake relief, strip farming and grove shade into the existing terrain grid.
// No terrain vertices or simulation heights are moved.
export function atlasPaint(g: T.PlaneGeometry, wins: number) {
  const { position: p, normal, layer } = g.attributes;
  const dim = g.parameters.widthSegments + 1,
    half = (dim - 1) / 2;
  const scale = (dim - 1) / g.parameters.width;
  // Per vertex: relief, contact shade, cultivated fraction and crop colour (-1 for ash).
  const data = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    if (Math.abs(x) > 92 || Math.abs(z) > 92) continue;
    // Sheltered cuts remain cool. Convex spurs catch the sun.
    let relief = 0;
    for (const d of [2, 6, 15]) {
      const mean = (p.getY(i + d) + p.getY(i - d) + p.getY(i + d * dim) + p.getY(i - d * dim)) * 0.25;
      relief += ((p.getY(i) - mean) * scale) / d;
    }
    data[i * 4] = T.MathUtils.clamp(relief, -0.85, 0.72);
  }

  function paint(cx: number, cz: number, r: number, stamp: (i: number, x: number, z: number) => void) {
    const a = (cx - r) * scale + half,
      b = (cz - r) * scale + half;
    for (let j = Math.max(0, Math.ceil(b)); j <= Math.min(dim - 1, b + 2 * r * scale); j++)
      for (let k = Math.max(0, Math.ceil(a)); k <= Math.min(dim - 1, a + 2 * r * scale); k++) {
        const i = j * dim + k;
        stamp(i, p.getX(i) - cx, p.getZ(i) - cz);
      }
  }
  plots.forEach(([cx, cz, w, h, theta], n) => {
    const c = Math.cos(theta),
      s = Math.sin(theta);
    paint(cx, cz, w + h + 1, (i, x, z) => {
      const u = x * c - z * s,
        v = z * c + x * s;
      const d = Math.max(Math.abs(u) - w, Math.abs(v) - h) + noise(x * 1.15, z) * 0.11;
      const clear = ss(0.86, 0.98, normal.getY(i)) * ss(0.24, 0.82, p.getY(i)) * (1 - layer.getX(i));
      const weight = ss(0.16, -0.28, d) * clear;
      if (weight > data[i * 4 + 2]) {
        data[i * 4 + 2] = weight;
        data[i * 4 + 3] = wins >= 3 && n < 6 ? -1 : ((n * 7) % 11) / 10;
      }
      if (n % 3 && d < 0.48) data[i * 4 + 1] = Math.max(data[i * 4 + 1], 0.43 * clear * ss(0.38, 0, Math.abs(d - 0.08)));
    });
  });
  g.setAttribute('countryside', new T.BufferAttribute(data, 4));
  return (x: number, z: number, r: number) => {
    // Soft shade cast away from the sun (-41, 51, 31).
    paint(x + 0.43 * r, z - 0.35 * r, r * 1.45, (i, u, v) => {
      const d = ((u * u + v * v) * 0.84 + 0.69 * u * v) / (r * r);
      data[i * 4 + 1] = Math.max(data[i * 4 + 1], 0.84 * ss(1.1, 0.02, d));
    });
  };
}

// Extra small trees fill out the canopy at map scale. Clusters share a
// species and autumn colour. Individual stems use the existing canopy atlas.
export function coppices(h: Height, low: boolean, trunks: number[][]) {
  const random = rng(15309);
  const trees: T.Matrix4[] = [];
  const taken = new Set<number>();
  const cell = (x: number, z: number) => Math.round(x * 1.45) + 512 * Math.round(z * 1.45);
  for (const [x, z] of trunks) taken.add(cell(x, z));
  const groves = [
    [-44, 13, 5, 3],
    [-42, 8, 4, 2],
    [-38, 1, 5, 2],
    [-30, 1, 3, 1.7],
    [-24, 4, 4, 2],
    [-17, 4, 5, 1.8],
    [-10, 5, 3, 2],
    [-4, 5, 5, 1.8],
    [-43, 22, 3, 2],
    [-36, 23, 3, 1],
    [-32, 21, 2, 1],
    [-26, 24, 2, 3],
    [-18.4, 23, 2, 3],
    [-14, 26, 2.5, 2],
    [-11, 21, 2, 2],
    [10.5, 7, 6, 2.5],
    [-47, 28, 7, 4],
    [-37, 31, 5, 3],
    [-15, 34, 5, 5],
    [5, 34, 6, 3],
    [13, 20, 3, 2],
  ];
  const safe = (x: number, z: number) =>
    !(Math.abs(x) < 10 && z > 6 && z < 23) &&
    !(Math.abs(x + 28) < 3.2 && Math.abs(z - 3.5) < 2.8) &&
    !(Math.abs(x + 39) < 3 && Math.abs(z - 19) < 2.4) &&
    !(Math.abs(x + 22) < 6 && Math.abs(z - 15) < 5) &&
    !(Math.abs(x + 33) < 3.1 && Math.abs(z + 15) < 3.4) &&
    !(Math.abs(x + 19) < 6 && Math.abs(z + 27) < 5.4) &&
    !(Math.abs(x - 22) < 8 && Math.abs(z + 26) < 3.7) &&
    !(Math.abs(x - 24) < 5 && Math.abs(z - 16) < 4.7) &&
    !(Math.abs(x - 36) < 6 && Math.abs(z - 7) < 5.5);
  for (let n = 0; n < 235; n++) {
    const [a, b, rx, rz] = groves[n] ?? [random() * 114 - 57, random() * 66 - 38, 1.6 + random() * 4, 1.6 + random() * 3];
    if (n >= groves.length && b > -4 && a > -42 && a < 11 && b < 30) continue;
    const count = Math.round(rx * rz * (b < -4 ? 2.7 : 2));
    for (let i = 0; i < count; i++) {
      const angle = random() * Math.PI * 2,
        r = Math.sqrt(random());
      const x = a + Math.cos(angle) * r * rx,
        z = b + Math.sin(angle) * r * rz;
      const y = h(x, z),
        key = cell(x, z),
        size = random();
      if ((low && i % 2) || taken.has(key) || y < 0.26 || y > 10 || road(x, z) < 1.16 || !safe(x, z)) continue;
      if (Math.abs(y - h(x + 0.46, z)) > 0.48 || Math.abs(y - h(x, z - 0.46)) > 0.48) continue;
      const height = (0.22 + 0.23 * size) * (1.13 - r * 0.28) * (z < -4 ? 1.17 : 0.86);
      const width = height * (z < -4 ? 1.23 : 1.8);
      trees.push(
        new T.Matrix4()
          .makeRotationY(angle)
          .scale(new T.Vector3(width, height, width))
          .setPosition(x, y - 0.11, z),
      );
      taken.add(key);
    }
  }
  return trees;
}

export function atlasGrove(
  scene: T.Scene,
  ground: T.PlaneGeometry,
  h: Height,
  trunks: number[][],
  canopy: T.Texture | null,
  low: boolean,
  wins: number,
  altitude: T.IUniform<number>,
) {
  const shade = atlasPaint(ground, wins);
  for (const [x, z] of trunks) shade(x, z, 1.06);
  if (!canopy) return;
  const trees = coppices(h, low, trunks);
  for (const { elements: e } of trees) shade(e[12], e[14], e[5] * 2.95);
  return woodland(scene, trees, canopy, false, altitude);
}

// One batched flock over the low western valley. The inner wing drives
// the stroke, with a delayed flex at the wrist and a gliding phase.
export function flyway() {
  const geometry = new T.BufferGeometry();
  const vertices: number[] = [],
    colors: number[] = [];
  function face(a: number[], b: number[], c: number[], light: number) {
    vertices.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) colors.push(light, light * 0.94, light * 0.81);
  }
  for (const side of [-1, 1]) {
    const shoulder = [0, 0.02, -0.12],
      tail = [0, 0, 0.19],
      wrist = [side * 0.22, 0.044, -0.13];
    const elbow = [side * 0.21, 0.04, 0.028],
      tip = [side * 0.4, 0.005, 0.076],
      neck = [0, 0, -0.21];
    face(shoulder, tail, wrist, 0.86);
    face(tail, wrist, elbow, 0.49);
    face(elbow, wrist, tip, 0.07);
    face(neck, tail, [side * 0.053, 0.07, 0.05], 1.35);
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const material = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
  const phase = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.phase = phase;
    shader.vertexShader =
      'uniform float phase;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float id=float(gl_InstanceID);
      float beat=phase*(10.5+id*.15)+id*2.1;
      float glide=smoothstep(-.55,.35,sin(phase*1.4+id*.43));
      float angle=.14+.82*sin(beat-abs(position.x)*1.7)*glide;
      transformed.y+=sin(angle)*abs(position.x);
      transformed.x*=cos(angle);
    `,
      );
  };
  const flock = new T.InstancedMesh(geometry, material, 7);
  flock.name = 'Greywater geese';
  flock.frustumCulled = false;
  flock.raycast = () => {};
  const bird = new T.Object3D();
  return {
    flock,
    tick(time: number, aerial: number) {
      flock.visible = aerial > 0.2;
      if (!flock.visible) return;
      phase.value = time;
      for (let i = 0; i < flock.count; i++) {
        const sign = i % 2 ? -1 : 1,
          row = Math.ceil(i / 2);
        const angle = time * 0.152 - row * 0.055 + 0.32;
        const rx = 13 + row * sign,
          rz = 12.5 + row * sign;
        bird.position.set(
          -23 - rx * Math.sin(angle),
          8.6 + 2.5 * ss(0.4, 1, -Math.sin(angle)) + 0.36 * Math.cos(time * 1.44 + i) + 0.13 * row,
          11 - rz * Math.cos(angle),
        );
        bird.rotation.set(0.02, Math.PI / 2 + angle, -0.13 + 0.07 * Math.sin(angle * 5 + i), 'YXZ');
        bird.scale.setScalar(aerial * (1.05 + 0.1 * Math.sin(i)));
        bird.updateMatrix();
        flock.setMatrixAt(i, bird.matrix);
      }
      flock.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      flock.removeFromParent();
      flock.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
