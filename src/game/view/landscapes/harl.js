// Harl's Ford: open fields on both sides of a river, two shallow crossings, and Mardek's camp on the far bank.
import * as T from 'three';
import * as K from './kit.js';

const { sin, abs, max, hypot, floor } = Math;
const { smooth, noise, fbm, ridge, inside, roadbed, rng, at } = K;

// In the battle the river is three stretches of deep water with level ground between them.
const line = (x) => 6.4 + smooth(10.4, 40, abs(x)) * (x > 0 ? 8 : -6.4) + 0.25 * sin(x * 0.6) * smooth(10, 13, abs(x));
const deep = (x) => max(1 - smooth(1.7, 2.3, abs(x)), smooth(6.5, 7.1, abs(x)));
const wide = (x) => 1.05 + 0.9 * smooth(10, 26, abs(x));
const bed = (x, z) => 1 - smooth(wide(x) - 0.45, wide(x) + 0.25, abs(z - line(x)) + 0.12 * noise(x * 1.3, z * 1.3));
/** Level over the whole field, and down the road that the King's Riders come in by. */
export function height(x, z) {
  const f = inside(x, z, -10.5, 10.5, -10.5, 13, 16),
    R = hypot(x, z),
    level = max(inside(x, z, -10.4, 10.4, -10, 19, 3), inside(x, z, -5, 5, 10, 60, 3), roadbed(x, z)),
    b = bed(x, z);
  const hills = (1 - f) * (1.9 * fbm(x * 0.05 + 3, z * 0.05) + 0.9) + smooth(30, 80, R) * (3 + 13 * ridge(x * 0.016, z * 0.016 + 2));
  return (max(hills, 0) * (1 - b) + 0.05 * fbm(x * 0.8, z * 0.8)) * (1 - level) - b * (0.05 + 1.1 * deep(x));
}
function paint(x, z) {
  const b = bed(x, z),
    ford = 1 - deep(x),
    track = (c, w) => 1 - smooth(w, w + 1.1, abs(x - c - 0.35 * sin(z * 0.6)));
  return {
    mud:
      max(
        0.85 * (1 - smooth(0.5, 1.5, abs(z + 8.75))),
        0.75 * max(track(-4.4, 0.7), track(4.4, 0.7)) * smooth(-1.5, 3, z) * (1 - smooth(24, 34, z)),
        0.5 * inside(x, z, -3.4, 3.4, -0.5, 1.6, 1.4),
        0.7 * b,
      ) +
      0.08 * noise(x, z),
    gravel: max((0.72 + 0.35 * noise(x * 1.7, z * 1.7)) * ford * smooth(0.12, 0.6, b), 0.6 * smooth(0.02, 0.2, b) * (1 - smooth(0.5, 0.9, b))),
    dark: 0.75 * smooth(0.3, 0.9, b),
  };
}

