// The Eyrie: a snow ridge in the mountains, with an eagles' nest on the tall rock and a drop on either side.
import * as T from 'three';
import * as K from './kit.js';

const { sin, cos, abs, min, max, hypot } = Math;
const { smooth, noise, fbm, ridge, inside, roadbed, at } = K;

/** How far over the edge of the ridge a point is. In the yard the drops are the two that nobody can cross in the battle. */
function over(x, z) {
  const a = abs(x),
    k = x > 0 ? 3 : 8,
    out = smooth(10.1, 13, a);
  const side = a - 5.45 + 0.22 * noise(z * 1.1, k) + 0.1 * noise(z * 2.7, k + 2);
  const near = z - 2.68 + 0.2 * noise(x * 0.9, k + 4) + 0.08 * noise(x * 2.9, k) + out * 9,
    far = 7.12 - 0.2 * noise(x * 0.8, k + 9) - z + out * 7;
  const edge =
    11.1 + 0.8 * noise(z * 0.3, k + 5) + 0.35 * noise(z * 0.9, k) + 5.2 * smooth(8, 13, z) + smooth(12, 34, abs(z)) * 5 + 24 * smooth(-4.2, -7.4, z);
  return max(min(side, near, far), a - edge);
}
export function height(x, z) {
  const o = over(x, z),
    R = hypot(x, z),
    level = max(inside(x, z, -10.4, 10.4, -10, 12.2, 3), roadbed(x, z));
  let y = (1 - level) * (0.1 * fbm(x * 0.5, z * 0.5) + (1 - inside(x, z, -10.5, 10.5, -10.5, 13, 8)) * 1.1 * fbm(x * 0.09, z * 0.09 + 3));
  if (z < -10.5)
    y += smooth(-10.5, -34, z) * -7 * (1 - smooth(5, 16, abs(x))) + smooth(4, 15, abs(x)) * smooth(-10, -20, z) * 5 * ridge(x * 0.07, z * 0.07);
  if (o > 0)
    y -=
      15 * smooth(0, abs(x) < 11 ? 3.6 : 6.5, o) * (0.72 + 0.4 * ridge(x * 0.16, z * 0.16, 3)) +
      1.1 * smooth(0, 0.45, o) * (0.7 + 0.3 * noise(x * 2, z * 2));
  // the mountains across the valley
  const a = smooth(24, 62, R) * (z > 0 && abs(x) < 26 ? 0.35 + 0.65 * smooth(8, 26, abs(x)) : 1);
  return y + a * (1 - roadbed(x, z)) * (8 + 46 * ridge(x * 0.021 + 4, z * 0.021 + 9) ** 1.5);
}
function paint(x, z) {
  const path = abs(x - 0.5 * sin(z * 0.4)),
    road = abs(z + 8.75),
    yard = z > -7 ? 1 : 0;
  return {
    rock: smooth(-0.1, 0.4, over(x, z)) * 0.55,
    gravel: 0.8 * (1 - smooth(0.4, 1.7, path + 0.3 * noise(x * 2, z * 2))) * yard + 0.85 * (1 - smooth(0.4, 1.4, road)),
    bare: 0.62 * (1 - smooth(0.2, 1.1, path + 0.35 * noise(x * 2, z * 2))) * yard + 0.62 * (1 - smooth(0.2, 1.1, road + 0.3 * noise(x, z * 2))),
  };
}

