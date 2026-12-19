import * as T from 'three';
import { rng, creek } from './land.js';
import { stoneKit } from './stoneKit.js';

// x offset from stream axis, z, width, exposed height. The last two lie
// completely underwater. Both geometry and the river's wake use these points.
const riffle = [
  [0.56, 16.44, 0.78, 0.34],
  [-0.78, 17.1, 0.83, 0.42],
  [-0.45, 17.38, 0.47, 0.14],
  [0.86, 18.36, 0.54, 0.2],
  [0.12, 13.71, 0.44, 0.13],
  [-0.18, 16.53, 0.42, -0.09],
  [0.21, 17.48, 0.38, -0.15],
];
export function millContact(x, z, contact) {
  if (x < -25 || x > -18 || z < 12 || z > 20) return contact;
  for (const [offset, at, w, top] of riffle)
    if (top > 0) contact = Math.min(contact, Math.hypot(x - creek(at) - offset, (z - at) * 0.86) / (w * 0.73));
  return contact;
}

function details(place, parent, grade) {
  const rand = rng(68432);
  function rock(name, x, z, w, h, d, yaw = 0, base = grade(x, z) - h * 0.25, lean = 0) {
    place(parent, name, grade.surface, x, base, z, w, h, d, yaw, lean);
  }
  function debris(x, z, r, count, scale = 0.2) {
    for (let j = 0; j < count; j++) {
      const a = j * 2.4,
        radius = r * Math.sqrt(rand()),
        w = scale * (0.24 + rand());
      rock(
        'ridge_medium_' + ((j % 3) + 1),
        x + Math.sin(a) * radius,
        z + Math.cos(a) * radius * 0.59,
        w,
        w * (0.26 + 0.5 * rand()),
        w * 0.79,
        a,
      );
    }
  }
  function wall(x, z, columns, rows, size, ruin = 0) {
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < columns; i++) {
        if (j && j >= rows - ruin * (0.5 + 0.5 * Math.cos(i * 2.1))) continue;
        const at = x + (i + 0.22 * (j % 2)) * size,
          depth = z + size * 0.12 * (rand() - 0.5);
        rock(
          'ridge_big_' + (1 + ((i + j * 3) % 4)),
          at,
          depth,
          size * 1.26,
          size * 0.66,
          size * 0.85,
          ((j + i) % 2) * Math.PI + rand() * 0.18,
          grade(at, z) + size * (j * 0.375 - 0.15),
          rand() * 0.14 - 0.07,
        );
      }
  }
  return { rock, debris, wall };
}

export function valleyStones(kit, scene, contacts, h, low) {
  if (!kit.outcrops) return;
  const group = new T.Group(),
    owned = new Set();
  group.name = 'Millford and Hearth Abbey';
  scene.add(group);
  const { place, flush } = stoneKit(kit, (x) => (owned.add(x), x), contacts, low);
  const grade = Object.assign((x, z) => h(x, z), { surface: 'bank' });
  const { rock, debris, wall } = details(place, group, grade);
  for (const [i, [dx, z, w, top]] of riffle.entries()) {
    const x = creek(z) + dx,
      bottom = Math.min(top - 0.31, h(x, z) - 0.18);
    rock('moss_' + String(7 + i).padStart(2, '0'), x, z, w, top - bottom, w * 1.27, i * 2.31, bottom);
  }
  // Scoured banks where the wheel meets the race. Leave space for its paddles.
  for (const side of [-1, 1])
    for (let i = 0; i < 8; i++) {
      const z = 15.91 + i * 0.46,
        x = creek(z) + side * (1.44 + 0.12 * Math.sin(i * 5));
      rock(i % 2 ? 'moss_11' : 'moss_07', x, z, 0.87, 1.06 + 0.29 * Math.cos(i * 2), 0.94, i * 1.34, h(x, z) - 0.93);
    }
  grade.surface = 'lichen';
  for (const [x, z] of [
    [-25.4, 13.74],
    [-24.87, 16.48],
    [-23.89, 13.23],
    [-22.81, 16.67],
    [-20.14, 16.52],
  ]) {
    rock('moss_10', x, z, 1.22, 0.95, 0.87, z, h(x, z) - 0.47);
    debris(x, z, 0.79, 9, 0.41);
  }
  // The abbey cart runs east on z=21.9. Set the cemetery outside its track.
  for (const [i, x, z] of [
    [0, -39.22, 23.17],
    [1, -38.59, 23.24],
    [2, -39.73, 23.58],
    [3, -37.43, 22.99],
  ]) {
    const width = 0.39 + i * 0.027,
      height = 0.74 + 0.09 * (i % 3),
      yaw = 0.34 + i * 0.18;
    rock('slab', x, z, width, height, 0.21, yaw, h(x, z) - 0.117, (i - 1.5) * 0.096);
    rock('moss_09', x, z, width * 1.36, 0.21, 0.46, yaw);
    // Old cross-caps quarried from the same stone as the grave markers.
    if (i !== 2) {
      rock('ridge_medium_2', x, z, 0.116, 0.34, 0.11, yaw, h(x, z) + height - 0.24);
      rock('ridge_medium_1', x, z, 0.29, 0.083, 0.09, yaw, h(x, z) + height - 0.038);
    }
    debris(x, z, 0.32, 6, 0.16);
  }
  wall(-37.28, 23.08, 4, 3, 0.38, 1.86);
  wall(-40.6, 23.08, 3, 3, 0.4, 1.2);
  for (const [x, z] of [
    [-36.6, 4.03],
    [-38.41, 7.14],
    [-39.9, 5.28],
    [-36.21, 22.93],
  ]) {
    rock('moss_12', x, z, 0.53, 1.34, 0.46, 0.26, h(x, z) - 0.33, -0.12);
    debris(x, z, 0.5, 8);
  }
  flush();
  return {
    dispose() {
      group.removeFromParent();
      for (const o of owned) o.dispose();
    },
  };
}