export function build(kit) {
  const scene = new T.Group(),
    r = rng(37),
    m = new K.Masonry();
  scene.add(K.ground(kit, { height, paint, grass: '#8c9a4c', grass2: '#c0a75c', mud: '#a08763' }));
  // Over the fords the water stands a little higher, so that feet are in it.
  const spans = [];
  for (let x = -75; x <= 75; x += abs(x) < 11 ? 0.5 : 1.5) {
    const ford = 1 - deep(x),
      w = wide(x) + 0.35;
    spans.push({ x, z0: line(x) - w, z1: line(x) + w, y: -0.12 + 0.07 * ford, rise: 0.1 * ford, shallow: ford });
  }
  const water = K.river(spans, { color: '#34525a', flow: [-0.03, 0.004], opacity: 0.8, rough: 0.1 });
  kit.ticks.push(water.userData.tick);
  scene.add(water);

  // shoals mark the fords, larger rocks the deep water between them
  const stones = [];
  for (const c of [-4.4, 4.4]) for (let i = 0; i < 26; i++) stones.push([c + (r() - 0.5) * 4.6, 6.4 + (r() - 0.5) * 2.4, 0.16 + 0.26 * r(), 0.14]);
  stones.push(
    [-1.5, 5.7, 0.9],
    [1.6, 7.1, 1],
    [-7.4, 7, 1.1],
    [7.6, 5.7, 0.9],
    [-1.3, 7.1, 0.6],
    [-11.4, 4.4, 1.3],
    [11.8, 10.4, 1.5],
    [-9.3, -5.4, 1.1],
  );
  stones.push([9.3, -4.9, 1.2], [-4.9, -4.5, 0.7], [12.5, 1.4, 1.2], [-12.7, 0.4, 1.7]);
  scene.add(K.boulders(kit, stones, height));
  scene.add(K.crag(kit, -8.6, -4.8, -4.6, -2.4, 1.2, { sink: 0.8 }), K.crag(kit, 4.8, 8.6, -4.6, -2.4, 1.2, { sink: 0.8 }));

  // tall posts at each bank
  for (const [x, z] of [
    [-6.6, 4.9],
    [-2.2, 4.9],
    [2.2, 4.9],
    [6.6, 4.9],
    [-6.6, 8],
    [6.6, 8],
  ])
    m.beam([x, -0.3, z], [x + 0.05, 1.55, z], 0.055);
  // Mardek's camp: a stake fence with two ways out, tents, fires and red flags
  for (let i = 0; i < 74; i++) {
    const x = -19 + i * 0.52,
      z = 20.5 + 1.1 * sin(x * 0.25);
    if (abs(abs(x) - 4.4) < 1.8 || abs(x) < 1.6) continue;
    const y = height(x, z);
    m.beam([x, y - 0.2, z + 0.15], [x + 0.05 * (r() - 0.5), y + 1.15 + 0.2 * r(), z - 0.35], 0.055);
  }
  for (const [x, z, yaw, s] of [
    [-13, 24.5, 2.7, 1],
    [-9.3, 26.2, 3, 0.95],
    [-0.2, 25.6, 3.1, 1.15],
    [9.5, 25.8, 3.4, 1],
    [13.4, 23.8, 3.7, 1],
    [0.6, 30.5, 3.1, 1.3],
    [-15, 30, 2.8, 1],
    [8, 31, 3.3, 1],
    [15.5, 30, 3.5, 1],
  ])
    kit.stamp('land_camp', x, height(x, z) - 0.05, z, s, yaw);
  for (const [x, z] of [
    [-6.5, 23.4],
    [6.6, 23.6],
  ]) {
    kit.stamp('land_firepit', x, height(x, z), z);
    kit.fires.push({ x, y: height(x, z) + 0.2, z, k: 0.9, r: 0.4, seed: 0.4 + x / 40 });
  }
  for (const [x, z, tall] of [
    [-10.8, 19.5, 3],
    [-6.9, 20.2, 3.2],
    [-2, 20, 3.4],
    [2.2, 20, 3.4],
    [7.4, 20.6, 3.2],
    [11.5, 21, 3],
    [0, 24.6, 4.2],
    [-14.4, 21.5, 3],
  ])
    kit.flag(m, x, height(x, z), z, tall, 1.25, true);
  kit.flag(m, -8.2, 1.2, -4.2, 2.2);
  kit.flag(m, 8.2, 1.2, -4.2, 2.2);
  scene.add(m.mesh(kit), kit.done());
  const dry = (x, z) => bed(x, z) < 0.01;
  scene.add(
    K.trees(
      kit,
      K.scatter(
        60,
        41,
        [-30, 30, -34, 34],
        (x, z) =>
          (abs(x) > 14.5 || z < -13) &&
          abs(z + 8.75) > 2.4 &&
          dry(x, z) &&
          hypot(x, z) < 36 &&
          !(z > 15 && abs(x) < 21) &&
          fbm(x * 0.09, z * 0.09) > -0.1,
        (x, z, p) => at(x, height(x, z) - 0.05, z, 0.62 + 0.4 * p(), p() * 6),
      ),
      'broadleaf',
    ),
    K.trees(
      kit,
      K.scatter(
        190,
        43,
        [-70, 70, -66, 70],
        (x, z) => hypot(x, z) > 36 && dry(x, z) && fbm(x * 0.05 + 9, z * 0.05) > -0.02,
        (x, z, p) => at(x, height(x, z) - 0.05, z, 0.8 + 0.6 * p(), p() * 6),
      ),
    ),
  );
  const plants = [11, 11, 15, 15, 10, 6, 15, 11, 14, 11, 15, 12, 10, 15, 11, 9];
  scene.add(
    K.tufts(kit, [
      ...K.scatter(
        900,
        47,
        [-20, 20, -14, 20],
        (x, z) => {
          const p = paint(x, z);
          return p.mud < 0.3 && p.gravel < 0.15 && bed(x, z) < 0.03 && !(z > -4.9 && z < -2.1 && abs(x) > 4.5 && abs(x) < 9);
        },
        (x, z, p) => ({ x, z, y: height(x, z), w: 0.3 + 0.42 * p(), tile: plants[floor(p() * 16)] }),
      ),
      ...K.scatter(
        130,
        53,
        [-26, 26, -4, 18],
        (x, z) => bed(x, z) > 0.04 && bed(x, z) < 0.45 && deep(x) > 0.7,
        (x, z, p) => ({ x, z, y: height(x, z), w: 0.75 + 0.45 * p(), tile: 7 }),
      ),
    ]),
  );
  return { scene };
}
