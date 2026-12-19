import { ford, road, rng } from './land.js';

// Wall positions refer to the outer face of each permanent stone course.
// The climbing leaves on the towers wrap around the drum.
export function stonework(cloister) {
  const beds = [];
  function wall(tile, x, y, z, w, h, yaw = 0) {
    beds.push({ tile, x, y, z, w, h, yaw, tint: 0xc4ddb1 });
  }
  function drum(x, y, z, radius, yaw, span, h) {
    const r = radius * 1.08;
    beds.push({
      tile: 0,
      x: x + r * Math.sin(yaw),
      y,
      z: z + r * Math.cos(yaw),
      w: span * r,
      h,
      yaw,
      bend: span,
      tint: 0xd4efa7,
    });
  }
  drum(-8, 3.01, 21, 1.05, -0.14, 2.41, 3.35);
  drum(-2.95, 3.01, 21, 0.84, -0.05, 2.1, 2.62);
  drum(8, 3.01, 21, 1.05, 0.79, 2.18, 3.1);
  drum(2.95, 3.01, 21, 0.84, 0.12, 1.94, 2.89);
  wall(2, -6.24, 3.01, 21.622, 1.19, 2.53);
  wall(0, -3.74, 3.05, 21.625, -0.69, 1.82);
  wall(1, -0.74, 4.45, 21.39, 2.14, 1.21);
  wall(3, 0.88, 3.01, 21.4, 2.65, 2.23);
  wall(0, -1.11, 3.03, 21.399, 1.7, 1.64);
  wall(0, -8.41, 3.05, 17.44, 2.79, 2.51, -Math.PI / 2);
  wall(1, -8.405, 4.23, 12.59, 3.09, 1.39, -Math.PI / 2);
  wall(0, -20.77, 0.22, 13.25, 1.54, 2.1);
  wall(1, -20.73, 1.26, 13.26, 1.59, 1.01);
  drum(-40.64, 1.6, 19.65, 0.76, 0.51, 2.81, 2.96);
  wall(0, -37.71, 1.59, 20.05, -1.47, 1.85);
  wall(2, -39.66, 1.59, 20.06, 1.05, 1.76);
  if (cloister) {
    wall(1, -37.51, 2.61, 21.124, 1.12, 0.78);
    wall(1, -35.48, 2.72, 21.12, -0.96, 0.69);
    wall(2, -35.079, 1.62, 21.121, 0.67, 1.72);
    wall(2, -37.91, 1.62, 21.121, 0.72, 1.67);
  }
  return beds;
}