// Flagstones laid around the coffin, including split pairs with a shared
// fracture. Sub-centimetre relief leaves feet and the moving door clear.
function paving(scene, own, maps) {
  const points = [],
    tex = [],
    shades = [],
    rand = rng(743);
  function tile(vertices, height) {
    const tone = 0.42 + rand() * 0.44;
    for (let i = 2; i < vertices.length; i++)
      for (const [x, z] of [vertices[0], vertices[i], vertices[i - 1]]) {
        points.push(x, height, z);
        tex.push(x * 0.076, z * 0.076);
        shades.push(tone, tone, tone);
      }
  }
  for (let j = 0; j < 10; j++)
    for (let i = -6; i < 6; i++) {
      const x = i * 0.98 + (j % 2) * 0.49,
        z = j * 0.71 - 3.56,
        b = x + 0.967,
        d = z + 0.694,
        cut = 0.025 + rand() * 0.09;
      const a = [
          [x, z + cut],
          [x + cut, z],
          [b - 0.033, z],
          [b, z + 0.05],
        ],
        c = [
          [b, d - cut],
          [b - cut, d],
          [x + 0.04, d],
          [x, d - 0.05],
        ];
      if (rand() < 0.27) {
        const start = [x, z + 0.24],
          end = [b, d - 0.12];
        tile([...a, end, start], 0.009);
        tile([[b, d - 0.109], ...c, [x, z + 0.253]], 0.006);
      } else tile([...a, ...c], 0.007 + rand() * 0.003);
    }
  const geo = own(new T.BufferGeometry());
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(tex, 2));
  geo.setAttribute('color', new T.Float32BufferAttribute(shades, 3));
  geo.computeVertexNormals();
  const mesh = new T.Mesh(
    geo,
    own(new T.MeshStandardMaterial({ ...maps, vertexColors: true, color: 0xb1a9a6, roughness: 0.76 })),
  );
  mesh.receiveShadow = true;
  scene.add(mesh);
}