export function build(kit) {
  const scene = new T.Group(),
    m = new K.Masonry();
  scene.add(K.ground(kit, { height, paint, snow: 1, grass: '#8b8a72', grass2: '#9a917a', rock: '#8f949b', detail: 280 }));
  scene.add(K.crag(kit, 3.6, 7, -3.4, -0.6, 3.4, { snow: true, sink: 0.7 }), K.crag(kit, -6.6, -3.2, -2.9, -0.5, 1.2, { snow: true, sink: 0.6 }));
  // Loose rocks lean on the two crags and lie outside the yard. None stands where people walk.
  const stones = [
    [7.5, -3.5, 2.1],
    [7.6, -1.5, 1.6],
    [7.1, -0.5, 1.1],
    [3.9, -3.6, 1.2],
    [6.9, -2.5, 2],
    [-6.9, -2.8, 1.2],
    [-6.7, -0.8, 0.8],
    [-3.3, -2.8, 0.6],
    [11.2, -5.4, 2.2],
    [-11.4, -4.6, 2.4],
    [-11, 9.2, 1.5],
    [11, 9.8, 1.6],
    [-11.6, 12.6, 1.9],
    [11.8, 13.2, 2.2],
    [12.8, -8.4, 3],
    [-13.5, -8.8, 3.4],
    [-5.9, 13.6, 1.1],
    [6.4, 14.2, 1.4],
  ];
  scene.add(K.boulders(kit, stones, height, true));

  // the nest, with three eggs in it
  scene.add(K.nest(kit, 6.15, 3.42, -2.55, 0.92));
  const shell = new T.MeshStandardMaterial({ color: '#d9cbb0', roughness: 0.7 }),
    egg = new T.SphereGeometry(0.17, 20, 14);
  for (let i = 0; i < 3; i++) {
    const e = new T.Mesh(egg, shell);
    e.scale.y = 1.3;
    e.position.set(6.5 + 0.24 * cos(i * 2.1), 3.72, -2.85 + 0.22 * sin(i * 2.1));
    e.rotation.z = 0.5 * i;
    e.castShadow = true;
    scene.add(e);
  }
  // The hurt brother at home and the other above him. Both leave with the call, which brings the pair into the battle.
  const birds = new T.Group(),
    hurt = kit.eagle('Perch', 6, 3.64, -2.5, 0.35, 3),
    brother = kit.eagle('Flap', 0, 0, 0, 0, 3.4);
  birds.add(hurt, brother);
  scene.add(birds);
  kit.ticks.push((t) => {
    const a = t * 0.34 + 0.9;
    brother.position.set(5 + cos(a) * 6.2, 8.4 + 0.5 * sin(t * 0.5), -2.5 + sin(a) * 6.2);
    brother.rotation.set(0, -a, 0.3);
  });

  // way marks along the pass
  for (const [x, z] of [
    [-3.4, 12.6],
    [3.6, 12.9],
    [-3.1, 16.4],
    [3.9, 17.2],
    [-6, -7.3],
    [6.6, -7.4],
  ]) {
    const y = height(x, z);
    m.beam([x, y - 0.2, z], [x + 0.06, y + 1.5, z], 0.05).beam([x - 0.24, y + 1.25, z], [x + 0.3, y + 1.2, z], 0.03);
  }
  for (const [name, x, z, s] of [
    ['live_crate', -1.9, -5.3, 0.9],
    ['live_barrel', -2.3, -5, 0.85],
    ['live_coil', 1.7, -5.2, 1],
  ])
    kit.stamp(name, x, 0, z, s);
  kit.stamp('land_firepit', 2.4, 0.02, -5.4, 0.9);
  kit.fires.push({ x: 2.4, y: 0.2, z: -5.4, k: 0.8, r: 0.3, seed: 0.4 });
  kit.flag(m, -6.2, 1.2, -2.6, 2);
  scene.add(m.mesh(kit, { snow: true }), kit.done());
  scene.add(
    K.trees(
      kit,
      K.scatter(
        170,
        31,
        [-44, 44, -46, 46],
        (x, z) =>
          (abs(x) > 11.5 || z < -11.5 || z > 15.5) &&
          abs(z + 8.75) > 2.4 &&
          abs(x) > 3.6 &&
          over(x, z) < 1.2 + 40 * smooth(20, 30, hypot(x, z)) &&
          height(x, z) < 13 &&
          height(x, z) > -9,
        (x, z, p) => at(x, height(x, z) - 0.08, z, 0.55 + 0.55 * p(), p() * 6),
      ),
      'spruce',
      true,
    ),
  );
  return { scene, birds };
}