// Work from small, irregular groups. No shared random stream with the trees,
// carts, cast or simulation. Each location culls as a separate mesh.
export function vergeBeds(h, low, wins) {
  const rand = rng(25874);
  const city = [],
    mill = [],
    fields = [],
    abbey = [],
    bank = [];
  const patch = (target, tiles, x, z, radius, count, size, shore = false, scorched = false) => {
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2,
        r = radius * Math.sqrt(rand());
      const u = x + Math.cos(a) * r,
        v = z + Math.sin(a) * r * 0.77;
      const y = h(u, v),
        w = size * (0.66 + 0.56 * rand());
      const yaw = rand() * Math.PI,
        tile = tiles[Math.floor(tiles.length * rand())];
      if ((scorched && i % 5 > 1) || (low && i % 2) || y < (shore ? 0.022 : 0.155) || road(u, v) < 0.61 + w * 0.24) continue;
      // Space for the actors, the handoff, the axle and both processions.
      if (
        (u > -33.5 && u < -26.5 && v > 8.34 && v < 10) ||
        (u > -42 && u < -35 && v > 21.21 && v < 22.68) ||
        (u > -24.7 && u < -17.3 && v > 14.18 && v < 15.88) ||
        (u > -7 && u < -3 && v > 21.76 && v < 23.32) ||
        (Math.abs(u + 35) < 1.25 && v < 3)
      )
        continue;
      // Sink the root line on slopes, but reject a clump that would span a cliff.
      const d = 0.31 * w;
      const bottom = Math.min(y, h(u - d, v), h(u + d, v), h(u, v - d), h(u, v + d));
      if (y - bottom > w * 0.225) continue;
      const width = tile === 9 ? w * 0.72 : w;
      target.push({
        tile,
        x: u,
        y: (bottom + y) * 0.5 - width * 0.095,
        z: v,
        w: width,
        h: width * (tile === 4 || tile === 14 ? 1 : 0.87),
        yaw,
        tint: tile === 9 ? 0xebffff : undefined,
      });
    }
  };
  for (const [x, z, r] of [
    [-7.35, 22.24, 0.77],
    [-2.16, 22.09, 0.86],
    [-0.51, 21.88, 0.66],
    [2.39, 22.03, 1],
    [7.38, 22.22, 1],
    [-8.98, 17.14, 1.6],
    [-9.48, 21.92, 1.18],
    [-8.26, 24.83, 1.75],
    [1.4, 24.8, 1.62],
    [-4.1, 16.82, 0.9],
    [3.47, 16.21, 0.92],
  ]) {
    patch(city, [12, 15, 12, 13], x, z, r, 11, 0.91);
    patch(city, [8, 8, 12, 5], x, z, r, 6, 1.34);
  }
  for (const [x, z, r] of [
    [-40.34, 20.64, 0.88],
    [-38, 20.61, 0.69],
    [-37.71, 21.05, 0.61],
    [-36.06, 20.85, 0.71],
    [-35.13, 20.48, 0.96],
    [-39.25, 22.99, 1.07],
    [-41.92, 18.72, 1.44],
    [-38.88, 16.58, 1.17],
    [-34.41, 21.07, 0.91],
  ]) {
    patch(abbey, [4, 10, 10, 12], x, z, r, 10, 0.87);
    patch(abbey, [13, 10, 5, 15], x, z, r, 8, 0.69);
  }
  for (const [x, z] of [
    [-25.17, 13.64],
    [-24.83, 16.35],
    [-19.07, 13.56],
    [-18.69, 16.67],
    [-16.29, 13.92],
    [-22.27, 18.62],
    [-21.55, 10.47],
    [-19.53, 11],
    [-18.41, 12.58],
    [-26.1, 16.66],
  ]) {
    patch(mill, [13, 13, 8, 12, 15], x, z, 1.23, 16, 1.05);
    patch(mill, [4, 10, 5, 13], x, z, 1.39, 10, 0.82);
  }
  for (let z = 8; z < 23; z += 0.24) {
    if (z > 13.55 && z < 16.3) continue;
    const creek = -22 + Math.sin((z - 15) * 0.31) * 1.8;
    for (const sign of [-1, 1]) {
      let x = creek;
      for (let j = 0; j < 40 && h(x, z) < 0.06; j++) x += sign * 0.1;
      patch(mill, [7, 15, 15, 12], x, z, 0.32, 3, 1.02, true);
    }
  }
  for (const [x, z] of [
    [-35, 8],
    [-34.5, 10.57],
    [-33.87, 11.8],
    [-32.87, 7.36],
    [-31.55, 7.58],
    [-30.51, 7.96],
    [-29.28, 8.25],
    [-27.3, 7.9],
    [-30.79, 10.25],
    [-29, 10.54],
    [-28.16, 6.21],
    [-29.82, 5.21],
    [-32.34, 10.68],
    [-35.14, 5.49],
  ]) {
    patch(fields, wins >= 3 ? [11] : [9, 11, 11, 13, 15, 15, 11], x, z, 1.11, 17, wins >= 3 ? 0.72 : 0.94, false, wins >= 3);
  }
  for (let x = -43; x < -27; x += 0.29) {
    for (const sign of [-1, 1]) {
      let z = ford(x);
      for (let j = 0; j < 70 && h(x, z) < 0.09; j++) z += sign * 0.1;
      patch(bank, [7, 15, 15], x, z, 0.36, 3, 1.08, true);
      patch(bank, [6, 12, 13, 12], x, z + sign * (0.47 + 0.59 * rand()), 0.55, 3, 0.94);
    }
  }
  // Broken hedges frame woodland clearings, away from the actors.
  for (const [area, sites] of [
    [
      city,
      [
        [-9.69, 21.31],
        [-9.82, 16.93],
        [-11.46, 20.45],
        [4.21, 23.18],
        [9.11, 21.86],
      ],
    ],
    [
      mill,
      [
        [-24.8, 12.18],
        [-23.92, 17.67],
        [-19.1, 12.7],
        [-26.6, 14.04],
        [-17.37, 14.07],
        [-20.86, 18.34],
      ],
    ],
    [
      fields,
      [
        [-35.85, 9.24],
        [-34.21, 12.43],
        [-31.75, 4.11],
        [-28.65, 4.35],
        [-27.08, 11.46],
      ],
    ],
    [
      abbey,
      [
        [-40.82, 20.05],
        [-42.04, 19.85],
        [-37.26, 16.63],
        [-34.52, 18.63],
        [-34.42, 21.12],
      ],
    ],
    [
      bank,
      [
        [-40.7, 1.31],
        [-38.84, 2.37],
        [-38.71, -8.3],
        [-31.17, -8.4],
        [-31.89, 2.1],
        [-29.88, -7.93],
      ],
    ],
  ])
    for (const [x, z] of sites) {
      patch(area, [8, 14, 14], x, z, 1.08, 5, 1.85);
      patch(area, [8, 12, 15], x, z, 1.83, 11, 1.12);
    }
  return [city, mill, fields, abbey, bank];
}