export function roadStones({ scene, key, ending, stones, own, map, bank, hill, light }) {
  if (!['bridge', 'ropes', 'hut', 'camp', 'ash', 'gates', 'tomb2', 'tomb3', 'moor'].includes(key)) {
    stones.flush();
    return;
  }
  const group = new T.Group();
  group.name = 'Stonework: ' + key;
  scene.add(group);
  const span = key === 'bridge' || key === 'ropes';
  const grade = Object.assign((x, z) => (span ? bank(x, z) : key === 'gates' ? hill(x, z) : 0), { surface: 'fault' });
  const { rock, debris, wall } = details(stones.place, group, grade);
  if (key === 'hut') {
    grade.surface = 'snow';
    wall(-5.36, -0.6, 4, 5, 0.53, 1.3);
    wall(0.68, -1.06, 4, 5, 0.46, 1.6);
    rock('boulder', -4.02, -1.88, 2.23, 2.36, 1.72, -0.42);
    rock('slab', 1.12, -1.92, 1.85, 0.93, 1.21, 0.5);
    debris(-3.89, -0.43, 1, 13, 0.46);
    debris(0.77, -0.82, 0.8, 11, 0.26);
  } else if (span) {
    for (const side of [-1, 1]) {
      // Deep piers, pitched bands of sediment and a fan of scree at each toe.
      for (const z of [-0.29, -6.39]) {
        rock('ridge_big_1', side * 2.12, z, 2.43, 7.3, 3.64, 0.18, -7.54);
        rock('ridge_big_3', side * 2.19, z, 3.3, 1.67, 4.16, -0.15, -1.77, 0.06 * side);
        rock('slab', side * 2.12, z, 2.22, 0.78, 3.08, 0.02, -0.88);
        debris(side * 3.33, z, 1.74, 16, 1.21);
      }
      for (let i = 0; i < 6; i++) {
        const x = side * (6.42 + i * 0.84),
          z = -7.4 - i * 0.52;
        rock('ridge_big_' + (1 + (i % 4)), x, z, 4.74, 9.6 + i * 0.79, 4.69, i * 0.75, -7.5, 0.17 * side);
        for (let j = 0; j < 4; j++)
          rock(
            'ridge_medium_2',
            x - side * 0.84,
            z + 0.91,
            5.45,
            1.51,
            4.8,
            0.27,
            -5.5 + j * 1.84 + i * 0.64,
            0.21 * side,
          );
      }
      rock('boulder', side * 5.83, -2.7, 4.67, 6.71, 4.01, side * 0.3, -7.29);
      for (let i = 0; i < 10; i++) {
        const w = 0.12 + 0.13 * Math.sin(i * 2) ** 2;
        stones.place(
          group,
          'ridge_medium_2',
          'fault',
          side * (2.23 + 0.13 * Math.cos(i)),
          0.016,
          -1.19 - i * 0.32,
          w,
          w * 0.62,
          w * 0.93,
          i,
          0,
          -1,
          false,
        );
      }
    }
  } else if (key === 'moor') {
    grade.surface = 'peat';
    for (const [x, z, w, h, lean] of [
      [-2.15, -0.38, 0.68, 1.87, -0.19],
      [2.37, -1.32, 0.87, 2.18, 0.2],
      [1.81, 0.21, 0.56, 0.84, -0.34],
      [-3.18, -3.2, 1.13, 3.15, 0.18],
    ]) {
      rock('ridge_big_1', x, z, w, h, w * 0.68, x * 0.13, -0.23, lean);
      rock('moss_08', x, z + 0.16, w * 2, 0.13, w * 1.08, x, -0.073);
      debris(x, z, 0.74, 15, 0.23);
    }
    debris(0.48, 1.39, 0.8, 16, 0.19);
    debris(-1.27, 0.84, 0.63, 14, 0.21);
  } else if (key === 'ash') {
    grade.surface = 'soot';
    wall(1.78, -2.74, 5, 3, 0.53, 2.37);
    wall(-4.36, -1.48, 4, 3, 0.47, 1.5);
    wall(2.77, -0.73, 2, 5, 0.42, 1.8);
    rock('slab', 2.72, -0.47, 1.28, 0.5, 0.69, -0.55, -0.08, 0.24);
    debris(2.65, -0.69, 1, 26, 0.47);
    debris(-2.76, -0.79, 0.89, 14, 0.42);
  } else if (key === 'camp') {
    const z = ending ? -1.95 : -4.16;
    for (const side of [-1, 1]) {
      rock('ridge_big_3', side * 3.81, z + 1.45, 3.3, 0.58, 2.26, side * 0.28, -0.36, 0.08);
      rock('boulder', side * 5.31, z, 3.12, 2.36, 2.21, side * 0.7);
      debris(side * 3.45, z + 2, 1.47, 15, 0.42);
    }
    const cx = ending ? -2.27 : -2.31,
      cz = ending ? -0.03 : -1.73;
    grade.surface = 'soot';
    rock('ridge_medium_1', cx, cz, 1.04, 0.18, 1.06, 0, -0.1);
    for (let i = 0; i < 11; i++) {
      const a = (i * Math.PI * 2) / 11;
      rock(
        'ridge_big_' + (1 + (i % 4)),
        cx + 0.51 * Math.sin(a),
        cz + 0.51 * Math.cos(a),
        0.38,
        0.27 + 0.059 * Math.cos(i * 5),
        0.31,
        a,
      );
    }
    light(cx, cz, 0.105, 0.9);
  } else if (key === 'gates') {
    for (const side of [-1, 1]) {
      rock('slab', side * 6.68, -2.75, 5.48, 1.64, 3.25, side * 0.18, -0.87);
      for (let i = 0; i < 4; i++) {
        const x = side * (5.11 + i * 1.39),
          z = 0.36 + i * 0.35;
        rock('ridge_big_' + (1 + i), x, z, 3.26, 2.04 + i * 0.79, 3.39, 0.7 * i, -1.62 - i * 0.39, -0.14 * side);
      }
      debris(side * 4.91, -1.16, 1.08, 24, 0.64);
      debris(side * 1.41, -2.47, 0.52, 9, 0.36);
    }
  } else if (key === 'tomb2' || key === 'tomb3') {
    grade.surface = 'vein';
    paving(group, own, map.props?.pavingMaps);
    for (const side of [-1, 1]) {
      for (let j = 0; j < 5; j++) {
        rock(
          'ridge_big_' + ((j % 4) + 1),
          side * 2.45,
          -3.41,
          1.8,
          1.44,
          0.77,
          j * Math.PI,
          -0.24 + j * 0.86,
          0.09 * side,
        );
        rock(
          'ridge_big_' + ((j % 4) + 1),
          side * 4.83,
          -2.96,
          2.9,
          1.8,
          1.53,
          j * 0.15,
          -0.25 + j * 0.96,
          0.12 * side,
        );
      }
      rock('slab', side * 2.52, -3.28, 2.34, 1.15, 0.92, 0.02, 3.6);
      debris(side * 3.61, -2.27, 0.92, 14, 0.34);
    }
  }
  stones.flush();
}
